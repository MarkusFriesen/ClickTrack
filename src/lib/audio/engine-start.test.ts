import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ClickEngine } from './engine';
import {
  harness,
  internals,
  setContext,
  fakeCtx,
  node,
  song,
  rafRequests,
  interruptible,
  wait,
} from './engine-harness';
import type { PlayOptions } from './types';

function startable() {
  let gate!: () => void;
  const open = new Promise<void>((resolve) => {
    gate = resolve;
  });
  let gains = 0;
  const engine = new ClickEngine();
  engine.voices.ready = () => open;
  setContext(engine, {
    ...fakeCtx,
    createGain: () => {
      gains++;
      return node();
    },
  });
  const opts: PlayOptions = {
    track: song,
    bpm: 120,
    meter: '4/4',
    countIn: 1,
    subdivision: false,
    voice: true,
    startIndex: 0,
  };
  return { engine, opts, release: gate, gains: () => gains };
}

test('a stop during a slow start leaves the engine stopped', async () => {
  const s = startable();
  const started = s.engine.start(s.opts);
  s.engine.stop(); // the voices are still loading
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

test('a context that was interrupted while stopped is replaced by the next start', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  engine.stop();
  made[0].set('interrupted'); // the app went to the background
  made[0].set('running'); // ... and iOS says all is well again
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2, 'a fresh context');
  assert.equal(engine.output.context, made[1]);
  engine.stop();
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2, 'which is kept while nothing interrupts it');
  engine.stop();
});

test('an interruption while the click runs keeps the context; a touch resumes it, the next start replaces it', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  made[0].set('interrupted');
  await engine.unlock(); // a touch anywhere
  assert.equal(made.length, 1);
  assert.equal(made[0].state, 'running');
  assert.equal(engine.playing, true);
  assert.equal(await engine.start(opts), true); // Play again (start stops the running click first)
  assert.equal(made.length, 2);
  engine.stop();
});

test('replacing the context cancels a start that was still waiting on the old one', async () => {
  const { engine, opts, made } = interruptible();
  await engine.unlock();
  let gate!: () => void;
  engine.voices.ready = () =>
    new Promise<void>((resolve) => {
      gate = resolve;
    });
  const slow = engine.start(opts);
  // start() has its audio and is now waiting for the voices
  await new Promise<void>((resolve) => setTimeout(resolve, 5));
  made[0].set('interrupted');
  await engine.unlock(); // a touch: the interrupted context is replaced
  gate();
  assert.equal(await slow, false);
  assert.equal(engine.playing, false);
  assert.equal(made.length, 2);
});

test('an interruption that does not end stops the click and says so; the next start gets a fresh context', async () => {
  const { engine, opts, made } = interruptible();
  const seen: string[] = [];
  engine.output.onStatus((s) => seen.push(s));
  assert.equal(await engine.start(opts), true);
  made[0].set('interrupted'); // another app plays sound, and it stays that way
  assert.equal(engine.playing, true, 'a short hiccup is tolerated');
  await wait(650);
  assert.equal(engine.playing, false, 'no silent "playing" screen');
  assert.equal(engine.output.status, 'interrupted');
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2, 'a fresh context');
  assert.equal(engine.output.status, 'ok');
  assert.deepEqual(seen, ['interrupted', 'ok']);
  engine.stop();
});

test('a hiccup that ends within half a second leaves the click running', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  made[0].set('interrupted');
  made[0].set('running'); // headphones plugged in: back at once
  made[0].currentTime = 5; // and the clock moves
  await wait(650);
  assert.equal(engine.playing, true);
  assert.equal(engine.output.status, 'ok');
  engine.stop();
});

test('a phone that refuses to start the audio device is reported, and Play can be tried again', async () => {
  const { engine, opts, made } = interruptible();
  await engine.unlock();
  made[0].set('interrupted'); // stale: the next start replaces it
  // the replacement context refuses to resume
  const Fake = (globalThis as unknown as { AudioContext: new () => { resume(): Promise<void> } }).AudioContext;
  let refuse = true;
  (globalThis as unknown as Record<string, unknown>).AudioContext = class extends Fake {
    async resume() {
      if (refuse) throw new Error('Failed to start the audio device');
      return super.resume();
    }
  };
  assert.equal(await engine.start(opts), false);
  assert.equal(engine.playing, false);
  assert.equal(engine.output.status, 'blocked');
  refuse = false;
  assert.equal(await engine.start(opts), true, 'the next Play tries again with a new context');
  assert.equal(engine.output.status, 'ok');
  engine.stop();
});

test('a start whose audio clock never moves is called off instead of playing in silence, and the app tries to get the sound back', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  assert.equal(made[0].currentTime, 0); // the fake clock stands still, like a device that did not start
  await wait(950);
  assert.equal(engine.playing, false, 'no silent "playing" screen');
  assert.equal(engine.output.status, 'recovering');
  // every rebuilt output stands still too: after the last one the app says so
  await wait(3600);
  assert.equal(engine.playing, false);
  assert.equal(engine.output.status, 'blocked');
  assert.ok(made.length >= 3, 'the audio output was rebuilt, more than once');
  assert.ok(
    made.slice(0, -1).every((c) => c.closed),
    'and each one let go of before the next',
  );
  assert.equal(engine.output.blockedInARow, 1);
  assert.equal(await engine.start(opts), true, 'it begins again, still silent');
  assert.equal(engine.output.blockedInARow, 1, 'which does not count as sound');
  engine.stop();
});

test('a start whose audio clock moves is left alone', async () => {
  const { engine, opts, made } = interruptible();
  assert.equal(await engine.start(opts), true);
  made[0].currentTime = 0.4;
  await wait(950);
  assert.equal(engine.playing, true);
  assert.equal(engine.output.status, 'ok');
  engine.stop();
});

test('a hidden page, which is not drawn, still hears where the click is', () => {
  const h = harness({ track: song, countIn: 0 });
  const seen: number[] = [];
  h.engine.subscribe((frame) => frame && seen.push(frame.tick));
  const pumpAt = (seconds: number, hidden: boolean) => {
    (globalThis as unknown as Record<string, unknown>).document = { hidden };
    setContext(h.engine, { ...fakeCtx, currentTime: seconds });
    (internals(h.engine) as { pump: () => void }).pump();
  };
  try {
    pumpAt(0, false);
    pumpAt(0.3, false); // drawn by the browser, not by the pump
    assert.deepEqual(seen, []);
    pumpAt(0.6, true);
    pumpAt(1.1, true);
    assert.deepEqual(seen, [2, 4]);
  } finally {
    delete (globalThis as unknown as Record<string, unknown>).document;
  }
});
