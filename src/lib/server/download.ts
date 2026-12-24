import type { CookieJar } from 'tough-cookie';
import { getConfig } from './config';
import { HttpError } from './http';
import { appConfig } from '../app-config';

/**
 * Helpers for downloading files from the configured ChurchTools instance with the user's own session (cookie jar).
 */

export const DEFAULT_MAX_FILE_BYTES = appConfig.server.download.maxFileBytes;
const DEFAULT_TIMEOUT_MS = appConfig.server.download.timeoutMs;
const MAX_URL_LENGTH = appConfig.server.download.maxUrlLength;
const MAX_REDIRECTS = appConfig.server.download.maxRedirects;

// --- url validation ----------------------------------------------------------------

/** Resolves a (possibly relative) URL and ensures it points at the configured ChurchTools origin. */
export function resolveChurchToolsUrl(raw: unknown): URL {
  const { churchToolsUrl, churchToolsOrigin } = getConfig();
  if (typeof raw !== 'string' || !raw.trim() || raw.length > MAX_URL_LENGTH) {
    throw new HttpError(400, 'Invalid file URL');
  }
  let url: URL;
  try {
    url = new URL(raw.trim(), `${churchToolsUrl}/`);
  } catch {
    throw new HttpError(400, 'Invalid file URL');
  }
  if (url.origin !== churchToolsOrigin || url.username || url.password) {
    throw new HttpError(400, 'The file URL must point to the ChurchTools instance');
  }
  return url;
}

// --- download ----------------------------------------------------------------------

export interface DownloadOptions {
  /** Human readable name, used in error messages. */
  name: string;
  /** Accept header sent to ChurchTools. */
  accept?: string;
  /** Size limit in bytes (default 50 MB). */
  maxBytes?: number;
  /** Timeout for the whole download incl. redirects (default 30 s). */
  timeoutMs?: number;
}

export interface DownloadedFile {
  bytes: Uint8Array;
  /** Lower-cased media type without parameters ('' if ChurchTools sent none). */
  contentType: string;
}

const formatMb = (bytes: number): string => `${Math.round(bytes / (1024 * 1024))} MB`;

async function readLimited(response: Response, name: string, maxBytes: number): Promise<Uint8Array> {
  const tooLarge = () => new HttpError(422, `The file "${name}" is too large (max. ${formatMb(maxBytes)})`);
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge();
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw tooLarge();
    return bytes;
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

async function storeCookies(jar: CookieJar, response: Response, url: URL): Promise<void> {
  for (const cookie of response.headers.getSetCookie()) {
    await jar.setCookie(cookie, url.href, { ignoreError: true });
  }
}

const looksLikeLogin = (url: URL): boolean => /login/i.test(url.pathname + url.search);

/**
 * Downloads a file from the ChurchTools instance with the user's cookies. Redirects are
 * followed manually and must stay on the ChurchTools origin; a redirect to a login page or
 * a 401 is reported as `HttpError(401, 'unauthenticated')`. The URL must already be validated
 * with {@link resolveChurchToolsUrl}.
 */
export async function downloadChurchToolsFile(
  jar: CookieJar,
  start: URL,
  options: DownloadOptions,
): Promise<DownloadedFile> {
  return guardedDownload(start, getConfig().churchToolsOrigin, jar, options);
}

/**
 * The same guarded download without any cookies, for public files (the church logo on the sign-in screen): the
 * start URL and every redirect must stay on `origin`, with the same timeout, size limit and redirect limit.
 */
export async function downloadPublicFile(
  start: URL,
  origin: string,
  options: DownloadOptions,
): Promise<DownloadedFile> {
  if (start.origin !== origin || start.username || start.password)
    throw new HttpError(400, `"${options.name}" is not on the allowed origin`);
  return guardedDownload(start, origin, null, options);
}

async function guardedDownload(
  start: URL,
  origin: string,
  jar: CookieJar | null,
  options: DownloadOptions,
): Promise<DownloadedFile> {
  const { name, accept = '*/*', maxBytes = DEFAULT_MAX_FILE_BYTES, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  let url = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { ...(jar ? { Cookie: await jar.getCookieString(url.href) } : {}), Accept: accept },
        redirect: 'manual',
        cache: 'no-store',
        signal,
      });
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new HttpError(502, timedOut ? `Timed out loading "${name}"` : `Could not load "${name}"`);
    }
    if (jar) await storeCookies(jar, response, url);

    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      let next: URL | undefined;
      try {
        next = location ? new URL(location, url) : undefined;
      } catch {
        next = undefined;
      }
      if (!next || next.origin !== origin || next.username || next.password) {
        throw new HttpError(502, `"${name}" was redirected to an unexpected location`);
      }
      if (looksLikeLogin(next)) throw new HttpError(401, 'unauthenticated');
      url = next;
      continue;
    }

    if (response.status === 401) {
      await response.body?.cancel();
      throw new HttpError(401, 'unauthenticated');
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError(502, `Could not load "${name}" (ChurchTools status ${response.status})`);
    }

    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    try {
      return { bytes: await readLimited(response, name, maxBytes), contentType };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(502, `Loading "${name}" failed or took too long`);
    }
  }
  throw new HttpError(502, `"${name}" was redirected too often`);
}
