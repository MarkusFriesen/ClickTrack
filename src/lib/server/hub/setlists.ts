// The handed-over setlists: one file per event in HUB_DATA_DIR.

import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Setlist } from '../../types';
import { getHubDataDir } from '../config';
import { checkSetlist } from './setlist-check';

const fileOf = (eventId: number) => path.join(/*turbopackIgnore: true*/ getHubDataDir(), `${eventId}.json`);

/** null: not handed over, or the file cannot be used. */
export function readHubSetlist(eventId: number): Setlist | null {
  let content: string;
  try {
    content = fs.readFileSync(/*turbopackIgnore: true*/ fileOf(eventId), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
  try {
    return checkSetlist(JSON.parse(content), eventId);
  } catch (err) {
    console.error(`[hub] ${eventId}.json cannot be used: ${err instanceof Error ? err.message : 'unknown error'}`);
    return null;
  }
}

/** Quick: page cues ask several times a second. */
export const hasHubSetlist = (eventId: number): boolean => fs.existsSync(/*turbopackIgnore: true*/ fileOf(eventId));

/** When the setlist of a handed-over event was written here, as ISO time by this computer's clock. */
export const hubSetlistSavedAt = (eventId: number): string =>
  fs.statSync(/*turbopackIgnore: true*/ fileOf(eventId)).mtime.toISOString();

/** All of them, the earliest service first. */
export function listHubSetlists(): Setlist[] {
  const dir = getHubDataDir();
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) return [];
  return fs
    .readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((name) => /^[1-9]\d{0,8}\.json$/.test(name))
    .map((name) => readHubSetlist(parseInt(name, 10)))
    .filter((setlist) => setlist !== null)
    .sort((a, b) => Date.parse(a.event.startDate) - Date.parse(b.event.startDate));
}

/**
 * Saves a checked setlist in one step, so nobody reads half a file. An older copy does not replace a newer one, and the
 * same one again (a page opened once more) leaves the file and its time alone: nothing newer has come.
 */
export function saveHubSetlist(setlist: Setlist): void {
  const { id } = setlist.event;
  const known = readHubSetlist(id);
  if (known && Date.parse(known.fetchedAt) > Date.parse(setlist.fetchedAt)) return;
  if (isDeepStrictEqual(known, setlist)) return;
  const file = fileOf(id);
  const draft = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ draft, JSON.stringify(setlist));
    fs.renameSync(/*turbopackIgnore: true*/ draft, file);
  } catch (err) {
    fs.rmSync(/*turbopackIgnore: true*/ draft, { force: true });
    throw err;
  }
}
