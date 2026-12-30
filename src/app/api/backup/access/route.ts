import { mayManageBackup } from '@/lib/server/access';
import { withChurchTools } from '@/lib/server/auth';
import { json } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Whether to offer the backup page to the signed-in person. The other backup routes check the right themselves. */
export async function GET(): Promise<Response> {
  return withChurchTools(async ({ client }) => json<{ allowed: boolean }>({ allowed: await mayManageBackup(client) }));
}
