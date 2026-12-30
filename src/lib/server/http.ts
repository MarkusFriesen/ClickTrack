import { isAxiosError } from 'axios';
interface ApiError {
  error: string;
}
import { ConfigError } from './config';
import { describeError, getCtErrorMessage, getStatus } from './churchtools';
import { appConfig } from '../app-config';
import { readLimited } from './read-limited';

/** An error that maps directly to an HTTP response. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

const NO_STORE = { 'Cache-Control': 'no-store' };

export function json<T>(data: T, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

export function jsonError(status: number, error: string): Response {
  return json<ApiError>({ error }, status);
}

/** Mutating routes must send application/json (cheap CSRF protection next to sameSite=lax). */
export function requireJson(request: Request): void {
  const type = request.headers.get('content-type') ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type)) {
    throw new HttpError(415, 'Content-Type must be application/json');
  }
}

/** Largest JSON body the API reads. */
export const MAX_JSON_BYTES = appConfig.server.maxJsonBytes;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * State-changing requests must come from this app's own origin: when an Origin header is present (browsers send it
 * on every cross-origin and every non-GET request) its host must be the host this request was addressed to.
 * Behind a reverse proxy that is the Host header, or X-Forwarded-Host when the proxy sets it; the scheme is not
 * compared because TLS usually ends at the proxy. Requests without an Origin (curl, server-to-server) pass.
 */
export function requireSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) return;
  const origin = request.headers.get('origin');
  if (origin === null) return;
  let originHost: string | null = null;
  try {
    originHost = new URL(origin).host;
  } catch {
    /* "null" or garbage: rejected below */
  }
  const own = [request.headers.get('host'), request.headers.get('x-forwarded-host')].flatMap((h) =>
    h ? h.split(',').map((v) => v.trim().toLowerCase()) : [],
  );
  if (!originHost || !own.includes(originHost.toLowerCase())) throw new HttpError(403, 'Cross-origin request rejected');
}

/** Browsers name the origin with every request that changes something, and most say where the page comes from, too. */
export const isFromBrowser = (request: Request): boolean =>
  request.headers.has('origin') || request.headers.has('sec-fetch-site');

/** Parses the body as a JSON object (requires the JSON content type, at most `maxBytes`). */
export async function readJsonObject(
  request: Request,
  maxBytes: number = MAX_JSON_BYTES,
): Promise<Record<string, unknown>> {
  requireJson(request);
  const bytes = await readLimited(request, maxBytes);
  if (!bytes) throw new HttpError(413, 'Request body too large');
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

/**
 * Runs a route body and converts thrown errors into JSON error responses. Pass the request of every
 * non-GET route: it is checked for a foreign Origin before anything else happens.
 */
export async function handleRoute(fn: () => Promise<Response>, request?: Request): Promise<Response> {
  try {
    if (request) requireSameOrigin(request);
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return jsonError(err.status, err.message);
    if (err instanceof ConfigError) {
      console.error(`[api] ${err.message}`);
      return jsonError(500, 'Server is not configured correctly');
    }
    // Only log a sanitized description: axios errors carry request config incl. credentials.
    console.error(`[api] ${describeError(err)}`);
    if (isAxiosError(err) || getStatus(err) !== undefined) {
      return jsonError(502, getCtErrorMessage(err) ?? 'ChurchTools request failed');
    }
    return jsonError(500, 'Internal server error');
  }
}
