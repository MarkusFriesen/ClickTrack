import { getBrandingConfig, type BrandingConfig } from './config';
import { downloadPublicFile } from './download';
import { appConfig } from '../app-config';

/**
 * The church name next to the ChurchTools mark on the sign-in screen (no session yet). Modelled on
 * EventSongDownloaderJs (src/lib/server/branding.ts) and configured with the same variable, CHURCH_NAME.
 * Cached and never throws: branding must never stand in the way of signing in.
 */

/** The only data the public endpoint /api/branding hands out. */
export interface PublicBranding {
  /** Church name (CHURCH_NAME, else siteName from ChurchTools /api/info); null when switched off or unknown. */
  churchName: string | null;
}

const SUCCESS_TTL_MS = appConfig.server.branding.successCacheMs;
const FAILURE_TTL_MS = appConfig.server.branding.failureCacheMs;
const INFO_TIMEOUT_MS = appConfig.server.branding.timeoutMs;
const MAX_INFO_BYTES = appConfig.server.branding.maxBytes;
const MAX_NAME_LENGTH = appConfig.server.branding.maxNameLength;

interface CacheEntry {
  key: string;
  value: Promise<string | null>;
  expires: number;
}
let nameCache: CacheEntry | undefined;
const warned = new Set<string>();

/** Logs each distinct message once per process (never contains secrets or response bodies). */
function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`[branding] ${message}`);
}

function readConfig(): BrandingConfig | null {
  try {
    return getBrandingConfig();
  } catch (err) {
    warnOnce(
      `No church name on the sign-in screen, the configuration is invalid: ${err instanceof Error ? err.message : 'unknown error'}`,
    );
    return null;
  }
}

/** siteName (else shortName) from ChurchTools' public /api/info answer; null if there is none. */
export function churchNameFromInfo(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null;
  const obj = json as Record<string, unknown>;
  const pick = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_NAME_LENGTH) : '');
  return pick(obj.siteName) || pick(obj.shortName) || null;
}

/**
 * Asks ChurchTools /api/info with the guarded download helper (download.ts): ChurchTools origin only, also on
 * redirects, at most 3 redirects, 5 s, 256 KB, JSON only, no cookies.
 */
async function fetchChurchName(config: BrandingConfig): Promise<string | null> {
  try {
    const { bytes, contentType } = await downloadPublicFile(
      new URL(`${config.churchToolsUrl}/api/info`),
      config.churchToolsOrigin,
      {
        name: 'ChurchTools /api/info',
        accept: 'application/json',
        maxBytes: MAX_INFO_BYTES,
        timeoutMs: INFO_TIMEOUT_MS,
      },
    );
    if (!contentType.includes('json')) throw new Error(`content type "${contentType || 'none'}"`);
    const name = churchNameFromInfo(JSON.parse(new TextDecoder().decode(bytes)));
    if (!name) warnOnce('ChurchTools /api/info has no siteName; the sign-in screen shows no church name.');
    return name;
  } catch (err) {
    warnOnce(
      `ChurchTools /api/info could not be read (${err instanceof Error ? err.message : 'error'}); the sign-in screen shows no church name.`,
    );
    return null;
  }
}

/**
 * Church name: CHURCH_BRANDING=off -> null, CHURCH_NAME, else ChurchTools /api/info, else null. Never throws.
 * Answers from ChurchTools are kept for an hour, failures for a minute; parallel requests share one call.
 */
export async function getChurchName(): Promise<string | null> {
  const config = readConfig();
  if (!config?.churchIdentity) return null;
  if (config.churchName) return config.churchName;
  if (!config.churchToolsUrl) return null; // hub mode
  const key = config.churchToolsUrl;
  const now = Date.now();
  if (nameCache && nameCache.key === key && nameCache.expires > now) return nameCache.value;
  const entry: CacheEntry = { key, value: fetchChurchName(config).catch(() => null), expires: now + SUCCESS_TTL_MS };
  nameCache = entry;
  void entry.value.then((name) => {
    if (name === null) entry.expires = Date.now() + FAILURE_TTL_MS;
  });
  return entry.value;
}

/** Builds the public payload; nothing else from the configuration may go in. */
export function toPublicBranding(churchName: string | null): PublicBranding {
  return { churchName };
}

/** Everything the sign-in screen needs (see PublicBranding). Never throws. */
export async function getPublicBranding(): Promise<PublicBranding> {
  return toPublicBranding(await getChurchName());
}

/** Test helper: forget the cached name (and the warnings already logged). */
export function resetBrandingCache(): void {
  nameCache = undefined;
  warned.clear();
}
