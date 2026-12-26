import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { PageCue } from './page-cue';
import { agedCue, checkPageCue } from './page-cue-check';
import { CueQueue, cueSender, fateOf, retryDelay, type CueFate } from './page-cue-queue';

const cue = (seq: number, more: Partial<PageCue> = {}): PageCue => ({
  songId: 7,
  arrangementId: 71,
  position: 2,
  play: 'a',
  seq,
  ...more,
});
const settle = () => new Promise((r) => setImmediate(r));

test('cues go out one at a time; only the latest waits, with its time corrected', async () => {
  let time = 0;
  const sent: PageCue[] = [];
  let arrive: (fate: CueFate) => void = () => undefined;
  const queue = new CueQueue(
    (c) => {
      sent.push(c);
      return new Promise((r) => (arrive = r));
    },
    () => time,
  );
  queue.push(cue(1, { start: true, sections: [] }));
  queue.push(cue(2));
  queue.push(cue(3, { next: { kind: 'chorus', index: 1, inMs: 1000 } }));
  assert.deepEqual(
    sent.map((c) => c.seq),
    [1],
  );
  time = 400;
  arrive('arrived');
  await settle();
  assert.deepEqual(
    sent.map((c) => c.seq),
    [1, 3],
  );
  assert.equal(sent[1].next?.inMs, 600);
  assert.equal(sent[1].start, undefined);
});

test('a cue that has waited has its whole plan corrected, and stays valid', () => {
  const plan = (...times: number[]) => {
    const [next, ...ahead] = times.map((inMs, index) => ({ kind: 'chorus' as const, index, inMs }));
    return cue(1, { next, ahead });
  };
  const times = (c: PageCue) => [c.next!, ...(c.ahead ?? [])].map((s) => [s.index, s.inMs]);
  assert.deepEqual(times(agedCue(plan(1000, 3000, 5000), 400.4)), [
    [0, 600],
    [1, 2600],
    [2, 4600],
  ]);
  // the next section has begun; then the one after it, too; then all
  assert.deepEqual(times(agedCue(plan(1000, 3000, 5000), 1500)), [
    [0, 0],
    [1, 1500],
    [2, 3500],
  ]);
  const late = agedCue(plan(1000, 3000, 5000), 3500);
  assert.deepEqual(times(late), [
    [1, 0],
    [2, 1500],
  ]);
  assert.deepEqual(checkPageCue(late), late);
  const over = agedCue(plan(1000, 3000), 9000);
  assert.deepEqual([times(over), 'ahead' in over], [[[1, 0]], false]);
  assert.equal(agedCue(cue(2, { aliveMs: 4000 }), 100).aliveMs, 4000);
  assert.equal(agedCue({ ...plan(1000, 3000), aliveMs: 4000 }, 100).aliveMs, 4000);
  assert.deepEqual(agedCue(cue(2, { stop: true }), 100), cue(2, { stop: true }));
});

test('when the first cue of a run did not arrive, the next one opens the run', async () => {
  const sent: PageCue[] = [];
  let reachable = false;
  const queue = new CueQueue(async (c) => {
    sent.push(c);
    return reachable ? 'arrived' : 'lost';
  });
  const sections = [{ kind: 'chorus' as const }];
  queue.push(cue(1, { start: true, sections }));
  await settle();
  reachable = true;
  queue.push(cue(2));
  await settle();
  queue.push(cue(3));
  await settle();
  assert.deepEqual(sent[1], cue(2, { start: true, sections }));
  assert.deepEqual(sent[2], cue(3));
  queue.push(cue(4, { play: 'b' }));
  await settle();
  assert.deepEqual(sent[3], cue(4, { play: 'b' }));
});

test('what a status says about a cue', () => {
  assert.deepEqual([200, 204].map(fateOf), ['arrived', 'arrived']);
  assert.deepEqual([400, 401, 403, 404].map(fateOf), Array(4).fill('refused'));
  assert.deepEqual([0, 408, 429, 500, 502].map(fateOf), Array(5).fill('lost'));
});

test('only a lost stop is sent again: after 0.5, 1, 2 s, then every 2 s, for 30 s', () => {
  const stop = cue(9, { stop: true });
  assert.deepEqual(
    [1, 2, 3, 4, 10].map((tries) => retryDelay(stop, tries, 0)),
    [500, 1000, 2000, 2000, 2000],
  );
  assert.equal(retryDelay(stop, 15, 28_000), 2000);
  assert.equal(retryDelay(stop, 15, 28_001), null);
  assert.equal(retryDelay(cue(9), 1, 0), null);
  assert.equal(retryDelay(cue(9, { start: true, sections: [] }), 1, 0), null);
});

/** A queue on a clock moved by hand, whose requests are answered at once. */
function clocked(t: { after: (fn: () => void) => void }) {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const state = { fate: 'lost' as CueFate, time: 0, sent: [] as [number, string, number][] };
  const queue = new CueQueue(
    async (c) => {
      state.sent.push([state.time, c.play, c.seq]);
      return state.fate;
    },
    () => state.time,
  );
  const pass = async (ms: number) => {
    await settle();
    for (const end = state.time + ms; state.time < end;) {
      state.time += 100;
      mock.timers.tick(100);
      await settle();
    }
  };
  return { state, queue, pass };
}

test('a stop is sent until it arrives', async (t) => {
  const { state, queue, pass } = clocked(t);
  queue.push(cue(5));
  await pass(5000);
  queue.push(cue(6, { stop: true }));
  await pass(4000);
  state.fate = 'arrived';
  await pass(60_000);
  assert.deepEqual(state.sent, [
    [0, 'a', 5],
    [5000, 'a', 6],
    [5500, 'a', 6],
    [6500, 'a', 6],
    [8500, 'a', 6],
    [10_500, 'a', 6],
  ]);
});

test('a stop is given up after 30 s, and at once when it is refused', async (t) => {
  const { state, queue, pass } = clocked(t);
  queue.push(cue(6, { stop: true }));
  await pass(100_000);
  assert.equal(state.sent.length, 17);
  assert.equal(state.sent.at(-1)![0], 29_500);
  state.sent.length = 0;
  state.fate = 'refused';
  queue.push(cue(6, { stop: true }));
  await pass(100_000);
  assert.equal(state.sent.length, 1);
});

test('a newer run takes the place of a stop that has not arrived', async (t) => {
  const { state, queue, pass } = clocked(t);
  queue.push(cue(6, { stop: true }));
  await pass(1000);
  queue.push(cue(1, { play: 'b', start: true, sections: [] }));
  await pass(60_000);
  assert.deepEqual(state.sent, [
    [0, 'a', 6],
    [500, 'a', 6],
    [1000, 'b', 1],
  ]);
});

test('a cue that hangs only delays the stop until it has given up; a page being closed does not wait for it', async () => {
  const sent: number[] = [];
  const answers: ((fate: CueFate) => void)[] = [];
  const send = cueSender((eventId, c) => {
    assert.equal(eventId, 5);
    sent.push(c.seq);
    return new Promise((r) => answers.push(r));
  });
  send(5, cue(1));
  send(5, cue(2, { stop: true }));
  assert.deepEqual(sent, [1]);
  answers[0]('lost');
  await settle();
  assert.deepEqual(sent, [1, 2]);
  answers[1]('arrived');
  await settle();
  send(5, cue(1, { play: 'b' }));
  send(5, cue(2, { play: 'b', stop: true }), true);
  assert.deepEqual(sent, [1, 2, 1, 2]);
});
