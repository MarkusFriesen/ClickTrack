'use client';

import type { Frame } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import {
  type Part,
  type Track,
  barsBefore,
  hasOwnValues,
  partSwitches,
  sectionBpm,
  sectionMeter,
  sectionRamp,
  sectionShort,
} from '@/lib/track';

/** One part on the strip, as wide as it is long. Tap: start there, or jump there while the song plays. */
export function SectionPlate({
  track,
  part,
  state,
  cued,
  isStart,
  live,
  onTap,
}: {
  track: Track;
  part: Part;
  /** 0: the part that plays, or the start point; below 0: before it; above 0: after it. */
  state: number;
  cued: boolean;
  /** Stopped: the song starts here instead of at its beginning. */
  isStart: boolean;
  live: Frame | null;
  onTap: () => void;
}) {
  const { t, section, plural } = useI18n();
  const s = track.sections[part.start];
  const isCur = state === 0;
  const cls = [isCur ? 'cur' : '', cued ? 'cued' : '', isStart ? 'start' : '', live && state < 0 ? 'past' : '']
    .filter(Boolean)
    .join(' ');
  /** A number of bars as a share of the plate. */
  const share = (bars: number) => `${(bars / part.bars) * 100}%`;
  // the part's own time or tempo: a brass line along the top; another one inside it: a brass dot over that bar
  const own = hasOwnValues(s);
  const switches = partSwitches(track, part);
  // a gradual change: a brass ramp across the last bars of its section
  const ramps = track.sections.slice(part.start, part.end).flatMap((x, k) => {
    const ramp = sectionRamp(track, part.start + k);
    const end = barsBefore(track, part, part.start + k) + x.bars;
    return ramp ? [{ ...ramp, after: part.bars - end }] : [];
  });
  const label = [
    `${section(s.kind, s.n)}, ${plural('bars', part.bars)}`,
    own && t('strip_own', { bpm: Math.round(sectionBpm(track, part.start)), meter: sectionMeter(track, part.start) }),
    ...switches.map((x) => t('strip_switch', { bar: x.bar, bpm: Math.round(x.bpm), meter: x.meter })),
    ...ramps.map((r) => t(r.faster ? 'tt_ramp_up' : 'tt_ramp_down')),
  ];
  const bar = isCur && live && !live.countIn ? barsBefore(track, part, live.sectionIndex) + live.barInSection : null;
  return (
    <button
      className={cls}
      style={{ flexGrow: part.bars, flexBasis: 0 }}
      onClick={onTap}
      aria-label={label.filter(Boolean).join('')}
      aria-current={isCur ? 'step' : undefined}
    >
      {own && <span className="own" />}
      {switches.map((x) => (
        <span key={x.bar} className="switch" style={{ left: share(x.bar - 0.5) }} />
      ))}
      {ramps.map((r) => (
        <svg
          key={r.after}
          className="rampm"
          style={{ width: share(r.bars), right: share(r.after) }}
          viewBox="0 0 100 12"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            d={r.faster ? 'M0 11 L100 1' : 'M0 1 L100 11'}
            stroke="currentColor"
            strokeWidth={2}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
        </svg>
      ))}
      <span className="lbl">{sectionShort(s)}</span>
      {bar !== null && <span className="pos" style={{ left: share(Math.min(part.bars, bar - 0.5)) }} />}
    </button>
  );
}
