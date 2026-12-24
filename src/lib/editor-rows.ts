// The track editor's rows: a track's sections plus how sure each bar count is. Pure, so the mapping between the
// rows on screen and the track that is played and saved can be tested (it must carry every section field).

import type { Confidence } from './generate/types';
import { minimizeTrack, type MeterName, type Section, type Track } from './track';

/** How sure a bar count is: the generator's confidence, or tapped live in the recorder. */
export type RowConfidence = Confidence | 'recorded';

export interface Row extends Section {
  confidence?: RowConfidence;
}

/** The rows for a loaded track (no confidence: a saved track is what the user checked). */
export function trackToRows(tr: Track | null | undefined): Row[] {
  return tr?.sections.map((s) => ({ ...s })) ?? [];
}

/** One row as a section: every field of the section, nothing of the editor's (confidence), no empty keys. */
function rowSection({ kind, n, bars, lyrics, meter, bpm, ramp }: Row): Section {
  const s: Section = { kind, bars };
  if (n !== undefined) s.n = n;
  if (lyrics !== undefined) s.lyrics = lyrics;
  if (meter !== undefined) s.meter = meter;
  if (bpm !== undefined) s.bpm = bpm;
  if (ramp !== undefined) s.ramp = { ...ramp };
  return s;
}

/** The track the rows describe, stored minimal (see minimizeTrack): what is played, shown and saved. */
export function rowsToTrack(bpm: number, meter: MeterName, rows: readonly Row[]): Track {
  return minimizeTrack({ bpm, meter, sections: rows.map(rowSection) });
}

/**
 * The rows after an edit made on the track they show (`before` = rowsToTrack of these rows, `next` = the edited track,
 * same sections in the same order): the sections the edit changed take their new values, every other row stays as it
 * was entered. So an own value hidden for the moment (it equals the song's after the song's tempo or time changed) is
 * not lost by an edit elsewhere, and comes back if the song's value changes again.
 */
export function applySectionEdit(rows: readonly Row[], before: Track, next: Track): Row[] {
  const edited = rowsFromSections(rows, next);
  return edited.map((row, i) =>
    rows[i] && JSON.stringify(next.sections[i]) === JSON.stringify(before.sections[i]) ? rows[i] : row,
  );
}

/**
 * The rows after an edit of the track's sections (same number of sections, same order): each row takes its section's
 * values and keeps its confidence, since the bar counts did not change.
 */
export function rowsFromSections(rows: readonly Row[], track: Track): Row[] {
  return track.sections.map((s, i) => {
    const out: Row = { ...s };
    const c = rows[i]?.confidence;
    if (c !== undefined) out.confidence = c;
    return out;
  });
}
