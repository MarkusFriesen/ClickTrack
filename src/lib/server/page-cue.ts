// Page cues on their way to EventSong: the browser sends them to this server, which checks them and passes them on with
// the secret both servers know, and with who sent them. EventSong hands them to the devices that have the same event
// open; it lets one person lead at a time.

import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { appConfig } from '../app-config';
import type { PageCue } from '../page-cue';
import { agedCue, checkPageCue } from '../page-cue-check';
import type { EventSongConfig } from './config';
import { getStatus } from './churchtools';
import { HttpError } from './http';
import { TokenBuckets } from './token-bucket';

const limits = appConfig.server.pageCue;

/** The cue as this server passes it on; 400 when something is wrong with it. */
export function parsePageCue(body: Record<string, unknown>): PageCue {
  try {
    return checkPageCue(body);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : 'Invalid cue');
  }
}

const buckets = new TokenBuckets(limits.perSecond, limits.burst);

/** Throws 429 when a person sends cues faster than the app ever does. `now`: Date.now(). */
export function limitCues(userId: number, now: number): void {
  if (!buckets.take(userId, now)) throw new HttpError(429, 'Too many cues');
}

/** Until when a person is known to see an event ("user:event"), so that a cue does not cost a ChurchTools request. */
const allowed = new Map<string, number>();

/** Throws unless the person can open the event's agenda in ChurchTools, as for its setlist. `now`: Date.now(). */
export async function requireCueAccess(
  client: ChurchToolsClient,
  userId: number,
  eventId: number,
  now: number,
): Promise<void> {
  const key = `${userId}:${eventId}`;
  if ((allowed.get(key) ?? 0) > now) return;
  try {
    await client.get<unknown>(`/events/${eventId}/agenda`);
  } catch (err) {
    const status = getStatus(err);
    if (status === 403 || status === 404) throw new HttpError(403, 'No access to this event');
    throw err;
  }
  for (const [k, until] of allowed) if (until <= now) allowed.delete(k);
  allowed.set(key, now + limits.accessCacheMs);
}

/** Cues that EventSong has not answered yet. */
let underway = 0;

/**
 * Passes a cue on. `sender`: who sent it, from the session, never from the browser's message. `receivedAt`:
 * Date.now() when the browser's request came in; the time spent since is taken off the cue.
 */
export async function forwardPageCue(
  eventSong: EventSongConfig,
  eventId: number,
  cue: PageCue,
  sender: number,
  receivedAt: number,
): Promise<void> {
  if (underway >= limits.maxForwards) throw new HttpError(503, 'Too many cues are waiting for EventSong');
  underway++;
  try {
    await post(eventSong, eventId, { ...agedCue(cue, Date.now() - receivedAt), sender });
  } finally {
    underway--;
  }
}

async function post({ url, secret }: EventSongConfig, eventId: number, message: object): Promise<void> {
  let status: number;
  try {
    const res = await fetch(`${url}/api/live/cue/${eventId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify(message),
      cache: 'no-store',
      redirect: 'error', // the secret goes to the configured address only
      signal: AbortSignal.timeout(limits.timeoutMs),
    });
    status = res.status;
    await res.body?.cancel();
  } catch (err) {
    console.error(`[eventsong] cue not delivered: ${err instanceof Error ? err.message : 'unknown error'}`);
    throw new HttpError(502, 'EventSong cannot be reached');
  }
  if (status !== 204) {
    // 404: no CLICKTRACK_CUE_SECRET there; 401: another secret
    console.error(`[eventsong] cue refused with status ${status}`);
    throw new HttpError(502, 'EventSong refused the cue');
  }
}
