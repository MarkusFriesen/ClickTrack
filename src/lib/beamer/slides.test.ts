import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LyricsBlock } from '../generate/lyrics';
import type { Section } from '../track';
import { songSlides, toSlides } from './slides';

const lines = (n: number, prefix = 'l') => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const slides = (sections: Omit<Section, 'bars'>[], blocks: LyricsBlock[]) =>
  songSlides({ sections: sections.map((s) => ({ bars: 4, ...s })) }, { blocks });

test('page breaks are slide breaks', () => {
  assert.deepEqual(toSlides({ lines: ['a', 'b', 'c'], pages: [2] }), [['a', 'b'], ['c']]);
});

test('without page breaks a long text is split evenly', () => {
  const sizes = (n: number) => toSlides({ lines: lines(n) }).map((s) => s.length);
  assert.deepEqual([4, 5, 6, 8, 9].map(sizes), [[4], [3, 2], [3, 3], [4, 4], [3, 3, 3]]);
  assert.deepEqual(toSlides({ lines: [] }), []);
  assert.deepEqual(toSlides({ lines: lines(9) }).flat(), lines(9), 'no line is lost');
});

test('a page of the file stays whole unless it is far too long', () => {
  assert.deepEqual(
    toSlides({ lines: lines(18), pages: [6] }).map((s) => s.length),
    [6, 6, 6],
  );
});

test('the text in the track gets the page breaks of the file', () => {
  const blocks = [{ label: 'Verse 1', lines: ['a', 'b', 'c', 'd'], pages: [1, 3] }];
  assert.deepEqual(slides([{ kind: 'verse', n: 1, lyrics: 'a\nb\nc\nd' }], blocks), [[['a'], ['b', 'c'], ['d']]]);
  // the end of the verse was made a pre-chorus in the editor
  assert.deepEqual(
    slides(
      [
        { kind: 'verse', n: 1, lyrics: 'a\nb' },
        { kind: 'prechorus', lyrics: 'c\nd' },
      ],
      blocks,
    ),
    [
      [['a'], ['b']],
      [['c'], ['d']],
    ],
  );
});

test('a text changed in the editor is shown as it is in the track', () => {
  const blocks = [{ label: 'Verse 1', lines: ['a', 'b'], pages: [1] }];
  assert.deepEqual(slides([{ kind: 'verse', n: 1, lyrics: 'a\nB' }], blocks), [[['a', 'B']]]);
});

test('sections without text take the words of the block with their name', () => {
  const blocks = ['Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 2'].map((label) => ({ label, lines: [label] }));
  const recorded: Omit<Section, 'bars'>[] = [
    { kind: 'intro' },
    { kind: 'verse', n: 1 },
    { kind: 'chorus' },
    { kind: 'verse', n: 2 },
    { kind: 'chorus' },
    { kind: 'chorus' },
    { kind: 'verse', n: 3 },
    { kind: 'empty' },
  ];
  assert.deepEqual(
    slides(recorded, blocks).map((s) => s[0]?.[0]),
    [undefined, 'Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 2', 'Chorus 2', undefined, undefined],
  );
  assert.deepEqual(slides([{ kind: 'chorus', n: 2 }], [{ label: 'Refrain', lines: ['x'] }]), [[['x']]]);
});

test('a setlist saved by an earlier version has only the text in the track', () => {
  const track = {
    sections: [
      { kind: 'verse' as const, n: 1, bars: 8, lyrics: 'a\nb' },
      { kind: 'chorus' as const, bars: 8 },
    ],
  };
  assert.deepEqual(songSlides(track, undefined), [[['a', 'b']], []]);
  assert.deepEqual(songSlides(track, null), [[['a', 'b']], []]);
});
