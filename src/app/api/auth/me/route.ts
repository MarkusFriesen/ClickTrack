import type { MeResponse } from '@/lib/types';
import { getCurrentUser } from '@/lib/server/auth';
import { hasEventSong, isHubMode } from '@/lib/server/config';
import { json } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The signed-in person, and whether page cues can be sent to EventSong (`eventSong`). In hub mode every answer, also
 * the 401, says `hub: true`: that is how the page knows.
 */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  const hub = isHubMode() ? { hub: true as const } : {};
  if (!user) return json({ error: 'unauthenticated', ...hub }, 401);
  return json<MeResponse>({ user, eventSong: hasEventSong(), ...hub });
}
