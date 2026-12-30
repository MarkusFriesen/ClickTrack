'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import { type SavedSetlist, loadSavedSetlist, pruneSetlists, saveSetlist } from '@/lib/client/offline';
import { keepDataOnDevice } from '@/lib/client/pwa';
import { flushPendingSongOptions } from '@/lib/client/songOptions';
import type { Route } from '@/lib/routes';
import { keepLyrics } from '@/lib/setlist';
import type { SetlistSong } from '@/lib/types';

/** The service the screen works on, saved on the device. The stage, editor and recorder share the loaded copy. */
export function useSetlist(route: Route, onApiError: (err: unknown) => void) {
  const [setlist, setSetlist] = useState<SavedSetlist | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const setlistRef = useRef(setlist);
  useEffect(() => {
    setlistRef.current = setlist;
  }, [setlist]);
  useEffect(() => {
    void pruneSetlists();
  }, []);

  /** Loads the setlist from ChurchTools (and saves it for offline use); falls back to the saved copy. */
  const load = useCallback(
    async (id: number, preferNetwork = true) => {
      setState('loading');
      const saved = await loadSavedSetlist(id).catch(() => undefined);
      if (saved) setSetlist(saved);
      if (!preferNetwork && saved) {
        setState('idle');
        return;
      }
      try {
        const fresh = keepLyrics(await flushPendingSongOptions(await api.setlist(id)), saved);
        await saveSetlist(fresh);
        // a service is on the device now: ask the browser to keep it (quietly ignored if refused)
        void keepDataOnDevice();
        setSetlist({ ...fresh, savedAt: new Date().toISOString() });
        setState('idle');
      } catch (err) {
        onApiError(err);
        setState(saved ? 'idle' : 'error');
      }
    },
    [onApiError],
  );

  // Entering a service: the saved copy opens at once, and it is refreshed from ChurchTools in the background
  // when online (the editor shares the loaded copy, so it does not reload).
  const eventId = 'id' in route ? route.id : null;
  useEffect(() => {
    if (eventId === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async load from IndexedDB and ChurchTools
    if (route.name === 'event') void load(eventId);
    else if (setlistRef.current?.event.id !== eventId) void load(eventId, false); // editor opened directly
  }, [eventId, route.name, load]);

  const updateSong = useCallback((index: number, patch: Partial<SetlistSong>) => {
    setSetlist((prev) => {
      if (!prev) return prev;
      const next = { ...prev, songs: prev.songs.map((s, i) => (i === index ? { ...s, ...patch } : s)) };
      void saveSetlist(next);
      return next;
    });
  }, []);
  /** Changes a song wherever it stands in the loaded service; nothing happens when it is not in it. */
  const updateSongById = useCallback(
    (songId: number, arrangementId: number, patch: Partial<SetlistSong>) => {
      const songs = setlistRef.current?.songs ?? [];
      songs.forEach((s, i) => {
        if (s.songId === songId && s.arrangementId === arrangementId) updateSong(i, patch);
      });
    },
    [updateSong],
  );
  const forget = useCallback(() => setSetlist(null), []);

  return { setlist: setlist?.event.id === eventId ? setlist : null, state, load, updateSong, updateSongById, forget };
}
