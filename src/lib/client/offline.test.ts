import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recentSetlists } from './offline';
import { keepLyrics } from '@/lib/setlist';
import type { SetlistSong } from '@/lib/types';

const now = Date.parse('2026-12-24T10:00:00Z');
const service = (id: number, startDate: string, endDate = '') => ({
  event: { id, name: 'Gottesdienst', startDate, endDate },
});

test('the list of saved services shows the last 7 days and everything still to come', () => {
  const saved = [
    service(1, '2026-11-29T10:00:00Z', '2026-11-29T11:30:00Z'),
    service(2, '2026-12-13T10:00:00Z', '2026-12-13T11:30:00Z'),
    service(3, '2026-12-17T08:30:00Z', '2026-12-17T10:00:00Z'), // ended exactly 7 days ago
    service(4, '2026-12-20T10:00:00Z', '2026-12-20T11:30:00Z'),
    service(5, '2026-12-27T10:00:00Z', '2026-12-27T11:30:00Z'),
    service(6, '2027-01-31T10:00:00Z', '2027-01-31T11:30:00Z'),
  ];
  assert.deepEqual(
    recentSetlists(saved, now).map((s) => s.event.id),
    [3, 4, 5, 6],
  );
});

test('a saved service without an end counts from its start', () => {
  assert.deepEqual(
    recentSetlists([service(1, '2026-12-16T10:00:00Z'), service(2, '2026-12-18T10:00:00Z')], now).map(
      (s) => s.event.id,
    ),
    [2],
  );
});

test('a song text that could not be loaded again is kept from the saved copy', () => {
  const song = (songId: number, lyrics?: SetlistSong['lyrics']) =>
    ({ songId, arrangementId: 1, title: 'fresh', lyrics }) as SetlistSong;
  const text = { blocks: [{ label: 'Verse 1', lines: ['a'] }] };
  // song 5 stands twice in it, the first time without its text
  const saved = { songs: [song(1, text), song(2, text), song(3), song(5), song(5, text)] };
  const fresh = { songs: [song(1), song(2, null), song(3), song(4), song(5)] };
  assert.deepEqual(
    keepLyrics(fresh, saved).songs.map((s) => s.lyrics),
    [text, null, undefined, undefined, text],
  );
  for (const none of [null, undefined]) assert.equal(keepLyrics(fresh, none), fresh);
});
