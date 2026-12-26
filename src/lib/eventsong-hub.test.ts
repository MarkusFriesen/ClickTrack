import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CueQueue, hubStateOf, parseHubAddress } from './eventsong-hub';
import { CueTracker } from './page-cue-tracker';
import { agedCue, canNameSong, checkPageCue } from './page-cue-check';
import type { PageCue } from './page-cue';
import { parseMeter } from './track';

test('only this computer is accepted as a hub, over http and with a port', () => {
  assert.equal(parseHubAddress(' http://localhost:3000/ '), 'http://localhost:3000');
  assert.equal(parseHubAddress('HTTP://LOCALHOST:3000'), 'http://localhost:3000');
  assert.equal(parseHubAddress('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(parseHubAddress('http://[::1]:3000'), 'http://[::1]:3000');
  const refused = [
    '',
    'localhost:3000',
    'http://localhost',
    'http://localhost:0',
    'http://localhost:99999',
    'https://localhost:3000',
    'http://192.168.2.5:3000',
    'http://127.0.0.2:3000',
    'http://localhost.evil.example:3000',
    'http://localhost:3000@evil.example',
    'http://localhost:3000@evil.example:80',
    'http://user@localhost:3000',
    'http://evil.example#http://localhost:3000',
    'http://localhost:3000/path',
    'http://localhost:3000?x',
    'javascript:alert(1)',
  ];
  for (const text of refused) assert.equal(parseHubAddress(text), null, text);
});

test('the status of the hub for a service', () => {
  assert.equal(hubStateOf({ ok: true, events: [4, 5] }, 5), 'connected');
  assert.equal(hubStateOf({ ok: true, events: [] }, 5), 'unprepared');
  for (const body of [null, 'x', {}, { ok: false, events: [5] }, { ok: true }])
    assert.equal(hubStateOf(body, 5), 'unreachable');
});

const track = {
  bpm: 120,
  meter: '4/4' as const,
  sections: [
    { kind: 'verse' as const, n: 1, bars: 4, lyrics: 'not sent' },
    { kind: 'chorus' as const, bars: 4 },
  ],
};
const frame = {
  tick: 0,
  bar: 1,
  countIn: false,
  sectionIndex: 0,
  barInSection: 1,
  cuedIndex: null,
  hold: false,
  bpm: 120,
  meter: parseMeter('4/4'),
};
const firstCue = (song: object) =>
  new CueTracker().step({ frame, songs: [song as never], index: 0, queued: null, tempoScale: 1, at: 0 })!;

test('the cue is built from the setlist on the device alone', () => {
  const saved = { songId: 7, arrangementId: 71, position: 2, title: 'Song', track };
  const { play, ...cue } = checkPageCue(firstCue(saved));
  assert.match(play, /^[a-z0-9-]+$/);
  assert.deepEqual(cue, {
    songId: 7,
    arrangementId: 71,
    position: 2,
    seq: 1,
    start: true,
    sections: [{ kind: 'verse', n: 1 }, { kind: 'chorus' }],
    now: { kind: 'verse', n: 1, index: 0 },
    next: { kind: 'chorus', index: 1, inMs: 8000 },
    aliveMs: 4000,
  });
});

test('an old copy without the position gives no cue instead of a wrong one', () => {
  const old = { songId: 7, arrangementId: 71, track };
  assert.equal(canNameSong(old), false);
  assert.equal(canNameSong({ ...old, position: 1 }), true);
  assert.throws(() => checkPageCue(firstCue(old)), /position/);
});

const cue = (seq: number, more: Partial<PageCue> = {}): PageCue => ({
  songId: 7,
  arrangementId: 71,
  position: 2,
  play: 'a',
  seq,
  ...more,
});
const settle = () => new Promise((r) => setTimeout(r));

test('cues go out one at a time; only the latest waits, with its time corrected', async () => {
  let time = 0;
  const sent: PageCue[] = [];
  let arrive: (ok: boolean) => void = () => undefined;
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
  arrive(true);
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
  assert.deepEqual(agedCue(cue(2, { stop: true }), 100), cue(2, { stop: true }));
});

test('when the first cue of a run did not arrive, the next one opens the run', async () => {
  const sent: PageCue[] = [];
  let reachable = false;
  const queue = new CueQueue(async (c) => {
    sent.push(c);
    return reachable;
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
