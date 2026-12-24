'use client';

import { useEffect, useRef, useState } from 'react';
import type { SavedSetlist } from '@/lib/client/offline';

const storageKey = (setlist: SavedSetlist) => `ct-song-${setlist.event.id}`;

function storedIndex(setlist: SavedSetlist | null): number {
  if (!setlist || typeof sessionStorage === 'undefined') return 0;
  const stored = Number(sessionStorage.getItem(storageKey(setlist)));
  return Number.isInteger(stored) && stored >= 0 && stored < setlist.songs.length ? stored : 0;
}

/** The selected song, kept per event, so a reload or a trip to the editor keeps your place. */
export function useSongIndex(setlist: SavedSetlist | null) {
  const [index, setIndex] = useState(() => storedIndex(setlist));
  const restoredFor = useRef<number | null>(setlist?.event.id ?? null);
  useEffect(() => {
    if (!setlist || restoredFor.current === setlist.event.id) return;
    restoredFor.current = setlist.event.id;
    setIndex(storedIndex(setlist));
  }, [setlist?.event.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (setlist && restoredFor.current === setlist.event.id) sessionStorage.setItem(storageKey(setlist), String(index));
  }, [index, setlist]);
  return [index, setIndex] as const;
}
