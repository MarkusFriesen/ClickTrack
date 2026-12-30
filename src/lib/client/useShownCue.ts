'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { cueAt, type BeamerCue } from '@/lib/beamer/timeline';

/** The slide of the timeline that counts now; changes by itself when the next one is due. */
export function useShownCue(cues: readonly BeamerCue[]): BeamerCue | null {
  const subscribe = useCallback(
    (onDue: () => void) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const waitForNext = () => {
        const now = Date.now();
        const next = cues.find((c) => c.at > now);
        if (!next) return;
        timer = setTimeout(() => {
          onDue();
          waitForNext();
        }, next.at - now);
      };
      waitForNext();
      return () => clearTimeout(timer);
    },
    [cues],
  );
  return useSyncExternalStore(
    subscribe,
    () => cueAt(cues, Date.now()),
    () => null,
  );
}
