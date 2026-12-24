import { getPublicBranding } from '@/lib/server/branding';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public, no session needed: the church name shown next to the ChurchTools mark on the sign-in screen. Nothing else.
 */
export async function GET(): Promise<Response> {
  const { churchName } = await getPublicBranding();
  return Response.json({ churchName }, { headers: { 'Cache-Control': 'no-cache' } });
}
