import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import { POST } from '../../app/api/eventsong/setlist/[eventId]/route';
import { appConfig } from '../app-config';
import type { Setlist } from '../types';
import { jarOfCookies } from './handed-login';

const EVENT = 5;
const HIDDEN = 6;
const COOKIES = 'ChurchTools_ct_x=s3cr3t; lang=de';
const { maxFailed } = appConfig.server.handedLogin;

/** What ChurchTools was asked, with which cookies. */
const asked: { path: string; cookie: string }[] = [];
let down = false;
let eventDown = false;

/** Like the real one: whoami answers an unknown session with 200 and the anonymous person. */
const churchTools = http.createServer((req, res) => {
  const { pathname } = new URL(req.url!, 'http://ct');
  const cookie = req.headers.cookie ?? '';
  asked.push({ path: pathname, cookie });
  const send = (status: number, data: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Set-Cookie': 'ChurchTools_ct_x=renewed; Path=/' });
    res.end(JSON.stringify(status === 200 ? { data } : { message: 'no' }));
  };
  if (down) return send(503, null);
  const known = cookie.includes('ChurchTools_ct_x=');
  if (pathname === '/api/whoami') return send(200, known ? { id: 7, firstName: 'Dana' } : { id: -1 });
  if (!known) return send(401, null);
  if (pathname.startsWith(`/api/events/${HIDDEN}`)) return send(403, null);
  if (pathname === '/api/permissions/global') return send(200, { churchservice: { 'edit songcategory': [1] } });
  if (eventDown && pathname === `/api/events/${EVENT}`) return send(503, null);
  if (pathname === `/api/events/${EVENT}`)
    return send(200, { id: EVENT, name: 'Service', startDate: '2026-12-27T09:00:00Z', endDate: '' });
  if (pathname === `/api/events/${EVENT}/agenda`)
    return send(200, { items: [{ position: 1, song: { songId: 3, arrangementId: 31, title: 'Song' } }] });
  if (pathname === `/api/events/${EVENT}/agenda/songs`)
    return send(200, [
      { id: 3, name: 'Song', category: { id: 1 }, arrangements: [{ id: 31, tempo: 90, beat: '3/4' }] },
    ]);
  return send(404, null);
});

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clicktrack-handed-'));
before(async () => {
  await new Promise<void>((resolve) => churchTools.listen(0, '127.0.0.1', resolve));
  process.env.CHURCHTOOLS_URL = `http://127.0.0.1:${(churchTools.address() as AddressInfo).port}`;
  process.env.SESSION_SECRET = 'x'.repeat(32);
  process.env.DATA_DIR = dir;
});
afterEach(() => {
  asked.length = 0;
  down = false;
  eventDown = false;
  delete process.env.HUB_MODE;
});
after(() => {
  churchTools.close();
  churchTools.closeAllConnections();
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows: the track store is still open
  }
});

let visitors = 0;
function ask(body: unknown, headers: Record<string, string> = {}, event = EVENT): Promise<Response> {
  const request = new Request(`https://click.example.org/api/eventsong/setlist/${event}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.0.${++visitors}`, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return POST(request, { params: Promise.resolve({ eventId: String(event) }) });
}

test('a server with the session of a person gets the setlist of that person, and nothing is kept', async () => {
  const res = await ask({ cookies: COOKIES });
  assert.equal(res.status, 200);
  const setlist = (await res.json()) as Setlist;
  assert.equal(setlist.event.name, 'Service');
  assert.deepEqual(setlist.songs[0].track, { bpm: 90, meter: '3/4', sections: [] });
  assert.equal(res.headers.get('set-cookie'), null);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(!JSON.stringify(setlist).includes('s3cr3t'));
});

test('an anonymous or expired session is refused before anything else is asked', async (t) => {
  const log = t.mock.method(console, 'error', () => undefined);
  const res = await ask({ cookies: 'other=s3cr3t' });
  assert.equal(res.status, 401);
  assert.deepEqual(
    asked.map((a) => a.path),
    ['/api/whoami'],
  );
  assert.ok(!(await res.text()).includes('s3cr3t'));
  assert.equal(log.mock.callCount(), 0);
});

test('a person who may not see the event gets 403', async () => {
  assert.equal((await ask({ cookies: COOKIES }, {}, HIDDEN)).status, 403);
});

test('no setlist without the event: it could not be handed over', async () => {
  eventDown = true;
  assert.equal((await ask({ cookies: COOKIES })).status, 502);
  assert.ok(asked.some((a) => a.path === `/api/events/${EVENT}/agenda`));
});

test('the cookies are for the configured ChurchTools only, whatever the sender says', () => {
  const url = process.env.CHURCHTOOLS_URL!;
  const jar = jarOfCookies('a=1; b="2="');
  assert.equal(jar.getCookieStringSync(`${url}/api/whoami`), 'a=1; b="2="');
  assert.equal(jar.getCookieStringSync('https://evil.example/'), '');
  assert.ok(jar.serializeSync()?.cookies.every((c) => c.domain === '127.0.0.1' && c.hostOnly));
  for (const bad of [
    undefined,
    null,
    '',
    7,
    ['a=1'],
    { a: '1' },
    'a',
    '=1',
    'a=1; Domain',
    'a=1\r\nX: 1',
    'a=1;',
    `a=${'x'.repeat(9000)}`,
    Array(31).fill('a=1').join('; '),
  ])
    assert.throws(() => jarOfCookies(bad), /Invalid cookies/, String(bad).slice(0, 40));
  // these are cookies called Domain and Path here, not what they mean in Set-Cookie
  const named = jarOfCookies('a=1; Domain=evil.example; Path=/x');
  assert.equal(named.getCookieStringSync('https://evil.example/x'), '');
});

test('no browser, no other content type, no large body', async () => {
  for (const headers of [
    { Origin: 'https://evil.example' },
    { Origin: 'https://click.example.org' },
    { Origin: 'null' },
  ])
    assert.equal((await ask({ cookies: COOKIES }, headers)).status, 403);
  assert.equal((await ask({ cookies: COOKIES }, { 'Sec-Fetch-Site': 'same-origin' })).status, 403);
  assert.equal((await ask({ cookies: COOKIES }, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await ask({ cookies: 'a='.padEnd(17 * 1024, 'x') })).status, 413);
  assert.equal((await ask('{')).status, 400);
  assert.equal((await ask({})).status, 400);
  assert.deepEqual(asked, []);
});

test('the route is not there in hub mode', async () => {
  process.env.HUB_MODE = 'offline';
  assert.equal((await ask({ cookies: COOKIES })).status, 404);
  assert.deepEqual(asked, []);
});

test('too many refused sessions from one address: 429, also for a good one; others are not affected', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const from = { 'X-Forwarded-For': '1.2.3.4, 10.9.9.9' };
  assert.equal((await ask({ cookies: COOKIES }, from)).status, 200); // good ones do not count
  down = true; // nor does a ChurchTools that is down
  assert.equal((await ask({ cookies: COOKIES }, from)).status, 502);
  down = false;
  for (let n = 0; n < maxFailed; n++) assert.equal((await ask({ cookies: 'x=1' }, from)).status, 401);
  assert.equal((await ask({ cookies: COOKIES }, from)).status, 429);
  // the client's own part of the header does not help
  assert.equal((await ask({ cookies: COOKIES }, { 'X-Forwarded-For': '5.6.7.8, 10.9.9.9' })).status, 429);
  assert.equal((await ask({ cookies: COOKIES })).status, 200);
});
