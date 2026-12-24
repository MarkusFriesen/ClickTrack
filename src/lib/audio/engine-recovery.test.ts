import assert from 'node:assert/strict';
import { test } from 'node:test';
import { interruptible, wait } from './engine-harness';

type Behaviour = 'refuse' | 'hang' | 'frozen' | 'shakeable' | 'runs';

interface FakeLike {
  state: string;
  closed: boolean;
  currentTime: number;
  set(state: string): void;
  resume(): Promise<void>;
  close(): Promise<void>;
}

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
  const moving = (ctx: FakeLike) =>
    Object.defineProperty(ctx, 'currentTime', {
      get: () => performance.now() / 1000,
      set: () => undefined,
      configurable: true,
    });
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
    async suspend() {
      this.wasSuspended = true;
      this.set('suspended');
    }
    async close() {
      events.push('close');
      return super.close();
    }
  };
  return events;
}

test('a refused start is repeated by the app itself on a rebuilt audio output, and the click starts', async () => {
  const { engine, opts, made } = interruptible();
  contexts(['refuse', 'runs']);
  const seen: string[] = [];
  engine.output.onStatus((s) => seen.push(s));
  assert.equal(await engine.start(opts), true, 'the same Play ends with a running click');
  assert.equal(engine.playing, true);
  assert.equal(made.length, 2);
  assert.equal(made[0].closed, true, 'the refused output was let go of before the new one was made');
  assert.deepEqual(seen, ['recovering', 'ok']);
  assert.equal(engine.output.blockedInARow, 0);
  assert.ok(
    engine.output.log.lines().some((l) => l.includes('Failed to start the audio device')),
    'the log says what the phone answered',
  );
  engine.stop();
});

test('a start the phone never answers is not waited for for ever', async () => {
  const { engine, opts, made } = interruptible();
  contexts(['hang', 'runs']);
  assert.equal(await engine.start(opts), true);
  assert.equal(made.length, 2);
  assert.equal(engine.output.status, 'ok');
  engine.stop();
});

test('a click that started in silence starts again by itself once the sound is back', async () => {
  const { engine, opts, made } = interruptible();
  contexts(['frozen', 'runs']);
  const seen: string[] = [];
  engine.output.onStatus((s) => seen.push(s));
  assert.equal(await engine.start(opts), true);
  await wait(2700); // noticed, suspend and resume tried, rebuilt, started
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
  assert.equal(engine.output.status, 'ok');
  engine.stop();
});

test('Stop while the sound is being brought back calls it off', async () => {
  const { engine, opts } = interruptible();
  contexts(['refuse', 'refuse', 'runs']);
  const starting = engine.start(opts);
  await wait(100);
  assert.equal(engine.output.status, 'recovering');
  engine.stop();
  assert.equal(engine.output.status, 'ok', 'no notice left behind');
  assert.equal(await starting, false);
  await wait(1500);
  assert.equal(engine.playing, false, 'and nothing starts later');
});

test('starts that end without sound are counted until one works', async () => {
  const { engine, opts } = interruptible();
  contexts(['refuse']);
  assert.equal(await engine.start(opts), false);
  assert.equal(engine.output.blockedInARow, 1);
  engine.output.setStatus('ok'); // the notice was dismissed
  assert.equal(await engine.start(opts), false);
  assert.equal(engine.output.blockedInARow, 2, 'the notice now also offers to reload');
  contexts(['runs']);
  assert.equal(await engine.start(opts), true);
  assert.equal(engine.output.blockedInARow, 2, 'a start alone proves nothing yet');
  await wait(750);
  assert.equal(engine.output.blockedInARow, 0, 'its clock moves: there is sound');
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
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5,
      audioSession: {
        get type() {
          return type;
        },
        set type(v: string) {
          type = v;
          events.push(`session ${v}`);
        },
      },
    },
  });
  try {
    assert.equal(await engine.start(opts), true);
    engine.stop();
    made[0].set('interrupted'); // another app took the sound
    events.length = 0;
    assert.equal(await engine.start(opts), true);
    assert.deepEqual(events, ['session auto', 'close', 'session playback', 'new']);
    assert.match(engine.output.log.lines()[0], /iOS 18\.5/);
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
    value: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5,
    },
  });
  try {
    await body((ms) => {
      ahead += ms;
    });
  } finally {
    Date.now = realNow;
    if (before) Object.defineProperty(globalThis, 'navigator', before);
    else delete (globalThis as unknown as Record<string, unknown>).navigator;
  }
}

test('on an iPhone Play sets the sound up anew: something may have been plugged in, which the phone does not tell', async () => {
  await onIPhone(async (later) => {
    const { engine, opts, made } = interruptible();
    await engine.unlock(); // a touch when the app was opened
    later(60_000); // the in-ear transmitter is plugged in; the context keeps saying 'running'
    assert.equal(await engine.start(opts), true);
    assert.equal(made.length, 2, 'an output made for the device in use now');
    assert.equal(made[0].closed, true);
    later(60_000); // plugged in while the click runs: Stop and Play is enough
    engine.stop();
    assert.equal(await engine.start(opts), true);
    assert.equal(made.length, 3);
    engine.stop();
  });
});

test('on an iPhone the output made by the touch on Play itself is kept, and so is the one a recording joins on', async () => {
  await onIPhone(async (later) => {
    const { engine, opts, made } = interruptible();
    const touch = engine.unlock(); // the window's click listener runs just before the button's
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
  } finally {
    Date.now = realNow;
  }
});
