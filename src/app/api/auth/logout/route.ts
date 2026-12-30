import { createChurchToolsClient } from '@/lib/server/churchtools';
import { isHubMode } from '@/lib/server/config';
import { handleRoute } from '@/lib/server/http';
import { getSession } from '@/lib/server/session';
import { appConfig } from '@/lib/app-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handleRoute(async () => {
    const session = await getSession();
    const serializedJar = session.jar;
    session.destroy();

    if (serializedJar && !isHubMode()) {
      // Best effort: also end the session on the ChurchTools side.
      try {
        const { client } = createChurchToolsClient(serializedJar);
        client.setRequestTimeout(appConfig.server.churchTools.logoutTimeoutMs);
        await client.post('/logout', {});
      } catch {
        // ignore - the local session is gone either way
      }
    }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }, request);
}
