// Page cues on their way to EventSong: the browser sends them to this server, which checks them and passes them on with
// the secret both servers know, and with who sent them. EventSong hands them to the devices that have the same event
// open; it lets one person lead at a time.

import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { appConfig } from '../app-config';
import { PLAY_ID, type CueSection, type NextSection, type PageCue, type PlayedSection } from '../page-cue';
import { SECTION_KINDS } from '../track';
import type { EventSongConfig } from './config';
import { getStatus } from './churchtools';
import { HttpError } from './http';
import { TokenBuckets } from './token-bucket';

type Raw = Record<string, unknown>;
const limits = appConfig.server.pageCue;

const invalid = (what: string) => new HttpError(400, `Invalid cue: ${what}`);

function count(value: unknown, what: string, max: number, min = 0): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw invalid(what);
  return value;
}

function section(raw: unknown): CueSection {
  const { kind, n } = (typeof raw === 'object' && raw !== null ? raw : {}) as Raw;
  const known = SECTION_KINDS.find((k) => k === kind);
  if (!known) throw invalid('section');
  return n === undefined ? { kind: known } : { kind: known, n: count(n, 'section number', limits.maxSectionNumber, 1) };
}

const played = (raw: unknown): PlayedSection => ({
  ...section(raw),
  index: count((raw as Raw).index, 'section index', appConfig.limits.maxSections),
});

const upcoming = (raw: unknown): NextSection => ({
  ...played(raw),
  inMs: count((raw as Raw).inMs, 'time', limits.maxAheadMs),
});

/** The cue as this server passes it on: only what it knows, checked. EventSong checks it again. */
export function parsePageCue(body: Raw): PageCue {
  const { play, sections } = body;
  if (typeof play !== 'string' || !PLAY_ID.test(play)) throw invalid('play');
  if (sections !== undefined && (!Array.isArray(sections) || sections.length > limits.maxSections))
    throw invalid('sections');
  return {
    songId: count(body.songId, 'song', Number.MAX_SAFE_INTEGER, 1),
    arrangementId: count(body.arrangementId, 'arrangement', Number.MAX_SAFE_INTEGER),
    position: count(body.position, 'position', limits.maxPosition, 1),
    play,
    seq: count(body.seq, 'number', limits.maxSeq, 1),
    ...(body.start === true && { start: true, sections: (sections ?? []).map(section) }),
    ...(body.now !== undefined && { now: played(body.now) }),
    ...(body.next !== undefined && { next: upcoming(body.next) }),
    ...(body.stop === true && { stop: true }),
  };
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
    const { next } = cue;
    const inMs = next && Math.max(0, next.inMs - (Date.now() - receivedAt));
    await post(eventSong, eventId, { ...cue, ...(next && { next: { ...next, inMs } }), sender });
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
