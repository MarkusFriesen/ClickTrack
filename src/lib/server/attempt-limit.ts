// Limits wrong codes and refused sessions, so that they cannot be guessed by trying. Kept in this process's memory.

import { HttpError } from './http';

/** Attempts are counted for this long; app-config.ts and docs/guide.md say "ten minutes", too. */
const ATTEMPT_WINDOW_MS = 10 * 60_000;
/** Safety limit for the memory used by the counts. */
const MAX_ATTEMPT_KEYS = 10_000;

interface Attempts {
  count: number;
  until: number;
}

// on globalThis so the counts survive module reloads in development
const store = globalThis as typeof globalThis & { __attempts?: Map<string, Attempts> };
const attempts: Map<string, Attempts> = (store.__attempts ??= new Map());

function current(key: string): Attempts {
  const known = attempts.get(key);
  if (known && known.until > Date.now()) return known;
  attempts.delete(key); // so the new entry goes to the end of the map
  const fresh = { count: 0, until: Date.now() + ATTEMPT_WINDOW_MS };
  attempts.set(key, fresh);
  if (attempts.size > MAX_ATTEMPT_KEYS) attempts.delete(attempts.keys().next().value as string);
  return fresh;
}

/**
 * Counts an attempt under `key`; 429 if there were `max` failed ones lately. It counts as failed until the returned
 * function is called, so attempts sent at the same time cannot get past the limit.
 */
export function beginAttempt(key: string, max: number): () => void {
  const entry = current(key);
  if (entry.count >= max) throw new HttpError(429, 'Too many attempts, please try again later');
  entry.count++;
  return () => {
    entry.count--;
  };
}

/**
 * The address a request came from: the last one in `X-Forwarded-For`, which the reverse proxy in front of the app has
 * added itself. The ones before it are sent by the client and can be made up. Not for hub mode, see hub/peer.ts.
 */
export function clientAddress(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown';
}
