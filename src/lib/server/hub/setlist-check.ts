// Checks a handed-over setlist: only the known fields, each of the right kind and size.

import type { LyricsBlock, SongLyrics } from '../../generate/lyrics';
import { normalizeClicks, normalizeTrack } from '../../track';
import type { CtEvent, Setlist, SetlistSong, TrackSource } from '../../types';
import { hubLimits as limits } from './limits';

type Raw = Record<string, unknown>;
const SOURCES: readonly TrackSource[] = ['saved', 'otherArrangement', 'churchtools', 'empty'];

const invalid = (what: string) => new Error(`Invalid setlist: ${what}`);

function object(value: unknown, what: string): Raw {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid(what);
  return value as Raw;
}

function list(value: unknown, what: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw invalid(what);
  return value;
}

function text(value: unknown, what: string): string {
  if (typeof value !== 'string' || value.length > limits.maxTextChars) throw invalid(what);
  return value;
}

const textOrNull = (value: unknown, what: string) => (value === null ? null : text(value, what));

function whole(value: unknown, what: string, min: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) throw invalid(what);
  return value;
}

function date(value: unknown, what: string): string {
  const iso = text(value, what);
  if (Number.isNaN(Date.parse(iso))) throw invalid(what);
  return iso;
}

const lines = (value: unknown) => list(value, 'lyrics', limits.maxLines).map((l) => text(l, 'lyrics'));

function lyricsBlock(value: unknown): LyricsBlock {
  const raw = object(value, 'lyrics');
  const block: LyricsBlock = { label: text(raw.label, 'lyrics'), lines: lines(raw.lines) };
  const { length } = block.lines;
  if (raw.pages !== undefined) {
    block.pages = list(raw.pages, 'pages', length).map((p) => whole(p, 'pages', 1));
    if (block.pages.some((p) => p >= length)) throw invalid('pages');
  }
  if (raw.translations !== undefined) {
    block.translations = list(raw.translations, 'translations', limits.maxTranslations).map(lines);
    if (block.translations.some((t) => t.length !== length)) throw invalid('translations');
  }
  return block;
}

function lyrics(value: unknown): SongLyrics {
  const raw = object(value, 'lyrics');
  const blocks = list(raw.blocks, 'lyrics', limits.maxBlocks).map(lyricsBlock);
  return raw.credits === undefined ? { blocks } : { blocks, credits: text(raw.credits, 'credits') };
}

function link(value: unknown): { title: string; url: string } {
  const raw = object(value, 'link');
  const url = text(raw.url, 'link');
  if (!/^https?:\/\//i.test(url)) throw invalid('link');
  return { title: text(raw.title, 'link'), url };
}

function song(value: unknown): SetlistSong {
  const raw = object(value, 'song');
  const source = SOURCES.find((s) => s === raw.source);
  if (!source) throw invalid('source');
  if (typeof raw.eighths !== 'boolean') throw invalid('eighths');
  const { countIn } = raw;
  if (countIn !== null && countIn !== 0 && countIn !== 1 && countIn !== 2) throw invalid('countIn');
  return {
    position: whole(raw.position, 'position', 1),
    songId: whole(raw.songId, 'song id', 1),
    arrangementId: whole(raw.arrangementId, 'arrangement id', 0),
    title: text(raw.title, 'title'),
    arrangement: text(raw.arrangement, 'arrangement'),
    key: textOrNull(raw.key, 'key'),
    track: raw.track === null ? null : normalizeTrack(raw.track),
    source,
    links: list(raw.links, 'links', limits.maxLinks).map(link),
    canEdit: false, // nothing can be changed on the hub
    updatedAt: textOrNull(raw.updatedAt, 'updatedAt'),
    updatedBy: textOrNull(raw.updatedBy, 'updatedBy'),
    eighths: raw.eighths,
    countIn,
    clicks: normalizeClicks(raw.clicks),
    // missing and null say different things, see SetlistSong
    ...(raw.lyrics !== undefined && { lyrics: raw.lyrics === null ? null : lyrics(raw.lyrics) }),
  };
}

function event(value: unknown, id: number): CtEvent {
  const raw = object(value, 'event');
  if (raw.id !== id) throw invalid('event id');
  const endDate = raw.endDate === '' ? '' : date(raw.endDate, 'end');
  return { id, name: text(raw.name, 'name'), startDate: date(raw.startDate, 'start'), endDate };
}

/** The setlist of the event `eventId`; throws when something is wrong with it. */
export function checkSetlist(value: unknown, eventId: number): Setlist {
  const raw = object(value, 'body');
  return {
    event: event(raw.event, eventId),
    songs: list(raw.songs, 'songs', limits.maxSongs).map(song),
    fetchedAt: date(raw.fetchedAt, 'fetchedAt'),
  };
}
