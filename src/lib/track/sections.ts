// Time and tempo per section. A section plays in its own meter and tempo when it has them, else in the song's.
// Changes happen where a section starts; a gradual change (ramp) moves the tempo over the section's last bars towards
// the next section's tempo, or on the last section towards ramp.to. All tempos are in the unit of their own meter
// (x/4 quarters, x/8 8ths).

import { convertBpm, sameBpm } from './bpm';
import { type Meter, parseMeter } from './meter';
import type { Track, MeterName, Section } from './types';

/** The time signature section i plays in: its own, else the song's. */
export function sectionMeter(track: Track, i: number): MeterName {
  return track.sections[i]?.meter ?? track.meter;
}

/** The tempo section i starts at, in its own meter's unit: its own, else the song's at the same 8th-note speed. */
export function sectionBpm(track: Track, i: number): number {
  return track.sections[i]?.bpm ?? convertBpm(track.bpm, track.meter, sectionMeter(track, i));
}

/** The section has its own time or tempo (a lit plate). */
export function hasOwnValues(s: Section): boolean {
  return s.meter !== undefined || s.bpm !== undefined;
}

/** A gradual change as it plays (see sectionRamp). */
export interface RampInfo {
  /** Bars the change takes (at most the section's length) and the 1-based bar of the section where it begins. */
  bars: number;
  startBar: number;
  /**
   * The section's tempo and the target, both in this section's unit; the target is reached on the next section's
   * first click.
   */
  from: number;
  to: number;
  /** The target as it is shown: the next section's tempo in its own unit, or the end tempo on the last section. */
  shown: number;
  /** true: the end of the song (ramp.to); false: towards the next section. */
  end: boolean;
  faster: boolean;
}

/** The gradual change at the end of section i, or null when it has none or it would not change the tempo. */
export function sectionRamp(track: Track, i: number): RampInfo | null {
  const s = track.sections[i];
  if (!s?.ramp) return null;
  const from = sectionBpm(track, i);
  const end = i === track.sections.length - 1;
  let to: number, shown: number;
  if (end) {
    if (s.ramp.to === undefined) return null;
    to = shown = s.ramp.to;
  } else {
    shown = sectionBpm(track, i + 1);
    to = convertBpm(shown, sectionMeter(track, i + 1), sectionMeter(track, i));
  }
  if (sameBpm(to, from)) return null;
  const bars = Math.max(1, Math.min(s.ramp.bars, s.bars));
  return { bars, startBar: s.bars - bars + 1, from, to, shown, end, faster: to > from };
}

/**
 * The tempo of one 8th-note tick inside a gradual change (bar 1-based in the section, tick 0-based in the bar). The
 * tempo moves linearly over the change's n ticks; tick k (0 … n-1 from the change's first bar line) lasts as long as
 * the tempo halfway through it: from + (to - from) · (k + ½) / n. So the tempo leaves `from` at the change's first
 * bar line and reaches `to` exactly on the next section's first click (or the end of the song).
 */
export function rampTempo(r: RampInfo, m: Meter, bar: number, tick: number): number {
  const n = r.bars * m.ticks;
  const k = Math.min(n - 1, Math.max(0, (bar - r.startBar) * m.ticks + tick));
  return r.from + ((r.to - r.from) * (k + 0.5)) / n;
}

/** The tempo the given tick of section i plays at (bar 1-based, tick 0-based), the gradual change included. */
export function tempoAt(track: Track, i: number, bar: number, tick: number): number {
  const r = sectionRamp(track, i);
  if (r && bar >= r.startBar) return rampTempo(r, parseMeter(sectionMeter(track, i)), bar, tick);
  return sectionBpm(track, i);
}

/** The song changes time or tempo somewhere: a section with its own values, or a gradual change. */
export function hasSectionChanges(track: Track): boolean {
  return track.sections.some((s, i) => hasOwnValues(s) || sectionRamp(track, i) !== null);
}

/** The song's only change is a gradual change at its very end (the song otherwise looks plain). */
export function hasOnlyEndRamp(track: Track): boolean {
  const last = track.sections.length - 1;
  return (
    last >= 0 &&
    sectionRamp(track, last) !== null &&
    track.sections.every((s, i) => !hasOwnValues(s) && (i === last || sectionRamp(track, i) === null))
  );
}
