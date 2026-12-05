// Turns one recording of spoken words into the team's own voice: one WAV per word plus the beat offsets
// the player needs. Two recordings, one treatment:
//
//   node scripts/split-countdown.mjs data/countdown.wav               the numbers "1 … 8"  -> public/voices/count
//   node scripts/split-countdown.mjs data/sampels.wav --sections      the section names    -> public/voices/sections
//   node scripts/split-countdown.mjs <recording.wav> [outDir] [--sections] [--dry] [--set <word>.<setting>=<value> …]
//
// The section names are spoken in the order of SECTION_KINDS in src/lib/track.ts (the order the app lists
// them in): intro, verse, pre-chorus, chorus, bridge, instrumental, interlude, tag, outro, ending.
//
// What happens to the recording (everything is measured from the audio, nothing is a hand-set position):
//   1. Mixed to mono; DC and rumble below 50 Hz removed (a filter run forwards and backwards, so nothing moves).
//   2. Words found by loudness: 10 ms windows, a threshold relative to the loudest window, gaps shorter than
//      180 ms bridged (a word like "sieben" has a small dip). Exactly as many words as expected must be found
//      (8 numbers, 10 section names), otherwise nothing is written and the segments are listed.
//   3. Vowel onset per word: where the voiced band (below 1 kHz) first comes within 10 dB of its maximum
//      (count-dsp.mjs, vowelOnset). The player puts this point on the click (manifest.json, beatOffset =
//      seconds from the file start).
//   4. Onset: at most `maxLead` of consonant is kept before the vowel, faded in. A long "f", "s" or "th"
//      spoken alone would otherwise run across the previous count. A word that starts with a burst ("t") is
//      never shortened, the burst is the consonant, and nothing is cut once the word has come within 12 dB
//      of its loudest point. A consonant whose average level is closer to the vowel than `onsetCeilingDb`
//      (a hard "t" or "k") is lowered by up to `maxOnsetCutDb`.
//   5. End: the word ends where it has decayed `tailFloorDb` below its loudest point, with a fade after it
//      (cuts breath and room after the word, keeps a final "t", "s" or "v").
//   6. Tone: a treble lift (`trebleDb` above about `trebleHz`) so the voice sounds clear and not muffled
//      next to a click; the recordings hold little above 4 kHz. Optionally less bass (`bassDb`). Both are
//      gentle shelves run forwards and backwards, so nothing moves in time. Set them to 0 for the voice as
//      recorded. They apply to a whole recording: --set all.trebleDb=10
//   7. Level: all words of a recording get the same perceived loudness (count-dsp.mjs, loudness), as close
//      to their reference as the peaks allow when the tips of the tallest voice cycles may be lowered by
//      `maxLimitDb` at most (count-dsp.mjs, limit). The numbers' reference is the built-in Nova voice, the
//      section names' reference is the numbers, so both sets of the team's voice sit at one level.
// No pitch or time stretching, no noise reduction, no compression.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { biquad, fromDb, levelCurve, limit, loudness, maxIn, readWav, toDb, voicedCurve, vowelOnset, writeWav, zeroPhase } from './count-dsp.mjs';

export const SETTINGS = {
  maxLead: 0.1,          // s of consonant kept before the vowel onset
  trimFade: 0.05,        // s, longest fade-in where a consonant was shortened (never longer than what was cut)
  preRoll: 0.01,         // s of silence kept before a word that was not shortened, faded in
  onsetCeilingDb: -14,   // the onset consonant's average level may be this close to the vowel's loudest 10 ms
  maxOnsetCutDb: 3,      // … and is lowered by at most this much to get there
  onsetGainDb: 0,        // extra gain on the onset consonant (per-word use)
  tailFloorDb: -30,      // the word ends where it has decayed this far below its loudest 10 ms
  tailFade: 0.06,        // s of fade-out after that point
  trebleDb: 6,           // treble lift, reached above about twice trebleHz; 0 = as recorded
  trebleHz: 3500,        // middle of the lift's slope
  bassDb: 0,             // level change below about half of bassHz (negative = less body, a clearer voice); 0 = as recorded
  bassHz: 200,           // middle of that slope
  ceilingDb: -0.5,       // no sample above this
  maxLimitDb: 2,         // most peak limiting any word may need to reach the common loudness
  fallbackLoudnessDb: -14, // target when the reference voice is not there to compare with
};

// Per-word exceptions, keyed by word (a number or a section name); the same settings as above. This is the place for a choice made by
// ear, which no measurement can make (scripts/count-compare lets you hear the alternatives).
const PER_WORD = {
  // "four": a shorter and 3 dB quieter "f" than the general 100 ms, picked by ear on 2026-11-21
  // (the complaint was "too much f").
  4: { maxLead: 0.07, onsetGainDb: -3 },
};

const here = path.dirname(fileURLToPath(import.meta.url));
const NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8'];

/** The section names in the app's own order, read from src/lib/track.ts so the two cannot drift apart. */
function sectionKinds() {
  const source = fs.readFileSync(path.join(here, '../src/lib/track.ts'), 'utf8');
  const list = /SECTION_KINDS\s*=\s*\[([^\]]+)\]/.exec(source)?.[1].match(/[a-z]+/g);
  if (!list?.length) throw new Error('SECTION_KINDS not found in src/lib/track.ts');
  return list;
}

/** What a recording holds, where its words go, and which voice sets their loudness. */
export const SETS = {
  count: {
    words: () => NUMBERS, outDir: 'public/voices/count',
    reference: { name: "Nova's section names", dir: 'public/voices/nova', include: (word) => !NUMBERS.includes(word) },
  },
  sections: {
    words: sectionKinds, outDir: 'public/voices/sections',
    reference: { name: 'the count-in numbers', dir: 'public/voices/count', include: (word) => NUMBERS.includes(word) },
  },
};
const smooth = (t) => Math.sin(Math.min(1, Math.max(0, t)) * Math.PI / 2) ** 2;   // 0 → 1, flat at both ends

/** Finds the words as [startWindow, endWindow) pairs of 10 ms windows. */
function findWords(x, rate) {
  const win = Math.round(rate * 0.01), env = [];
  for (let i = 0; i + win <= x.length; i += win) {
    let sum = 0;
    for (let k = i; k < i + win; k++) sum += x[k] * x[k];
    env.push(Math.sqrt(sum / win));
  }
  const peak = Math.max(...env);
  const floor = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.1)];   // background noise level
  const threshold = Math.max(floor * 4, peak * 0.06);
  let segs = [];
  for (let i = 0, start = -1; i <= env.length; i++) {
    const loud = i < env.length && env[i] > threshold;
    if (loud && start < 0) start = i;
    if (!loud && start >= 0) { segs.push([start, i]); start = -1; }
  }
  // bridge short dips inside a word, drop clicks and breaths
  segs = segs.reduce((acc, s) => {
    const last = acc[acc.length - 1];
    if (last && s[0] - last[1] < 18) last[1] = s[1]; else acc.push([...s]);
    return acc;
  }, []).filter(([a, b]) => b - a >= 8);
  // widen each word to its soft edges (a breathy onset, a trailing "s" or "t") down to just above the room noise
  const edge = Math.max(floor * 6, peak * 0.004);
  segs.forEach((s, i) => {
    const minStart = i ? segs[i - 1][1] + 2 : 0, maxEnd = i + 1 < segs.length ? segs[i + 1][0] - 2 : env.length;
    for (let n = 0; n < 30 && s[0] - 1 >= minStart && env[s[0] - 1] > edge; n++) s[0]--;
    for (let n = 0; n < 40 && s[1] < maxEnd && env[s[1]] > edge; n++) s[1]++;
  });
  return { win, segs, peak, floor, threshold };
}

/**
 * Cuts and shapes one word; levelling happens afterwards, for all words together. All decisions are taken
 * on the recording as it is (x), the samples are taken from the tone-shaped copy (voice).
 */
function shapeWord(x, voice, rate, level, voiced, a, b, cfg) {
  const n = (s) => Math.round(rate * s);
  const onset = vowelOnset(voiced, rate, a, b), top = maxIn(level, a, b);

  // start: the natural one, or later when there is more consonant than maxLead before the vowel.
  // A burst (within 8 dB of the consonant's full level after 15 ms) is left whole.
  const ramp = n(0.015), consonantEnd = Math.max(a, onset - ramp);
  const burst = consonantEnd - a > n(0.03) && level[a + n(0.015)] >= maxIn(level, a, consonantEnd) * fromDb(-8);
  let loud = a;                                   // first moment within 12 dB of the loudest: never cut into it
  while (loud < onset && level[loud] < top * fromDb(-12)) loud++;
  const cut = burst ? 0 : Math.max(0, Math.min(onset - n(cfg.maxLead) - a, loud - ramp - a));
  const from = cut ? a + cut : Math.max(0, a - n(cfg.preRoll));
  const fadeIn = Math.min(n(cfg.trimFade), Math.max(n(cfg.preRoll), cut));

  // end: last moment within tailFloorDb of the loudest point, then the fade
  let last = b - 1;
  while (last > onset && level[last] < top * fromDb(cfg.tailFloorDb)) last--;
  const to = Math.min(x.length, b + n(cfg.tailFade), last + n(cfg.tailFade));
  const fadeOut = Math.min(n(cfg.tailFade), to - last);

  // onset consonant: lowered when it stands out against the vowel, back to full level over the 15 ms before the vowel
  const consonantFrom = Math.max(a + cut, from);
  let sum = 0;
  for (let k = consonantFrom; k < consonantEnd; k++) sum += x[k] * x[k];
  const consonantDb = consonantEnd - consonantFrom > n(0.02) ? toDb(Math.sqrt(sum / (consonantEnd - consonantFrom))) - toDb(top) : -Infinity;
  const onsetDb = cfg.onsetGainDb - Math.min(cfg.maxOnsetCutDb, Math.max(0, consonantDb - cfg.onsetCeilingDb));

  const word = voice.slice(from, to);
  for (let k = 0; k < word.length; k++) {
    const consonantGain = fromDb(onsetDb * (1 - smooth((k - (onset - from - ramp)) / ramp)));
    word[k] *= consonantGain * smooth(k / fadeIn) * smooth((word.length - 1 - k) / fadeOut);
  }
  return {
    samples: word,
    beatOffset: (onset - from) / rate,
    info: { start: a / rate, end: b / rate, onset: onset / rate, lead: (onset - a) / rate, leadCut: cut / rate, fadeIn: fadeIn / rate,
      burst, consonantDb, onsetDb, tailCut: (b + n(cfg.tailFade) - to) / rate },
  };
}

/** Mean loudness of the reference voice: what these words are heard next to. null when it is missing. */
function referenceLoudness({ dir, include }) {
  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.wav') && include(f.slice(0, -4)));
    if (!files.length) return null;
    const each = files.map((f) => { const { rate, samples } = readWav(path.join(dir, f)); return loudness(samples, rate); });
    return each.reduce((s, v) => s + v, 0) / each.length;
  } catch { return null; }
}

/**
 * The whole treatment. Returns { rate, words: [{ word, samples, beatOffset, info }], … } or, when the recording
 * does not hold exactly the expected words, { words: null, segments } so the caller can list what was found.
 * `set` is a key of SETS; `overrides` has the shape of PER_WORD and wins over it; its key `all` holds
 * settings for the whole recording (the tone).
 */
export function splitRecording(input, { set = 'count', overrides = {} } = {}) {
  const names = SETS[set].words(), reference = SETS[set].reference;
  const raw = readWav(input), rate = raw.rate;
  const x = zeroPhase(raw.samples, biquad('highpass', rate, 50));
  const found = findWords(x, rate), { win, segs } = found;
  const segments = segs.map(([a, b]) => [a * win / rate, b * win / rate]);
  const summary = { rate, duration: x.length / rate, peakDb: toDb(found.peak), noiseDb: toDb(found.floor), segments };
  const summaryAll = { ...summary, expected: names.length, reference: reference.name };
  if (segs.length !== names.length) return { ...summaryAll, words: null };

  const level = levelCurve(x, rate), voiced = voicedCurve(x, rate);
  const tone = { ...SETTINGS, ...overrides.all };
  let voice = x;
  if (tone.trebleDb && tone.trebleHz < rate / 2) voice = zeroPhase(voice, biquad('highshelf', rate, tone.trebleHz, Math.SQRT1_2, tone.trebleDb / 2));
  if (tone.bassDb) voice = zeroPhase(voice, biquad('lowshelf', rate, tone.bassHz, Math.SQRT1_2, tone.bassDb / 2));
  const words = segs.map(([a, b], i) => {
    const cfg = { ...tone, ...PER_WORD[names[i]], ...overrides[names[i]] };
    return { word: names[i], cfg, ...shapeWord(x, voice, rate, level, voiced, a * win, Math.min(x.length, b * win), cfg) };
  });

  // One loudness for all words: the reference's, or the highest that no word needs more than maxLimitDb of limiting for.
  const ref = referenceLoudness(reference);
  let high = ref ?? SETTINGS.fallbackLoudnessDb, low = high;
  for (const w of words) {
    w.info.rawLoudnessDb = loudness(w.samples, rate);
    w.info.rawPeakDb = toDb(w.samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    low = Math.min(low, w.cfg.ceilingDb - (w.info.rawPeakDb - w.info.rawLoudnessDb));   // needs no limiting at all
  }
  /** Brings every word to `target`; returns by how much the worst word exceeds its allowed limiting (dB, <= 0 is fine). */
  const levelAll = (target) => {
    let over = -Infinity;
    for (const w of words) {
      let gain = fromDb(target - w.info.rawLoudnessDb);
      for (let pass = 0; pass < 10; pass++) {           // limiting lowers the loudness a little: make up for it
        w.info.limitedDb = Math.max(0, w.info.rawPeakDb + toDb(gain) - w.cfg.ceilingDb);
        w.levelled = limit(w.samples.map((v) => v * gain), rate, fromDb(w.cfg.ceilingDb));
        const miss = target - loudness(w.levelled, rate);
        if (Math.abs(miss) < 0.01) break;
        gain *= fromDb(miss);
      }
      w.info.gainDb = toDb(gain);
      over = Math.max(over, w.info.limitedDb - w.cfg.maxLimitDb);
    }
    return over;
  };
  let target = high;
  if (levelAll(high) > 0) {
    for (let step = 0; step < 12; step++) {
      const mid = (low + high) / 2;
      if (levelAll(mid) > 0) high = mid; else low = mid;
    }
    target = Math.floor(low * 10) / 10;
    levelAll(target);
  }
  for (const w of words) { w.samples = w.levelled; delete w.levelled; w.info.loudnessDb = loudness(w.samples, rate); }
  return { ...summaryAll, words, targetDb: target, referenceDb: ref, tone };
}

function main() {
  const args = process.argv.slice(2), plain = [], overrides = {};
  let dry = false, set = 'count';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dry') dry = true;
    else if (args[i] === '--sections') set = 'sections';
    else if (args[i] === '--set') {
      const m = /^([a-z0-9]+)\.(\w+)=(-?[\d.]+)$/.exec(args[++i] ?? '');
      if (!m || !(m[2] in SETTINGS)) { console.error(`--set expects <word>.<setting>=<number> (word "all" for the tone), settings: ${Object.keys(SETTINGS).join(', ')}`); process.exit(1); }
      (overrides[m[1]] ??= {})[m[2]] = Number(m[3]);
    } else plain.push(args[i]);
  }
  const [input, outDir = SETS[set].outDir] = plain;
  if (!input) { console.error('usage: node scripts/split-countdown.mjs <recording.wav> [outDir] [--sections] [--dry] [--set <word>.<setting>=<value> …]'); process.exit(1); }

  const res = splitRecording(input, { set, overrides });
  const s = (v) => `${v.toFixed(2)}s`, ms = (v) => `${Math.round(v * 1000)} ms`.padStart(6), dB = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} dB`.padStart(8);
  console.log(`${input}: ${res.duration.toFixed(2)} s at ${res.rate} Hz, loudest 10 ms ${res.peakDb.toFixed(1)} dBFS, noise ${res.noiseDb.toFixed(1)} dBFS`);
  if (!res.words) {
    res.segments.forEach(([a, b], i) => console.log(`  word ${i + 1}: ${s(a)} – ${s(b)} (${s(b - a)})`));
    console.error(`found ${res.segments.length} words, expected ${res.expected}; nothing written`);
    process.exit(2);
  }
  console.log(`  ${'word'.padEnd(12)}  in recording   vowel at  consonant before vowel    its level, gain   tail cut     gain  peak tips  length  beat offset`);
  for (const w of res.words) {
    const i = w.info;
    console.log(`  ${w.word.padEnd(12)}  ${s(i.start).padStart(6)} – ${s(i.end).padStart(6)}  ${s(i.onset).padStart(6)}  ${ms(i.lead)} → ${ms(i.lead - i.leadCut)} ${(i.burst ? '(burst)' : i.leadCut ? `(fade ${Math.round(i.fadeIn * 1000)})` : '').padEnd(9)}`
      + ` ${Number.isFinite(i.consonantDb) ? dB(i.consonantDb) : '       –'} ${dB(i.onsetDb)}  -${ms(i.tailCut)} ${dB(i.gainDb)} ${dB(-i.limitedDb)}  ${ms(w.samples.length / res.rate)}  ${w.beatOffset.toFixed(3)} s`);
  }
  console.log(`  tone: treble ${res.tone.trebleDb >= 0 ? '+' : ''}${res.tone.trebleDb} dB above about ${res.tone.trebleHz} Hz${res.tone.bassDb ? `, bass ${res.tone.bassDb} dB below about ${res.tone.bassHz} Hz` : ''}`);
  console.log(`  loudness ${res.targetDb.toFixed(1)} dB for every word`
    + (res.referenceDb == null ? ` (${res.reference} not found, default level)` : `; ${res.reference} are at ${res.referenceDb.toFixed(1)} dB${res.targetDb < res.referenceDb - 0.05 ? ` (closer would need more than ${SETTINGS.maxLimitDb} dB of peak limiting)` : ''}`));
  if (dry) return;

  fs.mkdirSync(outDir, { recursive: true });
  const manifest = { source: path.basename(input), beatOffset: {} };
  for (const w of res.words) {
    writeWav(path.join(outDir, `${w.word}.wav`), res.rate, w.samples);
    manifest.beatOffset[w.word] = Math.round(w.beatOffset * 1000) / 1000;
  }
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wrote ${outDir}/${res.words[0].word}.wav … ${res.words.at(-1).word}.wav and manifest.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
