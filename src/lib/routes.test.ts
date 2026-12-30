import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hubRoute, parseHash, savedSongPath } from './routes';

test('routes: a clicktrack of the backup page opens in the editor and the recorder', () => {
  const ids = { songId: 101, arrangementId: 1011 };
  assert.deepEqual(parseHash('#/backup'), { name: 'backup' });
  assert.deepEqual(parseHash(savedSongPath(ids, 'edit')), { name: 'savedEdit', ...ids });
  assert.deepEqual(parseHash(savedSongPath(ids, 'record')), { name: 'savedRecord', ...ids });
});

test('routes: an incomplete song address shows the list', () => {
  for (const hash of ['#/backup/101', '#/backup/101/1011', '#/backup/x/1011/edit', '#/backup/101/1011/other'])
    assert.deepEqual(parseHash(hash), { name: 'backup' });
});

test('routes: hub mode shows the services instead of the backup and its songs', () => {
  for (const hash of ['#/backup', '#/backup/101/1011/edit', '#/backup/101/1011/record'])
    assert.deepEqual(hubRoute(parseHash(hash)), { name: 'home' });
  for (const hash of ['#/', '#/e/7', '#/free']) assert.deepEqual(hubRoute(parseHash(hash)), parseHash(hash));
});

test('routes: the songs of a service keep their addresses', () => {
  assert.deepEqual(parseHash('#/e/7/edit/2'), { name: 'edit', id: 7, index: 2 });
  assert.deepEqual(parseHash('#/e/7/record/0'), { name: 'record', id: 7, index: 0 });
  assert.deepEqual(parseHash('#/e/7'), { name: 'event', id: 7 });
});
