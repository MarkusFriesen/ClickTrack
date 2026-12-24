// Audio helpers for the count-in voice: WAV in/out, filters, envelopes and the measurements that
// scripts/split-countdown.mjs uses to shape each word and scripts/count-compare/build.mjs prints next to the
// before/after buttons. Plain Node, no dependencies.
import fs from 'node:fs';

export const toDb = (x) => 20 * Math.log10(Math.max(1e-9, x));
export const fromDb = (d) => 10 ** (d / 20);

/** Reads PCM 16/24/32 bit or float WAV and mixes it to mono. */
export function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE')
    throw new Error(`${file} is not a WAV file`);
  let fmt, data;
  for (let o = 12; o + 8 <= b.length;) {
    const id = b.toString('ascii', o, o + 4),
      size = b.readUInt32LE(o + 4);
    if (id === 'fmt ')
      fmt = {
        format: b.readUInt16LE(o + 8),
        channels: b.readUInt16LE(o + 10),
        rate: b.readUInt32LE(o + 12),
        bits: b.readUInt16LE(o + 22),
      };
    if (id === 'data') data = b.subarray(o + 8, Math.min(b.length, o + 8 + size));
    o += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`${file}: missing fmt or data chunk`);
  const bytes = fmt.bits / 8,
    frames = Math.floor(data.length / (bytes * fmt.channels));
  const read =
    fmt.format === 3
      ? (o) => data.readFloatLE(o)
      : fmt.bits === 16
        ? (o) => data.readInt16LE(o) / 32768
        : fmt.bits === 24
          ? (o) => data.readIntLE(o, 3) / 8388608
          : fmt.bits === 32
            ? (o) => data.readInt32LE(o) / 2147483648
            : null;
  if (!read) throw new Error(`${file}: unsupported WAV (format ${fmt.format}, ${fmt.bits} bit)`);
  const mono = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) sum += read((i * fmt.channels + c) * bytes);
    mono[i] = sum / fmt.channels;
  }
  return { rate: fmt.rate, channels: fmt.channels, samples: mono };
}

/** 16 bit mono WAV as a Buffer. */
export function encodeWav(rate, samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++)
    data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

export const writeWav = (file, rate, samples) => fs.writeFileSync(file, encodeWav(rate, samples));

/** Biquad coefficients (RBJ cookbook), normalised so a0 = 1. */
export function biquad(type, rate, freq, q = Math.SQRT1_2, gainDb = 0) {
  const w = (2 * Math.PI * freq) / rate,
    cos = Math.cos(w),
    alpha = Math.sin(w) / (2 * q),
    A = 10 ** (gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'highpass') {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = b0;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else if (type === 'lowpass') {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = b0;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else if (type === 'highshelf') {
    const r = 2 * Math.sqrt(A) * alpha;
    b0 = A * (A + 1 + (A - 1) * cos + r);
    b1 = -2 * A * (A - 1 + (A + 1) * cos);
    b2 = A * (A + 1 + (A - 1) * cos - r);
    a0 = A + 1 - (A - 1) * cos + r;
    a1 = 2 * (A - 1 - (A + 1) * cos);
    a2 = A + 1 - (A - 1) * cos - r;
  } else if (type === 'lowshelf') {
    const r = 2 * Math.sqrt(A) * alpha;
    b0 = A * (A + 1 - (A - 1) * cos + r);
    b1 = 2 * A * (A - 1 - (A + 1) * cos);
    b2 = A * (A + 1 - (A - 1) * cos - r);
    a0 = A + 1 + (A - 1) * cos + r;
    a1 = -2 * (A - 1 + (A + 1) * cos);
    a2 = A + 1 + (A - 1) * cos - r;
  } else throw new Error(`unknown filter ${type}`);
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

export function runFilter(x, c) {
  const y = new Float64Array(x.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** Forward and backward: twice the attenuation, no time shift (onsets stay where they are). */
export function zeroPhase(x, c) {
  return runFilter(runFilter(x, c).reverse(), c).reverse();
}

/** RMS over a window of `len` samples centred on each sample. */
export function movingRms(x, len) {
  const half = Math.max(1, Math.floor(len / 2)),
    sum = new Float64Array(x.length + 1),
    out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) sum[i + 1] = sum[i] + x[i] * x[i];
  for (let i = 0; i < x.length; i++) {
    const a = Math.max(0, i - half),
      b = Math.min(x.length, i + half);
    out[i] = Math.sqrt((sum[b] - sum[a]) / (b - a));
  }
  return out;
}

export function maxIn(x, a = 0, b = x.length) {
  let m = 0;
  for (let i = Math.max(0, a); i < Math.min(x.length, b); i++) if (x[i] > m) m = x[i];
  return m;
}

/** Broadband level curve (10 ms) used for all "how loud is it here" decisions. */
export const levelCurve = (x, rate) => movingRms(x, Math.round(rate * 0.01));

/** Level curve of the voiced band (below 1 kHz): fricatives and bursts barely show in it, vowels do. */
export const voicedCurve = (x, rate) => movingRms(zeroPhase(x, biquad('lowpass', rate, 1000)), Math.round(rate * 0.01));

/**
 * Sample where the first vowel starts between a and b: the voiced band comes within 10 dB of its maximum.
 * This is the point the player puts on the click. A hard "k" or "t" can be that loud below 1 kHz for a
 * moment: when the first loud stretch is shorter than 40 ms and a longer one begins within 100 ms, the
 * longer one is the vowel ("chorus"). A short first syllable with the next one further away stays ("intro").
 */
export function vowelOnset(voiced, rate, a = 0, b = voiced.length) {
  const threshold = maxIn(voiced, a, b) * fromDb(-10),
    short = Math.round(rate * 0.04),
    near = Math.round(rate * 0.1),
    flicker = Math.round(rate * 0.01);
  let first = -1;
  for (let i = a; i < b; i++) {
    if (voiced[i] < threshold) continue;
    let end = i;
    // dips under 10 ms do not end a stretch
    for (let k = i; k < b && k - end <= flicker; k++) if (voiced[k] >= threshold) end = k + 1;
    if (first < 0) first = i;
    if (i - first > near) break; // the next loud stretch is another syllable
    if (end - i >= short) return i;
    i = end;
  }
  return first < 0 ? a : first;
}

/**
 * Perceived loudness of one short word in dB (LUFS scale): K-weighting as in ITU-R BS.1770, then the loudest
 * 100 ms. BS.1770's own 400 ms window is longer than most of these words, so the vowel is measured instead.
 */
export function loudness(x, rate) {
  const k = runFilter(
    runFilter(x, biquad('highshelf', rate, 1681.97, 0.7072, 4)),
    biquad('highpass', rate, 38.14, 0.5003),
  );
  return toDb(maxIn(movingRms(k, Math.round(rate * 0.1)))) - 0.691;
}

/**
 * Peak limiter: where a sample would pass the ceiling, the gain dips smoothly for about a millisecond before
 * and after it. Only the tips of the tallest voice cycles get lower; nothing is clipped, the rest is untouched.
 */
export function limit(x, rate, ceiling) {
  const w = Math.round(rate * 0.001),
    n = x.length;
  const need = new Float64Array(n),
    low = new Float64Array(n),
    out = new Float64Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    const m = Math.abs(x[i]);
    need[i] = m > ceiling ? ceiling / m : 1;
    any ||= m > ceiling;
  }
  if (!any) return x.slice();
  for (let i = 0; i < n; i++) {
    // lowest gain needed within ±w
    let m = 1;
    for (let k = Math.max(0, i - w); k <= Math.min(n - 1, i + w); k++) if (need[k] < m) m = need[k];
    low[i] = m;
  }
  const sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + low[i];
  for (let i = 0; i < n; i++) {
    // averaged over the same ±w: still never above `need`
    const a = Math.max(0, i - w),
      b = Math.min(n, i + w + 1);
    out[i] = (x[i] * (sum[b] - sum[a])) / (b - a);
  }
  return out;
}

/** The figures reported per word, measured on a finished file. Times in seconds, levels in dB. */
export function measureWord(x, rate) {
  const level = levelCurve(x, rate),
    voiced = voicedCurve(x, rate);
  const top = maxIn(level),
    onset = vowelOnset(voiced, rate);
  let peak = 0,
    first = 0,
    last = x.length - 1;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  while (first < onset && level[first] < top * fromDb(-40)) first++; // where the word becomes audible
  while (last > onset && level[last] < top * fromDb(-30)) last--; // where it has decayed by 30 dB
  const consonant = maxIn(level, first, onset - Math.round(rate * 0.005));
  return {
    duration: x.length / rate,
    peakDb: toDb(peak),
    loudnessDb: loudness(x, rate),
    vowelDb: toDb(top),
    vowelOnset: onset / rate,
    /** audible consonant before the vowel: length, and loudest 10 ms relative to the loudest 10 ms of the word */
    onsetLength: (onset - first) / rate,
    onsetDb: onset - first > rate * 0.01 ? toDb(consonant) - toDb(top) : null,
    tail: (x.length - 1 - last) / rate,
    firstSample: x[0],
    lastSample: x[x.length - 1],
  };
}
