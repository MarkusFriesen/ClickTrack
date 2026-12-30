import { randomInt } from 'node:crypto';
import { safeReturnPath } from '@/lib/return-path';
import { beginAttempt } from '@/lib/server/attempt-limit';
import { isHubMode } from '@/lib/server/config';
import { HttpError, handleRoute } from '@/lib/server/http';
import { phoneName } from '@/lib/server/hub/access';
import { hubLimits } from '@/lib/server/hub/limits';
import { isPairingCode } from '@/lib/server/hub/pairing';
import { peerAddress } from '@/lib/server/hub/peer';
import { getSession, setRemember } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A relative address: the server does not know under which one the phone reached it. */
const goTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } });

/**
 * Joins the hub: `?code=` from the QR code or the sign-in screen, `&next=` the page to open then. 404 without hub mode.
 */
export async function GET(request: Request): Promise<Response> {
  return handleRoute(async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    const params = new URL(request.url).searchParams;
    const next = safeReturnPath(params.get('next'));
    // the sign-in screen reads these (HubJoinForm.tsx)
    const refused = (join: 'code' | 'attempts') => goTo(`/?${new URLSearchParams({ join, next })}`);

    let notFailed: () => void;
    try {
      notFailed = beginAttempt(`hub:${peerAddress(request.headers)}`, hubLimits.maxFailedCodes);
    } catch {
      return refused('attempts');
    }
    if (!isPairingCode(params.get('code') ?? '')) return refused('code');
    notFailed();

    const session = await getSession();
    if (!session.hub || !session.user) {
      // a ChurchTools sign-in at the same address does not count here, and must not stay in the cookie
      delete session.jar;
      delete session.pendingTotp;
      session.hub = true;
      const id = randomInt(1000, 2 ** 31);
      session.user = { id, firstName: phoneName(request.headers, (id % 99) + 1), lastName: '' };
    }
    setRemember(session, true);
    await session.save();
    return goTo(next);
  });
}
