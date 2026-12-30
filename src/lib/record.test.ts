import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addMark,
  canShiftLast,
  carryLyrics,
  finishRecording,
  liveSections,
  numberSections,
  shiftLast,
  snapToBar,
  undoMark,
  type RecordMark,
} from './record';
import type { Section } from './track';

test('a tap snaps to the nearest bar line; nothing starts before bar 1', () => {
  assert.equal(snapToBar(0), 1);
  assert.equal(snapToBar(8.2), 9, 'a little late: the bar that just started');
  assert.equal(snapToBar(7.8), 9, 'a little early: the bar about to start');
  assert.equal(snapToBar(8.49), 9);
  assert.equal(snapToBar(8.51), 10);
  assert.equal(snapToBar(-1.4), 1, 'during the count-in');
});

test('taps become sections with bar counts; the end tap closes the last one', () => {
  let marks: RecordMark[] = [{ kind: 'intro', bar: 1 }];
  marks = addMark(marks, 'verse', 13);
  marks = addMark(marks, 'prechorus', 37);
  marks = addMark(marks, 'chorus', 43);
  assert.deepEqual(finishRecording(marks, 67), [
    { kind: 'intro', bars: 12 },
    { kind: 'verse', n: 1, bars: 24 },
    { kind: 'prechorus', bars: 6 },
    { kind: 'chorus', bars: 24 },
  ]);
});

test('a second tap on the same bar line replaces a wrong one; the same kind again is ignored', () => {
  let marks: RecordMark[] = [{ kind: 'intro', bar: 1 }];
  marks = addMark(marks, 'bridge', 9);
  marks = addMark(marks, 'verse', 9);
  assert.deepEqual(marks, [
    { kind: 'intro', bar: 1 },
    { kind: 'verse', bar: 9 },
  ]);
  assert.deepEqual(addMark(marks, 'verse', 9), marks);
  // the first section can be put right during bar 1 (or the count-in) too
  assert.deepEqual(addMark([{ kind: 'intro', bar: 1 }], 'verse', 1), [{ kind: 'verse', bar: 1 }]);
});

test('undo takes back the last tap but keeps the first section', () => {
  const marks: RecordMark[] = [
    { kind: 'intro', bar: 1 },
    { kind: 'verse', bar: 9 },
  ];
  assert.deepEqual(undoMark(marks), [{ kind: 'intro', bar: 1 }]);
  assert.deepEqual(undoMark(undoMark(marks)), [{ kind: 'intro', bar: 1 }]);
});

test('the last start moves a bar earlier or later, never onto the section before it or past the bar playing', () => {
  const marks: RecordMark[] = [
    { kind: 'intro', bar: 1 },
    { kind: 'verse', bar: 3 },
  ];
  assert.deepEqual(shiftLast(marks, -1, 10), [
    { kind: 'intro', bar: 1 },
    { kind: 'verse', bar: 2 },
  ]);
  assert.equal(canShiftLast(shiftLast(marks, -1, 10), -1, 10), false, 'bar 1 belongs to the intro');
  assert.deepEqual(shiftLast(marks, 1, 4), [
    { kind: 'intro', bar: 1 },
    { kind: 'verse', bar: 4 },
  ]);
  assert.equal(canShiftLast(marks, 2, 4), false);
  assert.equal(canShiftLast([{ kind: 'intro', bar: 1 }], 1, 10), false, 'the first section always starts on bar 1');
});

test('a section with no bars is dropped at the end', () => {
  const marks: RecordMark[] = [
    { kind: 'intro', bar: 1 },
    { kind: 'verse', bar: 9 },
    { kind: 'ending', bar: 25 },
  ];
  assert.deepEqual(finishRecording(marks, 25), [
    { kind: 'intro', bars: 8 },
    { kind: 'verse', n: 1, bars: 16 },
  ]);
  assert.deepEqual(finishRecording([{ kind: 'intro', bar: 1 }], 1), []);
});

test('verses number themselves in order; repeated choruses stay unnumbered; undo renumbers', () => {
  const kinds = ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'chorus', 'verse'] as const;
  let marks: RecordMark[] = [];
  kinds.forEach((kind, i) => {
    marks = addMark(marks, kind, 1 + i * 8);
  });
  const names = (list: { kind: string; n?: number }[]) => list.map((s) => s.kind + (s.n ?? ''));
  assert.deepEqual(names(finishRecording(marks, 65)), [
    'intro',
    'verse1',
    'chorus',
    'verse2',
    'chorus',
    'bridge',
    'chorus',
    'verse3',
  ]);
  assert.deepEqual(names(finishRecording(undoMark(marks), 57)), [
    'intro',
    'verse1',
    'chorus',
    'verse2',
    'chorus',
    'bridge',
    'chorus',
  ]);
  assert.deepEqual(numberSections([{ kind: 'chorus', n: 2, bars: 4 }]), [{ kind: 'chorus', bars: 4 }]);
});

test('while recording: the last section counts the bars played so far; a tap ahead of the bar line is pending', () => {
  const marks: RecordMark[] = [
    { kind: 'intro', bar: 1 },
    { kind: 'verse', bar: 9 },
  ];
  assert.deepEqual(liveSections(marks, 12), [
    { kind: 'intro', bars: 8, startBar: 1, pending: false },
    { kind: 'verse', n: 1, bars: 4, startBar: 9, pending: false },
  ]);
  const early = liveSections(marks, 8);
  assert.equal(early[1].pending, true);
  assert.equal(early[1].bars, 0);
});

test('lyrics stay with the section of the same kind and number', () => {
  const old = [
    { kind: 'verse' as const, n: 1, lyrics: 'A' },
    { kind: 'chorus' as const, lyrics: 'C' },
    { kind: 'verse' as const, n: 2, lyrics: 'B' },
  ];
  const next: Section[] = [
    { kind: 'intro', bars: 4 },
    { kind: 'verse', n: 1, bars: 8 },
    { kind: 'chorus', bars: 8 },
    { kind: 'verse', n: 2, bars: 8 },
    { kind: 'chorus', bars: 8 },
  ];
  assert.deepEqual(
    carryLyrics(next, old).map((s) => s.lyrics),
    [undefined, 'A', 'C', 'B', undefined],
  );
});

test('recorded choruses, which have no number, take the lyrics of numbered ones in order', () => {
  const old = [
    { kind: 'chorus' as const, n: 1, lyrics: 'A' },
    { kind: 'chorus' as const, n: 2, lyrics: 'B' },
  ];
  const next = [{ kind: 'chorus' as const }, { kind: 'chorus' as const }, { kind: 'chorus' as const }];
  assert.deepEqual(
    carryLyrics(next, old).map((s) => (s as { lyrics?: string }).lyrics),
    ['A', 'B', undefined],
  );
});
