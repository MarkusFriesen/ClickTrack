import type { SongDetail } from '@/lib/types';
import { normalizeClicks, normalizeTrack } from '@/lib/track';
import { withChurchTools } from '@/lib/server/auth';
import { HttpError, json, readJsonObject } from '@/lib/server/http';
import { loadSongDetail, requireArrangement } from '@/lib/server/songs';
import { deleteTrack, saveSongOptions, saveTrack, type SongOptions } from '@/lib/server/store';
import { parseId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ songId: string; arrangementId: string }> };

async function ids(ctx: Params) {
  const { songId, arrangementId } = await ctx.params;
  return { songId: parseId(songId, 'song id'), arrangementId: parseId(arrangementId, 'arrangement id') };
}

/** Song, arrangement data from ChurchTools, lyrics structure and the current track (for the editor). */
export async function GET(_request: Request, ctx: Params): Promise<Response> {
  return withChurchTools(async ({ client, jar }) => {
    const { songId, arrangementId } = await ids(ctx);
    return json<SongDetail>(await loadSongDetail(client, jar, songId, arrangementId));
  });
}

/** Saves the track. Body: { track }. The song must be visible to the user in ChurchTools and own the arrangement. */
export async function PUT(request: Request, ctx: Params): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const { songId, arrangementId } = await ids(ctx);
    const body = await readJsonObject(request);
    let track;
    try {
      track = normalizeTrack(body.track);
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : 'Invalid track');
    }
    // A track without sections is valid: it stores tempo and meter, and the song plays as a plain click.
    await requireArrangement(client, songId, arrangementId);
    const saved = saveTrack(songId, arrangementId, track, { id: user.id, name: `${user.firstName} ${user.lastName}`.trim() });
    return json(saved);
  }, request);
}

/** Removes the saved track; the song falls back to the data from ChurchTools. */
export async function DELETE(request: Request, ctx: Params): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const { songId, arrangementId } = await ids(ctx);
    await requireArrangement(client, songId, arrangementId);
    deleteTrack(songId, arrangementId, { id: user.id, name: `${user.firstName} ${user.lastName}`.trim() });
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }, request);
}

/** Saves the song's playback options. Body: { eighths?: boolean, countIn?: 0 | 1 | 2 | null, clicks?: ('accent' | 'normal' | 'mute')[] | null }. Does not touch the track. */
export async function PATCH(request: Request, ctx: Params): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const { songId, arrangementId } = await ids(ctx);
    const body = await readJsonObject(request);
    const patch: Partial<SongOptions> = {};
    if (body.eighths !== undefined) {
      if (typeof body.eighths !== 'boolean') throw new HttpError(400, 'eighths must be a boolean');
      patch.eighths = body.eighths;
    }
    if (body.countIn !== undefined) {
      if (body.countIn !== null && body.countIn !== 0 && body.countIn !== 1 && body.countIn !== 2) throw new HttpError(400, 'countIn must be 0, 1, 2 or null');
      patch.countIn = body.countIn;
    }
    if (body.clicks !== undefined) {
      try { patch.clicks = normalizeClicks(body.clicks); } catch (e) { throw new HttpError(400, (e as Error).message); }
    }
    if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to save');
    await requireArrangement(client, songId, arrangementId);
    return json(saveSongOptions(songId, arrangementId, patch, { id: user.id, name: `${user.firstName} ${user.lastName}`.trim() }));
  }, request);
}
