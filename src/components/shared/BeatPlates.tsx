'use client';

import type { Frame } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import { type MeterName, type ClickLevel, parseMeter, pulseGrid, clickLevels, toggleClick } from '@/lib/track';

/**
 * One plate per even click of the bar. With onToggle, tapping a plate steps its click through accent → normal → mute
 * (onToggle gets the new pattern, see toggleClick); without it the plates only show the pattern.
 */
export function BeatPlates({
  meter,
  frame,
  eighths,
  clicks,
  onToggle,
}: {
  meter: MeterName;
  frame: Frame | null;
  eighths: boolean;
  clicks?: readonly ClickLevel[] | null;
  onToggle?: (next: ClickLevel[] | null) => void;
}) {
  const { t } = useI18n();
  const m = frame?.meter ?? parseMeter(meter);
  // even clicks per bar: from the playing frame, else from the song's 8th-note setting
  const g = frame ? { pulses: frame.pulses, ticksPerPulse: frame.ticksPerPulse } : pulseGrid(m, eighths);
  const beat = frame ? frame.beat : -1;
  const levels = clickLevels(clicks, m);
  const plate = (i: number) => {
    const level = levels[i * g.ticksPerPulse];
    const cls = `beat ${level}${i === beat ? ' lit' : ''}`;
    const body = (
      <>
        {level === 'accent' && (
          <span className="acc" aria-hidden>
            &gt;
          </span>
        )}
        {i + 1}
      </>
    );
    if (!onToggle)
      return (
        <div key={i} className={cls}>
          {body}
        </div>
      );
    return (
      <button
        key={i}
        type="button"
        className={cls}
        onClick={() => onToggle(toggleClick(clicks, m, i * g.ticksPerPulse))}
        aria-label={t('click_plate', { beat: i + 1, level: t(`click_${level}`) })}
        title={t('click_plate_title')}
      >
        {body}
      </button>
    );
  };
  return (
    <>
      <div
        className={`beats${g.pulses > 6 ? ' many' : g.pulses > 4 ? ' dense' : ''}`}
        style={{ gridTemplateColumns: `repeat(${g.pulses}, 1fr)` }}
        role={onToggle ? 'group' : 'img'}
        aria-label={frame ? t('beat_of', { beat: beat + 1, beats: g.pulses }) : t('beat_idle', { beats: g.pulses })}
      >
        {Array.from({ length: g.pulses }, (_, i) => plate(i))}
      </div>
      <div
        className={`ticks${g.ticksPerPulse > 1 ? '' : ' blank'}`}
        style={{ gridTemplateColumns: `repeat(${m.ticks}, 1fr)` }}
        aria-hidden
      >
        {Array.from({ length: m.ticks }, (_, i) => (
          <i
            key={i}
            className={`${i % g.ticksPerPulse ? 'sub' : ''}${levels[i - (i % g.ticksPerPulse)] === 'mute' ? ' mute' : ''}${frame && i === frame.tick ? ' on' : ''}`}
          />
        ))}
      </div>
    </>
  );
}
