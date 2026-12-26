// The way of the page cues out of the browser, the same to a hub on this computer (client/eventSongHub.ts) and to this
// app's server (client/api.ts): in order, and a stop until it has arrived. Pure: the requests are passed in.

import type { PageCue } from './page-cue';
import { agedCue } from './page-cue-check';

/** Waits before a stop that did not arrive is sent again; the last one repeats. */
const STOP_RETRY_MS = [500, 1000, 2000];
/** After this long a stop is given up; the receiver has noticed the silence by then (PageCue.aliveMs). */
const STOP_RETRY_FOR_MS = 30_000;

/** What became of a cue. lost: it may get through later; refused: the receiver does not want it, now or later. */
export type CueFate = 'arrived' | 'lost' | 'refused';

/** The answer to a request with a cue, by its HTTP status (0: none came). */
export const fateOf = (status: number): CueFate =>
  status >= 200 && status < 300
    ? 'arrived'
    : status >= 400 && status < 500 && status !== 408 && status !== 429
      ? 'refused'
      : 'lost';

/**
 * How long to wait before a lost cue is sent again; null: not at all. Only a stop is: nothing follows it that would
 * correct the devices, which play on by the plan of the last cue. After any other cue the next one comes soon.
 * `tries`: how often it was sent; `waited`: ms since it was due.
 */
export function retryDelay(cue: PageCue, tries: number, waited: number): number | null {
  if (!cue.stop) return null;
  const delay = STOP_RETRY_MS[Math.min(tries, STOP_RETRY_MS.length) - 1];
  return waited + delay <= STOP_RETRY_FOR_MS ? delay : null;
}

interface Waiting {
  cue: PageCue;
  since: number;
  tries: number;
}

/**
 * Sends cues one after the other, so they arrive in order. While one is on its way only the latest waits: older ones
 * say nothing any more. A lost stop is sent again until it arrives or a newer cue, which is always of a newer run,
 * takes its place. Another lost cue is not, but what the first cue of a run carries (its sections) goes with the next
 * one that arrives.
 */
export class CueQueue {
  private busy = false;
  private waiting: Waiting | null = null;
  private opening: Pick<PageCue, 'play' | 'sections'> | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;

  /** `post` never throws, and gives up after some time: until then the next cue has to wait. */
  constructor(
    private readonly post: (cue: PageCue) => Promise<CueFate>,
    private readonly now: () => number = () => performance.now(),
  ) {}

  push(cue: PageCue): void {
    clearTimeout(this.retry);
    if (cue.start) this.opening = { play: cue.play, sections: cue.sections };
    this.waiting = { cue, since: this.now(), tries: 0 };
    if (!this.busy) void this.send();
  }

  /**
   * The last cue of a page that is being closed: it cannot wait for the one on its way. It is queued all the same, as
   * the browser may keep the page and bring it back; a cue that arrives twice is dropped by its number.
   */
  pushLast(cue: PageCue): void {
    if (this.busy) void this.post(cue);
    this.push(cue);
  }

  private async send(): Promise<void> {
    this.busy = true;
    while (this.waiting) {
      const sending = this.waiting;
      this.waiting = null;
      const { cue, since } = sending;
      const { opening } = this;
      const opens = opening?.play === cue.play && !cue.stop;
      const aged = agedCue(cue, this.now() - since);
      const fate = await this.post(opens ? { ...aged, start: true, sections: opening.sections } : aged);
      if (fate === 'arrived' && this.opening === opening && opens) this.opening = null;
      if (fate === 'lost' && !this.waiting) this.sendAgain({ ...sending, tries: sending.tries + 1 });
    }
    this.busy = false;
  }

  private sendAgain(lost: Waiting): void {
    const delay = retryDelay(lost.cue, lost.tries, this.now() - lost.since);
    if (delay === null) return;
    this.retry = setTimeout(() => {
      this.waiting = lost;
      void this.send();
    }, delay);
  }
}

/** Sends a cue without anybody waiting for it. `leaving`: the page is being closed. */
export type CueSender = (eventId: number, cue: PageCue, leaving?: boolean) => void;

/** One queue per service. */
export function cueSender(post: (eventId: number, cue: PageCue) => Promise<CueFate>): CueSender {
  const queues = new Map<number, CueQueue>();
  return (eventId, cue, leaving = false) => {
    let queue = queues.get(eventId);
    if (!queue) queues.set(eventId, (queue = new CueQueue((c) => post(eventId, c))));
    if (leaving) queue.pushLast(cue);
    else queue.push(cue);
  };
}
