import { withHandedLogin } from '@/lib/server/handed-login';
import { json } from '@/lib/server/http';
import { loadEventSetlist } from '@/lib/server/songs';
import { parseEventId } from '@/lib/server/validation';
import type { Setlist } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The setlist of an event for EventSong's server on the computer at church, which gives it to the ClickTrack there
 * ("Download for offline"). Body: `{ cookies }`, the ChurchTools session of the person who presses it; the answer is
 * what `/api/events/[id]/setlist` gives that person.
 */
export async function POST(request: Request, ctx: { params: Promise<{ eventId: string }> }): Promise<Response> {
  const { eventId } = await ctx.params;
  return withHandedLogin(request, async ({ client, jar }) =>
    json<Setlist>(await loadEventSetlist(client, jar, parseEventId(eventId))),
  );
}
