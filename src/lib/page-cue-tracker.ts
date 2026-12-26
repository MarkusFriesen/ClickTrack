// Decides when EventSong needs a page cue (page-cue.ts): fed with every frame of the click, it answers with the cue to
// send, or with nothing.

import {
  landingBar,
  cueSections,
  sectionsAhead,
  type CueFrame,
  type NextSection,
  type PageCue,
  type SectionsAhead,
} from './page-cue';
import { tickSeconds, type Track } from './track';

/** A new time for the next section is passed on when it differs by more than this. */
const MATERIAL_MS = 250;
/** While the tempo slides the time changes with every click: at most one cue in this time. */
const MIN_GAP_MS = 250;
/**
 * The same when only the plan after the next section has changed: devices need it when they lose the connection, not
 * right away. A small change of tempo adds up to seconds at the end of a song.
 */
const PLAN_GAP_MS = 1000;

/** While a song plays, a cue goes out at least this often, and says so (PageCue.aliveMs). */
const ALIVE_MS = 4000;
/** Room for a frame that comes a little late. */
const FRAME_SLACK_MS = 250;

/**
 * Whether a cue has to go out with this frame to keep the promise of the last one (PageCue.aliveMs), though it has
 * nothing new to say: the next frame would be too late. Frames come with every tick (0.05 to 2 s), also while the page
 * is hidden (ClickEngine.pump). Where the browser allows no worker, a hidden page gets them about once a second; that
 * and a lost cue or two are covered by the receiver waiting three times as long as promised.
 */
export const heartbeatDue = (sentAt: number, at: number, { bpm, meter }: Pick<CueFrame, 'bpm' | 'meter'>) =>
  at + tickSeconds(bpm, meter) * 1000 + FRAME_SLACK_MS > sentAt + ALIVE_MS;

export interface CueSong {
  songId: number;
  arrangementId: number;
  position: number;
  track: Track | null;
}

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
  seq: number;
  bar: number;
  tick: number;
  /** The cued section and the bar in which it was cued. */
  cued: { index: number; inBar: number } | null;
  /** What the last cue said, and when. */
  sent: { plan: SectionsAhead; at: number } | null;
}

const newPlayId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export class CueTracker {
  private run: Run | null = null;

  step(input: CueInput): PageCue | null {
    const { frame, index, queued, songs, tempoScale, at } = input;
    if (!frame) return this.stop();
    if (this.isNewRun(frame, index, queued)) this.begin(songs, queued ?? index);
    const { run } = this;
    if (!run) return null;
    run.bar = frame.bar;
    run.tick = frame.tick;
    const { track } = run.song;
    const due = !run.sent || heartbeatDue(run.sent.at, at, frame);
    // only a click: EventSong shows the song, nothing more
    if (!track?.sections.length) return due ? this.cue(run, {}, at) : null;

    const newlyCued = frame.cuedIndex !== null && run.cued?.index !== frame.cuedIndex;
    if (frame.cuedIndex === null) run.cued = null;
    else if (newlyCued) run.cued = { index: frame.cuedIndex, inBar: frame.bar };
    const plan = sectionsAhead(track, frame, tempoScale, landingBar(run.cued?.inBar ?? frame.bar, frame.bar));
    return due || newlyCued || this.changed(run, plan, at) ? this.cue(run, plan, at) : null;
  }

  /** The click stopped, or cues are switched off. */
  stop(): PageCue | null {
    const { run } = this;
    this.run = null;
    return run?.sent ? { ...this.head(run), stop: true } : null;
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
    this.run = song ? { index, song, play: newPlayId(), seq: 0, bar: 0, tick: 0, cued: null, sent: null } : null;
  }

  private changed({ sent }: Run, { now, next, ahead }: SectionsAhead, at: number): boolean {
    if (!sent) return true;
    const { plan } = sent;
    if (now?.index !== plan.now?.index || next?.index !== plan.next?.index) return true;
    const since = at - sent.at;
    /** Another section than the last cue said, or another time for it. */
    const moved = (a?: NextSection, b?: NextSection) =>
      a?.index !== b?.index || (a && b ? Math.abs(since + a.inMs - b.inMs) > MATERIAL_MS : false);
    if (since >= MIN_GAP_MS && moved(next, plan.next)) return true;
    // a new tempo shows most at the end of the plan
    return since >= PLAN_GAP_MS && (ahead?.length !== plan.ahead?.length || moved(ahead?.at(-1), plan.ahead?.at(-1)));
  }

  private cue(run: Run, plan: SectionsAhead, at: number): PageCue {
    const first = run.seq === 0;
    run.sent = { plan, at };
    return {
      ...this.head(run),
      ...(first && { start: true, sections: cueSections(run.song.track) }),
      ...plan,
      aliveMs: ALIVE_MS,
    };
  }

  private head(run: Run): Pick<PageCue, 'songId' | 'arrangementId' | 'position' | 'play' | 'seq'> {
    const { songId, arrangementId, position } = run.song;
    return { songId, arrangementId, position, play: run.play, seq: ++run.seq };
  }
}
