// Minimal fake ChurchTools for local development (no dependencies): login (incl. 2FA), whoami, events,
// agendas with songs, arrangements with bpm/beat/links, and SongBeamer .sng files.
// Lyrics are placeholder text, not real song lyrics.
//
//   node scripts/mock-churchtools.mjs            -> http://localhost:4000
//   users: demo/demo, totp/totp (code 123456)

import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.MOCK_PORT) || 4000;
const PUBLIC_URL = process.env.MOCK_PUBLIC_URL || `http://localhost:${PORT}`;
const COOKIE = 'ChurchTools_ct_mock';
const DAY = 86_400_000;

const USERS = { demo: { password: 'demo', personId: 1 }, totp: { password: 'totp', personId: 2, totp: true } };
const PERSONS = { 1: { id: 1, firstName: 'Dana', lastName: 'Demo' }, 2: { id: 2, firstName: 'Toni', lastName: 'Totp' } };
const sessions = new Map();

// --- songs -----------------------------------------------------------------------------
const lorem = ['Lorem ipsum dolor sit amet', 'consetetur sadipscing elitr', 'sed diam nonumy eirmod tempor', 'invidunt ut labore et dolore',
  'magna aliquyam erat sed diam', 'voluptua at vero eos et accusam', 'et justo duo dolores et ea rebum', 'stet clita kasd gubergren'];
const block = (label, n, seed) => [label, ...Array.from({ length: n }, (_, i) => `${lorem[(seed + i) % lorem.length]} ${label.toLowerCase().replace(/\s/g, '')}`)];

const SONGS = [
  { id: 101, name: 'Shepherd', bpm: '225', beat: '6/8', key: 'D', link: 'https://www.youtube.com/watch?v=example-shepherd',
    sng: { order: 'Verse 1,Chorus,Verse 2,Chorus,Bridge,Chorus', blocks: [block('Verse 1', 8, 0), block('Chorus', 8, 2), block('Verse 2', 4, 4), block('Bridge', 4, 6)] } },
  { id: 102, name: 'Du hast mich erlöst', bpm: '190', beat: '6/8', key: 'G',
    sng: { order: 'Strophe 1,Refrain,Strophe 2,Refrain,Refrain', blocks: [block('Strophe 1', 4, 1), block('Refrain', 4, 3), block('Strophe 2', 4, 5)] } },
  { id: 103, name: 'Mein Gott, ich brauch nur dich', bpm: '72', beat: '4/4', key: 'A',
    sng: { order: '', blocks: [block('Strophe 1', 4, 2), block('Pre-Chorus', 2, 4), block('Refrain', 4, 6), block('Strophe 2', 4, 0), block('Pre-Chorus', 2, 4), block('Refrain', 4, 6), block('Bridge', 4, 1)] } },
  // the SongBeamer file sits on a second arrangement, not on the planned one
  { id: 104, name: 'Tag für Tag', bpm: '70', beat: '4/4', key: 'E', sngOnOther: true,
    sng: { order: 'Strophe 1,Refrain,Strophe 2,Refrain,Refrain', blocks: [block('Strophe 1', 4, 1), block('Refrain', 4, 2), block('Strophe 2', 4, 3)] } },
  { id: 105, name: 'Die Liebe des Retters', bpm: null, beat: null, key: 'C',
    sng: { order: 'Strophe 1,Refrain,Strophe 2,Refrain', blocks: [block('Strophe 1', 4, 3), block('Refrain', 4, 5), block('Strophe 2', 4, 7)] } },
];
const SONG_BY_ID = new Map(SONGS.map((s) => [s.id, s]));
const arrId = (s) => s.id * 10 + 1;

function sngText(s) {
  const lines = ['#LangCount=1', `#Title=${s.name}`, '#Editor=Mock ChurchTools'];
  if (s.sng.order) lines.push(`#VerseOrder=${s.sng.order}`);
  for (const b of s.sng.blocks) lines.push('---', ...b);
  return lines.join('\r\n') + '\r\n';
}

function arrangement(s) {
  const files = s.sng && !s.sngOnOther ? [{ name: `${s.name}.sng`, filename: `h${s.id}`, fileUrl: `${PUBLIC_URL}/?q=public/filedownload&id=${s.id}&filename=h${s.id}` }] : [];
  files.push({ name: `${s.name} Akkorde.pdf`, filename: `p${s.id}`, fileUrl: `${PUBLIC_URL}/?q=public/filedownload&id=${s.id}9&filename=p${s.id}` });
  return {
    id: arrId(s), name: 'Standard', isDefault: true, keyOfArrangement: s.key, bpm: s.bpm, beat: s.beat, duration: null,
    // links have the shape real ChurchTools sends ("FileOrLink"): the address is in fileUrl, not url
    note: null, files, links: s.link ? [{ domainType: 'song_arrangement', domainId: String(arrId(s)), name: 'Original (YouTube)', filename: s.link, fileUrl: s.link }] : [],
  };
}
const otherArrangement = (s) => ({
  id: s.id * 10 + 2, name: 'Akustik', isDefault: false, keyOfArrangement: s.key, bpm: s.bpm, beat: s.beat, duration: null, note: null, links: [],
  files: [{ name: `${s.name}.sng`, filename: `h${s.id}`, fileUrl: `${PUBLIC_URL}/?q=public/filedownload&id=${s.id}&filename=h${s.id}` }],
});
const songJson = (s) => ({ id: s.id, name: s.name, author: 'Mock', category: { id: 1, name: 'Lobpreis' },
  arrangements: s.sngOnOther ? [arrangement(s), otherArrangement(s)] : [arrangement(s)] });

// --- events ----------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
const EVENTS = [];
for (let d = new Date(today.getTime() - 60 * DAY); d < new Date(today.getTime() + 90 * DAY); d = new Date(d.getTime() + DAY)) {
  const id = Number(ymd(d).replace(/-/g, ''));
  if (d.getUTCDay() === 0) EVENTS.push({ id: id * 10 + 1, name: 'Gottesdienst', startDate: `${ymd(d)}T09:00:00Z`, endDate: `${ymd(d)}T10:30:00Z` });
  if (d.getUTCDay() === 4) EVENTS.push({ id: id * 10 + 2, name: 'Bandprobe', startDate: `${ymd(d)}T18:00:00Z`, endDate: `${ymd(d)}T20:00:00Z` });
  // events the services list leaves out: one without an agenda, one whose agenda has no songs
  if (d.getUTCDay() === 0) EVENTS.push({ id: id * 10 + 3, name: 'Kirchencafé', startDate: `${ymd(d)}T11:00:00Z`, endDate: `${ymd(d)}T12:00:00Z`, agenda: 'none' });
  if (d.getUTCDay() === 0) EVENTS.push({ id: id * 10 + 4, name: 'Abendandacht', startDate: `${ymd(d)}T18:00:00Z`, endDate: `${ymd(d)}T19:00:00Z`, agenda: 'empty' });
}
const EVENT_BY_ID = new Map(EVENTS.map((e) => [e.id, e]));
function songsOf(event) {
  const w = Math.floor(Date.parse(event.startDate) / (7 * DAY));
  const order = [101, 102, 103, 104, 105];
  const k = ((w % 5) + 5) % 5;
  return [...order.slice(k), ...order.slice(0, k)].map((id) => SONG_BY_ID.get(id));
}
function agenda(event) {
  const base = event.id * 100;
  let pos = 1;
  const items = [{ id: base + pos, position: pos++, type: 'header', title: 'Lobpreis', song: null }];
  for (const s of songsOf(event)) items.push({ id: base + pos, position: pos++, type: 'song', title: s.name, song: { songId: s.id, arrangementId: arrId(s), title: s.name, arrangement: 'Standard' } });
  items.push({ id: base + pos, position: pos++, type: 'normal', title: 'Predigt', song: null });
  return { id: event.id, name: event.name, items };
}

// --- http ------------------------------------------------------------------------------
const send = (res, status, body, headers = {}) => {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': data.length, ...headers });
  res.end(data);
};
const cookieOf = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((p) => p.trim().split('=')));
const session = (req) => sessions.get(cookieOf(req)[COOKIE]);
const readJson = (req) => new Promise((resolve) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } }); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://mock');
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;

  if (path === '/' && url.searchParams.get('q') === 'public/filedownload') {
    if (!session(req)?.ok) { res.writeHead(302, { Location: '/?q=login' }); return res.end(); }
    const s = SONG_BY_ID.get(Number(url.searchParams.get('id')));
    if (!s?.sng) return send(res, 404, { message: 'File not found' });
    const body = Buffer.from(sngText(s), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length });
    return res.end(body);
  }
  if (path === '/api/info') return send(res, 200, { siteName: 'Mock-Gemeinde Musterstadt' });  if (path === '/api/login' && method === 'POST') {
    const body = await readJson(req);
    const user = USERS[body.username];
    if (!user || user.password !== body.password) return send(res, 400, { message: 'Benutzername oder Passwort ist falsch.' });
    const token = crypto.randomBytes(16).toString('hex');
    sessions.set(token, { personId: user.personId, ok: !user.totp });
    const headers = { 'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly` };
    return send(res, 200, { data: { status: user.totp ? 'totp' : 'success', personId: user.personId } }, headers);
  }
  if (path === '/api/login/totp' && method === 'POST') {
    const s = session(req), body = await readJson(req);
    if (!s || String(body.code) !== '123456') return send(res, 400, { message: 'Code ungültig' });
    s.ok = true;
    return send(res, 200, { data: { status: 'success' } });
  }
  if (path === '/api/logout') { sessions.delete(cookieOf(req)[COOKIE]); return send(res, 200, { data: null }); }
  if (path === '/api/csrftoken') return send(res, 200, { data: 'mock-csrf' });
  if (!path.startsWith('/api/')) return send(res, 404, { message: 'Not found' });

  const s = session(req);
  if (!s?.ok) return send(res, 401, { message: 'Session expired!' });
  if (path === '/api/whoami') return send(res, 200, { data: PERSONS[s.personId] });
  if (path === '/api/events') {
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    const data = EVENTS.filter((e) => (!from || e.startDate.slice(0, 10) >= from) && (!to || e.startDate.slice(0, 10) <= to));
    return send(res, 200, { data, meta: { count: data.length, pagination: { total: data.length, limit: 100, current: 1, lastPage: 1 } } });
  }
  let m = path.match(/^\/api\/events\/(\d+)\/agenda(\/songs)?$/);
  if (m) {
    const e = EVENT_BY_ID.get(Number(m[1]));
    if (!e || e.agenda === 'none') return send(res, 404, { message: 'Agenda not found' });
    if (e.agenda === 'empty') return send(res, 200, { data: m[2] ? [] : { id: e.id, name: e.name, items: [{ id: e.id * 100 + 1, position: 1, type: 'normal', title: 'Andacht', song: null }] } });
    return send(res, 200, { data: m[2] ? songsOf(e).map(songJson) : agenda(e) });
  }
  m = path.match(/^\/api\/events\/(\d+)$/);
  if (m) {
    const e = EVENT_BY_ID.get(Number(m[1]));
    return e ? send(res, 200, { data: e }) : send(res, 404, { message: 'Event not found' });
  }
  m = path.match(/^\/api\/songs\/(\d+)$/);
  if (m) {
    const song = SONG_BY_ID.get(Number(m[1]));
    return song ? send(res, 200, { data: songJson(song) }) : send(res, 404, { message: 'Song not found' });
  }
  return send(res, 404, { message: 'Not found' });
}).listen(PORT, () => console.log(`Mock ChurchTools on ${PUBLIC_URL} (users demo/demo, totp/totp + 123456)`));
