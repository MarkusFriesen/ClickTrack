// Reads the whole track store for a backup, and puts a backup back into it.

import { isDeepStrictEqual } from 'node:util';
import type { RestoreMode, RestoreReport } from '@/lib/backup';
import { normalizeTrack, type Track } from '@/lib/track';
import { archiveRow, inTransaction, open, toOptions, type OptionsRow, type SongOptions, type StoreUser } from './store';

interface Key {
  songId: number;
  arrangementId: number;
}

export interface TrackEntry extends Key {
  track: Track;
  updatedAt: string;
  updatedById: number;
  updatedBy: string;
}

export interface OptionsEntry extends Key, SongOptions {
  updatedAt: string;
  updatedBy: string;
}

export interface StoreContent {
  tracks: TrackEntry[];
  options: OptionsEntry[];
}

interface TrackRow {
  song_id: number;
  arrangement_id: number;
  data: string;
  updated_at: string;
  updated_by_id: number;
  updated_by_name: string;
}

function toEntry(row: TrackRow): TrackEntry | null {
  try {
    return {
      songId: row.song_id,
      arrangementId: row.arrangement_id,
      track: normalizeTrack(JSON.parse(row.data)),
      updatedAt: row.updated_at,
      updatedById: row.updated_by_id,
      updatedBy: row.updated_by_name,
    };
  } catch {
    // the rest of the app treats such a row like a missing one, too (store.ts)
    console.error(`[backup] the saved track of song ${row.song_id}/${row.arrangement_id} is not valid`);
    return null;
  }
}

/** Every saved track, and the playback options of every song. Without the overwritten and deleted versions. */
export function readStore(): StoreContent {
  const d = open();
  const tracks = d.prepare('SELECT * FROM tracks ORDER BY song_id, arrangement_id').all() as unknown as TrackRow[];
  const options = d
    .prepare('SELECT * FROM song_options ORDER BY song_id, arrangement_id')
    .all() as unknown as (OptionsRow & Omit<TrackRow, 'data' | 'updated_by_id'>)[];
  return {
    tracks: tracks.map(toEntry).filter((t) => t !== null),
    options: options.map((row) => ({
      songId: row.song_id,
      arrangementId: row.arrangement_id,
      ...toOptions(row),
      updatedAt: row.updated_at,
      updatedBy: row.updated_by_name,
    })),
  };
}

const keyOf = (k: Key) => `${k.songId}/${k.arrangementId}`;
const optionsOf = ({ eighths, countIn, clicks }: SongOptions): SongOptions => ({ eighths, countIn, clicks });

/**
 * Compares a backup with the store and, unless `mode` is 'check', writes it: all of it or nothing. Entries come back as
 * they were, also who saved them and when. A track that is replaced goes to tracks_history first, like one overwritten
 * by saving. The report describes the store as it was before.
 */
export function restoreStore(
  backup: StoreContent & { createdAt: string },
  mode: RestoreMode,
  user: StoreUser,
): Omit<RestoreReport, 'unreadable'> {
  const d = open();
  const report = {
    createdAt: backup.createdAt,
    tracks: { missing: 0, changed: 0, same: 0, newer: 0 },
    options: { missing: 0, changed: 0, same: 0 },
  };
  const writes = { missing: mode !== 'check', changed: mode === 'all', same: false };
  const saveTrackRow = d.prepare(
    `INSERT OR REPLACE INTO tracks (song_id, arrangement_id, data, updated_at, updated_by_id, updated_by_name)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const saveOptionsRow = d.prepare(
    `INSERT OR REPLACE INTO song_options
       (song_id, arrangement_id, eighths, count_in, clicks, updated_at, updated_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );

  inTransaction(d, () => {
    const now = readStore();
    const tracksNow = new Map(now.tracks.map((t) => [keyOf(t), t]));
    const optionsNow = new Map(now.options.map((o) => [keyOf(o), o]));

    for (const t of backup.tracks) {
      const here = tracksNow.get(keyOf(t));
      const state = !here ? 'missing' : isDeepStrictEqual(here.track, t.track) ? 'same' : 'changed';
      report.tracks[state]++;
      if (state === 'changed' && here && here.updatedAt > backup.createdAt) report.tracks.newer++;
      if (!writes[state]) continue;
      archiveRow(d, t.songId, t.arrangementId, 'update', user);
      saveTrackRow.run(t.songId, t.arrangementId, JSON.stringify(t.track), t.updatedAt, t.updatedById, t.updatedBy);
    }
    for (const o of backup.options) {
      const here = optionsNow.get(keyOf(o));
      const state = !here ? 'missing' : isDeepStrictEqual(optionsOf(here), optionsOf(o)) ? 'same' : 'changed';
      report.options[state]++;
      if (!writes[state]) continue;
      saveOptionsRow.run(
        o.songId,
        o.arrangementId,
        o.eighths ? 1 : 0,
        o.countIn,
        o.clicks ? JSON.stringify(o.clicks) : null,
        o.updatedAt,
        o.updatedBy,
      );
    }
  });
  return report;
}
