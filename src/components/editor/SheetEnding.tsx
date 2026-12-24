'use client';

import { useI18n } from '@/lib/i18n';
import { type Ramp, type Track, proposedEndTempo, sectionRamp } from '@/lib/track';
import { RampBarsChoice } from './RampBarsChoice';
import { TempoStepper } from './TempoStepper';
import { RAMP_GROUP_ID, withinLimits } from './section-sheet-state';

/** The end of the song: in tempo, or gradually to an end tempo. */
export function SheetEnding({
  track,
  index,
  entered,
  onEndRamp,
}: {
  track: Track;
  index: number;
  /** The gradual change as entered; the track lacks it while its end tempo still equals the section's. */
  entered?: Ramp;
  onEndRamp: (ramp: Ramp | null) => void;
}) {
  const { t, plural } = useI18n();
  const ramp = sectionRamp(track, index);
  const to = entered?.to ?? proposedEndTempo(track, index);
  let result = t('sh_result_end_none');
  if (entered) {
    result = ramp
      ? plural(ramp.faster ? 'sh_result_faster' : 'sh_result_slower', ramp.bars, {
          from: Math.round(ramp.from),
          to: Math.round(ramp.to),
        })
      : t('sh_result_end_same');
  }
  return (
    <div className="group" id={RAMP_GROUP_ID}>
      <div className="group-label">{t('sh_ending')}</div>
      <RampBarsChoice
        label={t('sh_ending')}
        noneLabel={t('sh_in_tempo')}
        value={entered?.bars ?? 0}
        maxBars={track.sections[index].bars}
        onChange={(bars) => onEndRamp(bars ? { bars, to } : null)}
      />
      <div className="sh-end">
        <span className="hint">{t('sh_end_tempo')}</span>
        <TempoStepper
          key={index}
          value={to}
          dim={!entered}
          disabled={!entered}
          labels={{ field: t('sh_end_tempo'), down: t('sh_end_down'), up: t('sh_end_up') }}
          onValue={(v) => entered && onEndRamp({ bars: entered.bars, to: withinLimits(v) })}
        />
      </div>
      <p className="hint result" aria-live="polite">
        {result}
      </p>
    </div>
  );
}
