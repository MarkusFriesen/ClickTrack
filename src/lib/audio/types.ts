// What the click engine is asked to play, and what it reports back to the screens.

import type { ClickLevel, Meter, MeterName, SectionKind, Track } from '../track';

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

/** What can change while the click runs. */
export type LiveOptions = Partial<Pick<PlayOptions, 'voice' | 'cues' | 'subdivision' | 'clicks'>>;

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
  /**
   * Tempo at the first tick of the current beat plate: steps once per beat during a gradual change (for the tempo
   * plate).
   */
  beatBpm: number;
  /** Song mode: a gradual change is running (the tempo moves on every tick; see sectionRamp for where it heads). */
  ramping: boolean;
  /** Song mode: endless click, the arrangement is paused. */
  hold: boolean;
  /** Even clicks per bar and their spacing in ticks (depends on the 8th-note setting, see pulseGrid). */
  pulses: number;
  ticksPerPulse: number;
}

/** A frame waiting for the moment its tick is heard. */
export type QueuedFrame = Frame & { time: number };

/** 2 = bar accent, 1 = beat, 0 = subdivision. */
export type ClickStrength = 0 | 1 | 2;

/** Where the scheduler sends its sounds and news, each with the audio-clock time it is due. */
export interface SchedulerHost {
  click(time: number, strength: ClickStrength): void;
  /** cutPrevious: the word cuts off the one before it. */
  say(word: string, time: number, cutPrevious?: boolean): void;
  /** The song is over on the bar line at `time`. */
  ended(time: number): void;
  /** A queued song took over on the bar line at `time`. */
  switched(time: number): void;
}

/** What the audio output needs to know from, and tell, the engine playing on it. */
export interface AudioOutputHost {
  /** A click is running on this output: it must not be replaced. */
  isPlaying(): boolean;
  /** A new context was made: sounds have to be played on it from now on. */
  attach(ctx: AudioContext): void;
  /** The sound was taken away while the click ran: stop it. */
  lost(): void;
}
