import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { appConfig } from '../app-config';
import type { PageCue } from '../page-cue';
import { forwardPageCue, limitCues, parsePageCue, requireCueAccess } from './page-cue';

const cue = {
  songId: 7,
  arrangementId: 71,
  position: 2,
  play: 'abc-1',
  seq: 1,
  start: true,
  sections: [{ kind: 'verse', n: 1 }, { kind: 'chorus' }],
  now: { kind: 'verse', n: 1, index: 0 },
  next: { kind: 'chorus', index: 1, inMs: 5000 },
  ahead: [
    { kind: 'verse', n: 2, index: 3, inMs: 9000 },
    { kind: 'chorus', index: 0, inMs: 9001 },
  ],
  aliveMs: 4000,
} satisfies PageCue;

const { maxForwards, maxSections, accessCacheMs, burst } = appConfig.server.pageCue;

test('a cue passes unchanged, unknown fields are dropped, a sender above all', () => {
  assert.deepEqual(parsePageCue({ ...cue, extra: 1, sender: 99 }), cue);
  const { songId, arrangementId, position, play, seq } = cue;
  const stop = { songId, arrangementId, position, play, seq, stop: true };
  assert.deepEqual(parsePageCue(stop), stop);
  assert.deepEqual(parsePageCue({ ...stop, ahead: cue.ahead }), stop);
  assert.deepEqual(parsePageCue({ ...stop, aliveMs: 4000 }), stop);
  for (const aliveMs of [1000, 60_000]) assert.equal(parsePageCue({ ...cue, aliveMs }).aliveMs, aliveMs);
  assert.equal('aliveMs' in parsePageCue({ ...cue, aliveMs: undefined }), false);
  const { ahead, ...older } = cue;
  assert.deepEqual(parsePageCue(older), older);
  assert.deepEqual(parsePageCue({ ...older, ahead: [] }), older);
  assert.deepEqual(parsePageCue({ ...older, ahead: ahead.map((s) => ({ ...s, extra: 1 })) }), cue);
});

test('a malformed cue is refused', () => {
  const bad = [
    { songId: '7' },
    { play: 'A B' },
    { seq: 0 },
    { now: { kind: 'empty', index: 0 } },
    { now: null },
    { next: { kind: 'chorus', index: 1 } },
    { next: { kind: 'chorus', index: 1, inMs: -1 } },
    { aliveMs: 999 },
    { aliveMs: 60_001 },
    { aliveMs: 4000.5 },
    { aliveMs: '4000' },
    { aliveMs: null },
    { ahead: 'x' },
    { ahead: null },
    { ahead: [null] },
    { ahead: [{ kind: 'empty', index: 2, inMs: 6000 }] },
    { ahead: [{ kind: 'verse', index: 2 }] },
    { ahead: [{ kind: 'verse', index: 2, inMs: 5000 }] },
    { ahead: [cue.ahead[1], cue.ahead[0]] },
    { ahead: [{ kind: 'verse', index: 2, inMs: 86_400_001 }] },
    { ahead: Array.from({ length: 65 }, (_, i) => ({ kind: 'verse', index: 2, inMs: 6000 + i })) },
    { next: undefined },
    { sections: 'x' },
    { sections: Array(maxSections + 1).fill({ kind: 'verse' }) },
    { sections: [{ kind: 'verse', n: 1.5 }] },
  ];
  for (const patch of bad)
    assert.throws(() => parsePageCue({ ...cue, ...patch }), /Invalid cue/, JSON.stringify(patch));
});

test('ChurchTools is asked once per person and event; a refusal is not remembered', async () => {
  let asked = 0;
  let status = 403;
  const client = {
    get: async () => {
      asked++;
      if (status !== 200) throw Object.assign(new Error('no'), { response: { status }, isAxiosError: true });
    },
  } as unknown as ChurchToolsClient;
  await assert.rejects(requireCueAccess(client, 1, 5, 0), /No access/);
  status = 200;
  await requireCueAccess(client, 1, 5, 0);
  await requireCueAccess(client, 1, 5, accessCacheMs - 1);
  assert.equal(asked, 2);
  await requireCueAccess(client, 2, 5, 0);
  assert.equal(asked, 3);
  await requireCueAccess(client, 1, 5, accessCacheMs); // the answer has expired
  assert.equal(asked, 4);
});

const httpStatus = (code: number) => (err: unknown) => (err as { status?: number }).status === code;

test('a person who sends too many cues is turned away, the others are not', () => {
  for (let k = 0; k < burst; k++) limitCues(1, 0);
  assert.throws(() => limitCues(1, 0), httpStatus(429));
  limitCues(2, 0);
});

const eventSong = { url: 'http://localhost:3001', secret: 's'.repeat(32) };

test('the cue goes to EventSong with the secret and its sender, less the time it took', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 10_400 });
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  await forwardPageCue(eventSong, 5, cue, 42, 10_000);
  const [url, init] = fetched.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(url, 'http://localhost:3001/api/live/cue/5');
  assert.equal((init.headers as Record<string, string>).Authorization, `Bearer ${eventSong.secret}`);
  assert.deepEqual(JSON.parse(init.body as string), {
    ...cue,
    next: { ...cue.next, inMs: 4600 },
    ahead: [
      { ...cue.ahead[0], inMs: 8600 },
      { ...cue.ahead[1], inMs: 8601 },
    ],
    sender: 42,
  });
  await forwardPageCue(eventSong, 5, cue, 42, 0); // took longer than that
  const late = fetched.mock.calls[1].arguments as unknown as [string, RequestInit];
  assert.equal(JSON.parse(late[1].body as string).next.inMs, 0);
});

test('EventSong refuses or does not answer: 502, whatever it said', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  let answer = async () => new Response('no', { status: 401 });
  t.mock.method(globalThis, 'fetch', () => answer());
  await assert.rejects(forwardPageCue(eventSong, 5, cue, 42, Date.now()), httpStatus(502));
  answer = async () => Promise.reject(new Error('refused'));
  await assert.rejects(forwardPageCue(eventSong, 5, cue, 42, Date.now()), httpStatus(502));
});

test('only so many cues wait for EventSong, more are dropped; then there is room again', async (t) => {
  let answer = () => {};
  const answered = new Promise<Response>((resolve) => (answer = () => resolve(new Response(null, { status: 204 }))));
  t.mock.method(globalThis, 'fetch', () => answered);
  const forward = () => forwardPageCue(eventSong, 5, cue, 42, Date.now());
  const waiting = Array.from({ length: maxForwards }, forward);
  await assert.rejects(forward(), httpStatus(503));
  answer();
  await Promise.all(waiting);
  await forward();
});
