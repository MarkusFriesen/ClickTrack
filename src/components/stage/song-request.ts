import type { PlayRequest } from '@/lib/client/usePlayer';
import type { SetlistSong } from '@/lib/types';

/**
 * What the player gets for a song: its sections from startIndex on, or just a click when it has none.
 * null: the song has no tempo yet, there is nothing to play.
 */
export function songRequest(song: SetlistSong | undefined, startIndex: number, endless: boolean): PlayRequest | null {
  const track = song?.track;
  if (!track) return null;
  const hasSections = track.sections.length > 0;
  return {
    track: hasSections ? track : null,
    bpm: track.bpm,
    meter: track.meter,
    startIndex: hasSections ? startIndex : 0,
    hold: hasSections && endless,
    eighths: song.eighths ?? true,
    clicks: song.clicks ?? null,
    countIn: song.countIn ?? undefined,
  };
}
