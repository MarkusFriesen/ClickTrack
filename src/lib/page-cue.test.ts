import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appConfig } from './app-config';
import { cueSections, landingBar, newPlayId, PLAY_ID, sectionsAhead, type CueFrame } from './page-cue';
import { parseMeter, type Section, type Track } from './track';

const track: Track = {
  bpm: 120,
  meter: '4/4',
  sections: [
    { kind: 'verse', n: 1, bars: 4 },
    { kind: 'empty', bars: 1, meter: '2/4' },
    { kind: 'chorus', bars: 4 },
    { kind: 'verse', n: 2, bars: 4 },
    { kind: 'chorus', bars: 4 },
  ],
};

const frame = (patch: Partial<CueFrame>): CueFrame => ({
  tick: 0,
  bar: 1,
  countIn: false,
  sectionIndex: 0,
  barInSection: 1,
  cuedIndex: null,
  hold: false,
  bpm: 120,
  meter: parseMeter('4/4'),
  ...patch,
});

test('the play ids this app makes are the ones the servers accept', () => {
  for (let k = 0; k < 100; k++) assert.match(newPlayId(), PLAY_ID);
});

test('each section is named once, empty ones not at all', () => {
  assert.deepEqual(cueSections(track), [{ kind: 'verse', n: 1 }, { kind: 'chorus' }, { kind: 'verse', n: 2 }]);
  assert.deepEqual(cueSections(null), []);
});

test('the longest track has no more names than the servers accept', () => {
  const sections = Array.from({ length: appConfig.limits.maxSections }, (_, k): Section => {
    return { kind: 'verse', n: k + 1, bars: 1 };
  });
  assert.equal(cueSections({ ...track, sections }).length, sections.length);
  assert.ok(sections.length <= appConfig.server.pageCue.maxSections);
});

test('the time to the next section counts the empty one before it, and the live tempo', () => {
  assert.deepEqual(sectionsAhead(track, frame({}), 1, 2), {
    now: { kind: 'verse', n: 1, index: 0 },
    next: { kind: 'chorus', index: 2, inMs: 9000 }, // 4 bars of 2 s, one of 1 s
    ahead: [
      { kind: 'verse', n: 2, index: 3, inMs: 17_000 },
      { kind: 'chorus', index: 4, inMs: 25_000 },
    ],
  });
  assert.equal(sectionsAhead(track, frame({ bpm: 240 }), 2, 2).next?.inMs, 4500);
});

test('a tap in the middle of a bar lands after the next whole bar', () => {
  assert.equal(landingBar(5, 5), 7);
  assert.equal(landingBar(5, 6), 7);
  assert.equal(landingBar(0, 0), 2); // in the count-in
});

test('a tap just before the bar line is announced a bar later: the estimate moves on, never into the past', () => {
  assert.equal(landingBar(5, 7), 8);
  assert.equal(landingBar(5, 8), 9);
});
