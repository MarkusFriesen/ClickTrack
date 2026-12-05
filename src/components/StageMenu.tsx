'use client';

import { useEffect, useRef, useState } from 'react';
import type { SetlistSong } from '@/lib/types';
import type { CountIn } from '@/lib/audio/engine';
import { VOICE_WORDS } from '@/lib/audio/voices';
import { getEngine, type PlayerSettings } from '@/lib/client/usePlayer';
import { useI18n, type Lang } from '@/lib/i18n';
import { go } from './App';
import { Segmented, Sheet, Toggle } from './Sheet';
import { IconEdit, IconList, IconMetronome, IconRecord, IconRefresh, IconSignOut, IconVoice } from './Icons';

/** Player settings of this device. The 8th-note switch is the ♪ button in the top bar (stage and free play). */
export function SettingsGroup({ settings, updateSettings, forAllSongs = false }: {
  settings: PlayerSettings; updateSettings: (p: Partial<PlayerSettings>) => void;
  /** On the stage the count-in here is the standard for all songs (each song can have its own). */
  forAllSongs?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="group">
      <span className="group-label">{forAllSongs ? t('countIn_all') : t('countIn')}</span>
      <Segmented<CountIn> label={t('countIn')} value={settings.countIn} onChange={(v) => updateSettings({ countIn: v })}
        options={[{ value: 0, label: t('off') }, { value: 1, label: t('oneBar') }, { value: 2, label: t('twoBars') }]} />
      <p className="hint">{t('countIn_hint')}</p>
      <Toggle label={t('voice')} checked={settings.voice} onChange={(v) => updateSettings({ voice: v })} />
      <Toggle label={t('cues')} checked={settings.cues} onChange={(v) => updateSettings({ cues: v })} />
      {!settings.cues && <p className="hint">{t('cues_hint')}</p>}
      <Toggle label={t('slideTempo')} checked={settings.slideTempo} onChange={(v) => updateSettings({ slideTempo: v })} />
      <p className="hint">{t(forAllSongs ? 'slideTempo_hint' : 'slideTempo_hint_free')}</p>
    </div>
  );
}

export function VoiceGroup() {
  const { t, plural } = useI18n();
  const [own, setOwn] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { void getEngine().voices.ownWords().then(setOwn); }, []);

  const load = async (files: File[]) => {
    const engine = getEngine();
    await engine.unlock().catch(() => undefined);
    await engine.voices.ready();
    const { added, skipped } = await engine.voices.addRecordings(files);
    setOwn(await engine.voices.ownWords());
    setNote([added.length ? plural('voices_added', added.length) : '', skipped.length ? t('voices_skipped', { files: skipped.join(', ') }) : ''].filter(Boolean).join(' '));
  };

  return (
    <div className="group">
      <span className="group-label">{t('voices')}</span>
      <p className="hint">{own && own.length ? t('voices_own', { count: own.length, total: VOICE_WORDS.length }) : t('voices_builtin')}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn small" onClick={() => input.current?.click()}><IconVoice size={20} />{t('voices_load')}</button>
        {own && own.length > 0 && (
          <button className="btn small quiet" onClick={async () => { await getEngine().voices.removeRecordings(); setOwn([]); setNote(null); }}>{t('voices_reset')}</button>
        )}
      </div>
      <input ref={input} type="file" accept="audio/*" multiple hidden onChange={(e) => { void load([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {note && <p className="hint" role="status">{note}</p>}
      <p className="hint">{t('voices_hint')}</p>
    </div>
  );
}

/**
 * What the audio output reported lately (see ClickEngine.audioLog). For the day a phone stays silent after another
 * app had the sound: the lines say what the phone answered, which no one can see from outside.
 */
export function AudioLogGroup() {
  const { t } = useI18n();
  const [lines, setLines] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const text = getEngine().audioLog().join('\n');
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setLines(getEngine().audioLog()); }
  };
  return (
    <div className="group">
      <span className="group-label">{t('audio_log')}</span>
      <p className="hint">{t('audio_log_hint')}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn small" onClick={() => { setLines(getEngine().audioLog()); setCopied(false); }}>{t(lines ? 'audio_log_refresh' : 'audio_log_show')}</button>
        <button className="btn small quiet" onClick={() => void copy()}>{t('audio_log_copy')}</button>
      </div>
      {copied && <p className="hint" role="status">{t('audio_log_copied')}</p>}
      {lines && <pre className="audio-log" tabIndex={0}>{lines.join('\n')}</pre>}
    </div>
  );
}

export function LanguageGroup() {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="group">
      <span className="group-label">{t('language')}</span>
      <Segmented<Lang> label={t('language')} value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'de', label: 'Deutsch' }]} />
    </div>
  );
}

/** Count-in of one song: its own value, or "Standard" (the menu setting for all songs). Saved for the song. */
export function SongCountIn({ value, fallback, onChange }: { value: CountIn | null; fallback: CountIn; onChange: (v: CountIn | null) => void }) {
  const { t } = useI18n();
  const name = (v: CountIn) => (v === 0 ? t('off') : v === 1 ? t('oneBar') : t('twoBars'));
  return (
    <Segmented<'std' | CountIn> label={t('countIn_song')} value={value ?? 'std'} onChange={(v) => onChange(v === 'std' ? null : v)}
      options={[{ value: 'std', label: t('countIn_default', { name: name(fallback) }) }, { value: 0, label: t('off') }, { value: 1, label: t('oneBar') }, { value: 2, label: t('twoBars') }]} />
  );
}

export function StageMenu({ onClose, settings, updateSettings, online, song, onEdit, onRecord, onRefresh, onSignOut, onSongCountIn }: {
  onClose: () => void;
  settings: PlayerSettings;
  updateSettings: (p: Partial<PlayerSettings>) => void;
  online: boolean;
  song?: SetlistSong;
  onEdit?: () => void;
  /** Opens the recorder for the current song (works offline). */
  onRecord?: () => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
  /** Sets the current song's own count-in (null = Standard). */
  onSongCountIn?: (v: CountIn | null) => void;
}) {
  const { t } = useI18n();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <Sheet title={t('menu')} onClose={onClose} closeLabel={t('close')}>
      {song && onSongCountIn && (
        <div className="group">
          <span className="group-label">{t('countIn_song_title', { title: song.title })}</span>
          <SongCountIn value={song.countIn} fallback={settings.countIn} onChange={onSongCountIn} />
          <p className="hint">{t('countIn_song_hint')}</p>
        </div>
      )}
      <SettingsGroup settings={settings} updateSettings={updateSettings} forAllSongs />
      <div className="group">
        {onEdit && (
          <button className="menu-item" onClick={onEdit} disabled={!online}>
            <IconEdit />{t('editTrack', { title: song?.title ?? '' })}
          </button>
        )}
        {onRecord && (
          <button className="menu-item" onClick={onRecord}>
            <IconRecord />{t('recordTrack', { title: song?.title ?? '' })}
          </button>
        )}
        <button className="menu-item" disabled={!online || refreshing} onClick={async () => { setRefreshing(true); await onRefresh(); setRefreshing(false); onClose(); }}>
          <IconRefresh />{refreshing ? t('busy') : t('refresh')}
        </button>
        {!online && <p className="hint">{t('needsNetwork')}</p>}
        <button className="menu-item" onClick={() => go('#/')}><IconList />{t('otherEvent')}</button>
        <button className="menu-item" onClick={() => go('#/free')}><IconMetronome />{t('free_title')}</button>
      </div>
      <VoiceGroup />
      <LanguageGroup />
      <AudioLogGroup />
      <div className="group">
        <button className="menu-item danger" onClick={onSignOut} disabled={!online}><IconSignOut />{t('signOut')}</button>
      </div>
    </Sheet>
  );
}
