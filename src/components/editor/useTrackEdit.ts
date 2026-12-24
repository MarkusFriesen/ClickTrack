'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { appConfig } from '@/lib/app-config';
import type { RecordDraft } from '@/lib/client/recordDraft';
import { type Row, applySectionEdit, rowsToTrack, trackToRows } from '@/lib/editor-rows';
import type { GeneratedSection } from '@/lib/generate/types';
import { carryLyrics } from '@/lib/record';
import { type MeterName, type Ramp, type Track, clampBpm } from '@/lib/track';

/** The track as it is being edited. */
export interface EditedTrack {
  rows: Row[];
  bpm: number;
  meter: MeterName;
}

/** The track on the editor's screen: its rows, tempo and time, the edits on them, and what Undo goes back to. */
export function useTrackEdit() {
  const [bpm, setBpm] = useState<number>(appConfig.playback.defaultBpm);
  const [meter, setMeter] = useState<MeterName>(appConfig.playback.defaultMeter);
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  /**
   * The rows before sections were generated, and the track before a recording was inserted; gone after the next hand
   * edit.
   */
  const [beforeGenerated, setBeforeGenerated] = useState<Row[] | null>(null);
  const [beforeRecording, setBeforeRecording] = useState<EditedTrack | null>(null);

  /** What is played, shown and saved: the rows with their own time, tempo and gradual changes, stored minimal. */
  const track: Track = useMemo(() => rowsToTrack(bpm, meter, rows), [bpm, meter, rows]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const show = useCallback((t: EditedTrack) => {
    setRows(t.rows);
    setBpm(t.bpm);
    setMeter(t.meter);
  }, []);
  /** A hand edit of the rows. */
  const edit = (fn: (rows: Row[]) => Row[]) => {
    setRows(fn);
    setDirty(true);
    setBeforeGenerated(null);
    setBeforeRecording(null);
  };

  return {
    rows,
    bpm,
    meter,
    track,
    dirty,
    markSaved: () => setDirty(false),
    /** Shows a loaded track; what it lacks comes from the fallbacks (the tempo and time in ChurchTools). */
    load: (t: Track | null, fallbackBpm?: number | null, fallbackMeter?: MeterName | null) =>
      show(editedTrack(t, fallbackBpm, fallbackMeter)),

    changeBpm: (value: number) => {
      setBpm(value);
      setDirty(true);
    },
    /** Leaving the tempo field: the typed value within the limits. */
    settleBpm: () => setBpm((b) => clampBpm(b)),
    changeMeter: (value: MeterName) => {
      setMeter(value);
      setDirty(true);
    },

    add: () => edit((r) => [...r, { kind: r.length ? 'chorus' : 'intro', bars: 8 }]),
    remove: (i: number) => edit((r) => r.filter((_, j) => j !== i)),
    change: (i: number, patch: Partial<Row>) =>
      edit((r) => r.map((row, j) => (j === i ? { ...row, ...patch, confidence: undefined } : row))),
    move: (i: number, d: -1 | 1) =>
      edit((r) => {
        const c = [...r];
        const [x] = c.splice(i, 1);
        c.splice(i + d, 0, x);
        return c;
      }),
    /**
     * A section-values edit from the sheet: the sections it changed take the new values (bar counts and confidence
     * stay). The other rows keep what was entered, so an own value that equals the song's for the moment (the song's
     * tempo or time was changed to it) shows unlit and is not saved, but comes back if the song's value changes again.
     */
    changeTrack: (next: Track) => edit((r) => applySectionEdit(r, rowsToTrack(bpm, meter, r), next)),
    /**
     * The last section's gradual change as set in the sheet, kept even while its end tempo still equals the
     * section's.
     */
    setEndRamp: (ramp: Ramp | null) =>
      edit((r) =>
        r.map((row, j) => {
          if (j !== r.length - 1) return row;
          const out: Row = { ...row };
          if (ramp) out.ramp = ramp;
          else delete out.ramp;
          return out;
        }),
      ),

    insertGenerated: (sections: GeneratedSection[]) => {
      setBeforeGenerated(rows);
      setBeforeRecording(null);
      setRows(sections.map(({ kind, n, bars, confidence, lyrics }) => ({ kind, n, bars, confidence, lyrics })));
      setDirty(true);
    },
    canUndoGenerated: beforeGenerated !== null,
    undoGenerated: () => {
      if (beforeGenerated) setRows(beforeGenerated);
      setBeforeGenerated(null);
    },

    /** Puts a live recording in place of `base`, keeping the lyrics of sections that are still there. */
    insertRecording: (d: RecordDraft, base: EditedTrack) => {
      setBeforeRecording(base);
      show({
        rows: carryLyrics(
          d.sections.map((s) => ({ ...s, confidence: 'recorded' as const })),
          base.rows,
        ),
        bpm: d.bpm,
        meter: d.meter,
      });
      setDirty(true);
      setBeforeGenerated(null);
    },
    beforeRecording,
    undoRecording: () => {
      if (beforeRecording) show(beforeRecording);
      setBeforeRecording(null);
    },
    forgetRecording: () => setBeforeRecording(null),
  };
}

export type TrackEdit = ReturnType<typeof useTrackEdit>;

/** A stored track as the editor holds it. Without one: no sections, and the fallbacks or the defaults. */
export function editedTrack(
  track: Track | null,
  fallbackBpm?: number | null,
  fallbackMeter?: MeterName | null,
): EditedTrack {
  return {
    rows: trackToRows(track),
    bpm: track?.bpm ?? fallbackBpm ?? appConfig.playback.defaultBpm,
    meter: track?.meter ?? fallbackMeter ?? appConfig.playback.defaultMeter,
  };
}
