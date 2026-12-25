// Follows the frames of the click for the beamer: which song they belong to and which slides are due.

import { landingBar, type CueFrame } from '../page-cue';
import type { SetlistSong } from '../types';
import { songSlides, type Slide } from './slides';
import { songTimeline, type BeamerCue } from './timeline';

export type BeamerSong = Pick<SetlistSong, 'songId' | 'title' | 'track' | 'lyrics'>;

export interface RunInput {
  /** What is heard now; null: the click does not run. */
  frame: CueFrame | null;
  songs: readonly BeamerSong[];
  /** The song on the stage, and the one that takes over on the next bar line. */
  index: number;
  queued: number | null;
}

interface Run {
  index: number;
  /** As it was when it started: that is what the engine plays, whatever is edited meanwhile. */
  song: BeamerSong;
  slides: Slide[][];
  frame: CueFrame;
  /** The cued section and the bar in which it was cued. */
  cued: { index: number; inBar: number } | null;
  cues: BeamerCue[];
}

/** The slides of a song, none for one without sections. */
export const slidesOf = (song: BeamerSong | undefined): Slide[][] =>
  song?.track ? songSlides(song.track, song.lyrics) : [];

export class SongRun {
  private run: Run | null = null;

  /** The song that plays, with its slides. */
  get playing(): Pick<Run, 'song' | 'slides'> | null {
    return this.run;
  }

  /** Takes a new frame. True: another song (or the same one again) has started, or the click has stopped. */
  follow({ frame, songs, index, queued }: RunInput): boolean {
    const { run } = this;
    if (!frame) {
      this.run = null;
      return run !== null;
    }
    const isNew = this.isNewRun(frame, index, queued);
    if (isNew) {
      const at = queued ?? index;
      const song = songs[at];
      this.run = song ? { index: at, song, slides: slidesOf(song), frame, cued: null, cues: [] } : null;
    }
    if (!this.run) return isNew;
    this.run.frame = frame;
    const { cuedIndex, bar } = frame;
    if (cuedIndex === null) this.run.cued = null;
    else if (this.run.cued?.index !== cuedIndex) this.run.cued = { index: cuedIndex, inBar: bar };
    return isNew;
  }

  /** The slides from now to the end of the song; `now`: the Date.now() time of the latest frame. */
  timeline(now: number, tempoScale: number, leadMs: number): BeamerCue[] {
    const { run } = this;
    if (!run?.song.track?.sections.length) return [];
    const { frame, slides, cued, cues: before } = run;
    const jumpBar = landingBar(cued?.inBar ?? frame.bar, frame.bar);
    run.cues = songTimeline({ track: run.song.track, slides, frame, now, tempoScale, jumpBar, leadMs, before });
    return run.cues;
  }

  /** As in CueTracker (page-cue-tracker.ts): bars only count up within a run; a song can take over at the same bar. */
  private isNewRun(frame: CueFrame, index: number, queued: number | null): boolean {
    const { run } = this;
    if (!run) return true;
    if (frame.bar < run.frame.bar || (frame.bar === run.frame.bar && frame.tick < run.frame.tick)) return true;
    return frame.tick === 0 && queued === null && index !== run.index;
  }
}
