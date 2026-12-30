'use client';

import { useI18n } from '@/lib/i18n';
import type { EventSongHub } from './useEventSongHub';

const CONNECTED = ['connected', 'complete', 'noTracks'];

/** In the top bar: whether page cues reach the EventSong hub on this computer. Nothing when there is no hub. */
export function HubBadge({ hub: { state, incomplete } }: { hub: EventSongHub }) {
  const { t } = useI18n();
  if (!state) return null;
  const shown = incomplete && CONNECTED.includes(state) ? 'incomplete' : state;
  return (
    <span className={`hub-badge ${shown}`} role="status" title={t(`hub_${shown}_hint`)}>
      {t(`hub_${shown}`)}
    </span>
  );
}
