import path from 'node:path';
import { isLocalHost } from './local-host';

/** Raised when required environment variables are missing or invalid. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export interface AppConfig {
  /** ChurchTools base URL without trailing slash; empty in hub mode. */
  churchToolsUrl: string;
  /** Origin (scheme + host + port) of the ChurchTools instance. */
  churchToolsOrigin: string;
  sessionSecret: string;
  cookieSecure: boolean;
  sessionTtlSeconds: number;
  /** Lifetime of a session without "remember me" (browser-session cookie). */
  sessionTtlShortSeconds: number;
}

let cached: AppConfig | undefined;

function readChurchToolsUrl(value: string | undefined): { url: string; origin: string } {
  const raw = value?.trim();
  if (!raw)
    throw new ConfigError('Environment variable CHURCHTOOLS_URL is required (e.g. https://mychurch.church.tools).');
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ConfigError('CHURCHTOOLS_URL is not a valid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ConfigError('CHURCHTOOLS_URL must start with http:// or https://.');
  }
  return { url: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, ''), origin: parsed.origin };
}

function positive(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new ConfigError(`${name} must be a positive number.`);
  return value;
}

// --- hub mode ---------------------------------------------------------------------------
// On a computer without internet: serves the setlists handed over to it to phones on the same Wi-Fi, over plain http.

/** HUB_MODE=offline: no ChurchTools, whatever else is set. */
export function isHubMode(env: Record<string, string | undefined> = process.env): boolean {
  return env.HUB_MODE?.trim().toLowerCase() === 'offline';
}

/** Folder of the handed-over setlists (HUB_DATA_DIR, default `<DATA_DIR>/hub`). */
export function getHubDataDir(): string {
  const raw = process.env.HUB_DATA_DIR?.trim();
  return path.resolve(/*turbopackIgnore: true*/ raw || path.join(/*turbopackIgnore: true*/ getDataDir(), 'hub'));
}

/** Fixed code for joining (HUB_PAIRING_CODE), in capital letters; null: not set, each start makes a new one. */
export function getHubPairingCode(): string | null {
  const code = process.env.HUB_PAIRING_CODE?.replace(/[\s-]/g, '').toUpperCase();
  if (!code) return null;
  if (!/^[A-Z0-9]{6,32}$/.test(code)) throw new ConfigError('HUB_PAIRING_CODE must be 6 to 32 letters and digits.');
  return code;
}

/** Origins of the online ClickTrack pages that may hand over a service (HUB_HANDOVER_ORIGINS); empty: none. */
export function getHubHandoverOrigins(): string[] {
  const entries = (process.env.HUB_HANDOVER_ORIGINS ?? '').split(',').map((entry) => entry.trim());
  return entries.filter(Boolean).map((entry) => {
    const url = URL.canParse(entry) ? new URL(entry) : null;
    if (!url || !/^https?:$/.test(url.protocol) || url.pathname !== '/' || url.search || url.hash || url.username)
      throw new ConfigError('HUB_HANDOVER_ORIGINS must list origins like https://click.example.org, with commas.');
    return url.origin;
  });
}

// --- sign-in branding ------------------------------------------------------------------
// CHURCH_NAME is named as in the sibling app EventSongDownloaderJs, so both are configured alike; CHURCH_BRANDING
// is ClickTrack's own switch for the church name next to the ChurchTools mark.

export interface BrandingConfig {
  /** ChurchTools base URL without trailing slash; empty in hub mode. */
  churchToolsUrl: string;
  churchToolsOrigin: string;
  /** false when CHURCH_BRANDING=off: no church name, and ChurchTools is not asked for one. */
  churchIdentity: boolean;
  /** Optional church name (CHURCH_NAME); otherwise siteName from ChurchTools /api/info. */
  churchName?: string;
}

function readSwitch(name: string, value: string | undefined, fallback: boolean): boolean {
  const raw = value?.trim().toLowerCase();
  if (!raw) return fallback;
  if (['on', 'true', '1', 'yes'].includes(raw)) return true;
  if (['off', 'false', '0', 'no'].includes(raw)) return false;
  throw new ConfigError(`${name} must be "on" or "off".`);
}

/**
 * Reads the sign-in branding variables from `env` (does not require SESSION_SECRET). Throws ConfigError if
 * CHURCHTOOLS_URL (not needed in hub mode) or CHURCH_BRANDING are invalid.
 */
export function parseBrandingConfig(env: Record<string, string | undefined>): BrandingConfig {
  const { url, origin } = isHubMode(env) ? { url: '', origin: '' } : readChurchToolsUrl(env.CHURCHTOOLS_URL);
  const churchIdentity = readSwitch('CHURCH_BRANDING', env.CHURCH_BRANDING, true);
  const churchName = env.CHURCH_NAME?.trim().slice(0, 200) || undefined;
  return { churchToolsUrl: url, churchToolsOrigin: origin, churchIdentity, churchName };
}

/** Branding settings from the environment, read on each call (cheap; the name is cached in branding.ts). */
export function getBrandingConfig(): BrandingConfig {
  return parseBrandingConfig(process.env);
}

// --- EventSong ------------------------------------------------------------------------
// The sibling app with the chord sheets; it gets page cues while a song plays (src/lib/server/page-cue.ts).

export interface EventSongConfig {
  /** Base URL as this server reaches it, without trailing slash. */
  url: string;
  /** Known to both servers: CLICKTRACK_CUE_SECRET there. */
  secret: string;
}

/**
 * EVENTSONG_URL and EVENTSONG_CUE_SECRET; null when neither is set (no page cues). Throws ConfigError when only one is
 * set or a value is invalid. Plain http is only accepted in the local network: the secret goes along with every cue.
 */
export function parseEventSongConfig(env: Record<string, string | undefined>): EventSongConfig | null {
  const raw = env.EVENTSONG_URL?.trim();
  const secret = env.EVENTSONG_CUE_SECRET?.trim();
  if (!raw && !secret) return null;
  if (!raw || !secret) throw new ConfigError('EVENTSONG_URL and EVENTSONG_CUE_SECRET must be set together.');
  if (secret.length < 32) throw new ConfigError('EVENTSONG_CUE_SECRET must be at least 32 characters long.');
  if (!URL.canParse(raw)) throw new ConfigError('EVENTSONG_URL is not a valid URL.');
  const { protocol, origin, hostname, pathname } = new URL(raw);
  if (protocol !== 'http:' && protocol !== 'https:')
    throw new ConfigError('EVENTSONG_URL must start with http:// or https://.');
  if (protocol === 'http:' && !isLocalHost(hostname))
    throw new ConfigError(
      'EVENTSONG_URL must start with https://. http:// is only for localhost, a private address or a Docker name.',
    );
  return { url: `${origin}${pathname}`.replace(/\/+$/, ''), secret };
}

export function getEventSongConfig(): EventSongConfig | null {
  return parseEventSongConfig(process.env);
}

/** The mistake that was logged last: every session check asks hasEventSong, once in the log is enough. */
let loggedMistake = '';

/** Whether page cues can be sent. A mistake in the configuration is logged and counts as no. */
export function hasEventSong(): boolean {
  try {
    return getEventSongConfig() !== null;
  } catch (err) {
    const mistake = err instanceof Error ? err.message : 'invalid EventSong settings';
    if (mistake !== loggedMistake) console.error(`[config] ${mistake}`);
    loggedMistake = mistake;
    return false;
  }
}

/** Folder of the SQLite track store (DATA_DIR, default ./data). Read lazily on each call. */
export function getDataDir(): string {
  const raw = process.env.DATA_DIR?.trim();
  return path.resolve(/*turbopackIgnore: true*/ raw || path.join(/*turbopackIgnore: true*/ process.cwd(), 'data'));
}

/** Reads and validates the environment on first use (never at import/build time). */
export function getConfig(): AppConfig {
  if (cached) return cached;
  const hub = isHubMode();
  const { url, origin } = hub ? { url: '', origin: '' } : readChurchToolsUrl(process.env.CHURCHTOOLS_URL);
  const sessionSecret = process.env.SESSION_SECRET ?? '';
  if (sessionSecret.length < 32)
    throw new ConfigError('Environment variable SESSION_SECRET is required and must be at least 32 characters long.');
  cached = {
    churchToolsUrl: url,
    churchToolsOrigin: origin,
    sessionSecret,
    // the hub is reached over plain http
    cookieSecure: !hub && process.env.COOKIE_SECURE?.trim().toLowerCase() !== 'false',
    // A musician signs in at home and must still be signed in on Sunday: default 30 days.
    sessionTtlSeconds: Math.round(positive('SESSION_TTL_DAYS', 30) * 24 * 3600),
    sessionTtlShortSeconds: Math.round(positive('SESSION_TTL_HOURS_SHORT', 12) * 3600),
  };
  return cached;
}
