'use client';

import { useI18n } from '@/lib/i18n';
import { type Track, sectionChange } from '@/lib/track';

/** The tempo and time that section `to` brings after section `from`, as outlined plates; only what changes. */
export function ChangePlates({ track, from, to }: { track: Track; from: number; to: number }) {
  const { t } = useI18n();
  const { bpm, meter } = sectionChange(track, from, to);
  if (bpm === null && meter === null) return null;
  return (
    <span className="cps">
      {bpm !== null && (
        <span className="cp" aria-label={t('st_tempo_aria', { bpm: Math.round(bpm) })}>
          {Math.round(bpm)}
        </span>
      )}
      {meter !== null && (
        <span className="cp" aria-label={t('st_meter_aria', { meter })}>
          {meter}
        </span>
      )}
    </span>
  );
}
