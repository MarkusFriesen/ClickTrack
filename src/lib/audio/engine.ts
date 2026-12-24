// Click-track engine: Web Audio look-ahead scheduler on a grid of 8th-note ticks.
// Audio is scheduled ahead on the audio clock; the UI only reads a queue of what was scheduled,
// so rendering can never disturb the timing.

import {
  CUE_LEAD_BARS, clickLevels, countInBars, countWord, parseMeter, pulseGrid, rampTempo, sectionBpm, sectionClicks, sectionMeter, sectionRamp,
  tickSeconds, type ClickLevel, type Meter, type MeterName, type RampInfo, type SectionKind, type Track,
} from '../track';
import { appConfig } from '../app-config';
import { VoiceBank } from './voices';
import { ClickSounds } from './clicks';
import {
  audioEnvironment, clockMoved, dropKicker, isIOS, keptRunning, kickAudioOutput, setAudioSessionType, sleep, withTimeout, type ClockSample,
} from './recover';

/**
 * 'interrupted': the phone took the sound away while the click ran (another app played, a call, the background);
 * the click was stopped. 'recovering': a start got no sound and the app is rebuilding the audio output by itself; the
 * click starts when that succeeds. 'blocked': it did not succeed, the phone will not give the sound. 'ok': a start
 * produced running audio.
 */
export type AudioStatus = 'ok' | 'recovering' | 'interrupted' | 'blocked';

export type CountIn = 0 | 1 | 2;

export interface PlayOptions {
  /** null = free play (no song; sections are cued by hand). */
  track: Track | null;
  /** Used in free play; a track brings its own. */
  bpm: number;
  meter: MeterName;
  countIn: CountIn;
  subdivision: boolean;
  /** Level of every 8th-note tick (accent / normal / mute, see clickLevels); null = the default, first accented. */
  clicks?: ClickLevel[] | null;
  voice: boolean;
  /** Spoken section cues (default on); the count-in is governed by voice alone. */
  cues?: boolean;
  /** Section index to start from. */
  startIndex: number;
  /** Endless click: stay in the current section, no cues, no end (until a section is tapped). */
  hold?: boolean;
  /**
   * Recording: performance.now() time of a tap on the downbeat of bar 1 of music that is already playing. The click
   * joins in step with it on the next tick it can still schedule (no count-in); bar 1 is the moment of the tap.
   */
  startAt?: number;
}

export interface Frame {
  /** Tick inside the bar (8th notes). */
  tick: number;
  beat: number;
  meter: Meter;
  /** <= 0 during the count-in. */
  bar: number;
  countIn: boolean;
  /** Song mode: section index and 1-based bar inside it. */
  sectionIndex: number;
  barInSection: number;
  /** Song mode: the section an automatic or manual cue announced; free play: the cued kind. */
  cuedIndex: number | null;
  /** Free play: the section kind currently playing / cued. */
  freeKind: SectionKind;
  freeCued: SectionKind | null;
  /** Tempo this tick plays at, in the unit of `meter` (the section's own tempo, moving during a gradual change). */
  bpm: number;
  /** Tempo at the first tick of the current beat plate: steps once per beat during a gradual change (for the tempo plate). */
  beatBpm: number;
  /** Song mode: a gradual change is running (the tempo moves on every tick; see sectionRamp for where it heads). */
  ramping: boolean;
  /** Song mode: endless click, the arrangement is paused. */
  hold: boolean;
  /** Even clicks per bar and their spacing in ticks (depends on the 8th-note setting, see pulseGrid). */
  pulses: number;
  ticksPerPulse: number;
}

type Listener = (frame: Frame | null) => void;

/** Seconds of audio scheduled ahead. Covers the longest spoken lead-in (a soft consonant before the beat). */
const LOOKAHEAD_VISIBLE = 0.3;
/** Hidden pages get throttled timers: schedule further ahead so the click does not stutter. */
const LOOKAHEAD_HIDDEN = 1.6;
const TIMER_MS = 25;
/** A click that joins music already playing (startAt) is scheduled at least this far ahead. */
const JOIN_MARGIN = 0.05;

// A worker timer keeps ticking at ~25 ms when the main thread's timers are throttled.
const WORKER_SOURCE = `let id=null;onmessage=e=>{if(e.data==='start'){clearInterval(id);id=setInterval(()=>postMessage(0),${TIMER_MS});}else{clearInterval(id);id=null;}}`;

/** The sound log keeps this many lines (see ClickEngine.audioLog). */
const AUDIO_LOG_LINES = 80;

const errorText = (err: unknown) => (err instanceof Error ? `${err.name}: ${err.message}` : String(err));

export class ClickEngine {
  readonly voices = new VoiceBank();
  private readonly clicks = new ClickSounds();
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private worker: Worker | null = null;
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  private raf = 0;
  /** Bumped by every start() and stop(); an async start that finds it changed has been cancelled. */
  private run = 0;
  /**
   * The context was interrupted: on iOS whenever the app goes to the background (also a call, Siri, the lock
   * screen). WebKit often hands such a context back silent for good, even when it reports 'running' again and
   * resume() succeeds, so it is not trusted any more: the next unlock() or start() while stopped replaces it.
   */
  private stale = false;
  /** Date.now() when the context was made (see refreshOutput). */
  private madeAt = 0;
  private watching = false;
  /** Clock readings from the moment the page went to the background (see onVisibility). */
  private hiddenAt: ClockSample | null = null;
  private troubleTimer: ReturnType<typeof setTimeout> | null = null;
  private audioListeners = new Set<(status: AudioStatus) => void>();
  audioStatus: AudioStatus = 'ok';
  /**
   * Starts in a row that ended without sound ('blocked'); the notice offers more drastic help as it grows. Back to 0
   * only when a start is known to make sound (its clock moves), not when it merely began.
   */
  blockedInARow = 0;
  /** A start is bringing the sound up (possibly rebuilding it): touches elsewhere must not replace the context under it. */
  private bringing = 0;
  private logLines: string[] = [];

  private opts: PlayOptions | null = null;
  private meter: Meter = parseMeter('4/4');
  private bpm = 90;
  private tickInBar = 0;
  private barNumber = 0;
  /** Bar number of the first count-in bar (1 when there is none). */
  private countInStart = 1;
  private nextTickTime = 0;
  private ended = false;
  // song mode
  private songPos = 0;
  private barInSection = 0;
  private pendingIndex: number | null = null;
  private autoCued: number | null = null;
  private hold = false;
  /**
   * The gradual change running in the current section, from its first bar line on. Dropped (the tempo then stays
   * where it is) when the endless click is switched on or a jump is asked for; a new section starts at its own tempo.
   */
  private ramp: RampInfo | null = null;
  /** How much faster (> 1) or slower (< 1) than it was started the click plays right now (see setTempoScale). */
  private tempoScale = 1;
  /** Tempo at the first tick of the current beat plate (Frame.beatBpm). */
  private beatBpm = 90;
  // free play
  private freeKind: SectionKind = 'intro';
  private freeCued: SectionKind | null = null;
  /** Bars left until an announced manual cue takes effect. */
  private cueBars = 0;
  private queue: (Frame & { time: number })[] = [];
  private last: Frame | null = null;
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  /** Song queued to take over on the next bar line (see switchAtBarEnd). */
  private nextSong: PlayOptions | null = null;
  private switchTimer: ReturnType<typeof setTimeout> | null = null;
  /** The latest scheduled bar line: its audio time and bar number (for barPositionAt). */
  private barLineTime = 0;
  private barLineNumber = 1;

  playing = false;
  onEnded: (() => void) | null = null;
  /** Called when a queued song took over (at the moment its first tick is heard). */
  onSwitched: (() => void) | null = null;

  /** Creates and unlocks the audio context. Must run inside a user gesture on iOS. */
  async unlock(): Promise<AudioContext> {
    // The sound is being brought (back) to life: first use, or after the phone took it away. Everything up to the
    // resume() call has to happen right here, before anything is awaited, to count as part of the touch.
    this.renew();
    const ctx = this.ctx ?? this.createContext();
    if (ctx.state !== 'running') {
      // a context that renew() replaced while this call was waiting may refuse: the caller gets the new one
      try { await ctx.resume(); } catch (err) { if (ctx === this.ctx) throw err; }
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
    this.note(`new audio output (${ctx.state}; ${ctx.sampleRate} Hz, up to ${ctx.destination.maxChannelCount} channels; ${audioEnvironment()})`);
    // Any state but 'running' after this is an interruption (the app suspends a context only to shake it loose, see shakeLoose).
    ctx.addEventListener('statechange', () => {
      if (ctx === this.ctx) this.note(`audio output: ${ctx.state}`);
      if (ctx !== this.ctx || ctx.state === 'running' || ctx.state === 'closed') return;
      this.stale = true;
      // A click that is running may only be hiccuping (headphones plugged in): give it a moment, then call it off.
      if (this.playing && !this.troubleTimer) {
        this.troubleTimer = setTimeout(() => {
          this.troubleTimer = null;
          if (ctx === this.ctx && ctx.state !== 'running') this.interrupted();
        }, 500);
      }
    });
    this.voices.attach(ctx);
    this.clicks.attach(ctx);
    if (!this.watching && typeof document !== 'undefined') {
      this.watching = true;
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('pageshow', this.onVisibility);
    }
    return ctx;
  }

  private onVisibility = (): void => {
    const ctx = this.ctx;
    if (!ctx) return;
    if (document.hidden) {
      // Date.now(), not performance.now(): it also counts the time the phone was asleep
      this.hiddenAt = { wallMs: Date.now(), audio: ctx.currentTime };
      this.note(`app hidden (${this.playing ? 'click running' : 'stopped'}, audio output ${ctx.state})`);
      // iOS, nothing playing: let go of the sound completely while the app is away, as a closed app would. What
      // comes back from the background is not to be trusted there, and holding on to it is what keeps it dead.
      if (isIOS() && !this.playing && !this.bringing) { this.stale = true; this.renew(); }
      return;
    }
    const before = this.hiddenAt;
    this.hiddenAt = null;
    // Measured, not believed: did the audio clock keep pace while the page was away? (A desktop or Android tab in
    // the background does; iOS stops it, and so does any app that takes the sound.)
    const kept = before ? keptRunning(before, { wallMs: Date.now(), audio: ctx.currentTime }, ctx.state) : ctx.state === 'running';
    this.note(`app back (audio output ${ctx.state}, ${kept ? 'kept running' : 'did not keep running'})`);
    // iOS can hand the context back 'running' and silent with nothing to tell: there it is never trusted again.
    if (kept && !isIOS()) return;
    this.stale = true;
    // A click that did not really keep running is out of step with the band at best and silent at worst: stop it
    // and say so. The next start builds the audio output anew, inside the touch that asks for it.
    if (!kept) this.interrupted();
    if (isIOS() && !this.playing && !this.bringing) this.renew();
  };

  /** The sound was taken away while the click ran: stop, and tell the screen why. */
  private interrupted(): void {
    if (!this.playing) return;
    this.note('the sound was taken away while the click ran: stopped');
    this.stop(false);
    this.setAudioStatus('interrupted');
  }

  /** One line for the sound log: what the audio output did, with the time. Shown in the menu ("Ton-Diagnose"). */
  private note(text: string): void {
    const d = new Date();
    const time = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
    this.logLines.push(`${time}.${String(d.getMilliseconds()).padStart(3, '0')} ${text}`);
    if (this.logLines.length > AUDIO_LOG_LINES) this.logLines.shift();
  }

  /** What the audio output did lately, oldest first, with a first line saying where the app runs. */
  audioLog(): string[] {
    return [audioEnvironment(), ...this.logLines];
  }

  /** Tells the screen when the sound was interrupted, could not be started, or is fine again. */
  onAudioStatus(listener: (status: AudioStatus) => void): () => void {
    this.audioListeners.add(listener);
    return () => this.audioListeners.delete(listener);
  }

  /** Also used by the screen to dismiss a notice ('ok'). */
  setAudioStatus(status: AudioStatus): void {
    if (status === this.audioStatus) return;
    this.audioStatus = status;
    if (status === 'blocked') this.blockedInARow++;
    for (const l of this.audioListeners) l(status);
  }

  /**
   * Replaces a context that was interrupted (see `stale`) while nothing plays. The decoded voices carry over.
   * Cancels a start() that is still waiting on the old context. Left alone while a start is bringing the sound up:
   * that start decides for itself when to rebuild.
   */
  private renew(): void {
    if (!this.ctx || !this.stale || this.playing || this.bringing) return;
    this.release();
    this.run++;
  }

  /**
   * iPhone: a Play gets a new audio output unless the one there was made just now (by the same touch). WebKit sets a
   * context's output up for the sample rate and channels of the device in use at that moment and never adapts it. After
   * something is plugged in (USB-C) the old context plays on, reports nothing, and can sound scratchy. The page cannot
   * see that the output changed, so it does not try to guess. Not for a click that joins music already playing
   * (startAt): that needs an audio clock that is running already.
   */
  private refreshOutput(opts: PlayOptions): void {
    if (!isIOS() || !this.ctx || this.playing || this.bringing || opts.startAt !== undefined) return;
    if (Date.now() - this.madeAt > appConfig.playback.audioRecovery.freshForMs) this.stale = true;
  }

  /**
   * Lets go of the audio output; the next unlock() makes a new one. On iOS everything that holds the phone's audio
   * goes first and at once, in this order (see recover.ts): the session type, the media element, the context.
   */
  private release(): void {
    const old = this.ctx;
    this.ctx = null;
    this.out = null;
    this.stale = false;
    if (isIOS()) {
      setAudioSessionType('auto');
      dropKicker();
      if (old) void old.close().catch(() => undefined);
    } else if (old) {
      // after the fade-out of a stop() that came just before
      setTimeout(() => { void old.close().catch(() => undefined); }, 100);
    }
    if (old) this.note('audio output released');
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.last);
    return () => this.listeners.delete(listener);
  }

  /** Resolves true when the click is running, false when a stop() or a newer start() cancelled this one. */
  async start(opts: PlayOptions): Promise<boolean> {
    if (this.playing) this.stop(false);
    this.refreshOutput(opts);
    this.renew();                  // before the token: replacing the context cancels older starts, not this one
    const token = ++this.run;
    // Must be reached without awaiting anything: the context is made and resumed inside the touch that asked.
    const ctx = await this.bringUp(token, false);
    if (!ctx) return false;        // cancelled, or the phone does not give the sound (audioStatus says which)
    if (!(await this.begin(ctx, opts, token))) return false;
    this.watchStart(ctx, token, opts);
    return true;
  }

  /**
   * A running audio output, or null (the start was cancelled, or the phone will not give the sound: 'blocked').
   *
   * Round 0 is the ordinary case: resume what is there or make a new context, at once. When the phone refuses or
   * does not answer, the app does what closing and reopening it would do, by itself: it lets go of all its audio,
   * waits a moment and builds the output again, more patiently each round (audioRecovery.rebuildPausesMs), and
   * checks that the clock of what it got really moves. `verify` asks for that check in round 0 too.
   */
  private async bringUp(token: number, verify: boolean): Promise<AudioContext | null> {
    const cfg = appConfig.playback.audioRecovery;
    const gone = () => token !== this.run;
    this.bringing++;
    try {
      for (let round = 0; round <= cfg.rebuildPausesMs.length; round++) {
        if (round > 0) {
          this.setAudioStatus('recovering');
          this.release();
          await sleep(cfg.rebuildPausesMs[round - 1]);
          if (gone()) return null;
          // last resort from the second rebuild on: also wake the phone's media output
          if (round > 1 && isIOS()) kickAudioOutput();
        }
        try {
          const ctx = await withTimeout(this.unlock(), cfg.resumeTimeoutMs, 'starting the audio output');
          if (gone()) return null;
          if (round === 0 && !verify) return ctx;
          if (await this.clockRuns(ctx) || await this.shakeLoose(ctx)) {
            if (gone()) return null;
            this.stale = false;
            this.note(`the sound is back (${round === 0 ? 'same audio output' : `rebuild ${round}`})`);
            return ctx;
          }
          this.note(`${round === 0 ? 'audio output' : `rebuild ${round}`}: says ${ctx.state}, but its clock stands still`);
        } catch (err) {
          this.note(`${round === 0 ? 'start' : `rebuild ${round}`} refused: ${errorText(err)}`);
        }
        if (gone()) return null;
      }
      // Not trusted again: the next Play starts over with a fresh one, inside its own touch.
      this.stale = true;
      this.note('no sound: the phone does not give the audio output');
      this.setAudioStatus('blocked');
      return null;
    } finally {
      this.bringing--;
    }
  }

  /** True when the context's clock moves: sound is really being produced, whatever state it reports. */
  private async clockRuns(ctx: AudioContext): Promise<boolean> {
    const first = ctx.currentTime;
    const until = Date.now() + appConfig.playback.audioRecovery.clockCheckMs;
    while (Date.now() < until) {
      await sleep(25);
      if (clockMoved(first, ctx.currentTime)) return true;
    }
    return false;
  }

  /** A context that says 'running' with a clock that stands still: suspending and resuming it often shakes it loose. */
  private async shakeLoose(ctx: AudioContext): Promise<boolean> {
    const cfg = appConfig.playback.audioRecovery;
    try {
      await withTimeout(ctx.suspend(), cfg.resumeTimeoutMs, 'suspending the audio output');
      await sleep(cfg.nudgeMs);
      await withTimeout(ctx.resume(), cfg.resumeTimeoutMs, 'resuming the audio output');
      return await this.clockRuns(ctx);
    } catch (err) {
      this.note(`suspend and resume did not help: ${errorText(err)}`);
      return false;
    }
  }

  /** Starts the click on a running audio output. False when a stop() or a newer start() cancelled this one. */
  private async begin(ctx: AudioContext, opts: PlayOptions, token: number): Promise<boolean> {
    await Promise.all([this.voices.ready(), this.clicks.ready()]);
    if (token !== this.run) return false;
    this.out = ctx.createGain();
    this.out.connect(ctx.destination);
    this.load(opts);
    this.queue = [];
    if (opts.startAt !== undefined) this.joinAt(ctx, opts.startAt);
    else this.nextTickTime = ctx.currentTime + 0.3;   // room for the first count word's lead-in
    this.barLineTime = this.nextTickTime - this.tickInBar * this.tickSeconds();
    this.barLineNumber = this.barNumber;
    this.playing = true;
    this.pump();
    this.startTimer();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.draw);
    this.setAudioStatus('ok');
    return true;
  }

  /**
   * A phone that will not start its audio device leaves the context 'running' with a clock that stands still:
   * the screen would show a playing click in silence. Checked once, shortly after the start. Then the app gets
   * the sound back by itself (bringUp) and starts the same thing again from its beginning.
   */
  private watchStart(ctx: AudioContext, token: number, opts: PlayOptions): void {
    const startedAt = ctx.currentTime;
    const timer = setTimeout(() => {
      if (token !== this.run || !this.playing || ctx !== this.ctx) return;
      if (clockMoved(startedAt, ctx.currentTime)) { this.blockedInARow = 0; return; }   // sound for certain
      this.note('started, but the clock of the audio output stands still');
      this.stop(false);
      void this.recoverAndStart(opts);
    }, appConfig.playback.audioRecovery.startWatchMs);
    (timer as unknown as { unref?: () => void }).unref?.();
  }

  private async recoverAndStart(opts: PlayOptions): Promise<void> {
    const token = ++this.run;
    this.setAudioStatus('recovering');
    const ctx = await this.bringUp(token, true);
    if (ctx && (await this.begin(ctx, opts, token))) this.blockedInARow = 0;   // bringUp saw its clock move
  }

  /** Sets up the playback state of a song (or free play) from its first bar (count-in included). */
  private load(opts: PlayOptions): void {
    this.opts = { ...opts };
    this.songPos = opts.track ? Math.min(Math.max(0, opts.startIndex), opts.track.sections.length - 1) : 0;
    // the count-in plays in the meter and tempo of the section the song starts from
    this.bpm = opts.track ? sectionBpm(opts.track, this.songPos) : opts.bpm;
    this.meter = parseMeter(opts.track ? sectionMeter(opts.track, this.songPos) : opts.meter);
    this.barNumber = 1 - countInBars(this.meter, this.bpm, opts.countIn);
    this.countInStart = this.barNumber;
    this.tickInBar = 0;
    this.ended = false;
    this.cueBars = 0;
    this.ramp = null;
    this.tempoScale = 1;             // every start plays the track as it is handed in
    this.barInSection = 0;
    this.pendingIndex = null;
    this.autoCued = null;
    this.freeCued = null;
    this.hold = !!opts.hold;
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = null;
  }

  /**
   * While playing: the given song takes over on the next bar line of the playing one, with no gap (its count-in
   * starts right there). null cancels. onSwitched fires when the new song becomes audible.
   */
  switchAtBarEnd(opts: PlayOptions | null): void {
    if (!this.playing) return;
    this.nextSong = opts ? { ...opts } : null;
  }
  get switchPending(): boolean { return this.nextSong !== null; }

  /** Stops at once. Anything already scheduled is silenced by dropping this run's output node. */
  stop(notify = true): void {
    this.nextSong = null;
    if (this.switchTimer) clearTimeout(this.switchTimer);
    this.switchTimer = null;
    this.run++;                    // also cancels a start() that is still waiting for audio or voices
    if (this.audioStatus === 'recovering') this.setAudioStatus('ok');   // stopped while the sound was being brought back
    if (!this.playing) return;
    this.playing = false;
    this.stopTimer();
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = null;
    cancelAnimationFrame(this.raf);
    if (this.out && this.ctx) {
      const out = this.out;
      out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.005);
      setTimeout(() => out.disconnect(), 60);
    }
    this.out = null;
    this.queue = [];
    this.pendingIndex = null;
    this.freeCued = null;
    this.cueBars = 0;
    this.emit(null);
    if (notify) this.onEnded?.();
  }

  /** Song mode while playing: cue section i on the next bar line and jump there CUE_LEAD_BARS later. Same index again cancels. */
  jumpTo(index: number): void {
    if (!this.playing || !this.opts?.track || this.cueBars) return;
    this.pendingIndex = this.pendingIndex === index ? null : index;
  }

  /** Free play while playing: cue a section kind by hand. Same kind again cancels. */
  cue(kind: SectionKind): void {
    if (!this.playing || this.opts?.track || this.cueBars) return;
    this.freeCued = this.freeCued === kind ? null : kind;
  }

  setFreeKind(kind: SectionKind): void { this.freeKind = kind; }

  /**
   * Song mode: endless click. On: the current section goes on forever, no automatic cues, no end.
   * Off (or tapping a section, which cues it and jumps there): the arrangement continues.
   */
  setHold(on: boolean): void {
    const list = this.opts?.track?.sections;
    if (this.playing && this.hold && !on && list) {
      // Going on with the song: the next section is cued like a tap (spoken on the next bar, starts two
      // bars later); the click stays endless until then. After the last section the song ends at the bar line.
      if (this.songPos + 1 < list.length) {
        if (this.pendingIndex === null && !this.cueBars) this.pendingIndex = this.songPos + 1;
        return;
      }
      this.barInSection = Math.min(this.barInSection, list[this.songPos].bars);
    }
    this.hold = on;
  }
  get holding(): boolean { return this.hold; }

  /**
   * Free play: a new tempo is heard from the next click that is scheduled, so that sliding or stepping it can be
   * followed by ear; a new time waits for the next bar line (and brings its tempo with it).
   */
  setFree(bpm: number, meter: MeterName): void {
    if (!this.opts || this.opts.track) return;
    if (this.playing && meter === this.opts.meter) this.bpm = bpm;
    this.opts.bpm = bpm;
    this.opts.meter = meter;
  }

  /**
   * While playing: the tempo the click was started with, before setTempoScale. A song: its tempo as written in the
   * track; a click without sections (track: null): the tempo that was handed in.
   */
  get writtenBpm(): number | null {
    if (!this.playing || !this.opts) return null;
    return this.opts.track ? this.opts.track.bpm : this.opts.bpm;
  }
  get tempoFactor(): number { return this.tempoScale; }

  /**
   * While playing: from the next click that is scheduled, everything plays this much faster (> 1) or slower (< 1)
   * than it was started. In a song, sections with a tempo of their own and gradual changes keep their proportions;
   * a click without sections simply runs at the new tempo. Clicks already scheduled (the look-ahead, a few tenths
   * of a second) keep their time. Every start resets it.
   */
  setTempoScale(factor: number): void {
    if (!this.playing || !this.opts || !Number.isFinite(factor) || factor <= 0) return;
    this.tempoScale = Math.min(4, Math.max(0.25, factor));
  }

  setVoice(on: boolean): void { if (this.opts) this.opts.voice = on; }
  setCues(on: boolean): void { if (this.opts) this.opts.cues = on; }
  setSubdivision(on: boolean): void { if (this.opts) this.opts.subdivision = on; }
  /** Takes effect on the next click, so a plate tapped while playing is heard right away. */
  setClicks(pattern: ClickLevel[] | null): void { if (this.opts) this.opts.clicks = pattern; }

  // ---- recording -------------------------------------------------------------

  /** Audio-clock time of a performance.now() time (an event's timeStamp). */
  private contextTime(ctx: AudioContext, perfMs: number): number {
    return ctx.currentTime - (performance.now() - perfMs) / 1000;
  }

  /** Puts the tick grid in step with a tap heard as the downbeat of bar 1 (see PlayOptions.startAt). */
  private joinAt(ctx: AudioContext, perfMs: number): void {
    const ts = this.tickSeconds();
    // bar 1 as scheduled: what is scheduled at t is heard at t + outputLatency
    const origin = this.contextTime(ctx, perfMs) - (ctx.outputLatency || 0);
    const k = Math.max(0, Math.ceil((ctx.currentTime + JOIN_MARGIN - origin) / ts));
    this.nextTickTime = origin + k * ts;
    this.tickInBar = k % this.meter.ticks;
    this.barNumber = 1 + Math.floor(k / this.meter.ticks);
  }

  /** While playing: moves the click later (seconds > 0) or earlier, to keep it in step with a recording. */
  nudge(seconds: number): void {
    if (!this.playing || !this.ctx) return;
    const before = this.nextTickTime;
    this.nextTickTime = Math.max(this.ctx.currentTime, this.nextTickTime + seconds);
    this.barLineTime += this.nextTickTime - before;
  }

  /**
   * Where the click was, as heard, at a performance.now() time (a tap): bars since the downbeat of bar 1
   * (0 = bar 1 starts, 2.5 = halfway through bar 3, negative in the count-in). null while stopped.
   */
  barPositionAt(perfMs: number): number | null {
    if (!this.playing || !this.ctx) return null;
    const heard = this.contextTime(this.ctx, perfMs) - (this.ctx.outputLatency || 0);
    return this.barLineNumber - 1 + (heard - this.barLineTime) / (this.meter.ticks * this.tickSeconds());
  }

  get pending(): number | null { return this.pendingIndex; }
  /** The frame that is audible now (null while stopped). */
  get lastFrame(): Frame | null { return this.last; }

  // ---- timer ---------------------------------------------------------------

  private startTimer(): void {
    try {
      if (!this.worker) {
        this.worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
        this.worker.onmessage = () => this.pump();
      }
      this.worker.postMessage('start');
    } catch {
      this.fallbackTimer = setInterval(() => this.pump(), TIMER_MS);
    }
  }

  private stopTimer(): void {
    this.worker?.postMessage('stop');
    if (this.fallbackTimer) clearInterval(this.fallbackTimer);
    this.fallbackTimer = null;
  }

  private pump = (): void => {
    if (!this.playing || !this.ctx) return;
    const ahead = typeof document !== 'undefined' && document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD_VISIBLE;
    while (!this.ended && this.nextTickTime < this.ctx.currentTime + ahead) this.scheduleTick(this.nextTickTime);
  };

  // ---- sounds --------------------------------------------------------------

  /** level: 2 = bar accent, 1 = beat, 0 = subdivision. */
  private click(time: number, level: 0 | 1 | 2): void {
    if (this.clicks.play(time, level, this.out!)) return;
    const ctx = this.ctx!, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = appConfig.playback.click.frequencies[level];
    gain.gain.setValueAtTime(appConfig.playback.click.gains[level], time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + appConfig.playback.click.decaySeconds);
    osc.connect(gain).connect(this.out!);
    osc.start(time);
    osc.stop(time + appConfig.playback.click.stopSeconds);
  }

  /** A section cue word: silent when cues are switched off (the cue still takes effect). */
  private sayCue(word: string, time: number): void {
    if (this.opts?.cues === false) return;
    this.say(word, time);
  }

  private say(word: string, time: number, cutPrevious = false): void {
    if (!this.opts?.voice) return;
    this.voices.play(word, time, this.out!, cutPrevious);
  }

  private tickSeconds(): number {
    return tickSeconds(this.bpm * this.tempoScale, this.meter);
  }

  /** Seconds of the first beat of the bar starting now (the section number of a cue is spoken after it). */
  private firstBeatSeconds(): number {
    if (!this.ramp) return this.tickSeconds() * this.meter.ticksPerBeat;
    let s = 0;
    for (let k = 0; k < this.meter.ticksPerBeat; k++) s += tickSeconds(rampTempo(this.ramp, this.meter, this.barInSection, k) * this.tempoScale, this.meter);
    return s;
  }

  // ---- scheduler -----------------------------------------------------------

  private scheduleTick(time: number): void {
    if (this.tickInBar === 0 && this.nextSong) {
      // a queued song takes over on this bar line; the tick grid runs on without a gap
      this.load(this.nextSong);
      this.nextSong = null;
      if (this.switchTimer) clearTimeout(this.switchTimer);
      this.switchTimer = setTimeout(() => this.onSwitched?.(), Math.max(0, (time - this.ctx!.currentTime) * 1000));
    }
    const opts = this.opts!;
    const track = opts.track;
    // endless click or a jump asked for: a gradual change stops, the tempo stays where it is
    if (this.ramp && (this.hold || this.pendingIndex !== null)) this.ramp = null;
    if (this.tickInBar === 0) {
      this.barLineTime = time;
      this.barLineNumber = this.barNumber;
      if (!track) {                       // free play: tempo/meter changes land on the bar line
        this.meter = parseMeter(opts.meter);
        this.bpm = opts.bpm;
      }
      if (this.barNumber > 0 && track) {
        const list = track.sections;
        if (this.cueBars > 0 && --this.cueBars === 0 && this.pendingIndex !== null) {
          this.songPos = this.pendingIndex;     // the jump that was asked for
          this.barInSection = 0;
          this.pendingIndex = null;
          this.autoCued = null;                 // sections after the landing point are cued afresh
          this.hold = false;                    // a jump leaves the endless click
        }
        if (this.hold) {
          this.barInSection++;                  // endless click: count bars on, never advance or end
        } else if (++this.barInSection > list[this.songPos].bars) {
          if (this.songPos + 1 >= list.length && this.pendingIndex !== null) {
            this.barInSection = list[this.songPos].bars;   // last section: wait on its last bar for the jump that was asked for
          } else {
            this.songPos++;
            this.barInSection = 1;
          }
        }
        if (this.songPos >= list.length) {      // song over: stop on the bar line
          this.ended = true;
          this.endTimer = setTimeout(() => this.stop(), Math.max(0, (time - this.ctx!.currentTime) * 1000));
          return;
        }
        // Every bar in its section's meter. A section starts at its own tempo (also after a jump); its gradual change
        // starts on the change's first bar line (not in the endless click, not while a jump is asked for).
        const sm = parseMeter(sectionMeter(track, this.songPos));
        if (sm.num !== this.meter.num || sm.den !== this.meter.den) this.meter = sm;
        if (this.barInSection === 1) {
          this.bpm = sectionBpm(track, this.songPos);
          this.ramp = null;
        }
        const ramp = this.hold || this.pendingIndex !== null ? null : sectionRamp(track, this.songPos);
        if (ramp && this.barInSection === ramp.startBar) this.ramp = ramp;
        // Automatic cue CUE_LEAD_BARS ahead of the next section start, counted in bars across short sections
        // (not in the endless click, where only a tapped section is cued). One cue word per bar line, nearest
        // section first; a section already less than CUE_LEAD_BARS away is cued at the first bar line there is.
        let target = this.pendingIndex;
        if (target === null && !this.hold) {
          let away = list[this.songPos].bars - this.barInSection + 1;   // bars until section songPos + 1 starts
          for (let j = this.songPos + 1; j < list.length && away <= CUE_LEAD_BARS; j++) {
            if (j > (this.autoCued ?? -1)) { target = j; break; }
            away += list[j].bars;
          }
        }
        if (target !== null && this.cueBars === 0) {
          const { kind, n } = list[target];
          if (kind !== 'empty') {               // an empty section starts without a word
            this.sayCue(kind, time);
            if (n) this.sayCue(String(n), time + this.firstBeatSeconds());
          }
          if (this.pendingIndex !== null) this.cueBars = CUE_LEAD_BARS;
          else this.autoCued = target;
        }
      } else if (this.barNumber > 0) {
        if (this.cueBars > 0 && --this.cueBars === 0 && this.freeCued) {
          this.freeKind = this.freeCued;
          this.freeCued = null;
        }
        if (this.freeCued && this.cueBars === 0) {
          this.sayCue(this.freeCued, time);
          this.cueBars = CUE_LEAD_BARS;
        }
      }
    }

    const m = this.meter;
    // during a gradual change the tempo moves on every tick (see rampTempo)
    if (this.ramp) this.bpm = rampTempo(this.ramp, m, this.barInSection, this.tickInBar);
    // x/4: quarters are beats, 8ths in between are the quiet subdivision.
    // x/8: with 8ths on every 8th is an even beat; with 8ths off only the dotted quarters click.
    const grid = pulseGrid(m, opts.subdivision);
    if (this.tickInBar % grid.ticksPerPulse === 0) this.beatBpm = this.bpm;
    // Each beat plate can be set to accent, normal or mute (by default only the first is accented). The accent is on
    // the beat's own click only; mute also silences the quiet 8th that belongs to the beat (the "and" after it).
    // The song's pattern is made for its meter: a section in another meter plays the default accents.
    const beatTick = this.tickInBar - (this.tickInBar % grid.ticksPerPulse);
    const level = clickLevels(sectionClicks(track, this.songPos, opts.clicks), m)[beatTick];
    if (level !== 'mute') {
      if (this.tickInBar === beatTick) this.click(time, level === 'accent' ? 2 : 1);
      else if (opts.subdivision && !m.compound) this.click(time, 0);
    }

    // Spoken count-in (see countStyle). The first count-in bar starts with the last number, so the band hears how
    // many counts the bar has: "4 2 3 4 | 1 2 3 4", slow 6/8 "6 2 3 4 5 6 | 1 2 3 4 5 6", fast 6/8 "6 · · 4 5 6 | 1 · · 4 5 6".
    // A count word cuts off the one before, so quick numbers stay crisp.
    if (this.barNumber <= 0) {
      const word = countWord(m, this.bpm * this.tempoScale, this.barNumber - this.countInStart, this.tickInBar);
      if (word) this.say(word, time, true);
    }

    this.queue.push({
      time,
      tick: this.tickInBar,
      beat: Math.floor(this.tickInBar / grid.ticksPerPulse),
      pulses: grid.pulses,
      ticksPerPulse: grid.ticksPerPulse,
      meter: m,
      bar: this.barNumber,
      countIn: this.barNumber <= 0,
      sectionIndex: this.songPos,
      barInSection: Math.max(1, this.barInSection),
      cuedIndex: this.pendingIndex ?? this.autoCuedNext(),
      freeKind: this.freeKind,
      freeCued: this.freeCued,
      bpm: this.bpm * this.tempoScale,
      beatBpm: this.beatBpm * this.tempoScale,
      ramping: this.ramp !== null,
      hold: this.hold,
    });
    this.nextTickTime += this.tickSeconds();
    if (++this.tickInBar >= m.ticks) {
      this.tickInBar = 0;
      this.barNumber++;
    }
  }

  /** The next section when an automatic cue has been spoken for it (cues may run ahead across short sections). */
  private autoCuedNext(): number | null {
    return this.autoCued !== null && this.autoCued > this.songPos ? this.songPos + 1 : null;
  }

  private draw = (): void => {
    if (!this.playing || !this.ctx) return;
    let frame: (Frame & { time: number }) | null = null;
    const now = this.ctx.currentTime - (this.ctx.outputLatency || 0);
    while (this.queue.length && this.queue[0].time <= now) frame = this.queue.shift()!;
    if (frame) {
      // reflect live state that may have changed after scheduling (a tap on a section)
      frame.cuedIndex = this.pendingIndex ?? frame.cuedIndex;
      frame.freeCued = this.freeCued;
      this.emit(frame);
    }
    this.raf = requestAnimationFrame(this.draw);
  };

  private emit(frame: Frame | null): void {
    this.last = frame;
    for (const l of this.listeners) l(frame);
  }
}
