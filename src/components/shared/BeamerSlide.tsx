'use client';

import { useLayoutEffect, useRef } from 'react';
import type { BeamerState } from '@/lib/beamer/messages';
import { useShownCue } from '@/lib/client/useShownCue';
import { fitText } from './fit-text';

/** What the congregation sees: the words of this moment, as large as they fit. Also the small preview on the stage. */
export function BeamerSlide({ state }: { state: BeamerState }) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const cue = useShownCue(state.cues);
  const words = state.black ? '' : (cue?.lines.join('\n') ?? '');

  useLayoutEffect(() => {
    const [outer, inner] = [box.current, text.current];
    if (!outer || !inner) return;
    const fit = () => fitText(outer, inner);
    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(outer);
    // the font can arrive after the first words
    document.fonts.addEventListener('loadingdone', fit);
    return () => {
      resized.disconnect();
      document.fonts.removeEventListener('loadingdone', fit);
    };
  }, [words]);

  return (
    <div className="beamer-slide">
      {words && (
        <>
          <div className="beamer-box" ref={box}>
            <p ref={text}>
              {words.split('\n').map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </p>
          </div>
          <small>{state.credits}</small>
        </>
      )}
    </div>
  );
}
