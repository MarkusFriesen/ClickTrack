import type { Section, MeterName } from '../track/types';
import type { LyricsBlock } from './lyrics';
import type { Cue } from './transcript';

export type Confidence = 'measured' | 'inferred' | 'guessed';

export interface GeneratedSection extends Section {
  label: string;
  confidence: Confidence;
  /** Seconds into the recording where the section was found to start (measured sections only). */
  startTime?: number;
}

export interface GenerateInput {
  blocks: LyricsBlock[];
  bpm: number;
  meter: MeterName;
  cues?: Cue[];
  /** Seconds into the recording of the first downbeat (bar 1 of the intro). Default: first non-lyric cue or 0. */
  downbeat?: number;
  /** Seconds into the recording where the song ends; used for the last section. */
  end?: number;
  /** For sections without timing: bars per lyric line (default 2). */
  barsPerLine?: number;
  /** Bars of intro to assume when there is no timing (default 4). */
  introBars?: number;
}

export interface GenerateResult {
  sections: GeneratedSection[];
  /** Transcript lines that were used as section starts, for display. */
  matched: { label: string; cue: Cue; score: number }[];
  warnings: string[];
}
