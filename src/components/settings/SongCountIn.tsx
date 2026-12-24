'use client';

import { Segmented } from '@/components/shared/Segmented';
import type { CountIn } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';

/** Count-in of one song: its own value, or "Standard" (the menu setting for all songs). Saved for the song. */
export function SongCountIn({
  value,
  fallback,
  onChange,
}: {
  value: CountIn | null;
  fallback: CountIn;
  onChange: (v: CountIn | null) => void;
}) {
  const { t } = useI18n();
  const name = (v: CountIn) => (v === 0 ? t('off') : v === 1 ? t('oneBar') : t('twoBars'));
  return (
    <Segmented<'std' | CountIn>
      label={t('countIn_song')}
      value={value ?? 'std'}
      onChange={(v) => onChange(v === 'std' ? null : v)}
      options={[
        { value: 'std', label: t('countIn_default', { name: name(fallback) }) },
        { value: 0, label: t('off') },
        { value: 1, label: t('oneBar') },
        { value: 2, label: t('twoBars') },
      ]}
    />
  );
}
