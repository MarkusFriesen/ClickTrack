// Reads an event's songs from ChurchTools and joins them with the track store. A song without a saved track
// gets only what ChurchTools states: BPM and beat of the arrangement. Sections are never guessed here: they
// come from someone pressing "generate" in the editor, recording the song, or entering them by hand.

import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import type { CtEvent, Setlist, SetlistSong, SongDetail, TrackSource } from '@/lib/types';
import { isMeterName, type MeterName, type Track } from '@/lib/track';
import {
  categoryIdOf,
  loadEditableCategories,
  loadEditableCategoriesForDisplay,
  mayOfferEditing,
  requireEditable,
} from './access';
import { getStatus } from './churchtools';
import { HttpError } from './http';
import { appConfig } from '../app-config';
import { loadLyrics, loadSetlistLyrics, type SongFile } from './song-lyrics';
import { getTrack, type StoredTrack, getSongOptions } from './store';

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const asArray = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

export function toCtEvent(raw: Raw): CtEvent {
  return { id: num(raw.id), name: str(raw.name), startDate: str(raw.startDate), endDate: str(raw.endDate) };
}

export interface Arrangement {
  id: number;
  name: string;
  isDefault: boolean;
  key: string | null;
  bpm: number | null;
  meter: MeterName | null;
  links: { title: string; url: string }[];
  files: SongFile[];
}

/**
 * The links attached to an arrangement. ChurchTools sends each as a "FileOrLink" object: the address is in
 * `fileUrl` ("link to external website") and the display name in `name` (its OpenAPI schema, checked against
 * a live instance). `url` / `title` are accepted too, for older shapes and the fake ChurchTools.
 */
export function toLinks(raw: unknown): { title: string; url: string }[] {
  return asArray(raw)
    .map((l) => {
      const url = str(l.url ?? l.fileUrl).trim();
      const name = str(l.name ?? l.title).trim();
      // ChurchTools falls back to the address as the name; show nothing extra then
      return { title: name && name !== url ? name : '', url };
    })
    .filter((l) => /^https?:\/\//i.test(l.url));
}

/** Changes whenever the file does; empty if ChurchTools sent no date. */
function fileVersion(raw: Raw): string {
  const meta = isObject(raw.meta) ? raw.meta : {};
  return str(meta.modifiedDate) || str(meta.createdDate);
}

export function toArrangement(raw: Raw): Arrangement {
  // `tempo` is the current field; `bpm` is its deprecated alias (a string) and still what older versions send
  const bpm = Number(String(raw.tempo ?? raw.bpm ?? '').replace(',', '.'));
  const beat = str(raw.beat).replace(/\s/g, '');
  return {
    id: num(raw.id),
    name: str(raw.name),
    isDefault: raw.isDefault === true,
    key: str(raw.keyOfArrangement ?? raw.key) || null,
    bpm: Number.isFinite(bpm) && bpm >= appConfig.limits.minBpm && bpm <= appConfig.limits.maxBpm ? bpm : null,
    meter: isMeterName(beat) ? beat : null,
    links: toLinks(raw.links),
    files: asArray(raw.files).map((f) => ({ name: str(f.name), fileUrl: str(f.fileUrl), version: fileVersion(f) })),
  };
}

interface CtSong {
  id: number;
  name: string;
  /** Decides who may change the song's track (access.ts); null: ChurchTools did not say. */
  categoryId: number | null;
  arrangements: Arrangement[];
}
const toSong = (raw: Raw): CtSong => ({
  id: num(raw.id),
  name: str(raw.name),
  categoryId: categoryIdOf(raw.category),
  arrangements: asArray(raw.arrangements).map(toArrangement),
});

/** Track seeded from ChurchTools, or null when not even the tempo is known. */
/**
 * Tempo and meter as ChurchTools states them, without sections: the song plays as a plain click until it has a track.
 */
export function seedTrack(arr: Arrangement | undefined): Track | null {
  if (!arr?.bpm) return null;
  return { bpm: arr.bpm, meter: arr.meter ?? appConfig.playback.defaultMeter, sections: [] };
}

/** `saved` is the result of getTrack: this arrangement's row, or else another arrangement's row of the same song. */
function resolveTrack(saved: StoredTrack | null, arrangementId: number, arr: Arrangement | undefined) {
  if (saved) {
    const source: TrackSource = saved.arrangementId === arrangementId ? 'saved' : 'otherArrangement';
    return { track: saved.track, source, updatedAt: saved.updatedAt, updatedBy: saved.updatedBy };
  }
  const seeded = seedTrack(arr);
  return { track: seeded, source: (seeded ? 'churchtools' : 'empty') as TrackSource, updatedAt: null, updatedBy: null };
}

/** The agenda items that are songs, in agenda order. */
function agendaSongItems(agenda: unknown): Raw[] {
  return asArray(isObject(agenda) ? agenda.items : [])
    .filter((i) => isObject(i.song) && num((i.song as Raw).songId) > 0)
    .sort((a, b) => num(a.position) - num(b.position));
}

/** How many songs the event's agenda lists; 0 when the event has no agenda or the user may not see it. */
export async function countAgendaSongs(client: ChurchToolsClient, eventId: number): Promise<number> {
  try {
    return agendaSongItems(await client.get<unknown>(`/events/${eventId}/agenda`)).length;
  } catch (err) {
    const status = getStatus(err);
    if (status === 404 || status === 403) return 0;
    throw err;
  }
}

export async function loadSetlist(client: ChurchToolsClient, jar: CookieJar, eventId: number): Promise<SetlistSong[]> {
  let agenda: unknown, songsRaw: unknown, editable: Set<number> | null;
  try {
    [agenda, songsRaw, editable] = await Promise.all([
      client.get<unknown>(`/events/${eventId}/agenda`),
      client.get<unknown>(`/events/${eventId}/agenda/songs`),
      loadEditableCategoriesForDisplay(client),
    ]);
  } catch (err) {
    if (getStatus(err) === 404) return []; // no agenda
    throw err;
  }
  const songs = new Map(
    asArray(songsRaw)
      .map(toSong)
      .map((s) => [s.id, s]),
  );
  const items = agendaSongItems(agenda);

  const toSetlistSong = async (item: Raw, idx: number): Promise<SetlistSong> => {
    const ref = item.song as Raw;
    const songId = num(ref.songId),
      arrangementId = num(ref.arrangementId);
    const song = songs.get(songId);
    const arr = song?.arrangements.find((a) => a.id === arrangementId) ?? song?.arrangements[0];
    const saved = getTrack(songId, arrangementId);
    return {
      position: idx + 1,
      songId,
      arrangementId,
      title: str(ref.title) || song?.name || str(item.title),
      arrangement: str(ref.arrangement) || arr?.name || '',
      key: arr?.key ?? null,
      links: arr?.links ?? [],
      canEdit: mayOfferEditing(editable, song?.categoryId ?? null),
      ...resolveTrack(saved, arrangementId, arr),
      ...getSongOptions(songId, arrangementId),
      lyrics: song && (await loadSetlistLyrics(jar, song.arrangements, arr)),
    };
  };
  return Promise.all(items.map(toSetlistSong));
}

/** The event with its agenda songs in order, each with its track (saved, seeded from ChurchTools, or none). */
export async function loadEventSetlist(client: ChurchToolsClient, jar: CookieJar, eventId: number): Promise<Setlist> {
  const [event, songs] = await Promise.all([
    client
      .get<Raw>(`/events/${eventId}`)
      .then(toCtEvent)
      .catch(() => ({ id: eventId, name: '', startDate: '', endDate: '' })),
    loadSetlist(client, jar, eventId),
  ]);
  return { event, songs, fetchedAt: new Date().toISOString() };
}

/** Reads the song from ChurchTools; doubles as the visibility check (ChurchTools answers 403/404 otherwise). */
async function fetchSong(client: ChurchToolsClient, songId: number): Promise<CtSong> {
  let raw: unknown;
  try {
    raw = await client.get<unknown>(`/songs/${songId}`);
  } catch (err) {
    if (getStatus(err) === 404) throw new HttpError(404, 'Song not found');
    throw err;
  }
  return toSong(isObject(raw) ? raw : {});
}

/** Throws 404 unless the song is visible to the user in ChurchTools and the arrangement belongs to it. */
export async function requireArrangement(
  client: ChurchToolsClient,
  songId: number,
  arrangementId: number,
): Promise<void> {
  requireArrangementOf(await fetchSong(client, songId), arrangementId);
}

/** requireArrangement, and 403 unless the person may upload files for this song: only they may change its track. */
export async function requireEditableArrangement(
  client: ChurchToolsClient,
  songId: number,
  arrangementId: number,
): Promise<void> {
  const [song, editable] = await Promise.all([fetchSong(client, songId), loadEditableCategories(client)]);
  requireArrangementOf(song, arrangementId);
  requireEditable(editable, song.categoryId);
}

function requireArrangementOf(song: CtSong, arrangementId: number): void {
  if (!song.arrangements.some((a) => a.id === arrangementId)) throw new HttpError(404, 'Arrangement not found');
}

export async function loadSongDetail(
  client: ChurchToolsClient,
  jar: CookieJar,
  songId: number,
  arrangementId: number,
): Promise<SongDetail> {
  const [song, editable] = await Promise.all([fetchSong(client, songId), loadEditableCategoriesForDisplay(client)]);
  const own = song.arrangements.find((a) => a.id === arrangementId);
  const arr = own ?? song.arrangements[0];
  const lyrics = await loadLyrics(jar, song.arrangements, arr);
  return {
    songId,
    arrangementId,
    title: song.name,
    arrangement: arr?.name ?? '',
    key: arr?.key ?? null,
    ctBpm: arr?.bpm ?? null,
    ctMeter: arr?.meter ?? null,
    links: arr?.links ?? [],
    lyrics: lyrics.song?.blocks.map((b) => ({ label: b.label, lines: b.lines })) ?? null,
    lyricsSource: lyrics.file,
    lyricsStatus: lyrics.status,
    canEdit: own !== undefined && mayOfferEditing(editable, song.categoryId),
    ...resolveTrack(getTrack(songId, arrangementId), arrangementId, arr),
    ...getSongOptions(songId, arrangementId),
  };
}
