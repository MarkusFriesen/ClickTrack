'use client';

import { useI18n } from '@/lib/i18n';
import type { EventSongHub } from './useEventSongHub';

/** In the top bar: whether page cues reach the EventSong hub on this computer. Nothing when there is no hub. */
export function HubBadge({ hub: { shown } }: { hub: EventSongHub }) {
  const { t } = useI18n();
  if (!shown) return null;
  return (
    <span className={`hub-badge ${shown}`} role="status">
      {t(`hub_${shown}`)}
    </span>
  );
}
