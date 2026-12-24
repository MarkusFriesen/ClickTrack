// Decides what sounds on every tick of a grid of 8th notes: clicks, count-in, section cues, tempo changes, jumps.
// It knows nothing about Web Audio: sounds go to the SchedulerHost with the time they are due.

import {
  CUE_LEAD_BARS,
  countInBars,
  countWord,
  parseMeter,
  pulseGrid,
  rampTempo,
  sectionBpm,
  sectionMeter,
  sectionRamp,
  tickSeconds,
  type Meter,
  type RampInfo,
  type SectionKind,
  type Track,
} from '../track';
import { SongCursor } from './song-cursor';
import { tickClick } from './tick-click';
import type { PlayOptions, QueuedFrame, SchedulerHost } from './types';

export class TickScheduler {
  opts: PlayOptions | null = null;
  /** The song is over: nothing more is scheduled. */
  ended = false;
  nextTickTime = 0;
  /** Everything scheduled that has not been heard yet. */
  queue: QueuedFrame[] = [];
  /** Song queued to take over on the next bar line. */
  nextSong: PlayOptions | null = null;
  /** Free play: the section kind that was tapped, until it takes effect. */
  freeCued: SectionKind | null = null;
  freeKind: SectionKind = 'intro';
  /** How much faster (> 1) or slower (< 1) than it was started the click plays right now (see setTempoScale). */
  tempoScale = 1;
  /** Song mode: where the song is. */
  readonly cursor = new SongCursor();

  private meter: Meter = parseMeter('4/4');
  private bpm = 90;
  /** Tempo at the first tick of the current beat plate (Frame.beatBpm). */
  private beatBpm = 90;
  private tickInBar = 0;
  private barNumber = 0;
  /** Bar number of the first count-in bar (1 when there is none). */
  private countInStart = 1;
  /** Free play: bars left until an announced section takes effect. */
  private freeCueBars = 0;
  /**
   * The gradual change running in the current section, from its first bar line on. Dropped (the tempo then stays
   * where it is) when the endless click is switched on or a jump is asked for; a new section starts at its own tempo.
   */
  private ramp: RampInfo | null = null;
  /** The latest scheduled bar line: its time and bar number (for barPositionAt). */
  private barLineTime = 0;
  private barLineNumber = 1;

  constructor(private readonly host: SchedulerHost) {}

  // ---- setting up ------------------------------------------------------------

  /** Sets up the playback state of a song (or free play) from its first bar (count-in included). */
  load(opts: PlayOptions): void {
    const { track } = opts;
    this.opts = { ...opts };
    const start = track ? Math.min(Math.max(0, opts.startIndex), track.sections.length - 1) : 0;
    // the count-in plays in the meter and tempo of the section the song starts from
    this.bpm = track ? sectionBpm(track, start) : opts.bpm;
    this.meter = parseMeter(track ? sectionMeter(track, start) : opts.meter);
    this.barNumber = 1 - countInBars(this.meter, this.bpm, opts.countIn);
    this.countInStart = this.barNumber;
    this.tickInBar = 0;
    this.ended = false;
    this.ramp = null;
    this.tempoScale = 1; // every start plays the track as it is handed in
    this.cursor.reset(start, !!opts.hold);
    this.clearFreeCue();
  }

  /** The first tick is due at `time`. */
  startAt(time: number): void {
    this.queue = [];
    this.nextTickTime = time;
    this.markGrid();
  }

  /**
   * Puts the tick grid in step with music whose bar 1 started at `origin` (see PlayOptions.startAt); the click joins
   * on the first tick that is not before `earliest`.
   */
  joinAt(origin: number, earliest: number): void {
    const ts = this.tickSeconds();
    const k = Math.max(0, Math.ceil((earliest - origin) / ts));
    this.queue = [];
    this.nextTickTime = origin + k * ts;
    this.tickInBar = k % this.meter.ticks;
    this.barNumber = 1 + Math.floor(k / this.meter.ticks);
    this.markGrid();
  }

  private markGrid(): void {
    this.barLineTime = this.nextTickTime - this.tickInBar * this.tickSeconds();
    this.barLineNumber = this.barNumber;
  }

  /** Nothing is played any more: forget what is still to be heard and what was asked for. */
  clear(): void {
    this.nextSong = null;
    this.queue = [];
    this.cursor.clearCues();
    this.clearFreeCue();
  }

  private clearFreeCue(): void {
    this.freeCued = null;
    this.freeCueBars = 0;
  }

  // ---- while playing ---------------------------------------------------------

  /** Free play: cue a section kind by hand. Same kind again cancels. */
  cue(kind: SectionKind): void {
    if (this.opts?.track || this.freeCueBars) return;
    this.freeCued = this.freeCued === kind ? null : kind;
  }

  /** Free play: the tempo from the next tick on (a new meter waits for the bar line and brings its tempo with it). */
  setBpm(bpm: number): void {
    this.bpm = bpm;
  }

  /** Moves the grid later (seconds > 0) or earlier, but not before `now`. */
  nudge(seconds: number, now: number): void {
    const before = this.nextTickTime;
    this.nextTickTime = Math.max(now, this.nextTickTime + seconds);
    this.barLineTime += this.nextTickTime - before;
  }

  /** Bars since the downbeat of bar 1 at a time on the grid (see ClickEngine.barPositionAt). */
  barPositionAt(time: number): number {
    return this.barLineNumber - 1 + (time - this.barLineTime) / (this.meter.ticks * this.tickSeconds());
  }

  // ---- one tick --------------------------------------------------------------

  /** Schedules the tick that is due at nextTickTime and moves on to the next one. */
  scheduleTick(time: number): void {
    if (this.tickInBar === 0 && this.nextSong) {
      // a queued song takes over on this bar line; the tick grid runs on without a gap
      this.load(this.nextSong);
      this.nextSong = null;
      this.host.switched(time);
    }
    const opts = this.opts!;
    // endless click or a jump asked for: a gradual change stops, the tempo stays where it is
    if (this.cursor.detained) this.ramp = null;
    if (this.tickInBar === 0) this.startBar(opts, time);
    if (this.ended) return;

    // during a gradual change the tempo moves on every tick (see rampTempo)
    if (this.ramp) this.bpm = rampTempo(this.ramp, this.meter, this.cursor.bar, this.tickInBar);
    const click = tickClick(opts, this.cursor.index, this.meter, this.tickInBar);
    if (click !== null) this.host.click(time, click);
    this.speakCount(time);
    this.queueFrame(opts, time);
    this.nextTickTime += this.tickSeconds();
    if (++this.tickInBar >= this.meter.ticks) {
      this.tickInBar = 0;
      this.barNumber++;
    }
  }

  private startBar(opts: PlayOptions, time: number): void {
    this.barLineTime = time;
    this.barLineNumber = this.barNumber;
    if (!opts.track) {
      // free play: tempo/meter changes land on the bar line
      this.meter = parseMeter(opts.meter);
      this.bpm = opts.bpm;
    }
    if (this.barNumber <= 0) return; // count-in
    if (opts.track) this.startSongBar(opts.track, time);
    else this.startFreeBar(time);
  }

  private startFreeBar(time: number): void {
    if (this.freeCueBars > 0 && --this.freeCueBars === 0 && this.freeCued) {
      this.freeKind = this.freeCued;
      this.freeCued = null;
    }
    if (this.freeCued && this.freeCueBars === 0) {
      this.sayCue(this.freeCued, time);
      this.freeCueBars = CUE_LEAD_BARS;
    }
  }

  private startSongBar(track: Track, time: number): void {
    if (!this.cursor.nextBar(track.sections)) {
      // song over: stop on the bar line
      this.ended = true;
      this.host.ended(time);
      return;
    }
    this.applySectionTempo(track);
    this.announce(track, time);
  }

  /**
   * Every bar plays in its section's meter. A section starts at its own tempo (also after a jump); its gradual change
   * starts on the change's first bar line (not in the endless click, not while a jump is asked for).
   */
  private applySectionTempo(track: Track): void {
    const { index, bar } = this.cursor;
    const meter = parseMeter(sectionMeter(track, index));
    if (meter.num !== this.meter.num || meter.den !== this.meter.den) this.meter = meter;
    if (bar === 1) {
      this.bpm = sectionBpm(track, index);
      this.ramp = null;
    }
    const ramp = this.cursor.detained ? null : sectionRamp(track, index);
    if (ramp && bar === ramp.startBar) this.ramp = ramp;
  }

  /** Speaks the cue that is due on this bar line, if any. */
  private announce({ sections }: Track, time: number): void {
    const target = this.cursor.takeCue(sections);
    if (target === null) return;
    const { kind, n } = sections[target];
    if (kind === 'empty') return; // an empty section starts without a word
    this.sayCue(kind, time);
    if (n) this.sayCue(String(n), time + this.firstBeatSeconds());
  }

  /**
   * Spoken count-in (see countStyle). The first count-in bar starts with the last number, so the band hears how many
   * counts the bar has: "4 2 3 4 | 1 2 3 4", slow 6/8 "6 2 3 4 5 6 | 1 2 3 4 5 6", fast 6/8 "6 · · 4 5 6 | 1 · · 4 5
   * 6". A count word cuts off the one before, so quick numbers stay crisp.
   */
  private speakCount(time: number): void {
    if (this.barNumber > 0) return;
    const bar = this.barNumber - this.countInStart;
    const word = countWord(this.meter, this.bpm * this.tempoScale, bar, this.tickInBar);
    if (word) this.say(word, time, true);
  }

  private queueFrame(opts: PlayOptions, time: number): void {
    const { pulses, ticksPerPulse } = pulseGrid(this.meter, opts.subdivision);
    if (this.tickInBar % ticksPerPulse === 0) this.beatBpm = this.bpm;
    this.queue.push({
      time,
      tick: this.tickInBar,
      beat: Math.floor(this.tickInBar / ticksPerPulse),
      pulses,
      ticksPerPulse,
      meter: this.meter,
      bar: this.barNumber,
      countIn: this.barNumber <= 0,
      sectionIndex: this.cursor.index,
      barInSection: Math.max(1, this.cursor.bar),
      cuedIndex: this.cursor.cued,
      freeKind: this.freeKind,
      freeCued: this.freeCued,
      bpm: this.bpm * this.tempoScale,
      beatBpm: this.beatBpm * this.tempoScale,
      ramping: this.ramp !== null,
      hold: this.cursor.hold,
    });
  }

  // ---- helpers ---------------------------------------------------------------

  /** A section cue word: silent when cues are switched off (the cue still takes effect). */
  private sayCue(word: string, time: number): void {
    if (this.opts?.cues !== false) this.say(word, time);
  }

  private say(word: string, time: number, cutPrevious = false): void {
    if (this.opts?.voice) this.host.say(word, time, cutPrevious);
  }

  private tickSeconds(): number {
    return tickSeconds(this.bpm * this.tempoScale, this.meter);
  }

  /** Seconds of the first beat of the bar starting now (the section number of a cue is spoken after it). */
  private firstBeatSeconds(): number {
    const { meter, ramp } = this;
    if (!ramp) return this.tickSeconds() * meter.ticksPerBeat;
    let s = 0;
    for (let k = 0; k < meter.ticksPerBeat; k++) {
      s += tickSeconds(rampTempo(ramp, meter, this.cursor.bar, k) * this.tempoScale, meter);
    }
    return s;
  }
}
