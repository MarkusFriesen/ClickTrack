'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionUser, Setlist } from '@/lib/types';
import { api, ApiError, isNetworkError } from '@/lib/client/api';
import { clearOfflineData, loadSavedSetlist, pruneSetlists, saveSetlist, type SavedSetlist } from '@/lib/client/offline';
import { setCurrentUser } from '@/lib/client/userPrefs';
import { I18nProvider } from '@/lib/i18n';
import { flushPendingSongOptions } from '@/lib/client/songOptions';
import { keepDataOnDevice } from '@/lib/client/pwa';
import { Login } from './Login';
import { Events } from './Events';
import { Stage } from './Stage';
import { FreePlay } from './FreePlay';
import { Editor } from './Editor';
import { Recorder } from './Recorder';
import { ServiceWorker } from './ServiceWorker';
import { AudioNotice } from './AudioNotice';
import { appConfig } from '@/lib/app-config';

type Route =
  | { name: 'home' }
  | { name: 'event'; id: number }
  | { name: 'edit'; id: number; index: number }
  | { name: 'record'; id: number; index: number }
  | { name: 'free' };

function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'free') return { name: 'free' };
  if (parts[0] === 'e' && /^\d+$/.test(parts[1] ?? '')) {
    const id = Number(parts[1]);
    if (parts[2] === 'edit' && /^\d+$/.test(parts[3] ?? '')) return { name: 'edit', id, index: Number(parts[3]) };
    if (parts[2] === 'record' && /^\d+$/.test(parts[3] ?? '')) return { name: 'record', id, index: Number(parts[3]) };
    return { name: 'event', id };
  }
  return { name: 'home' };
}

export const go = (hash: string) => { window.location.hash = hash; };

/** null = signed out, undefined = not known yet (or offline). */
export type AuthState = SessionUser | null | undefined;

export function App() {
  return (
    <I18nProvider>
      <ServiceWorker />
      <AudioNotice />
      <Router />
    </I18nProvider>
  );
}

function Router() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const [user, setUser] = useState<AuthState>(undefined);
  const [online, setOnline] = useState(true);
  const [setlist, setSetlist] = useState<SavedSetlist | null>(null);
  const [setlistState, setSetlistState] = useState<'idle' | 'loading' | 'error'>('idle');

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    onHash();
    window.addEventListener('hashchange', onHash);
    const onNet = () => setOnline(navigator.onLine);
    onNet();
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    void pruneSetlists();
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me.user);
      setCurrentUser(me.user.id);
      setOnline(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setUser(null);
      else if (isNetworkError(err)) setOnline(false);
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set when it answers
  useEffect(() => { void checkAuth(); }, [checkAuth, online]);

  // The launch picture (#splash, layout.tsx) stays until the first screen is known: signed in or out, or offline.
  // On a network that hangs it waits at most a second; the saved services are listed while the check goes on.
  const [splashWaited, setSplashWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSplashWaited(true), appConfig.network.launchWaitMs);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (user !== undefined || !online || splashWaited || route.name === 'free') document.documentElement.dataset.ready = '1';
  }, [user, online, splashWaited, route.name]);
  // While offline, look for the server now and then (navigator.onLine stays true on a dead Wi-Fi).
  useEffect(() => {
    if (online) return;
    const id = setInterval(() => void checkAuth(), appConfig.network.authCheckIntervalMs);
    return () => clearInterval(id);
  }, [online, checkAuth]);

  const eventId = route.name === 'event' || route.name === 'edit' || route.name === 'record' ? route.id : null;
  const setlistRef = useRef(setlist);
  useEffect(() => { setlistRef.current = setlist; }, [setlist]);

  /** Loads the setlist from ChurchTools (and saves it for offline use); falls back to the saved copy. */
  const loadSetlist = useCallback(async (id: number, preferNetwork = true) => {
    const saved = await loadSavedSetlist(id).catch(() => undefined);
    setSetlistState('loading');
    if (saved) setSetlist(saved);
    if (!preferNetwork && saved) { setSetlistState('idle'); return; }
    try {
      const fresh: Setlist = await flushPendingSongOptions(await api.setlist(id));
      await saveSetlist(fresh);
      // a service is on the device now: ask the browser to keep it (quietly ignored if refused)
      void keepDataOnDevice();
      setSetlist({ ...fresh, savedAt: new Date().toISOString() });
      setSetlistState('idle');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setUser(null);
      if (isNetworkError(err)) setOnline(false);
      setSetlistState(saved ? 'idle' : 'error');
    }
  }, []);

  // Entering a service: the saved copy opens at once, and it is refreshed from ChurchTools in the background
  // when online (the editor shares the loaded copy, so it does not reload).
  useEffect(() => {
    if (eventId === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async load from IndexedDB and ChurchTools
    if (route.name === 'event') void loadSetlist(eventId);
    else if (setlistRef.current?.event.id !== eventId) void loadSetlist(eventId, false); // editor opened directly
  }, [eventId, route.name, loadSetlist]);

  const goOffline = useCallback(() => setOnline(false), []);

  /** Explicit sign-out: end the session, then forget what this person saved on the device. */
  const signOut = useCallback(async () => {
    await api.logout().catch(() => undefined);
    await clearOfflineData();
    setCurrentUser(null);
    setSetlist(null);
    setUser(null);
  }, []);

  const updateSong = useCallback((index: number, patch: Partial<Setlist['songs'][number]>) => {
    setSetlist((prev) => {
      if (!prev) return prev;
      const next = { ...prev, songs: prev.songs.map((s, i) => (i === index ? { ...s, ...patch } : s)) };
      void saveSetlist(next);
      return next;
    });
  }, []);

  // the stage and the recorder work from the saved copy of a service, also when signed out
  const needsLogin = user === null && route.name !== 'free' && !((route.name === 'event' || route.name === 'record') && setlist?.event.id === route.id);
  if (needsLogin) return <Login onSignedIn={(u) => { setUser(u); setCurrentUser(u.id); }} />;

  switch (route.name) {
    case 'free':
      return <FreePlay />;
    case 'event':
      return (
        <Stage
          setlist={setlist?.event.id === route.id ? setlist : null}
          state={setlistState}
          online={online}
          onRefresh={() => loadSetlist(route.id)}
          onSignOut={async () => { await signOut(); go('#/'); }}
          onSongChange={updateSong}
        />
      );
    case 'edit':
      return (
        <Editor
          setlist={setlist?.event.id === route.id ? setlist : null}
          index={route.index}
          online={online}
          onSaved={updateSong}
        />
      );
    case 'record':
      return <Recorder setlist={setlist?.event.id === route.id ? setlist : null} index={route.index} />;
    default:
      return <Events user={user} online={online} onOffline={goOffline} onSignOut={signOut} />;
  }
}
