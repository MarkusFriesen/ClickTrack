// Click-track engine: Web Audio look-ahead scheduler on a grid of 8th-note ticks.
// Audio is scheduled ahead on the audio clock; the UI only reads a queue of what was scheduled,
// so rendering can never disturb the timing.
//
// ClickEngine is what the screens talk to. It puts together AudioOutput (getting and keeping the phone's sound),
// TickScheduler (what sounds on which tick), TickTimer (the pump) and the sounds themselves.

import { appConfig } from '../app-config';
import type { MeterName, SectionKind } from '../track';
import { AudioOutput } from './audio-output';
import { ClickSounds, playSynthClick } from './clicks';
import { FrameFeed, takeDue } from './frame-feed';
import { clockMoved, fadeOut, heardAt } from './recover';
import { TickScheduler } from './scheduler';
import { TickTimer } from './tick-timer';
import type { ClickStrength, Frame, LiveOptions, PlayOptions } from './types';
import { VoiceBank } from './voices';

/** Seconds of audio scheduled ahead. Covers the longest spoken lead-in (a soft consonant before the beat). */
const LOOKAHEAD_VISIBLE = 0.3;
/** Hidden pages get throttled timers: schedule further ahead so the click does not stutter. */
const LOOKAHEAD_HIDDEN = 1.6;
/** Seconds until the first tick: room for the first count word's lead-in. */
const START_DELAY = 0.3;
/** A click that joins music already playing (startAt) is scheduled at least this far ahead. */
const JOIN_MARGIN = 0.05;

export class ClickEngine {
  readonly voices = new VoiceBank();
  /** The phone's sound: its status, and what it did lately. */
  readonly output = new AudioOutput({
    isPlaying: () => this.playing,
    attach: (ctx) => {
      this.voices.attach(ctx);
      this.clicks.attach(ctx);
    },
    lost: () => this.stop(false),
  });
  playing = false;
  onEnded: (() => void) | null = null;
  /** Called when a queued song took over (at the moment its first tick is heard). */
  onSwitched: (() => void) | null = null;

  private readonly clicks = new ClickSounds();
  private readonly scheduler = new TickScheduler({
    click: (time, strength) => this.click(time, strength),
    say: (word, time, cutPrevious) => this.voices.play(word, time, this.out!, cutPrevious),
    ended: (time) => {
      this.endTimer = setTimeout(() => this.stop(), this.msUntil(time));
    },
    switched: (time) => {
      if (this.switchTimer) clearTimeout(this.switchTimer);
      this.switchTimer = setTimeout(() => this.onSwitched?.(), this.msUntil(time));
    },
  });
  private readonly timer = new TickTimer(() => this.pump());
  private readonly frames = new FrameFeed(() => this.audibleFrame());
  /** The output node of this run; dropping it silences everything already scheduled. */
  private out: GainNode | null = null;
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private switchTimer: ReturnType<typeof setTimeout> | null = null;

  /** Creates and unlocks the audio context. Must run inside a user gesture on iOS. */
  unlock(): Promise<AudioContext> {
    return this.output.unlock();
  }

  // ---- start and stop ------------------------------------------------------------

  /** Resolves true when the click is running, false when a stop() or a newer start() cancelled this one. */
  async start(opts: PlayOptions): Promise<boolean> {
    if (this.playing) this.stop(false);
    // Not for a click that joins music already playing: that needs an audio clock that is running already.
    if (opts.startAt === undefined) this.output.refresh();
    this.output.renew(); // before the token: replacing the context cancels older starts, not this one
    const token = this.output.nextRun();
    // Must be reached without awaiting anything: the context is made and resumed inside the touch that asked.
    const ctx = await this.output.bringUp(token, false);
    if (!ctx) return false; // cancelled, or the phone does not give the sound (output.status says which)
    if (!(await this.begin(ctx, opts, token))) return false;
    this.watchStart(ctx, token, opts);
    return true;
  }

  /** Starts the click on a running audio output. False when a stop() or a newer start() cancelled this one. */
  private async begin(ctx: AudioContext, opts: PlayOptions, token: number): Promise<boolean> {
    await Promise.all([this.voices.ready(), this.clicks.ready()]);
    if (!this.output.isCurrent(token)) return false;
    this.out = ctx.createGain();
    this.out.gain.value = appConfig.playback.outputGain;
    this.out.connect(ctx.destination);
    this.clearEndTimer();
    this.scheduler.load(opts);
    if (opts.startAt === undefined) this.scheduler.startAt(ctx.currentTime + START_DELAY);
    // bar 1 as scheduled: what is scheduled at t is heard at t + outputLatency
    else this.scheduler.joinAt(heardAt(ctx, opts.startAt), ctx.currentTime + JOIN_MARGIN);
    this.playing = true;
    this.pump();
    this.timer.start();
    this.frames.start();
    this.output.setStatus('ok');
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
      if (!this.output.isCurrent(token) || !this.playing || ctx !== this.output.context) return;
      if (clockMoved(startedAt, ctx.currentTime)) {
        this.output.blockedInARow = 0;
        return;
      } // sound for certain
      this.output.log.note('started, but the clock of the audio output stands still');
      this.stop(false);
      void this.recoverAndStart(opts);
    }, appConfig.playback.audioRecovery.startWatchMs);
    (timer as unknown as { unref?: () => void }).unref?.();
  }

  private async recoverAndStart(opts: PlayOptions): Promise<void> {
    const token = this.output.nextRun();
    this.output.setStatus('recovering');
    const ctx = await this.output.bringUp(token, true);
    if (ctx && (await this.begin(ctx, opts, token))) this.output.blockedInARow = 0; // bringUp saw its clock move
  }

  /** Stops at once. Anything already scheduled is silenced by dropping this run's output node. */
  stop(notify = true): void {
    this.scheduler.nextSong = null;
    if (this.switchTimer) clearTimeout(this.switchTimer);
    this.switchTimer = null;
    this.output.nextRun(); // also cancels a start() that is still waiting for audio or voices
    // stopped while the sound was being brought back
    if (this.output.status === 'recovering') this.output.setStatus('ok');
    if (!this.playing) return;
    this.playing = false;
    this.timer.stop();
    this.clearEndTimer();
    const ctx = this.output.context;
    if (this.out && ctx) fadeOut(ctx, this.out);
    this.out = null;
    this.scheduler.clear();
    this.frames.stop();
    if (notify) this.onEnded?.();
  }

  private clearEndTimer(): void {
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = null;
  }

  /**
   * While playing: the given song takes over on the next bar line of the playing one, with no gap (its count-in
   * starts right there). null cancels. onSwitched fires when the new song becomes audible.
   */
  switchAtBarEnd(opts: PlayOptions | null): void {
    if (!this.playing) return;
    this.scheduler.nextSong = opts ? { ...opts } : null;
  }
  get switchPending(): boolean {
    return this.scheduler.nextSong !== null;
  }

  // ---- changes while playing -------------------------------------------------------

  /** Song mode while playing: cue section i on the next bar line, then jump there. Same index again cancels. */
  jumpTo(index: number): void {
    if (this.playing && this.opts?.track) this.scheduler.cursor.jumpTo(index);
  }
  /** The section that was tapped, until the jump lands. */
  get pending(): number | null {
    return this.scheduler.cursor.pending;
  }

  /** Free play while playing: cue a section kind by hand. Same kind again cancels. */
  cue(kind: SectionKind): void {
    if (this.playing) this.scheduler.cue(kind);
  }
  setFreeKind(kind: SectionKind): void {
    this.scheduler.freeKind = kind;
  }

  /**
   * Song mode: endless click. On: the current section goes on forever, no automatic cues, no end.
   * Off (or tapping a section, which cues it and jumps there): the arrangement continues.
   */
  setHold(on: boolean): void {
    const { cursor } = this.scheduler;
    const track = this.opts?.track;
    if (this.playing && cursor.hold && !on && track) cursor.releaseHold(track.sections);
    else cursor.hold = on;
  }
  get holding(): boolean {
    return this.scheduler.cursor.hold;
  }

  /**
   * Free play: a new tempo is heard from the next click that is scheduled, so that sliding or stepping it can be
   * followed by ear; a new time waits for the next bar line (and brings its tempo with it).
   */
  setFree(bpm: number, meter: MeterName): void {
    const { opts } = this;
    if (!opts || opts.track) return;
    if (this.playing && meter === opts.meter) this.scheduler.setBpm(bpm);
    opts.bpm = bpm;
    opts.meter = meter;
  }

  /**
   * While playing: the tempo the click was started with, before setTempoScale. A song: its tempo as written in the
   * track; a click without sections (track: null): the tempo that was handed in.
   */
  get writtenBpm(): number | null {
    return this.playing && this.opts ? (this.opts.track ?? this.opts).bpm : null;
  }
  get tempoFactor(): number {
    return this.scheduler.tempoScale;
  }

  /**
   * While playing: from the next click that is scheduled, everything plays this much faster (> 1) or slower (< 1)
   * than it was started. In a song, sections with a tempo of their own and gradual changes keep their proportions;
   * a click without sections simply runs at the new tempo. Clicks already scheduled (the look-ahead, a few tenths
   * of a second) keep their time. Every start resets it.
   */
  setTempoScale(factor: number): void {
    if (!this.playing || !this.opts || !Number.isFinite(factor) || factor <= 0) return;
    this.scheduler.tempoScale = Math.min(4, Math.max(0.25, factor));
  }

  /** Takes effect on the next click, so a plate tapped while playing is heard right away. */
  setOptions(options: LiveOptions): void {
    if (this.opts) Object.assign(this.opts, options);
  }

  private get opts(): PlayOptions | null {
    return this.scheduler.opts;
  }

  // ---- recording -------------------------------------------------------------

  /** While playing: moves the click later (seconds > 0) or earlier, to keep it in step with a recording. */
  nudge(seconds: number): void {
    const ctx = this.output.context;
    if (this.playing && ctx) this.scheduler.nudge(seconds, ctx.currentTime);
  }

  /**
   * Where the click was, as heard, at a performance.now() time (a tap): bars since the downbeat of bar 1
   * (0 = bar 1 starts, 2.5 = halfway through bar 3, negative in the count-in). null while stopped.
   */
  barPositionAt(perfMs: number): number | null {
    const ctx = this.output.context;
    return this.playing && ctx ? this.scheduler.barPositionAt(heardAt(ctx, perfMs)) : null;
  }

  // ---- scheduling and sound --------------------------------------------------

  private pump(): void {
    const ctx = this.output.context;
    if (!this.playing || !ctx) return;
    const { scheduler } = this;
    const ahead = typeof document !== 'undefined' && document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD_VISIBLE;
    while (!scheduler.ended && scheduler.nextTickTime < ctx.currentTime + ahead)
      scheduler.scheduleTick(scheduler.nextTickTime);
  }

  private click(time: number, strength: ClickStrength): void {
    if (this.clicks.play(time, strength, this.out!)) return;
    playSynthClick(this.output.context!, time, strength, this.out!);
  }

  private msUntil(time: number): number {
    return Math.max(0, (time - this.output.context!.currentTime) * 1000);
  }

  // ---- what the screens see --------------------------------------------------

  subscribe(listener: (frame: Frame | null) => void): () => void {
    return this.frames.subscribe(listener);
  }
  /** The frame that is audible now (null while stopped). */
  get lastFrame(): Frame | null {
    return this.frames.last;
  }

  private audibleFrame(): Frame | null {
    const ctx = this.output.context;
    if (!ctx) return null;
    const { queue, cursor, freeCued } = this.scheduler;
    const frame = takeDue(queue, ctx.currentTime - (ctx.outputLatency || 0));
    // reflect live state that may have changed after scheduling (a tap on a section)
    return frame && { ...frame, cuedIndex: cursor.pending ?? frame.cuedIndex, freeCued };
  }
}
