import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barsBefore, nextPartStart, partOf, partSwitches, trackParts } from './parts';
import type { Track } from './types';

/** 6/8 with a verse whose lines need an extra half bar: 6 bars, one bar of 9/8, 3 bars. */
const track: Track = {
  bpm: 148,
  meter: '6/8',
  sections: [
    { kind: 'intro', bars: 6 },
    { kind: 'verse', n: 1, bars: 6 },
    { kind: 'empty', bars: 1, meter: '9/8' },
    { kind: 'empty', bars: 3 },
    { kind: 'chorus', bars: 10 },
    { kind: 'chorus', bars: 10 },
    { kind: 'outro', bars: 2 },
    { kind: 'empty', bars: 4, bpm: 120 },
  ],
};

test('empty sections belong to the part before them; a repeated chorus stays a part of its own', () => {
  assert.deepEqual(trackParts(track), [
    { start: 0, end: 1, bars: 6 },
    { start: 1, end: 4, bars: 10 },
    { start: 4, end: 5, bars: 10 },
    { start: 5, end: 6, bars: 10 },
    { start: 6, end: 8, bars: 6 },
  ]);
  assert.deepEqual(trackParts({ sections: [] }), []);
  const leading: Track['sections'] = [
    { kind: 'empty', bars: 2 },
    { kind: 'empty', bars: 1 },
    { kind: 'verse', bars: 4 },
  ];
  assert.deepEqual(trackParts({ sections: leading }), [
    { start: 0, end: 2, bars: 3 },
    { start: 2, end: 3, bars: 4 },
  ]);
});

test('the part of a section, the part after it, and the bars before a section in its part', () => {
  const parts = trackParts(track);
  assert.deepEqual(
    track.sections.map((_, i) => partOf(parts, i)),
    [0, 1, 1, 1, 2, 3, 4, 4],
  );
  assert.equal(partOf(parts, 8), -1);
  assert.deepEqual(
    track.sections.map((_, i) => nextPartStart(track.sections, i)),
    [1, 4, 4, 4, 5, 6, null, null],
  );
  assert.deepEqual(
    [1, 2, 3].map((i) => barsBefore(track, parts[1], i)),
    [0, 6, 7],
  );
});

test('a switch is where the time or tempo leaves the part’s own; coming back is none', () => {
  const parts = trackParts(track);
  assert.deepEqual(partSwitches(track, parts[1]), [{ bar: 7, meter: '9/8', bpm: 148 }]);
  assert.deepEqual(partSwitches(track, parts[4]), [{ bar: 3, meter: '6/8', bpm: 120 }]);
  assert.deepEqual(partSwitches(track, parts[2]), []);
  // two short bars in a row in the same time are one switch
  const twice: Track = {
    bpm: 68,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 4 },
      { kind: 'empty', bars: 1, meter: '2/4' },
      { kind: 'empty', bars: 1, meter: '2/4' },
    ],
  };
  assert.deepEqual(partSwitches(twice, trackParts(twice)[0]), [{ bar: 5, meter: '2/4', bpm: 68 }]);
});
