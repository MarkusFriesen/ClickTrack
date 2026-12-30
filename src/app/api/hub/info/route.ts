import { isHubMode } from '@/lib/server/config';
import { HttpError, handleRoute, json } from '@/lib/server/http';
import { pairingCode } from '@/lib/server/hub/pairing';
import { isLoopback } from '@/lib/server/hub/peer';
import { listHubSetlists } from '@/lib/server/hub/setlists';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * For EventSong on the same computer, which draws the drummer's QR code: the pairing code and the handed-over events.
 * Only for programs on this computer (403); 404 without hub mode.
 */
export async function GET(request: Request): Promise<Response> {
  return handleRoute(async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    if (!isLoopback(request.headers)) throw new HttpError(403, 'Only on the hub computer');
    return json({ ok: true, app: 'clicktrack', code: pairingCode(), events: listHubSetlists().map((s) => s.event.id) });
  });
}
