// Page cues on their way to EventSong: the browser sends them to this server, which checks them and passes them on with
// the secret both servers know. EventSong hands them to the devices that have the same event open.

import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { appConfig } from '../app-config';
import type { PageCue } from '../page-cue';
import { agedCue, checkPageCue } from '../page-cue-check';
import type { EventSongConfig } from './config';
import { getStatus } from './churchtools';
import { HttpError } from './http';

const limits = appConfig.server.pageCue;

/** The cue as this server passes it on; 400 when something is wrong with it. */
export function parsePageCue(body: Record<string, unknown>): PageCue {
  try {
    return checkPageCue(body);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : 'Invalid cue');
  }
}

/** Until when a person is known to see an event ("user:event"), so that a cue does not cost a ChurchTools request. */
const allowed = new Map<string, number>();

/** Throws unless the person can open the event's agenda in ChurchTools, as for its setlist. */
export async function requireCueAccess(client: ChurchToolsClient, userId: number, eventId: number): Promise<void> {
  const key = `${userId}:${eventId}`;
  const now = Date.now();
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

/** `receivedAt`: Date.now() when the browser's request came in; the time spent since is taken off the cue. */
export async function forwardPageCue(
  { url, secret }: EventSongConfig,
  eventId: number,
  cue: PageCue,
  receivedAt: number,
): Promise<void> {
  const sent = agedCue(cue, Date.now() - receivedAt);
  let status: number;
  try {
    const res = await fetch(`${url}/api/live/cue/${eventId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify(sent),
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
