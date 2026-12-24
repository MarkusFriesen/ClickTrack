import {
  type MeterName,
  type TempoPair,
  type Track,
  MAX_BPM,
  MIN_BPM,
  parseMeter,
  sameKindSections,
  tempoPairs,
} from '@/lib/track';

/** What the section sheet was opened for. */
export type SheetFocus = 'tempo' | 'meter' | 'ramp';

/** The sheet as it opened: for which section, where it starts, and its fixed groups. */
export interface SectionSheetState {
  index: number;
  focus: SheetFocus;
  picks: TempoPair[];
  copy: boolean;
}

export function openSectionSheet(track: Track, index: number, focus: SheetFocus): SectionSheetState {
  const pairs = tempoPairs(track);
  return {
    index,
    focus,
    picks: pairs.length > 1 ? pairs : [],
    copy: sameKindSections(track, index).targets.length > 0,
  };
}

/** The group that is scrolled to when the sheet opens from the transition line. */
export const RAMP_GROUP_ID = 'sh-ramp';

/** One group of the sheet: the track as played, the section it is about, and how a new track is handed back. */
export interface SheetGroupProps {
  track: Track;
  index: number;
  /** A new track; close: the choice finishes the job. */
  onTrack: (next: Track, close?: boolean) => void;
}

/** A tempo within the limits. */
export const withinLimits = (bpm: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, bpm));

/** Tempos in this time count 8ths, not quarters. */
export const countsEighths = (meter: MeterName) => parseMeter(meter).ticksPerTempo === 1;
