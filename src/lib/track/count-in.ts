// The spoken count-in: how many bars, and which number on which tick.

import { appConfig } from '../app-config';
import { type Meter, tickSeconds } from './meter';

/** Shortest gap between two spoken count-in numbers; a number word needs about this long to be understood. */
export const MIN_COUNT_GAP_SECONDS = appConfig.playback.minCountGapSeconds;

/** Fast 6/8 speaks "4 5 6" on three 8ths in a row only while an 8th lasts at least this long (about 214 BPM). */
export const MIN_PICKUP_GAP_SECONDS = appConfig.playback.minPickupGapSeconds;

/**
 * How the count-in is spoken:
 * - beats: every beat, the first bar opens with the last number ("4 2 3 4"; 9/8 and 12/8 when fast: "3 2 3", "4 2 3
 *   4").
 * - eighths: x/8 slow enough (an 8th at least MIN_COUNT_GAP_SECONDS) counts every 8th ("6 2 3 4 5 6").
 * - pickup: fast 6/8, "6 · · 4 5 6 | 1 · · 4 5 6": the number of 8ths up front, the 8th grid right before each
 *   downbeat.
 * - pairs: very fast 6/8, two bars counted as one 4-count ("4 · · 2 · · | 3 · · 4 · ·"); needs a 2-bar count-in.
 */
export type CountStyle = 'beats' | 'eighths' | 'pickup' | 'pairs';

export function countStyle(m: Meter, bpm: number): CountStyle {
  if (!m.compound) return 'beats';
  const ts = tickSeconds(bpm, m);
  // every 8th only while there is time to say it and the numbers go no higher than 8 (the recorded words)
  if (ts >= MIN_COUNT_GAP_SECONDS && m.ticks <= 8) return 'eighths';
  if (m.beats !== 2) return 'beats';
  return ts >= MIN_PICKUP_GAP_SECONDS ? 'pickup' : 'pairs';
}

/** Count-in bars that are played: a 1-bar count-in of very fast 6/8 becomes 2 bars (one count of 4 over the pair). */
export function countInBars(m: Meter, bpm: number, countIn: number): number {
  return countIn === 1 && countStyle(m, bpm) === 'pairs' ? 2 : countIn;
}

/** The number spoken on this 8th tick of count-in bar `bar` (0 = the first count-in bar), or null. */
export function countWord(m: Meter, bpm: number, bar: number, tick: number): string | null {
  const style = countStyle(m, bpm);
  if (style === 'pickup') {
    if (tick === 0) return bar === 0 ? String(m.ticks) : '1';
    return tick >= m.ticks - 3 ? String(tick + 1) : null;
  }
  if (style === 'pairs') {
    if (tick % m.ticksPerBeat) return null;
    const n = bar * m.beats + tick / m.ticksPerBeat; // dotted quarters since the count-in started
    return n === 0 ? '4' : String((n % 4) + 1);
  }
  const every = style === 'eighths' ? 1 : m.ticksPerBeat;
  if (tick % every) return null;
  const n = tick / every;
  return String(bar === 0 && n === 0 ? m.ticks / every : n + 1);
}
