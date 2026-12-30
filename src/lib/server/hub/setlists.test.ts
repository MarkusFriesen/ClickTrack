import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import type { Setlist } from '../../types';
import { hubEvents, parseEventsQuery } from '../events-query';
import { checkSetlist } from './setlist-check';
import { hasHubSetlist, listHubSetlists, readHubSetlist, saveHubSetlist } from './setlists';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clicktrack-hub-'));
process.env.HUB_DATA_DIR = path.join(dir, 'hub');
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const song = {
  position: 1,
  songId: 7,
  arrangementId: 71,
  title: 'Song',
  arrangement: 'Standard',
  key: 'D',
  track: { bpm: 90, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 8 }] },
  source: 'saved',
  links: [{ title: '', url: 'https://example.org/video' }],
  canEdit: true,
  updatedAt: '2026-12-01T10:00:00.000Z',
  updatedBy: 'Dana',
  eighths: true,
  countIn: null,
  clicks: null,
  lyrics: { blocks: [{ label: 'Verse 1', lines: ['a', 'b'], pages: [1], translations: [['c', 'd']] }], credits: '© X' },
};
const event = { id: 5, name: 'Service', startDate: '2026-12-27T09:00:00Z', endDate: '2026-12-27T10:30:00Z' };
const setlist = { event, songs: [song], fetchedAt: '2026-12-26T12:00:00.000Z' };
const withSong = (patch: object) => ({ ...setlist, songs: [{ ...song, ...patch }] });

test('a setlist passes, without editing and without unknown fields', () => {
  const sent = { ...withSong({ extra: 1 }), savedAt: 'x' };
  assert.deepEqual(checkSetlist(sent, 5), { ...setlist, songs: [{ ...song, canEdit: false }] });
});

test('a song without a text, or with one that could not be loaded', () => {
  assert.equal(checkSetlist(withSong({ lyrics: null }), 5).songs[0].lyrics, null);
  assert.equal('lyrics' in checkSetlist(withSong({ lyrics: undefined }), 5).songs[0], false);
  assert.equal(checkSetlist(withSong({ track: null, source: 'empty' }), 5).songs[0].track, null);
});

test('a malformed setlist is refused', () => {
  assert.throws(() => checkSetlist(setlist, 6), /event id/);
  const songs = [
    { songId: '7' },
    { position: undefined },
    { title: 5 },
    { title: 'x'.repeat(5000) },
    { source: 'other' },
    { eighths: 'yes' },
    { countIn: 3 },
    { clicks: ['loud'] },
    { track: undefined },
    { track: { bpm: 1000, meter: '4/4', sections: [] } },
    { track: { bpm: 90, meter: '4/4', sections: [{ kind: 'x', bars: 1 }] } },
    { links: [{ title: '', url: 'javascript:alert(1)' }] },
    { lyrics: 'text' },
    { lyrics: { blocks: [{ label: 'V', lines: [1] }] } },
    { lyrics: { blocks: [{ label: 'V', lines: ['a'], pages: [4] }] } },
  ];
  for (const patch of songs) assert.throws(() => checkSetlist(withSong(patch), 5), JSON.stringify(patch).slice(0, 80));
  const bodies = [
    null,
    [],
    {},
    { ...setlist, songs: {} },
    { ...setlist, songs: [null] },
    { ...setlist, songs: Array(201).fill(song) },
    { ...setlist, fetchedAt: 'yesterday' },
    { ...setlist, event: { ...event, startDate: '' } },
  ];
  for (const body of bodies) assert.throws(() => checkSetlist(body, 5), /Invalid setlist/);
});

test('saved as one file; an older copy does not replace a newer one', () => {
  assert.deepEqual(listHubSetlists(), []);
  assert.equal(hasHubSetlist(5), false);
  assert.equal(readHubSetlist(5), null);
  const checked = checkSetlist(setlist, 5);
  saveHubSetlist(checked);
  assert.equal(hasHubSetlist(5), true);
  assert.deepEqual(readHubSetlist(5), checked);
  saveHubSetlist({ ...checked, songs: [], fetchedAt: '2026-12-25T12:00:00.000Z' });
  assert.equal(readHubSetlist(5)?.songs.length, 1);
  saveHubSetlist({ ...checked, songs: [], fetchedAt: '2026-12-27T12:00:00.000Z' });
  assert.equal(readHubSetlist(5)?.songs.length, 0);
  assert.deepEqual(fs.readdirSync(process.env.HUB_DATA_DIR!), ['5.json']);
});

test('a damaged file counts as not handed over', () => {
  fs.writeFileSync(path.join(process.env.HUB_DATA_DIR!, '6.json'), '{');
  assert.equal(readHubSetlist(6), null);
  assert.deepEqual(
    listHubSetlists().map((s) => s.event.id),
    [5],
  );
});

test('the services in the asked days', () => {
  const at = (id: number, startDate: string, songs = 1): Setlist => {
    const one = checkSetlist({ ...setlist, event: { ...event, startDate } }, 5);
    return { ...one, event: { ...one.event, id }, songs: Array(songs).fill(one.songs[0]) };
  };
  const all = [
    at(1, '2026-12-27T09:00:00Z', 3), // Sunday
    at(2, '2026-12-30T18:00:00Z'), // Wednesday
    at(3, '2027-01-03T09:00:00Z', 0),
    at(4, '2027-01-02T23:30:00Z'), // Saturday, in Berlin already Sunday
  ];
  const ids = (query: string) => hubEvents(all, parseEventsQuery(new URLSearchParams(query))).map((e) => e.id);
  const range = 'from=2026-12-27&to=2027-01-03';
  assert.deepEqual(ids(`${range}&days=0,1,2,3,4,5,6`), [1, 2, 4]);
  assert.deepEqual(ids(`${range}&days=0`), [1]);
  assert.deepEqual(ids(`${range}&days=0&tz=Europe/Berlin`), [1, 4]);
  assert.deepEqual(ids('from=2026-12-28&to=2027-01-02&days=0,3&tz=Europe/Berlin'), [2]);
  const [first] = hubEvents(all, parseEventsQuery(new URLSearchParams(`${range}&days=0`)));
  assert.deepEqual(first, { ...event, id: 1, songs: 3 });
  for (const bad of ['days=0', `${range}&days=7`, `${range}&days=0&tz=Mars`, 'from=2027-01-03&to=2026-12-27&days=0'])
    assert.throws(() => ids(bad), bad);
});
