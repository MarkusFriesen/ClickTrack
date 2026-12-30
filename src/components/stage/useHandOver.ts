'use client';

import { useEffect, useRef, useState } from 'react';
import { handOver } from '@/lib/client/eventSongHub';
import type { SavedSetlist } from '@/lib/client/offline';

/**
 * Gives the open service to the ClickTrack in hub mode on this computer (`clickTrack`; null: there is none), from which
 * the Music Director's phone plays it: whenever a new copy is there, and again with each `answer` of the hub until it
 * worked. Returns whether it is there; undefined: not known.
 */
export function useHandOver(
  clickTrack: string | null,
  setlist: SavedSetlist | null,
  answer: unknown,
): boolean | undefined {
  const [result, setResult] = useState<{ to: string; eventId: number; ok: boolean }>();
  const given = useRef<{ to: string; setlist: SavedSetlist }>(undefined);

  useEffect(() => {
    if (!clickTrack || !setlist) return;
    if (given.current?.to === clickTrack && given.current.setlist === setlist) return;
    const ctrl = new AbortController();
    void handOver(clickTrack, setlist, ctrl.signal).then((ok) => {
      if (ctrl.signal.aborted) return;
      if (ok) given.current = { to: clickTrack, setlist };
      setResult({ to: clickTrack, eventId: setlist.event.id, ok });
    });
    return () => ctrl.abort();
  }, [clickTrack, setlist, answer]);

  return result && result.to === clickTrack && result.eventId === setlist?.event.id ? result.ok : undefined;
}
