// Page cues for EventSong, the sibling app with the chord sheets: which section sounds now, which one comes next, and
// when. EventSong scrolls its sheet with them ("Turning pages in EventSong" in docs/guide.md). Pure: this file reads
// what the engine has reported (a frame) and never talks to the engine.

import { appConfig } from './app-config';
import type { Frame } from './audio/types';
import {
  CUE_LEAD_BARS,
  nextPartStart,
  partOf,
  secondsPerBar,
  sectionBpm,
  sectionMeter,
  sectionSeconds,
  sectionsSeconds,
  tickSeconds,
  trackParts,
  type SECTION_KINDS,
  type Section,
  type Track,
} from './track';

/** Most sections in the plan after the next one; EventSong takes as many. */
export const MAX_AHEAD = 64;
const { maxAheadMs } = appConfig.server.pageCue;

/** The kinds that have a name in EventSong: all but 'empty'. */
export type CueKind = (typeof SECTION_KINDS)[number];

/** A section as EventSong looks it up in its chord sheet. */
export interface CueSection {
  kind: CueKind;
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
  /**
   * The sections that follow `next`, in the order they will sound, each with the milliseconds until its first click at
   * the tempo of this moment. Missing when nothing is known to follow (endless click, hold, last section).
   */
  ahead?: NextSection[];
}

/**
 * The message to EventSong. The format is described in one place, "Format of a cue" in EventSong's DOCUMENTATION.md;
 * change it there first. This server adds the sender on the way (server/page-cue.ts).
 */
export interface PageCue extends SectionsAhead {
  songId: number;
  arrangementId: number;
  /** SetlistSong.position, the same number as in EventSong. */
  position: number;
  /** Names one run of the click (Play pressed, or a queued song took over), see newPlayId. */
  play: string;
  /** Increases within a run, so that a late cue can be dropped. */
  seq: number;
  /**
   * This cue carries `sections` (none: the click has no sections): the first of a run, and one every few seconds for
   * whoever has missed it.
   */
  start?: true;
  sections?: CueSection[];
  /**
   * The sender promises another cue of this run within this many milliseconds. A receiver that hears nothing for three
   * times as long counts the run as stopped. Integer, 1000–60000. Missing in a stop.
   */
  aliveMs?: number;
  /** The click was stopped or the song is over. */
  stop?: true;
}

export type CueFrame = Pick<
  Frame,
  'tick' | 'bar' | 'countIn' | 'sectionIndex' | 'barInSection' | 'cuedIndex' | 'hold' | 'bpm' | 'meter'
>;

/** What newPlayId makes, and the only thing the servers accept. */
export const PLAY_ID = /^[a-z0-9-]{1,40}$/;
export const newPlayId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const nameOf = ({ kind, n }: Section): CueSection | null => (kind === 'empty' ? null : n ? { kind, n } : { kind });

/**
 * The names of the song's sections, each once, in order. Empty ones are left out: they belong to the part before
 * them.
 */
export function cueSections(track: Track | null): CueSection[] {
  const names = new Map<string, CueSection>();
  for (const section of track?.sections ?? []) {
    const name = nameOf(section);
    if (name) names.set(`${name.kind}:${name.n ?? ''}`, name);
  }
  return [...names.values()];
}

/** Section `index` with its name; undefined for an empty one, or none. */
function playedSection({ sections }: Track, index: number | null | undefined): PlayedSection | undefined {
  const section = sections[index ?? -1];
  const name = section && nameOf(section);
  return name ? { ...name, index: index! } : undefined;
}

/**
 * Seconds from the start of section i until `bars` bars of it and of what follows have played, with a jump waiting: no
 * gradual change, and the last section (or the endless click) goes on until the jump.
 */
function secondsOfBars(track: Track, i: number, bars: number, hold: boolean): number {
  let sum = 0;
  let inSection = 0;
  for (let k = i, b = 0; b < bars; b++) {
    if (!hold && inSection === track.sections[k].bars && k + 1 < track.sections.length) {
      k++;
      inSection = 0;
    }
    sum += secondsPerBar(sectionBpm(track, k), sectionMeter(track, k));
    inSection++;
  }
  return sum;
}

/**
 * What sounds at this frame, what comes next, and the plan after that as the click plays it if nobody touches
 * anything: after a tapped section the song goes on from there, also out of the endless click. `tempoScale`: how much
 * faster than written the click plays (live tempo). `jumpBar`: bar number (Frame.bar) on which a cued section starts if
 * it was tapped, see landingBar. An approximation while the tempo changes gradually and a jump is waiting.
 */
export function sectionsAhead(track: Track, frame: CueFrame, tempoScale: number, jumpBar: number): SectionsAhead {
  const { sections } = track;
  const i = frame.sectionIndex;
  /** The first section from `from` on that is not empty, or null. */
  const namedFrom = (from: number) => nextPartStart(sections, from - 1);
  /** Seconds until the bar line at which bar number `bar` starts, at the tempo of this moment. */
  const untilBar = (bar: number) =>
    ((bar - frame.bar) * frame.meter.ticks - frame.tick) * tickSeconds(frame.bpm, frame.meter);
  const at = (target: number | null, seconds: number): NextSection | undefined => {
    const section = playedSection(track, target);
    return section && { ...section, inMs: Math.max(0, Math.round(seconds * 1000)) };
  };
  /** The plan from section `target` on, which starts in `seconds`: that one is next, the others follow it. */
  const planFrom = (target: number | null, seconds: number): Pick<SectionsAhead, 'next' | 'ahead'> => {
    const ahead = target === null ? [] : following(target, seconds);
    return { next: at(target, seconds), ...(ahead.length > 0 && { ahead }) };
  };
  /** The sections after `target`, which starts in `seconds`. */
  const following = (target: number, seconds: number): NextSection[] => {
    const list: NextSection[] = [];
    let start = Math.max(0, seconds);
    for (let k = target + 1; k < sections.length && list.length < MAX_AHEAD; k++) {
      start += sectionSeconds(track, k - 1) / tempoScale;
      if (start * 1000 > maxAheadMs) break;
      const section = at(k, start);
      if (section) list.push(section);
    }
    return list;
  };

  if (frame.countIn) {
    const first = namedFrom(i);
    const start = untilBar(1);
    const firstIn = start + sectionsSeconds(track, i, first ?? i) / tempoScale;
    if (frame.cuedIndex === null) return frame.hold ? { next: at(first, firstIn) } : planFrom(first, firstIn);
    // tapped during the count-in: the song starts as chosen, and jumps on the jump's bar
    const target = namedFrom(frame.cuedIndex);
    const landsIn = start + secondsOfBars(track, i, jumpBar - 1, frame.hold) / tempoScale;
    const jump = planFrom(target, landsIn + sectionsSeconds(track, frame.cuedIndex, target ?? 0) / tempoScale);
    if (first === null || !jump.next || jump.next.inMs <= Math.round(firstIn * 1000))
      return { next: at(first, firstIn) };
    return { next: at(first, firstIn), ahead: [jump.next, ...(jump.ahead ?? [])].slice(0, MAX_AHEAD) };
  }

  // an empty section counts as the part before it
  const parts = trackParts(track);
  const now = playedSection(track, parts[partOf(parts, i)]?.start);

  const upcoming = nextPartStart(sections, i);
  const natural =
    frame.hold || upcoming === null
      ? Infinity
      : (sectionSeconds(track, i, frame.barInSection, frame.tick) + sectionsSeconds(track, i + 1, upcoming)) /
        tempoScale;
  const { cuedIndex } = frame;
  if (cuedIndex !== null) {
    const target = namedFrom(cuedIndex);
    // the next section is cued by itself, too: then it comes when this one is over
    const wait = untilBar(jumpBar) + sectionsSeconds(track, cuedIndex, target ?? cuedIndex) / tempoScale;
    return { now, ...planFrom(target, target === upcoming ? Math.min(natural, wait) : wait) };
  }
  return { now, ...planFrom(natural === Infinity ? null : upcoming, natural) };
}

/**
 * The bar on which a tapped section starts: it is announced on the bar line after the tap and starts CUE_LEAD_BARS
 * later. A tap just before a bar line is announced one bar later than that; `bar` (the bar now) moves the estimate on
 * then.
 */
export const landingBar = (tappedInBar: number, bar: number) =>
  Math.max(Math.max(0, tappedInBar) + 1 + CUE_LEAD_BARS, bar + 1);
