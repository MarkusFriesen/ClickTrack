// What the screens say about a track: short marks, what changes between sections, what the song's changes are.

import { sameBpm, convertBpm } from './bpm';
import { sectionMeter, sectionBpm, sectionRamp } from './sections';
import type { SectionKind, Section, Track, MeterName } from './types';

/** Short mark for strips: In, V1, PC, C, Br, Tag … */
export const SECTION_SHORT: Record<SectionKind, string> = {
  intro: 'In',
  verse: 'V',
  prechorus: 'PC',
  chorus: 'C',
  bridge: 'Br',
  instrumental: 'Inst',
  interlude: 'Int',
  tag: 'Tag',
  outro: 'Out',
  ending: 'End',
  empty: '–',
};

export function sectionShort(s: Pick<Section, 'kind' | 'n'>): string {
  return SECTION_SHORT[s.kind] + (s.n ? String(s.n) : '');
}

/**
 * What changes where section `to` follows section `from`: its meter and/or tempo where they differ (tempo compared at
 * the same 8th-note speed), null where not.
 */
export function sectionChange(track: Track, from: number, to: number): { meter: MeterName | null; bpm: number | null } {
  const fm = sectionMeter(track, from),
    tm = sectionMeter(track, to),
    tb = sectionBpm(track, to);
  return { meter: fm === tm ? null : tm, bpm: sameBpm(convertBpm(tb, tm, fm), sectionBpm(track, from)) ? null : tb };
}

export interface TempoPair {
  meter: MeterName;
  bpm: number;
  /** The song's own pair ("Wie das Lied"). */ song: boolean;
}

/** The distinct time/tempo pairs the song plays in: the song's own first, then the sections' in order of appearance. */
export function tempoPairs(track: Track): TempoPair[] {
  const out: TempoPair[] = [{ meter: track.meter, bpm: track.bpm, song: true }];
  track.sections.forEach((_s, i) => {
    const meter = sectionMeter(track, i),
      bpm = sectionBpm(track, i);
    if (!out.some((p) => p.meter === meter && sameBpm(p.bpm, bpm))) out.push({ meter, bpm, song: false });
  });
  return out;
}

/**
 * Where section i (not the last) heads at its end: the next section's tempo as shown, the same in this section's
 * unit, and whether that differs.
 */
export function transitionTo(
  track: Track,
  i: number,
): { shown: number; to: number; same: boolean; faster: boolean } | null {
  if (i < 0 || i >= track.sections.length - 1) return null;
  const shown = sectionBpm(track, i + 1);
  const to = convertBpm(shown, sectionMeter(track, i + 1), sectionMeter(track, i));
  const from = sectionBpm(track, i);
  return { shown, to, same: sameBpm(to, from), faster: to > from };
}

/**
 * What the setlist says about a song's changes: own meters and/or tempos, else only a gradual change at the end, else
 * nothing.
 */
export type ChangeSummary = 'both' | 'meter' | 'tempo' | 'endSlower' | 'endFaster' | null;

export function changeSummary(track: Track): ChangeSummary {
  const meter = track.sections.some((s) => s.meter !== undefined);
  const tempo = track.sections.some((s) => s.bpm !== undefined);
  if (meter || tempo) return meter && tempo ? 'both' : meter ? 'meter' : 'tempo';
  const end = sectionRamp(track, track.sections.length - 1);
  return end ? (end.faster ? 'endFaster' : 'endSlower') : null;
}
