'use client';

// Tempo changed for one service on this device only: never sent to the server, the song's saved tempo stays.
// Kept per event and song (song + arrangement), so a refreshed or reordered setlist keeps them.

import { useCallback, useEffect, useState } from 'react';
import type { SetlistSong } from '@/lib/types';
import { scaleTempo } from '@/lib/track';
import { bpmPrefKey as prefKey, getPref, setPref } from './offline';

export type BpmOverrides = Record<string, number>;

export const bpmKey = (song: Pick<SetlistSong, 'songId' | 'arrangementId'>) => `${song.songId}/${song.arrangementId}`;

/** The tempo changes of one event on this device; set(key, null) goes back to the saved tempo. */
export function useBpmOverrides(
  eventId: number | null,
): readonly [BpmOverrides, (key: string, bpm: number | null) => void] {
  const [state, setState] = useState<{ eventId: number | null; value: BpmOverrides }>({ eventId, value: {} });
  useEffect(() => {
    if (eventId === null) return;
    let cancelled = false;
    void getPref<BpmOverrides>(prefKey(eventId), {}).then((value) => {
      if (!cancelled) setState({ eventId, value });
    });
    return () => {
      cancelled = true;
    };
  }, [eventId]);
  const current = state.eventId === eventId ? state.value : {};
  const set = useCallback(
    (key: string, bpm: number | null) => {
      if (eventId === null) return;
      setState((prev) => {
        const next = { ...(prev.eventId === eventId ? prev.value : {}) };
        if (bpm === null) delete next[key];
        else next[key] = bpm;
        void setPref(prefKey(eventId), next);
        return { eventId, value: next };
      });
    },
    [eventId],
  );
  return [current, set] as const;
}

/**
 * The setlist's songs with this device's tempo changes applied. An override is the new song tempo; sections with a
 * tempo of their own (and an end tempo) scale by the same factor, so the song's changes keep their proportions.
 */
export function applyBpmOverrides(songs: SetlistSong[], overrides: BpmOverrides): SetlistSong[] {
  if (!Object.keys(overrides).length) return songs;
  return songs.map((s) => {
    const bpm = s.track ? overrides[bpmKey(s)] : undefined;
    return bpm && s.track ? { ...s, track: scaleTempo(s.track, bpm) } : s;
  });
}
