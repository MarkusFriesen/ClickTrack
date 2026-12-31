import type { MeResponse } from '@/lib/types';
import { getCurrentUser } from '@/lib/server/auth';
import { hasEventSong, isHubMode } from '@/lib/server/config';
import { json } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The signed-in person, and whether page cues can be sent to EventSong (`eventSong`). In hub mode every answer, also
 * the one for the signed-out, says `hub: true`: that is how the page knows.
 *
 * The signed-out get a 401. With `?optional` they get `user: null` instead, which browsers do not log as an error.
 * Pages of versions up to 1.2.0 ask without it: phones keep the installed version until its next launch.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  const hub = isHubMode() ? { hub: true as const } : {};
  if (user) return json<MeResponse>({ user, eventSong: hasEventSong(), ...hub });
  const optional = new URL(request.url).searchParams.has('optional');
  return optional
    ? json<MeResponse>({ user, eventSong: false, ...hub })
    : json({ error: 'unauthenticated', ...hub }, 401);
}
