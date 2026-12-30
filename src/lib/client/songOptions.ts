// Per-song playback options (8th notes, count-in) are saved on the server. A change made offline is kept on
// this device and sent the next time the service is loaded from ChurchTools. A server in hub mode saves nothing: there
// every change stays on the device.

import type { Setlist } from '@/lib/types';
import { api, type SongOptionsPatch } from './api';
import { inHubMode } from './hubMode';
import { getPref, setPref } from './offline';

type Pending = Record<string, { songId: number; arrangementId: number; patch: SongOptionsPatch }>;
const KEY = 'pendingSongOptions';
const keyOf = (songId: number, arrangementId: number) => `${songId}/${arrangementId}`;

export async function saveSongOptions(
  songId: number,
  arrangementId: number,
  patch: SongOptionsPatch,
): Promise<boolean> {
  const key = keyOf(songId, arrangementId);
  try {
    if (inHubMode()) throw new Error('hub mode');
    await api.saveOptions(songId, arrangementId, patch);
    const pending = await getPref<Pending>(KEY, {});
    if (pending[key]) {
      // drop what was just saved; keep other options still waiting
      const rest = { ...pending[key].patch };
      for (const k of Object.keys(patch) as (keyof SongOptionsPatch)[]) delete rest[k];
      if (Object.keys(rest).length) pending[key].patch = rest;
      else delete pending[key];
      await setPref(KEY, pending);
    }
    return true;
  } catch {
    const pending = await getPref<Pending>(KEY, {});
    pending[key] = { songId, arrangementId, patch: { ...pending[key]?.patch, ...patch } };
    await setPref(KEY, pending);
    return false;
  }
}

/** Sends changes made offline and applies them to a freshly loaded setlist (so they are not overwritten). */
export async function flushPendingSongOptions(setlist: Setlist): Promise<Setlist> {
  const pending = await getPref<Pending>(KEY, {});
  const entries = Object.values(pending);
  if (!entries.length) return setlist;
  for (const p of entries) await saveSongOptions(p.songId, p.arrangementId, p.patch);
  return {
    ...setlist,
    songs: setlist.songs.map((s) => {
      const p = pending[keyOf(s.songId, s.arrangementId)];
      return p ? { ...s, ...p.patch } : s;
    }),
  };
}
