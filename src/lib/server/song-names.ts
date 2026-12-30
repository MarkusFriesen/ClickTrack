import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { categoryIdOf } from './access';
import { describeError, getStatus } from './churchtools';

export interface SongName {
  /** null when ChurchTools does not know them, or did not answer. */
  title: string | null;
  arrangement: string | null;
}
export type SongNames = (songId: number, arrangementId: number) => SongName;

/** Also whether ChurchTools has this arrangement, and the song's category, which decides who may edit it. */
type FoundSongs = (songId: number, arrangementId: number) => SongName & { found: boolean; categoryId: number | null };

/** Songs asked for in one ChurchTools request, and how many such requests run at once. */
const SONGS_PER_REQUEST = 50;
const REQUESTS_AT_ONCE = 4;

interface RawSong {
  id?: unknown;
  name?: unknown;
  category?: unknown;
  arrangements?: { id?: unknown; name?: unknown }[] | null;
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/**
 * Asks ChurchTools for the names of these songs, many at once. Without an answer the names are missing, but nothing
 * fails (except an expired login): a backup must also be possible while ChurchTools has trouble.
 */
export async function loadSongNames(client: ChurchToolsClient, songIds: Iterable<number>): Promise<FoundSongs> {
  const ids = [...new Set(songIds)];
  const songs = new Map<number, RawSong>();
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const some = ids.slice(next, (next += SONGS_PER_REQUEST));
      try {
        const found = await client.get<unknown>('/songs', { ids: some, page: 1, limit: SONGS_PER_REQUEST });
        for (const song of Array.isArray(found) ? (found as RawSong[]) : []) songs.set(Number(song?.id), song);
      } catch (err) {
        if (getStatus(err) === 401) throw err;
        console.error(`[backup] could not read the song names: ${describeError(err)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: REQUESTS_AT_ONCE }, worker));
  return (songId, arrangementId) => {
    const song = songs.get(songId);
    const arrangement = Array.isArray(song?.arrangements)
      ? song.arrangements.find((a) => Number(a?.id) === arrangementId)
      : undefined;
    return {
      title: text(song?.name),
      arrangement: text(arrangement?.name),
      found: arrangement !== undefined,
      categoryId: categoryIdOf(song?.category),
    };
  };
}
