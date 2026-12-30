// Minimal fake ChurchTools for local development (no dependencies): login (incl. 2FA), whoami, events,
// agendas with songs, arrangements with bpm/beat/links, and SongBeamer .sng files.
// Lyrics are placeholder text, not real song lyrics.
//
//   node scripts/mock-churchtools.mjs            -> http://localhost:4000
//   users: demo/demo, totp/totp (code 123456), viewer/viewer (may see songs but not upload files, so no track editing),
//          editor/editor (may edit only one of two song categories: tracks, but not the backup),
//          admin/admin (administrator without the right to edit songs: the backup, but no track editing)

import http from 'node:http';
import crypto from 'node:crypto';
import { PORT, PUBLIC_URL } from './mock-churchtools/config.mjs';
import { EVENTS, EVENT_BY_ID, agenda, songsOf } from './mock-churchtools/events.mjs';
import { SONG_BY_ID, sngText, songJson } from './mock-churchtools/songs.mjs';

const COOKIE = 'ChurchTools_ct_mock';

const USERS = {
  demo: { password: 'demo', personId: 1 },
  totp: { password: 'totp', personId: 2, totp: true },
  viewer: { password: 'viewer', personId: 3 },
  editor: { password: 'editor', personId: 4 },
  admin: { password: 'admin', personId: 5 },
};
const PERSONS = {
  1: { id: 1, firstName: 'Dana', lastName: 'Demo' },
  2: { id: 2, firstName: 'Toni', lastName: 'Totp' },
  3: { id: 3, firstName: 'Vera', lastName: 'Viewer' },
  4: { id: 4, firstName: 'Edda', lastName: 'Editor' },
  5: { id: 5, firstName: 'Ada', lastName: 'Admin' },
};
const sessions = new Map();

const send = (res, status, body, headers = {}) => {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': data.length, ...headers });
  res.end(data);
};
const cookieOf = (req) =>
  Object.fromEntries(
    String(req.headers.cookie || '')
      .split(';')
      .map((p) => p.trim().split('=')),
  );
const session = (req) => sessions.get(cookieOf(req)[COOKIE]);
const readJson = (req) =>
  new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(b || '{}'));
      } catch {
        resolve({});
      }
    });
  });

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://mock');
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method;

    if (path === '/' && url.searchParams.get('q') === 'public/filedownload') {
      if (!session(req)?.ok) {
        res.writeHead(302, { Location: '/?q=login' });
        return res.end();
      }
      const s = SONG_BY_ID.get(Number(url.searchParams.get('id')));
      if (!s?.sng) return send(res, 404, { message: 'File not found' });
      const body = Buffer.from(sngText(s), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length });
      return res.end(body);
    }
    if (path === '/api/info') return send(res, 200, { siteName: 'Mock-Gemeinde Musterstadt' });
    if (path === '/api/login' && method === 'POST') {
      const body = await readJson(req);
      const user = USERS[body.username];
      if (!user || user.password !== body.password)
        return send(res, 400, { message: 'Benutzername oder Passwort ist falsch.' });
      const token = crypto.randomBytes(16).toString('hex');
      sessions.set(token, { personId: user.personId, ok: !user.totp });
      const headers = { 'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly` };
      return send(res, 200, { data: { status: user.totp ? 'totp' : 'success', personId: user.personId } }, headers);
    }
    if (path === '/api/login/totp' && method === 'POST') {
      const s = session(req),
        body = await readJson(req);
      if (!s || String(body.code) !== '123456') return send(res, 400, { message: 'Code ungültig' });
      s.ok = true;
      return send(res, 200, { data: { status: 'success' } });
    }
    if (path === '/api/logout') {
      sessions.delete(cookieOf(req)[COOKIE]);
      return send(res, 200, { data: null });
    }
    if (path === '/api/csrftoken') return send(res, 200, { data: 'mock-csrf' });
    if (!path.startsWith('/api/')) return send(res, 404, { message: 'Not found' });

    const s = session(req);
    // like ChurchTools: without a login these two answer 200, as the anonymous person -1 without any rights
    if (path === '/api/whoami') return send(res, 200, { data: s?.ok ? PERSONS[s.personId] : { id: -1 } });
    if (path === '/api/permissions/global') {
      const songs = {
        'view songcategory': s?.ok ? [1, 2] : [],
        'edit songcategory': (s?.ok && { 1: [1, 2], 2: [1, 2], 4: [1] }[s.personId]) || [],
      };
      const core = { 'administer settings': Boolean(s?.ok) && s.personId === 5 };
      return send(res, 200, { data: { churchcore: core, churchservice: songs } });
    }
    if (!s?.ok) return send(res, 401, { message: 'Session expired!' });
    if (path === '/api/events') {
      const from = url.searchParams.get('from'),
        to = url.searchParams.get('to');
      const data = EVENTS.filter(
        (e) => (!from || e.startDate.slice(0, 10) >= from) && (!to || e.startDate.slice(0, 10) <= to),
      );
      return send(res, 200, {
        data,
        meta: { count: data.length, pagination: { total: data.length, limit: 100, current: 1, lastPage: 1 } },
      });
    }
    let m = path.match(/^\/api\/events\/(\d+)\/agenda(\/songs)?$/);
    if (m) {
      const e = EVENT_BY_ID.get(Number(m[1]));
      if (!e || e.agenda === 'none') return send(res, 404, { message: 'Agenda not found' });
      if (e.agenda === 'empty')
        return send(res, 200, {
          data: m[2]
            ? []
            : {
                id: e.id,
                name: e.name,
                items: [{ id: e.id * 100 + 1, position: 1, type: 'normal', title: 'Andacht', song: null }],
              },
        });
      return send(res, 200, { data: m[2] ? songsOf(e).map(songJson) : agenda(e) });
    }
    m = path.match(/^\/api\/events\/(\d+)$/);
    if (m) {
      const e = EVENT_BY_ID.get(Number(m[1]));
      return e ? send(res, 200, { data: e }) : send(res, 404, { message: 'Event not found' });
    }
    if (path === '/api/songs') {
      const ids = url.searchParams.getAll('ids[]').map(Number);
      const limit = Number(url.searchParams.get('limit')) || 10;
      const start = ((Number(url.searchParams.get('page')) || 1) - 1) * limit;
      const songs = [...SONG_BY_ID.values()].filter((song) => !ids.length || ids.includes(song.id));
      return send(res, 200, {
        data: songs.slice(start, start + limit).map(songJson),
        meta: {
          count: songs.length,
          pagination: { total: songs.length, limit, lastPage: Math.ceil(songs.length / limit) },
        },
      });
    }
    m = path.match(/^\/api\/songs\/(\d+)$/);
    if (m) {
      const song = SONG_BY_ID.get(Number(m[1]));
      return song ? send(res, 200, { data: songJson(song) }) : send(res, 404, { message: 'Song not found' });
    }
    return send(res, 404, { message: 'Not found' });
  })
  .listen(PORT, () =>
    console.log(`Mock ChurchTools on ${PUBLIC_URL} (users demo/demo, viewer/viewer, totp/totp + 123456)`),
  );
