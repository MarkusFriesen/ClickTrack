import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { appConfig } from '../app-config';
import type { Track } from '../track';
import { deleteTrack, getTrack, restoreTrack, saveTrack } from './store';

// The store opens its database on first use, in the folder DATA_DIR names then: a throwaway one here.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clicktrack-store-'));
process.env.DATA_DIR = dir;

const DAY = 86_400_000;
const anna = { id: 1, name: 'Anna' };
const ben = { id: 2, name: 'Ben' };
const track = (bpm: number): Track => ({ bpm, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 8 }] });

saveTrack(1, 1, track(80), anna); // creates the database
const db = new DatabaseSync(path.join(dir, 'clicktrack.sqlite'));
after(() => {
  db.close();
  // the store keeps its own connection open until the process ends, so Windows may refuse to remove the folder
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* left to the system's cleanup of its temp folder */
  }
});

/** Makes the deletions of a song look `days` old. */
const ageDeletion = (songId: number, days: number) =>
  db
    .prepare("UPDATE tracks_history SET replaced_at = ? WHERE song_id = ? AND action = 'delete'")
    .run(new Date(Date.now() - days * DAY).toISOString(), songId);
const historyOf = (songId: number, action: string) =>
  db.prepare('SELECT data FROM tracks_history WHERE song_id = ? AND action = ?').all(songId, action).length;

test('a deleted track is kept 14 days', () => {
  assert.equal(appConfig.server.trackStore.deletedKeptDays, 14);
});

test('restore brings the deleted track back as it was, once', () => {
  const saved = saveTrack(10, 1, track(90), anna);
  deleteTrack(10, 1, ben);
  assert.equal(getTrack(10, 1), null);
  assert.deepEqual(restoreTrack(10, 1), saved);
  assert.deepEqual(getTrack(10, 1), saved);
  assert.equal(historyOf(10, 'delete'), 0);
  assert.equal(restoreTrack(10, 1), 'replaced');
});

test('restore takes the track deleted last', () => {
  saveTrack(11, 1, track(90), anna);
  deleteTrack(11, 1, anna);
  saveTrack(11, 1, track(120), anna);
  deleteTrack(11, 1, anna);
  const restored = restoreTrack(11, 1);
  assert.ok(typeof restored === 'object' && restored.track.bpm === 120);
});

test('restore never overwrites a track saved after the deletion', () => {
  saveTrack(12, 1, track(90), anna);
  deleteTrack(12, 1, anna);
  saveTrack(12, 1, track(140), ben);
  assert.equal(restoreTrack(12, 1), 'replaced');
  assert.equal(getTrack(12, 1)?.track.bpm, 140);
});

test('restore touches only the arrangement asked for', () => {
  saveTrack(13, 1, track(90), anna);
  deleteTrack(13, 1, anna);
  assert.equal(restoreTrack(13, 2), 'gone');
  assert.equal(restoreTrack(99, 1), 'gone');
});

test('the backup lasts 14 days, then it is removed; overwritten versions stay', () => {
  for (const songId of [20, 21]) {
    saveTrack(songId, 1, track(90), anna);
    saveTrack(songId, 1, track(100), anna); // keeps the 90 as an overwritten version
    deleteTrack(songId, 1, anna);
  }
  ageDeletion(20, 13.9);
  ageDeletion(21, 14.1);
  assert.equal(restoreTrack(21, 1), 'gone');
  saveTrack(22, 1, track(90), anna);
  deleteTrack(22, 1, anna); // every deletion also clears out what is too old
  assert.equal(historyOf(21, 'delete'), 0);
  assert.equal(historyOf(21, 'update'), 1);
  assert.equal(historyOf(20, 'delete'), 1);
  assert.equal(typeof restoreTrack(20, 1), 'object');
});
