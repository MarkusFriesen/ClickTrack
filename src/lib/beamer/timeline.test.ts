import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CueFrame } from '../page-cue';
import { parseMeter, type Track } from '../track';
import { SongRun } from './song-run';
import { cueAt, sameTimeline, slideCue, stepSlide, withManual, type BeamerCue } from './timeline';

// 120 BPM in 4/4: a bar takes 2 s. Intro 0-4 s, verse 4-12 s (with an empty bar), instrumental 12-16 s, chorus 16-24 s.
const track: Track = {
  bpm: 120,
  meter: '4/4',
  sections: [
    { kind: 'intro', bars: 2 },
    { kind: 'verse', n: 1, bars: 3, lyrics: 'a\nb\nc\nd\ne\nf\ng\nh' },
    { kind: 'empty', bars: 1 },
    { kind: 'instrumental', bars: 2 },
    { kind: 'chorus', bars: 4, lyrics: 'x' },
  ],
};
const song = { songId: 1, title: 'Song', track, lyrics: null };
const other = { songId: 2, title: 'Other', track: { ...track, sections: track.sections.slice(4) }, lyrics: null };

const frame = (bar: number, sectionIndex: number, barInSection: number, more: Partial<CueFrame> = {}): CueFrame => ({
  tick: 0,
  bar,
  countIn: bar <= 0,
  sectionIndex,
  barInSection,
  cuedIndex: null,
  hold: false,
  bpm: 120,
  meter: parseMeter('4/4'),
  ...more,
});
const START = 1_000_000;
const follow = (run: SongRun, f: CueFrame | null, index = 0, queued: number | null = null) =>
  run.follow({ frame: f, songs: [song, other], index, queued });
/** The timeline at a frame that is heard `seconds` after bar 1. */
function at(run: SongRun, seconds: number, f: CueFrame, tempoScale = 1) {
  follow(run, f);
  return run.timeline(START + seconds * 1000, tempoScale, 1000);
}
const seen = (cues: BeamerCue[]) => cues.map((c) => [Math.round((c.at - START) / 10) / 100, c.lines[0] ?? '']);

test('slides share the length of their part, each shown the lead time early', () => {
  const run = new SongRun();
  const expected = [
    [3, 'a'],
    [7, 'e'],
    [11, ''],
    [15, 'x'],
    [24, ''], // the last words stay until the song is over
  ];
  assert.deepEqual(seen(at(run, 0, frame(1, 0, 1))).slice(1), expected);
  // the same from the middle of the verse, and from its empty bar
  assert.deepEqual(seen(at(run, 8, frame(5, 1, 3))), expected);
  assert.deepEqual(seen(at(run, 11, frame(6, 2, 1, { tick: 4 }))), expected);
});

test('the count-in is black until the lead time before the first words', () => {
  const run = new SongRun();
  run.follow({ frame: frame(-1, 0, 1), songs: [other], index: 0, queued: null });
  const cues = run.timeline(START, 1, 1000); // two bars of count-in
  assert.equal(cueAt(cues, START + 2990)!.of, 0);
  assert.equal(cueAt(cues, START + 3010)!.lines[0], 'x');
});

test('a faster click brings the slides earlier', () => {
  assert.deepEqual(seen(at(new SongRun(), 0, frame(1, 0, 1, { bpm: 240 }), 2)).slice(1), [
    [1, 'a'],
    [3, 'e'],
    [5, ''],
    [7, 'x'],
    [12, ''],
  ]);
});

test('a tapped section replaces the slides that would still have come', () => {
  const run = new SongRun();
  at(run, 4, frame(3, 1, 1));
  // tapped in bar 3: cued in bar 4, starts with bar 5, 4 s later; the verse's second slide was due at 7 s, too
  assert.deepEqual(seen(at(run, 4, frame(3, 1, 1, { cuedIndex: 4 }))), [
    [3, 'a'],
    [7, 'x'],
    [16, ''],
  ]);
});

test('in the endless click the slide stays that was reached', () => {
  const run = new SongRun();
  at(run, 4, frame(3, 1, 1));
  at(run, 8, frame(5, 1, 3));
  const held = at(run, 30, frame(16, 1, 14, { hold: true }));
  assert.equal(held.length, 1);
  assert.equal(held[0].lines[0], 'e');
  // endless from the start: the first slide
  assert.deepEqual(
    at(new SongRun(), 50, frame(30, 1, 28, { hold: true })).map((c) => c.lines[0]),
    ['a'],
  );
});

test('a queued song takes over with its own slides, and a stop ends them', () => {
  const run = new SongRun();
  assert.equal(follow(run, frame(3, 1, 1)), true);
  assert.equal(follow(run, frame(3, 1, 1, { tick: 7 }), 0, 1), false);
  // the first frame of the new song arrives before the stage has changed over
  assert.equal(follow(run, frame(1, 0, 1), 0, 1), true);
  assert.equal(run.playing?.song.title, 'Other');
  assert.equal(follow(run, frame(1, 0, 1, { tick: 1 }), 1, null), false);
  assert.equal(follow(run, null, 1), true);
  assert.deepEqual(run.timeline(START, 1, 1000), []);
});

test('small shifts in time are not worth a message, others are', () => {
  const cues = at(new SongRun(), 0, frame(1, 0, 1));
  const later = (ms: number) => cues.map((c) => ({ ...c, at: c.at + ms }));
  assert.equal(sameTimeline(cues, later(20), START), true);
  assert.equal(sameTimeline(cues, later(400), START), false);
  assert.equal(sameTimeline(cues, [], START), false);
  // what is over does not count
  assert.equal(sameTimeline(cues, cues.slice(2), START + 8000), true);
});

test('a slide chosen by hand stays until the next section starts', () => {
  const run = new SongRun();
  const cues = at(run, 4, frame(3, 1, 1));
  const { slides } = run.playing!;
  const now = START + 4000;
  assert.deepEqual(stepSlide(slides, cueAt(cues, now), 1, 0), { section: 1, slide: 1 });
  const manual = { cue: slideCue(slides, 1, 1, now), since: now };
  assert.deepEqual(seen(withManual(cues, manual)), [
    [4, 'e'],
    [11, ''],
    [15, 'x'],
    [24, ''],
  ]);
  assert.deepEqual(withManual(cues, null), cues);
});

test('stepping by hand skips sections without words, and starts at the start section', () => {
  const slides = [[], [['a'], ['e']], [], [], [['x']]];
  const cue = (section: number, slide: number) => slideCue(slides, section, slide, 0);
  assert.deepEqual(stepSlide(slides, cue(1, 1), 1, 0), { section: 4, slide: 0 });
  assert.deepEqual(stepSlide(slides, cue(3, 0), 1, 0), { section: 4, slide: 0 });
  assert.deepEqual(stepSlide(slides, cue(3, 0), -1, 0), { section: 1, slide: 1 });
  assert.equal(stepSlide(slides, cue(4, 0), 1, 0), null);
  assert.equal(stepSlide(slides, cue(1, 0), -1, 0), null);
  assert.deepEqual(stepSlide(slides, null, 1, 0), { section: 1, slide: 0 });
  assert.deepEqual(stepSlide(slides, null, 1, 2), { section: 4, slide: 0 });
  assert.equal(stepSlide(slides, null, -1, 0), null);
});
