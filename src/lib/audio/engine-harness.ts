// Drives the scheduler without audio hardware: a fake audio context records clicks, a stubbed voice
// bank records the spoken words, and ticks are scheduled by hand.

import { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { type Track, parseMeter } from '../track';
import { ClickEngine } from './engine';
import type { TickScheduler } from './scheduler';
import type { PlayOptions, QueuedFrame } from './types';

export let rafRequests = 0;

(globalThis as unknown as Record<string, unknown>).cancelAnimationFrame = () => {};

(globalThis as unknown as Record<string, unknown>).requestAnimationFrame = () => ++rafRequests;

export const node = () => ({
  connect: (n: unknown) => n,
  disconnect() {},
  start() {},
  stop() {},
  frequency: { value: 0 },
  gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
});

export const fakeCtx = {
  currentTime: 0,
  outputLatency: 0,
  state: 'running',
  destination: {},
  createGain: node,
  createOscillator: node,
  resume: async () => {},
};

export const internals = (engine: ClickEngine) => engine as unknown as Record<string, unknown>;

export const schedulerOf = (engine: ClickEngine) => internals(engine).scheduler as TickScheduler;

export const barNumber = (engine: ClickEngine) => (schedulerOf(engine) as unknown as { barNumber: number }).barNumber;

export const setContext = (engine: ClickEngine, ctx: unknown) => Object.assign(engine.output, { ctx });

const engines: ClickEngine[] = [];
// a song that has ended waits for its last bar to be heard: drop that timer, else the test run waits for it too
afterEach(() => engines.splice(0).forEach((engine) => engine.stop()));

interface Harness {
  engine: ClickEngine;
  said: { word: string; bar: number }[];
  ticks: (n: number) => void;
  bar: () => number;
}

export function harness(opts: Partial<PlayOptions> & { track: Track | null }): Harness {
  const engine = new ClickEngine();
  engines.push(engine);
  const scheduler = schedulerOf(engine);
  const inner = internals(engine);
  const said: { word: string; bar: number }[] = [];
  const bar = () => barNumber(engine);
  (engine.voices as unknown as { play: (w: string) => void }).play = (word: string) => said.push({ word, bar: bar() });
  const full: PlayOptions = {
    bpm: 120,
    meter: '4/4',
    countIn: 1,
    subdivision: false,
    voice: true,
    startIndex: 0,
    ...opts,
  };
  setContext(engine, fakeCtx);
  Object.assign(inner, { out: node(), playing: true });
  Object.assign(scheduler, {
    opts: full,
    bpm: full.track?.bpm ?? full.bpm,
    meter: parseMeter(full.track?.meter ?? full.meter),
    barNumber: 1 - full.countIn,
    countInStart: 1 - full.countIn,
  });
  scheduler.cursor.reset(full.startIndex, !!full.hold);
  return {
    engine,
    said,
    bar,
    ticks: (n) => {
      for (let i = 0; i < n && !scheduler.ended; i++) scheduler.scheduleTick(scheduler.nextTickTime);
    },
  };
}

// 4/4 has 8 ticks (8th notes) per bar.
export const BAR = 8;

export const song: Track = {
  bpm: 120,
  meter: '4/4',
  sections: [
    { kind: 'intro', bars: 2 },
    { kind: 'verse', n: 1, bars: 4 },
  ],
};

export const words = (h: Harness) => h.said.map((s) => `${s.word}@${s.bar}`);

export const ended = (h: Harness) => schedulerOf(h.engine).ended;

export const songPos = (h: Harness) => schedulerOf(h.engine).cursor.index;

/** Engines that create their own context, from a fake AudioContext class whose state the test can change. */
export function interruptible() {
  const made: FakeContext[] = [];
  class FakeContext {
    currentTime = 0;
    outputLatency = 0;
    state = 'suspended';
    destination = {};
    closed = false;
    private listeners: (() => void)[] = [];
    constructor() {
      made.push(this);
    }
    createGain = node;
    createOscillator = node;
    addEventListener(_type: string, l: () => void) {
      this.listeners.push(l);
    }
    set(state: string) {
      this.state = state;
      this.listeners.forEach((l) => l());
    }
    async resume() {
      this.set('running');
    }
    async close() {
      this.closed = true;
      this.set('closed');
    }
  }
  (globalThis as unknown as Record<string, unknown>).AudioContext = FakeContext;
  const engine = new ClickEngine();
  (engine.voices as unknown as { ready: () => Promise<void> }).ready = async () => {};
  const opts: PlayOptions = {
    track: null,
    bpm: 120,
    meter: '4/4',
    countIn: 0,
    subdivision: false,
    voice: false,
    startIndex: 0,
  };
  return { engine, opts, made };
}

/** A harness whose song was set up by load() itself (start section, its meter and tempo), with the clicks recorded. */
export function loaded(track: Track | null, extra: Partial<PlayOptions> = {}) {
  const opts: PlayOptions = {
    track,
    bpm: 120,
    meter: '4/4',
    countIn: 0,
    subdivision: false,
    voice: true,
    startIndex: 0,
    ...extra,
  };
  const h = harness(opts);
  const e = schedulerOf(h.engine);
  e.load(opts);
  const clicks: { time: number; level: number }[] = [];
  internals(h.engine).click = (time: number, level: number) => {
    clicks.push({ time, level });
  };
  /** Every scheduled tick (count-in included), with the time until the next one. */
  const frames = () =>
    e.queue.map((f, i) => ({ ...f, gap: (e.queue[i + 1]?.time ?? schedulerOf(h.engine).nextTickTime) - f.time }));
  return { ...h, clicks, frames };
}

export const near = (a: number, b: number, msg?: string) =>
  assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} ≈ ${b}`);

/** Ticks per bar, in the order the bars are played (count-in bars included). */
export const ticksPerBar = (frames: QueuedFrame[]) => {
  const out: number[] = [];
  for (const f of frames) if (f.tick === 0) out.push(f.meter.ticks);
  return out;
};

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// 4/4 at 120 slowing to 60 over one bar (8 ticks): tick k plays at 120 - 60 (k + 0.5) / 8, an 8th lasting 30 / tempo
export const RAMP_TEMPOS = [116.25, 108.75, 101.25, 93.75, 86.25, 78.75, 71.25, 63.75];
