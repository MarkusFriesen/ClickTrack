'use client';

import { useI18n } from '@/lib/i18n';
import { METERS, type MeterName, setSectionValues } from '@/lib/track';
import type { SheetGroupProps } from './section-sheet-state';

/** The section's time signature: the song's, or its own. */
export function SheetMeter({ track, index, onTrack }: SheetGroupProps) {
  const { t } = useI18n();
  const own = track.sections[index].meter;
  const set = (meter: MeterName | null) => onTrack(setSectionValues(track, index, { meter }));
  return (
    <div className="group" id="sh-meter">
      <div className="group-label">{t('sh_meter')}</div>
      <div className="seg">
        <button aria-pressed={own === undefined} onClick={() => set(null)}>
          {t('sh_as_song')} · {track.meter}
        </button>
      </div>
      <div className="seg meters" role="group" aria-label={t('sh_meter')}>
        {METERS.map((x) => (
          <button key={x} aria-pressed={x === own} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}
