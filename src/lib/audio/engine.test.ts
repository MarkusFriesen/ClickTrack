// Drives the scheduler without audio hardware: a fake audio context records clicks, a stubbed voice
// bank records the spoken words, and ticks are scheduled by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ClickEngine, type Frame, type PlayOptions } from './engine';
import { durationSeconds, parseMeter, tickSeconds, type Track } from '../track';

let rafRequests = 0;
(globalThis as unknown as Record<string, unknown>).cancelAnimationFrame = () => {};
(globalThis as unknown as Record<string, unknown>).requestAnimationFrame = () => ++rafRequests;

const node = () => ({ connect: (n: unknown) => n, disconnect() {}, start() {}, stop() {}, frequency: { value: 0 }, gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} } });
const fakeCtx = { currentTime: 0, outputLatency: 0, state: 'running', destination: {}, createGain: node, createOscillator: node, resume: async () => {} };

interface Harness { engine: ClickEngine; said: { word: string; bar: number }[]; ticks: (n: number) => void; bar: () => number }

function harness(opts: Partial<PlayOptions> & { track: Track | null }): Harness {
  const engine = new ClickEngine();
  const e = engine as unknown as Record<string, unknown>;
  const said: { word: string; bar: number }[] = [];
  (engine.voices as unknown as { play: (w: string) => void }).play = (word: string) => said.push({ word, bar: e.barNumber as number });
  const full: PlayOptions = { bpm: 120, meter: '4/4', countIn: 1, subdivision: false, voice: true, startIndex: 0, ...opts };
  Object.assign(e, {
    ctx: fakeCtx, out: node(), opts: full, playing: true, ended: false,
    bpm: full.track?.bpm ?? full.bpm, meter: parseMeter(full.track?.meter ?? full.meter), barNumber: 1 - full.countIn, countInStart: 1 - full.countIn, tickInBar: 0,
    songPos: full.startIndex, barInSection: 0, hold: !!full.hold, nextTickTime: 0,
  });
  const schedule = (e.scheduleTick as (t: number) => void).bind(engine);
  return {
    engine, said,
    ticks: (n) => { for (let i = 0; i < n && !e.ended; i++) schedule(e.nextTickTime as number); },
    bar: () => e.barNumber as number,
  };
}

// 4/4 has 8 ticks (8th notes) per bar.
const BAR = 8;
const song: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'intro', bars: 2 }, { kind: 'verse', n: 1, bars: 4 }] };

test('count-in starts with the last number: 1 bar "4 2 3 4", 2 bars "4 2 3 4 1 2 3 4"', () => {
  const one = harness({ track: song, countIn: 1 });
  one.ticks(BAR);
  assert.deepEqual(one.said.map((s) => s.word), ['4', '2', '3', '4']);
  const two = harness({ track: song, countIn: 2 });
  two.ticks(2 * BAR);
  assert.deepEqual(two.said.map((s) => s.word), ['4', '2', '3', '4', '1', '2', '3', '4']);
});

test('without endless: the verse is cued two bars ahead and the song ends after its last bar', () => {
  const h = harness({ track: song, countIn: 0 });
  h.ticks(20 * BAR);
  assert.deepEqual(h.said.map((s) => s.word), ['verse', '1']);
  assert.equal((h.engine as unknown as { ended: boolean }).ended, true);
});

test('endless: no cues and no end, bars keep counting', () => {
  const h = harness({ track: song, countIn: 0, hold: true });
  h.ticks(40 * BAR);
  assert.deepEqual(h.said, []);
  assert.equal((h.engine as unknown as { ended: boolean }).ended, false);
  assert.equal((h.engine as unknown as { barInSection: number }).barInSection, 40);
});

test('turning endless off cues the next section; the jump ends the endless click and the song plays out', () => {
  const h = harness({ track: song, countIn: 0, hold: true });
  h.ticks(10 * BAR);
  h.engine.setHold(false);
  assert.equal(h.engine.holding, true, 'stays endless until the jump');
  h.ticks(3 * BAR);
  assert.deepEqual(h.said.map((s) => s.word), ['verse', '1']);
  assert.equal(h.engine.holding, false);
  h.ticks(10 * BAR);
  assert.equal((h.engine as unknown as { ended: boolean }).ended, true);
});

test('tapping a section during endless cues it and leaves the endless click with the jump', () => {
  const h = harness({ track: song, countIn: 0, hold: true });
  h.ticks(5 * BAR);
  h.engine.jumpTo(0);
  h.ticks(3 * BAR);
  // "Intro" on the next bar line; two bars later the jump, and the 2-bar intro's first bar already cues the verse
  assert.deepEqual(h.said.map((s) => s.word), ['intro', 'verse', '1']);
  assert.equal(h.engine.holding, false);
  assert.equal((h.engine as unknown as { songPos: number }).songPos, 0);
});

// ---- helpers for the cue / jump tests ------------------------------------------------------

const words = (h: Harness) => h.said.map((s) => `${s.word}@${s.bar}`);
const ended = (h: Harness) => (h.engine as unknown as { ended: boolean }).ended;
const songPos = (h: Harness) => (h.engine as unknown as { songPos: number }).songPos;

// ---- Q2: a section tapped in the last bars of a song is cued and jumped to ------------------

const short: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 4 }, { kind: 'chorus', bars: 4 }] };

test('a section tapped during the last bar is cued and jumped to; the song does not end', () => {
  const h = harness({ track: short, countIn: 0 });
  h.ticks(7 * BAR + 3);                    // inside bar 8, the last bar of the song
  h.engine.jumpTo(0);
  h.ticks(BAR + 1);                        // into bar 9: the cue
  assert.deepEqual(words(h), ['chorus@4', 'verse@9', '1@9']);
  assert.equal(ended(h), false);
  h.ticks(BAR);                            // bar 10: the jump lands, one bar after the cue
  assert.equal(songPos(h), 0);
  assert.equal(ended(h), false);
  h.ticks(10 * BAR);
  assert.equal(ended(h), true, 'and the song plays out after the jump');
});

test('a section tapped in the second-last bar is cued, jumped to, and the click does not stop', () => {
  const h = harness({ track: short, countIn: 0 });
  h.ticks(6 * BAR + 3);                    // inside bar 7
  h.engine.jumpTo(0);
  h.ticks(2 * BAR + 1);                    // bar 8 cues, bar 9 (which would have ended the song) jumps
  assert.deepEqual(words(h).slice(-2), ['verse@8', '1@8']);
  assert.equal(ended(h), false);
  assert.equal(songPos(h), 0);
  h.ticks(BAR);
  assert.equal(ended(h), false);
});

test('without a tap the song still ends on the bar line after its last bar', () => {
  const h = harness({ track: short, countIn: 0 });
  h.ticks(8 * BAR);
  assert.equal(ended(h), false);
  h.ticks(1);
  assert.equal(ended(h), true);
});

// ---- Q6: cues are spoken CUE_LEAD_BARS bars before the section, across short sections -------

test('cue after a 1-bar section: Verse 2 is still spoken one bar ahead', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'chorus', bars: 8 }, { kind: 'interlude', bars: 1 }, { kind: 'verse', n: 2, bars: 8 }] };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(10 * BAR);
  // verse starts at bar 10, so its cue is at bar 9; the interlude (bar 9) is cued at bar 8
  assert.deepEqual(words(h), ['interlude@8', 'verse@9', '2@9']);
});

test('two 1-bar sections in a row: one cue word per bar line, each one bar ahead', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 8 }, { kind: 'interlude', bars: 1 }, { kind: 'tag', bars: 1 }, { kind: 'chorus', bars: 8 }] };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(11 * BAR);
  // interlude starts at bar 9, tag at 10, chorus at 11
  assert.deepEqual(words(h), ['interlude@8', 'tag@9', 'chorus@10']);
});

test('a section starting after a 1-bar intro is cued on the first bar line; the first section gets no cue', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'intro', bars: 1 }, { kind: 'verse', n: 1, bars: 4 }, { kind: 'chorus', bars: 4 }] };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(6 * BAR);
  assert.deepEqual(words(h), ['verse@1', '1@1', 'chorus@5']);
});

test('a manual jump takes priority over the automatic cue on the same bar line', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }, { kind: 'chorus', bars: 4 }, { kind: 'bridge', bars: 4 }] };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(BAR + 3);                        // inside bar 2
  h.engine.jumpTo(2);
  h.ticks(2 * BAR);
  assert.deepEqual(words(h), ['bridge@3']);
  h.ticks(2 * BAR);                        // the jump lands at bar 5 (bridge), no stale chorus cue follows
  assert.equal(songPos(h), 2);
});

// ---- Q3: start() and stop() racing ---------------------------------------------------------

function startable() {
  let gate!: () => void;
  const open = new Promise<void>((resolve) => { gate = resolve; });
  let gains = 0;
  const engine = new ClickEngine();
  engine.voices.ready = () => open;
  Object.assign(engine as unknown as Record<string, unknown>, {
    ctx: { ...fakeCtx, createGain: () => { gains++; return node(); } },
  });
  const opts: PlayOptions = { track: song, bpm: 120, meter: '4/4', countIn: 1, subdivision: false, voice: true, startIndex: 0 };
  return { engine, opts, release: gate, gains: () => gains };
}

test('a stop during a slow start leaves the engine stopped', async () => {
  const s = startable();
  const started = s.engine.start(s.opts);
  s.engine.stop();                         // the voices are still loading
  s.release();
  assert.equal(await started, false);
  assert.equal(s.engine.playing, false);
  s.engine.stop();
});

test('two overlapping starts: only the last one runs, with one output node and one draw loop', async () => {
  const s = startable();
  const before = rafRequests;
  const first = s.engine.start(s.opts);
  const second = s.engine.start(s.opts);
  s.release();
  assert.deepEqual([await first, await second], [false, true]);
  assert.equal(s.engine.playing, true);
  assert.equal(s.gains(), 1, 'no orphaned output node');
  assert.equal(rafRequests - before, 1, 'one animation-frame loop');
  s.engine.stop();
  assert.equal(s.engine.playing, false);
});

test('a plain start resolves true', async () => {
  const s = startable();
  s.release();
  assert.equal(await s.engine.start(s.opts), true);
  s.engine.stop();
});

test('6/8 with 8th notes: six even clicks, only the first accented; without: clicks on 1 and 4 only', () => {
  const six: Track = { bpm: 75, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] };
  const levels = (eighths: boolean) => {
    const h = harness({ track: six, countIn: 0, subdivision: eighths });
    const out: number[] = [];
    (h.engine as unknown as { click: (t: number, l: number) => void }).click = (_t, l) => { out.push(l); };
    h.ticks(6);
    return out;
  };
  assert.deepEqual(levels(true), [2, 1, 1, 1, 1, 1]);
  assert.deepEqual(levels(false), [2, 1]);
});

test('4/4 with 8th notes: quiet clicks between the beats; without: beats only', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const levels = (eighths: boolean) => {
    const h = harness({ track: four, countIn: 0, subdivision: eighths });
    const out: number[] = [];
    (h.engine as unknown as { click: (t: number, l: number) => void }).click = (_t, l) => { out.push(l); };
    h.ticks(8);
    return out;
  };
  assert.deepEqual(levels(true), [2, 0, 1, 0, 1, 0, 1, 0]);
  assert.deepEqual(levels(false), [2, 1, 1, 1]);
});

test('click pattern: each beat sounds accented, normal or not at all; a change is heard from the next click', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  // ticks 0..7: beat 1 normal, beat 2 accent, beat 3 mute, beat 4 default (normal)
  const h = harness({ track: four, countIn: 0, subdivision: false, clicks: ['normal', 'normal', 'accent', 'normal', 'mute', 'normal', 'normal', 'normal'] });
  const out: number[] = [];
  (h.engine as unknown as { click: (t: number, l: number) => void }).click = (_t, l) => { out.push(l); };
  h.ticks(BAR);
  assert.deepEqual(out, [1, 2, 1]);
  h.engine.setClicks(null);
  h.ticks(BAR);
  assert.deepEqual(out.slice(3), [2, 1, 1, 1]);
});

test('click pattern with 8th notes: a muted beat also silences its 8th; an accent stays on the beat only', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  // beat 1 accent (default), beat 2 accent, beat 3 mute, beat 4 normal
  const h = harness({ track: four, countIn: 0, subdivision: true, clicks: ['accent', 'normal', 'accent', 'normal', 'mute', 'normal', 'normal', 'normal'] });
  const out: number[] = [];
  (h.engine as unknown as { click: (t: number, l: number) => void }).click = (_t, l) => { out.push(l); };
  h.ticks(BAR);
  // 1 + | 2 + | (3 +) | 4 +
  assert.deepEqual(out, [2, 0, 2, 0, 1, 0]);
});

test('click pattern belongs to the song: the next song plays its own pattern, or the default when it has none', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const h = harness({ track: four, countIn: 0, subdivision: false, clicks: ['accent', 'normal', 'mute', 'normal', 'mute', 'normal', 'mute', 'normal'] });
  const out: number[] = [];
  (h.engine as unknown as { click: (t: number, l: number) => void }).click = (_t, l) => { out.push(l); };
  h.ticks(BAR);
  assert.deepEqual(out, [2]);
  // a song without a pattern of its own (clicks left out) takes over on the bar line
  h.engine.switchAtBarEnd({ track: four, bpm: 120, meter: '4/4', countIn: 0, subdivision: false, voice: true, startIndex: 0 });
  h.ticks(BAR);
  assert.deepEqual(out.slice(1), [2, 1, 1, 1]);
});

test('click pattern for another meter is ignored (default accent on 1)', () => {
  const h = harness({ track: song, countIn: 0, subdivision: false, clicks: ['mute', 'mute', 'mute'] });
  const out: number[] = [];
  (h.engine as unknown as { click: (t: number, l: number) => void }).click = (_t, l) => { out.push(l); };
  h.ticks(BAR);
  assert.deepEqual(out, [2, 1, 1, 1]);
});

test('fast 6/8 counts a pickup "6 · · 4 5 6 | 1 · · 4 5 6"; very fast counts two bars as "4 2 3 4"; slow 6/8 every 8th', () => {
  const fast = harness({ track: { bpm: 190, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] }, countIn: 2 });
  fast.ticks(12);
  assert.deepEqual(fast.said.map((s) => s.word), ['6', '4', '5', '6', '1', '4', '5', '6']);
  assert.equal(fast.bar(), 1, 'the song starts after the 2 count-in bars');
  const veryFast = harness({ track: { bpm: 240, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] }, countIn: 1 });
  (veryFast.engine as unknown as { load: (o: PlayOptions) => void }).load({ track: { bpm: 240, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] }, bpm: 240, meter: '6/8', countIn: 1, subdivision: true, voice: true, startIndex: 0 });
  veryFast.ticks(12);
  assert.deepEqual(veryFast.said.map((s) => s.word), ['4', '2', '3', '4'], 'a 1-bar count-in becomes 2 bars');
  assert.equal(veryFast.bar(), 1);
  const slow = harness({ track: { bpm: 100, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] }, countIn: 1 });
  slow.ticks(6);
  assert.deepEqual(slow.said.map((s) => s.word), ['6', '2', '3', '4', '5', '6']);
});

test('switching songs: the playing song finishes its bar, the next one starts on the bar line with its count-in', () => {
  const a: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 8 }] };
  const b: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'chorus', bars: 8 }] };
  const h = harness({ track: a, countIn: 0 });
  const e = h.engine as unknown as { opts: { track: Track }; barNumber: number; tickInBar: number };
  h.ticks(BAR + 3);                           // in the middle of bar 2
  h.engine.switchAtBarEnd({ track: b, bpm: 120, meter: '4/4', countIn: 1, subdivision: false, voice: true, startIndex: 0 });
  h.ticks(BAR - 3);                           // up to the last tick of bar 2: still song a
  assert.equal(e.opts.track, a);
  h.ticks(1);                                 // the bar line: song b, count-in bar
  assert.equal(e.opts.track, b);
  assert.equal(h.engine.switchPending, false);
  h.ticks(BAR - 1);
  assert.deepEqual(h.said.map((s) => s.word), ['4', '2', '3', '4']);
});

test('section cues switched off: the count-in is still spoken, the cue is silent but the song plays on', () => {
  const h = harness({ track: song, countIn: 1, cues: false });
  h.ticks(BAR + 20 * BAR);
  assert.deepEqual(h.said.map((s) => s.word), ['4', '2', '3', '4']);
  assert.equal((h.engine as unknown as { ended: boolean }).ended, true);
});

// ---- recording ------------------------------------------------------------------------------

/** A started engine (start() itself, not the harness) on a fake clock at `now` seconds, in free play at 120 BPM 4/4. */
async function startedAt(now: number, opts: Partial<PlayOptions>, outputLatency = 0) {
  const engine = new ClickEngine();
  const ctx = { ...fakeCtx, currentTime: now, outputLatency };
  const e = engine as unknown as Record<string, unknown>;
  e.unlock = async () => { e.ctx = ctx; return ctx; };
  (engine.voices as unknown as { ready: () => Promise<void>; play: () => void }).ready = async () => {};
  (engine.voices as unknown as { play: () => void }).play = () => {};
  await engine.start({ track: null, bpm: 120, meter: '4/4', countIn: 0, subdivision: false, voice: true, cues: false, startIndex: 0, ...opts });
  return { engine, ctx, e };
}
const close = (a: number | null, b: number, msg?: string) => assert.ok(a !== null && Math.abs(a - b) < 0.01, `${msg ?? ''} ${a} ≈ ${b}`);

test('recording: a start on a tap joins the click in step with it; bar 1 is the moment of the tap', async () => {
  // 120 BPM 4/4: an 8th is 0.25 s, a bar 2 s. The tap was 0.1 s ago (audio clock now at 10 s).
  const { engine, e } = await startedAt(10, { startAt: performance.now() - 100 });
  try {
    // the first tick that can still be scheduled (50 ms ahead) is the 8th after the tap: 9.9 + 0.25 (it is
    // scheduled at once, so the next one is due)
    close(e.nextTickTime as number - 0.25, 10.15, 'first tick');
    assert.equal(e.barNumber, 1);
    close(engine.barPositionAt(performance.now()), 0.05, 'bar position now');
    close(engine.barPositionAt(performance.now() - 100), 0, 'bar position at the tap');
    close(engine.barPositionAt(performance.now() + 4000), 2.05, 'four seconds on');
  } finally { engine.stop(false); }
});

test('recording: output latency is allowed for, so the click is heard with the tap', async () => {
  const { engine, e } = await startedAt(10, { startAt: performance.now() }, 0.2);
  try {
    // heard at the tap (10 s) means scheduled 0.2 s earlier: the grid runs from 9.8
    const first = (e.nextTickTime as number) - 0.25;
    const steps = (first - 9.8) / 0.25;
    close(steps - Math.round(steps), 0, 'on the grid');
    close(engine.barPositionAt(performance.now()), 0, 'heard position at the tap');
  } finally { engine.stop(false); }
});

test('recording: nudging moves the click and the bar grid with it', async () => {
  const { engine, e } = await startedAt(10, { startAt: performance.now() });
  try {
    const before = e.nextTickTime as number;
    engine.nudge(0.02);
    close(e.nextTickTime as number, before + 0.02, 'later');
    close(engine.barPositionAt(performance.now()), -0.01, 'the bar line moved 20 ms later');
    engine.nudge(-0.04);
    close(engine.barPositionAt(performance.now()), 0.01, 'and earlier');
  } finally { engine.stop(false); }
});

test('recording with a count-in: positions before bar 1 are negative; stopped, there is no position', async () => {
  const { engine } = await startedAt(10, { countIn: 1 });
  try {
    // no startAt: the first tick (count-in bar 0) is scheduled 0.3 s ahead, bar 1 two seconds later
    close(engine.barPositionAt(performance.now()), -1.15, 'in the count-in');
  } finally { engine.stop(false); }
  assert.equal(engine.barPositionAt(performance.now()), null);
});

// ---- interruptions (iOS: the app went to the background) ------------------------------------

/** Engines that create their own context, from a fake AudioContext class whose state the test can change. */
function interruptible() {
  const made: FakeContext[] = [];
  class FakeContext {
    currentTime = 0; outputLatency = 0; state = 'suspended'; destination = {}; closed = false;
    private listeners: (() => void)[] = [];
    constructor() { made.push(this); }
    createGain = node; createOscillator = node;
    addEventListener(_type: string, l: () => void) { this.listeners.push(l); }
    set(state: string) { this.state = state; this.listeners.forEach((l) => l()); }
    async resume() { this.set('running'); }
    async close() { this.closed = true; this.set('closed'); }
  }
  (globalThis as unknown as Record<string, unknown>).AudioContext = FakeContext;
  const engine = new ClickEngine();
  (engine.voices as unknown as { ready: () => Promise<void> }).ready = async () => {};
  const opts: PlayOptions = { track: null, bpm: 120, meter: '4/4', countIn: 0, subdivision: false, voice: false, startIndex: 0 };
  return { engine, opts, made };
}

test('a context that was interrupted while stopped is replaced by the next start', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  engine.stop();
  made[0].set('interrupted');              // the app went to the background
  made[0].set('running');                  // ... and iOS says all is well again
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2, 'a fresh context');
  assert.equal((engine as unknown as { ctx: unknown }).ctx, made[1]);
  engine.stop();
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2, 'which is kept while nothing interrupts it');
  engine.stop();
});

test('an interruption while the click runs keeps the context; a touch resumes it, the next start replaces it', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  made[0].set('interrupted');
  await engine.unlock();                   // a touch anywhere
  assert.equal(made.length, 1);
  assert.equal(made[0].state, 'running');
  assert.equal(engine.playing, true);
  assert.equal(await engine.start(opts), true);   // Play again (start stops the running click first)
  assert.equal(made.length, 2);
  engine.stop();
});

test('replacing the context cancels a start that was still waiting on the old one', async () => {
  const { engine, opts, made } = interruptible();
  await engine.unlock();
  let gate!: () => void;
  engine.voices.ready = () => new Promise<void>((resolve) => { gate = resolve; });
  const slow = engine.start(opts);
  await new Promise<void>((resolve) => setTimeout(resolve, 5));   // start() has its audio and is now waiting for the voices
  made[0].set('interrupted');
  await engine.unlock();                   // a touch: the interrupted context is replaced
  gate();
  assert.equal(await slow, false);
  assert.equal(engine.playing, false);
  assert.equal(made.length, 2);
});

// ---- the phone took the sound away while the click ran, or will not start it -----------------------

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

test('an interruption that does not end stops the click and says so; the next start gets a fresh context', async () => {
  const { engine, opts, made } = interruptible();
  const seen: string[] = [];
  engine.onAudioStatus((s) => seen.push(s));
  assert.equal(await engine.start(opts), true);
  made[0].set('interrupted');              // another app plays sound, and it stays that way
  assert.equal(engine.playing, true, 'a short hiccup is tolerated');
  await wait(650);
  assert.equal(engine.playing, false, 'no silent "playing" screen');
  assert.equal(engine.audioStatus, 'interrupted');
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2, 'a fresh context');
  assert.equal(engine.audioStatus, 'ok');
  assert.deepEqual(seen, ['interrupted', 'ok']);
  engine.stop();
});

test('a hiccup that ends within half a second leaves the click running', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  made[0].set('interrupted');
  made[0].set('running');                  // headphones plugged in: back at once
  made[0].currentTime = 5;                 // and the clock moves
  await wait(650);
  assert.equal(engine.playing, true);
  assert.equal(engine.audioStatus, 'ok');
  engine.stop();
});

test('a phone that refuses to start the audio device is reported, and Play can be tried again', async () => {
  const { engine, opts, made } = interruptible();
  await engine.unlock();
  made[0].set('interrupted');              // stale: the next start replaces it
  // the replacement context refuses to resume
  const Fake = (globalThis as unknown as { AudioContext: new () => { resume(): Promise<void> } }).AudioContext;
  let refuse = true;
  (globalThis as unknown as Record<string, unknown>).AudioContext = class extends Fake {
    async resume() { if (refuse) throw new Error('Failed to start the audio device'); return super.resume(); }
  };
  assert.equal(await engine.start(opts), false);
  assert.equal(engine.playing, false);
  assert.equal(engine.audioStatus, 'blocked');
  refuse = false;
  assert.equal(await engine.start(opts), true, 'the next Play tries again with a new context');
  assert.equal(engine.audioStatus, 'ok');
  engine.stop();
});

test('a start whose audio clock never moves is called off instead of playing in silence, and the app tries to get the sound back', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  assert.equal(made[0].currentTime, 0);    // the fake clock stands still, like a device that did not start
  await wait(950);
  assert.equal(engine.playing, false, 'no silent "playing" screen');
  assert.equal(engine.audioStatus, 'recovering');
  // every rebuilt output stands still too: after the last one the app says so
  await wait(3600);
  assert.equal(engine.playing, false);
  assert.equal(engine.audioStatus, 'blocked');
  assert.ok(made.length >= 3, 'the audio output was rebuilt, more than once');
  assert.ok(made.slice(0, -1).every((c) => c.closed), 'and each one let go of before the next');
  assert.equal(engine.blockedInARow, 1);
  assert.equal(await engine.start(opts), true, 'it begins again, still silent');
  assert.equal(engine.blockedInARow, 1, 'which does not count as sound');
  engine.stop();
});

test('a start whose audio clock moves is left alone', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  made[0].currentTime = 0.4;
  await wait(950);
  assert.equal(engine.playing, true);
  assert.equal(engine.audioStatus, 'ok');
  engine.stop();
});

// ---- the app gets the sound back by itself -------------------------------------------------------

type Behaviour = 'refuse' | 'hang' | 'frozen' | 'shakeable' | 'runs';
interface FakeLike { state: string; closed: boolean; currentTime: number; set(state: string): void; resume(): Promise<void>; close(): Promise<void> }

/**
 * The contexts made from now on behave as listed (the last entry for all further ones):
 * 'refuse': resume() fails like an iPhone that does not start its audio device; 'hang': resume() never answers;
 * 'frozen': says running, the clock stands still; 'shakeable': the same until it was suspended and resumed;
 * 'runs': the clock moves. Returns what happened, in order.
 */
function contexts(kinds: Behaviour[]): string[] {
  const events: string[] = [];
  const Fake = (globalThis as unknown as { AudioContext: new () => FakeLike }).AudioContext;
  let made = 0;
  const moving = (ctx: FakeLike) => Object.defineProperty(ctx, 'currentTime', { get: () => performance.now() / 1000, set: () => undefined, configurable: true });
  (globalThis as unknown as Record<string, unknown>).AudioContext = class extends Fake {
    private kind: Behaviour;
    private wasSuspended = false;
    constructor() {
      super();
      this.kind = kinds[Math.min(made++, kinds.length - 1)];
      events.push('new');
      if (this.kind === 'runs') moving(this);
    }
    async resume() {
      if (this.kind === 'refuse') throw new Error('Failed to start the audio device');
      if (this.kind === 'hang') return new Promise<void>(() => undefined);
      if (this.kind === 'shakeable' && this.wasSuspended) moving(this);
      return super.resume();
    }
    async suspend() { this.wasSuspended = true; this.set('suspended'); }
    async close() { events.push('close'); return super.close(); }
  };
  return events;
}

test('a refused start is repeated by the app itself on a rebuilt audio output, and the click starts', async () => {
  const { engine, opts, made } = interruptible();
  contexts(['refuse', 'runs']);
  const seen: string[] = [];
  engine.onAudioStatus((s) => seen.push(s));
  assert.equal(await engine.start(opts), true, 'the same Play ends with a running click');
  assert.equal(engine.playing, true);
  assert.equal(made.length, 2);
  assert.equal(made[0].closed, true, 'the refused output was let go of before the new one was made');
  assert.deepEqual(seen, ['recovering', 'ok']);
  assert.equal(engine.blockedInARow, 0);
  assert.ok(engine.audioLog().some((l) => l.includes('Failed to start the audio device')), 'the log says what the phone answered');
  engine.stop();
});

test('a start the phone never answers is not waited for for ever', async () => {
  const { engine, opts, made } = interruptible();
  contexts(['hang', 'runs']);
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2);
  assert.equal(engine.audioStatus, 'ok');
  engine.stop();
});

test('a click that started in silence starts again by itself once the sound is back', async () => {
  const { engine, opts, made } = interruptible();
  contexts(['frozen', 'runs']);
  const seen: string[] = [];
  engine.onAudioStatus((s) => seen.push(s));
  assert.equal(await engine.start(opts), true);
  await wait(2700);                        // noticed, suspend and resume tried, rebuilt, started
  assert.equal(engine.playing, true);
  assert.equal(made.length, 2);
  assert.deepEqual(seen, ['recovering', 'ok']);
  engine.stop();
});

test('an audio output whose clock stands still is first suspended and resumed, and kept when that helps', async () => {
  const { engine, opts, made } = interruptible();
  contexts(['shakeable']);
  assert.equal(await engine.start(opts), true);
  await wait(1700);
  assert.equal(engine.playing, true);
  assert.equal(made.length, 1, 'no rebuild needed');
  assert.equal(engine.audioStatus, 'ok');
  engine.stop();
});

test('Stop while the sound is being brought back calls it off', async () => {
  const { engine, opts } = interruptible();
  contexts(['refuse', 'refuse', 'runs']);
  const starting = engine.start(opts);
  await wait(100);
  assert.equal(engine.audioStatus, 'recovering');
  engine.stop();
  assert.equal(engine.audioStatus, 'ok', 'no notice left behind');
  assert.equal(await starting, false);
  await wait(1500);
  assert.equal(engine.playing, false, 'and nothing starts later');
});

test('starts that end without sound are counted until one works', async () => {
  const { engine, opts } = interruptible();
  contexts(['refuse']);
  assert.equal(await engine.start(opts), false);
  assert.equal(engine.blockedInARow, 1);
  engine.setAudioStatus('ok');             // the notice was dismissed
  assert.equal(await engine.start(opts), false);
  assert.equal(engine.blockedInARow, 2, 'the notice now also offers to reload');
  contexts(['runs']);
  assert.equal(await engine.start(opts), true);
  assert.equal(engine.blockedInARow, 2, 'a start alone proves nothing yet');
  await wait(750);
  assert.equal(engine.blockedInARow, 0, 'its clock moves: there is sound');
  engine.stop();
});

test('on an iPhone a rebuild lets go of everything first: session type, then the old output, then a new one', async () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const { engine, opts, made } = interruptible();
  const events = contexts(['frozen']);
  let type = 'auto';
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5,
      audioSession: { get type() { return type; }, set type(v: string) { type = v; events.push(`session ${v}`); } },
    },
  });
  try {
    assert.equal(await engine.start(opts), true);
    engine.stop();
    made[0].set('interrupted');            // another app took the sound
    events.length = 0;
    assert.equal(await engine.start(opts), true);
    assert.deepEqual(events, ['session auto', 'close', 'session playback', 'new']);
    assert.match(engine.audioLog()[0], /iOS 18\.5/);
    engine.stop();
  } finally {
    if (before) Object.defineProperty(globalThis, 'navigator', before);
    else delete (globalThis as unknown as Record<string, unknown>).navigator;
  }
});

/** Runs `body` as if on an iPhone, with a Date.now() it can move on. */
async function onIPhone(body: (later: (ms: number) => void) => Promise<void>) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const realNow = Date.now;
  let ahead = 0;
  Date.now = () => realNow() + ahead;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 },
  });
  try { await body((ms) => { ahead += ms; }); } finally {
    Date.now = realNow;
    if (before) Object.defineProperty(globalThis, 'navigator', before);
    else delete (globalThis as unknown as Record<string, unknown>).navigator;
  }
}

test('on an iPhone Play sets the sound up anew: something may have been plugged in, which the phone does not tell', async () => {
  await onIPhone(async (later) => {
    const { engine, opts, made } = interruptible();
    await engine.unlock();                 // a touch when the app was opened
    later(60_000);                         // the in-ear transmitter is plugged in; the context keeps saying 'running'
    assert.equal(await engine.start(opts), true);
    assert.equal(made.length, 2, 'an output made for the device in use now');
    assert.equal(made[0].closed, true);
    later(60_000);                         // plugged in while the click runs: Stop and Play is enough
    engine.stop();
    assert.equal(await engine.start(opts), true);
    assert.equal(made.length, 3);
    engine.stop();
  });
});

test('on an iPhone the output made by the touch on Play itself is kept, and so is the one a recording joins on', async () => {
  await onIPhone(async (later) => {
    const { engine, opts, made } = interruptible();
    const touch = engine.unlock();         // the window's click listener runs just before the button's
    assert.equal(await engine.start(opts), true);
    await touch;
    assert.equal(made.length, 1);
    engine.stop();
    later(60_000);
    assert.equal(await engine.start({ ...opts, startAt: performance.now() }), true);
    assert.equal(made.length, 1, 'its clock is already running');
    engine.stop();
  });
});

test('elsewhere Play keeps the audio output it has', async () => {
  const { engine, opts, made } = interruptible();
  const realNow = Date.now;
  try {
    await engine.unlock();
    Date.now = () => realNow() + 60_000;
    assert.equal(await engine.start(opts), true);
    assert.equal(made.length, 1);
    engine.stop();
  } finally { Date.now = realNow; }
});

test('free play: a new tempo is heard from the next click, a new time from the next bar line', () => {
  const h = loaded(null, { bpm: 100, meter: '4/4' });
  h.ticks(3);
  h.engine.setFree(120, '4/4');
  h.ticks(5);                              // the rest of the bar
  h.engine.setFree(120, '3/4');
  h.ticks(4);
  const f = h.frames();
  for (const x of f.slice(0, 3)) near(x.gap, 0.3, 'at 100');
  for (const x of f.slice(3, 8)) near(x.gap, 0.25, 'at 120, in the same bar');
  assert.equal(f[7].meter.num, 4);
  assert.equal(f[8].meter.num, 3, 'the new time starts with the next bar');
});

// ---- time and tempo changes per section -------------------------------------------------------

type QueuedFrame = Frame & { time: number };

/** A harness whose song was set up by load() itself (start section, its meter and tempo), with the clicks recorded. */
function loaded(track: Track | null, extra: Partial<PlayOptions> = {}) {
  const opts: PlayOptions = { track, bpm: 120, meter: '4/4', countIn: 0, subdivision: false, voice: true, startIndex: 0, ...extra };
  const h = harness(opts);
  const e = h.engine as unknown as { load: (o: PlayOptions) => void; queue: QueuedFrame[]; click: (t: number, l: number) => void };
  e.load(opts);
  const clicks: { time: number; level: number }[] = [];
  e.click = (time, level) => { clicks.push({ time, level }); };
  /** Every scheduled tick (count-in included), with the time until the next one. */
  const frames = () => e.queue.map((f, i) => ({ ...f, gap: (e.queue[i + 1]?.time ?? (h.engine as unknown as { nextTickTime: number }).nextTickTime) - f.time }));
  return { ...h, clicks, frames };
}
const near = (a: number, b: number, msg?: string) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} ≈ ${b}`);
/** Ticks per bar, in the order the bars are played (count-in bars included). */
const ticksPerBar = (frames: QueuedFrame[]) => {
  const out: number[] = [];
  for (const f of frames) if (f.tick === 0) out.push(f.meter.ticks);
  return out;
};

test('a section in another time: the clicks per bar change at the section start and change back', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 2 }, { kind: 'chorus', bars: 2, meter: '3/4' }, { kind: 'verse', bars: 2 }] };
  const h = loaded(t);
  h.ticks(6 * BAR);                        // 2 x 8 + 2 x 6 + 2 x 8 ticks, and on into the end
  const f = h.frames();
  assert.deepEqual(ticksPerBar(f), [8, 8, 6, 6, 8, 8]);
  assert.deepEqual(f.filter((x) => x.tick === 0).map((x) => x.meter.num), [4, 4, 3, 3, 4, 4]);
  // beats heard per bar (8th notes off): 4 4 3 3 4 4
  const perBar = f.filter((x) => x.tick === 0).map((x) => h.clicks.filter((c) => c.time >= x.time - 1e-9 && c.time < x.time + x.meter.ticks * x.gap - 1e-9).length);
  assert.deepEqual(perBar, [4, 4, 3, 3, 4, 4]);
  assert.equal(ended(h), true);
});

test('tick spacing follows each section\'s tempo; a 6/8 section without a tempo keeps the 8th-note speed', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 1 }, { kind: 'chorus', bars: 1, bpm: 60 }, { kind: 'bridge', bars: 1, meter: '6/8' }, { kind: 'verse', bars: 1 }] };
  const h = loaded(t);
  h.ticks(8 + 8 + 6 + 8);
  const f = h.frames();
  for (const x of f.filter((x) => x.sectionIndex === 0)) near(x.gap, 0.25, 'verse at 120');
  for (const x of f.filter((x) => x.sectionIndex === 1)) { near(x.gap, 0.5, 'chorus at 60'); assert.equal(x.bpm, 60); }
  for (const x of f.filter((x) => x.sectionIndex === 2)) { near(x.gap, 0.25, '6/8 at 240 8ths = the same 8th speed'); assert.equal(x.bpm, 240); assert.equal(x.meter.ticks, 6); }
  for (const x of f.filter((x) => x.sectionIndex === 3)) { near(x.gap, 0.25, 'back to the song'); assert.equal(x.bpm, 120); }
});

// 4/4 at 120 slowing to 60 over one bar (8 ticks): tick k plays at 120 - 60 (k + 0.5) / 8, an 8th lasting 30 / tempo
const RAMP_TEMPOS = [116.25, 108.75, 101.25, 93.75, 86.25, 78.75, 71.25, 63.75];
const RAMP_SECONDS = RAMP_TEMPOS.reduce((s, b) => s + 30 / b, 0);

test('a gradual change: the tick spacing grows steadily over the last bar and the next section starts exactly at its tempo', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'bridge', bars: 2, ramp: { bars: 1 } }, { kind: 'chorus', bars: 1, bpm: 60 }] };
  const h = loaded(t);
  h.ticks(3 * BAR);
  const f = h.frames();
  const bar1 = f.slice(0, 8), bar2 = f.slice(8, 16), next = f.slice(16, 24);
  for (const x of bar1) { near(x.gap, 0.25); assert.equal(x.ramping, false); }
  bar2.forEach((x, k) => { near(x.bpm, RAMP_TEMPOS[k], `ramp tick ${k}`); near(x.gap, 30 / RAMP_TEMPOS[k]); assert.equal(x.ramping, true); });
  for (let k = 1; k < 8; k++) assert.ok(bar2[k].gap > bar2[k - 1].gap, 'spacing grows monotonically');
  near(next[0].time, 2 + RAMP_SECONDS, 'the chorus starts where the ramp ends');
  for (const x of next) { near(x.gap, 0.5); assert.equal(x.bpm, 60); assert.equal(x.ramping, false); }
  near(next[0].time + 4, durationSeconds(t), 'the engine and durationSeconds agree');
});

test('a gradual change at the end of the song heads for ramp.to and the song ends where durationSeconds says', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 2, ramp: { bars: 1, to: 60 } }] };
  const h = loaded(t);
  h.ticks(3 * BAR);
  const f = h.frames().slice(8);
  assert.equal(f.length, 8);
  f.forEach((x, k) => near(x.bpm, RAMP_TEMPOS[k]));
  // the tempo line reaches 60 at the end: half a step past the last tick
  near(f[7].bpm + (f[7].bpm - f[6].bpm) / 2, 60);
  assert.equal(ended(h), true);
  near((h.engine as unknown as { nextTickTime: number }).nextTickTime, 2 + RAMP_SECONDS);
  near(durationSeconds(t), 2 + RAMP_SECONDS);
});

test('beatBpm steps once per beat plate during a gradual change', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } }] };
  const h = loaded(t);
  h.ticks(BAR);
  assert.deepEqual(h.frames().map((x) => x.beatBpm), [116.25, 116.25, 101.25, 101.25, 86.25, 86.25, 71.25, 71.25]);
});

test('a jump lands in the target section\'s time and tempo from its first bar', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }, { kind: 'bridge', bars: 4 }, { kind: 'chorus', bars: 4, meter: '3/4', bpm: 90 }] };
  const h = loaded(t);
  h.ticks(3);                              // inside bar 1
  h.engine.jumpTo(2);
  h.ticks(BAR - 3 + BAR + 6);              // bar 2 cues, bar 3 is the chorus
  const f = h.frames();
  assert.deepEqual(words(h), ['chorus@2']);
  const landed = f.filter((x) => x.bar === 3);
  assert.equal(landed.length, 6);
  for (const x of landed) { assert.equal(x.sectionIndex, 2); assert.equal(x.meter.num, 3); assert.equal(x.bpm, 90); near(x.gap, 1 / 3); }
  for (const x of f.filter((x) => x.bar === 2)) { assert.equal(x.meter.ticks, 8); near(x.gap, 0.25, 'the cue bar stays in the old time'); }
});

test('a jump asked for during a gradual change stops the change: the tempo stays until the jump lands', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 2 }, { kind: 'bridge', bars: 2, ramp: { bars: 2 } }, { kind: 'chorus', bars: 2, bpm: 60 }] };
  const h = loaded(t);
  h.ticks(2 * BAR + 4);                    // halfway through the bridge's first bar, the ramp is running
  h.engine.jumpTo(0);
  h.ticks(BAR + BAR + 1);
  const f = h.frames();
  const frozen = f[2 * BAR + 3].bpm;         // the last tick before the tap
  assert.ok(frozen < 120 && frozen > 60);
  for (const x of f.slice(2 * BAR + 4, 4 * BAR)) { assert.equal(x.bpm, frozen); assert.equal(x.ramping, false); }
  assert.equal(f[4 * BAR].sectionIndex, 0);
  assert.equal(f[4 * BAR].bpm, 120, 'the target starts at its own tempo');
});

test('the count-in from a later section uses that section\'s time and tempo', () => {
  const t: Track = { bpm: 72, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }, { kind: 'chorus', bars: 4, meter: '6/8', bpm: 100 }] };
  const h = loaded(t, { startIndex: 1, countIn: 1 });
  h.ticks(6);
  const f = h.frames();
  assert.deepEqual(h.said.map((s) => s.word), ['6', '2', '3', '4', '5', '6'], 'slow 6/8 counts every 8th');
  for (const x of f) { assert.equal(x.countIn, true); assert.equal(x.meter.ticks, 6); near(x.gap, 0.6); }
  assert.equal(h.bar(), 1);
  const fromStart = loaded(t, { countIn: 1 });
  fromStart.ticks(BAR);
  assert.deepEqual(fromStart.said.map((s) => s.word), ['4', '2', '3', '4'], 'from the start: the song\'s 4/4');
});

test('endless click: no gradual change, the section\'s tempo holds bar after bar', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'bridge', bars: 2, ramp: { bars: 1 } }, { kind: 'chorus', bars: 2, bpm: 60 }] };
  const h = loaded(t, { hold: true });
  h.ticks(6 * BAR);
  for (const x of h.frames()) { assert.equal(x.bpm, 120); assert.equal(x.ramping, false); near(x.gap, 0.25); }
});

test('endless switched on during a gradual change keeps the tempo reached', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } }] };
  const h = loaded(t);
  h.ticks(3);
  h.engine.setHold(true);
  h.ticks(3 * BAR);
  const f = h.frames();
  for (const x of f.slice(3)) assert.equal(x.bpm, RAMP_TEMPOS[2]);
  assert.equal(ended(h), false);
});

test('a section in another time plays the default accents, not the song\'s click pattern', () => {
  const t: Track = { bpm: 120, meter: '6/8', sections: [{ kind: 'verse', bars: 1 }, { kind: 'chorus', bars: 1, meter: '3/4' }, { kind: 'verse', bars: 1 }] };
  // 6/8 and 3/4 both have six 8ths: the pattern (1 muted) must not be read as 3/4's
  const h = loaded(t, { clicks: ['mute', 'normal', 'normal', 'normal', 'normal', 'normal'] });
  h.ticks(18);
  assert.deepEqual(h.clicks.map((c) => c.level), [1, 2, 1, 1, 1]);
});

test('cues are spoken one bar ahead as before, also across a change of time and tempo', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 2, ramp: { bars: 1 } }, { kind: 'chorus', n: 2, bars: 2, meter: '3/4', bpm: 90 }, { kind: 'verse', n: 2, bars: 2 }] };
  const h = loaded(t);
  const times: number[] = [];
  (h.engine.voices as unknown as { play: (w: string, time: number) => void }).play = (word: string, time: number) => { h.said.push({ word, bar: h.bar() }); times.push(time); };
  h.ticks(BAR + BAR + 6 + 6);
  assert.deepEqual(words(h), ['chorus@2', '2@2', 'verse@4', '2@4']);
  const f = h.frames();
  near(times[1], f[BAR + 2].time, 'the number on beat 2 of the slowing bar');
  near(times[3], f[2 * BAR + 6 + 2].time, 'the number on beat 2 of the 3/4 bar');
});

// ---- empty sections ------------------------------------------------------------------------

test('an empty section is never announced, neither by itself nor when it is tapped; what follows it is', () => {
  const t: Track = { bpm: 68, meter: '4/4', sections: [
    { kind: 'verse', n: 2, bars: 7 }, { kind: 'empty', bars: 1, meter: '2/4' }, { kind: 'empty', bars: 2 }, { kind: 'chorus', bars: 7 }, { kind: 'chorus', bars: 8 },
  ] };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(1000);
  // 7 + 1 + 2 bars: the chorus starts at bar 11, the repeated one at bar 18; both are announced
  assert.deepEqual(words(h), ['chorus@10', 'chorus@17']);
  assert.equal(ended(h), true);
  h.engine.stop();                         // drops the timer for the song's end, else the test run waits for it

  const tapped = harness({ track: t, countIn: 0 });
  tapped.ticks(BAR + 3);                   // inside bar 2
  tapped.engine.jumpTo(2);
  tapped.ticks(2 * BAR);                   // bar 3 takes the tap, bar 4 lands
  assert.deepEqual(words(tapped), []);
  assert.equal(songPos(tapped), 2);
});

test('a short 2/4 bar as an empty section: every part is announced once, one bar ahead, and no beat is lost', () => {
  const half = { kind: 'empty', bars: 1, meter: '2/4' } as const;
  const t: Track = { bpm: 68, meter: '4/4', sections: [
    { kind: 'intro', bars: 4 }, { kind: 'verse', n: 1, bars: 7 }, half, { kind: 'interlude', bars: 2 },
    { kind: 'verse', n: 2, bars: 7 }, half, { kind: 'empty', bars: 2 }, { kind: 'chorus', bars: 7 }, { kind: 'interlude', bars: 2 },
    { kind: 'verse', n: 3, bars: 7 }, half, { kind: 'empty', bars: 1 }, { kind: 'chorus', bars: 7 }, { kind: 'instrumental', bars: 8 },
    { kind: 'verse', n: 4, bars: 7 }, half, { kind: 'tag', bars: 2 }, { kind: 'empty', bars: 2 },
    { kind: 'chorus', bars: 8 }, { kind: 'chorus', bars: 8 }, { kind: 'tag', bars: 1 }, { kind: 'outro', bars: 5 },
  ] };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(2 * 356);
  assert.equal(ended(h), false, '356 beats');
  h.ticks(1);
  assert.equal(ended(h), true);
  assert.deepEqual(words(h), [
    'verse@4', '1@4', 'interlude@12', 'verse@14', '2@14', 'chorus@24', 'interlude@31', 'verse@33', '3@33', 'chorus@42',
    'instrumental@49', 'verse@57', '4@57', 'tag@65', 'chorus@69', 'chorus@77', 'tag@85', 'outro@86',
  ]);
  h.engine.stop();
});

test('a track without time or tempo changes schedules every tick on the same grid as before', () => {
  const t: Track = { bpm: 72, meter: '4/4', sections: [{ kind: 'intro', bars: 2 }, { kind: 'verse', n: 1, bars: 3 }] };
  const h = loaded(t, { countIn: 1, subdivision: true });
  h.ticks(6 * BAR);
  let time = 0;
  for (const x of h.frames()) {
    assert.equal(x.time, time, 'bit for bit');
    assert.equal(x.bpm, 72);
    assert.equal(x.meter, h.frames()[0].meter, 'one meter object for the whole song');
    time += tickSeconds(72, x.meter);
  }
  assert.deepEqual(h.clicks.slice(0, 8).map((c) => c.level), [2, 0, 1, 0, 1, 0, 1, 0]);
});

// ---- the tempo of a playing song is changed live (sliding on the beat plates) ------------------------

test('a live tempo factor applies from the next scheduled click and is reported in the frames', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const h = loaded(t);
  h.ticks(8);
  h.engine.setTempoScale(0.5);             // half as fast
  h.ticks(8);
  h.engine.setTempoScale(1.5);
  h.ticks(8);
  const f = h.frames();
  for (const x of f.slice(0, 8)) { near(x.gap, 0.25, 'as written, 120'); assert.equal(x.bpm, 120); }
  for (const x of f.slice(8, 16)) { near(x.gap, 0.5, 'at 60'); assert.equal(x.bpm, 60); assert.equal(x.beatBpm, 60); }
  for (const x of f.slice(16, 24)) { near(x.gap, 1 / 6, 'at 180'); assert.equal(x.bpm, 180); }
  assert.equal(h.engine.tempoFactor, 1.5);
  assert.equal(h.engine.writtenBpm, 120);
});

test('a live tempo factor keeps the proportions of sections with their own tempo and of a gradual change', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 1 }, { kind: 'chorus', bars: 1, bpm: 60 }, { kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } }] };
  const h = loaded(t);
  h.engine.setTempoScale(2);
  h.ticks(24);
  const f = h.frames();
  for (const x of f.filter((x) => x.sectionIndex === 0)) near(x.gap, 0.125, 'verse at 240');
  for (const x of f.filter((x) => x.sectionIndex === 1)) { near(x.gap, 0.25, 'chorus at 120'); assert.equal(x.bpm, 120); }
  const ramp = f.filter((x) => x.sectionIndex === 2);
  ramp.forEach((x, k) => near(x.gap, 30 / (RAMP_TEMPOS[k] * 2), `ramp tick ${k} at twice its written tempo`));
});

test('a live tempo factor also changes a click without sections, from the next scheduled click', () => {
  // a song that is "click only" plays without a track, at the tempo and time handed in
  const h = loaded(null, { bpm: 190, meter: '6/8' });
  assert.equal(h.engine.writtenBpm, 190);
  h.ticks(6);
  h.engine.setTempoScale(200 / 190);       // slid up to 200
  h.ticks(12);                             // across a bar line: the tempo handed in is read again there, the factor stays
  const f = h.frames();
  for (const x of f.slice(0, 6)) { near(x.gap, 60 / 190, 'as started, 190'); assert.equal(x.bpm, 190); }
  for (const x of f.slice(6, 18)) { near(x.gap, 60 / 200, 'at 200'); near(x.bpm, 200); near(x.beatBpm, 200); }
  assert.equal(h.engine.writtenBpm, 190, 'the tempo it was started with');
  near(h.engine.tempoFactor, 200 / 190);
});

test('a live tempo factor is limited, ignored for nonsense and when nothing plays, and reset by the next start', async () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const h = loaded(t);
  h.engine.setTempoScale(100);
  assert.equal(h.engine.tempoFactor, 4);
  h.engine.setTempoScale(0.001);
  assert.equal(h.engine.tempoFactor, 0.25);
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) h.engine.setTempoScale(bad);
  assert.equal(h.engine.tempoFactor, 0.25, 'unchanged by nonsense');
  const stopped = new ClickEngine();
  stopped.setTempoScale(2);
  assert.equal(stopped.tempoFactor, 1);
  assert.equal(stopped.writtenBpm, null);
  // a real start hands in the track anew: the factor is back to 1
  const { engine, opts } = interruptible();
  await engine.start({ ...opts, track: t });
  engine.setTempoScale(1.25);
  assert.equal(engine.tempoFactor, 1.25);
  engine.stop();
  await engine.start({ ...opts, track: t });
  assert.equal(engine.tempoFactor, 1);
  engine.stop();
});
