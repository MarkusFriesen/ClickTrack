// EventSong running on this computer as a "hub": page cues go to it straight from the browser, without the internet
// and without this app's server. Pure: the requests are in client/eventSongHub.ts.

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

/**
 * blocked: the person or the browser does not let this page reach programs on the computer. complete, noTracks:
 * connected, and the click tracks of the service are, or are not, on this computer for the Music Director's phone.
 */
export type HubState = 'checking' | 'connected' | 'complete' | 'noTracks' | 'unprepared' | 'unreachable' | 'blocked';

/** What the hub's answer to GET /api/hub/status says about a service. */
export function hubStateOf(body: unknown, eventId: number): HubState {
  const { ok, events } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  if (ok !== true || !Array.isArray(events)) return 'unreachable'; // something else answers there
  return events.includes(eventId) ? 'connected' : 'unprepared';
}

/** Where ClickTrack in hub mode runs on this computer, as the same answer says; null: nowhere. */
export function clickTrackOf(body: unknown): string | null {
  const { ok, clickTrack } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  return ok === true && typeof clickTrack === 'string' ? parseHubAddress(clickTrack) : null;
}

/** `handedOver`: whether the service is in that ClickTrack; undefined: there is none, or it is not known yet. */
export const withTracks = (state: HubState, handedOver: boolean | undefined): HubState =>
  state !== 'connected' || handedOver === undefined ? state : handedOver ? 'complete' : 'noTracks';
