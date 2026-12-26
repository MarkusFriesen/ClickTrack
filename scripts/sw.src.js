// ClickTrack service worker (source). `npm run build` turns this into public/sw.js with scripts/build-sw.mjs,
// which fills in the three `@build` lines: the build's version, its Next.js build ID and the complete list of files
// the app needs (the pages, every /_next/static file incl. fonts, the manifest, icons and every voice file).
//
// - Install downloads that whole list into a cache named after the version. Any failed file fails the install, so a
//   worker never takes over with half a cache; the browser tries again on its next update check.
// - The old version's cache is deleted only when the new worker activates, i.e. after its own cache is complete.
// - A new version waits. It takes over when the app is next launched (no open window left), or when the person taps
//   "Update now" on the services screen, which the page only offers where nothing is playing. It never takes over
//   or reloads a page by itself while a song plays.
// - Opening the app never waits on the network: the shell comes from this version's cache. New versions arrive via
//   the browser's update check of this file, not via the page request.
// - API calls are never cached; only same-origin GET requests are handled.

const VERSION = 'dev'; // @build:VERSION
const BUILD_ID = ''; // @build:BUILD_ID
const PRECACHE = ['/']; // @build:PRECACHE

const PREFIX = 'clicktrack-';
const CACHE = PREFIX + VERSION;
const PRECACHED = new Set(PRECACHE);
/** How long a page request other than the app shell may take before the cached shell is used. */
const NAV_TIMEOUT_MS = 3000;
/** The pages of the app: the app itself, and the window on the projector (/display). */
const PAGES = ['/', '/display'];
/** Parallel downloads during install: enough to be quick, few enough for a phone on poor Wi-Fi. */
const BATCH = 6;

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
  // Edge, and so probably Chrome, can drop a request made while the page is being reloaded if it has to pass a
  // worker's fetch handler, even with `keepalive`: the last page cue (usePageCues.ts) would be lost. This worker has
  // no use for a POST anyway.
  event.addRoutes?.({ condition: { requestMethod: 'post' }, source: 'network' })?.catch(() => undefined);
});

async function precache() {
  // start clean: an earlier, failed attempt of this version may have left part of a cache
  await caches.delete(CACHE);
  const cache = await caches.open(CACHE);
  try {
    for (let i = 0; i < PRECACHE.length; i += BATCH) {
      await Promise.all(
        PRECACHE.slice(i, i + BATCH).map(async (url) => {
          // bypass the HTTP cache: the files must be the ones of this build
          let res = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
          if (!res.ok || res.type !== 'basic') throw new Error(`precache ${url}: HTTP ${res.status}`);
          if (PAGES.includes(url)) {
            const html = await res.clone().text();
            // the page must belong to this build, or its scripts would not be in this cache
            if (BUILD_ID && !html.includes(BUILD_ID))
              throw new Error(`precache ${url}: the server sent a page of another build`);
            // a redirected response cannot answer a page request (Safari refuses it)
            if (res.redirected) res = new Response(html, { status: res.status, headers: res.headers });
          }
          await cache.put(url, res);
        }),
      );
    }
  } catch (err) {
    await caches.delete(CACHE);
    throw err; // fails the install: the current version stays in charge
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // this version's cache is complete (install succeeded), so the older ones can go
      for (const key of await caches.keys()) if (key !== CACHE && key.startsWith(PREFIX)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'skip-waiting') {
    // sent by the page when the person taps "Update now" (never while a song plays)
    self.skipWaiting();
  } else if (type === 'status' && event.ports[0]) {
    // how complete this version's cache is, for the "ready for flight mode" line
    const port = event.ports[0];
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE);
        let missing = 0;
        for (const url of PRECACHE) if (!(await cache.match(url))) missing++;
        port.postMessage({ type: 'status', version: VERSION, total: PRECACHE.length, missing });
      })(),
    );
  }
});

function isStatic(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/voices/') ||
    /^\/(icon-\d+|icon-maskable-\d+|apple-touch-icon)\.png$/.test(url.pathname) ||
    url.pathname === '/manifest.webmanifest'
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(page(req, url));
    return;
  }
  if (PRECACHED.has(url.pathname + url.search) || isStatic(url)) event.respondWith(file(req));
});

/** Page requests: the app's pages at once from this version's cache; anything else from the network, briefly. */
async function page(req, url) {
  const cache = await caches.open(CACHE);
  if (PAGES.includes(url.pathname)) {
    const shell = await cache.match(url.pathname);
    if (shell) return shell;
  }
  try {
    return await Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NAV_TIMEOUT_MS)),
    ]);
  } catch {
    return (await cache.match('/')) || (await caches.match('/')) || Response.error();
  }
}

/** Static files: from the cache (they are part of the build), else from the network and kept. */
async function file(req) {
  const cache = await caches.open(CACHE);
  const hit = (await cache.match(req)) || (await caches.match(req));
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic' && res.status === 200) cache.put(req, res.clone()).catch(() => undefined);
  return res;
}
