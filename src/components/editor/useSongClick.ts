'use client';

import { useState } from 'react';
import type { CountIn } from '@/lib/audio/types';
import type { SongOptionsPatch } from '@/lib/client/api';
import { saveSongOptions } from '@/lib/client/songOptions';
import { getEngine } from '@/lib/client/usePlayer';
import type { SetlistSong } from '@/lib/types';

/** The song's 8th notes and count-in: saved at once, separate from the track. */
export function useSongClick(song: SetlistSong | undefined, onSaved: (patch: Partial<SetlistSong>) => void) {
  const [eighths, setEighths] = useState(true);
  const [countIn, setCountIn] = useState<CountIn | null>(null);
  const save = (options: SongOptionsPatch) => {
    if (!song) return;
    onSaved(options);
    void saveSongOptions(song.songId, song.arrangementId, options);
  };
  return {
    eighths,
    countIn,
    show: (options: { eighths: boolean; countIn: CountIn | null }) => {
      setEighths(options.eighths);
      setCountIn(options.countIn);
    },
    /** Heard at once while the song plays. */
    changeEighths: (on: boolean, playing: boolean) => {
      setEighths(on);
      if (playing) getEngine().setOptions({ subdivision: on });
      save({ eighths: on });
    },
    changeCountIn: (v: CountIn | null) => {
      setCountIn(v);
      save({ countIn: v });
    },
  };
}

export type SongClick = ReturnType<typeof useSongClick>;
