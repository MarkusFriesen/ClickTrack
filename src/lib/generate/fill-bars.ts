// Turns known section starts into bar counts. Sections between two known starts share the bars in between.

import { MATCH_THRESHOLD, secondsPerLine, similarity } from './matching';
import { sungLineCount } from './sung';
import { isNoise, type Cue } from './transcript';
import type { GeneratedSection } from './types';

/** A section on its way to its bar count: the sung caption it starts at and its first bar, where they were found. */
export interface Slot {
  section: GeneratedSection;
  cue: number | null;
  startBar: number | null;
}

export interface Recording {
  /** The sung captions; allCues also holds the noise captions ([Music]). */
  cues: Cue[];
  allCues: Cue[];
  barSec: number;
  /** Seconds into the recording of bar 1. */
  downbeat: number;
  /** Seconds into the recording where the song ends, when it was given. */
  end?: number;
  /** Seconds a sung line lasts when the captions do not show it. */
  lineSeconds: number;
  /** The starts are estimates from the timing alone (no lyric line was matched). */
  timingOnly: boolean;
}

/** The bar line nearest to a time in the recording, counted from the first downbeat. */
export const barOf = (rec: Recording, time: number) => Math.round((time - rec.downbeat) / rec.barSec);

const lyricLines = (s: GeneratedSection) => s.lyrics?.split('\n') ?? [];

/** Bars a section lasts judging by its own captioned lines (start cue to its last line, plus one line), or null. */
function ownBars({ section, cue }: Slot, rec: Recording): number | null {
  const { cues } = rec;
  const lines = lyricLines(section);
  if (cue === null || lines.length < 2 || rec.timingOnly) return null;
  let last = cue,
    misses = 0;
  for (let j = cue + 1; j < cues.length && misses < 2; j++) {
    if (lines.some((l) => similarity(cues[j].text, l) >= MATCH_THRESHOLD)) {
      last = j;
      misses = 0;
    } else misses++;
  }
  if (last === cue) return null;
  const perLine = secondsPerLine(cues, rec.lineSeconds);
  return Math.max(1, Math.round((cues[last].time + perLine - cues[cue].time) / rec.barSec));
}

/** The bar where the singing stops (the [Music] after the last sung caption), when the transcript shows that. */
function vocalEndBar(rec: Recording): number | null {
  const lastSung = rec.cues[rec.cues.length - 1].time;
  const vocalEnd = rec.allCues.find((c) => c.time > lastSung && isNoise(c.text))?.time;
  return vocalEnd === undefined ? null : barOf(rec, vocalEnd);
}

/** After the last known start, with no known end of the song: the measured section keeps its line estimate. */
function fillTail(tail: Slot[], rec: Recording, warnings: string[]): void {
  const [first] = tail;
  tail.forEach(({ section }, i) => {
    section.confidence = i === 0 && section.startTime !== undefined ? 'inferred' : 'guessed';
  });
  const own = ownBars(first, rec);
  const vocalEnd = vocalEndBar(rec);
  if (own !== null) first.section.bars = own;
  else if (tail.length === 1 && vocalEnd !== null && vocalEnd > first.startBar!) {
    first.section.bars = vocalEnd - first.startBar!;
    return; // the end is known after all
  }
  warnings.push('endUnknown');
}

/** One section between two known starts: its length is measured. */
function fillSingle(section: GeneratedSection, total: number): void {
  section.bars = total;
  if (section.kind !== 'intro' || section.confidence !== 'inferred') section.confidence = 'measured';
}

/** Several sections between two known starts: the bars are shared out by line count. */
function shareOut(group: Slot[], total: number, rec: Recording): void {
  // The section whose start was found may still show its length through its own captioned lines;
  // then only the rest of the gap is shared out by line count.
  const own = ownBars(group[0], rec);
  let rest = group.map((s) => s.section);
  let remaining = total;
  if (own !== null && own < total - (group.length - 1)) {
    rest[0].bars = own;
    rest[0].confidence = 'inferred';
    rest = rest.slice(1);
    remaining -= own;
  }
  const weights = rest.map((s) => Math.max(1, (s.lyrics ? sungLineCount(lyricLines(s)) : 0) || 2));
  const sum = weights.reduce((a, b) => a + b, 0);
  let used = 0;
  rest.forEach((section, i) => {
    // every later section of the gap keeps at least one bar (the caller made sure there are enough)
    const later = rest.length - 1 - i;
    const share = Math.max(1, Math.round((remaining * weights[i]) / sum));
    section.bars = later === 0 ? remaining - used : Math.min(share, remaining - used - later);
    section.confidence = 'inferred';
    used += section.bars;
  });
}

/** Fills the bars between known starts; gaps with several unmatched sections are split by line count. */
export function fillBars(slots: Slot[], rec: Recording, warnings: string[]): void {
  const endBar = rec.end !== undefined ? barOf(rec, rec.end) : null;
  const known = slots.flatMap((s, i) => (s.startBar !== null ? [i] : []));
  known.forEach((from, k) => {
    const isLast = k + 1 === known.length;
    const group = slots.slice(from, isLast ? slots.length : known[k + 1]);
    const nextStart = isLast ? endBar : slots[known[k + 1]].startBar;
    if (nextStart === null) {
      fillTail(group, rec, warnings);
      return;
    }
    const total = nextStart - group[0].startBar!;
    if (total <= 0) {
      warnings.push('orderMismatch');
      return;
    }
    if (total < group.length) {
      // fewer bars than sections between two matched starts: the captions and the lyric order disagree.
      // Keep the line-count guesses for the whole gap instead of squeezing a section out of existence.
      warnings.push('orderMismatch');
      for (const { section } of group) section.confidence = 'guessed';
      return;
    }
    if (group.length === 1) {
      fillSingle(group[0].section, total);
      return;
    }
    shareOut(group, total, rec);
    warnings.push('splitInferred');
  });
}
