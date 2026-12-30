import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Track } from '../track';
import { packBackup, unpackBackup } from './backup-zip';
import type { SongNames } from './song-names';
import { deleteTrack, getSongOptions, getTrack, saveSongOptions, saveTrack } from './store';
import { readStore, restoreStore } from './store-backup';

// The store opens its database on first use, in the folder DATA_DIR names then: a throwaway one here.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clicktrack-backup-'));
process.env.DATA_DIR = dir;

const anna = { id: 1, name: 'Anna' };
const ben = { id: 2, name: 'Ben' };
const track = (bpm: number): Track => ({
  bpm,
  meter: '6/8',
  sections: [
    { kind: 'verse', n: 1, bars: 8, lyrics: 'Größe – „Güte“' },
    { kind: 'outro', bars: 4, meter: '4/4', bpm: 70, ramp: { bars: 2, to: 60 } },
  ],
});
const names: SongNames = (songId) =>
  songId === 1 ? { title: 'Wer: "bin" ich?/..\\', arrangement: 'Für Chor' } : { title: null, arrangement: null };

saveTrack(1, 1, track(80), anna); // creates the database
const db = new DatabaseSync(path.join(dir, 'clicktrack.sqlite'));
after(() => {
  db.close();
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* the store keeps its own connection open: left to the system's cleanup of its temp folder */
  }
});
const clear = () => db.exec('DELETE FROM tracks; DELETE FROM tracks_history; DELETE FROM song_options');

beforeEach(() => {
  clear();
  saveTrack(1, 1, track(80), anna);
  saveTrack(1, 2, track(90), ben);
  saveTrack(2, 1, { bpm: 100, meter: '4/4', sections: [] }, ben);
  saveSongOptions(1, 1, { eighths: false, countIn: 1, clicks: ['normal', 'mute', 'accent'] }, anna);
  saveSongOptions(3, 1, { countIn: 0 }, anna); // options without a track
});

const pack = () => packBackup(readStore(), names, new Date());
const status = (code: number) => (err: unknown) => (err as { status?: number }).status === code;
/** The backup with some of its files changed or (undefined) left out. */
const tamper = (zip: Uint8Array, changes: Record<string, unknown>) => {
  const files = unzipSync(zip);
  for (const [name, content] of Object.entries(changes)) {
    if (content === undefined) delete files[name];
    else files[name] = strToU8(typeof content === 'string' ? content : JSON.stringify(content));
  }
  return zipSync(files);
};

test('after losing everything a backup brings back all tracks and options as they were', () => {
  const before = readStore();
  const zip = pack();
  clear();
  const backup = unpackBackup(zip);
  assert.equal(backup.unreadable, 0);
  const report = restoreStore(backup, 'missing', ben);
  assert.deepEqual(report.tracks, { missing: 3, changed: 0, same: 0, newer: 0 });
  assert.deepEqual(report.options, { missing: 2, changed: 0, same: 0 });
  assert.deepEqual(readStore(), before);
});

test('one readable file per clicktrack, with a name every system accepts', () => {
  const files = unzipSync(pack());
  assert.deepEqual(Object.keys(files).sort(), [
    'backup.json',
    'clicktracks/(2-1).json',
    'clicktracks/Wer bin ich .. - Für Chor (1-1).json',
    'clicktracks/Wer bin ich .. - Für Chor (1-2).json',
    'song-options.json',
  ]);
  const file = JSON.parse(strFromU8(files['clicktracks/Wer bin ich .. - Für Chor (1-1).json']));
  assert.equal(file.title, 'Wer: "bin" ich?/..\\');
  assert.equal(file.updatedBy, 'Anna');
});

test('checking changes nothing and tells what is missing, changed and newer', () => {
  const backup = { ...unpackBackup(pack()), createdAt: new Date(Date.now() - 60_000).toISOString() };
  deleteTrack(1, 1, anna);
  saveTrack(1, 2, track(120), ben);
  const before = readStore();
  const report = restoreStore(backup, 'check', anna);
  assert.deepEqual(report.tracks, { missing: 1, changed: 1, same: 1, newer: 1 });
  assert.deepEqual(readStore(), before);
});

test('"missing" leaves changed tracks alone, "all" replaces them and keeps the version here in the history', () => {
  const backup = unpackBackup(pack());
  deleteTrack(1, 1, anna);
  saveTrack(1, 2, track(120), ben);
  saveTrack(9, 9, track(60), ben); // not in the backup
  saveSongOptions(1, 1, { countIn: 2 }, ben);

  restoreStore(backup, 'missing', anna);
  assert.equal(getTrack(1, 1)?.track.bpm, 80);
  assert.equal(getTrack(1, 2)?.track.bpm, 120);
  assert.equal(getSongOptions(1, 1).countIn, 2);

  restoreStore(backup, 'all', anna);
  assert.equal(getTrack(1, 2)?.track.bpm, 90);
  assert.equal(getTrack(1, 2)?.updatedBy, 'Ben');
  assert.equal(getSongOptions(1, 1).countIn, 1);
  assert.equal(getTrack(9, 9)?.track.bpm, 60);
  const replaced = db
    .prepare(
      'SELECT data, replaced_by_name FROM tracks_history WHERE song_id = 1 AND arrangement_id = 2 ORDER BY id DESC',
    )
    .get() as { data: string; replaced_by_name: string };
  assert.equal(JSON.parse(replaced.data).bpm, 120);
  assert.equal(replaced.replaced_by_name, 'Anna');
  assert.deepEqual(restoreStore(backup, 'check', anna).tracks, { missing: 0, changed: 0, same: 3, newer: 0 });
});

test('damaged and missing files are counted, the rest is still restored', () => {
  const zip = tamper(pack(), {
    'clicktracks/(2-1).json': '{"songId": 2,',
    'clicktracks/Wer bin ich .. - Für Chor (1-2).json': undefined,
  });
  const backup = unpackBackup(zip);
  assert.equal(backup.unreadable, 2);
  assert.deepEqual(
    backup.tracks.map((t) => [t.songId, t.arrangementId]),
    [[1, 1]],
  );
});

test('entries are checked: ids, track, and no time in the future', () => {
  const good = { songId: 5, arrangementId: 1, track: track(80), updatedAt: '2999-01-01T00:00:00Z', updatedBy: 'X' };
  const backup = unpackBackup(
    tamper(pack(), {
      'clicktracks/a.json': good,
      'clicktracks/b.json': { ...good, songId: '6' },
      'clicktracks/c.json': { ...good, songId: 7, track: { ...track(80), bpm: 9999 } },
      'clicktracks/d.json': { ...good, songId: 8, updatedAt: 'soon' },
    }),
  );
  const added = backup.tracks.filter((t) => t.songId > 2);
  assert.equal(added.length, 1);
  assert.ok(added[0].updatedAt <= new Date().toISOString());
  assert.equal(backup.unreadable, 3);
});

test('anything else is refused', () => {
  const zip = pack();
  assert.throws(() => unpackBackup(new Uint8Array(0)), status(422));
  assert.throws(() => unpackBackup(strToU8('not a zip')), status(422));
  assert.throws(() => unpackBackup(zip.slice(0, zip.length / 2)), status(422));
  assert.throws(() => unpackBackup(zipSync({ 'a.txt': strToU8('x') })), status(422));
  assert.throws(() => unpackBackup(tamper(zip, { 'backup.json': { app: 'Other', format: 1 } })), status(422));
  assert.throws(() => unpackBackup(tamper(zip, { 'backup.json': 'null' })), status(422));
  assert.throws(
    () => unpackBackup(tamper(zip, { 'backup.json': { app: 'ClickTrack', format: 2, createdAt: '2026-01-01' } })),
    status(422),
  );
});

test('a small zip that unpacks to more than the limit is refused before it is unpacked', () => {
  const bomb = zipSync({ 'clicktracks/a.json': new Uint8Array(101 * 1024 * 1024) });
  assert.ok(bomb.length < 1024 * 1024);
  assert.throws(() => unpackBackup(bomb), status(413));
});
