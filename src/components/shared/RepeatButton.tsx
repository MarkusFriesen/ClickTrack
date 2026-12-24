'use client';

import { type ReactNode, useRef, useEffect } from 'react';
import { appConfig } from '@/lib/app-config';

/**
 * A button that steps once on press and keeps stepping while held (after 400 ms, every 80 ms, then faster),
 * like the tempo buttons of a hardware metronome. Keyboard activation steps once.
 */
export function RepeatButton({
  onStep,
  className,
  label,
  children,
}: {
  onStep: (size: number) => void;
  className?: string;
  label: string;
  children: ReactNode;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeats = useRef(0);
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  }, [onStep]);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const repeat = () => {
    // after about two seconds of holding (25 repeats), jump in fives
    repeats.current += 1;
    step.current(
      repeats.current > appConfig.playback.repeatButton.fastAfterRepeats ? appConfig.playback.repeatButton.fastStep : 1,
    );
    timer.current = setTimeout(repeat, appConfig.playback.repeatButton.repeatMs);
  };

  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        repeats.current = 0;
        step.current(1);
        stop();
        timer.current = setTimeout(repeat, appConfig.playback.repeatButton.firstRepeatMs);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()} // a long press must not open the phone's context menu
      onClick={(e) => {
        if (e.detail === 0) step.current(1);
      }} // keyboard (Enter / Space)
    >
      {children}
    </button>
  );
}
