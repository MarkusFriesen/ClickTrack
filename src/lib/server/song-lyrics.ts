// The text of a song from its SongBeamer file (.sng) in ChurchTools.

import type { CookieJar } from 'tough-cookie';
import { appConfig } from '../app-config';
import { parseSngSong, type SongLyrics } from '../generate/lyrics';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from './download';
import { HttpError } from './http';

const settings = appConfig.server.songFile;

export interface SongFile {
  name: string;
  fileUrl: string;
  /** Changes whenever the file does; '' when ChurchTools does not say. */
  version: string;
}

interface WithFiles {
  isDefault: boolean;
  files: SongFile[];
}

export interface LoadedLyrics {
  song: SongLyrics | null;
  file: string | null;
  /** missing: there is no .sng; failed: there is one, but it could not be downloaded or read. */
  status: 'ok' | 'missing' | 'failed';
}

type ReadFile = (jar: CookieJar, file: SongFile) => Promise<SongLyrics>;

const readFile: ReadFile = async (jar, file) => {
  const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(file.fileUrl), {
    name: file.name,
    maxBytes: settings.maxBytes,
    timeoutMs: settings.timeoutMs,
  });
  return parseSngSong(new TextDecoder(isUtf8(bytes) ? 'utf-8' : 'windows-1252').decode(bytes));
};

function isUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/**
 * Texts read lately. Only somebody who got the file's address from ChurchTools (in the songs of an agenda they may see)
 * asks for it here, so one person's download can serve the others.
 */
const cache = new Map<string, { at: number; text: Promise<SongLyrics> }>();

const readFileCached: ReadFile = (jar, file) => {
  const key = `${file.version}:${file.fileUrl}`;
  const known = cache.get(key);
  if (known && Date.now() - known.at < settings.cacheMs) return known.text;
  const text = readFile(jar, file);
  cache.delete(key);
  cache.set(key, { at: Date.now(), text });
  // a failed download is tried again the next time
  text.catch(() => {
    if (cache.get(key)?.text === text) cache.delete(key);
  });
  if (cache.size > settings.cacheEntries) cache.delete(cache.keys().next().value!);
  return text;
};

/**
 * Downloads and parses the song's SongBeamer text (.sng). Every song in ChurchTools has one, but not always on
 * the planned arrangement: the arrangement's own file comes first, then the default arrangement's, then any other.
 * The first file that parses into sections wins. Errors other than an expired session are reported, not thrown.
 */
export async function loadLyrics(
  jar: CookieJar,
  arrangements: readonly WithFiles[],
  arr: WithFiles | undefined,
  read: ReadFile = readFile,
): Promise<LoadedLyrics> {
  const others = arrangements.filter((a) => a !== arr).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const files = [arr, ...others].flatMap((a) => a?.files.filter((f) => /\.sng$/i.test(f.name)) ?? []);
  if (!files.length) return { song: null, file: null, status: 'missing' };
  for (const file of files) {
    try {
      const song = await read(jar, file);
      if (song.blocks.length) return { song, file: file.name, status: 'ok' };
    } catch (err) {
      if (err instanceof HttpError && err.status === 401) throw err;
      console.error(`[songs] could not load ${file.name}: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }
  return { song: null, file: null, status: 'failed' };
}

/**
 * The text of a song in a setlist (SetlistSong.lyrics): null when there is none, undefined when it could not be loaded
 * in time. Never throws: a service opens without its texts, too.
 */
export async function loadSetlistLyrics(
  jar: CookieJar,
  arrangements: readonly WithFiles[],
  arr: WithFiles | undefined,
): Promise<SongLyrics | null | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), settings.setlistWaitMs);
  });
  const loaded = loadLyrics(jar, arrangements, arr, readFileCached)
    .then(({ song, status }) => (status === 'failed' ? undefined : song))
    .catch(() => undefined);
  try {
    return await Promise.race([loaded, tooLate]);
  } finally {
    clearTimeout(timer);
  }
}
