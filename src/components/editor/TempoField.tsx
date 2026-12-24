'use client';

import { useState } from 'react';
import { MIN_BPM, MAX_BPM } from '@/lib/track';

const validBpm = (text: string) => {
  const v = Number(text.replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(v) && v >= MIN_BPM && v <= MAX_BPM ? Math.round(v) : null;
};

/** A tempo field that applies every valid value while typing and shows the stored one again when left. */
export function TempoField({
  value,
  dim,
  disabled,
  label,
  onValue,
}: {
  value: number;
  dim?: boolean;
  disabled?: boolean;
  label: string;
  onValue: (bpm: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      className={`input num big sh-tempo${dim ? ' dim' : ''}`}
      type="number"
      inputMode="numeric"
      pattern="[0-9]*"
      enterKeyHint="done"
      min={MIN_BPM}
      max={MAX_BPM}
      value={text ?? String(Math.round(value))}
      disabled={disabled}
      aria-label={label}
      onFocus={(e) => e.target.select()}
      onBlur={() => setText(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onChange={(e) => {
        setText(e.target.value);
        const v = validBpm(e.target.value);
        if (v !== null) onValue(v);
      }}
    />
  );
}
