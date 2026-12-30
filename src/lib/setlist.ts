import type { Setlist } from './types';

type Songs = Pick<Setlist, 'songs'>;

/**
 * The fresh setlist, with the saved texts of the songs whose text could not be loaded this time (it is missing then;
 * null: the song has none).
 */
export function keepLyrics<T extends Songs>(fresh: T, saved: Songs | null | undefined): T {
  if (!saved) return fresh;
  return {
    ...fresh,
    songs: fresh.songs.map((s) => {
      if (s.lyrics !== undefined) return s;
      const before = saved.songs.find((o) => o.songId === s.songId && o.arrangementId === s.arrangementId && o.lyrics);
      return before ? { ...s, lyrics: before.lyrics } : s;
    }),
  };
}
