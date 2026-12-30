import { RESTORE_MODES, type RestoreReport } from '@/lib/backup';
import { requireBackupRight } from '@/lib/server/access';
import { withChurchTools } from '@/lib/server/auth';
import { MAX_ZIP_BYTES, unpackBackup } from '@/lib/server/backup-zip';
import { HttpError, json } from '@/lib/server/http';
import { readLimited } from '@/lib/server/read-limited';
import { restoreStore } from '@/lib/server/store-backup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Compares an uploaded backup with the saved clicktracks and restores it. Body: the zip file, as application/zip (a
 * type that no plain form of another site can send). ?mode=check changes nothing, ?mode=missing brings back what is not
 * there, ?mode=all also replaces what is different. Only for people who may use the backup (access.ts).
 */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const wanted = new URL(request.url).searchParams.get('mode');
    const mode = RESTORE_MODES.find((m) => m === wanted);
    if (!mode) throw new HttpError(400, `Query parameter "mode" must be one of ${RESTORE_MODES.join(', ')}`);
    if (!/^application\/zip\s*(;|$)/i.test(request.headers.get('content-type') ?? ''))
      throw new HttpError(415, 'Content-Type must be application/zip');
    await requireBackupRight(client);

    const bytes = await readLimited(request, MAX_ZIP_BYTES);
    if (!bytes) throw new HttpError(413, 'The backup is too large');
    const { unreadable, ...backup } = unpackBackup(bytes);
    const report = restoreStore(backup, mode, { id: user.id, name: `${user.firstName} ${user.lastName}`.trim() });
    if (mode !== 'check') {
      const { missing, changed } = report.tracks;
      console.info(
        `[backup] person ${user.id} restored the backup of ${report.createdAt}: ` +
          `${missing} missing, ${mode === 'all' ? changed : 0} replaced`,
      );
    }
    return json<RestoreReport>({ ...report, unreadable });
  }, request);
}
