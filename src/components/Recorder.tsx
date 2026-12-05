'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CountIn } from '@/lib/audio/engine';
import { clampBpm, durationSeconds, formatDuration, METERS, SECTION_KINDS, sectionShort, totalBars, type MeterName, type Section, type SectionKind } from '@/lib/track';
import { addMark, canShiftLast, finishRecording, liveSections, shiftLast, snapToBar, undoMark, type RecordMark } from '@/lib/record';
import type { SetlistSong } from '@/lib/types';
import { getPref, setPref, type SavedSetlist } from '@/lib/client/offline';
import { getEngine, useEngineFrame, usePlayer, usePlayerSettings } from '@/lib/client/usePlayer';
import { deleteDraft, requestApply, saveDraft } from '@/lib/client/recordDraft';
import { useI18n } from '@/lib/i18n';
import { go } from './App';
import { BeatPlates } from './Stage';
import { BpmField } from './FreePlay';
import { RepeatButton } from './RepeatButton';
import { Segmented } from './Sheet';
import { IconBack, IconCheck, IconEarlier, IconLater, IconMinus, IconPlus, IconRecordDot, IconStop, IconUndo } from './Icons';
import { appConfig } from '@/lib/app-config';

type Phase = 'ready' | 'live' | 'done';
type StartMode = 'one' | 'countin';
/** One press of "click earlier / later". */
const NUDGE_SECONDS = appConfig.recorder.nudgeSeconds;

/** Records a song's sections live: a click at the song's tempo, a tap on a section when it starts. */
export function Recorder({ setlist, index }: { setlist: SavedSetlist | null; index: number }) {
  const { t } = useI18n();
  const song = setlist?.songs[index];
  if (!setlist || !song) return <div className="app"><main className="page"><p className="hint">{t('loading')}</p></main></div>;
  return <RecorderScreen key={`${song.songId}-${song.arrangementId}`} eventId={setlist.event.id} index={index} song={song} />;
}

function RecorderScreen({ eventId, index, song }: { eventId: number; index: number; song: SetlistSong }) {
  const { t, section, plural } = useI18n();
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
  const tempoTaps = useRef<number[]>([]);

  useEffect(() => { void getPref<StartMode>('rec-start', 'one').then(setModeState); }, []);
  const setMode = (m: StartMode) => { setModeState(m); void setPref('rec-start', m); };

  /** The bar playing now (count-in bars are 0 and below). */
  const currentBar = live?.bar ?? 1;
  const sections = useMemo(() => liveSections(marks, currentBar), [marks, currentBar]);
  let curIndex = sections.length - 1;
  while (curIndex >= 0 && sections[curIndex].pending) curIndex--;
  const cur = sections[curIndex];
  const pending = sections.find((s) => s.pending);

  const start = (at: number) => {
    if (phase !== 'ready') return;
    const countIn = (mode === 'countin' ? (song.countIn ?? settings.countIn) || 1 : 0) as CountIn;
    setMarks([{ kind: first, bar: 1 }]);
    setResult([]);
    setPhase('live');
    void player.play({ track: null, bpm, meter, startIndex: 0, eighths: song.eighths, clicks: song.clicks, countIn, cues: false, startAt: mode === 'one' ? at : undefined });
  };

  /** A tap on a section: before the start it picks the first section; while recording, that section starts now. */
  const tap = (kind: SectionKind, at: number) => {
    if (phase === 'ready') { setFirst(kind); return; }
    if (phase !== 'live') return;
    const pos = getEngine().barPositionAt(at);
    if (pos === null) return;
    setMarks((m) => addMark(m, kind, snapToBar(pos)));
  };

  const finish = (at: number) => {
    if (phase !== 'live') return;
    const pos = getEngine().barPositionAt(at);
    const list = finishRecording(marks, pos === null ? currentBar : snapToBar(pos));
    player.stop();
    setResult(list);
    setPhase('done');
    if (list.length) void saveDraft({ songId: song.songId, arrangementId: song.arrangementId, bpm, meter, sections: list, recordedAt: new Date().toISOString() });
  };

  const nudge = (dir: -1 | 1) => getEngine().nudge(dir * NUDGE_SECONDS);
  const maxBar = Math.max(1, currentBar) + 1;

  const leave = () => {
    if (phase === 'live' && !window.confirm(t('rec_leave_confirm'))) return;
    player.stop();
    go(`#/e/${eventId}`);
  };
  const again = () => { setPhase('ready'); setMarks([]); setResult([]); };
  const discard = async () => {
    if (!window.confirm(t('rec_discard_confirm'))) return;
    await deleteDraft(song.songId, song.arrangementId);
    go(`#/e/${eventId}`);
  };
  const review = () => { requestApply(song.songId, song.arrangementId); go(`#/e/${eventId}/edit/${index}`); };

  const tapTempo = () => {
    const now = performance.now();
    const taps = tempoTaps.current;
    if (taps.length && now - taps[taps.length - 1] > appConfig.recorder.tapResetMs) taps.length = 0;
    taps.push(now);
    if (taps.length > 6) taps.shift();
    if (taps.length >= 2) setBpm(clampBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1))));
  };

  // keyboard: Space start / done, 1-0 sections, Backspace undo, arrows move the click
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.code === 'Space') { e.preventDefault(); if (phase === 'ready') start(e.timeStamp); else if (phase === 'live') finish(e.timeStamp); }
      else if (/^[0-9]$/.test(e.key)) tap(SECTION_KINDS[(Number(e.key) + 9) % 10], e.timeStamp);
      else if (phase === 'live' && e.key === 'Backspace') setMarks(undoMark);
      else if (phase === 'live' && e.key === 'ArrowLeft') nudge(-1);
      else if (phase === 'live' && e.key === 'ArrowRight') nudge(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- pieces ----

  const sign = (
    <div className={`rec-sign${phase === 'live' ? ' live' : ''}`} role="status" aria-label={phase === 'live' ? t('rec_live') : phase === 'done' ? t('rec_finished') : t('rec_readyState')}>
      {phase === 'done' ? <IconCheck size={20} /> : <span className="dot" aria-hidden />}
      <b>{t('rec_title')}</b>
      <span className="song">{song.title}</span>
      {phase === 'live' && (live?.countIn || !live
        ? <span className="bar"><small>{t('rec_countingIn')}</small></span>
        : <span className="bar num"><small>{t('bar')}</small>{live.bar}</span>)}
    </div>
  );

  let heading: string;
  let where: React.ReactNode;
  if (phase === 'done') {
    const bars = totalBars({ sections: result });
    heading = plural('rec_sections', result.length);
    where = <><small>{plural('bars', bars)}</small><span className="num">{formatDuration(durationSeconds({ bpm, meter, sections: result }))}</span></>;
  } else if (phase === 'live') {
    heading = cur ? section(cur.kind, cur.n) : section(first);
    where = live?.countIn
      ? <><small>{t('countIn')}</small><span className="num">{1 - live.bar}</span></>
      : <><small>{t('bar')}</small><span className="num">{cur && live ? live.bar - cur.startBar + 1 : 1}</span></>;
  } else {
    heading = section(first);
    where = (
      <label className="rec-meter">
        <small>{t('meter')}</small>
        <select className="num" value={meter} onChange={(e) => setMeter(e.target.value as MeterName)} aria-label={t('meter')}>
          {METERS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </label>
    );
  }

  // what the last tap captured: "Chorus from bar 43 · Pre-Chorus 6 bars"
  let capture: React.ReactNode;
  if (phase === 'ready') capture = <span className="dim">{mode === 'one' ? t('rec_hint_one') : t('rec_hint_countin')}</span>;
  else if (phase === 'live') {
    const last = sections[sections.length - 1];
    const prev = sections[sections.length - 2];
    capture = last ? (
      <>
        <b>{section(last.kind, last.n)}</b><span className="dim">{t('rec_fromBar', { bar: last.startBar })}</span>
        {prev && <><span className="sep" aria-hidden>·</span><span className="dim">{section(prev.kind, prev.n)}: {plural('bars', prev.bars)}</span></>}
      </>
    ) : null;
  } else capture = <span className="dim">{result.length ? t('rec_unsaved') : t('rec_empty')}</span>;

  const strip = phase === 'ready' ? null : (phase === 'done' ? result : sections).length === 0 ? (
    <div className="strip strip-none rec-empty" aria-hidden><span>{t('rec_strip_empty')}</span></div>
  ) : (
    <div className="strip rec" role="img" aria-label={(phase === 'done' ? result : sections).map((s) => `${section(s.kind, s.n)} ${s.bars}`).join(', ')}>
      {phase === 'done'
        ? result.map((s, i) => <span key={i} className="plate-s" style={{ flexGrow: s.bars }}><span className="lbl">{sectionShort(s)}</span></span>)
        : sections.map((s, i) => (
          <span key={i} className={`plate-s${i === curIndex ? ' cur' : ''}${s.pending ? ' cued' : ''}`} style={{ flexGrow: Math.max(1, s.bars) }}>
            <span className="lbl">{sectionShort(s)}</span>
            {i === curIndex && !live?.countIn && <span className="pos" />}
          </span>
        ))}
    </div>
  );

  const grid = (
    <div className="cue-grid" role="group" aria-label={t('sections')}>
      {SECTION_KINDS.map((k) => {
        const isCur = phase === 'ready' ? k === first : cur?.kind === k;
        return (
          <button key={k} className={`${isCur ? 'cur' : ''}${pending?.kind === k ? ' cued' : ''}`}
            onPointerDown={(e) => { if (e.button === 0) tap(k, e.timeStamp); }}
            onClick={(e) => { if (e.detail === 0) tap(k, e.timeStamp); }}>
            {section(k)}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="app fixed recorder">
      <header className="rec-top">
        <button className="icon-btn" onClick={leave} aria-label={t('back')}><IconBack /></button>
        {sign}
      </header>
      <main className="rec-main">
        {phase !== 'done' && <BeatPlates meter={meter} frame={live} eighths={song.eighths} clicks={song.clicks} />}
        <div className="now"><h1>{heading}</h1><div className="where">{where}</div></div>
        <p className={`capture${phase === 'live' ? '' : ' wrap'}`} aria-live="polite">{capture}</p>

        {phase === 'ready' && (
          <>
            <div className="tempo">
              <RepeatButton className="step" onStep={(n) => setBpm((b) => clampBpm(b - n))} label={t('tempo_down')}><IconMinus /></RepeatButton>
              <BpmField bpm={bpm} onChange={setBpm} />
              <RepeatButton className="step" onStep={(n) => setBpm((b) => clampBpm(b + n))} label={t('tempo_up')}><IconPlus /></RepeatButton>
              <button className="btn" onClick={tapTempo} style={{ minHeight: 56 }}>{t('tap')}</button>
            </div>
            <div className="rec-mode">
              <Segmented<StartMode> label={t('rec_start_label')} value={mode} onChange={setMode}
                options={[{ value: 'one', label: t('rec_start_one') }, { value: 'countin', label: t('rec_start_countin') }]} />
            </div>
          </>
        )}
        {strip}
        {phase === 'live' && (
          <div className="rec-fix">
            <button className="btn" onClick={() => setMarks(undoMark)} disabled={marks.length < 2}><IconUndo size={18} />{t('rec_undo')}</button>
            <button className="btn" onClick={() => setMarks((m) => shiftLast(m, -1, maxBar))} disabled={!canShiftLast(marks, -1, maxBar)} aria-label={t('rec_earlier_label')}>{t('rec_earlier')}</button>
            <button className="btn" onClick={() => setMarks((m) => shiftLast(m, 1, maxBar))} disabled={!canShiftLast(marks, 1, maxBar)} aria-label={t('rec_later_label')}>{t('rec_later')}</button>
          </div>
        )}
        {phase !== 'done' && grid}
        {phase === 'done' && result.length > 0 && (
          <ol className="rec-list" aria-label={t('sections')}>
            {result.map((s, i) => (
              <li key={i}><span className="plate">{i + 1}</span><span>{section(s.kind, s.n)}</span><span className="plate count">{s.bars}</span></li>
            ))}
          </ol>
        )}
      </main>

      {phase === 'done' ? (
        <div className="rec-actions">
          {result.length > 0 && <p className="hint">{t('rec_kept')}</p>}
          {result.length > 0 && <button className="btn primary" onClick={review}>{t('rec_review')}</button>}
          <div className="two">
            <button className="btn" onClick={again}>{t('rec_again')}</button>
            {result.length > 0 && <button className="btn quiet" onClick={() => void discard()}>{t('rec_discard')}</button>}
          </div>
        </div>
      ) : (
        <div className="transport-wrap">
          <div className="rail" />
          <div className="transport rec">
            {phase === 'live' && <RepeatButton className="tbtn" onStep={() => nudge(-1)} label={t('rec_nudge_earlier')}><IconEarlier size={28} /></RepeatButton>}
            <button className="tbtn main" style={{ color: 'var(--ink)' }} aria-label={phase === 'live' ? t('rec_done') : t('rec_start')}
              onPointerDown={(e) => { if (e.button !== 0) return; if (phase === 'ready') start(e.timeStamp); else finish(e.timeStamp); }}
              onClick={(e) => { if (e.detail !== 0) return; if (phase === 'ready') start(e.timeStamp); else finish(e.timeStamp); }}>
              {phase === 'live' ? <IconStop size={34} /> : <IconRecordDot size={40} />}
            </button>
            {phase === 'live' && <RepeatButton className="tbtn" onStep={() => nudge(1)} label={t('rec_nudge_later')}><IconLater size={28} /></RepeatButton>}
          </div>
          <div className="tlabels" aria-hidden>
            {phase === 'live' && <span>{t('rec_nudge_earlier')}</span>}
            <span className="main">{phase === 'live' ? t('rec_done') : t('rec_start')}</span>
            {phase === 'live' && <span>{t('rec_nudge_later')}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
