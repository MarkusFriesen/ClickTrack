import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateTrack } from './generate';
import { parseLabel, parseSng, parseSngSong } from './lyrics';

const sng = (...lines: string[]) => lines.join('\r\n');

test('numbered choruses, bridges and pre-choruses keep their number', () => {
  assert.deepEqual(parseLabel('Chorus 2'), { kind: 'chorus', n: 2, known: true });
  assert.deepEqual(parseLabel('Refrain 1'), { kind: 'chorus', n: 1, known: true });
  assert.deepEqual(parseLabel('[Bridge 2]'), { kind: 'bridge', n: 2, known: true });
  assert.deepEqual(parseLabel('Pre-Chorus 2'), { kind: 'prechorus', n: 2, known: true });
  assert.equal(parseLabel('Chorus').n, undefined);
});

test('a generated track has the numbers of its choruses', () => {
  const blocks = parseSng(sng('---', 'Chorus 1', 'a', '---', 'Chorus 2', 'b', '---', 'Bridge', 'c'));
  const { sections } = generateTrack({ blocks, bpm: 80, meter: '4/4' });
  assert.deepEqual(
    sections.map((s) => [s.kind, s.n]),
    [
      ['intro', undefined],
      ['chorus', 1],
      ['chorus', 2],
      ['bridge', undefined],
    ],
  );
});

test('page breaks are kept, also those of unlabeled blocks and in repeated sections', () => {
  const blocks = parseSng(
    sng(
      '#VerseOrder=Verse 1,Chorus,Verse 1',
      '---',
      'Verse 1',
      'a',
      'b',
      '--',
      'c',
      '---',
      'd',
      'e',
      '---',
      'Chorus',
      'x',
    ),
  );
  assert.deepEqual(blocks[0], { label: 'Verse 1', lines: ['a', 'b', 'c', 'd', 'e'], pages: [2, 3] });
  assert.deepEqual(blocks[1], { label: 'Chorus', lines: ['x'] });
  assert.deepEqual(blocks[2].pages, [2, 3]);
});

test('an empty page is no page break', () => {
  const [block] = parseSng(sng('---', 'Verse 1', '--', 'a', '--', '--', 'b', '--'));
  assert.deepEqual(block, { label: 'Verse 1', lines: ['a', 'b'], pages: [1] });
});

test('several languages: the first is the text, the others are kept line by line', () => {
  const [block] = parseSng(
    sng('#LangCount=2', '---', 'Verse 1', 'eins', 'one', 'zwei', 'two', '--', 'drei', 'three', 'vier'),
  );
  assert.deepEqual(block, {
    label: 'Verse 1',
    lines: ['eins', 'zwei', 'drei', 'vier'],
    pages: [2],
    translations: [['one', 'two', 'three', '']],
  });
});

test('the copyright line comes from the header', () => {
  const credits = (...headers: string[]) => parseSngSong(sng(...headers, '---', 'Verse 1', 'a')).credits;
  assert.equal(credits('#(c)=2001 Some Music', '#CCLI=12345'), '© 2001 Some Music · CCLI 12345');
  assert.equal(credits('#(c)=© 2001 Some Music'), '© 2001 Some Music');
  assert.equal(credits('#CCLI=12345'), 'CCLI 12345');
  assert.equal(credits('#Title=X'), undefined);
});
