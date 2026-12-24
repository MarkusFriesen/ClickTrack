'use client';

import { useI18n } from '@/lib/i18n';
import { convertBpm, sectionBpm, sectionMeter, setSectionValues } from '@/lib/track';
import { TempoStepper } from './TempoStepper';
import { type SheetGroupProps, countsEighths, withinLimits } from './section-sheet-state';

/** The section's tempo: the song's, or its own. */
export function SheetTempo({ track, index, onTrack }: SheetGroupProps) {
  const { t } = useI18n();
  const meter = sectionMeter(track, index);
  const ownBpm = track.sections[index].bpm !== undefined;
  const inherited = Math.round(convertBpm(track.bpm, track.meter, meter));
  const unit8 = countsEighths(meter);
  const otherFamily = unit8 !== countsEighths(track.meter);
  const set = (bpm: number | null) => onTrack(setSectionValues(track, index, { bpm }));
  return (
    <div className="group" id="sh-tempo">
      <div className="group-label">{t('sh_tempo')}</div>
      <div className="sh-tempo-row">
        <div className="seg">
          <button aria-pressed={!ownBpm} onClick={() => set(null)}>
            {t('sh_as_song')} · {inherited}
          </button>
        </div>
        <TempoStepper
          key={index}
          value={sectionBpm(track, index)}
          dim={!ownBpm}
          onValue={(v) => set(withinLimits(v))}
          labels={{ field: t('sh_tempo_field'), down: t('tempo_down'), up: t('tempo_up') }}
        />
      </div>
      <p className="hint">
        {unit8 ? t('sh_unit8') : t('sh_unit4')}
        {otherFamily &&
          ` ${t(unit8 ? 'sh_family8' : 'sh_family4', { bpm: inherited, song: Math.round(track.bpm), meter: track.meter })}`}
      </p>
    </div>
  );
}
