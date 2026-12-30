import { backupFileName } from '@/lib/backup';
import { requireBackupRight } from '@/lib/server/access';
import { withChurchTools } from '@/lib/server/auth';
import { packBackup } from '@/lib/server/backup-zip';
import { loadSongNames } from '@/lib/server/song-names';
import { readStore } from '@/lib/server/store-backup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The backup of all clicktracks as a zip file. Only for people who may use it (access.ts). */
export async function GET(): Promise<Response> {
  return withChurchTools(async ({ client }) => {
    await requireBackupRight(client);
    const createdAt = new Date();
    const content = readStore();
    const names = await loadSongNames(
      client,
      content.tracks.map((t) => t.songId),
    );
    return new Response(Buffer.from(packBackup(content, names, createdAt)), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${backupFileName(createdAt)}"`,
        'Cache-Control': 'no-store',
      },
    });
  });
}
