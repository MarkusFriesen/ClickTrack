'use client';

// React glue around the click engine: one engine per page, wake lock while playing,
// frame updates throttled to what the beat display needs.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ClickEngine } from '@/lib/audio/engine';
import type { AudioStatus, CountIn, Frame, PlayOptions } from '@/lib/audio/types';
import { isIOS } from '@/lib/audio/recover';
import type { ClickLevel, MeterName, SectionKind, Track } from '@/lib/track';
import { getPref, setPref } from './offline';
import { appConfig } from '@/lib/app-config';

let engine: ClickEngine | null = null;
export const getEngine = () => (engine ??= new ClickEngine());
/** The section cued to play next (a tapped section), and the last frame, read outside a frame update. */
export const enginePending = () => getEngine().pending;
export const engineFrame = () => getEngine().lastFrame;

export interface PlayerSettings {
  countIn: CountIn;
  subdivision: boolean;
  voice: boolean;
  /** Spoken section cues in every song. */
  cues: boolean;
  /** Sliding across the beat plates changes the tempo of the playing song. */
  slideTempo: boolean;
}
const DEFAULT_SETTINGS: PlayerSettings = { ...appConfig.playback.playerDefaults };

/** Keeps the screen on while `active` (re-acquired when the page becomes visible again). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) await lock.release();
      } catch {
        /* low battery mode or not allowed: playback still works */
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && (!lock || lock.released)) void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}

export function usePlayerSettings() {
  const [settings, setSettings] = useState<PlayerSettings>(DEFAULT_SETTINGS);
  useEffect(() => {
    void getPref('player', DEFAULT_SETTINGS).then((s) => setSettings({ ...DEFAULT_SETTINGS, ...s }));
  }, []);
  const update = useCallback((patch: Partial<PlayerSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void setPref('player', next);
      const { voice, cues, subdivision } = next;
      getEngine().setOptions({ voice, cues, subdivision });
      return next;
    });
  }, []);
  return [settings, update] as const;
}

// The latest scheduled frame that has become audible (null while stopped), kept in module state.
let currentFrame: Frame | null = null;
const frameListeners = new Set<() => void>();
let wired = false;
function wire() {
  if (wired) return;
  wired = true;
  getEngine().subscribe((f) => {
    currentFrame = f;
    frameListeners.forEach((l) => l());
  });
}

/** 'interrupted' / 'blocked' while the phone has taken or refuses the sound (see AudioNotice); 'ok' otherwise. */
export function useAudioStatus(): AudioStatus {
  return useSyncExternalStore(
    (l) => getEngine().output.onStatus(l),
    () => getEngine().output.status,
    () => 'ok' as AudioStatus,
  );
}

export function useEngineFrame(): Frame | null {
  return useSyncExternalStore(
    (cb) => {
      wire();
      frameListeners.add(cb);
      return () => {
        frameListeners.delete(cb);
      };
    },
    () => currentFrame,
    () => null,
  );
}

export interface PlayRequest {
  track: Track | null;
  bpm: number;
  meter: MeterName;
  startIndex: number;
  hold?: boolean;
  /** The song's 8th-note setting; free play uses the menu setting. */
  eighths?: boolean;
  /** Accent / normal / mute per 8th-note tick (see clickLevels); null or left out = first accented. */
  clicks?: ClickLevel[] | null;
  /** The song's own count-in; otherwise the menu setting. */
  countIn?: CountIn;
  /** Spoken section cues; otherwise the menu setting (the recorder turns them off). */
  cues?: boolean;
  /** Recording: performance.now() time of the downbeat of bar 1 (see PlayOptions.startAt). */
  startAt?: number;
}

/** What the engine plays for a request: the song's own values, the menu settings for the rest. */
function playOptions(req: PlayRequest, settings: PlayerSettings): PlayOptions {
  return {
    ...req,
    countIn: req.countIn ?? settings.countIn,
    subdivision: req.eighths ?? settings.subdivision,
    voice: settings.voice,
    cues: req.cues ?? settings.cues,
  };
}

export function usePlayer(settings: PlayerSettings, onEnded?: () => void) {
  const [playing, setPlaying] = useState(false);
  const endedRef = useRef(onEnded);
  useEffect(() => {
    endedRef.current = onEnded;
  }, [onEnded]);
  useWakeLock(playing);

  useEffect(() => {
    const e = getEngine();
    e.onEnded = () => {
      setPlaying(false);
      endedRef.current?.();
    };
    // the engine stopped the click itself because the phone took the sound away: show Play again
    // ('recovering': the engine is getting the sound back by itself and then starts; the button stays as it is.
    // 'ok' again: it did, or the notice was dismissed, so show what the engine is really doing.)
    const offAudio = e.output.onStatus((status) => {
      if (status === 'ok') setPlaying(e.playing);
      else if (status !== 'recovering') setPlaying(false);
    });
    return () => {
      offAudio();
      e.onEnded = null;
      // Leaving the screen by any route (menu, browser or Android back) must not leave the click running without
      // a Stop button. Only a screen change unmounts this hook (switching song or endless mode does not), and it
      // is a no-op when nothing plays (React StrictMode runs this cleanup once on mount in development).
      e.stop(false);
    };
  }, []);

  const play = useCallback(
    async (req: PlayRequest) => {
      const e = getEngine();
      const started = await e.start(playOptions(req, settings));
      if (started) setPlaying(true); // a Stop (or a newer Play) during a slow start cancelled this one
    },
    [settings],
  );

  const stop = useCallback(() => {
    const e = getEngine();
    e.onEnded = null; // a manual stop is not "the song ended"
    e.stop();
    e.onEnded = () => {
      setPlaying(false);
      endedRef.current?.();
    };
    setPlaying(false);
  }, []);

  /** While playing: req takes over on the next bar line (null cancels); onSwitched runs when it does. */
  const switchAtBarEnd = useCallback(
    (req: PlayRequest | null, onSwitched?: () => void) => {
      const e = getEngine();
      e.onSwitched = onSwitched ?? null;
      e.switchAtBarEnd(req ? playOptions(req, settings) : null);
    },
    [settings],
  );

  const jumpTo = useCallback((i: number) => getEngine().jumpTo(i), []);
  const cue = useCallback((kind: SectionKind) => getEngine().cue(kind), []);

  // Unlock audio on a touch anywhere, so Play starts without delay on iOS. Every touch, not only the first: iOS
  // interrupts the audio whenever the app goes to the background, and only a touch can bring it back (the engine
  // resumes a running click, or replaces the interrupted context while stopped). Cheap when audio is fine.
  useEffect(() => {
    const unlock = () => {
      void getEngine()
        .unlock()
        .then(() => getEngine().voices.ready())
        .catch(() => undefined);
    };
    // iOS counts the click, not the touch going down: asking there is not honoured, and a request left hanging from
    // it gets in the way of the one the click makes. Elsewhere the touch going down gives a head start.
    if (!isIOS()) window.addEventListener('pointerdown', unlock);
    window.addEventListener('click', unlock, true);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('click', unlock, true);
    };
  }, []);

  return { playing, play, stop, switchAtBarEnd, jumpTo, cue };
}
