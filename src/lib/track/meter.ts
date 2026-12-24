// Time signatures and the 8th-note tick grid everything is scheduled on.

import type { MeterName } from './types';

export interface Meter {
  num: number;
  den: number;
  compound: boolean;
  /** 8th-note ticks per beat: 2 in x/4, 3 in compound meters (dotted quarter). The tempo counts this beat. */
  ticksPerBeat: number;
  /** 8th-note ticks per tempo beat: x/4 counts quarters (2); x/8 counts 8th notes (1), like common metronome
   *  apps: 190 BPM in 6/8 = 190 8ths a minute, a bar every 1.9 s. */
  ticksPerTempo: number;
  beats: number;
  ticks: number;
}

export function parseMeter(name: MeterName): Meter {
  const [num, den] = name.split('/').map(Number);
  const compound = den === 8 && num % 3 === 0;
  const ticksPerBeat = compound ? 3 : 2;
  const beats = compound ? num / 3 : num;
  const ticks = beats * ticksPerBeat;
  return { num, den, compound, ticksPerBeat, ticksPerTempo: compound ? 1 : 2, beats, ticks };
}

/**
 * The clicks of a bar that sound (and show) as even beats, depending on the song's 8th-note setting:
 * - x/4: always the quarters; with 8ths on, quiet 8th clicks sound in between.
 * - x/8 with 8ths on: every 8th is an even click, only the first accented (6/8 = six clicks).
 * - x/8 with 8ths off: only the dotted quarters (6/8 = two clicks, on 1 and 4).
 */
export function pulseGrid(m: Meter, eighths: boolean): { pulses: number; ticksPerPulse: number } {
  const ticksPerPulse = m.compound && eighths ? 1 : m.ticksPerBeat;
  return { pulses: m.ticks / ticksPerPulse, ticksPerPulse };
}

/** Seconds of one 8th-note tick at this tempo. */
export function tickSeconds(bpm: number, m: Meter): number {
  return 60 / bpm / m.ticksPerTempo;
}

export function secondsPerBar(bpm: number, meter: MeterName): number {
  const m = parseMeter(meter);
  return m.ticks * tickSeconds(bpm, m);
}
