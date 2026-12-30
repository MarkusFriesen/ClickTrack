import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { loadSongNames } from './song-names';

const answering = (songs: unknown) => ({ get: async () => songs }) as unknown as ChurchToolsClient;

test('song names: a song brings its names, its category, and whether it has the arrangement', async () => {
  const song = { id: '7', name: ' Lied ', category: { id: 0 }, arrangements: [{ id: 70, name: 'Standard' }] };
  const find = await loadSongNames(answering([song]), [7, 8]);
  assert.deepEqual(find(7, 70), { title: 'Lied', arrangement: 'Standard', found: true, categoryId: 0 });
  assert.deepEqual(find(7, 71), { title: 'Lied', arrangement: null, found: false, categoryId: 0 });
  assert.deepEqual(find(8, 80), { title: null, arrangement: null, found: false, categoryId: null });
});

test('song names: without an answer nothing is found, and nothing fails', async () => {
  const silent = { get: () => Promise.reject(new Error('down')) } as unknown as ChurchToolsClient;
  const find = await loadSongNames(silent, [7]);
  assert.deepEqual(find(7, 70), { title: null, arrangement: null, found: false, categoryId: null });
});
