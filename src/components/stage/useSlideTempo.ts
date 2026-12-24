'use client';

import { useEffect, useRef, useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { getEngine } from '@/lib/client/usePlayer';
import { useTempoSlide } from '@/lib/client/useTempoSlide';

/** How long the slid tempo stays shown after the finger lifts: the frames catch up within a beat. */
const KEEP_SHOWN_MS = 1500;

/**
 * One slide: the tempo factor and the shown tempo it began with, the tempo the click was started with, the factor
 * now.
 */
interface Slide {
  factor0: number;
  shown0: number;
  written: number;
  factor: number;
}

/**
 * Sliding across the beat plates while a song plays, with sections or click only: right is faster, left is slower
 * (see lib/tempo-slide.ts). The click follows at once; when the finger lifts, onSlid gets the new song tempo.
 * `bpm` is the tempo shown while (and just after) sliding.
 */
export function useSlideTempo(enabled: boolean, onSlid: (songBpm: number) => void) {
  const slide = useRef<Slide | null>(null);
  const [bpm, setBpm] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const { sliding, handlers } = useTempoSlide({
    enabled,
    begin: () => {
      const e = getEngine();
      const written = e.writtenBpm,
        f = e.lastFrame;
      if (!written || !f) return false;
      if (timer.current) clearTimeout(timer.current);
      const shown0 = Math.round(f.beatBpm);
      slide.current = { factor0: e.tempoFactor, shown0, written, factor: e.tempoFactor };
      setBpm(shown0);
      return true;
    },
    change: (delta) => {
      const s = slide.current;
      if (!s) return;
      const lim = appConfig.limits;
      const target = Math.min(lim.maxBpm, Math.max(lim.minBpm, s.shown0 + delta));
      // the tempo shown moves by whole BPM; the song tempo behind it must stay within the limits too
      s.factor = Math.min(lim.maxBpm / s.written, Math.max(lim.minBpm / s.written, (s.factor0 * target) / s.shown0));
      getEngine().setTempoScale(s.factor);
      setBpm(Math.round((s.shown0 * s.factor) / s.factor0));
    },
    end: () => {
      const s = slide.current;
      slide.current = null;
      timer.current = setTimeout(() => setBpm(null), KEEP_SHOWN_MS);
      if (s) onSlid(Math.round(s.written * s.factor * 100) / 100);
    },
  });
  return { bpm, sliding, handlers };
}
