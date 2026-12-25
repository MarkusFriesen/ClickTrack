// The stage's side of the beamer: turns the frames of the click and the operator's taps into what is shown, and sends
// it to the beamer window. It only reads what the engine has reported; the audio does not know about it.

import { BEAMER_CHANNEL, EMPTY_STATE, type BeamerMessage, type BeamerState } from '@/lib/beamer/messages';
import { SongRun, slidesOf, type RunInput } from '@/lib/beamer/song-run';
import {
  cueAt,
  sameTimeline,
  slideCue,
  stepSlide,
  withManual,
  type BeamerCue,
  type ManualCue,
} from '@/lib/beamer/timeline';
import { openBeamerWindow } from './beamerWindow';

export interface ShowInput extends RunInput {
  /** Where the song would start: the first slide chosen by hand while nothing plays. */
  startIndex: number;
  tempoScale: number;
  leadMs: number;
}

export interface ShowStatus {
  /** The operator uses the beamer: its controls are on the stage. */
  active: boolean;
  /** A beamer window is there. */
  open: boolean;
  /** The window fills its screen. */
  full: boolean;
  /** The browser did not let the window open. */
  blocked: boolean;
  state: BeamerState;
}

export const NO_SHOW: ShowStatus = { active: false, open: false, full: false, blocked: false, state: EMPTY_STATE };

export class BeamerShow {
  private status = NO_SHOW;
  private readonly listeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;
  private readonly run = new SongRun();
  private input: ShowInput | null = null;
  private cues: BeamerCue[] = [];
  private manual: ManualCue | null = null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getStatus = (): ShowStatus => this.status;

  /** From the moment the stage is on screen; the returned function ends it and leaves the beamer black. */
  connect(): () => void {
    if (typeof BroadcastChannel === 'undefined') return () => undefined;
    const channel = new BroadcastChannel(BEAMER_CHANNEL);
    this.channel = channel;
    channel.onmessage = (e: MessageEvent<BeamerMessage>) => this.receive(e.data);
    this.post({ type: 'ping' }); // a beamer window may be there from before
    const goBlack = () => this.post({ type: 'state', state: EMPTY_STATE });
    window.addEventListener('pagehide', goBlack);
    return () => {
      window.removeEventListener('pagehide', goBlack);
      goBlack();
      channel.close();
      this.channel = null;
    };
  }

  /** With every frame, and when anything else on the stage changes. */
  update(input: ShowInput): void {
    const before = this.input;
    this.input = input;
    const turned = this.run.follow(input);
    // a slide chosen by hand belongs to the song and the run in which it was chosen
    if (turned || (!input.frame && input.index !== before?.index)) this.manual = null;
    if (this.status.active) this.refresh();
  }

  async open(): Promise<void> {
    this.set({ active: true });
    this.refresh();
    this.set({ blocked: !(await openBeamerWindow()) });
  }

  close(): void {
    this.post({ type: 'state', state: EMPTY_STATE }); // a window opened by hand may not close itself
    this.post({ type: 'close' });
    this.manual = null;
    this.set({ ...NO_SHOW });
  }

  toggleBlack(): void {
    this.publish({ ...this.status.state, black: !this.status.state.black });
  }

  /** One slide on or back by hand. */
  step(step: -1 | 1): void {
    const target = this.target(step);
    if (!target) return;
    const now = Date.now();
    this.manual = { cue: slideCue(this.slides(), target.section, target.slide, now), since: now };
    this.compose(now);
  }

  canStep(step: -1 | 1): boolean {
    return this.target(step) !== null;
  }

  private target(step: -1 | 1) {
    return stepSlide(this.slides(), cueAt(this.status.state.cues, Date.now()), step, this.input?.startIndex ?? 0);
  }

  private slides() {
    return this.run.playing?.slides ?? slidesOf(this.input?.songs[this.input.index]);
  }

  /** Works out the slides anew. */
  private refresh(): void {
    if (!this.input) return;
    const now = Date.now();
    this.cues = this.run.timeline(now, this.input.tempoScale, this.input.leadMs);
    this.compose(now);
  }

  private compose(now: number): void {
    const { input, status } = this;
    const cues = withManual(this.cues, this.manual);
    const song = this.run.playing?.song ?? input?.songs[input.index];
    const title = song?.title ?? '';
    const credits = song?.lyrics?.credits;
    const { state } = status;
    if (title === state.title && credits === state.credits && sameTimeline(cues, state.cues, now)) return;
    this.publish({ title, credits, black: state.black, cues });
  }

  private publish(state: BeamerState): void {
    this.set({ state });
    this.post({ type: 'state', state });
  }

  private receive(message: BeamerMessage): void {
    if (message.type === 'hello') {
      this.set({ active: true, open: true, full: message.full, blocked: false });
      this.refresh();
      this.post({ type: 'state', state: this.status.state });
    } else if (message.type === 'bye') this.set({ open: false });
  }

  private post(message: BeamerMessage): void {
    this.channel?.postMessage(message);
  }

  private set(patch: Partial<ShowStatus>): void {
    this.status = { ...this.status, ...patch };
    this.listeners.forEach((l) => l());
  }
}
