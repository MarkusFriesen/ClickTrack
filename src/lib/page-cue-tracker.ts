// Decides when EventSong needs a page cue (page-cue.ts): fed with every frame of the click, it answers with the cue to
// send, or with nothing.

import { appConfig } from './app-config';
import {
  cueSections,
  landingBar,
  newPlayId,
  sectionsAhead,
  type CueFrame,
  type NextSection,
  type PageCue,
  type SectionsAhead,
} from './page-cue';
import { tickSeconds } from './track';
import type { SetlistSong } from './types';

const { materialMs, minGapMs, planGapMs, aliveMs, frameSlackMs, namesMs } = appConfig.pageCues;

/**
 * Whether a cue has to go out with this frame to keep the promise of the last one (PageCue.aliveMs), though it has
 * nothing new to say: the next frame would be too late. Frames come with every tick (0.05 to 2 s), also while the page
 * is hidden (ClickEngine.pump). Where the browser allows no worker, a hidden page gets them about once a second; that
 * and a lost cue or two are covered by the receiver waiting three times as long as promised.
 */
export const heartbeatDue = (sentAt: number, at: number, { bpm, meter }: Pick<CueFrame, 'bpm' | 'meter'>) =>
  at + tickSeconds(bpm, meter) * 1000 + frameSlackMs > sentAt + aliveMs;

export type CueSong = Pick<SetlistSong, 'songId' | 'arrangementId' | 'position' | 'track'>;

export interface CueInput {
  /** What is heard now; null: the click does not run. */
  frame: CueFrame | null;
  songs: readonly CueSong[];
  /** The song on the stage, and the one that takes over on the next bar line. */
  index: number;
  queued: number | null;
  tempoScale: number;
  /** Time of the frame in ms, on any steady clock. */
  at: number;
}

interface Run {
  index: number;
  /** As it was when the run started: that is what the engine plays, whatever is edited meanwhile. */
  song: CueSong;
  play: string;
  /** Number of the last cue. */
  seq: number;
  bar: number;
  tick: number;
  /** The cued section and the bar in which it was cued. */
  cued: { index: number; inBar: number } | null;
  /** What the last cue said, and when. */
  sent: { plan: SectionsAhead; at: number } | null;
  /** When the sections were last named. */
  namedAt: number;
}

export class CueTracker {
  private run: Run | null = null;

  step(input: CueInput): PageCue | null {
    const { frame, index, queued, songs, at } = input;
    if (!frame) return this.stop();
    // a queued song can only have taken over from one that was heard; the first frames are those of the stage's song
    if (this.isNewRun(frame, index, queued)) this.begin(songs, this.run ? (queued ?? index) : index);
    const { run } = this;
    if (!run) return null;
    run.bar = frame.bar;
    run.tick = frame.tick;
    const { plan, newlyCued } = this.look(run, frame, input.tempoScale);
    const due = !run.sent || heartbeatDue(run.sent.at, at, frame);
    return due || newlyCued || this.changed(run, plan, at) ? this.cue(run, plan, at) : null;
  }

  /** The click stopped, or cues are switched off. */
  stop(): PageCue | null {
    const { run } = this;
    this.run = null;
    return run && { ...this.head(run, run.seq + 1), stop: true };
  }

  /**
   * Within a run the bars only count up. A queued song that takes over starts again at its count-in; without one it can
   * go on at the same bar number, then the stage's song has changed on a bar line.
   */
  private isNewRun(frame: CueFrame, index: number, queued: number | null): boolean {
    const { run } = this;
    if (!run) return true;
    if (frame.bar < run.bar || (frame.bar === run.bar && frame.tick < run.tick)) return true;
    return frame.tick === 0 && queued === null && index !== run.index;
  }

  private begin(songs: readonly CueSong[], index: number): void {
    const song = songs[index];
    this.run = song
      ? { index, song, play: newPlayId(), seq: 0, bar: 0, tick: 0, cued: null, sent: null, namedAt: 0 }
      : null;
  }

  private look(run: Run, frame: CueFrame, tempoScale: number): { plan: SectionsAhead; newlyCued: boolean } {
    const { track } = run.song;
    // only a click: EventSong shows the song, nothing more
    if (!track?.sections.length) return { plan: {}, newlyCued: false };
    const newlyCued = frame.cuedIndex !== null && run.cued?.index !== frame.cuedIndex;
    if (frame.cuedIndex === null) run.cued = null;
    else if (newlyCued) run.cued = { index: frame.cuedIndex, inBar: frame.bar };
    const jumpBar = landingBar(run.cued?.inBar ?? frame.bar, frame.bar);
    return { plan: sectionsAhead(track, frame, tempoScale, jumpBar), newlyCued };
  }

  private changed({ sent }: Run, { now, next, ahead }: SectionsAhead, at: number): boolean {
    if (!sent) return true;
    const { plan } = sent;
    if (now?.index !== plan.now?.index || next?.index !== plan.next?.index) return true;
    const since = at - sent.at;
    /** Another section than the last cue said, or another time for it. */
    const moved = (a?: NextSection, b?: NextSection) =>
      a?.index !== b?.index || (a && b ? Math.abs(since + a.inMs - b.inMs) > materialMs : false);
    if (since >= minGapMs && moved(next, plan.next)) return true;
    // a new tempo shows most at the end of the plan
    return since >= planGapMs && (ahead?.length !== plan.ahead?.length || moved(ahead?.at(-1), plan.ahead?.at(-1)));
  }

  private cue(run: Run, plan: SectionsAhead, at: number): PageCue {
    const naming = !run.sent || at - run.namedAt >= namesMs;
    if (naming) run.namedAt = at;
    run.seq++;
    run.sent = { plan, at };
    return {
      ...this.head(run, run.seq),
      ...(naming && { start: true, sections: cueSections(run.song.track) }),
      ...plan,
      aliveMs,
    };
  }

  private head({ song, play }: Run, seq: number): Pick<PageCue, keyof Omit<CueSong, 'track'> | 'play' | 'seq'> {
    const { songId, arrangementId, position } = song;
    return { songId, arrangementId, position, play, seq };
  }
}
