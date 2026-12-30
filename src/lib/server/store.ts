// SQLite track store (Node's built-in node:sqlite). One row per ChurchTools song arrangement.
// ChurchTools stays the source of truth for songs and events; this only adds the track data.

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { normalizeClicks, normalizeTrack, type ClickLevel, type Track } from '@/lib/track';
import { appConfig } from '@/lib/app-config';
import { getDataDir } from './config';

export interface StoredTrack {
  songId: number;
  arrangementId: number;
  track: Track;
  updatedAt: string;
  updatedBy: string;
}

let db: DatabaseSync | null = null;

const DELETED_KEPT_MS = appConfig.server.trackStore.deletedKeptDays * 86_400_000;
/** Deletions before this moment are no longer kept. ISO time, compares as text. */
const deletedCutoff = () => new Date(Date.now() - DELETED_KEPT_MS).toISOString();

/** Forgets the backups of tracks deleted too long ago. Overwritten versions stay. */
function pruneDeleted(d: DatabaseSync): void {
  d.prepare("DELETE FROM tracks_history WHERE action = 'delete' AND replaced_at < ?").run(deletedCutoff());
}

/** The database, created or brought up to date on first use. Exported for store-backup.ts. */
export function open(): DatabaseSync {
  if (db) return db;
  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  db = new DatabaseSync(path.join(dir, 'clicktrack.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS tracks (
      song_id INTEGER NOT NULL,
      arrangement_id INTEGER NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by_id INTEGER NOT NULL,
      updated_by_name TEXT NOT NULL,
      PRIMARY KEY (song_id, arrangement_id)
    );
    CREATE INDEX IF NOT EXISTS tracks_song ON tracks (song_id, updated_at);
    -- Every row that is overwritten or deleted is kept here. Deleted ones are the backup restoreTrack brings back,
    -- for deletedKeptDays (app-config.ts); overwritten ones stay, an admin can restore from them.
    CREATE TABLE IF NOT EXISTS tracks_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      song_id INTEGER NOT NULL,
      arrangement_id INTEGER NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by_id INTEGER NOT NULL,
      updated_by_name TEXT NOT NULL,
      replaced_at TEXT NOT NULL,
      replaced_by_id INTEGER NOT NULL,
      replaced_by_name TEXT NOT NULL,
      action TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tracks_history_song ON tracks_history (song_id, arrangement_id, replaced_at);
    -- Per-song playback options (separate from the track, so choosing them does not mark a seeded track as checked).
    CREATE TABLE IF NOT EXISTS song_options (
      song_id INTEGER NOT NULL,
      arrangement_id INTEGER NOT NULL,
      eighths INTEGER NOT NULL,
      count_in INTEGER,
      clicks TEXT,
      updated_at TEXT NOT NULL,
      updated_by_name TEXT NOT NULL,
      PRIMARY KEY (song_id, arrangement_id)
    );
  `);
  // databases created before the per-song count-in existed
  const cols = (db.prepare('PRAGMA table_info(song_options)').all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes('count_in')) db.exec('ALTER TABLE song_options ADD COLUMN count_in INTEGER');
  if (!cols.includes('clicks')) db.exec('ALTER TABLE song_options ADD COLUMN clicks TEXT');
  pruneDeleted(db);
  return db;
}

interface Row {
  song_id: number;
  arrangement_id: number;
  data: string;
  updated_at: string;
  updated_by_name: string;
}

function toStored(row: Row | undefined): StoredTrack | null {
  if (!row) return null;
  try {
    return {
      songId: row.song_id,
      arrangementId: row.arrangement_id,
      track: normalizeTrack(JSON.parse(row.data)),
      updatedAt: row.updated_at,
      updatedBy: row.updated_by_name,
    };
  } catch {
    return null; // a row that no longer validates behaves like a missing one
  }
}

/**
 * The track of this arrangement, or else the most recently saved track of another arrangement of the same song.
 * The result's arrangementId tells which one it is.
 */
export function getTrack(songId: number, arrangementId: number): StoredTrack | null {
  const d = open();
  const exact = d
    .prepare('SELECT * FROM tracks WHERE song_id = ? AND arrangement_id = ?')
    .get(songId, arrangementId) as Row | undefined;
  if (exact) return toStored(exact);
  const sibling = d.prepare('SELECT * FROM tracks WHERE song_id = ? ORDER BY updated_at DESC LIMIT 1').get(songId) as
    Row | undefined;
  return toStored(sibling);
}

export type StoreUser = { id: number; name: string };

/** Copies the current row of this arrangement into tracks_history (no-op when there is none). */
export function archiveRow(
  d: DatabaseSync,
  songId: number,
  arrangementId: number,
  action: 'update' | 'delete',
  user: StoreUser,
): void {
  d.prepare(
    `
    INSERT INTO tracks_history (song_id, arrangement_id, data, updated_at, updated_by_id, updated_by_name,
                                replaced_at, replaced_by_id, replaced_by_name, action)
    SELECT song_id, arrangement_id, data, updated_at, updated_by_id, updated_by_name, ?, ?, ?, ?
    FROM tracks WHERE song_id = ? AND arrangement_id = ?
  `,
  ).run(new Date().toISOString(), user.id, user.name, action, songId, arrangementId);
}

export function inTransaction(d: DatabaseSync, fn: () => void): void {
  d.exec('BEGIN IMMEDIATE');
  try {
    fn();
    d.exec('COMMIT');
  } catch (err) {
    d.exec('ROLLBACK');
    throw err;
  }
}

export function saveTrack(songId: number, arrangementId: number, track: Track, user: StoreUser): StoredTrack {
  const d = open();
  const updatedAt = new Date().toISOString();
  inTransaction(d, () => {
    archiveRow(d, songId, arrangementId, 'update', user);
    d.prepare(
      `
      INSERT INTO tracks (song_id, arrangement_id, data, updated_at, updated_by_id, updated_by_name)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (song_id, arrangement_id) DO UPDATE SET
        data = excluded.data, updated_at = excluded.updated_at,
        updated_by_id = excluded.updated_by_id, updated_by_name = excluded.updated_by_name
    `,
    ).run(songId, arrangementId, JSON.stringify(track), updatedAt, user.id, user.name);
  });
  return { songId, arrangementId, track, updatedAt, updatedBy: user.name };
}

/** Deletes the track; its backup is kept for a while (see restoreTrack). */
export function deleteTrack(songId: number, arrangementId: number, user: StoreUser): void {
  const d = open();
  inTransaction(d, () => {
    archiveRow(d, songId, arrangementId, 'delete', user);
    d.prepare('DELETE FROM tracks WHERE song_id = ? AND arrangement_id = ?').run(songId, arrangementId);
    pruneDeleted(d);
  });
}

/**
 * Undo of deleteTrack: puts the track deleted last back, as it was (also who saved it and when), and takes it out of
 * the backup. 'replaced': there is a saved track again, which stays; 'gone': no backup, or it is too old.
 */
export function restoreTrack(songId: number, arrangementId: number): StoredTrack | 'replaced' | 'gone' {
  const d = open();
  let result: StoredTrack | 'replaced' | 'gone' = 'gone';
  inTransaction(d, () => {
    if (d.prepare('SELECT 1 FROM tracks WHERE song_id = ? AND arrangement_id = ?').get(songId, arrangementId)) {
      result = 'replaced';
      return;
    }
    const row = d
      .prepare(
        `SELECT * FROM tracks_history
         WHERE song_id = ? AND arrangement_id = ? AND action = 'delete' AND replaced_at >= ? ORDER BY id DESC LIMIT 1`,
      )
      .get(songId, arrangementId, deletedCutoff()) as (Row & { id: number }) | undefined;
    const stored = toStored(row);
    if (!row || !stored) return;
    d.prepare(
      `INSERT INTO tracks (song_id, arrangement_id, data, updated_at, updated_by_id, updated_by_name)
       SELECT song_id, arrangement_id, data, updated_at, updated_by_id, updated_by_name
       FROM tracks_history WHERE id = ?`,
    ).run(row.id);
    d.prepare('DELETE FROM tracks_history WHERE id = ?').run(row.id);
    result = stored;
  });
  return result;
}

export type CountInBars = 0 | 1 | 2;
/** eighths: click every 8th note. countIn: bars of count-in for this song; null = the player's default.
 *  clicks: accent / normal / mute per 8th-note tick (JSON in the row); null = first accented. */
export interface SongOptions {
  eighths: boolean;
  countIn: CountInBars | null;
  clicks: ClickLevel[] | null;
}
export const DEFAULT_SONG_OPTIONS: SongOptions = { ...appConfig.playback.songDefaults };

function parseClicks(raw: string | null): ClickLevel[] | null {
  if (!raw) return null;
  try {
    return normalizeClicks(JSON.parse(raw));
  } catch {
    return null;
  }
}

export interface OptionsRow {
  eighths: number;
  count_in: number | null;
  clicks: string | null;
}
export const toOptions = (row: OptionsRow): SongOptions => ({
  eighths: row.eighths === 1,
  countIn: row.count_in === 0 || row.count_in === 1 || row.count_in === 2 ? row.count_in : null,
  clicks: parseClicks(row.clicks),
});

/** Playback options of this arrangement, else of another arrangement of the same song, else the defaults. */
export function getSongOptions(songId: number, arrangementId: number): SongOptions {
  const d = open();
  const row = (d
    .prepare('SELECT eighths, count_in, clicks FROM song_options WHERE song_id = ? AND arrangement_id = ?')
    .get(songId, arrangementId) ??
    d
      .prepare('SELECT eighths, count_in, clicks FROM song_options WHERE song_id = ? ORDER BY updated_at DESC LIMIT 1')
      .get(songId)) as OptionsRow | undefined;
  return row ? toOptions(row) : { ...DEFAULT_SONG_OPTIONS };
}

/** Saves the given options of this arrangement; options left out keep their current value. */
export function saveSongOptions(
  songId: number,
  arrangementId: number,
  patch: Partial<SongOptions>,
  user: StoreUser,
): SongOptions {
  const next = { ...getSongOptions(songId, arrangementId), ...patch };
  open()
    .prepare(
      `
    INSERT INTO song_options (song_id, arrangement_id, eighths, count_in, clicks, updated_at, updated_by_name) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (song_id, arrangement_id) DO UPDATE SET eighths = excluded.eighths, count_in = excluded.count_in, clicks = excluded.clicks,
      updated_at = excluded.updated_at, updated_by_name = excluded.updated_by_name
  `,
    )
    .run(
      songId,
      arrangementId,
      next.eighths ? 1 : 0,
      next.countIn,
      next.clicks ? JSON.stringify(next.clicks) : null,
      new Date().toISOString(),
      user.name,
    );
  return next;
}
