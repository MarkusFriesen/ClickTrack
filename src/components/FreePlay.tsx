'use client';

import { useEffect, useRef, useState } from 'react';
import { clampBpm, METERS, SECTION_KINDS, type ClickLevel, type MeterName, type SectionKind } from '@/lib/track';
import { getEngine, useEngineFrame, usePlayer, usePlayerSettings } from '@/lib/client/usePlayer';
import { getPref, setPref } from '@/lib/client/offline';
import { useTempoSlide } from '@/lib/client/useTempoSlide';
import { useI18n } from '@/lib/i18n';
import { go } from './App';
import { BeatPlates, Transport } from './Stage';
import { AudioLogGroup, LanguageGroup, SettingsGroup, VoiceGroup } from './StageMenu';
import { Segmented, Sheet } from './Sheet';
import { RepeatButton } from './RepeatButton';
import { IconBack, IconEighth, IconMenu, IconMinus, IconPlus } from './Icons';
import { appConfig } from '@/lib/app-config';

/** Click without a song: tempo, meter and section cues by hand. */
export function FreePlay() {
  const { t, section } = useI18n();
  const [settings, updateSettings] = usePlayerSettings();
  const player = usePlayer(settings);
  const frame = useEngineFrame();
  const live = player.playing ? frame : null;
  const [bpm, setBpm] = useState<number>(appConfig.playback.defaultBpm);
  const [meter, setMeter] = useState<MeterName>(appConfig.playback.defaultMeter);
  const [kind, setKind] = useState<SectionKind>('intro');
  const [menu, setMenu] = useState(false);
  const taps = useRef<number[]>([]);

  /** Accent / normal / mute per tick, kept on this device; a new meter starts from the default again. */
  const [clicks, setClicks] = useState<ClickLevel[] | null>(null);
  const changeMeter = (m: MeterName) => { setMeter(m); setClicks(null); };

  useEffect(() => {
    void getPref<{ bpm: number; meter: MeterName; clicks?: ClickLevel[] | null }>('free', { bpm: appConfig.playback.defaultBpm, meter: appConfig.playback.defaultMeter })
      .then((p) => { setBpm(p.bpm); setMeter(p.meter); setClicks(p.clicks ?? null); });
  }, []);
  useEffect(() => {
    void setPref('free', { bpm, meter, clicks });
    getEngine().setFree(bpm, meter);
    getEngine().setClicks(clicks);
  }, [bpm, meter, clicks]);

  const tap = () => {
    const now = performance.now();
    if (taps.current.length && now - taps.current[taps.current.length - 1] > appConfig.recorder.tapResetMs) taps.current = [];
    taps.current.push(now);
    if (taps.current.length > 6) taps.current.shift();
    const n = taps.current.length;
    if (n >= 2) setBpm(clampBpm(60000 / ((taps.current[n - 1] - taps.current[0]) / (n - 1))));
  };

  /** Sliding across the beat plates while the click runs: right is faster, left is slower (see lib/tempo-slide.ts). */
  const slideFrom = useRef(bpm);
  const tempoSlide = useTempoSlide({
    enabled: settings.slideTempo && player.playing,
    begin: () => { slideFrom.current = bpm; return true; },
    change: (delta) => setBpm(clampBpm(slideFrom.current + delta)),
    end: () => undefined,
  });

  const cueOrSet = (k: SectionKind) => {
    if (player.playing) player.cue(k);
    else { setKind(k); getEngine().setFreeKind(k); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menu || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.code === 'Space') { e.preventDefault(); if (player.playing) player.stop(); else void player.play({ track: null, bpm, meter, startIndex: 0, clicks }); }
      else if (/^[0-9]$/.test(e.key)) cueOrSet(SECTION_KINDS[(Number(e.key) + 9) % 10]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const showKind = live ? live.freeKind : kind;
  const cued = live?.freeCued ?? null;

  return (
    <div className="app fixed">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { player.stop(); go('#/'); }} aria-label={t('back')}><IconBack /></button>
        <div className="title"><b>{t('free_title')}</b></div>
        <button className="icon-btn switch-btn" aria-pressed={settings.subdivision} onClick={() => updateSettings({ subdivision: !settings.subdivision })}
          aria-label={t('eighths_short')} title={t('eighths_free_title')}><IconEighth size={22} /></button>
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label={t('menu')}><IconMenu /></button>
      </header>
      <main style={{ flex: 1, width: '100%', maxWidth: 720, margin: '0 auto' }}>
        {/* while the click runs, a sideways slide across the plates changes the tempo (taps still set the accents) */}
        <div className={`slide-zone${settings.slideTempo && player.playing ? ' on' : ''}${tempoSlide.sliding ? ' sliding' : ''}`} {...tempoSlide.handlers}>
          <BeatPlates meter={meter} frame={live} eighths={settings.subdivision} clicks={clicks} onToggle={setClicks} />
        </div>
        <div className="now">
          <h1>{section(showKind)}</h1>
          <div className="where">
            {live?.countIn
              ? <><small>{t('countIn')}</small><span className="num">{1 - live.bar}</span></>
              : <><small>{t('bar')}</small><span className="num">{live ? live.bar : '–'}</span></>}
          </div>
        </div>
        <p className="next">{cued ? <><span className="br">[</span><b>{section(cued)}</b><span>{t('cue_jump')}</span><span className="br">]</span></> : <span>{player.playing ? t('free_cueHint') : t('free_startHint')}</span>}</p>

        <div className="tempo">
          <RepeatButton className="step" onStep={(n) => setBpm((b) => clampBpm(b - n))} label={t('tempo_down')}><IconMinus /></RepeatButton>
          <BpmField bpm={bpm} onChange={setBpm} />
          <RepeatButton className="step" onStep={(n) => setBpm((b) => clampBpm(b + n))} label={t('tempo_up')}><IconPlus /></RepeatButton>
          <button className="btn" onClick={tap} style={{ minHeight: 56 }}>{t('tap')}</button>
        </div>
        <div style={{ padding: '14px var(--gutter) 0' }}>
          <Segmented<MeterName> className="meters" label={t('meter')} value={meter} onChange={changeMeter} options={METERS.map((m) => ({ value: m, label: m }))} />
        </div>
        <div className="cue-grid" role="group" aria-label={t('sections')}>
          {SECTION_KINDS.map((k) => (
            <button key={k} className={`${k === showKind ? 'cur' : ''}${k === cued ? ' cued' : ''}`} onClick={() => cueOrSet(k)}>{section(k)}</button>
          ))}
        </div>
      </main>
      <Transport playing={player.playing} canPlay onPlay={() => void player.play({ track: null, bpm, meter, startIndex: 0, clicks })} onStop={player.stop} />
      {menu && (
        <Sheet title={t('menu')} onClose={() => setMenu(false)} closeLabel={t('close')}>
          <SettingsGroup settings={settings} updateSettings={updateSettings} />
          <VoiceGroup />
          <LanguageGroup />
          <AudioLogGroup />
        </Sheet>
      )}
    </div>
  );
}

/** The tempo number: tap it to type a value (Enter or leaving the field applies it, Escape cancels). */
export function BpmField({ bpm, onChange }: { bpm: number; onChange: (bpm: number) => void }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const commit = () => {
    const v = Number(text.replace(',', '.'));
    if (Number.isFinite(v) && v > 0) onChange(clampBpm(v));
    setEditing(false);
  };
  if (editing) {
    return (
      <label className="bpm num">
        <input className="bpm-input" type="number" inputMode="numeric" min={appConfig.limits.minBpm} max={appConfig.limits.maxBpm} value={text} autoFocus
          onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') setEditing(false); }} aria-label={t('tempo_type')} />
        <small>BPM</small>
      </label>
    );
  }
  return (
    <button type="button" className="bpm num" onClick={() => { setText(String(bpm)); setEditing(true); }} aria-label={t('tempo_type')} title={t('tempo_type')}>
      {bpm}<small>BPM</small>
    </button>
  );
}
