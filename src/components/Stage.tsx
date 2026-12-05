'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Frame } from '@/lib/audio/engine';
import { clampBpm, clickLevels, pulseGrid, durationSeconds, formatDuration, parseMeter, sectionShort, toggleClick, totalBars, type ClickLevel, type MeterName, type Section, type Track } from '@/lib/track';
import {
  changeSummary, hasOwnValues, hasSectionChanges, sectionBpm, sectionChange, sectionClicks, sectionMeter, sectionRamp, songBpmForSection,
} from '@/lib/track';
import type { SetlistSong } from '@/lib/types';
import type { SavedSetlist } from '@/lib/client/offline';
import { getEngine, useEngineFrame, usePlayer, usePlayerSettings } from '@/lib/client/usePlayer';
import { saveSongOptions } from '@/lib/client/songOptions';
import { useUserPref } from '@/lib/client/userPrefs';
import { applyBpmOverrides, bpmKey, useBpmOverrides } from '@/lib/client/bpmOverrides';
import { useTempoSlide } from '@/lib/client/useTempoSlide';
import { Slot } from './Slot';
import { ReadyLine } from './ReadyLine';

const getEnginePending = () => getEngine().pending;
const getEngineFrame = () => getEngine().lastFrame;
import { useI18n } from '@/lib/i18n';
import { go } from './App';
import { StageMenu } from './StageMenu';
import { IconBack, IconCloudOff, IconMenu, IconNext, IconPlay, IconPrev, IconStop, IconEighth, IconInfinity, RampMark } from './Icons';
import { appConfig } from '@/lib/app-config';

// ---- pieces shared with free play ---------------------------------------------------------

/**
 * One plate per even click of the bar. With onToggle, tapping a plate steps its click through accent → normal → mute
 * (onToggle gets the new pattern, see toggleClick); without it the plates only show the pattern.
 */
export function BeatPlates({ meter, frame, eighths, clicks, onToggle }: {
  meter: MeterName; frame: Frame | null; eighths: boolean;
  clicks?: readonly ClickLevel[] | null; onToggle?: (next: ClickLevel[] | null) => void;
}) {
  const { t } = useI18n();
  const m = frame?.meter ?? parseMeter(meter);
  // even clicks per bar: from the playing frame, else from the song's 8th-note setting
  const g = frame ? { pulses: frame.pulses, ticksPerPulse: frame.ticksPerPulse } : pulseGrid(m, eighths);
  const beat = frame ? frame.beat : -1;
  const levels = clickLevels(clicks, m);
  const plate = (i: number) => {
    const level = levels[i * g.ticksPerPulse];
    const cls = `beat ${level}${i === beat ? ' lit' : ''}`;
    const body = <>{level === 'accent' && <span className="acc" aria-hidden>&gt;</span>}{i + 1}</>;
    if (!onToggle) return <div key={i} className={cls}>{body}</div>;
    return (
      <button key={i} type="button" className={cls} onClick={() => onToggle(toggleClick(clicks, m, i * g.ticksPerPulse))}
        aria-label={t('click_plate', { beat: i + 1, level: t(`click_${level}`) })} title={t('click_plate_title')}>{body}</button>
    );
  };
  return (
    <>
      <div className={`beats${g.pulses > 6 ? ' many' : g.pulses > 4 ? ' dense' : ''}`} style={{ gridTemplateColumns: `repeat(${g.pulses}, 1fr)` }}
        role={onToggle ? 'group' : 'img'} aria-label={frame ? t('beat_of', { beat: beat + 1, beats: g.pulses }) : t('beat_idle', { beats: g.pulses })}>
        {Array.from({ length: g.pulses }, (_, i) => plate(i))}
      </div>
      <div className={`ticks${g.ticksPerPulse > 1 ? '' : ' blank'}`} style={{ gridTemplateColumns: `repeat(${m.ticks}, 1fr)` }} aria-hidden>
        {Array.from({ length: m.ticks }, (_, i) => (
          <i key={i} className={`${i % g.ticksPerPulse ? 'sub' : ''}${levels[i - (i % g.ticksPerPulse)] === 'mute' ? ' mute' : ''}${frame && i === frame.tick ? ' on' : ''}`} />
        ))}
      </div>
    </>
  );
}

export function Transport({ playing, canPlay, onPlay, onStop, onPrev, onNext, prevDisabled, nextDisabled }: {
  playing: boolean; canPlay: boolean; onPlay: () => void; onStop: () => void;
  onPrev?: () => void; onNext?: () => void; prevDisabled?: boolean; nextDisabled?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="transport-wrap">
      <div className="rail" />
      <div className="transport">
        {onPrev && <button className="tbtn" onClick={onPrev} disabled={prevDisabled} aria-label={t('prevSong')}><IconPrev size={28} /></button>}
        <button className={`tbtn main${playing ? ' playing' : ''}`} onClick={playing ? onStop : onPlay} disabled={!playing && !canPlay}
          aria-label={playing ? t('stop') : t('play')} style={{ color: 'var(--ink)' }}>
          {playing ? <IconStop size={34} /> : <IconPlay size={38} style={{ marginLeft: 4 }} />}
        </button>
        {onNext && <button className="tbtn" onClick={onNext} disabled={nextDisabled} aria-label={t('nextSong')}><IconNext size={28} /></button>}
      </div>
    </div>
  );
}

// ---- stage --------------------------------------------------------------------------------

function storedIndex(setlist: SavedSetlist | null): number {
  if (!setlist || typeof sessionStorage === 'undefined') return 0;
  const stored = Number(sessionStorage.getItem(`ct-song-${setlist.event.id}`));
  return Number.isInteger(stored) && stored >= 0 && stored < setlist.songs.length ? stored : 0;
}

function playable(song: SetlistSong | undefined): { track: Track | null; bpm: number; meter: MeterName } | null {
  const tr = song?.track;
  if (!tr) return null;
  return tr.sections.length ? { track: tr, bpm: tr.bpm, meter: tr.meter } : { track: null, bpm: tr.bpm, meter: tr.meter };
}

export function Stage({ setlist, state, online, onRefresh, onSignOut, onSongChange }: {
  setlist: SavedSetlist | null;
  state: 'idle' | 'loading' | 'error';
  online: boolean;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
  /** Updates one song of the setlist (and its offline copy). */
  onSongChange: (index: number, patch: Partial<SetlistSong>) => void;
}) {
  const { t, section, plural, dateTime } = useI18n();
  const [settings, updateSettings] = usePlayerSettings();
  const [index, setIndex] = useState(() => storedIndex(setlist));
  const [startIndex, setStartIndex] = useState(0);
  const [played, setPlayed] = useState<Set<number>>(new Set());
  const [menu, setMenu] = useState(false);
  /** Endless click: a setting of the signed-in person, kept across songs and Stop. While playing the engine's frame
   *  shows whether this song still holds (a tapped section goes on with the song, the setting stays). */
  const [endless, setEndless] = useUserPref('endless', false);
  const endlessRef = useRef(endless);
  useEffect(() => { endlessRef.current = endless; }, [endless]);
  const indexRef = useRef(index);
  useEffect(() => { indexRef.current = index; }, [index]);
  /** Tempo changed for this service on this device only: played and shown instead of the saved tempo. */
  const [bpmOverrides, setBpmOverride] = useBpmOverrides(setlist?.event.id ?? null);
  const songs = useMemo(() => applyBpmOverrides(setlist?.songs ?? [], bpmOverrides), [setlist, bpmOverrides]);
  const songsRef = useRef(songs);
  useEffect(() => { songsRef.current = songs; }, [songs]);
  const song = songs[index];
  const track = song?.track ?? null;
  const sections = track?.sections ?? [];

  /** A song chosen while another plays: it takes over at the end of the current bar. */
  const [queued, setQueued] = useState<number | null>(null);
  const queuedRef = useRef<number | null>(null);
  useEffect(() => { queuedRef.current = queued; }, [queued]);
  /** Tick of the bar when the song was queued: the progress bar runs from there to the bar line. */
  const [queuedTick, setQueuedTick] = useState(0);
  const endedHandler = useRef<() => void>(() => {});
  const onEnded = useCallback(() => endedHandler.current(), []);
  const player = usePlayer(settings, onEnded);


  useEffect(() => {
    endedHandler.current = () => {
      setPlayed((p) => new Set(p).add(indexRef.current));
      setQueued(null);
      if (indexRef.current < songsRef.current.length - 1) {
        // the next song is slotted in, ready for one tap
        setIndex(indexRef.current + 1);
        setStartIndex(0);
      }
    };
  }, []);
  const frame = useEngineFrame();
  const live = player.playing ? frame : null;

  // Keep the selected song per event, so a reload or a trip to the editor keeps your place.
  const restoredFor = useRef<number | null>(setlist?.event.id ?? null);
  useEffect(() => {
    if (!setlist || restoredFor.current === setlist.event.id) return;
    restoredFor.current = setlist.event.id;
    setIndex(storedIndex(setlist));
  }, [setlist?.event.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (setlist && restoredFor.current === setlist.event.id) sessionStorage.setItem(`ct-song-${setlist.event.id}`, String(index));
  }, [index, setlist]);

  const select = useCallback((i: number) => {
    if (i < 0 || i >= songs.length) return;
    if (player.playing) {
      // queue it: the playing song finishes its current bar, then this one starts (with its count-in).
      // The same song again, or the queued one again, cancels.
      if (i === indexRef.current || queuedRef.current === i) { setQueued(null); player.switchAtBarEnd(null); return; }
      const s = songsRef.current[i];
      const p = playable(s);
      if (!p) {
        // nothing to play for that song: stop and show it
        player.stop();
        setPlayed((prev) => new Set(prev).add(indexRef.current));
        setQueued(null);
        setIndex(i);
        setStartIndex(0);
        return;
      }
      setQueued(i);
      setQueuedTick(getEngineFrame()?.tick ?? 0);
      player.switchAtBarEnd({ ...p, startIndex: 0, hold: !!p.track && endlessRef.current, eighths: s?.eighths ?? true, clicks: s?.clicks ?? null, countIn: s?.countIn ?? undefined }, () => {
        setPlayed((prev) => new Set(prev).add(indexRef.current));
        setIndex(i);
        setStartIndex(0);
        setQueued(null);
      });
      return;
    }
    if (i === indexRef.current) return;
    setIndex(i);
    setStartIndex(0);
  }, [songs.length, player]);

  const play = useCallback(() => {
    const p = playable(song);
    if (!p) return;
    void player.play({ ...p, startIndex: p.track ? startIndex : 0, hold: !!p.track && endless, eighths: song?.eighths ?? true, clicks: song?.clicks ?? null, countIn: song?.countIn ?? undefined });
  }, [song, startIndex, player, endless]);

  /** 8th notes on/off for this song: applies at once (also while playing) and is saved for the song. */
  const eighths = song?.eighths ?? true;
  const toggleEighths = () => {
    if (!song) return;
    const next = !eighths;
    if (player.playing) getEngine().setSubdivision(next);
    onSongChange(index, { eighths: next });
    void saveSongOptions(song.songId, song.arrangementId, { eighths: next });
  };
  /** Count-in of this song (null = the menu setting); applies from the next Play and is saved for the song. */
  const setSongCountIn = (v: 0 | 1 | 2 | null) => {
    if (!song) return;
    onSongChange(index, { countIn: v });
    void saveSongOptions(song.songId, song.arrangementId, { countIn: v });
  };
  /** A beat plate tapped (accent → normal → mute): heard from the next click and saved for the song. */
  const setClicks = (next: ClickLevel[] | null) => {
    if (!song) return;
    if (player.playing && queuedRef.current === null) getEngine().setClicks(next);
    onSongChange(index, { clicks: next });
    void saveSongOptions(song.songId, song.arrangementId, { clicks: next });
  };

  /** The saved tempo of the shown song (from the server), and whether this device plays it at another one. */
  const savedTrack = setlist?.songs[index]?.track ?? undefined;
  const savedBpm = savedTrack?.bpm;
  const bpmChanged = !!song?.track && bpmOverrides[bpmKey(song)] !== undefined;
  /**
   * Tempo typed for this service: kept on this device only (null or the saved tempo goes back to it). It is a song
   * tempo: typed while a section with a tempo of its own is the start point, it becomes the song tempo that plays that
   * section at the typed tempo (every own tempo scales with it, see applyBpmOverrides).
   */
  const setSongBpm = (bpm: number | null) => {
    if (!song?.track || savedBpm === undefined) return;
    if (bpm === null || !hasSectionChanges(song.track)) {
      setBpmOverride(bpmKey(song), bpm === null || bpm === Math.round(savedBpm) ? null : bpm);
      return;
    }
    const songBpm = songBpmForSection(song.track, startIndex, bpm);
    setBpmOverride(bpmKey(song), Math.abs(songBpm - savedBpm) < 0.01 ? null : songBpm);
  };

  // A tempo changed while the song plays (slide below, or back to the saved tempo) reaches the running click as a
  // factor on what it was started with (a track, or just a tempo for a song that is click only); the next start
  // hands in the changed tempo itself.
  const songBpmNow = song?.track?.bpm;
  useEffect(() => {
    if (!player.playing || songBpmNow === undefined) return;
    const written = getEngine().writtenBpm;
    if (written) getEngine().setTempoScale(songBpmNow / written);
  }, [player.playing, songBpmNow]);

  /**
   * Sliding across the beat plates while a song plays, with sections or click only: right is faster, left is slower
   * (see lib/tempo-slide.ts).
   * The click follows at once; when the finger lifts, the tempo is kept for this service on this device, like a
   * typed tempo. slideBpm is the tempo shown while (and just after) sliding.
   */
  const slideRef = useRef<{ factor0: number; shown0: number; written: number; factor: number } | null>(null);
  const [slideBpm, setSlideBpm] = useState<number | null>(null);
  const slideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tempoSlide = useTempoSlide({
    enabled: settings.slideTempo && player.playing && !!song?.track,
    begin: () => {
      const e = getEngine();
      const written = e.writtenBpm, f = e.lastFrame;
      if (!written || !f) return false;
      if (slideTimer.current) clearTimeout(slideTimer.current);
      const shown0 = Math.round(f.beatBpm);
      slideRef.current = { factor0: e.tempoFactor, shown0, written, factor: e.tempoFactor };
      setSlideBpm(shown0);
      return true;
    },
    change: (delta) => {
      const g = slideRef.current;
      if (!g) return;
      const lim = appConfig.limits;
      const target = Math.min(lim.maxBpm, Math.max(lim.minBpm, g.shown0 + delta));
      // the tempo shown moves by whole BPM; the song tempo behind it must stay within the limits too
      g.factor = Math.min(lim.maxBpm / g.written, Math.max(lim.minBpm / g.written, (g.factor0 * target) / g.shown0));
      getEngine().setTempoScale(g.factor);
      setSlideBpm(Math.round((g.shown0 * g.factor) / g.factor0));
    },
    end: () => {
      const g = slideRef.current;
      slideRef.current = null;
      // the frames catch up within a beat: keep showing the slid tempo until then
      slideTimer.current = setTimeout(() => setSlideBpm(null), 1500);
      if (!g || !song?.track || savedBpm === undefined) return;
      const songBpm = Math.round(g.written * g.factor * 100) / 100;
      setBpmOverride(bpmKey(song), Math.abs(songBpm - savedBpm) < 0.01 ? null : songBpm);
    },
  });
  useEffect(() => () => { if (slideTimer.current) clearTimeout(slideTimer.current); }, []);

  const endlessOn = live ? live.hold : endless;
  /** Endless click on: the song's click goes on with no cues and no end. Off while playing: the next section is cued. */
  const toggleEndless = () => {
    if (player.playing) getEngine().setHold(!endlessOn);
    setEndless(!endlessOn);
  };
  const stop = () => { player.stop(); setQueued(null); };

  // progress of the queued song: how much of the current bar is still to play
  let queue: { fraction: number } | undefined;
  if (queued !== null && live) {
    const ticks = live.meter.ticks;
    const from = Math.min(queuedTick, ticks - 1);
    queue = { fraction: Math.min(1, Math.max(0, (live.tick - from + 1) / (ticks - from))) };
  }

  const tapSection = (i: number) => {
    if (player.playing && track?.sections.length) player.jumpTo(i);
    else setStartIndex(i);
  };

  // keyboard: Space play/stop, arrows previous/next song, 1-9 sections
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menu || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.code === 'Space') { e.preventDefault(); if (player.playing) stop(); else play(); }
      else if (e.key === 'ArrowRight') select(indexRef.current + 1);
      else if (e.key === 'ArrowLeft') select(indexRef.current - 1);
      else if (/^[1-9]$/.test(e.key) && Number(e.key) <= sections.length) tapSection(Number(e.key) - 1);
      else if ((e.key === 'e' || e.key === '0') && sections.length) toggleEndless();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!setlist) {
    return (
      <div className="app">
        <header className="topbar">
          <button className="icon-btn" onClick={() => go('#/')} aria-label={t('back')}><IconBack /></button>
          <div className="title" />
        </header>
        <main className="page">
          {state === 'error'
            ? <div className="empty"><p>{online ? t('setlist_failed') : t('setlist_offlineMissing')}</p><button className="btn" onClick={() => void onRefresh()}>{t('retry')}</button></div>
            : <p className="hint">{t('loading')}</p>}
        </main>
      </div>
    );
  }

  const curIndex = live && track?.sections.length ? live.sectionIndex : startIndex;
  const cur: Section | undefined = sections[curIndex];
  const cued = live?.cuedIndex ?? null;
  /** The time the beat plates show: the playing bar's, else the start section's. They re-slot when it changes. */
  const beatMeter = live ? live.meter : parseMeter(track ? sectionMeter(track, curIndex) : appConfig.playback.defaultMeter);
  /** The song's accents belong to its own time: in a section in another time the plates only show the default. */
  const clicksHere = track ? sectionClicks(track, curIndex, song?.clicks ?? null) : null;
  const canToggle = !!track && sectionMeter(track, curIndex) === track.meter;

  return (
    <div className="app fixed">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { player.stop(); go('#/'); }} aria-label={t('events_title')}><IconBack /></button>
        <div className="title">
          <b>{setlist.event.name || t('events_untitled')}</b>
          <span>{dateTime(setlist.event.startDate, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        {!online && <span className="hint" title={t('offline_copy', { date: dateTime(setlist.savedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}><IconCloudOff size={20} /></span>}
        {songs.length > 0 && (
          <>
            <button className="icon-btn switch-btn" aria-pressed={!!track && eighths} disabled={!track} onClick={toggleEighths}
              aria-label={t('eighths_short')} title={t('eighths_title')}><IconEighth size={22} /></button>
            <button className="icon-btn switch-btn" aria-pressed={sections.length > 0 && endlessOn} disabled={!sections.length} onClick={toggleEndless}
              aria-label={t('endless_short')} title={t('endless_title')}><IconInfinity size={24} /></button>
          </>
        )}
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label={t('menu')}><IconMenu /></button>
      </header>

      {songs.length === 0 ? (
        <main className="page"><div className="empty"><p>{t('setlist_empty')}</p></div></main>
      ) : (
        <div className="stage">
          <section className="stage-play" aria-label={t('nowPlaying')}>
            {/* while a song plays, a sideways slide across the plates changes its tempo (taps still set the accents) */}
            <div className={`slide-zone${settings.slideTempo && player.playing && track ? ' on' : ''}${tempoSlide.sliding ? ' sliding' : ''}`} {...tempoSlide.handlers}>
              <Slot block key={song ? `${song.songId}-${song.arrangementId}-${index}` : 'none'} value={`${beatMeter.num}/${beatMeter.den}`}>
                <BeatPlates meter={track ? sectionMeter(track, curIndex) : appConfig.playback.defaultMeter} frame={live} eighths={eighths}
                  clicks={clicksHere} onToggle={canToggle ? setClicks : undefined} />
              </Slot>
            </div>
            <NowPlaying song={song} cur={cur} curIndex={curIndex} frame={live} savedTrack={savedTrack}
              savedBpm={savedTrack ? sectionBpm(savedTrack, curIndex) : savedBpm} bpmChanged={bpmChanged} onBpm={song?.track ? setSongBpm : undefined}
              slideBpm={player.playing ? slideBpm : null} />
            {sections.length === 0 && <div className="strip strip-none" aria-hidden><span>{track ? t('row_clickOnly') : t('row_noTrack')}</span></div>}
            {sections.length > 0 && (
              <nav className="strip" aria-label={t('sections')}>
                {sections.map((s, i) => {
                  const isCur = i === curIndex;
                  const cls = [isCur ? 'cur' : '', i === cued ? 'cued' : '', !live && i === startIndex && startIndex > 0 ? 'start' : '', live && i < curIndex ? 'past' : ''].filter(Boolean).join(' ');
                  // own time or tempo: a brass line along the top; a gradual change: a brass ramp across its last bars
                  const own = !!track && hasOwnValues(s);
                  const ramp = track ? sectionRamp(track, i) : null;
                  const ownTxt = own && track ? t('strip_own', { bpm: Math.round(sectionBpm(track, i)), meter: sectionMeter(track, i) }) : '';
                  const rampTxt = ramp ? t(ramp.faster ? 'tt_ramp_up' : 'tt_ramp_down') : '';
                  return (
                    <button key={i} className={cls} style={{ flexGrow: s.bars, flexBasis: 0 }} onClick={() => tapSection(i)}
                      aria-label={`${section(s.kind, s.n)}, ${plural('bars', s.bars)}${ownTxt}${rampTxt}`} aria-current={isCur ? 'step' : undefined}>
                      {own && <span className="own" />}
                      {ramp && (
                        <svg className="rampm" style={{ width: `${(ramp.bars / s.bars) * 100}%` }} viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden>
                          <path d={ramp.faster ? 'M0 11 L100 1' : 'M0 1 L100 11'} stroke="currentColor" strokeWidth={2} fill="none" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                        </svg>
                      )}
                      <span className="lbl">{sectionShort(s)}</span>
                      {isCur && live && !live.countIn && <span className="pos" style={{ left: `${Math.min(1, (live.barInSection - 0.5) / s.bars) * 100}%` }} />}
                    </button>
                  );
                })}
              </nav>
            )}
            <div className="rail mid" style={{ marginTop: 18 }} />
          </section>

          <section className="board" aria-label={t('setlist')}>
            <div className="board-head"><span>{t('setlist')}</span><span>{plural('songs', songs.length)}</span></div>
            {songs.map((s, i) => (
              <SongRow key={`${s.songId}-${i}`} song={s} index={i} current={i === index} played={played.has(i) && i !== index}
                queue={i === queued ? queue : undefined} onClick={() => select(i)}
                savedBpm={bpmOverrides[bpmKey(s)] !== undefined ? setlist.songs[i]?.track?.bpm : undefined} />
            ))}
            <div className="board-foot">
              <ReadyLine eventId={setlist.event.id} />
              <p>{t('offline_copy', { date: dateTime(setlist.savedAt, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}</p>
            </div>
          </section>
        </div>
      )}

      <Transport
        playing={player.playing}
        canPlay={!!playable(song)}
        onPlay={play}
        onStop={stop}
        onPrev={() => select((queued ?? index) - 1)}
        onNext={() => select((queued ?? index) + 1)}
        prevDisabled={(queued ?? index) === 0}
        nextDisabled={(queued ?? index) >= songs.length - 1}
      />

      {menu && (
        <StageMenu
          onClose={() => setMenu(false)}
          settings={settings}
          updateSettings={updateSettings}
          online={online}
          song={song}
          onEdit={song ? () => { player.stop(); go(`#/e/${setlist.event.id}/edit/${index}`); } : undefined}
          onRecord={song ? () => { player.stop(); go(`#/e/${setlist.event.id}/record/${index}`); } : undefined}
          onRefresh={onRefresh}
          onSignOut={() => { player.stop(); onSignOut(); }}
          onSongCountIn={song ? setSongCountIn : undefined}
        />
      )}
    </div>
  );
}

function NowPlaying({ song, cur, curIndex, frame, savedTrack, savedBpm, bpmChanged, onBpm, slideBpm }: {
  song?: SetlistSong; cur?: Section; curIndex: number; frame: Frame | null;
  /** The song's track as saved (song?.track may carry this device's tempo); its section tempos key the plate slots. */
  savedTrack?: Track;
  /** The song's saved tempo; bpmChanged: this device plays it at another tempo. */
  savedBpm?: number; bpmChanged?: boolean; onBpm?: (bpm: number | null) => void;
  /** The tempo being set by a slide across the beat plates right now (null: no slide). */
  slideBpm?: number | null;
}) {
  const { t, section, plural } = useI18n();
  const track = song?.track;
  const sections = track?.sections ?? [];

  if (!track) {
    return (
      <>
        <div className="now"><h1 className="small">{t('noTrack')}</h1><div className="where" /></div>
        <div className="next"><p><span className="rest dim">{t('noTrack_sub')}</span></p></div>
      </>
    );
  }

  // A song that changes time or tempo somewhere (an end slow-down alone included) keeps its tempo on the board while playing.
  const changes = hasSectionChanges(track);

  // Stopped: the start section's tempo and meter plates (they change like hymn-board plates when the song or the start
  // section changes). Playing: count-in countdown, then bar x / y of the section; with changes, the tempo above it.
  let where: React.ReactNode;
  let barLine: [string, React.ReactNode] | null = null;
  if (frame?.countIn) barLine = [t('countIn'), 1 - frame.bar]; // 2, 1
  else if (frame && cur && frame.hold) barLine = [t('endless'), frame.barInSection];
  else if (frame && cur) barLine = [t('bar'), <>{frame.barInSection} / {cur.bars}</>];
  else if (frame) barLine = [t('bar'), frame.bar];
  // Also on the board while playing: a tempo that is being slid, or one that differs from the saved tempo.
  const sliding = slideBpm !== null && slideBpm !== undefined;
  const tempoShown = !!barLine && !!frame && (changes || sliding || !!bpmChanged);
  if (barLine && frame && tempoShown) {
    // the tempo of the current beat: it steps once per beat during a gradual change and slides only when a section brings a new one
    const ramp = frame.ramping ? sectionRamp(track, frame.sectionIndex) : null;
    const bpm = sliding ? slideBpm : Math.round(frame.beatBpm);
    where = (
      <>
        <span className="where-tempo">
          {ramp
            ? <small>{t(ramp.faster ? 'st_faster' : 'st_slower')}</small>
            : !sliding && bpmChanged && savedBpm !== undefined && onBpm && Math.round(savedBpm) !== bpm
              ? <button type="button" className="bpm-reset" onClick={() => onBpm(null)} title={t('bpm_reset_title', { bpm: Math.round(savedBpm) })}
                aria-label={t('bpm_reset_title', { bpm: Math.round(savedBpm) })}>{t('bpm_reset', { bpm: Math.round(savedBpm) })}</button>
              : null}
          {/* keyed by the saved tempo of the section: the plate changes through its slot for a new section, not for a slide */}
          <Slot value={String(Math.round(sectionBpm(savedTrack ?? track, frame.sectionIndex)))}>
            <span className={`plate on${ramp ? ' r' : ''}`} aria-label={t('st_tempo_aria', { bpm })}>{bpm}{ramp && <RampMark faster={ramp.faster} />}</span>
          </Slot>
        </span>
        <span className="where-bar"><small>{barLine[0]}</small><span className="num">{barLine[1]}</span></span>
      </>
    );
  } else if (barLine) where = <><small>{barLine[0]}</small><span className="num">{barLine[1]}</span></>;
  else {
    const bpm = Math.round(sectionBpm(track, curIndex)), meter = sectionMeter(track, curIndex);
    const savedKey = savedTrack ? Math.round(sectionBpm(savedTrack, curIndex)) : '';
    where = (
      <>
        <small>
          {sections.length ? formatDuration(durationSeconds(track)) : t('clickOnly')}
          {bpmChanged && savedBpm !== undefined && onBpm && (
            <> · <button type="button" className="bpm-reset" onClick={() => onBpm(null)} title={t('bpm_reset_title', { bpm: Math.round(savedBpm) })}
              aria-label={t('bpm_reset_title', { bpm: Math.round(savedBpm) })}>{t('bpm_reset', { bpm: Math.round(savedBpm) })}</button></>
          )}
        </small>
        <span className="where-plates">
          <Slot value={`${song?.songId}-bpm-${savedKey}`}>
            {onBpm
              ? <BpmPlate key={`${song?.songId}/${song?.arrangementId}`} bpm={bpm} changed={!!bpmChanged} savedBpm={savedBpm} onChange={onBpm} />
              : <span className="plate on">{bpm}</span>}
          </Slot>
          <Slot value={`${song?.songId}-meter-${meter}`}><span className="plate on">{meter}</span></Slot>
        </span>
      </>
    );
  }

  // The next section always reads as one bracketed readout: [ Chorus  in 6 bars ]. Where it brings another tempo or
  // time, only the values that change follow its name as outlined plates: [ Chorus 96 3/4 in 4 bars ].
  let next: React.ReactNode;
  const changePlates = (to: number) => {
    const c = sectionChange(track, curIndex, to);
    if (c.bpm === null && c.meter === null) return null;
    return (
      <span className="cps">
        {c.bpm !== null && <span className="cp" aria-label={t('st_tempo_aria', { bpm: Math.round(c.bpm) })}>{Math.round(c.bpm)}</span>}
        {c.meter !== null && <span className="cp" aria-label={t('st_meter_aria', { meter: c.meter })}>{c.meter}</span>}
      </span>
    );
  };
  const bracket = (name: string, rest: string, plates?: React.ReactNode) => (
    <><span className="br" aria-hidden>[</span><b>{name}</b>{plates}<span className="rest">{rest}</span><span className="br" aria-hidden>]</span></>
  );
  if (frame && cur) {
    const pending = getEnginePending();
    const target = pending ?? (curIndex + 1 < sections.length ? curIndex + 1 : null);
    // bars until the next section starts (during the count-in: the rest of the count-in plus this section)
    const left = frame.countIn ? 1 - frame.bar + cur.bars : cur.bars - frame.barInSection + 1;
    if (pending !== null && sections[pending]) {
      const plates = changePlates(pending);
      next = bracket(section(sections[pending].kind, sections[pending].n), plates ? t('cue_jump_short') : t('cue_jump'), plates);
    } else if (frame.hold) next = bracket(t('endless'), t('endless_hint'));
    else if (target !== null) next = bracket(section(sections[target].kind, sections[target].n), plural('cue_in', left), changePlates(target));
    else {
      const end = sectionRamp(track, curIndex);
      next = bracket(t('end'), plural('cue_in', left), end?.end
        ? <span className="cps"><span className="cp" aria-label={t('st_end_tempo_aria', { bpm: Math.round(end.to) })}>{Math.round(end.to)}</span></span>
        : null);
    }
  } else if (sections.length && cur) {
    const after = sections[curIndex + 1];
    next = <span className="rest dim">{after ? <>{t('then', { name: section(after.kind, after.n) })}{changePlates(curIndex + 1)}</> : t('lastSection')}</span>;
  } else {
    next = <span className="rest dim">{t('noSections')}</span>;
  }

  return (
    <>
      <div className="now">
        <h1><Slot value={`${song?.songId}-${curIndex}`}><span>{cur ? section(cur.kind, cur.n) : t('clickOnly')}</span></Slot></h1>
        <div className={`where${tempoShown ? ' two' : ''}`}>{where}</div>
      </div>
      <div className="next"><p>{next}</p></div>
    </>
  );
}

/**
 * The tempo plate of the shown song: tap it to type a tempo (number pad on phones and tablets) for this service on this
 * device only. Enter or leaving the field applies it, Escape or an empty field cancels. A changed tempo shows in brass.
 */
function BpmPlate({ bpm, changed, savedBpm, onChange }: { bpm: number; changed: boolean; savedBpm?: number; onChange: (bpm: number | null) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const v = Number(text.replace(',', '.'));
    setText(null);
    if (text.trim() !== '' && Number.isFinite(v) && v > 0) onChange(clampBpm(v));
  };
  if (text !== null) {
    return (
      <input className="plate-input num" type="number" inputMode="numeric" pattern="[0-9]*" enterKeyHint="done"
        min={appConfig.limits.minBpm} max={appConfig.limits.maxBpm} value={text} autoFocus
        onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') setText(null); }} aria-label={t('bpm_edit')} />
    );
  }
  const label = changed && savedBpm !== undefined ? t('bpm_changed', { bpm: Math.round(savedBpm) }) : t('bpm_edit');
  return (
    <button type="button" className={`plate on bpm-plate${changed ? ' changed' : ''}`} onClick={() => setText(String(bpm))}
      aria-label={`${bpm} BPM. ${label}`} title={label}>{bpm}</button>
  );
}

function SongRow({ song, index, current, played, queue, onClick, savedBpm }: {
  song: SetlistSong; index: number; current: boolean; played: boolean;
  /** Set while this song waits for the end of the current bar. */
  queue?: { fraction: number };
  onClick: () => void;
  /** Set when this device plays the song at another tempo than this saved one. */
  savedBpm?: number;
}) {
  const { t } = useI18n();
  const tr = song.track;
  const bars = tr ? totalBars(tr) : 0;
  const summary = tr ? changeSummary(tr) : null;
  const changes = summary && ({
    both: 'row_changes_both', meter: 'row_changes_meter', tempo: 'row_changes_tempo', endSlower: 'row_end_slower', endFaster: 'row_end_faster',
  } as const)[summary];
  return (
    <button className={`song-row${current ? ' cur' : ''}${played ? ' played' : ''}${queue ? ' queued' : ''}`} onClick={onClick}
      aria-current={current ? 'true' : undefined} title={queue ? t('queue_cancel') : undefined}>
      <span className="plate n">{index + 1}</span>
      <span className="t">
        {song.title}
        {queue ? (
          <small className="queue-label">{t('queue_bar')}</small>
        ) : (
          <small>
            {tr ? (tr.sections.length ? t('row_sections', { count: tr.sections.length, bars }) : t('row_clickOnly')) : t('row_noTrack')}
            {changes && ` · ${t(changes)}`}
          </small>
        )}
      </span>
      {queue && <span className="qbar" aria-hidden style={{ width: `${queue.fraction * 100}%` }} />}
      <span className={`plate p${tr ? '' : ' missing'}${savedBpm !== undefined ? ' changed' : ''}`}
        title={savedBpm !== undefined ? t('bpm_changed', { bpm: Math.round(savedBpm) }) : undefined}>{tr ? Math.round(tr.bpm) : '–'}</span>
      <span className={`plate p wide${tr ? '' : ' missing'}`}>{tr?.meter ?? '–'}</span>
    </button>
  );
}
