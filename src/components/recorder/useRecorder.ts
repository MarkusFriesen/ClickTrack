'use client';

import { useEffect, useMemo, useState } from 'react';
import { appConfig } from '@/lib/app-config';
import type { CountIn } from '@/lib/audio/types';
import { getPref, setPref } from '@/lib/client/offline';
import { saveDraft } from '@/lib/client/recordDraft';
import { getEngine, useEngineFrame, usePlayer, usePlayerSettings } from '@/lib/client/usePlayer';
import {
  type RecordMark,
  addMark,
  canShiftLast,
  finishRecording,
  liveSections,
  shiftLast,
  snapToBar,
  undoMark,
} from '@/lib/record';
import type { MeterName, Section, SectionKind } from '@/lib/track';
import type { SetlistSong } from '@/lib/types';

/**
 * ready: tempo and first section are chosen; live: the click runs and sections are tapped; done: the result is shown.
 */
export type Phase = 'ready' | 'live' | 'done';

/** The tap on Record is beat one, or it starts a count-in. */
export type StartMode = 'one' | 'countin';

/** One press of "click earlier / later". */
const NUDGE_SECONDS = appConfig.recorder.nudgeSeconds;

/** Recording the sections of a song while it is played. Times (`at`) are event timestamps (performance.now()). */
export function useRecorder(song: SetlistSong) {
  const [settings] = usePlayerSettings();
  const player = usePlayer(settings);
  const frame = useEngineFrame();
  const live = player.playing ? frame : null;
  const [phase, setPhase] = useState<Phase>('ready');
  const [mode, setModeState] = useState<StartMode>('one');
  const [bpm, setBpm] = useState(song.track?.bpm ?? appConfig.playback.defaultBpm);
  const [meter, setMeter] = useState<MeterName>(song.track?.meter ?? appConfig.playback.defaultMeter);
  const [first, setFirst] = useState<SectionKind>(song.track?.sections[0]?.kind ?? 'intro');
  const [marks, setMarks] = useState<RecordMark[]>([]);
  const [result, setResult] = useState<Section[]>([]);

  useEffect(() => {
    void getPref<StartMode>('rec-start', 'one').then(setModeState);
  }, []);

  /** The bar playing now (count-in bars are 0 and below). */
  const currentBar = live?.bar ?? 1;
  const sections = useMemo(() => liveSections(marks, currentBar), [marks, currentBar]);
  let curIndex = sections.length - 1;
  while (curIndex >= 0 && sections[curIndex].pending) curIndex--;
  const maxBar = Math.max(1, currentBar) + 1;

  const start = (at: number) => {
    if (phase !== 'ready') return;
    const countIn = (mode === 'countin' ? (song.countIn ?? settings.countIn) || 1 : 0) as CountIn;
    setMarks([{ kind: first, bar: 1 }]);
    setResult([]);
    setPhase('live');
    void player.play({
      track: null,
      bpm,
      meter,
      startIndex: 0,
      eighths: song.eighths,
      clicks: song.clicks,
      countIn,
      cues: false,
      startAt: mode === 'one' ? at : undefined,
    });
  };

  const finish = (at: number) => {
    if (phase !== 'live') return;
    const pos = getEngine().barPositionAt(at);
    const list = finishRecording(marks, pos === null ? currentBar : snapToBar(pos));
    player.stop();
    setResult(list);
    setPhase('done');
    if (!list.length) return;
    const { songId, arrangementId } = song;
    void saveDraft({ songId, arrangementId, bpm, meter, sections: list, recordedAt: new Date().toISOString() });
  };

  /** A tap on a section: before the start it picks the first section; while recording, that section starts now. */
  const tap = (kind: SectionKind, at: number) => {
    if (phase === 'ready') {
      setFirst(kind);
      return;
    }
    if (phase !== 'live') return;
    const pos = getEngine().barPositionAt(at);
    if (pos === null) return;
    setMarks((m) => addMark(m, kind, snapToBar(pos)));
  };

  return {
    phase,
    live,
    mode,
    setMode: (m: StartMode) => {
      setModeState(m);
      void setPref('rec-start', m);
    },
    bpm,
    setBpm,
    meter,
    setMeter,
    /** The section the recording starts with. */
    first,
    /** The sections so far, and which of them plays now (-1: none yet). */
    sections,
    curIndex,
    /** The finished recording. */
    result,
    start,
    finish,
    tap,
    canUndo: marks.length >= 2,
    undo: () => setMarks(undoMark),
    /** Moves the last section's start a bar earlier or later. */
    canShift: (d: -1 | 1) => canShiftLast(marks, d, maxBar),
    shift: (d: -1 | 1) => setMarks((m) => shiftLast(m, d, maxBar)),
    /** Moves the click itself a little earlier or later. */
    nudge: (d: -1 | 1) => getEngine().nudge(d * NUDGE_SECONDS),
    stop: player.stop,
    again: () => {
      setPhase('ready');
      setMarks([]);
      setResult([]);
    },
  };
}

export type RecorderState = ReturnType<typeof useRecorder>;
