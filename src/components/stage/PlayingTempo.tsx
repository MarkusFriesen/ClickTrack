'use client';

import { RampMark } from '@/components/shared/Icons';
import { Slot } from '@/components/shared/Slot';
import type { Frame } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import { type Track, sectionBpm, sectionRamp } from '@/lib/track';
import { BpmReset } from './BpmReset';

/** The tempo of the current beat while the song plays: it steps once per beat during a gradual change. */
export function PlayingTempo({
  track,
  savedTrack,
  frame,
  slideBpm,
  savedBpm,
  onReset,
}: {
  track: Track;
  savedTrack?: Track;
  frame: Frame;
  /** The tempo being slid right now (null: no slide). */
  slideBpm: number | null;
  /** The saved tempo of the section; onReset is set when this device plays another one. */
  savedBpm?: number;
  onReset?: () => void;
}) {
  const { t } = useI18n();
  const ramp = frame.ramping ? sectionRamp(track, frame.sectionIndex) : null;
  const sliding = slideBpm !== null;
  const bpm = sliding ? slideBpm : Math.round(frame.beatBpm);
  const canReset = !sliding && savedBpm !== undefined && Math.round(savedBpm) !== bpm;
  return (
    <span className="where-tempo">
      {ramp && <small>{t(ramp.faster ? 'st_faster' : 'st_slower')}</small>}
      {!ramp && canReset && onReset && <BpmReset savedBpm={savedBpm} onReset={onReset} />}
      {/* keyed by the saved tempo: the plate changes through its slot for a new section, not for a slide */}
      <Slot value={String(Math.round(sectionBpm(savedTrack ?? track, frame.sectionIndex)))}>
        <span className={`plate on${ramp ? ' r' : ''}`} aria-label={t('st_tempo_aria', { bpm })}>
          {bpm}
          {ramp && <RampMark faster={ramp.faster} />}
        </span>
      </Slot>
    </span>
  );
}
