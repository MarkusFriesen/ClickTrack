'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SavedTrackSummary } from '@/lib/backup';
import { ApiError, api } from '@/lib/client/api';
import type { AuthState } from '@/lib/types';

/** loading, the list, or why there is none: the person may not see it, or it could not be loaded. */
export type SavedTracks = SavedTrackSummary[] | 'loading' | 'notAllowed' | 'failed';

/** All saved clicktracks, loaded while signed in and online; `reload` after a restore or a failed try. */
export function useSavedTracks(user: AuthState, online: boolean, onApiError: (err: unknown) => void) {
  const [tracks, setTracks] = useState<SavedTracks>('loading');
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!user || !online) return;
    let current = true;
    api
      .savedTracks()
      .then((list) => {
        if (current) setTracks(list);
      })
      .catch((err) => {
        if (!current) return;
        setTracks(err instanceof ApiError && err.status === 403 ? 'notAllowed' : 'failed');
        onApiError(err);
      });
    return () => {
      current = false;
    };
  }, [user, online, onApiError, round]);
  const reload = useCallback(() => {
    setTracks((now) => (now === 'failed' ? 'loading' : now)); // a list that is there stays while it reloads
    setRound((n) => n + 1);
  }, []);
  return { tracks, reload };
}
