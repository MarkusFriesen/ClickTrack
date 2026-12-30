import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CookieJar } from 'tough-cookie';
import { loadLyrics } from './song-lyrics';

const jar = new CookieJar();
const arrangement = (name: string, isDefault = false) => ({
  isDefault,
  files: [{ name, fileUrl: `https://ct.example/${name}`, version: '' }],
});
const text = (label: string) => ({ blocks: [{ label, lines: ['a'] }] });

test('the file of the planned arrangement comes first, then the default one', async () => {
  const [planned, other, standard] = [arrangement('a.sng'), arrangement('b.sng'), arrangement('c.sng', true)];
  const tried: string[] = [];
  const loaded = await loadLyrics(jar, [other, standard, planned], planned, async (_, file) => {
    tried.push(file.name);
    return file.name === 'c.sng' ? text('Verse 1') : { blocks: [] };
  });
  assert.deepEqual(tried, ['a.sng', 'c.sng']);
  assert.equal(loaded.file, 'c.sng');
  assert.equal(loaded.status, 'ok');
});

test('no .sng at all is not the same as one that cannot be read', async () => {
  const pdf = arrangement('a.pdf');
  assert.equal((await loadLyrics(jar, [pdf], pdf)).status, 'missing');
  const sng = arrangement('a.sng');
  assert.equal((await loadLyrics(jar, [sng], sng, async () => ({ blocks: [] }))).status, 'failed');
});
