// Offline copies of opened events: the whole setlist with tracks is kept in IndexedDB, so a service
// works with the network off once the event was opened at home.

import type { Setlist } from '@/lib/types';
import { appConfig } from '@/lib/app-config';
import { idbClear, idbDelete, idbGet, idbGetAll, idbPut } from './idb';

export interface SavedSetlist extends Setlist {
  savedAt: string;
}

export async function saveSetlist(setlist: Setlist): Promise<void> {
  await idbPut('events', { ...setlist, savedAt: new Date().toISOString() } satisfies SavedSetlist, setlist.event.id);
}

/** The fresh setlist, with the saved texts of the songs whose text could not be loaded this time. */
export function keepLyrics<T extends Pick<Setlist, 'songs'>>(fresh: T, saved: Pick<Setlist, 'songs'> | undefined): T {
  if (!saved) return fresh;
  return {
    ...fresh,
    songs: fresh.songs.map((s) => {
      if (s.lyrics !== undefined) return s;
      const before = saved.songs.find((o) => o.songId === s.songId && o.arrangementId === s.arrangementId);
      return before?.lyrics ? { ...s, lyrics: before.lyrics } : s;
    }),
  };
}

export const loadSavedSetlist = (eventId: number) => idbGet<SavedSetlist>('events', eventId);

/** Saved events, oldest first. */
export async function listSavedSetlists(): Promise<SavedSetlist[]> {
  const all = await idbGetAll<SavedSetlist>('events').catch(() => []);
  return all.sort((a, b) => a.event.startDate.localeCompare(b.event.startDate));
}

/** The saved events the services list shows: ended at most `daysBack` days ago, or still to come. */
export function recentSetlists<T extends Pick<Setlist, 'event'>>(
  saved: readonly T[],
  now: number = Date.now(),
  daysBack: number = appConfig.services.savedDaysBack,
): T[] {
  const cutoff = now - daysBack * 86_400_000;
  return saved.filter((s) => Date.parse(s.event.endDate || s.event.startDate) >= cutoff);
}

/** Pref key of the tempo changes made for an event on this device (see bpmOverrides.ts). */
export const bpmPrefKey = (eventId: number) => `bpmOverride:${eventId}`;

/** Forgets the offline copy of an event, with the tempo changes made for it on this device. */
export async function forgetSetlist(eventId: number): Promise<void> {
  await idbDelete('events', eventId);
  await idbDelete('prefs', bpmPrefKey(eventId)).catch(() => undefined);
}

/**
 * Removes everything that belongs to the signed-in people from this device: all saved setlists (event names, songs,
 * tracks, lyrics) and the remembered song position. Call it on an explicit sign-out only: a 401 or being offline must
 * keep the data, because offline play depends on it. Voice recordings and preferences stay.
 */
export async function clearOfflineData(): Promise<void> {
  try {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k?.startsWith('ct-song-')) keys.push(k);
    }
    keys.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* sessionStorage unavailable */
  }
  await idbClear('events').catch(() => undefined);
}

/** Drops saved events that ended more than `days` ago. */
export async function pruneSetlists(days: number = appConfig.device.savedServiceRetentionDays): Promise<void> {
  const cutoff = Date.now() - days * 86_400_000;
  for (const s of await listSavedSetlists()) {
    if (Date.parse(s.event.endDate || s.event.startDate) < cutoff) await forgetSetlist(s.event.id);
  }
}

export async function getPref<T>(key: string, fallback: T): Promise<T> {
  try {
    return (await idbGet<T>('prefs', key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export const setPref = (key: string, value: unknown) => idbPut('prefs', value, key).catch(() => undefined);
