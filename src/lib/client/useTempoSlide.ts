'use client';

// The touch side of sliding across the beat plates to change the tempo (the feel is in lib/tempo-slide.ts).
// Pointer events cover fingers, pens and the mouse alike. A tap stays a tap: only a clear sideways move becomes
// a slide, and the click that would follow a slide is swallowed so no beat plate is toggled by it.

import { useCallback, useRef, useState } from 'react';
import type { PointerEvent, MouseEvent } from 'react';
import { slideBpm, slideMove, slideStart, type SlideState } from '@/lib/tempo-slide';

interface Options {
  enabled: boolean;
  /** The slide begins; return false to refuse it (nothing to change right now). */
  begin: () => boolean;
  /** The tempo change of this slide so far, in whole BPM (positive = faster). */
  change: (delta: number) => void;
  /** The finger lifted. */
  end: () => void;
}

export function useTempoSlide({ enabled, begin, change, end }: Options) {
  const touch = useRef<{ id: number; s: SlideState; active: boolean; last: number } | null>(null);
  const swallowClick = useRef(false);
  const [sliding, setSliding] = useState(false);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
      touch.current = { id: e.pointerId, s: slideStart(e.clientX, e.clientY, e.timeStamp), active: false, last: 0 };
    },
    [enabled],
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const g = touch.current;
      if (!g || g.id !== e.pointerId) return;
      const wasArmed = g.s.armed;
      g.s = slideMove(g.s, e.clientX, e.clientY, e.timeStamp);
      if (!wasArmed && g.s.armed) {
        if (!begin()) {
          touch.current = null;
          return;
        }
        g.active = true;
        setSliding(true);
        // keep getting the moves when the finger leaves the plates
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* not capturable: the slide ends at the edge */
        }
      }
      if (!g.active) return;
      const delta = slideBpm(g.s);
      if (delta !== g.last) {
        g.last = delta;
        change(delta);
      }
    },
    [begin, change],
  );

  const finish = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const g = touch.current;
      if (!g || g.id !== e.pointerId) return;
      touch.current = null;
      if (!g.active) return;
      swallowClick.current = true;
      setTimeout(() => {
        swallowClick.current = false;
      }, 400);
      setSliding(false);
      end();
    },
    [end],
  );

  const onClickCapture = useCallback((e: MouseEvent<HTMLElement>) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  return {
    sliding,
    handlers: { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish, onClickCapture },
  };
}
