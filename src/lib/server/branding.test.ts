import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { ConfigError, parseBrandingConfig } from './config';
import { churchNameFromInfo, getPublicBranding, resetBrandingCache, toPublicBranding } from './branding';

// --- configuration ------------------------------------------------------------------------

test('branding config: by default the church name is on and read from ChurchTools', () => {
  const c = parseBrandingConfig({ CHURCHTOOLS_URL: 'https://mychurch.church.tools/' });
  assert.deepEqual(c, {
    churchToolsUrl: 'https://mychurch.church.tools',
    churchToolsOrigin: 'https://mychurch.church.tools',
    churchIdentity: true,
    churchName: undefined,
  });
});

test('branding config: CHURCH_NAME is trimmed, empty means automatic', () => {
  assert.equal(
    parseBrandingConfig({ CHURCHTOOLS_URL: 'https://a.church.tools', CHURCH_NAME: '  My Church ' }).churchName,
    'My Church',
  );
  assert.equal(
    parseBrandingConfig({ CHURCHTOOLS_URL: 'https://a.church.tools', CHURCH_NAME: '   ' }).churchName,
    undefined,
  );
});

test('branding config: CHURCH_BRANDING switches the church name', () => {
  const on = (v?: string) =>
    parseBrandingConfig({ CHURCHTOOLS_URL: 'https://a.church.tools', CHURCH_BRANDING: v }).churchIdentity;
  assert.equal(on(undefined), true);
  assert.equal(on('on'), true);
  assert.equal(on(' OFF '), false);
  assert.equal(on('false'), false);
  assert.throws(() => on('maybe'), ConfigError);
});

test('branding config: CHURCHTOOLS_URL stays required', () => {
  assert.throws(() => parseBrandingConfig({}), ConfigError);
  assert.throws(() => parseBrandingConfig({ CHURCHTOOLS_URL: 'mychurch.church.tools' }), ConfigError);
});

test('churchNameFromInfo takes siteName, else shortName, else nothing', () => {
  assert.equal(churchNameFromInfo({ siteName: ' My Church ', shortName: 'MC' }), 'My Church');
  assert.equal(churchNameFromInfo({ siteName: '', shortName: 'MC' }), 'MC');
  assert.equal(churchNameFromInfo({ siteName: 42 }), null);
  assert.equal(churchNameFromInfo(null), null);
  assert.equal(churchNameFromInfo('MC'), null);
});

test('the public payload is the church name and nothing else', () => {
  assert.deepEqual(toPublicBranding('My Church'), { churchName: 'My Church' });
  assert.deepEqual(Object.keys(toPublicBranding(null)), ['churchName']);
});

// --- server lookups with a fake ChurchTools ---------------------------------------------------

const ENV_KEYS = ['CHURCHTOOLS_URL', 'CHURCH_NAME', 'CHURCH_BRANDING', 'SESSION_SECRET'] as const;
const savedEnv: Record<string, string | undefined> = {};
const realFetch = globalThis.fetch;
const realWarn = console.warn;
let calls: string[] = [];

function fakeFetch(handler: (url: URL) => Response | Promise<Response>): void {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.href);
    return handler(url);
  }) as typeof fetch;
}

beforeEach(() => {
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
  process.env.CHURCHTOOLS_URL = 'https://mychurch.church.tools';
  calls = [];
  resetBrandingCache();
  console.warn = () => undefined;
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  globalThis.fetch = realFetch;
  console.warn = realWarn;
});

test('the name comes from ChurchTools /api/info and is cached', async () => {
  fakeFetch(() => Response.json({ siteName: 'My Church' }));
  assert.deepEqual(await getPublicBranding(), { churchName: 'My Church' });
  await getPublicBranding();
  assert.deepEqual(calls, ['https://mychurch.church.tools/api/info'], 'asked once; no SESSION_SECRET needed');
});

test('ChurchTools answers with an error: no name, no throw', async () => {
  fakeFetch(() => new Response('down', { status: 503 }));
  assert.deepEqual(await getPublicBranding(), { churchName: null });
});

test('ChurchTools unreachable (network error): no name, no throw', async () => {
  fakeFetch(() => {
    throw new TypeError('fetch failed');
  });
  assert.deepEqual(await getPublicBranding(), { churchName: null });
});

test('ChurchTools answers with something other than JSON (a login page): no name', async () => {
  fakeFetch(() => new Response('<html>', { headers: { 'Content-Type': 'text/html' } }));
  assert.deepEqual(await getPublicBranding(), { churchName: null });
});

test('a redirect away from ChurchTools is not followed', async () => {
  fakeFetch(() => new Response(null, { status: 302, headers: { Location: 'https://evil.example/api/info' } }));
  assert.deepEqual(await getPublicBranding(), { churchName: null });
  assert.deepEqual(calls, ['https://mychurch.church.tools/api/info']);
});

test('CHURCH_NAME overrides /api/info, which is then not asked', async () => {
  process.env.CHURCH_NAME = 'My Church';
  fakeFetch(() => Response.json({ siteName: 'Other' }));
  assert.deepEqual(await getPublicBranding(), { churchName: 'My Church' });
  assert.deepEqual(calls, []);
});

test('CHURCH_BRANDING=off: no name, and ChurchTools is not asked', async () => {
  process.env.CHURCH_BRANDING = 'off';
  process.env.CHURCH_NAME = 'My Church';
  fakeFetch(() => Response.json({ siteName: 'Other' }));
  assert.deepEqual(await getPublicBranding(), { churchName: null });
  assert.deepEqual(calls, []);
});

test('an invalid CHURCH_BRANDING value means no name, no throw', async () => {
  process.env.CHURCH_BRANDING = 'maybe';
  process.env.CHURCH_NAME = 'My Church';
  assert.deepEqual(await getPublicBranding(), { churchName: null });
});
