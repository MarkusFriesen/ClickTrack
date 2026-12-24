'use client';

import { useEffect } from 'react';

/** Keyboard control of a screen. Keys typed into a field are left alone; `paused` (an open menu) turns it off. */
export function useKeys(onKey: (e: KeyboardEvent) => void, paused = false): void {
  // no dependency list on purpose: the handler always sees the values of the latest render
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (paused || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
      onKey(e);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  });
}
