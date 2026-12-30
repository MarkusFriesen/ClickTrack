// A track is data, not audio: tempo, time signature and an ordered list of sections with
// their length in bars. The engine plays it as clicks plus spoken count-in and cues.

import { appConfig } from '../app-config';

/**
 * The sections that are announced, in the order the app lists them. Each has a recorded word. They are also sent to
 * EventSong (page-cue.ts): add a new one there first (CUE_KINDS), it leaves out what it does not know.
 */
export const SECTION_KINDS = [
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'instrumental',
  'interlude',
  'tag',
  'outro',
  'ending',
] as const;

/**
 * Every section a track can have. 'empty' plays its bars like any other but is never announced: for bars that belong to
 * the part before them, such as a single 2/4 bar at the end of a verse in 4/4.
 */
export const TRACK_SECTION_KINDS = [...SECTION_KINDS, 'empty'] as const;

export type SectionKind = (typeof TRACK_SECTION_KINDS)[number];

export const METERS = ['2/4', '3/4', '4/4', '5/4', '6/8', '9/8', '12/8'] as const;

export type MeterName = (typeof METERS)[number];

export interface Section {
  kind: SectionKind;
  /** Verse 1, Chorus 2 …; spoken on beat 2 of the cue bar. */
  n?: number;
  bars: number;
  /** Lyrics of this section, kept from the generator: for the editor and the beamer (not used by the click). */
  lyrics?: string;
  /** Own time signature; absent = the song's. Never stored equal to the song's (see minimizeTrack). */
  meter?: MeterName;
  /**
   * Own tempo, in the unit of this section's meter (see Meter.ticksPerTempo); absent = the song's tempo at the same
   * 8th-note speed (72 in a 4/4 song is 144 in a 6/8 section). Never stored equal to what it would inherit.
   */
  bpm?: number;
  /** A gradual tempo change over the last bars of this section (see sectionRamp). */
  ramp?: Ramp;
}

/** Allowed lengths of a gradual tempo change, in bars. */
export type RampBars = (typeof appConfig.limits.rampBarsChoices)[number];

export interface Ramp {
  /** The tempo moves over the last this many bars of the section (never more than the section has). */
  bars: RampBars;
  /** Last section only: the tempo reached at the end of the song, in the section's unit. Elsewhere the target is the
   *  next section's tempo. */
  to?: number;
}

export interface Track {
  bpm: number;
  meter: MeterName;
  sections: Section[];
}

export const MAX_BARS = appConfig.limits.maxBars;

/** A cue is spoken this many bars before its section starts (on beat 1 of the bar before it). */
export const CUE_LEAD_BARS = appConfig.playback.cueLeadBars;

export function isMeterName(value: unknown): value is MeterName {
  return typeof value === 'string' && (METERS as readonly string[]).includes(value);
}

export function isSectionKind(value: unknown): value is SectionKind {
  return typeof value === 'string' && (TRACK_SECTION_KINDS as readonly string[]).includes(value);
}
