// Recording a song's sections live: while a click plays, each tap on a section means "this section starts now".
// A tap is snapped to the nearest bar line; the taps (marks) become sections with bar counts when the recording ends.

import { MAX_BARS, type Section, type SectionKind } from './track';
import { appConfig } from './app-config';

/** A recorded section start: the section begins with bar `bar` (1 = the first bar of the song). */
export interface RecordMark {
  kind: SectionKind;
  bar: number;
}

/** A track holds at most this many sections (see normalizeTrack). */
export const MAX_MARKS = appConfig.limits.maxMarks;

/**
 * The bar that starts at the bar line nearest to a position. `pos` counts bars since the downbeat of bar 1
 * (0 = bar 1 starts, 1.5 = halfway through bar 2; negative during the count-in). Taps are a little late or early,
 * so the nearest line wins; nothing starts before bar 1.
 */
export function snapToBar(pos: number): number {
  return Math.max(1, Math.round(pos) + 1);
}

/**
 * Adds a tap. A tap that lands on the bar line of the last mark (or before it) corrects that mark: another kind
 * replaces it (the wrong button, put right at once), the same kind is ignored (a double tap).
 */
export function addMark(marks: readonly RecordMark[], kind: SectionKind, bar: number): RecordMark[] {
  const last = marks[marks.length - 1];
  if (last && bar <= last.bar) {
    if (last.kind === kind) return [...marks];
    return [...marks.slice(0, -1), { kind, bar: last.bar }];
  }
  if (marks.length >= MAX_MARKS) return [...marks];
  return [...marks, { kind, bar: Math.max(1, bar) }];
}

/** Takes back the last tap. The first section (it starts the recording on bar 1) stays. */
export function undoMark(marks: readonly RecordMark[]): RecordMark[] {
  return marks.length > 1 ? marks.slice(0, -1) : [...marks];
}

/** Whether the last mark can move by `delta` bars: after the mark before it, and no later than `maxBar`. */
export function canShiftLast(marks: readonly RecordMark[], delta: number, maxBar: number): boolean {
  if (marks.length < 2) return false;
  const bar = marks[marks.length - 1].bar + delta;
  return bar > marks[marks.length - 2].bar && bar <= maxBar;
}

/** Moves the last section start one bar earlier or later (a tap that was a bar off). */
export function shiftLast(marks: readonly RecordMark[], delta: number, maxBar: number): RecordMark[] {
  if (!canShiftLast(marks, delta, maxBar)) return [...marks];
  const last = marks[marks.length - 1];
  return [...marks.slice(0, -1), { ...last, bar: last.bar + delta }];
}

/** Verses number themselves in order (Verse 1, Verse 2 …); other sections stay unnumbered. */
export function numberSections<T extends { kind: SectionKind; n?: number }>(list: readonly T[]): T[] {
  let verse = 0;
  return list.map((s) => {
    const copy = { ...s };
    if (s.kind === 'verse') copy.n = ++verse;
    else delete copy.n;
    return copy;
  });
}

/** A section while recording: bars so far; `pending` = tapped, starts at a bar line still to come. */
export interface LiveSection {
  kind: SectionKind;
  n?: number;
  bars: number;
  startBar: number;
  pending: boolean;
}

/** The sections as they stand at `currentBar` (the bar playing now; the last one counts the bars played so far). */
export function liveSections(marks: readonly RecordMark[], currentBar: number): LiveSection[] {
  return numberSections(
    marks.map((m, i) => {
      const next = marks[i + 1];
      const bars = next ? next.bar - m.bar : Math.max(0, currentBar - m.bar + 1);
      return { kind: m.kind, bars, startBar: m.bar, pending: m.bar > currentBar };
    }),
  );
}

/**
 * The recorded sections. `endBar` is the bar line where the song ended (the bar after its last one): the last
 * section ends there. Sections with no bars (the end tapped on their own bar line) are dropped.
 */
export function finishRecording(marks: readonly RecordMark[], endBar: number): Section[] {
  const out: Section[] = [];
  marks.forEach((m, i) => {
    const end = marks[i + 1]?.bar ?? endBar;
    const bars = Math.min(MAX_BARS, end - m.bar);
    if (bars > 0) out.push({ kind: m.kind, bars });
  });
  return numberSections(out);
}

/**
 * Keeps the lyrics of the old sections on the new ones with the same kind and number (in order of appearance). A
 * recording numbers only its verses: its choruses also take the lyrics of "Chorus 1", "Chorus 2" in their order.
 */
export function carryLyrics<T extends { kind: SectionKind; n?: number; lyrics?: string }>(
  next: readonly T[],
  old: readonly { kind: SectionKind; n?: number; lyrics?: string }[],
): T[] {
  const used = new Set<number>();
  return next.map((s) => {
    const find = (fits: (o: { n?: number }) => boolean) =>
      old.findIndex((o, j) => !used.has(j) && o.lyrics && o.kind === s.kind && fits(o));
    let i = find((o) => (o.n ?? 0) === (s.n ?? 0));
    if (i < 0 && s.kind !== 'verse' && !s.n) i = find(() => true);
    if (i < 0) return s;
    used.add(i);
    return { ...s, lyrics: old[i].lyrics };
  });
}
