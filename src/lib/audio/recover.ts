// Getting the sound back after the phone took it away.
//
// iOS interrupts a web page's audio whenever another app plays sound, a call comes in, or the app goes to the
// background. Afterwards Web Audio is often silent even though it reports "running" (open WebKit bugs, e.g.
// 263627 and 276016). What is known to help, and what this file provides:
//   1. measure whether the audio clock really kept running while the page was hidden, instead of trusting the
//      reported state (`keptRunning`);
//   2. on the next touch, play a moment of silence through a media element: that re-activates the page's audio
//      output, which a fresh AudioContext alone does not always do (`kickAudioOutput`);
//   3. check shortly after a start that the clock is moving at all (`clockMoved`), so a phone that refuses to
//      start its audio device is reported to the musician instead of leaving a silent "playing" screen.
//
// What does NOT help, and what made the first version of this recovery fail on real iPhones: making a new context
// while anything of the old audio is still around. WebKit remembers that the page's audio session is "active" for
// as long as the page holds a context, a media element or a session type, and while it remembers that it never asks
// the phone for the sound again; only closing the app cleared it. So a rebuild lets go of everything first, in this
// order (`setAudioSessionType('auto')`, `dropKicker`, close the context), and only then makes a new context, the
// way a freshly opened app does. Other things known from WebKit's bug reports and other apps' fixes:
//   - resume() can stay unanswered for ever instead of failing (`withTimeout`);
//   - a context that says 'running' with a clock that stands still often comes back after suspend() and resume();
//   - asking again too quickly after coming back is refused, so each rebuild waits a little longer than the last.

import { appConfig } from '../app-config';

export interface ClockSample {
  /** Date.now(): real time, which also counts while the phone sleeps */
  wallMs: number;
  /** AudioContext.currentTime */
  audio: number;
}

/** Slack for the comparison: the two clocks are read a few ms apart and the audio clock moves in blocks. */
const TOLERANCE_SECONDS = 0.25;

/**
 * True when the audio clock advanced about as far as the wall clock between the two samples and the context
 * says it is running: the sound really went on (a desktop or Android tab in the background). False when the
 * clock stood still or fell behind: the audio was interrupted, whatever state the context reports now.
 */
export function keptRunning(before: ClockSample, now: ClockSample, state: string): boolean {
  if (state !== 'running') return false;
  const wall = (now.wallMs - before.wallMs) / 1000;
  const audio = now.audio - before.audio;
  if (wall <= 0) return true;
  return audio >= wall * 0.9 - TOLERANCE_SECONDS;
}

/** True when the audio clock moved between the two readings (it stands still when the device refused to start). */
export function clockMoved(before: number, now: number): boolean {
  return now > before + 0.001;
}

/** About 0.2 s of silence as a WAV data URI (8 kHz, mono, 8 bit). Built once. */
let silence: string | null = null;
export function silentWavDataUri(): string {
  if (silence) return silence;
  const samples = 1600;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, 'data');
  view.setUint32(40, samples, true);
  bytes.fill(0x80, 44); // 8-bit PCM: 0x80 is silence
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  silence = `data:audio/wav;base64,${btoa(binary)}`;
  return silence;
}

let kicker: HTMLAudioElement | null = null;

/**
 * Plays a moment of silence through a media element. Call it synchronously inside a touch or click handler,
 * before anything is awaited: outside a user gesture the phone ignores it. Does nothing where there is no DOM.
 */
export function kickAudioOutput(): void {
  if (typeof document === 'undefined' || typeof Audio === 'undefined') return;
  try {
    if (!kicker) {
      kicker = new Audio(silentWavDataUri());
      kicker.preload = 'auto';
      kicker.setAttribute('playsinline', '');
      kicker.setAttribute('x-webkit-airplay', 'deny');
      (kicker as HTMLAudioElement & { disableRemotePlayback?: boolean }).disableRemotePlayback = true;
    }
    kicker.currentTime = 0;
    void kicker.play().catch(() => undefined);
  } catch {
    /* a refused kick must never break playback */
  }
}

/** Takes the media element of kickAudioOutput() away again: it counts as audio the page still holds. */
export function dropKicker(): void {
  if (!kicker) return;
  try {
    kicker.pause();
    kicker.removeAttribute('src');
    kicker.load();
  } catch {
    /* nothing to let go of */
  }
  kicker = null;
}

/** iPhone and iPad (which calls itself a Mac): every browser there runs on WebKit. */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iP(hone|ad|od)/.test(navigator.userAgent ?? '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

interface AudioSessionLike {
  type: string;
  state?: string;
}
function audioSession(): AudioSessionLike | null {
  if (typeof navigator === 'undefined') return null;
  return (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession ?? null;
}

/**
 * 'playback': sound like a media app (also with the ringer switch off). 'auto': the page asks for nothing, which is
 * what lets WebKit forget an audio session that went dead. Does nothing where the browser has no such setting.
 */
export function setAudioSessionType(type: 'auto' | 'playback'): void {
  const session = audioSession();
  if (!session) return;
  try {
    session.type = type;
  } catch {
    /* older Safari */
  }
}

/** For the sound log: where the page runs and what the phone says about its audio session. */
export function audioEnvironment(): string {
  if (typeof navigator === 'undefined') return 'no browser';
  const ua = navigator.userAgent ?? '';
  const ios = /OS (\d+[_.]\d+(?:[_.]\d+)?)/.exec(ua)?.[1]?.replace(/_/g, '.');
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches);
  const session = audioSession();
  return [
    isIOS() ? `iOS ${ios ?? '?'}` : 'not iOS',
    standalone ? 'home-screen app' : 'browser tab',
    session ? `session ${session.type}/${session.state ?? '?'}` : 'no audio session setting',
  ].join(', ');
}

/** Rejects when `promise` has not answered after `ms` (iOS can leave resume() unanswered for ever). */
export function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} did not answer within ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** True when the context's clock moves: sound is really being produced, whatever state it reports. */
export async function clockRuns(ctx: AudioContext): Promise<boolean> {
  const first = ctx.currentTime;
  const until = Date.now() + appConfig.playback.audioRecovery.clockCheckMs;
  while (Date.now() < until) {
    await sleep(25);
    if (clockMoved(first, ctx.currentTime)) return true;
  }
  return false;
}

/** A context that says 'running' with a clock that stands still: suspending and resuming it often shakes it loose. */
export async function suspendAndResume(ctx: AudioContext): Promise<void> {
  const { resumeTimeoutMs, nudgeMs } = appConfig.playback.audioRecovery;
  await withTimeout(ctx.suspend(), resumeTimeoutMs, 'suspending the audio output');
  await sleep(nudgeMs);
  await withTimeout(ctx.resume(), resumeTimeoutMs, 'resuming the audio output');
}

/** The audio-clock time of what was heard at a performance.now() time (an event's timeStamp). */
export function heardAt(ctx: AudioContext, perfMs: number): number {
  return ctx.currentTime - (performance.now() - perfMs) / 1000 - (ctx.outputLatency || 0);
}

/** Silences everything scheduled on an output node, without a crackle, and lets go of it. */
export function fadeOut(ctx: AudioContext, out: GainNode): void {
  out.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
  setTimeout(() => out.disconnect(), 60);
}
