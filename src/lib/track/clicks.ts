// How each click of the bar sounds: accent, normal or mute.

import type { Meter } from './meter';
import { sectionMeter } from './sections';
import type { Track } from './types';

/** How one click of the bar sounds; tapping a beat plate steps through them in this order. */
export const CLICK_LEVELS = ['accent', 'normal', 'mute'] as const;

export type ClickLevel = (typeof CLICK_LEVELS)[number];

/**
 * The level of every 8th-note tick of the bar. A song keeps one entry per tick (not per plate), so turning 8th notes
 * on or off in 6/8 keeps what was chosen for 1 and 4. null, or a pattern saved for another meter, is the default:
 * the first click accented, every other one normal.
 */
export function clickLevels(pattern: readonly ClickLevel[] | null | undefined, m: Meter): ClickLevel[] {
  if (pattern && pattern.length === m.ticks) return [...pattern];
  return Array.from({ length: m.ticks }, (_, i) => (i === 0 ? 'accent' : 'normal'));
}

/**
 * The pattern after tapping the plate on this tick: accent → normal → mute → accent. null when it is the default
 * again.
 */
export function toggleClick(
  pattern: readonly ClickLevel[] | null | undefined,
  m: Meter,
  tick: number,
): ClickLevel[] | null {
  const next = clickLevels(pattern, m);
  next[tick] = CLICK_LEVELS[(CLICK_LEVELS.indexOf(next[tick]) + 1) % CLICK_LEVELS.length];
  const def = clickLevels(null, m);
  return next.every((l, i) => l === def[i]) ? null : next;
}

/** Validates an untrusted click pattern (API bodies, IndexedDB). Throws on invalid input; null stays null. */
export function normalizeClicks(raw: unknown): ClickLevel[] | null {
  if (raw === null) return null;
  if (
    !Array.isArray(raw) ||
    raw.length < 1 ||
    raw.length > 12 ||
    !raw.every((l) => (CLICK_LEVELS as readonly unknown[]).includes(l))
  ) {
    throw new Error('clicks must be a list of accent, normal or mute');
  }
  return raw as ClickLevel[];
}

/**
 * The click pattern section i plays: the song's pattern in sections in the song's meter, the default accents
 * elsewhere.
 */
export function sectionClicks(
  track: Track | null,
  i: number,
  pattern: readonly ClickLevel[] | null | undefined,
): readonly ClickLevel[] | null {
  if (!track || sectionMeter(track, i) === track.meter) return pattern ?? null;
  return null;
}
