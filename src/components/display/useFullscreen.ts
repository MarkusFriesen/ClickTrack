'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';

const QUERY = '(display-mode: fullscreen)';

/** Also true for F11 and for a window that was opened full-screen. */
const isFullscreen = () => document.fullscreenElement !== null || window.matchMedia(QUERY).matches;

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(QUERY);
  document.addEventListener('fullscreenchange', onChange);
  query.addEventListener('change', onChange);
  return () => {
    document.removeEventListener('fullscreenchange', onChange);
    query.removeEventListener('change', onChange);
  };
}

/** Whether the window fills the screen, and the way there. */
export function useFullscreen() {
  const full = useSyncExternalStore(subscribe, isFullscreen, () => true);
  const enter = useCallback(() => {
    if (!isFullscreen()) void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);
  // refused without a click, unless the browser is set to allow it for this site
  useEffect(enter, [enter]);
  return { full, enter };
}
