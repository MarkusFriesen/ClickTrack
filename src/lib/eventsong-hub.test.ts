import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clickTrackOf, hubStateOf, parseHubAddress, withTracks } from './eventsong-hub';
import { CueTracker } from './page-cue-tracker';
import { canNameSong, checkPageCue } from './page-cue-check';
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

test('the ClickTrack for the phone is only taken from this computer', () => {
  const says = (clickTrack: unknown) => clickTrackOf({ ok: true, events: [], clickTrack });
  assert.equal(says('http://localhost:3001'), 'http://localhost:3001');
  for (const other of [undefined, null, 3001, '', 'http://192.168.2.5:3001', 'https://evil.example', 'localhost:3001'])
    assert.equal(says(other), null);
  assert.equal(clickTrackOf({ clickTrack: 'http://localhost:3001' }), null);
  assert.equal(clickTrackOf(null), null);
});

test('the state with the click tracks', () => {
  assert.equal(withTracks('connected', undefined), 'connected');
  assert.equal(withTracks('connected', true), 'complete');
  assert.equal(withTracks('connected', false), 'noTracks');
  assert.equal(withTracks('unprepared', true), 'unprepared');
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
