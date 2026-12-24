'use client';

import { useI18n } from '@/lib/i18n';
import { type TempoPair, sameBpm, sectionBpm, sectionMeter, setSectionValues } from '@/lib/track';
import type { SheetGroupProps } from './section-sheet-state';

/** Tempo and time pairs already used in the song: one tap takes both. */
export function SheetPicks({ track, index, picks, onTrack }: SheetGroupProps & { picks: TempoPair[] }) {
  const { t } = useI18n();
  const meter = sectionMeter(track, index);
  const bpm = sectionBpm(track, index);
  const pick = (p: TempoPair) =>
    onTrack(setSectionValues(track, index, p.song ? { meter: null, bpm: null } : { meter: p.meter, bpm: p.bpm }), true);
  return (
    <div className="group">
      <div className="group-label">{t('sh_picks')}</div>
      <div className="seg picks" role="group" aria-label={t('sh_picks_label')}>
        {picks.map((p, k) => (
          <button key={k} aria-pressed={p.meter === meter && sameBpm(p.bpm, bpm)} onClick={() => pick(p)}>
            {p.song && <span className="pl">{t('sh_as_song')}</span>}
            {Math.round(p.bpm)} · {p.meter}
          </button>
        ))}
      </div>
    </div>
  );
}
