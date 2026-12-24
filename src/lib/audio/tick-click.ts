import { clickLevels, pulseGrid, sectionClicks, type Meter } from '../track';
import type { ClickStrength, PlayOptions } from './types';

/**
 * How this tick clicks, or null for silence.
 *
 * x/4: quarters are beats, 8ths in between are the quiet subdivision. x/8: with 8ths on every 8th is an even beat;
 * with 8ths off only the dotted quarters click. Each beat plate can be set to accent, normal or mute (by default
 * only the first is accented). The accent is on the beat's own click only; mute also silences the quiet 8th that
 * belongs to the beat (the "and" after it). The song's pattern is made for its meter: a section in another meter
 * plays the default accents.
 */
export function tickClick(opts: PlayOptions, section: number, meter: Meter, tick: number): ClickStrength | null {
  const beatTick = tick - (tick % pulseGrid(meter, opts.subdivision).ticksPerPulse);
  const level = clickLevels(sectionClicks(opts.track, section, opts.clicks), meter)[beatTick];
  if (level === 'mute') return null;
  if (tick === beatTick) return level === 'accent' ? 2 : 1;
  return opts.subdivision && !meter.compound ? 0 : null;
}
