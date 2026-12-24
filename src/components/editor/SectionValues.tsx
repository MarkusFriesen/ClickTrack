'use client';

import { RampMark } from '@/components/shared/Icons';
import { Slot } from '@/components/shared/Slot';
import { useI18n } from '@/lib/i18n';
import { type Track, parseMeter, sectionBpm, sectionMeter, sectionRamp } from '@/lib/track';
import type { SheetFocus } from './section-sheet-state';

/** A section's tempo and time as two plates (lit: its own, not the song's). Tap: change them in the section sheet. */
export function SectionValues({
  track,
  index,
  onOpen,
}: {
  track: Track;
  index: number;
  onOpen: (focus: SheetFocus) => void;
}) {
  const { t } = useI18n();
  const section = track.sections[index];
  const bpm = Math.round(sectionBpm(track, index)),
    meter = sectionMeter(track, index);
  const ownBpm = section?.bpm !== undefined,
    ownMeter = section?.meter !== undefined;
  const ramp = sectionRamp(track, index);
  const rampText = ramp ? t(ramp.faster ? 'tt_ramp_up' : 'tt_ramp_down') : '';
  const bpmLabel = t('tt_tempo_aria', {
    bpm,
    unit: parseMeter(meter).ticksPerTempo === 1 ? t('tt_unit8') : '',
    whose: ownBpm ? t('tt_own_tempo') : t('tt_as_song'),
    ramp: rampText,
  });
  return (
    <>
      <Slot value={`${bpm}|${ownBpm}|${ramp ? ramp.faster : ''}`}>
        <button
          className={`tplate${ownBpm ? ' own' : ''}${ramp ? ' r' : ''}`}
          onClick={() => onOpen('tempo')}
          aria-label={bpmLabel}
        >
          {bpm}
          {ramp && <RampMark faster={ramp.faster} />}
        </button>
      </Slot>
      <Slot value={`${meter}|${ownMeter}`}>
        <button
          className={`tplate m${ownMeter ? ' own' : ''}`}
          onClick={() => onOpen('meter')}
          aria-label={t('tt_meter_aria', { meter, whose: ownMeter ? t('tt_own_meter') : t('tt_as_song') })}
        >
          {meter}
        </button>
      </Slot>
    </>
  );
}
