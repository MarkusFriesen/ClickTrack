import { HttpError, readJsonObject } from '@/lib/server/http';
import { withHandover } from '@/lib/server/hub/handover';
import { hubLimits } from '@/lib/server/hub/limits';
import { checkSetlist } from '@/lib/server/hub/setlist-check';
import { readHubSetlist, saveHubSetlist } from '@/lib/server/hub/setlists';
import { parseEventId } from '@/lib/server/validation';
import { keepLyrics } from '@/lib/setlist';
import type { Setlist } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

/**
 * Takes over a service (body: Setlist) from the online ClickTrack in a browser on this computer, or from EventSong's
 * server on it.
 */
export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  return withHandover(request, async (by) => {
    const eventId = parseEventId((await ctx.params).id);
    // without it the size would only be known after reading everything; browsers always send it
    if (!request.headers.has('content-length')) throw new HttpError(411, 'Content-Length is required');
    const body = await readJsonObject(request, hubLimits.maxJsonBytes);
    let setlist: Setlist;
    try {
      setlist = checkSetlist(body, eventId);
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : 'Invalid setlist');
    }
    saveHubSetlist(by === 'server' ? keepLyrics(setlist, readHubSetlist(eventId)) : setlist);
    return done();
  });
}

/** The browser asks this before it lets a page call another origin (preflight). */
export async function OPTIONS(request: Request): Promise<Response> {
  return withHandover(request, async () => done());
}
