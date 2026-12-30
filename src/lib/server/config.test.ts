import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasEventSong, parseEventSongConfig } from './config';

const secret = 'x'.repeat(32);
const parse = (url: string) => parseEventSongConfig({ EVENTSONG_URL: url, EVENTSONG_CUE_SECRET: secret });

test('EventSong settings: off without both, refused when incomplete or weak', () => {
  assert.equal(parseEventSongConfig({}), null);
  assert.deepEqual(parse('http://localhost:3001/'), { url: 'http://localhost:3001', secret });
  assert.throws(() => parseEventSongConfig({ EVENTSONG_URL: 'http://localhost:3001' }), /together/);
  assert.throws(() => parseEventSongConfig({ EVENTSONG_URL: 'http://x', EVENTSONG_CUE_SECRET: 'short' }), /32/);
  assert.throws(() => parse('ftp://x'), /http/);
  assert.throws(() => parse('nonsense'), /valid URL/);
});

test('plain http only in the local network, where nobody else hears the secret', () => {
  const near = ['localhost:3001', 'app.localhost', '127.0.0.1', '[::1]:3001', '10.1.2.3', '172.16.0.9', '172.31.9.9'];
  for (const host of [...near, '192.168.2.40:3001', '[fd00::5]', 'eventsong:3000', 'songs.example.org'])
    assert.ok(parse(`https://${host}`), host);
  for (const host of [...near, '192.168.2.40:3001', '[fd00::5]', 'eventsong:3000'])
    assert.ok(parse(`http://${host}`), host);
  const far = ['songs.example.org', '8.8.8.8', '172.32.0.1', '192.169.0.1', '[2001:db8::1]', '134744072'];
  for (const host of [...far, 'localhost.example.org', '10.0.0.1.example.org', 'localhost@example.org'])
    assert.throws(() => parse(`http://${host}`), /https/, host);
});

test('a mistake in the settings counts as "not set up", and is logged once', (t) => {
  const log = t.mock.method(console, 'error', () => undefined);
  const before = process.env.EVENTSONG_URL;
  process.env.EVENTSONG_URL = 'http://songs.example.org';
  try {
    for (let k = 0; k < 3; k++) assert.equal(hasEventSong(), false);
    assert.equal(log.mock.callCount(), 1);
  } finally {
    if (before === undefined) delete process.env.EVENTSONG_URL;
    else process.env.EVENTSONG_URL = before;
  }
});
