// Fetch wrapper for this app's API (same origin; the server talks to ChurchTools).

import type { RestoreMode, RestoreReport, SavedTrackSummary } from '@/lib/backup';
import type { PageCue } from '@/lib/page-cue';
import type { CtEventSummary, LoginResponse, MeResponse, RestoredTrack, Setlist, SongDetail } from '@/lib/types';
import type { ClickLevel, Track } from '@/lib/track';
import { appConfig } from '@/lib/app-config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** The server runs in hub mode (said by GET /api/auth/me). */
    readonly hub = false,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** True when the request never reached the server (offline, DNS, captive portal). */
export const isNetworkError = (err: unknown) =>
  err instanceof TypeError || (err instanceof ApiError && err.status === 0);

/**
 * Every request gives up after `timeoutMs` and then counts as offline (status 0). Church Wi-Fi is often "connected,
 * no internet": a request can hang for minutes instead of failing, and the app must not wait for it.
 * The limits leave room for the server's own ChurchTools calls (20 s each).
 */
async function request<T>(
  path: string,
  init?: RequestInit,
  timeoutMs: number = appConfig.network.timeoutMs.default,
  /** Reads the body of a successful answer; errors are always JSON. */
  read: (res: Response) => Promise<unknown> = (res) => res.json(),
): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res: Response;
    let body: unknown = null;
    try {
      res = await fetch(path, {
        ...init,
        headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
        cache: 'no-store',
        signal: ctrl.signal,
      });
      if (res.status === 204) return undefined as T;
      body = await (res.ok ? read(res) : res.json()).catch((err) => {
        if (ctrl.signal.aborted) throw err;
        return null;
      });
    } catch {
      throw new ApiError(0, 'offline');
    }
    if (!res.ok) {
      const error =
        body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : '';
      const hub = !!body && typeof body === 'object' && 'hub' in body && body.hub === true;
      throw new ApiError(res.status, error || `HTTP ${res.status}`, hub);
    }
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

const SHORT = appConfig.network.timeoutMs.short; // quick checks: is the server there, is the session valid
const BACKUP = appConfig.network.timeoutMs.backup;
const LONG = appConfig.network.timeoutMs.long; // the server gathers data from several ChurchTools calls

export interface SongOptionsPatch {
  eighths?: boolean;
  countIn?: 0 | 1 | 2 | null;
  clicks?: ClickLevel[] | null;
}

/** The church name for the sign-in screen (GET /api/branding, no session needed). */
export interface SignInBranding {
  churchName: string | null;
}

export const api = {
  me: () => request<MeResponse>('/api/auth/me?optional', undefined, SHORT),
  // the server asks ChurchTools for the name at most once an hour (5 s limit), then answers from memory
  branding: () => request<SignInBranding>('/api/branding', undefined, appConfig.network.timeoutMs.branding),
  login: (username: string, password: string, rememberMe: boolean) =>
    request<LoginResponse>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ username, password, rememberMe }) },
      appConfig.network.timeoutMs.standard,
    ),
  totp: (code: string) =>
    request<LoginResponse>(
      '/api/auth/totp',
      { method: 'POST', body: JSON.stringify({ code }) },
      appConfig.network.timeoutMs.standard,
    ),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }, SHORT),
  events: (from: string, to: string, days: number[]) => {
    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    return request<CtEventSummary[]>(
      `/api/events?from=${from}&to=${to}&days=${days.join(',')}&tz=${tz}`,
      undefined,
      appConfig.network.timeoutMs.standard,
    );
  },
  setlist: (eventId: number) => request<Setlist>(`/api/events/${eventId}/setlist`, undefined, LONG),
  song: (songId: number, arrangementId: number) =>
    request<SongDetail>(`/api/songs/${songId}/${arrangementId}`, undefined, LONG),
  saveTrack: (songId: number, arrangementId: number, track: Track) =>
    request<{ updatedAt: string; updatedBy: string }>(
      `/api/songs/${songId}/${arrangementId}`,
      { method: 'PUT', body: JSON.stringify({ track }) },
      appConfig.network.timeoutMs.standard,
    ),
  saveOptions: (songId: number, arrangementId: number, options: SongOptionsPatch) =>
    request<{ eighths: boolean; countIn: 0 | 1 | 2 | null; clicks: ClickLevel[] | null }>(
      `/api/songs/${songId}/${arrangementId}`,
      { method: 'PATCH', body: JSON.stringify(options) },
      appConfig.network.timeoutMs.saveOptions,
    ),
  resetTrack: (songId: number, arrangementId: number) =>
    request<void>(`/api/songs/${songId}/${arrangementId}`, { method: 'DELETE' }, appConfig.network.timeoutMs.standard),
  /** Page cue for EventSong; also delivered when the page is just being left. */
  pageCue: (eventId: number, cue: PageCue) =>
    request<void>(
      `/api/eventsong/cue/${eventId}`,
      { method: 'POST', body: JSON.stringify(cue), keepalive: true },
      appConfig.network.timeoutMs.pageCue,
    ),
  /** Whether this person may use the backup page. */
  backupAccess: () => request<{ allowed: boolean }>('/api/backup/access'),
  /** All saved clicktracks, with their song's names from ChurchTools. */
  savedTracks: () => request<SavedTrackSummary[]>('/api/backup/songs', undefined, BACKUP),
  /** The zip file with all clicktracks. */
  backup: () => request<Blob>('/api/backup', undefined, BACKUP, (res) => res.blob()),
  /** Compares a backup with what is saved ('check'), or restores it. */
  restoreBackup: (file: Blob, mode: RestoreMode) =>
    request<RestoreReport>(
      `/api/backup/restore?mode=${mode}`,
      { method: 'POST', body: file, headers: { 'Content-Type': 'application/zip' } },
      BACKUP,
    ),
  /** Undo of resetTrack: brings the deleted track back. */
  restoreTrack: (songId: number, arrangementId: number) =>
    request<RestoredTrack>(
      `/api/songs/${songId}/${arrangementId}/restore`,
      { method: 'POST' },
      appConfig.network.timeoutMs.standard,
    ),
};
