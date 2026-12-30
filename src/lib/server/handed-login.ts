// A person's ChurchTools session, handed over by another server the person is signed in to (EventSong on the computer
// at church). It proves who asks, for this one request: nothing of it is stored, logged or sent back.

import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { CookieJar } from 'tough-cookie';
import { appConfig } from '../app-config';
import { beginAttempt, clientAddress } from './attempt-limit';
import { loadSessionUser } from './auth';
import { createChurchToolsClient, getStatus, serializeJar } from './churchtools';
import { getConfig, isHubMode } from './config';
import { HttpError, handleRoute, readJsonObject } from './http';

const limits = appConfig.server.handedLogin;

/** `name=value`, as in a Cookie header. */
const COOKIE = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+=[\x21-\x3a\x3c-\x7e]*$/;

/**
 * The cookies of a Cookie header (`a=1; b=2`) as cookies of the configured ChurchTools, and of no other host: where
 * they belong is not for the sender to say. 400 when there are none or they are malformed.
 */
export function jarOfCookies(sent: unknown): CookieJar {
  const cookies = typeof sent === 'string' && sent.length <= limits.maxCookieChars ? sent.split(/; */) : [];
  if (!cookies.length || cookies.length > limits.maxCookies || !cookies.every((c) => COOKIE.test(c)))
    throw new HttpError(400, 'Invalid cookies');
  const { churchToolsUrl } = getConfig();
  const secure = churchToolsUrl.startsWith('https:') ? '; Secure' : '';
  const jar = new CookieJar();
  for (const cookie of cookies) jar.setCookieSync(`${cookie}; Path=/${secure}`, churchToolsUrl);
  return jar;
}

/** Only servers: a browser says where the page comes from, and pages have the session of this app. */
function requireServer(request: Request): void {
  if (request.headers.has('origin') || request.headers.has('sec-fetch-site'))
    throw new HttpError(403, 'Only for servers');
}

/**
 * Runs a route body for a server that sends a ChurchTools session (`{ cookies }`). 401 unless ChurchTools knows the
 * person, 403 when the person may not see what is asked for, 429 after too many refused sessions from one address, 404
 * in hub mode. There is no CORS header, so no page of another origin can use it.
 */
export function withHandedLogin(
  request: Request,
  handler: (ctx: { client: ChurchToolsClient; jar: CookieJar }) => Promise<Response>,
): Promise<Response> {
  return handleRoute(async () => {
    if (isHubMode()) throw new HttpError(404, 'Not found');
    requireServer(request);
    const { cookies } = await readJsonObject(request, limits.maxJsonBytes);
    const { client, jar } = createChurchToolsClient(serializeJar(jarOfCookies(cookies)));
    const notFailed = beginAttempt(`handed:${clientAddress(request)}`, limits.maxFailed);
    try {
      await loadSessionUser(client);
    } catch (err) {
      // only a refused session counts, not a ChurchTools that does not answer
      const status = getStatus(err);
      if (status !== 401 && status !== 403) notFailed();
      throw refusal(err);
    }
    notFailed();
    try {
      return await handler({ client, jar });
    } catch (err) {
      throw refusal(err);
    }
  }, request);
}

/** ChurchTools' refusals with their own status: the other server tells the person which one it was. */
function refusal(err: unknown): unknown {
  if (err instanceof HttpError) return err;
  const status = getStatus(err);
  if (status === 401) return new HttpError(401, 'unauthenticated');
  if (status === 403) return new HttpError(403, 'No access to this event');
  return err;
}
