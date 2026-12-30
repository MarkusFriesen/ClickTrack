// The hand-over of a service to the hub. Always from this computer, in one of two ways:
// - A page of the online ClickTrack in a browser. It comes from another origin and has no secret; its origin must be in
//   HUB_HANDOVER_ORIGINS.
// - EventSong's server, which has fetched the service from the online ClickTrack. It knows the secret of the page cues.

import { createHash, timingSafeEqual } from 'node:crypto';
import type { Setlist } from '../../types';
import { getEventSongConfig, getHubHandoverOrigins, isHubMode } from '../config';
import { HttpError, handleRoute } from '../http';
import { hubLimits } from './limits';
import { isLoopback } from './peer';

const METHODS = 'PUT, OPTIONS';

function allowedOrigin(request: Request): string | null {
  const origin = request.headers.get('origin');
  return origin && getHubHandoverOrigins().includes(origin) ? origin : null;
}

/** A page never counts as a server, whatever it sends: browsers name the origin with every PUT to another one. */
const isServer = (request: Request) =>
  request.headers.has('authorization') && !request.headers.has('origin') && !request.headers.has('sec-fetch-site');

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Throws 401 unless the request has the secret shared with EventSong. How long the check takes tells nothing. */
function requireSecret(request: Request): void {
  const secret = getEventSongConfig()?.secret;
  const sent = digest(request.headers.get('authorization') ?? '');
  if (!secret || !timingSafeEqual(sent, digest(`Bearer ${secret}`))) throw new HttpError(401, 'Wrong secret');
}

/**
 * Runs `fn` for a page that may hand over, or for EventSong's server (`by`); 403 for any other, 401 for a server with
 * a wrong secret, 404 outside hub mode. A page of an allowed origin may read the response, also an error.
 */
export async function withHandover(
  request: Request,
  fn: (by: 'page' | 'server') => Promise<Response>,
): Promise<Response> {
  const response = await handleRoute(async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    const server = isServer(request);
    if (!isLoopback(request.headers) || !(server || allowedOrigin(request)))
      throw new HttpError(403, 'Origin or device not allowed');
    if (server) requireSecret(request);
    return fn(server ? 'server' : 'page');
  });
  if (!isHubMode()) return response;
  response.headers.append('Vary', 'Origin');
  const origin = allowedOrigin(request);
  if (!origin) return response;
  response.headers.set('Access-Control-Allow-Origin', origin);
  response.headers.set('Access-Control-Allow-Methods', METHODS);
  response.headers.set('Access-Control-Allow-Headers', 'content-type');
  response.headers.set('Access-Control-Allow-Private-Network', 'true');
  response.headers.set('Access-Control-Max-Age', String(hubLimits.preflightMaxAgeSeconds));
  return response;
}

/** A song text that could not be loaded now (it is missing then) is taken from the copy made before, if that has it. */
export function keepEarlierLyrics(setlist: Setlist, earlier: Setlist | null): Setlist {
  const songs = setlist.songs.map((song) => {
    if (song.lyrics !== undefined) return song;
    const known = earlier?.songs.find(
      (s) => s.songId === song.songId && s.arrangementId === song.arrangementId && s.lyrics,
    );
    return known ? { ...song, lyrics: known.lyrics } : song;
  });
  return { ...setlist, songs };
}
