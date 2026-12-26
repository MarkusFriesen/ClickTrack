import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { parseEventSongConfig } from './config';
import { parsePageCue, requireCueAccess } from './page-cue';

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
};

test('a cue passes unchanged, unknown fields are dropped', () => {
  assert.deepEqual(parsePageCue({ ...cue, extra: 1 }), cue);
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
    { sections: Array(201).fill({ kind: 'verse' }) },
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
  await assert.rejects(requireCueAccess(client, 1, 5), /No access/);
  status = 200;
  await requireCueAccess(client, 1, 5);
  await requireCueAccess(client, 1, 5);
  assert.equal(asked, 2);
  await requireCueAccess(client, 2, 5);
  assert.equal(asked, 3);
});

test('EventSong settings: off without both, refused when incomplete or weak', () => {
  const secret = 'x'.repeat(32);
  assert.equal(parseEventSongConfig({}), null);
  assert.deepEqual(parseEventSongConfig({ EVENTSONG_URL: 'http://localhost:3001/', EVENTSONG_CUE_SECRET: secret }), {
    url: 'http://localhost:3001',
    secret,
  });
  assert.throws(() => parseEventSongConfig({ EVENTSONG_URL: 'http://localhost:3001' }), /together/);
  assert.throws(() => parseEventSongConfig({ EVENTSONG_URL: 'http://x', EVENTSONG_CUE_SECRET: 'short' }), /32/);
  assert.throws(() => parseEventSongConfig({ EVENTSONG_URL: 'ftp://x', EVENTSONG_CUE_SECRET: secret }), /http/);
});
