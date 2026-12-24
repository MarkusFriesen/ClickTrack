import type { RestoredTrack } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { HttpError, json } from '@/lib/server/http';
import { requireEditableArrangement } from '@/lib/server/songs';
import { restoreTrack } from '@/lib/server/store';
import { parseId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Brings back the track deleted last for this arrangement, as long as its backup is kept (undo of DELETE). */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ songId: string; arrangementId: string }> },
): Promise<Response> {
  return withChurchTools(async ({ client }) => {
    const params = await ctx.params;
    const songId = parseId(params.songId, 'song id');
    const arrangementId = parseId(params.arrangementId, 'arrangement id');
    await requireEditableArrangement(client, songId, arrangementId);
    const restored = restoreTrack(songId, arrangementId);
    if (restored === 'replaced') throw new HttpError(409, 'A new track was saved in the meantime');
    if (restored === 'gone') throw new HttpError(404, 'There is no backup of a deleted track');
    const { track, updatedAt, updatedBy } = restored;
    return json<RestoredTrack>({ track, updatedAt, updatedBy });
  }, request);
}
