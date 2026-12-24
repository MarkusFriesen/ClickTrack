'use client';

import { useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';
import { clampBpm } from '@/lib/track';

/** The tempo number: tap it to type a value (Enter or leaving the field applies it, Escape cancels). */
export function BpmField({ bpm, onChange }: { bpm: number; onChange: (bpm: number) => void }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const commit = () => {
    const v = Number(text.replace(',', '.'));
    if (Number.isFinite(v) && v > 0) onChange(clampBpm(v));
    setEditing(false);
  };
  if (editing) {
    return (
      <label className="bpm num">
        <input
          className="bpm-input"
          type="number"
          inputMode="numeric"
          min={appConfig.limits.minBpm}
          max={appConfig.limits.maxBpm}
          value={text}
          autoFocus
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            else if (e.key === 'Escape') setEditing(false);
          }}
          aria-label={t('tempo_type')}
        />
        <small>BPM</small>
      </label>
    );
  }
  return (
    <button
      type="button"
      className="bpm num"
      onClick={() => {
        setText(String(bpm));
        setEditing(true);
      }}
      aria-label={t('tempo_type')}
      title={t('tempo_type')}
    >
      {bpm}
      <small>BPM</small>
    </button>
  );
}
