// Page cues for EventSong, the sibling app with the chord sheets: which section sounds now, which one comes next, and
// when. EventSong scrolls its sheet with them (see "Turning pages in EventSong" in README.md). Pure: this file reads
// what the engine has reported (a frame) and never talks to the engine.

import { appConfig } from './app-config';
import type { Frame } from './audio/types';
import {
  CUE_LEAD_BARS,
  nextPartStart,
  partOf,
  sectionSeconds,
  sectionsSeconds,
  tickSeconds,
  trackParts,
  type SECTION_KINDS,
  type Section,
  type Track,
} from './track';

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
  /** This cue carries `sections`: the first of a run, and one every few seconds for whoever has missed it. */
  start?: true;
  sections?: CueSection[];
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
  return [...names.values()].slice(0, appConfig.server.pageCue.maxSections);
}

function playedSection({ sections }: Track, index: number | undefined): PlayedSection | undefined {
  const name = index !== undefined && sections[index] ? nameOf(sections[index]) : null;
  return name && index !== undefined ? { ...name, index } : undefined;
}

/**
 * What sounds at this frame and what comes next. `tempoScale`: how much faster than written the click plays (live
 * tempo). `jumpBar`: bar number (Frame.bar) on which a cued section starts if it was tapped, see landingBar. An
 * approximation while the tempo changes gradually and a jump is waiting.
 */
export function sectionsAhead(track: Track, frame: CueFrame, tempoScale: number, jumpBar: number): SectionsAhead {
  const { sections } = track;
  const i = frame.sectionIndex;
  /** The first section from i on that is not empty, or null. */
  const namedFrom = (from: number) => nextPartStart(sections, from - 1);
  /** Seconds until the bar line at which bar number `bar` starts, at the tempo of this moment. */
  const untilBar = (bar: number) =>
    ((bar - frame.bar) * frame.meter.ticks - frame.tick) * tickSeconds(frame.bpm, frame.meter);
  const at = (target: number | null, seconds: number): NextSection | undefined => {
    const section = playedSection(track, target ?? undefined);
    return section && { ...section, inMs: Math.max(0, Math.round(seconds * 1000)) };
  };

  if (frame.countIn) {
    const first = namedFrom(i);
    return { next: at(first, untilBar(1) + sectionsSeconds(track, i, first ?? i) / tempoScale) };
  }

  // an empty section counts as the part before it
  const parts = trackParts(track);
  const now = playedSection(track, parts[partOf(parts, i)]?.start);

  const following = nextPartStart(sections, i);
  const natural =
    frame.hold || following === null
      ? Infinity
      : (sectionSeconds(track, i, frame.barInSection, frame.tick) + sectionsSeconds(track, i + 1, following)) /
        tempoScale;
  const { cuedIndex } = frame;
  if (cuedIndex !== null) {
    const target = namedFrom(cuedIndex);
    // the next section is cued by itself, too: then it comes when this one is over
    const wait = untilBar(jumpBar) + sectionsSeconds(track, cuedIndex, target ?? cuedIndex) / tempoScale;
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
