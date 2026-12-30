import type { SavedTrackSummary } from '@/lib/backup';
import { totalBars, trackParts } from '@/lib/track';
import { loadEditableCategoriesForDisplay, mayOfferEditing, requireBackupRight } from '@/lib/server/access';
import { withChurchTools } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { loadSongNames } from '@/lib/server/song-names';
import { readStore } from '@/lib/server/store-backup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** All saved clicktracks with their song's names. Only for people who may use the backup (access.ts). */
export async function GET(): Promise<Response> {
  return withChurchTools(async ({ client }) => {
    await requireBackupRight(client);
    const { tracks } = readStore();
    const [find, editable] = await Promise.all([
      loadSongNames(
        client,
        tracks.map((t) => t.songId),
      ),
      loadEditableCategoriesForDisplay(client),
    ]);
    return json<SavedTrackSummary[]>(
      tracks.map(({ songId, arrangementId, track, updatedAt, updatedBy }) => {
        const { title, arrangement, found, categoryId } = find(songId, arrangementId);
        return {
          songId,
          arrangementId,
          title,
          arrangement,
          canEdit: found && mayOfferEditing(editable, categoryId),
          bpm: track.bpm,
          meter: track.meter,
          parts: track.sections.length ? trackParts(track).length : 0,
          bars: totalBars(track),
          updatedAt,
          updatedBy,
        };
      }),
    );
  });
}
