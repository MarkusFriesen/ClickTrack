// EventSong running on this computer as a "hub": page cues go to it straight from the browser, without the internet
// and without this app's server. Pure: the requests are in client/eventSongHub.ts.

import type { PageCue } from './page-cue';
import { agedCue } from './page-cue-check';

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

/**
 * The hub's address as typed, without a trailing slash; null when it is not http on this very computer with a port.
 * Nothing else is allowed, so that the setting cannot send cues to another host.
 */
export function parseHubAddress(text: string): string | null {
  const trimmed = text.trim();
  // spelled out: the browser would also read "http:localhost:3000" or "http://2130706433:3000"
  if (!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d{1,5}\/?$/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    return url.port && url.port !== '0' && LOOPBACK.includes(url.hostname) ? url.origin : null;
  } catch {
    return null; // port too large
  }
}

/** blocked: the person or the browser does not let this page reach programs on the computer. */
export type HubState = 'checking' | 'connected' | 'unprepared' | 'unreachable' | 'blocked';

/** What the hub's answer to GET /api/hub/status says about a service. */
export function hubStateOf(body: unknown, eventId: number): HubState {
  const { ok, events } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  if (ok !== true || !Array.isArray(events)) return 'unreachable'; // something else answers there
  return events.includes(eventId) ? 'connected' : 'unprepared';
}

/**
 * Sends cues one after the other, so they arrive in order. While one is on its way only the latest waits: older ones
 * say nothing any more. A cue that did not arrive is not sent again, but what the first cue of a run carries (its
 * sections) goes with the next one that does.
 */
export class CueQueue {
  private busy = false;
  private waiting: { cue: PageCue; since: number } | null = null;
  private opening: Pick<PageCue, 'play' | 'sections'> | null = null;

  /** `post` tells whether the cue arrived, and never throws. */
  constructor(
    private readonly post: (cue: PageCue) => Promise<boolean>,
    private readonly now: () => number = () => performance.now(),
  ) {}

  push(cue: PageCue): void {
    if (cue.start) this.opening = { play: cue.play, sections: cue.sections };
    this.waiting = { cue, since: this.now() };
    if (!this.busy) void this.send();
  }

  private async send(): Promise<void> {
    this.busy = true;
    while (this.waiting) {
      const { cue, since } = this.waiting;
      this.waiting = null;
      const { opening } = this;
      const opens = opening?.play === cue.play && !cue.stop;
      const aged = agedCue(cue, this.now() - since);
      const arrived = await this.post(opens ? { ...aged, start: true, sections: opening.sections } : aged);
      if (arrived && this.opening === opening && opens) this.opening = null;
    }
    this.busy = false;
  }
}
