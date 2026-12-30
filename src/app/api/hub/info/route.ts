import { isHubMode } from '@/lib/server/config';
import { HttpError, handleRoute, json } from '@/lib/server/http';
import { pairingCode } from '@/lib/server/hub/pairing';
import { isLoopback } from '@/lib/server/hub/peer';
import { hubSetlistSavedAt, listHubSetlists } from '@/lib/server/hub/setlists';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * For EventSong on the same computer, which draws the Music Director's QR code: the pairing code, the handed-over
 * events, and when each was written here (`savedAt`, by event id): it then sees which are older than its chord sheets.
 * Only for programs on this computer (403); 404 without hub mode.
 */
export async function GET(request: Request): Promise<Response> {
  return handleRoute(async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    if (!isLoopback(request.headers)) throw new HttpError(403, 'Only on the hub computer');
    const events = listHubSetlists().map((s) => s.event.id);
    const savedAt = Object.fromEntries(events.map((id) => [id, hubSetlistSavedAt(id)]));
    return json({ ok: true, app: 'clicktrack', code: pairingCode(), events, savedAt });
  });
}
