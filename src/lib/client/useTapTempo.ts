'use client';

import { useRef } from 'react';
import { appConfig } from '@/lib/app-config';
import { clampBpm } from '@/lib/track';

/** How many taps the tempo is averaged over. */
const MAX_TAPS = 6;

/** Tap tempo: returns the handler of the Tap button. From the second tap on, onBpm gets the tempo of the last taps. */
export function useTapTempo(onBpm: (bpm: number) => void): () => void {
  const taps = useRef<number[]>([]);
  return () => {
    const now = performance.now();
    const list = taps.current;
    if (list.length && now - list[list.length - 1] > appConfig.recorder.tapResetMs) list.length = 0;
    list.push(now);
    if (list.length > MAX_TAPS) list.shift();
    if (list.length >= 2) onBpm(clampBpm(60000 / ((list[list.length - 1] - list[0]) / (list.length - 1))));
  };
}
