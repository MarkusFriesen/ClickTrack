// Page cues on their way to EventSong: the browser sends them to this server, which checks them and passes them on with
// the secret both servers know. EventSong hands them to the devices that have the same event open.

import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { appConfig } from '../app-config';
import type { CueSection, NextSection, PageCue, PlayedSection } from '../page-cue';
import { SECTION_KINDS } from '../track';
import type { EventSongConfig } from './config';
import { getStatus } from './churchtools';
import { HttpError } from './http';

type Raw = Record<string, unknown>;
const limits = appConfig.server.pageCue;
const PLAY_ID = /^[a-z0-9-]{1,40}$/;

const invalid = (what: string) => new HttpError(400, `Invalid cue: ${what}`);

function count(value: unknown, what: string, max: number, min = 0): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw invalid(what);
  return value;
}

function section(raw: unknown): CueSection {
  const { kind, n } = (typeof raw === 'object' && raw !== null ? raw : {}) as Raw;
  const known = SECTION_KINDS.find((k) => k === kind);
  if (!known) throw invalid('section');
  return n === undefined ? { kind: known } : { kind: known, n: count(n, 'section number', 99, 1) };
}

const played = (raw: unknown): PlayedSection => ({
  ...section(raw),
  index: count((raw as Raw).index, 'section index', limits.maxSections),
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
    position: count(body.position, 'position', 1_000_000, 1),
    play,
    seq: count(body.seq, 'number', 1_000_000_000, 1),
    ...(body.start === true && { start: true, sections: (sections ?? []).map(section) }),
    ...(body.now !== undefined && { now: played(body.now) }),
    ...(body.next !== undefined && { next: upcoming(body.next) }),
    ...(body.stop === true && { stop: true }),
  };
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
  const { next } = cue;
  const sent = next ? { ...cue, next: { ...next, inMs: Math.max(0, next.inMs - (Date.now() - receivedAt)) } } : cue;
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
