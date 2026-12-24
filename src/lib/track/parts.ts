// The parts of a song as the stage shows them: an announced section together with the empty ones after it. A verse with
// a short bar in it is several sections in the track, but one part for the people who play it.

import { sameBpm, convertBpm } from './bpm';
import { sectionBpm, sectionMeter } from './sections';
import type { MeterName, Section, Track } from './types';

export interface Part {
  /** Index of its first section: what it is called, and where a tap starts or jumps to. */
  start: number;
  /** Index after its last section. */
  end: number;
  /** Bars of all its sections. */
  bars: number;
}

/** The song's parts in order. Empty sections at the very start have nothing before them and are a part of their own. */
export function trackParts({ sections }: Pick<Track, 'sections'>): Part[] {
  const parts: Part[] = [];
  sections.forEach((s, i) => {
    const last = parts.at(-1);
    if (last && s.kind === 'empty') {
      last.end = i + 1;
      last.bars += s.bars;
    } else parts.push({ start: i, end: i + 1, bars: s.bars });
  });
  return parts;
}

/** Index of the part that section i belongs to (-1: no such section). */
export function partOf(parts: readonly Part[], i: number): number {
  return parts.findIndex((p) => i >= p.start && i < p.end);
}

/** The first section of the part after the one section i belongs to, or null in the last part. */
export function nextPartStart(sections: readonly Section[], i: number): number | null {
  const next = sections.findIndex((s, j) => j > i && s.kind !== 'empty');
  return next === -1 ? null : next;
}

/** Bars of the part that are over when section i of it starts. */
export function barsBefore({ sections }: Pick<Track, 'sections'>, part: Part, i: number): number {
  return sections.slice(part.start, i).reduce((sum, s) => sum + s.bars, 0);
}

/** A place inside a part where the time or tempo is another than the part began with. */
export interface Switch {
  /** 1-based bar of the part. */
  bar: number;
  meter: MeterName;
  bpm: number;
}

/** Every switch away from the part's own time and tempo; going back to them is not one. */
export function partSwitches(track: Track, part: Part): Switch[] {
  const same = (a: number, b: number) => {
    const am = sectionMeter(track, a),
      bm = sectionMeter(track, b);
    return am === bm && sameBpm(convertBpm(sectionBpm(track, a), am, bm), sectionBpm(track, b));
  };
  const out: Switch[] = [];
  for (let i = part.start + 1; i < part.end; i++) {
    if (same(i, part.start) || same(i, i - 1)) continue;
    out.push({ bar: barsBefore(track, part, i) + 1, meter: sectionMeter(track, i), bpm: sectionBpm(track, i) });
  }
  return out;
}
