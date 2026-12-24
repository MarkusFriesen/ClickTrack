import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ClickEngine } from './engine';
import { fakeCtx, schedulerOf, setContext, barNumber } from './engine-harness';
import type { PlayOptions } from './types';

/** A started engine (start() itself, not the harness) on a fake clock at `now` seconds, in free play at 120 BPM 4/4. */
async function startedAt(now: number, opts: Partial<PlayOptions>, outputLatency = 0) {
  const engine = new ClickEngine();
  const ctx = { ...fakeCtx, currentTime: now, outputLatency };
  const e = schedulerOf(engine);
  setContext(engine, ctx);
  (engine.voices as unknown as { ready: () => Promise<void>; play: () => void }).ready = async () => {};
  (engine.voices as unknown as { play: () => void }).play = () => {};
  await engine.start({
    track: null,
    bpm: 120,
    meter: '4/4',
    countIn: 0,
    subdivision: false,
    voice: true,
    cues: false,
    startIndex: 0,
    ...opts,
  });
  return { engine, ctx, e };
}

const close = (a: number | null, b: number, msg?: string) =>
  assert.ok(a !== null && Math.abs(a - b) < 0.01, `${msg ?? ''} ${a} ≈ ${b}`);

test('recording: a start on a tap joins the click in step with it; bar 1 is the moment of the tap', async () => {
  // 120 BPM 4/4: an 8th is 0.25 s, a bar 2 s. The tap was 0.1 s ago (audio clock now at 10 s).
  const { engine, e } = await startedAt(10, { startAt: performance.now() - 100 });
  try {
    // the first tick that can still be scheduled (50 ms ahead) is the 8th after the tap: 9.9 + 0.25 (it is
    // scheduled at once, so the next one is due)
    close(e.nextTickTime - 0.25, 10.15, 'first tick');
    assert.equal(barNumber(engine), 1);
    close(engine.barPositionAt(performance.now()), 0.05, 'bar position now');
    close(engine.barPositionAt(performance.now() - 100), 0, 'bar position at the tap');
    close(engine.barPositionAt(performance.now() + 4000), 2.05, 'four seconds on');
  } finally {
    engine.stop(false);
  }
});

test('recording: output latency is allowed for, so the click is heard with the tap', async () => {
  const { engine, e } = await startedAt(10, { startAt: performance.now() }, 0.2);
  try {
    // heard at the tap (10 s) means scheduled 0.2 s earlier: the grid runs from 9.8
    const first = e.nextTickTime - 0.25;
    const steps = (first - 9.8) / 0.25;
    close(steps - Math.round(steps), 0, 'on the grid');
    close(engine.barPositionAt(performance.now()), 0, 'heard position at the tap');
  } finally {
    engine.stop(false);
  }
});

test('recording: nudging moves the click and the bar grid with it', async () => {
  const { engine, e } = await startedAt(10, { startAt: performance.now() });
  try {
    const before = e.nextTickTime;
    engine.nudge(0.02);
    close(e.nextTickTime, before + 0.02, 'later');
    close(engine.barPositionAt(performance.now()), -0.01, 'the bar line moved 20 ms later');
    engine.nudge(-0.04);
    close(engine.barPositionAt(performance.now()), 0.01, 'and earlier');
  } finally {
    engine.stop(false);
  }
});

test('recording with a count-in: positions before bar 1 are negative; stopped, there is no position', async () => {
  const { engine } = await startedAt(10, { countIn: 1 });
  try {
    // no startAt: the first tick (count-in bar 0) is scheduled 0.3 s ahead, bar 1 two seconds later
    close(engine.barPositionAt(performance.now()), -1.15, 'in the count-in');
  } finally {
    engine.stop(false);
  }
  assert.equal(engine.barPositionAt(performance.now()), null);
});
