// Gets the phone's sound and keeps it: makes the audio context, notices when the phone takes it away, and rebuilds
// it by itself when a start stays silent. What is played on it is not its business.

import { appConfig } from '../app-config';
import { AudioLog } from './audio-log';
import {
  audioEnvironment,
  clockRuns,
  dropKicker,
  isIOS,
  keptRunning,
  kickAudioOutput,
  setAudioSessionType,
  sleep,
  suspendAndResume,
  withTimeout,
  type ClockSample,
} from './recover';
import type { AudioOutputHost, AudioStatus } from './types';

/** A click that is running may only be hiccuping (headphones plugged in): it gets this long before it is called off. */
const HICCUP_MS = 500;

const recovery = appConfig.playback.audioRecovery;
const errorText = (err: unknown) => (err instanceof Error ? `${err.name}: ${err.message}` : String(err));

export class AudioOutput {
  readonly log = new AudioLog();
  status: AudioStatus = 'ok';
  /**
   * Starts in a row that ended without sound ('blocked'); the notice offers more drastic help as it grows. Back to 0
   * only when a start is known to make sound (its clock moves), not when it merely began.
   */
  blockedInARow = 0;

  private ctx: AudioContext | null = null;
  /** Bumped by every start and stop; an async start that finds it changed has been cancelled. */
  private run = 0;
  /**
   * The context was interrupted: on iOS whenever the app goes to the background (also a call, Siri, the lock
   * screen). WebKit often hands such a context back silent for good, even when it reports 'running' again and
   * resume() succeeds, so it is not trusted any more: the next unlock() or start while stopped replaces it.
   */
  private stale = false;
  /** Date.now() when the context was made (see refresh). */
  private madeAt = 0;
  private watching = false;
  /** Clock readings from the moment the page went to the background (see onVisibility). */
  private hiddenAt: ClockSample | null = null;
  private troubleTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * A start is bringing the sound up (possibly rebuilding it): touches elsewhere must not replace the context under
   * it.
   */
  private bringing = 0;
  private readonly listeners = new Set<(status: AudioStatus) => void>();

  constructor(private readonly host: AudioOutputHost) {}

  get context(): AudioContext | null {
    return this.ctx;
  }

  // ---- starts that can be cancelled --------------------------------------------

  /** A new start or stop: cancels every start before it. Returns the token to check with isCurrent. */
  nextRun(): number {
    return ++this.run;
  }
  isCurrent(token: number): boolean {
    return token === this.run;
  }

  // ---- status ------------------------------------------------------------------

  /** Tells the screen when the sound was interrupted, could not be started, or is fine again. */
  onStatus(listener: (status: AudioStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setStatus(status: AudioStatus): void {
    if (status === this.status) return;
    this.status = status;
    if (status === 'blocked') this.blockedInARow++;
    for (const l of this.listeners) l(status);
  }

  // ---- the context ---------------------------------------------------------------

  /** Creates and unlocks the audio context. Must run inside a user gesture on iOS. */
  async unlock(): Promise<AudioContext> {
    // The sound is being brought (back) to life: first use, or after the phone took it away. Everything up to the
    // resume() call has to happen right here, before anything is awaited, to count as part of the touch.
    this.renew();
    const ctx = this.ctx ?? this.createContext();
    if (ctx.state !== 'running') {
      // a context that renew() replaced while this call was waiting may refuse: the caller gets the new one
      try {
        await ctx.resume();
      } catch (err) {
        if (ctx === this.ctx) throw err;
      }
    }
    return this.ctx ?? ctx;
  }

  private createContext(): AudioContext {
    // iOS: play through the ringer switch like a media app. Set anew for every context: a rebuild takes it back first.
    setAudioSessionType('playback');
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.stale = false;
    this.madeAt = Date.now();
    const device = `${ctx.sampleRate} Hz, up to ${ctx.destination.maxChannelCount} channels`;
    this.log.note(`new audio output (${ctx.state}; ${device}; ${audioEnvironment()})`);
    ctx.addEventListener('statechange', () => this.onStateChange(ctx));
    this.host.attach(ctx);
    if (!this.watching && typeof document !== 'undefined') {
      this.watching = true;
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('pageshow', this.onVisibility);
    }
    return ctx;
  }

  /** Any state but 'running' is an interruption (the app suspends a context only to shake it loose, see shakeLoose). */
  private onStateChange(ctx: AudioContext): void {
    if (ctx === this.ctx) this.log.note(`audio output: ${ctx.state}`);
    if (ctx !== this.ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    this.stale = true;
    if (!this.host.isPlaying() || this.troubleTimer) return;
    this.troubleTimer = setTimeout(() => {
      this.troubleTimer = null;
      if (ctx === this.ctx && ctx.state !== 'running') this.interrupted();
    }, HICCUP_MS);
  }

  private onVisibility = (): void => {
    if (!this.ctx) return;
    if (document.hidden) this.onHidden(this.ctx);
    else this.onShown(this.ctx);
  };

  private onHidden(ctx: AudioContext): void {
    // Date.now(), not performance.now(): it also counts the time the phone was asleep
    this.hiddenAt = { wallMs: Date.now(), audio: ctx.currentTime };
    const doing = this.host.isPlaying() ? 'click running' : 'stopped';
    this.log.note(`app hidden (${doing}, audio output ${ctx.state})`);
    // iOS, nothing playing: let go of the sound completely while the app is away, as a closed app would. What
    // comes back from the background is not to be trusted there, and holding on to it is what keeps it dead.
    if (isIOS() && !this.inUse()) {
      this.stale = true;
      this.renew();
    }
  }

  private onShown(ctx: AudioContext): void {
    const before = this.hiddenAt;
    this.hiddenAt = null;
    // Measured, not believed: did the audio clock keep pace while the page was away? (A desktop or Android tab in
    // the background does; iOS stops it, and so does any app that takes the sound.)
    const now = { wallMs: Date.now(), audio: ctx.currentTime };
    const kept = before ? keptRunning(before, now, ctx.state) : ctx.state === 'running';
    this.log.note(`app back (audio output ${ctx.state}, ${kept ? 'kept running' : 'did not keep running'})`);
    // iOS can hand the context back 'running' and silent with nothing to tell: there it is never trusted again.
    if (kept && !isIOS()) return;
    this.stale = true;
    // A click that did not really keep running is out of step with the band at best and silent at worst: stop it
    // and say so. The next start builds the audio output anew, inside the touch that asks for it.
    if (!kept) this.interrupted();
    if (isIOS()) this.renew();
  }

  /** The sound was taken away while the click ran: stop, and tell the screen why. */
  private interrupted(): void {
    if (!this.host.isPlaying()) return;
    this.log.note('the sound was taken away while the click ran: stopped');
    this.host.lost();
    this.setStatus('interrupted');
  }

  /** A click runs on this output, or a start is bringing it up: it must not be replaced now. */
  private inUse(): boolean {
    return this.host.isPlaying() || this.bringing > 0;
  }

  /**
   * Replaces a context that was interrupted (see `stale`) while nothing plays. The decoded voices carry over.
   * Cancels a start that is still waiting on the old context. Left alone while a start is bringing the sound up:
   * that start decides for itself when to rebuild.
   */
  renew(): void {
    if (!this.ctx || !this.stale || this.inUse()) return;
    this.release();
    this.run++;
  }

  /**
   * iPhone: a Play gets a new audio output unless the one there was made just now (by the same touch). WebKit sets a
   * context's output up for the sample rate and channels of the device in use at that moment and never adapts it. After
   * something is plugged in (USB-C) the old context plays on, reports nothing, and can sound scratchy. The page cannot
   * see that the output changed, so it does not try to guess.
   */
  refresh(): void {
    if (!isIOS() || !this.ctx || this.inUse()) return;
    if (Date.now() - this.madeAt > recovery.freshForMs) this.stale = true;
  }

  /**
   * Lets go of the audio output; the next unlock() makes a new one. On iOS everything that holds the phone's audio
   * goes first and at once, in this order (see recover.ts): the session type, the media element, the context.
   */
  private release(): void {
    const old = this.ctx;
    this.ctx = null;
    this.stale = false;
    const close = () => {
      void old?.close().catch(() => undefined);
    };
    if (isIOS()) {
      setAudioSessionType('auto');
      dropKicker();
      close();
    } else if (old) {
      setTimeout(close, 100); // after the fade-out of a stop() that came just before
    }
    if (old) this.log.note('audio output released');
  }

  // ---- getting the sound ------------------------------------------------------------

  /**
   * A running audio output, or null (the start was cancelled, or the phone will not give the sound: 'blocked').
   *
   * Round 0 is the ordinary case: resume what is there or make a new context, at once. When the phone refuses or
   * does not answer, the app does what closing and reopening it would do, by itself: it lets go of all its audio,
   * waits a moment and builds the output again, more patiently each round (audioRecovery.rebuildPausesMs), and
   * checks that the clock of what it got really moves. `verify` asks for that check in round 0 too.
   */
  async bringUp(token: number, verify: boolean): Promise<AudioContext | null> {
    this.bringing++;
    try {
      for (let round = 0; round <= recovery.rebuildPausesMs.length; round++) {
        if (round > 0 && !(await this.prepareRebuild(token, round))) return null;
        const ctx = await this.tryRound(token, round, verify);
        if (!this.isCurrent(token)) return null;
        if (ctx) return ctx;
      }
      // Not trusted again: the next Play starts over with a fresh one, inside its own touch.
      this.stale = true;
      this.log.note('no sound: the phone does not give the audio output');
      this.setStatus('blocked');
      return null;
    } finally {
      this.bringing--;
    }
  }

  /** Lets go of everything and waits. False when the start was cancelled meanwhile. */
  private async prepareRebuild(token: number, round: number): Promise<boolean> {
    this.setStatus('recovering');
    this.release();
    await sleep(recovery.rebuildPausesMs[round - 1]);
    if (!this.isCurrent(token)) return false;
    // last resort from the second rebuild on: also wake the phone's media output
    if (round > 1 && isIOS()) kickAudioOutput();
    return true;
  }

  /** One attempt: the context when it runs (from the first rebuild on, or with `verify`, when its clock moves). */
  private async tryRound(token: number, round: number, verify: boolean): Promise<AudioContext | null> {
    try {
      const ctx = await withTimeout(this.unlock(), recovery.resumeTimeoutMs, 'starting the audio output');
      if (!this.isCurrent(token)) return null;
      if (round === 0 && !verify) return ctx;
      if ((await clockRuns(ctx)) || (await this.shakeLoose(ctx))) {
        if (!this.isCurrent(token)) return null;
        this.stale = false;
        this.log.note(`the sound is back (${round === 0 ? 'same audio output' : `rebuild ${round}`})`);
        return ctx;
      }
      const what = round === 0 ? 'audio output' : `rebuild ${round}`;
      this.log.note(`${what}: says ${ctx.state}, but its clock stands still`);
    } catch (err) {
      this.log.note(`${round === 0 ? 'start' : `rebuild ${round}`} refused: ${errorText(err)}`);
    }
    return null;
  }

  private async shakeLoose(ctx: AudioContext): Promise<boolean> {
    try {
      await suspendAndResume(ctx);
      return await clockRuns(ctx);
    } catch (err) {
      this.log.note(`suspend and resume did not help: ${errorText(err)}`);
      return false;
    }
  }
}
