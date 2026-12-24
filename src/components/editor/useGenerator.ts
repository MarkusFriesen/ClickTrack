'use client';

import { useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { generateTrack } from '@/lib/generate/generate';
import { type LyricsBlock, parseLyricsText } from '@/lib/generate/lyrics';
import { MIN_TRANSCRIPT_LINES, countTranscriptLines, parseTranscript, toSeconds } from '@/lib/generate/transcript';
import type { GenerateResult } from '@/lib/generate/types';
import { useI18n } from '@/lib/i18n';
import type { SongDetail } from '@/lib/types';
import type { SongDetailState } from './useSongDetail';
import type { TrackEdit } from './useTrackEdit';

/** The transcript field, focused when the browser does not let the app read the clipboard. */
export const TRANSCRIPT_ID = 'gen-transcript';

const blocksToText = (blocks: LyricsBlock[]) => blocks.map((b) => `[${b.label}]\n${b.lines.join('\n')}`).join('\n\n');
const lyricsOf = (d: SongDetail | null) => (d?.lyrics ? blocksToText(d.lyrics) : '');

/** Generating sections from the lyrics and, for the bar counts, a recording's transcript. */
export function useGenerator(songDetail: SongDetailState, edit: TrackEdit, onGenerated: () => void) {
  const { t } = useI18n();
  const { detail } = songDetail;
  const [lyrics, setLyrics] = useState('');
  const [lyricsBusy, setLyricsBusy] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  const [downbeat, setDownbeat] = useState('');
  const [songEnd, setSongEnd] = useState('');
  const [barsPerLine, setBarsPerLine] = useState<number>(appConfig.generator.barsPerLine);
  const [result, setResult] = useState<GenerateResult | null>(null);

  /** Downloads the song's text (.sng) from ChurchTools again and puts it in the lyrics box. */
  const fetchLyrics = async (): Promise<string | null> => {
    const edited = lyrics.trim() && detail?.lyrics && lyrics !== lyricsOf(detail);
    if (edited && !window.confirm(t('gen_lyrics_replace'))) return null;
    setLyricsBusy(true);
    try {
      const text = lyricsOf(await songDetail.reloadLyrics());
      if (text) setLyrics(text);
      return text || null;
    } finally {
      setLyricsBusy(false);
    }
  };

  /** Sections are only ever generated here, by the button: never on load, never on paste. */
  const generate = async () => {
    // no text yet: take it from ChurchTools first
    const text = lyrics.trim() ? lyrics : await fetchLyrics();
    if (!text) return;
    const generated = generateTrack({
      blocks: parseLyricsText(text),
      bpm: edit.bpm,
      meter: edit.meter,
      cues: transcript.trim() ? parseTranscript(transcript) : undefined,
      downbeat: toSeconds(downbeat) ?? undefined,
      end: toSeconds(songEnd) ?? undefined,
      barsPerLine,
    });
    setResult(generated);
    edit.insertGenerated(generated.sections);
    onGenerated();
  };

  /**
   * Takes the transcript the user copied on YouTube from the clipboard and puts it in the field. Anything that is not
   * a transcript is left alone. Reading the clipboard needs HTTPS and the user's consent; where the browser refuses,
   * the field is focused so they can paste by hand.
   */
  const pasteTranscript = async () => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setPasteNote(t('gen_paste_blocked'));
      document.getElementById(TRANSCRIPT_ID)?.focus();
      return;
    }
    const lines = countTranscriptLines(text);
    if (lines < MIN_TRANSCRIPT_LINES) {
      setPasteNote(t('gen_paste_none'));
      return;
    }
    setTranscript(text);
    setPasteNote(t('gen_paste_done', { count: lines }));
  };

  return {
    lyrics,
    setLyrics,
    lyricsBusy,
    fetchLyrics,
    /** The song was loaded: its lyrics fill the box. */
    showLyricsOf: (d: SongDetail) => setLyrics(lyricsOf(d)),
    transcript,
    typeTranscript: (text: string) => {
      setTranscript(text);
      setPasteNote(null);
    },
    pasteTranscript,
    pasteNote,
    downbeat,
    setDownbeat,
    songEnd,
    setSongEnd,
    barsPerLine,
    setBarsPerLine: (n: number) => setBarsPerLine(Math.max(1, Math.min(16, n || appConfig.generator.barsPerLine))),
    result,
    generate,
    undo: () => {
      edit.undoGenerated();
      setResult(null);
    },
  };
}

export type Generator = ReturnType<typeof useGenerator>;
