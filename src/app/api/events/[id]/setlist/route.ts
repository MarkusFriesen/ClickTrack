import type { Setlist } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { isHubMode } from '@/lib/server/config';
import { HttpError, json } from '@/lib/server/http';
import { withHubUser } from '@/lib/server/hub/access';
import { readHubSetlist } from '@/lib/server/hub/setlists';
import { loadEventSetlist } from '@/lib/server/songs';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The event with its agenda songs in order, each with its track (saved, seeded from ChurchTools, or none). */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  if (isHubMode())
    return withHubUser(async () => {
      const setlist = readHubSetlist(parseEventId(id));
      if (!setlist) throw new HttpError(404, 'This event has not been handed over');
      return json<Setlist>(setlist);
    });
  return withChurchTools(async ({ client, jar }) =>
    json<Setlist>(await loadEventSetlist(client, jar, parseEventId(id))),
  );
}
