'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SetlistSong, SongDetail } from '@/lib/types';
import {
  clampBpm, durationSeconds, formatDuration, hasOwnValues, hasSectionChanges, MAX_BARS, METERS, parseMeter, TRACK_SECTION_KINDS,
  sectionBpm, sectionMeter, sectionRamp, totalBars,
  type MeterName, type Ramp, type SectionKind, type Track,
} from '@/lib/track';
import { applySectionEdit, rowsToTrack, trackToRows as trackRows, type Row, type RowConfidence } from '@/lib/editor-rows';
import { countTranscriptLines, generateTrack, MIN_TRANSCRIPT_LINES, parseTranscript, toSeconds, type GenerateResult } from '@/lib/generate/generate';
import { parseLyricsText, type LyricsBlock } from '@/lib/generate/lyrics';
import { api, ApiError } from '@/lib/client/api';
import type { SavedSetlist } from '@/lib/client/offline';
import { useEngineFrame, usePlayer, usePlayerSettings, getEngine } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { saveSongOptions } from '@/lib/client/songOptions';
import { deleteDraft, loadDraft, takeApplyRequest, type RecordDraft } from '@/lib/client/recordDraft';
import { carryLyrics } from '@/lib/record';
import { go } from './App';
import { Toggle } from './Sheet';
import { appConfig } from '@/lib/app-config';
import { SongCountIn } from './StageMenu';
import { IconBack, IconDown, IconMinus, IconPlay, IconPlus, IconStop, IconTrash, IconUp, IconWand, IconDownload, IconRecord, IconRefresh, IconExternal, IconPaste, IconRampDown, IconRampUp, RampMark } from './Icons';
import { Slot } from './Slot';
import { openSectionSheet, SectionSheet, type SectionSheetState, type SheetFocus } from './SectionSheet';

const NUM = '\u0001';
/** A translated phrase with its number set as a numeral (Barlow Condensed) where the placeholder NUM was. */
function withNum(text: string, num: number) {
  const [a, b = ''] = text.split(NUM);
  return <>{a}<span className="num">{num}</span>{b}</>;
}

const blocksToText =(blocks: LyricsBlock[]) => blocks.map((b) => `[${b.label}]\n${b.lines.join('\n')}`).join('\n\n');

export function Editor({ setlist, index, online, onSaved }: {
  setlist: SavedSetlist | null; index: number; online: boolean;
  onSaved: (index: number, patch: Partial<SetlistSong>) => void;
}) {
  const { t, section, plural, dateTime } = useI18n();
  const song = setlist?.songs[index];
  const back = `#/e/${setlist?.event.id ?? ''}`;
  const [detail, setDetail] = useState<SongDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bpm, setBpm] = useState<number>(appConfig.playback.defaultBpm);
  const [meter, setMeter] = useState<MeterName>(appConfig.playback.defaultMeter);
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lyricsText, setLyricsText] = useState('');
  /** 8th notes for this song (saved at once, separate from the track). */
  const [eighths, setEighths] = useState(true);
  const [countIn, setCountIn] = useState<0 | 1 | 2 | null>(null);
  const changeCountIn = (v: 0 | 1 | 2 | null) => {
    setCountIn(v);
    if (song) { onSaved(index, { countIn: v }); void saveSongOptions(song.songId, song.arrangementId, { countIn: v }); }
  };
  const toggleEighths = (on: boolean) => {
    setEighths(on);
    if (player.playing) getEngine().setSubdivision(on);
    if (song) { onSaved(index, { eighths: on }); void saveSongOptions(song.songId, song.arrangementId, { eighths: on }); }
  };
  const [transcript, setTranscript] = useState('');
  const [downbeat, setDownbeat] = useState('');
  const [songEnd, setSongEnd] = useState('');
  const [barsPerLine, setBarsPerLine] = useState<number>(appConfig.generator.barsPerLine);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [undo, setUndo] = useState<Row[] | null>(null);
  const [settings] = usePlayerSettings();
  const player = usePlayer(settings);
  const frame = useEngineFrame();

  /** Seeded (unsaved) sections are a first guess, and say so. */
  const applyTrack = useCallback((tr: Track | null, fallbackBpm?: number | null, fallbackMeter?: MeterName | null) => {
    setBpm(tr?.bpm ?? fallbackBpm ?? appConfig.playback.defaultBpm);
    setMeter(tr?.meter ?? fallbackMeter ?? appConfig.playback.defaultMeter);
    setRows(trackRows(tr));
  }, []);

  const load = useCallback(async (): Promise<SongDetail | null> => {
    if (!song) return null;
    try {
      const d = await api.song(song.songId, song.arrangementId);
      setLoadError(null);
      setDetail(d);
      setEighths(d.eighths);
      setCountIn(d.countIn);
      applyTrack(d.track, d.ctBpm, d.ctMeter);
      setLyricsText(d.lyrics ? blocksToText(d.lyrics) : '');
      setDirty(false);
      return d;
    } catch (err) {
      setLoadError(err instanceof ApiError && err.status === 0 ? t('needsNetwork') : t('error_generic'));
      applyTrack(song.track);
      return null;
    }
  }, [song, applyTrack, t]);

  const [linksBusy, setLinksBusy] = useState(false);
  const [linksError, setLinksError] = useState<string | null>(null);
  /** Reads the recording links again from ChurchTools (a link added there a moment ago) without touching the edits on this screen. */
  const reloadLinks = async () => {
    if (!song) return;
    setLinksBusy(true); setLinksError(null);
    try {
      const d = await api.song(song.songId, song.arrangementId);
      setDetail((prev) => (prev ? { ...prev, links: d.links } : prev));
    } catch (err) {
      setLinksError(err instanceof ApiError && err.status === 0 ? t('needsNetwork') : err instanceof ApiError && err.status === 401 ? t('error_signedOut') : t('error_generic'));
    } finally { setLinksBusy(false); }
  };
  /** A live recording of this song kept on the device (see Recorder), inserted or waiting to be. */
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [draftOn, setDraftOn] = useState(false);
  /** The track as it was before the recording was inserted (Undo); gone after the next hand edit. */
  const [draftUndo, setDraftUndo] = useState<{ rows: Row[]; bpm: number; meter: MeterName } | null>(null);
  const applyDraft = (d: RecordDraft, base: { rows: Row[]; bpm: number; meter: MeterName }) => {
    setDraftUndo(base);
    setRows(carryLyrics(d.sections.map((s) => ({ ...s, confidence: 'recorded' as const })), base.rows));
    setBpm(d.bpm);
    setMeter(d.meter);
    setDraftOn(true);
    setDirty(true);
    setUndo(null);
  };
  const undoDraft = () => {
    if (!draftUndo) return;
    setRows(draftUndo.rows); setBpm(draftUndo.bpm); setMeter(draftUndo.meter);
    setDraftUndo(null); setDraftOn(false);
  };
  const discardDraft = () => {
    if (!song) return;
    void deleteDraft(song.songId, song.arrangementId);
    setDraft(null);
  };

  // async fetch per song, then the recording kept on the device for it (if any)
  useEffect(() => {
    if (!song) return;
    const { songId, arrangementId } = song;
    let current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set when it answers
    void load().then(async (d) => {
      const rec = await loadDraft(songId, arrangementId);
      if (!current) return;
      setDraft(rec); setDraftOn(false); setDraftUndo(null);
      if (!rec) return;
      // coming from "Check in the editor": insert it at once; otherwise it waits for a tap
      if (takeApplyRequest(songId, arrangementId)) {
        const tr = d ? d.track : song.track;
        applyDraft(rec, { rows: trackRows(tr), bpm: tr?.bpm ?? d?.ctBpm ?? appConfig.playback.defaultBpm, meter: tr?.meter ?? d?.ctMeter ?? appConfig.playback.defaultMeter });
      }
    });
    return () => { current = false; };
  }, [song?.songId, song?.arrangementId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /** What is played, shown and saved: the rows with their own time, tempo and gradual changes, stored minimal. */
  const track: Track = useMemo(() => rowsToTrack(bpm, meter, rows), [bpm, meter, rows]);
  const edit = (fn: (rows: Row[]) => Row[]) => { setRows((r) => fn(r)); setDirty(true); setUndo(null); setDraftUndo(null); };
  /**
   * A section-values edit from the sheet: the sections it changed take the new values (bar counts and confidence stay).
   * The other rows keep what was entered, so an own value that equals the song's for the moment (the song's tempo or
   * time was changed to it) shows unlit and is not saved, but comes back if the song's value changes again.
   */
  const editTrack = (next: Track) => edit((r) => applySectionEdit(r, rowsToTrack(bpm, meter, r), next));

  /** The section sheet, and the time/tempo plates on every row: shown once a section has its own values, or on request. */
  const [sheet, setSheet] = useState<SectionSheetState | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  const openSheet = (i: number, focus: SheetFocus) => setSheet(openSectionSheet(track, i, focus));
  const [revealed, setRevealed] = useState<false | 'tap'>(false);
  const ownValues = track.sections.some(hasOwnValues);
  const platesShown = ownValues || !!revealed;
  /** The last section's gradual change as set in the sheet, kept even while its end tempo still equals the section's. */
  const setEndRamp = (ramp: Ramp | null) => edit((r) => r.map((row, j) => {
    if (j !== r.length - 1) return row;
    const out: Row = { ...row };
    if (ramp) out.ramp = ramp; else delete out.ramp;
    return out;
  }));
  const editRow = (i: number, patch: Partial<Row>) => edit((r) => r.map((row, j) => (j === i ? { ...row, ...patch, confidence: undefined } : row)));
  const move = (i: number, d: -1 | 1) => edit((r) => { const c = [...r]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c; });

  /** Downloads the song's text (.sng) from ChurchTools again and puts it in the lyrics box. */
  const [lyricsBusy, setLyricsBusy] = useState(false);
  const fetchLyrics = async (): Promise<string | null> => {
    if (!song) return null;
    if (lyricsText.trim() && detail?.lyrics && lyricsText !== blocksToText(detail.lyrics) && !window.confirm(t('gen_lyrics_replace'))) return null;
    setLyricsBusy(true);
    try {
      const d = await api.song(song.songId, song.arrangementId);
      setDetail(d);
      const text = d.lyrics ? blocksToText(d.lyrics) : '';
      if (text) setLyricsText(text);
      return text || null;
    } catch {
      setLoadError(t('needsNetwork'));
      return null;
    } finally {
      setLyricsBusy(false);
    }
  };

  /** Sections are only ever generated here, by the button: never on load, never on paste. */
  const generate = async () => {
    // no text yet: take it from ChurchTools first
    const text = lyricsText.trim() ? lyricsText : await fetchLyrics();
    if (!text) return;
    const blocks = parseLyricsText(text);
    const cues = transcript.trim() ? parseTranscript(transcript) : undefined;
    const r = generateTrack({ blocks, bpm, meter, cues, downbeat: toSeconds(downbeat) ?? undefined, end: toSeconds(songEnd) ?? undefined, barsPerLine });
    setResult(r);
    setUndo(rows);
    setDraftOn(false);
    setDraftUndo(null);
    setRows(r.sections.map(({ kind, n, bars, confidence, lyrics }) => ({ kind, n, bars, confidence, lyrics })));
    setDirty(true);
  };

  const [pasteNote, setPasteNote] = useState<string | null>(null);
  /**
   * Takes the transcript the user copied on YouTube from the clipboard, puts it in the field and generates the
   * sections. Anything that is not a transcript is left alone. Reading the clipboard needs HTTPS and the user's
   * consent; where the browser refuses, the field is focused so they can paste by hand.
   */
  const pasteTranscript = async () => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setPasteNote(t('gen_paste_blocked'));
      document.getElementById('gen-transcript')?.focus();
      return;
    }
    const lines = countTranscriptLines(text);
    if (lines < MIN_TRANSCRIPT_LINES) { setPasteNote(t('gen_paste_none')); return; }
    setTranscript(text);
    setPasteNote(t('gen_paste_done', { count: lines }));
  };

  const save = async () => {
    if (!song) return;
    setSaving(true); setSaveError(null);
    try {
      const res = await api.saveTrack(song.songId, song.arrangementId, track);
      onSaved(index, { track, source: 'saved', updatedAt: res.updatedAt, updatedBy: res.updatedBy });
      setDirty(false);
      if (draftOn) { void deleteDraft(song.songId, song.arrangementId); setDraft(null); setDraftOn(false); setDraftUndo(null); }
      setDetail((d) => (d ? { ...d, track, source: 'saved', updatedAt: res.updatedAt, updatedBy: res.updatedBy } : d));
    } catch (err) {
      setSaveError(err instanceof ApiError && err.status === 0 ? t('needsNetwork') : err instanceof ApiError && err.status === 401 ? t('error_signedOut') : `${t('save_failed')} ${err instanceof Error ? err.message : ''}`);
    } finally { setSaving(false); }
  };

  const resetToChurchTools = async () => {
    if (!song || !window.confirm(t('reset_confirm'))) return;
    try {
      await api.resetTrack(song.songId, song.arrangementId);
      const d = await load();
      setDraftOn(false); setDraftUndo(null);
      if (d) onSaved(index, { track: d.track, source: d.source, updatedAt: null, updatedBy: null });
    } catch { setSaveError(t('error_generic')); }
  };

  const leave = (to = back) => { if (!dirty || window.confirm(t('discard_confirm'))) { player.stop(); go(to); } };

  if (!setlist || !song) {
    return <div className="app"><main className="page"><p className="hint">{t('loading')}</p></main></div>;
  }

  const m = parseMeter(meter);
  const bars = totalBars(track);
  const playingRow = player.playing && frame && !frame.countIn ? frame.sectionIndex : -1;
  const confLabel: Record<RowConfidence, string> = { measured: t('conf_measured'), inferred: t('conf_inferred'), guessed: t('conf_guessed'), recorded: t('conf_recorded') };
  const draftCounts = draft ? { sections: plural('rec_sections', draft.sections.length), bars: plural('bars', totalBars(draft)) } : null;

  return (
    <div className="app editor">
      <header className="topbar">
        <button className="icon-btn" onClick={() => leave()} aria-label={t('back')}><IconBack /></button>
        <div className="title"><b>{song.title}</b><span>{song.arrangement}{song.key ? ` · ${song.key}` : ''}</span></div>
        <button className="btn primary small" onClick={save} disabled={saving || !online || (!dirty && detail?.source === 'saved')}>{saving ? t('busy') : dirty || detail?.source !== 'saved' ? t('save') : t('saved')}</button>
        <span style={{ width: 8 }} />
      </header>
      <div className="rail" />
      <div className="editor-cols">
        <section className="editor-track" aria-labelledby="track-h">
          <h2 id="track-h" className="editor-h">{t('editor_track')}</h2>
          <p className="hint">
            {detail?.source === 'saved' && detail.updatedAt ? t('source_saved', { who: detail.updatedBy ?? '', date: dateTime(detail.updatedAt, { day: 'numeric', month: 'short', year: 'numeric' }) })
              : detail?.source === 'otherArrangement' ? t('source_other')
              : detail?.source === 'churchtools' ? t('source_ct')
              : detail ? t('source_empty') : ''}
          </p>
          {loadError && <p className="error" role="alert">{loadError}</p>}
          {draft && draftCounts && (draftOn ? (
            <div className="draft" role="status">
              <span><b>{t('draft_applied', { ...draftCounts, bpm: Math.round(draft.bpm) })}</b>{' '}
                {detail?.source === 'saved' && detail.track ? t('draft_replaces_saved', { old: plural('rec_sections', detail.track.sections.length) }) : t('draft_replaces_new')}
                {draftUndo && hasSectionChanges(rowsToTrack(draftUndo.bpm, draftUndo.meter, draftUndo.rows)) && ` ${t('draft_lost_changes')}`}</span>
              {draftUndo && <div className="row"><button className="btn small" onClick={undoDraft}>{t('gen_undo')}</button></div>}
            </div>
          ) : (
            <div className="draft">
              <span>{t('draft_pending', { ...draftCounts, date: dateTime(draft.recordedAt, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
                {hasSectionChanges(track) && ` ${t('draft_loses_changes')}`}</span>
              <div className="row">
                <button className="btn small primary" onClick={() => applyDraft(draft, { rows, bpm, meter })}>{t('draft_use')}</button>
                <button className="btn small quiet" onClick={discardDraft}>{t('rec_discard')}</button>
              </div>
            </div>
          ))}

          <div className="editor-tempo">
            <label className="field"><span>{t('tempo')}</span>
              <input className="input num big" type="number" min={appConfig.limits.minBpm} max={appConfig.limits.maxBpm} step={1} value={bpm}
                onChange={(e) => { setBpm(Number(e.target.value)); setDirty(true); }} onBlur={() => setBpm((b) => clampBpm(b))} />
            </label>
            <label className="field"><span>{t('meter')}</span>
              <select className="select num big" value={meter} onChange={(e) => { setMeter(e.target.value as MeterName); setDirty(true); }}>
                {METERS.map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <p className="hint" style={{ gridColumn: '1 / -1' }}>
              {m.compound
                ? (eighths ? t('meter_compound', { meter, clicks: m.ticks }) : t('meter_compound_off', { meter, beats: m.beats }))
                : t('meter_simple', { meter, beats: m.beats })}
              {platesShown ? ` ${t('tt_song_hint')}` : ''}
              {detail?.ctBpm ? ` ${t('ct_has', { bpm: detail.ctBpm, meter: detail.ctMeter ?? '–' })}` : ''}
            </p>
            <div style={{ gridColumn: '1 / -1' }}>
              <Toggle label={t('eighths_song')} checked={eighths} onChange={toggleEighths} />
            </div>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <span>{t('countIn_song')}</span>
              <SongCountIn value={countIn} fallback={settings.countIn} onChange={changeCountIn} />
            </div>
          </div>

          {rows.length > 0 && !ownValues && (revealed ? (
            <div className="reveal-note">
              <span className="hint">{t('tt_reveal_hint')}</span>
              <button className="btn quiet small" onClick={() => setRevealed(false)}>{t('tt_hide')}</button>
            </div>
          ) : (
            <button className="btn quiet small" onClick={() => setRevealed('tap')}><IconPlus size={18} />{t('tt_reveal')}</button>
          ))}

          <table className={`sections${platesShown ? ' tt-on' : ''}${revealed === 'tap' ? ' tt-in' : ''}`}>
            <thead><tr><th>#</th><th>{t('col_section')}</th><th>{t('col_number')}</th><th>{t('col_bars')}</th>{platesShown && <th>{t('col_tt')}</th>}<th><span className="sr-only">{t('col_actions')}</span></th></tr></thead>
            <tbody>
              {rows.flatMap((r, i) => {
                const own = track.sections[i];
                const sb = Math.round(sectionBpm(track, i)), sm = sectionMeter(track, i);
                const ownBpm = own?.bpm !== undefined, ownMeter = own?.meter !== undefined;
                const ramp = sectionRamp(track, i);
                const last = i === rows.length - 1;
                const rampLine = ramp || last;
                const playing = i === playingRow ? ' playing' : '';
                const rampText = ramp && <>
                  {t(ramp.faster ? 'ramp_faster' : 'ramp_slower')}
                  {ramp.end && <> {t('ramp_to')} <span className="plate">{Math.round(ramp.to)}</span></>}
                  {' '}<span className="keep">· {ramp.bars === 1 ? t('ramp_last_one') : withNum(t('ramp_last_other', { count: NUM }), ramp.bars)}</span>
                </>;
                const rampLabel = ramp && `${t(ramp.faster ? 'ramp_faster' : 'ramp_slower')}${ramp.end ? ` ${t('ramp_to')} ${Math.round(ramp.to)}` : ''} · ${plural('ramp_last', ramp.bars)}. ${t('change')}`;
                return [
                <tr key={i} className={`${platesShown ? 'tt-on' : ''}${rampLine ? ' has-ramp' : ''}${playing}`}>
                  <td><button className={`plate idx${i === playingRow ? ' on' : ''}`} onClick={() => (player.playing ? player.stop() : void player.play({ track, bpm, meter, startIndex: i, eighths, clicks: song?.clicks ?? null, countIn: countIn ?? undefined }))}
                    aria-label={t('preview_from', { name: section(r.kind, r.n) })} title={t('preview_from', { name: section(r.kind, r.n) })}>
                    {i === playingRow ? <IconStop size={14} /> : i + 1}</button></td>
                  <td>
                    <select className="select" value={r.kind} onChange={(e) => editRow(i, { kind: e.target.value as SectionKind })} aria-label={t('col_section')}>
                      {TRACK_SECTION_KINDS.map((k) => <option key={k} value={k}>{section(k)}</option>)}
                    </select>
                  </td>
                  <td><input className="input num" type="number" min={0} max={99} value={r.n ?? ''} placeholder="–" aria-label={t('col_number')}
                    onChange={(e) => editRow(i, { n: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} /></td>
                  <td>
                    <div className="bars">
                      <button className="step small" onClick={() => editRow(i, { bars: Math.max(1, r.bars - 1) })} aria-label={t('bars_less')}><IconMinus size={18} /></button>
                      <input className="input num" type="number" min={1} max={MAX_BARS} value={r.bars} aria-label={t('col_bars')}
                        onChange={(e) => editRow(i, { bars: Math.min(MAX_BARS, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} />
                      <button className="step small" onClick={() => editRow(i, { bars: Math.min(MAX_BARS, r.bars + 1) })} aria-label={t('bars_more')}><IconPlus size={18} /></button>
                      {r.confidence && <span className={`conf ${r.confidence}`} title={t(`conf_${r.confidence}_hint`)}>{confLabel[r.confidence]}</span>}
                    </div>
                  </td>
                  {platesShown && (
                    <td className="tt">
                      <Slot value={`${sb}|${ownBpm}|${ramp ? ramp.faster : ''}`}>
                        <button className={`tplate${ownBpm ? ' own' : ''}${ramp ? ' r' : ''}`} onClick={() => openSheet(i, 'tempo')}
                          aria-label={t('tt_tempo_aria', { bpm: sb, unit: parseMeter(sm).ticksPerTempo === 1 ? t('tt_unit8') : '', whose: ownBpm ? t('tt_own_tempo') : t('tt_as_song'), ramp: ramp ? t(ramp.faster ? 'tt_ramp_up' : 'tt_ramp_down') : '' })}>
                          {sb}{ramp && <RampMark faster={ramp.faster} />}
                        </button>
                      </Slot>
                      <Slot value={`${sm}|${ownMeter}`}>
                        <button className={`tplate m${ownMeter ? ' own' : ''}`} onClick={() => openSheet(i, 'meter')}
                          aria-label={t('tt_meter_aria', { meter: sm, whose: ownMeter ? t('tt_own_meter') : t('tt_as_song') })}>{sm}</button>
                      </Slot>
                    </td>
                  )}
                  <td className="row-actions">
                    {/* one unit, so a narrow editor column can put move-up above move-down (see .updown) */}
                    <span className="updown">
                      <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('move_up')}><IconUp size={20} /></button>
                      <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={t('move_down')}><IconDown size={20} /></button>
                    </span>
                    <button className="icon-btn" onClick={() => edit((x) => x.filter((_, j) => j !== i))} aria-label={t('remove')}><IconTrash size={20} /></button>
                  </td>
                </tr>,
                // a gradual change: one line under its row (the boundary into the next section); the last row always offers the end slow-down
                rampLine && (
                  <tr key={`${i}-ramp`} className={`ramp-row${playing}`}>
                    <td />
                    <td colSpan={platesShown ? 5 : 4}>
                      {ramp ? (
                        <button className="c-ramp" onClick={() => openSheet(i, 'ramp')} aria-label={rampLabel || undefined}>
                          {ramp.faster ? <IconRampUp size={20} strokeWidth={2.2} /> : <IconRampDown size={20} strokeWidth={2.2} />}
                          <span>{rampText}</span>
                        </button>
                      ) : (
                        <button className="c-ramp quiet" onClick={() => openSheet(i, 'ramp')}>
                          <IconRampDown size={20} strokeWidth={2.2} /><span>{t('ramp_end_offer')}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ),
                ];
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="hint" style={{ padding: '12px 0' }}>{t('sections_empty')}</p>}
          <div className="editor-actions">
            <button className="btn small" onClick={() => edit((r) => [...r, { kind: r.length ? 'chorus' : 'intro', bars: 8 }])}><IconPlus size={18} />{t('addSection')}</button>
            <span className="hint num" style={{ fontSize: 17 }}>{plural('bars', bars)} · {formatDuration(rows.length ? durationSeconds(track) : 0)}</span>
            {player.playing
              ? <button className="btn small" onClick={player.stop}><IconStop size={18} />{t('stop')}</button>
              : <button className="btn small" onClick={() => void player.play({ track, bpm, meter, startIndex: 0, eighths, clicks: song?.clicks ?? null, countIn: countIn ?? undefined })} disabled={!rows.length}><IconPlay size={18} />{t('preview')}</button>}
            <button className="btn small" onClick={() => leave(`#/e/${setlist.event.id}/record/${index}`)}><IconRecord size={18} />{t('rec_button')}</button>
          </div>
          {sheet && <SectionSheet track={track} rows={rows} sheet={sheet} onTrack={(next, close) => { editTrack(next); if (close) closeSheet(); }}
            onEndRamp={setEndRamp} onClose={closeSheet} />}
          {saveError && <p className="error" role="alert">{saveError}</p>}
          {!online && <p className="hint">{t('needsNetwork')}</p>}
          {detail?.source === 'saved' && <button className="btn quiet small" onClick={resetToChurchTools} disabled={!online}>{t('reset')}</button>}
        </section>

        <section className="editor-gen" aria-labelledby="gen-h">
          <h2 id="gen-h" className="editor-h">{t('gen_title')}</h2>
          <p className="hint">{t('gen_intro')}</p>

          <label className="field"><span>{t('gen_lyrics')}</span>
            <textarea className="textarea" value={lyricsText} onChange={(e) => setLyricsText(e.target.value)} placeholder={t('gen_lyrics_ph')} spellCheck={false} />
          </label>
          <div className="editor-actions" style={{ paddingTop: 0 }}>
            <button className="btn small" onClick={() => void fetchLyrics()} disabled={lyricsBusy || !online}>
              <IconDownload size={18} />{lyricsBusy ? t('busy') : t('gen_lyrics_load')}
            </button>
          </div>
          <p className="hint">
            {detail?.lyricsSource ? t('gen_lyrics_from', { file: detail.lyricsSource })
              : detail?.lyricsStatus === 'failed' ? t('gen_lyrics_failed')
              : t('gen_lyrics_none')}
          </p>

          <div className="field">
            <span>{t('gen_recording')}</span>
            {!detail?.links.length && <p className="hint">{t('gen_noLink')}</p>}
          </div>
          <div className="editor-actions" style={{ paddingTop: 0 }}>
            {detail?.links.map((l) => (
              <a key={l.url} className="btn small" href={l.url} target="_blank" rel="noreferrer noopener" title={l.url}>
                <IconExternal size={18} />{l.title || t('gen_openVideo')}
              </a>
            ))}
            <button className="btn small" onClick={() => void reloadLinks()} disabled={linksBusy || !online || !detail}>
              <IconRefresh size={18} />{linksBusy ? t('busy') : t('refresh')}
            </button>
          </div>
          {linksError && <p className="hint">{linksError}</p>}
          <label className="field"><span>{t('gen_transcript')}</span>
            <textarea id="gen-transcript" className="textarea" value={transcript} onChange={(e) => { setTranscript(e.target.value); setPasteNote(null); }} placeholder={'0:00\n[Music]\n0:19\n…'} spellCheck={false} />
          </label>
          <div className="editor-actions" style={{ paddingTop: 0 }}>
            <button className="btn small" onClick={() => void pasteTranscript()} disabled={lyricsBusy}>
              <IconPaste size={18} />{t('gen_paste')}
            </button>
          </div>
          {pasteNote && <p className="hint" role="status">{pasteNote}</p>}
          <p className="hint">{t('gen_transcript_help')}</p>
          <div className="gen-times">
            <label className="field"><span>{t('gen_downbeat')}</span><input className="input num" value={downbeat} onChange={(e) => setDownbeat(e.target.value)} placeholder="0:03" inputMode="decimal" /></label>
            <label className="field"><span>{t('gen_end')}</span><input className="input num" value={songEnd} onChange={(e) => setSongEnd(e.target.value)} placeholder="4:35" inputMode="decimal" /></label>
            <label className="field"><span>{t('gen_barsPerLine')}</span><input className="input num" type="number" min={1} max={16} value={barsPerLine} onChange={(e) => setBarsPerLine(Math.max(1, Math.min(16, Number(e.target.value) || appConfig.generator.barsPerLine)))} /></label>
          </div>
          <div className="editor-actions">
            <button className="btn primary" onClick={() => void generate()} disabled={lyricsBusy || (!lyricsText.trim() && !online)}><IconWand size={20} />{t('gen_run')}</button>
            {undo && <button className="btn quiet" onClick={() => { setRows(undo); setUndo(null); setResult(null); }}>{t('gen_undo')}</button>}
          </div>
          {hasSectionChanges(track) && <p className="hint">{t('gen_loses_changes')}</p>}
          {result && (
            <div className="gen-result" role="status">
              <p>{t('gen_done', { count: result.sections.length, measured: result.sections.filter((s) => s.confidence === 'measured').length })}</p>
              {result.warnings.map((w) => <p key={w} className="hint">{t(`warn_${w}` as never)}</p>)}
              {result.matched.length > 0 && (
                <details>
                  <summary>{plural('gen_matched', result.matched.length)}</summary>
                  <ul>{result.matched.map((mt, i) => <li key={i}><span className="num">{formatDuration(mt.cue.time)}</span> {mt.label}: “{mt.cue.text}”</li>)}</ul>
                </details>
              )}
            </div>
          )}
          <details className="limits">
            <summary>{t('limits_title')}</summary>
            <p>{t('limits_1')}</p><p>{t('limits_2')}</p><p>{t('limits_3')}</p><p>{t('limits_4')}</p>
          </details>
        </section>
      </div>
    </div>
  );
}
