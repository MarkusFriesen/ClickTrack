import assert from 'node:assert/strict';
import { channel } from 'node:diagnostics_channel';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { GET as INFO } from '../../../app/api/hub/info/route';
import { OPTIONS, PUT } from '../../../app/api/hub/setlist/[id]/route';
import { watchPeers } from './peer';
import { hasHubSetlist, readHubSetlist } from './setlists';

const PAGE = 'https://click.example.org';
const SECRET = 's'.repeat(43);
const HERE = '127.0.0.1';
const PHONE = '192.168.2.40';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clicktrack-handover-'));
before(() => watchPeers());
beforeEach(() => {
  fs.rmSync(path.join(dir, 'hub'), { recursive: true, force: true });
  Object.assign(process.env, {
    HUB_MODE: 'offline',
    HUB_DATA_DIR: path.join(dir, 'hub'),
    HUB_HANDOVER_ORIGINS: PAGE,
    EVENTSONG_URL: 'http://localhost:3000',
    EVENTSONG_CUE_SECRET: SECRET,
  });
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const lyrics = { blocks: [{ label: 'Verse 1', lines: ['a'] }] };
const song = {
  position: 1,
  songId: 7,
  arrangementId: 71,
  title: 'Song',
  arrangement: '',
  key: null,
  track: { bpm: 90, meter: '4/4', sections: [] },
  source: 'saved',
  links: [],
  canEdit: true,
  updatedAt: null,
  updatedBy: null,
  eighths: true,
  countIn: null,
  clicks: null,
  lyrics,
};
const event = { id: 5, name: 'Service', startDate: '2026-12-27T09:00:00Z', endDate: '' };
const setlist = (patch: object = {}, hour = 12) => ({
  event,
  songs: [{ ...song, ...patch }],
  fetchedAt: `2026-12-26T${hour}:00:00.000Z`,
});

/** A request as it arrives at the route from `address`. */
function arrive(method: string, address: string, headers: Record<string, string>, body?: unknown): Request {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const all: Record<string, string> = { host: 'localhost:3992', 'content-type': 'application/json', ...headers };
  if (text !== undefined) all['content-length'] = String(Buffer.byteLength(text));
  channel('http.server.request.start').publish({ request: { headers: all, socket: { remoteAddress: address } } });
  return new Request('http://localhost:3992/api/hub/setlist/5', { method, headers: all, body: text });
}
const ctx = { params: Promise.resolve({ id: '5' }) };
const put = (headers: Record<string, string>, body: unknown = setlist(), address = HERE) =>
  PUT(arrive('PUT', address, headers, body), ctx);
const server = { authorization: `Bearer ${SECRET}` };

test("EventSong's server on this computer hands over with the secret", async () => {
  const res = await put(server);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.equal(readHubSetlist(5)?.songs[0].canEdit, false);
});

test('a wrong or missing secret, or none on this side, is refused', async () => {
  for (const authorization of ['Bearer wrong', `Bearer ${SECRET}x`, SECRET, 'Bearer ', ''])
    assert.equal((await put({ authorization })).status, 401, authorization);
  assert.equal((await put({})).status, 403);
  delete process.env.EVENTSONG_URL;
  delete process.env.EVENTSONG_CUE_SECRET;
  for (const authorization of ['Bearer undefined', 'Bearer ', `Bearer ${SECRET}`])
    assert.equal((await put({ authorization })).status, 401, authorization);
  assert.equal(hasHubSetlist(5), false);
});

test('another device is refused, even with the secret', async () => {
  assert.equal((await put(server, setlist(), PHONE)).status, 403);
  assert.equal((await put({ ...server, 'x-forwarded-for': HERE }, setlist(), PHONE)).status, 403);
  assert.equal((await put({ ...server, host: 'evil.example:3992' })).status, 403);
  assert.equal(hasHubSetlist(5), false);
});

test('a page hands over by its origin as before; the secret does not replace that', async () => {
  const res = await put({ origin: PAGE });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), PAGE);
  const evil = { origin: 'https://evil.example' };
  for (const headers of [evil, { ...evil, ...server }, { 'sec-fetch-site': 'cross-site', ...server }]) {
    const refused = await put(headers);
    assert.equal(refused.status, 403);
    assert.equal(refused.headers.get('access-control-allow-origin'), null);
  }
  assert.equal((await put({ origin: PAGE }, setlist(), PHONE)).status, 403);
  const asks = await OPTIONS(arrive('OPTIONS', HERE, { origin: PAGE }));
  assert.equal(asks.status, 204);
  assert.equal(asks.headers.get('access-control-allow-headers'), 'content-type');
  assert.equal((await OPTIONS(arrive('OPTIONS', HERE, evil))).status, 403);
});

test('what the server sends is checked like what a page sends, and there is no way in outside hub mode', async () => {
  assert.equal((await put(server, { ...setlist(), event: { ...event, id: 6 } })).status, 400);
  assert.equal((await put(server, { ...setlist(), event: { ...event, startDate: '' } })).status, 400);
  assert.equal((await put(server, setlist({ links: [{ title: '', url: 'javascript:1' }] }))).status, 400);
  assert.equal(hasHubSetlist(5), false);
  delete process.env.HUB_MODE;
  assert.equal((await put(server)).status, 404);
});

test('a new copy replaces the tracks, but not a song text by none', async () => {
  await put(server);
  await put(server, setlist({ lyrics: undefined, track: { bpm: 120, meter: '4/4', sections: [] } }, 13));
  assert.equal(readHubSetlist(5)?.songs[0].track?.bpm, 120);
  assert.deepEqual(readHubSetlist(5)?.songs[0].lyrics, lyrics);
  await put(server, setlist({ lyrics: null }, 14)); // ChurchTools has none any more
  assert.equal(readHubSetlist(5)?.songs[0].lyrics, null);
});

test('EventSong is told which services are here and since when; the same copy again does not count as newer', async () => {
  const info = async () => (await INFO(arrive('GET', HERE, {}))).json();
  const none = await info();
  assert.deepEqual([none.ok, none.app, none.events, none.savedAt], [true, 'clicktrack', [], {}]);

  const before = Date.now();
  await put(server);
  const { events, savedAt } = await info();
  assert.deepEqual(events, [5]);
  assert.deepEqual(Object.keys(savedAt), ['5']);
  assert.ok(Math.abs(Date.parse(savedAt['5']) - before) < 60_000);

  const wednesday = new Date('2026-12-23T10:00:00.000Z');
  fs.utimesSync(path.join(dir, 'hub', '5.json'), wednesday, wednesday);
  assert.equal((await info()).savedAt['5'], wednesday.toISOString());
  await put({ origin: PAGE }); // the page opened once more with its saved copy
  await put(server, setlist({}, 11)); // an older one
  assert.equal((await info()).savedAt['5'], wednesday.toISOString());
  await put({ origin: PAGE }, setlist({ eighths: false })); // a setting changed on the page
  assert.ok(Date.parse((await info()).savedAt['5']) >= before - 60_000);

  assert.equal((await INFO(arrive('GET', PHONE, {}))).status, 403);
});
