import { appConfig } from '@/lib/app-config';
import { withChurchTools } from '@/lib/server/auth';
import { getEventSongConfig, isHubMode } from '@/lib/server/config';
import { HttpError, readJsonObject } from '@/lib/server/http';
import { withHubUser } from '@/lib/server/hub/access';
import { hasHubSetlist } from '@/lib/server/hub/setlists';
import { forwardPageCue, limitCues, parsePageCue, requireCueAccess } from '@/lib/server/page-cue';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Passes a page cue (PageCue in src/lib/page-cue.ts) on to EventSong, from a person signed in with ChurchTools or, in
 * hub mode, from a phone that has joined. 404 when EventSong is not configured, 429 when they follow each other too
 * fast, 503 when too many are waiting for EventSong.
 */
export async function POST(request: Request, ctx: { params: Promise<{ eventId: string }> }): Promise<Response> {
  const receivedAt = Date.now();
  const { eventId: raw } = await ctx.params;
  /** `allow` throws unless the person may turn the pages of the event. */
  const forward = async (userId: number, allow: (eventId: number) => Promise<void> | void) => {
    const eventSong = getEventSongConfig();
    if (!eventSong) throw new HttpError(404, 'EventSong is not configured');
    limitCues(userId, receivedAt);
    const eventId = parseEventId(raw);
    const cue = parsePageCue(await readJsonObject(request, appConfig.server.pageCue.maxJsonBytes));
    await allow(eventId);
    await forwardPageCue(eventSong, eventId, cue, userId, receivedAt);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  };
  if (isHubMode())
    return withHubUser(
      (user) =>
        forward(user.id, (eventId) => {
          if (!hasHubSetlist(eventId)) throw new HttpError(404, 'This event has not been handed over');
        }),
      request,
    );
  return withChurchTools(
    ({ client, user }) => forward(user.id, (eventId) => requireCueAccess(client, user.id, eventId, receivedAt)),
    request,
  );
}
