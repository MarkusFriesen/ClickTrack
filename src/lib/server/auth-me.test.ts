import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { GET } from '../../app/api/auth/me/route';

const ask = async (query = '') => {
  const res = await GET(new Request(`http://localhost/api/auth/me${query}`));
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() };
};

afterEach(() => {
  delete process.env.HUB_MODE;
});

// Outside of a request of Next.js there are no cookies to read, which counts as signed out.
test('signed out: a 401 for versions up to 1.2.0, an ordinary answer with ?optional', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  assert.deepEqual(await ask(), { status: 401, cache: 'no-store', body: { error: 'unauthenticated' } });
  const body = { user: null, eventSong: false };
  assert.deepEqual(await ask('?optional'), { status: 200, cache: 'no-store', body });

  process.env.HUB_MODE = 'offline';
  assert.deepEqual((await ask()).body, { error: 'unauthenticated', hub: true });
  assert.deepEqual((await ask('?optional')).body, { ...body, hub: true });
});
