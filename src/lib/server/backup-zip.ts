// The backup file: a zip with one readable JSON file per clicktrack.
//
//   backup.json                                  what this is, when it was made, how many clicktracks it holds
//   song-options.json                            8th notes, click pattern and count-in of the songs
//   clicktracks/<title> - <arrangement> (<song id>-<arrangement id>).json
//
// Only the content counts when it is read back; the file names are for people.

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { normalizeClicks, normalizeTrack } from '@/lib/track';
import { HttpError } from './http';
import type { SongNames } from './song-names';
import type { OptionsEntry, StoreContent, TrackEntry } from './store-backup';

const APP = 'ClickTrack';
/** Raise it when a backup changes so that an older version of the app would read it wrongly. */
const FORMAT = 1;
const MANIFEST = 'backup.json';
const OPTIONS = 'song-options.json';
const FOLDER = 'clicktracks/';
const MAX_NAME_CHARS = 200;
/** Largest zip accepted for a restore. Unit: bytes. */
export const MAX_ZIP_BYTES = 20 * 1024 * 1024;
/** Most it may unpack to, all files together. Unit: bytes. */
const MAX_UNPACKED_BYTES = 100 * 1024 * 1024;

export interface Backup extends StoreContent {
  createdAt: string;
  /** Clicktracks (and options) of the file that are damaged or missing; the rest can still be used. */
  unreadable: number;
}

// --- writing ----------------------------------------------------------------

const toFile = (data: unknown) => strToU8(`${JSON.stringify(data, null, 2)}\n`);

/** A name that Windows, macOS and Linux all accept as part of a file name. */
const fileSafe = (name: string) =>
  name
    .replace(/[\u0000-\u001f\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim();

export function packBackup({ tracks, options }: StoreContent, names: SongNames, createdAt: Date): Uint8Array {
  const files: Record<string, Uint8Array> = {
    [MANIFEST]: toFile({
      app: APP,
      format: FORMAT,
      createdAt: createdAt.toISOString(),
      clicktracks: tracks.length,
      options: options.length,
    }),
    [OPTIONS]: toFile(options),
  };
  for (const entry of tracks) {
    const { title, arrangement } = names(entry.songId, entry.arrangementId);
    const label = [title, arrangement].map((n) => fileSafe(n ?? '')).filter(Boolean);
    const ids = `(${entry.songId}-${entry.arrangementId})`;
    files[`${FOLDER}${[label.join(' - '), ids].filter(Boolean).join(' ')}.json`] = toFile({
      title,
      arrangement,
      ...entry,
    });
  }
  return zipSync(files, { mtime: createdAt });
}

// --- reading ----------------------------------------------------------------

type Raw = Record<string, unknown>;
const notABackup = () => new HttpError(422, 'This is not a ClickTrack backup');

function parse(bytes: Uint8Array | undefined): unknown {
  if (!bytes) return undefined;
  try {
    return JSON.parse(strFromU8(bytes));
  } catch {
    return undefined;
  }
}

const toRaw = (v: unknown): Raw => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error('Not an object');
  return v as Raw;
};

function toId(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0 || v > 999_999_999) throw new Error('Invalid id');
  return v;
}

/** A moment that is not in the future: the newest track of a song is used for its other arrangements. */
function toTime(v: unknown): string {
  const time = typeof v === 'string' ? Date.parse(v) : NaN;
  if (!Number.isFinite(time)) throw new Error('Invalid time');
  return new Date(Math.min(time, Date.now())).toISOString();
}

const toName = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAX_NAME_CHARS) : '');

function toTrackEntry(value: unknown): TrackEntry {
  const r = toRaw(value);
  return {
    songId: toId(r.songId),
    arrangementId: toId(r.arrangementId),
    track: normalizeTrack(r.track),
    updatedAt: toTime(r.updatedAt),
    updatedById: Number.isSafeInteger(r.updatedById) ? (r.updatedById as number) : 0,
    updatedBy: toName(r.updatedBy),
  };
}

function toOptionsEntry(value: unknown): OptionsEntry {
  const r = toRaw(value);
  if (typeof r.eighths !== 'boolean') throw new Error('Invalid options');
  if (r.countIn !== null && r.countIn !== 0 && r.countIn !== 1 && r.countIn !== 2) throw new Error('Invalid options');
  return {
    songId: toId(r.songId),
    arrangementId: toId(r.arrangementId),
    eighths: r.eighths,
    countIn: r.countIn,
    clicks: normalizeClicks(r.clicks),
    updatedAt: toTime(r.updatedAt),
    updatedBy: toName(r.updatedBy),
  };
}

/** The entries that can be read, one per arrangement. */
function readEntries<T extends { songId: number; arrangementId: number }>(
  values: unknown[],
  read: (value: unknown) => T,
): T[] {
  const entries = new Map<string, T>();
  for (const value of values) {
    try {
      const entry = read(value);
      entries.set(`${entry.songId}/${entry.arrangementId}`, entry);
    } catch {
      /* counted by the caller: fewer entries than the manifest says */
    }
  }
  return [...entries.values()];
}

function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  let unpacked = 0;
  try {
    return unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (name !== MANIFEST && name !== OPTIONS && !(name.startsWith(FOLDER) && name.endsWith('.json'))) return false;
        unpacked += originalSize; // unzipSync never unpacks more than this
        if (unpacked > MAX_UNPACKED_BYTES) throw new HttpError(413, 'The backup is too large');
        return true;
      },
    });
  } catch (err) {
    throw err instanceof HttpError ? err : notABackup();
  }
}

/** Reads an uploaded backup. Nothing in it is trusted: every entry is checked like one that is saved in the editor. */
export function unpackBackup(bytes: Uint8Array): Backup {
  const files = unzip(bytes);
  const manifest = parse(files[MANIFEST]) as Raw | null | undefined;
  if (manifest?.app !== APP || typeof manifest.format !== 'number') throw notABackup();
  if (manifest.format > FORMAT) throw new HttpError(422, 'This backup was made by a newer version of ClickTrack');
  let createdAt: string;
  try {
    createdAt = toTime(manifest.createdAt);
  } catch {
    throw notABackup();
  }

  const trackFiles = Object.keys(files).filter((name) => name.startsWith(FOLDER));
  const tracks = readEntries(
    trackFiles.map((name) => parse(files[name])),
    toTrackEntry,
  );
  const optionsRaw = parse(files[OPTIONS]);
  const options = readEntries(Array.isArray(optionsRaw) ? optionsRaw : [], toOptionsEntry);
  const expected = (n: unknown, found: number) => (Number.isSafeInteger(n) ? Math.max(n as number, found) : found);
  const unreadable =
    expected(manifest.clicktracks, trackFiles.length) -
    tracks.length +
    (expected(manifest.options, options.length) - options.length);
  return { createdAt, tracks, options, unreadable };
}
