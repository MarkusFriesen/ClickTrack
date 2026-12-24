// Edits of a track. Every function returns a new, minimised track and leaves the one it was given alone.

import { appConfig } from '../app-config';
import { limitBpm, sameBpm, convertBpm, round2 } from './bpm';
import { sectionBpm, sectionRamp, sectionMeter, hasOwnValues } from './sections';
import type { Track, RampBars, Section, Ramp, MeterName } from './types';

/**
 * The end tempo proposed for a gradual change at the end of section i (appConfig.editor.endTempoShare of its tempo,
 * whole BPM).
 */
export function proposedEndTempo(track: Track, i = track.sections.length - 1): number {
  return limitBpm(Math.round(sectionBpm(track, i) * appConfig.editor.endTempoShare));
}

/** The largest allowed ramp length that fits into a section of `bars` bars and is not longer than `want`. */
function fitRampBars(want: number, bars: number): RampBars {
  const cap = Math.min(want, bars);
  const choices = appConfig.limits.rampBarsChoices;
  return [...choices].reverse().find((b) => b <= cap) ?? choices[0];
}

/**
 * The track stored minimal: an own meter or tempo equal to what the section would inherit is removed, a ramp is
 * capped at the section's length (to the largest allowed length that fits), ramp.to is kept on the last section only,
 * and a ramp that would not change the tempo is removed. Expects valid values (see normalizeTrack).
 */
export function minimizeTrack(track: Track): Track {
  const last = track.sections.length - 1;
  const sections = track.sections.map((s) => {
    if (s.meter === undefined && s.bpm === undefined && s.ramp === undefined) return s;
    const out: Section = { ...s };
    if (out.meter === track.meter) delete out.meter;
    if (out.bpm !== undefined && sameBpm(out.bpm, convertBpm(track.bpm, track.meter, out.meter ?? track.meter)))
      delete out.bpm;
    return out;
  });
  const result: Track = { ...track, sections };
  // ramps last: the target depends on the next section's (already minimal) values
  sections.forEach((s, i) => {
    if (!s.ramp) return;
    // A ramp with an end tempo is the slow-down at the end of the song. When its section is no longer the last
    // one (moved up, or a section added after it) it is dropped; it must not turn into a gradual change toward
    // whatever follows now.
    if (s.ramp.to !== undefined && i !== last) {
      delete s.ramp;
      return;
    }
    const ramp: Ramp = { bars: fitRampBars(s.ramp.bars, s.bars) };
    if (i === last && s.ramp.to !== undefined) ramp.to = s.ramp.to;
    s.ramp = ramp; // s is a copy made above
    if (!sectionRamp(result, i)) delete s.ramp;
  });
  return result;
}

const replaceSection = (track: Track, i: number, s: Section): Track =>
  minimizeTrack({ ...track, sections: track.sections.map((x, j) => (j === i ? s : x)) });

/**
 * Section i with its own meter and/or tempo set (a value) or back to the song's (null); undefined leaves a value as it
 * is. A new meter in the other family keeps an own tempo at the same 8th-note speed. Returns the minimised track.
 */
export function setSectionValues(
  track: Track,
  i: number,
  values: { meter?: MeterName | null; bpm?: number | null },
): Track {
  const s = track.sections[i];
  if (!s) return track;
  const next: Section = { ...s };
  if (values.meter !== undefined) {
    const meter = values.meter ?? track.meter;
    if (values.bpm === undefined && next.bpm !== undefined)
      next.bpm = limitBpm(convertBpm(next.bpm, sectionMeter(track, i), meter));
    if (values.meter === null) delete next.meter;
    else next.meter = values.meter;
  }
  if (values.bpm === null) delete next.bpm;
  else if (values.bpm !== undefined) next.bpm = limitBpm(values.bpm);
  return replaceSection(track, i, next);
}

/**
 * Section i with a gradual change over its last `bars` bars, or none (null). On the last section the end tempo is
 * `to`, else the one it had, else proposedEndTempo; elsewhere the target is the next section. Returns the minimised
 * track (a change towards the same tempo is not kept).
 */
export function setSectionRamp(track: Track, i: number, ramp: { bars: RampBars; to?: number } | null): Track {
  const s = track.sections[i];
  if (!s) return track;
  const next: Section = { ...s };
  if (!ramp) delete next.ramp;
  else if (i === track.sections.length - 1)
    next.ramp = { bars: ramp.bars, to: limitBpm(ramp.to ?? s.ramp?.to ?? proposedEndTempo(track, i)) };
  else next.ramp = { bars: ramp.bars };
  return replaceSection(track, i, next);
}

/**
 * The other sections of section i's kind: those that still follow the song (targets) and those with values of their
 * own that differ (kept).
 */
export function sameKindSections(track: Track, i: number): { targets: number[]; kept: number[] } {
  const s = track.sections[i];
  const targets: number[] = [],
    kept: number[] = [];
  track.sections.forEach((x, j) => {
    if (!s || j === i || x.kind !== s.kind) return;
    if (!hasOwnValues(x)) targets.push(j);
    else if (x.meter !== s.meter || x.bpm !== s.bpm) kept.push(j);
  });
  return { targets, kept };
}

/**
 * Section i's own meter and tempo also for the sections of its kind that still follow the song; the others stay.
 * Minimised.
 */
export function applyToSameKind(track: Track, i: number): Track {
  const s = track.sections[i];
  if (!s || !hasOwnValues(s)) return track;
  const { targets } = sameKindSections(track, i);
  return minimizeTrack({
    ...track,
    sections: track.sections.map((x, j) => {
      if (!targets.includes(j)) return x;
      const out: Section = { ...x };
      if (s.meter !== undefined) out.meter = s.meter;
      if (s.bpm !== undefined) out.bpm = s.bpm;
      return out;
    }),
  });
}

/**
 * The track played at song tempo `bpm` (a tempo typed on the stage for one service): every own tempo and end tempo
 * scales by the same factor, so the song keeps its shape. A track without own tempos only gets the new song tempo.
 */
export function scaleTempo(track: Track, bpm: number): Track {
  if (!track.sections.some((s) => s.bpm !== undefined || s.ramp?.to !== undefined)) return { ...track, bpm };
  const f = bpm / track.bpm;
  return minimizeTrack({
    ...track,
    bpm,
    sections: track.sections.map((s) => {
      if (s.bpm === undefined && s.ramp?.to === undefined) return s;
      const out: Section = { ...s };
      if (out.bpm !== undefined) out.bpm = limitBpm(out.bpm * f);
      if (out.ramp?.to !== undefined) out.ramp = { ...out.ramp, to: limitBpm(out.ramp.to * f) };
      return out;
    }),
  });
}

/**
 * The song tempo that makes section i play at `bpm` (a tempo typed on the stage while that section is selected): the
 * stage keeps one song tempo per service and scales the sections with it (see scaleTempo). Two decimals.
 */
export function songBpmForSection(track: Track, i: number, bpm: number): number {
  return round2((bpm * track.bpm) / sectionBpm(track, i));
}
