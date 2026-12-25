import { appConfig } from '@/lib/app-config';
import { withChurchTools } from '@/lib/server/auth';
import { getEventSongConfig } from '@/lib/server/config';
import { HttpError, readJsonObject } from '@/lib/server/http';
import { forwardPageCue, limitCues, parsePageCue, requireCueAccess } from '@/lib/server/page-cue';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Passes a page cue (PageCue in src/lib/page-cue.ts) on to EventSong. 404 when EventSong is not configured, 429 when
 * they follow each other too fast, 503 when too many are waiting for EventSong.
 */
export async function POST(request: Request, ctx: { params: Promise<{ eventId: string }> }): Promise<Response> {
  const receivedAt = Date.now();
  const { eventId: raw } = await ctx.params;
  return withChurchTools(async ({ client, user }) => {
    const eventSong = getEventSongConfig();
    if (!eventSong) throw new HttpError(404, 'EventSong is not configured');
    limitCues(user.id, receivedAt);
    const eventId = parseEventId(raw);
    const cue = parsePageCue(await readJsonObject(request, appConfig.server.pageCue.maxJsonBytes));
    await requireCueAccess(client, user.id, eventId, receivedAt);
    await forwardPageCue(eventSong, eventId, cue, user.id, receivedAt);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }, request);
}
