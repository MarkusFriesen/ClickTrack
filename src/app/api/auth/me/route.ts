import type { MeResponse } from '@/lib/types';
import { getCurrentUser } from '@/lib/server/auth';
import { hasEventSong } from '@/lib/server/config';
import { json, jsonError } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The signed-in person, and whether page cues can be sent to EventSong (`eventSong`). */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  return user ? json<MeResponse>({ user, eventSong: hasEventSong() }) : jsonError(401, 'unauthenticated');
}
