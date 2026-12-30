'use client';

import { useCallback, useEffect, useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { ApiError, api, isNetworkError } from '@/lib/client/api';
import { setHubMode } from '@/lib/client/hubMode';
import { clearOfflineData } from '@/lib/client/offline';
import { setCurrentUser } from '@/lib/client/userPrefs';
import type { AuthState, SessionUser } from '@/lib/types';

/** Who is signed in, and whether the server can be reached. */
export function useSession() {
  const [user, setUser] = useState<AuthState>(undefined);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const onNet = () => setOnline(navigator.onLine);
    onNet();
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, []);

  /** A call failed: signed out by the server, or no network. */
  const onApiError = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) setUser(null);
    else if (isNetworkError(err)) setOnline(false);
  }, []);
  const goOffline = useCallback(() => setOnline(false), []);
  const signIn = useCallback((u: SessionUser) => {
    setUser(u);
    setCurrentUser(u.id);
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const me = await api.me();
      setHubMode(me.hub === true);
      signIn(me.user);
      setOnline(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setHubMode(err.hub);
      onApiError(err);
    }
  }, [signIn, onApiError]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set when it answers
    void checkAuth();
  }, [checkAuth, online]);
  // While offline, look for the server now and then (navigator.onLine stays true on a dead Wi-Fi).
  useEffect(() => {
    if (online) return;
    const id = setInterval(() => void checkAuth(), appConfig.network.authCheckIntervalMs);
    return () => clearInterval(id);
  }, [online, checkAuth]);

  /** Explicit sign-out: end the session, then forget what this person saved on the device. */
  const signOut = useCallback(async () => {
    await api.logout().catch(() => undefined);
    await clearOfflineData();
    setCurrentUser(null);
    setUser(null);
  }, []);

  return { user, online, signIn, signOut, goOffline, onApiError };
}
