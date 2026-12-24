'use client';

import type { CountIn } from '@/lib/audio/types';
import type { SongOptionsPatch } from '@/lib/client/api';
import { saveSongOptions } from '@/lib/client/songOptions';
import { getEngine } from '@/lib/client/usePlayer';
import type { ClickLevel } from '@/lib/track';
import type { SetlistSong } from '@/lib/types';
import type { StagePlayer } from './useStagePlayer';

/** The options saved with the shown song: 8th notes, its own count-in and its accents. */
export function useSongOptions(
  { playing, song, index, queued }: StagePlayer,
  onSongChange: (index: number, patch: Partial<SetlistSong>) => void,
) {
  const change = (options: SongOptionsPatch) => {
    if (!song) return;
    onSongChange(index, options);
    void saveSongOptions(song.songId, song.arrangementId, options);
  };
  const eighths = song?.eighths ?? true;
  return {
    eighths,
    /** 8th notes on/off: applies at once, also while playing. */
    toggleEighths: () => {
      if (song && playing) getEngine().setOptions({ subdivision: !eighths });
      change({ eighths: !eighths });
    },
    /** Count-in of this song (null = the menu setting); applies from the next Play. */
    setCountIn: (countIn: CountIn | null) => change({ countIn }),
    /** A beat plate tapped (accent → normal → mute): heard from the next click. */
    setClicks: (clicks: ClickLevel[] | null) => {
      if (song && playing && queued === null) getEngine().setOptions({ clicks });
      change({ clicks });
    },
  };
}
