// Tempo numbers: limits, rounding, and the same speed counted in another meter.

import { appConfig } from '../app-config';
import { parseMeter } from './meter';
import type { MeterName } from './types';

export const MIN_BPM = appConfig.limits.minBpm;

export const MAX_BPM = appConfig.limits.maxBpm;

export const clampBpm = (bpm: number) =>
  Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm) || appConfig.playback.defaultBpm));

export const round2 = (bpm: number) => Math.round(bpm * 100) / 100;

/** A tempo within the limits, to two decimals (how tempos are stored). */
export const limitBpm = (bpm: number) => round2(Math.min(MAX_BPM, Math.max(MIN_BPM, bpm)));

/** Two tempos are the same when they agree to two decimals (how tempos are stored). */
export function sameBpm(a: number, b: number): boolean {
  return round2(a) === round2(b);
}

/**
 * Tempo `bpm` counted in meter `from`, expressed in meter `to` at the same 8th-note speed (72 in 4/4 = 144 in 6/8,
 * and back).
 */
export function convertBpm(bpm: number, from: MeterName, to: MeterName): number {
  const a = parseMeter(from).ticksPerTempo,
    b = parseMeter(to).ticksPerTempo;
  return a === b ? bpm : (bpm * a) / b;
}
