'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { IconClose } from './Icons';

/** Bottom sheet (centered panel on wide screens). Closes on scrim tap and Escape. `sub` follows the title, one value down. */
export function Sheet({ title, sub, onClose, closeLabel, children }: { title: string; sub?: string; onClose: () => void; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={sub ? `${title}, ${sub}` : title} tabIndex={-1} ref={ref}>
        <div className="sheet-head">
          <h2>{title}{sub && <span>{sub}</span>}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={closeLabel}><IconClose /></button>
        </div>
        {children}
      </div>
    </>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="toggle" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <span className="sw" />
    </button>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange, className }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string;
}) {
  return (
    <div className={`seg${className ? ` ${className}` : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
