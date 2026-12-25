// Page cues for EventSong, the sibling app with the chord sheets: which section sounds now, which one comes next, and
// when. EventSong scrolls its sheet with them (see "Turning pages in EventSong" in README.md). Pure: this file reads
// what the engine has reported (a frame) and never talks to the engine.

import type { Frame } from './audio/types';
import { CUE_LEAD_BARS, sectionSeconds, tickSeconds, type SectionKind, type Track } from './track';

/** A section as EventSong looks it up in its chord sheet. */
export interface CueSection {
  kind: SectionKind;
  n?: number;
}

/** A section of the playing song. `index`: its place in the track, which tells a repeated chorus from the first one. */
export interface PlayedSection extends CueSection {
  index: number;
}

export interface NextSection extends PlayedSection {
  /** Milliseconds until its first click. */
  inMs: number;
}

export interface SectionsAhead {
  /** Sounding now; absent during the count-in. */
  now?: PlayedSection;
  /** Absent when nothing is known: endless click, last section. */
  next?: NextSection;
}

/** The message to EventSong. */
export interface PageCue extends SectionsAhead {
  songId: number;
  arrangementId: number;
  /** SetlistSong.position, the same number as in EventSong. */
  position: number;
  /** Names one run of the click (Play pressed, or a queued song took over). */
  play: string;
  /** Increases within a run, so that a late cue can be dropped. */
  seq: number;
  /** First cue of a run; it carries the sections of the song in order. */
  start?: true;
  sections?: CueSection[];
  /** The click was stopped or the song is over. */
  stop?: true;
}

export type CueFrame = Pick<
  Frame,
  'tick' | 'bar' | 'countIn' | 'sectionIndex' | 'barInSection' | 'cuedIndex' | 'hold' | 'bpm' | 'meter'
>;

const nameOf = ({ kind, n }: CueSection): CueSection => (n ? { kind, n } : { kind });

/** The song's sections in order. Empty ones are left out: they belong to the part before them. */
export const cueSections = (track: Track | null): CueSection[] =>
  (track?.sections ?? []).filter((s) => s.kind !== 'empty').map(nameOf);

/** The first section from i on that is not empty, or null. */
function realFrom(track: Track, i: number): number | null {
  const found = track.sections.findIndex((s, j) => j >= i && s.kind !== 'empty');
  return found < 0 ? null : found;
}

/** Seconds of the sections from i up to (not including) j. */
function secondsBetween(track: Track, i: number, j: number): number {
  let sum = 0;
  for (let k = i; k < j; k++) sum += sectionSeconds(track, k);
  return sum;
}

/**
 * What sounds at this frame and what comes next. `tempoScale`: how much faster than written the click plays (live
 * tempo). `jumpBar`: bar number (Frame.bar) on which a cued section starts if it was tapped, see landingBar. An
 * approximation while the tempo changes gradually and a jump is waiting.
 */
export function sectionsAhead(track: Track, frame: CueFrame, tempoScale: number, jumpBar: number): SectionsAhead {
  const { sections } = track;
  const i = frame.sectionIndex;
  /** Seconds until the bar line at which bar number `bar` starts, at the tempo of this moment. */
  const untilBar = (bar: number) =>
    ((bar - frame.bar) * frame.meter.ticks - frame.tick) * tickSeconds(frame.bpm, frame.meter);
  const at = (target: number | null, seconds: number): NextSection | undefined =>
    target === null
      ? undefined
      : { ...nameOf(sections[target]), index: target, inMs: Math.max(0, Math.round(seconds * 1000)) };

  if (frame.countIn) {
    const first = realFrom(track, i);
    return { next: at(first, untilBar(1) + secondsBetween(track, i, first ?? i) / tempoScale) };
  }

  // an empty section counts as the part before it
  let part = i;
  while (part >= 0 && sections[part]?.kind === 'empty') part--;
  const now = part >= 0 && sections[part] ? { ...nameOf(sections[part]), index: part } : undefined;

  const following = realFrom(track, i + 1);
  const natural =
    frame.hold || following === null
      ? Infinity
      : (sectionSeconds(track, i, frame.barInSection, frame.tick) + secondsBetween(track, i + 1, following)) /
        tempoScale;
  const { cuedIndex } = frame;
  if (cuedIndex !== null) {
    const target = realFrom(track, cuedIndex);
    // the next section is cued by itself, too: then it comes when this one is over
    const wait = untilBar(jumpBar) + secondsBetween(track, cuedIndex, target ?? cuedIndex) / tempoScale;
    return { now, next: at(target, target === following ? Math.min(natural, wait) : wait) };
  }
  return { now, next: natural === Infinity ? undefined : at(following, natural) };
}

/**
 * The bar on which a tapped section starts: it is announced on the bar line after the tap and starts CUE_LEAD_BARS
 * later. A tap just before a bar line is announced one bar later than that; `bar` (the bar now) moves the estimate on
 * then.
 */
export const landingBar = (tappedInBar: number, bar: number) =>
  Math.max(Math.max(0, tappedInBar) + 1 + CUE_LEAD_BARS, bar + 1);
