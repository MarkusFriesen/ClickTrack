'use client';

import { useI18n } from '@/lib/i18n';
import type { SongDetail } from '@/lib/types';

/**
 * Where the track on screen comes from: saved here (by whom, when), another arrangement, ChurchTools, or nowhere yet.
 */
export function TrackSourceLine({ detail }: { detail: SongDetail | null }) {
  const { t, dateTime } = useI18n();
  let text = '';
  if (detail?.source === 'saved' && detail.updatedAt) {
    const date = dateTime(detail.updatedAt, { day: 'numeric', month: 'short', year: 'numeric' });
    text = t('source_saved', { who: detail.updatedBy ?? '', date });
  } else if (detail?.source === 'otherArrangement') text = t('source_other');
  else if (detail?.source === 'churchtools') text = t('source_ct');
  else if (detail) text = t('source_empty');
  return <p className="hint">{text}</p>;
}
