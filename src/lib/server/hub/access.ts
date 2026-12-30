import { headers } from 'next/headers';
import { de } from '@/lib/messages/de';
import { en } from '@/lib/messages/en';
import type { SessionUser } from '@/lib/types';
import { HttpError, handleRoute } from '../http';
import { getSession } from '../session';
import { isLoopback } from './peer';

/** The browser on the hub computer; phones have random ids above this one. */
const COMPUTER_ID = 1;

const textsFor = (sent: Headers) => (/^\s*de\b/i.test(sent.get('accept-language') ?? '') ? de : en);

export const phoneName = (sent: Headers, n: number) => textsFor(sent).hub_phone.replace('{n}', String(n));

/** Who asks, in hub mode: the hub computer itself or a phone that has joined with the pairing code; else null. */
export async function getHubUser(): Promise<SessionUser | null> {
  const sent = await headers();
  if (isLoopback(sent)) return { id: COMPUTER_ID, firstName: textsFor(sent).hub_computer, lastName: '' };
  const { hub, user } = await getSession();
  return hub && user ? user : null;
}

/** Like withChurchTools, in hub mode: 401 for a phone that has not joined. */
export function withHubUser(handler: (user: SessionUser) => Promise<Response>, request?: Request): Promise<Response> {
  return handleRoute(async () => {
    const user = await getHubUser();
    if (!user) throw new HttpError(401, 'unauthenticated');
    return handler(user);
  }, request);
}
