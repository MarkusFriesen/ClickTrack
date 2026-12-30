// Requests to an EventSong hub on this computer (see eventsong-hub.ts). They carry no cookies and follow no redirect.

import { appConfig } from '@/lib/app-config';
import { clickTrackOf, hubStateOf, type HubState } from '@/lib/eventsong-hub';
import type { PageCue } from '@/lib/page-cue';
import { checkPageCue } from '@/lib/page-cue-check';
import { cueSender, fateOf, type CueFate, type CueSender } from '@/lib/page-cue-queue';
import type { Setlist } from '@/lib/types';

const { cueTimeoutMs, handOverTimeoutMs, statusTimeoutMs } = appConfig.network.eventSongHub;
const plain = { credentials: 'omit', redirect: 'error' } as const;

/**
 * A cue with something missing is not sent: none is better than a wrong one. No `cache` here: with 'no-store' the
 * browser also forgets that it may call the hub, and asks again (preflight) before each cue.
 *
 * `keepalive` lets it arrive also when the page is just being closed. navigator.sendBeacon would not do: it always
 * sends with credentials, which the hub's CORS answer does not allow.
 */
async function postHubCue(hub: string, eventId: number, cue: PageCue): Promise<CueFate> {
  let body: string;
  try {
    body = JSON.stringify(checkPageCue(cue));
  } catch {
    return 'refused';
  }
  try {
    const res = await fetch(`${hub}/api/live/cue/${eventId}`, {
      ...plain,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      signal: AbortSignal.timeout(cueTimeoutMs),
    });
    return fateOf(res.status);
  } catch {
    return 'lost';
  }
}

/** Sends cues to the hub. `onTurn`: they stopped arriving, or arrive again; an outage is told once. */
export function hubSender(hub: string, onTurn: () => void): CueSender {
  let arriving = true;
  return cueSender(async (eventId, cue) => {
    const fate = await postHubCue(hub, eventId, cue);
    const arrived = fate === 'arrived';
    if (arrived !== arriving) onTurn();
    arriving = arrived;
    return fate;
  });
}

/** Chrome and Edge ask the person before a page may reach the own computer; the permission's name has changed. */
async function isBlocked(): Promise<boolean> {
  for (const name of ['loopback-network', 'local-network-access']) {
    try {
      const { state } = await navigator.permissions.query({ name: name as PermissionName });
      return state === 'denied';
    } catch {
      /* this browser does not know the name */
    }
  }
  return false;
}

/** What the hub says about a service, and where ClickTrack in hub mode runs on this computer (null: nowhere). */
export interface HubAnswer {
  state: HubState;
  clickTrack: string | null;
}

export async function askHub(hub: string, eventId: number): Promise<HubAnswer> {
  try {
    const res = await fetch(`${hub}/api/hub/status`, {
      ...plain,
      cache: 'no-store',
      signal: AbortSignal.timeout(statusTimeoutMs),
    });
    const body: unknown = res.ok ? await res.json() : null;
    return { state: hubStateOf(body, eventId), clickTrack: clickTrackOf(body) };
  } catch {
    return { state: (await isBlocked()) ? 'blocked' : 'unreachable', clickTrack: null };
  }
}

/** Gives a service to the ClickTrack in hub mode on this computer; whether it took it. */
export async function handOver(clickTrack: string, setlist: Setlist, signal: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch(`${clickTrack}/api/hub/setlist/${setlist.event.id}`, {
      ...plain,
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(setlist),
      signal: AbortSignal.any([signal, AbortSignal.timeout(handOverTimeoutMs)]),
    });
    return res.status === 204;
  } catch {
    return false;
  }
}
