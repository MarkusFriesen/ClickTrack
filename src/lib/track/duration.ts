// How long tracks and sections last.

import { parseMeter, tickSeconds } from './meter';
import { hasSectionChanges, sectionMeter, sectionBpm, sectionRamp, rampTempo } from './sections';
import type { Track } from './types';

export function totalBars(track: Pick<Track, 'sections'>): number {
  return track.sections.reduce((sum, s) => sum + s.bars, 0);
}

/** Seconds for the whole track (count-in excluded), with each section's time, tempo and gradual change. */
export function durationSeconds(track: Track): number {
  if (!hasSectionChanges(track)) {
    const m = parseMeter(track.meter);
    return totalBars(track) * m.ticks * tickSeconds(track.bpm, m);
  }
  return sectionsSeconds(track, 0);
}

/** Where playback is (as in the engine's frame). */
export interface PlayPosition {
  countIn: boolean;
  bar: number;
  tick: number;
  sectionIndex: number;
  barInSection: number;
}

/**
 * Seconds until a playing track ends: the rest of the current bar, the rest of the count-in, the rest of the
 * current section and all sections after it. A manual jump changes this; it is recomputed on every frame.
 */
export function remainingSeconds(track: Track, pos: PlayPosition): number {
  if (hasSectionChanges(track)) {
    const i = pos.sectionIndex;
    const later = sectionsSeconds(track, i + 1);
    if (!track.sections[i]) return later;
    if (!pos.countIn) return sectionSeconds(track, i, pos.barInSection, pos.tick) + later;
    // the count-in plays in the meter and tempo of the section the song starts from
    const cm = parseMeter(sectionMeter(track, i));
    return (
      (cm.ticks - pos.tick - pos.bar * cm.ticks) * tickSeconds(sectionBpm(track, i), cm) +
      sectionSeconds(track, i) +
      later
    );
  }
  const m = parseMeter(track.meter);
  const ts = tickSeconds(track.bpm, m);
  const rest = (from: number) => track.sections.slice(from).reduce((n, s) => n + s.bars, 0);
  let fullBars: number;
  if (pos.countIn)
    fullBars = -pos.bar + rest(pos.sectionIndex); // count-in bars after this one, then the song
  else
    fullBars =
      Math.max(0, (track.sections[pos.sectionIndex]?.bars ?? 0) - pos.barInSection) + rest(pos.sectionIndex + 1);
  return (m.ticks - pos.tick) * ts + fullBars * m.ticks * ts;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Seconds of the sections from i up to (not including) `end`; without it, to the end of the track. */
export function sectionsSeconds(track: Track, i: number, end = track.sections.length): number {
  let sum = 0;
  for (let k = i; k < end; k++) sum += sectionSeconds(track, k);
  return sum;
}

/** Seconds from the given tick of section i (bar 1-based, tick 0-based; default its start) to the section's end. */
export function sectionSeconds(track: Track, i: number, bar = 1, tick = 0): number {
  const s = track.sections[i];
  if (!s) return 0;
  const m = parseMeter(sectionMeter(track, i));
  const r = sectionRamp(track, i);
  const at = (bar - 1) * m.ticks + tick; // ticks of the section already played
  const rampAt = r ? (r.startBar - 1) * m.ticks : s.bars * m.ticks; // first tick of the gradual change
  let sec = Math.max(0, rampAt - at) * tickSeconds(sectionBpm(track, i), m);
  if (r)
    for (let k = Math.max(0, at - rampAt); k < r.bars * m.ticks; k++)
      sec += tickSeconds(rampTempo(r, m, r.startBar, k), m);
  return sec;
}
