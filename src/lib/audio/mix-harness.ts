// Mixes a song the way the browser does, from the recordings in public/, to find how loud click and voice get
// together: the app's own scheduler, voices and clicks play on a stand-in for the audio context that adds up samples.

import fs from 'node:fs';
import path from 'node:path';
import { type ClickLevel, type MeterName, SECTION_KINDS, type Track, parseMeter } from '../track';
import { ClickSounds } from './clicks';
import { TickScheduler } from './scheduler';
import { VoiceBank } from './voices';

const PUBLIC = path.join(import.meta.dirname, '../../../public');
/** What phones and computers usually play at; the recordings are brought to it, as the browser does. */
const RATE = 48_000;
/** Points on each side of a sample that count when a recording is brought to RATE. */
const SINC_WIDTH = 16;
/** Song time before the first tick, so a word that starts ahead of its beat is not cut. Unit: seconds. */
const START = 1;

type Samples = Float32Array;

/** The samples of a 16 bit mono WAV file at RATE. */
function decodeWav(bytes: Buffer): Samples {
  const from = bytes.indexOf('data') + 8;
  const rate = bytes.readUInt32LE(24);
  const count = Math.min(bytes.readUInt32LE(from - 4), bytes.length - from) >> 1;
  const out = new Float32Array(Math.floor((count * RATE) / rate));
  for (let i = 0; i < out.length; i++) {
    const t = (i * rate) / RATE;
    const first = Math.max(0, Math.floor(t) - SINC_WIDTH + 1);
    const last = Math.min(count - 1, Math.floor(t) + SINC_WIDTH);
    for (let k = first; k <= last; k++) {
      const x = Math.PI * (t - k);
      const weight = x === 0 ? 1 : (Math.sin(x) / x) * (0.5 + 0.5 * Math.cos(x / SINC_WIDTH));
      out[i] += (bytes.readInt16LE(from + k * 2) / 32768) * weight;
    }
  }
  return out;
}

/** A gain that is constant until it fades to 0 (all that voices and clicks do with it). */
class MixGain {
  value = 1;
  fadeFrom = Infinity;
  fadeTo = Infinity;
  setValueAtTime(_value: number, time: number) {
    this.fadeFrom = time;
  }
  linearRampToValueAtTime(_zero: number, time: number) {
    this.fadeTo = time;
  }
  at(time: number): number {
    if (time <= this.fadeFrom) return this.value;
    return time >= this.fadeTo ? 0 : (this.value * (this.fadeTo - time)) / (this.fadeTo - this.fadeFrom);
  }
}

interface MixSource {
  buffer: { samples: Samples } | null;
  gain: MixGain | null;
  start: number;
}

/** The part of an AudioContext that voices and clicks use. */
class MixContext {
  currentTime = 0;
  sources: MixSource[] = [];
  createGain = () => ({ gain: new MixGain(), connect: (to: unknown) => to });
  createBufferSource = () => {
    const source: MixSource = { buffer: null, gain: null, start: 0 };
    this.sources.push(source);
    return Object.assign(source, {
      connect: (to: { gain: MixGain }) => {
        source.gain = to.gain;
        return to;
      },
      start: (time: number) => (source.start = time),
      stop: () => {},
    });
  };
  decodeAudioData = async (bytes: ArrayBuffer) => ({ samples: decodeWav(Buffer.from(bytes)) });

  /** The highest sample of everything played so far, added up. */
  peak(): number {
    const end = Math.max(...this.sources.map((s) => s.start * RATE + s.buffer!.samples.length));
    const mix = new Float32Array(Math.ceil(end) + 1);
    for (const { buffer, gain, start } of this.sources) {
      const at = Math.round(start * RATE);
      buffer!.samples.forEach((v, i) => (mix[at + i] += v * gain!.at((at + i) / RATE)));
    }
    return mix.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
  }
}

/** Reads the recordings from public/ instead of the network. */
async function readPublic(url: string) {
  const bytes = fs.readFileSync(path.join(PUBLIC, url));
  return {
    ok: true,
    json: async () => JSON.parse(bytes.toString('utf8')),
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
  };
}

/** Every section name with every spoken number, one bar each. */
const everyWord = (bpm: number, meter: MeterName): Track => ({
  bpm,
  meter,
  sections: SECTION_KINDS.flatMap((kind) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ kind, n, bars: 1 }))),
});

/**
 * Loads the recordings once; the result tells the highest sample of a song that says every word, before the output
 * volume (full scale is 1).
 */
export async function mixer() {
  const ctx = new MixContext();
  const voices = new VoiceBank(),
    clicks = new ClickSounds();
  voices.attach(ctx as unknown as AudioContext);
  clicks.attach(ctx as unknown as AudioContext);
  const realFetch = globalThis.fetch;
  globalThis.fetch = readPublic as unknown as typeof fetch;
  await Promise.all([voices.ready(), clicks.ready()]).finally(() => (globalThis.fetch = realFetch));

  return (bpm: number, meter: MeterName, level: ClickLevel | null, subdivision = true): number => {
    const out = {} as AudioNode;
    ctx.sources = [];
    const scheduler = new TickScheduler({
      click: (time, strength) => void clicks.play(time, strength, out),
      say: (word, time, cutPrevious) => voices.play(word, time, out, cutPrevious),
      ended: () => {},
      switched: () => {},
    });
    const pattern = level && Array.from({ length: parseMeter(meter).ticks }, () => level);
    const track = everyWord(bpm, meter);
    scheduler.load({ track, bpm, meter, countIn: 2, subdivision, clicks: pattern, voice: true, startIndex: 0 });
    scheduler.startAt(START);
    while (!scheduler.ended) scheduler.scheduleTick(scheduler.nextTickTime);
    return ctx.peak();
  };
}
