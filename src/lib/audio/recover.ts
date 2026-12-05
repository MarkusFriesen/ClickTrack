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
  const ascii = (offset: number, text: string) => { for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i); };
  ascii(0, 'RIFF'); view.setUint32(4, 36 + samples, true); ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  ascii(36, 'data'); view.setUint32(40, samples, true);
  bytes.fill(0x80, 44);                       // 8-bit PCM: 0x80 is silence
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
  } catch { /* a refused kick must never break playback */ }
}
