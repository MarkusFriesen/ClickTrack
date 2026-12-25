import type { Setlist } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { loadSetlist, toCtEvent } from '@/lib/server/songs';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The event with its agenda songs in order, each with its track (saved, seeded from ChurchTools, or none). */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withChurchTools(async ({ client, jar }) => {
    const eventId = parseEventId(id);
    const [event, songs] = await Promise.all([
      client
        .get<Record<string, unknown>>(`/events/${eventId}`)
        .then(toCtEvent)
        .catch(() => ({ id: eventId, name: '', startDate: '', endDate: '' })),
      loadSetlist(client, jar, eventId),
    ]);
    return json<Setlist>({ event, songs, fetchedAt: new Date().toISOString() });
  });
}
