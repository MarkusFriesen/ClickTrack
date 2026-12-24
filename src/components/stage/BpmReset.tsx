'use client';

import { useI18n } from '@/lib/i18n';

/** Goes back from this device's tempo to the saved one. */
export function BpmReset({ savedBpm, onReset }: { savedBpm: number; onReset: () => void }) {
  const { t } = useI18n();
  const bpm = Math.round(savedBpm);
  const title = t('bpm_reset_title', { bpm });
  return (
    <button type="button" className="bpm-reset" onClick={onReset} title={title} aria-label={title}>
      {t('bpm_reset', { bpm })}
    </button>
  );
}
