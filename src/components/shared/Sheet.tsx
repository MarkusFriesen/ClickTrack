'use client';

import { type ReactNode, useRef, useEffect } from 'react';
import { IconClose } from './Icons';

/**
 * Bottom sheet (centered panel on wide screens). Closes on scrim tap and Escape. `sub` follows the title, one value
 * down.
 */
export function Sheet({
  title,
  sub,
  onClose,
  closeLabel,
  children,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={sub ? `${title}, ${sub}` : title}
        tabIndex={-1}
        ref={ref}
      >
        <div className="sheet-head">
          <h2>
            {title}
            {sub && <span>{sub}</span>}
          </h2>
          <button className="icon-btn" onClick={onClose} aria-label={closeLabel}>
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
