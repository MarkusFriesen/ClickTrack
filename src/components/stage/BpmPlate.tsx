'use client';

import { useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';
import { clampBpm } from '@/lib/track';

/**
 * The tempo plate of the shown song: tap it to type a tempo (number pad on phones and tablets) for this service on this
 * device only. Enter or leaving the field applies it, Escape or an empty field cancels. A changed tempo shows in brass.
 */
export function BpmPlate({
  bpm,
  changed,
  savedBpm,
  onChange,
}: {
  bpm: number;
  changed: boolean;
  savedBpm?: number;
  onChange: (bpm: number | null) => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const v = Number(text.replace(',', '.'));
    setText(null);
    if (text.trim() !== '' && Number.isFinite(v) && v > 0) onChange(clampBpm(v));
  };
  if (text !== null) {
    return (
      <input
        className="plate-input num"
        type="number"
        inputMode="numeric"
        pattern="[0-9]*"
        enterKeyHint="done"
        min={appConfig.limits.minBpm}
        max={appConfig.limits.maxBpm}
        value={text}
        autoFocus
        onFocus={(e) => e.target.select()}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          else if (e.key === 'Escape') setText(null);
        }}
        aria-label={t('bpm_edit')}
      />
    );
  }
  const label = changed && savedBpm !== undefined ? t('bpm_changed', { bpm: Math.round(savedBpm) }) : t('bpm_edit');
  return (
    <button
      type="button"
      className={`plate on bpm-plate${changed ? ' changed' : ''}`}
      onClick={() => setText(String(bpm))}
      aria-label={`${bpm} BPM. ${label}`}
      title={label}
    >
      {bpm}
    </button>
  );
}
