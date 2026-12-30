// When the beamer shows which slide. The stage works out the slides of the whole rest of the song with the time of
// each, and the beamer window follows that by itself: it stays right when the stage's window is covered or slow.

import { appConfig } from '../app-config';
import { sectionsAhead, type CueFrame } from '../page-cue';
import { sectionSeconds, trackParts, type Track } from '../track';
import type { Slide } from './slides';

export interface BeamerCue {
  /** Date.now() time from which it is shown: the clock that both windows share. */
  at: number;
  /** Index of the section in the track; -1 after the end. */
  section: number;
  /** 0-based slide of the section, and how many it has (0: nothing to show, the beamer is black). */
  slide: number;
  of: number;
  lines: Slide;
}

export const blankCue = (section: number, at: number): BeamerCue => ({ at, section, slide: 0, of: 0, lines: [] });
export const slideCue = (slides: readonly Slide[][], section: number, slide: number, at: number): BeamerCue =>
  slides[section]?.[slide]
    ? { at, section, slide, of: slides[section].length, lines: slides[section][slide] }
    : blankCue(section, at);

/** The cue that counts at a moment, or null before the first one. */
export function cueAt(cues: readonly BeamerCue[], now: number): BeamerCue | null {
  let shown: BeamerCue | null = null;
  for (const cue of cues) {
    if (cue.at > now) break;
    shown = cue;
  }
  return shown;
}

/** The slides of one part of the song, spread evenly over its length. */
function partCues(slides: readonly Slide[][], section: number, at: number, ms: number): BeamerCue[] {
  const count = slides[section].length;
  if (!count) return [blankCue(section, at)];
  return slides[section].map((_, i) => slideCue(slides, section, i, at + (i * ms) / count));
}

export interface TimelineInput {
  track: Track;
  /** The slides per section, see songSlides. */
  slides: readonly Slide[][];
  /** What is heard now, and the Date.now() time of it. */
  frame: CueFrame;
  now: number;
  /** As in sectionsAhead (page-cue.ts). */
  tempoScale: number;
  jumpBar: number;
  /** The words change this long before they are sung. */
  leadMs: number;
  /** The timeline until now: in the endless click the slide it had reached stays. */
  before: readonly BeamerCue[];
}

/** The slides from the current section to the end of the song. In the endless click the current one stays. */
export function songTimeline(input: TimelineInput): BeamerCue[] {
  const { track, slides, frame, now, tempoScale, leadMs } = input;
  const parts = trackParts(track);
  /** Milliseconds of the sections from i up to (not including) j. */
  const msBetween = (i: number, j: number) => {
    let seconds = 0;
    for (let k = i; k < j; k++) seconds += sectionSeconds(track, k);
    return (seconds / tempoScale) * 1000;
  };
  const { now: current, next } = sectionsAhead(track, frame, tempoScale, input.jumpBar);
  const cues: BeamerCue[] = [];
  let endsAt = now;

  if (!current)
    cues.push(blankCue(-1, 0)); // count-in: black for as long as it takes
  else if (frame.hold) {
    const reached = input.before.findLast((c) => c.section === current.index && c.at <= now);
    cues.push(reached ?? slideCue(slides, current.index, 0, now));
  } else {
    const part = parts.find((p) => p.start === current.index)!;
    const i = frame.sectionIndex;
    const rest = (sectionSeconds(track, i, frame.barInSection, frame.tick) / tempoScale) * 1000;
    endsAt = now + rest + msBetween(i + 1, part.end);
    const length = msBetween(part.start, part.end);
    cues.push(...partCues(slides, part.start, endsAt - length - leadMs, length));
  }

  if (next) {
    let at = now + next.inMs;
    // a section that was tapped can start before this one is over
    while (cues.length > 1 && cues[cues.length - 1].at >= at - leadMs) cues.pop();
    for (const part of parts.filter((p) => p.start >= next.index)) {
      const length = msBetween(part.start, part.end);
      cues.push(...partCues(slides, part.start, at - leadMs, length));
      at += length;
    }
    endsAt = at;
  }
  // the last words stay until the last bar is over
  if (next || !frame.hold) cues.push(blankCue(-1, endsAt));
  return cues;
}

/** Whether the beamer would show the same with both: the same slides, those still to come at about the same time. */
export function sameTimeline(a: readonly BeamerCue[], b: readonly BeamerCue[], now: number): boolean {
  // slides that are over do not count
  const open = (cues: readonly BeamerCue[]) =>
    cues.slice(
      Math.max(
        0,
        cues.findLastIndex((c) => c.at <= now),
      ),
    );
  const [x, y] = [open(a), open(b)];
  return (
    x.length === y.length &&
    x.every((cue, i) => {
      const other = y[i];
      return (
        cue.section === other.section &&
        cue.slide === other.slide &&
        cue.lines.join('\n') === other.lines.join('\n') &&
        ((cue.at <= now && other.at <= now) || Math.abs(cue.at - other.at) <= appConfig.beamer.materialMs)
      );
    })
  );
}

/** A slide chosen by hand, and when. */
export interface ManualCue {
  cue: BeamerCue;
  since: number;
}

/** Times move by a few milliseconds from frame to frame: a section that started this long after a tap is not new. */
const JITTER_MS = 50;

/** The timeline with a slide chosen by hand: it stays until the next section starts, then the song leads again. */
export function withManual(cues: readonly BeamerCue[], manual: ManualCue | null): BeamerCue[] {
  if (!manual) return [...cues];
  const from = cues.findIndex((c) => c.slide === 0 && c.at > manual.since + JITTER_MS);
  return [manual.cue, ...(from < 0 ? [] : cues.slice(from))];
}

/**
 * The slide before or after the shown one in the order of the song, past sections without words. `start`: the section
 * to begin with when nothing is shown yet.
 */
export function stepSlide(
  slides: readonly Slide[][],
  shown: BeamerCue | null,
  step: -1 | 1,
  start: number,
): { section: number; slide: number } | null {
  const all = slides.flatMap((s, section) => s.map((_, slide) => ({ section, slide })));
  if (!shown || shown.section < 0) return step > 0 ? (all.find((s) => s.section >= start) ?? null) : null;
  if (shown.of) {
    const i = all.findIndex((s) => s.section === shown.section && s.slide === shown.slide);
    return all[i + step] ?? null;
  }
  return (
    (step > 0 ? all.find((s) => s.section > shown.section) : all.findLast((s) => s.section < shown.section)) ?? null
  );
}
