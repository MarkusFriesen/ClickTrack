'use client';

import { useI18n } from '@/lib/i18n';
import { sectionMeter, sectionRamp, setSectionRamp, transitionTo } from '@/lib/track';
import { RampBarsChoice } from './RampBarsChoice';
import { type SheetGroupProps, RAMP_GROUP_ID, countsEighths } from './section-sheet-state';

/** How the tempo gets to the next section's: at once, or gradually over the last bars. */
export function SheetTransition({ track, index, onTrack }: SheetGroupProps) {
  const { t, section, plural } = useI18n();
  const s = track.sections[index];
  const next = track.sections[index + 1];
  const to = transitionTo(track, index)!;
  const shown = Math.round(to.shown);
  const unit8 = countsEighths(sectionMeter(track, index));
  const nextUnit8 = countsEighths(sectionMeter(track, index + 1));
  const ramp = sectionRamp(track, index);
  let result = '';
  if (!to.same) {
    result = ramp
      ? plural(ramp.faster ? 'sh_result_faster' : 'sh_result_slower', ramp.bars, {
          from: Math.round(ramp.from),
          to: shown,
        })
      : t('sh_result_jump', { bpm: shown });
  }
  return (
    <div className="group" id={RAMP_GROUP_ID}>
      <div className="group-label">{t('sh_transition')}</div>
      <p className="hint lead">
        {t('sh_next')} <b>{section(next.kind, next.n)}</b> {t('sh_next_at')} <span className="num v">{shown}</span>
        {nextUnit8 !== unit8 && t(nextUnit8 ? 'sh_next_unit8' : 'sh_next_unit4')}
        {to.same ? t('sh_next_same') : to.faster ? t('sh_next_faster') : t('sh_next_slower')}
      </p>
      <RampBarsChoice
        label={t('sh_transition')}
        noneLabel={t('sh_now')}
        value={!to.same && ramp ? (s.ramp?.bars ?? 0) : 0}
        maxBars={s.bars}
        disabled={to.same}
        onChange={(bars) => onTrack(setSectionRamp(track, index, bars ? { bars } : null))}
      />
      <p className="hint result" aria-live="polite">
        {result}
      </p>
    </div>
  );
}
