'use client';

import { type ReactNode, useState, useEffect } from 'react';

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A hymn-board slot: when `value` changes, the old plate slides out upward and the new one slides in
 * from below, through a clipped slot (220 ms, no overshoot). With reduced motion it simply swaps.
 * `block` makes it a full-width block slot (the beat plates); otherwise it sits inline like a plate.
 */
export function Slot({ value, block, children }: { value: string; block?: boolean; children: ReactNode }) {
  const [current, setCurrent] = useState<{ value: string; children: ReactNode }>({ value, children });
  const [leaving, setLeaving] = useState<{ value: string; children: ReactNode } | null>(null);
  if (value !== current.value) {
    // adjusting state while rendering (React's documented pattern for "previous value")
    setLeaving(reducedMotion() ? null : current);
    setCurrent({ value, children });
  }
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setLeaving(null), 240);
    return () => clearTimeout(id);
  }, [leaving]);

  if (block) {
    return (
      <div className="slot block">
        {leaving && (
          <div className="slot-out" key={`out-${leaving.value}`} aria-hidden>
            {leaving.children}
          </div>
        )}
        <div className={leaving ? 'slot-in' : undefined} key={`in-${value}`}>
          {children}
        </div>
      </div>
    );
  }
  return (
    <span className="slot">
      {leaving && (
        <span className="slot-out" key={`out-${leaving.value}`} aria-hidden>
          {leaving.children}
        </span>
      )}
      <span className={leaving ? 'slot-in' : undefined} key={`in-${value}`}>
        {children}
      </span>
    </span>
  );
}
