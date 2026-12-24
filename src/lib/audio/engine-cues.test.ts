import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Track } from '../track';
import { harness, song, BAR, schedulerOf, words, ended, songPos } from './engine-harness';

test('count-in starts with the last number: 1 bar "4 2 3 4", 2 bars "4 2 3 4 1 2 3 4"', () => {
  const one = harness({ track: song, countIn: 1 });
  one.ticks(BAR);
  assert.deepEqual(
    one.said.map((s) => s.word),
    ['4', '2', '3', '4'],
  );
  const two = harness({ track: song, countIn: 2 });
  two.ticks(2 * BAR);
  assert.deepEqual(
    two.said.map((s) => s.word),
    ['4', '2', '3', '4', '1', '2', '3', '4'],
  );
});

test('without endless: the verse is cued two bars ahead and the song ends after its last bar', () => {
  const h = harness({ track: song, countIn: 0 });
  h.ticks(20 * BAR);
  assert.deepEqual(
    h.said.map((s) => s.word),
    ['verse', '1'],
  );
  assert.equal(schedulerOf(h.engine).ended, true);
});

test('endless: no cues and no end, bars keep counting', () => {
  const h = harness({ track: song, countIn: 0, hold: true });
  h.ticks(40 * BAR);
  assert.deepEqual(h.said, []);
  assert.equal(schedulerOf(h.engine).ended, false);
  assert.equal(schedulerOf(h.engine).cursor.bar, 40);
});

test('turning endless off cues the next section; the jump ends the endless click and the song plays out', () => {
  const h = harness({ track: song, countIn: 0, hold: true });
  h.ticks(10 * BAR);
  h.engine.setHold(false);
  assert.equal(h.engine.holding, true, 'stays endless until the jump');
  h.ticks(3 * BAR);
  assert.deepEqual(
    h.said.map((s) => s.word),
    ['verse', '1'],
  );
  assert.equal(h.engine.holding, false);
  h.ticks(10 * BAR);
  assert.equal(schedulerOf(h.engine).ended, true);
});

test('turning endless off inside a split verse goes on with the next part, not with its silent rest', () => {
  const split: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', n: 1, bars: 4 },
      { kind: 'empty', bars: 1 },
      { kind: 'empty', bars: 3 },
      { kind: 'chorus', bars: 4 },
      { kind: 'empty', bars: 2 },
    ],
  };
  const h = harness({ track: split, countIn: 0, hold: true });
  h.ticks(6 * BAR);
  h.engine.setHold(false);
  h.ticks(2 * BAR);
  assert.deepEqual(words(h), ['chorus@7']);
  assert.equal(songPos(h), 3);

  // in the last part there is nothing to cue: the rest of it is played, then the song ends
  h.engine.setHold(true);
  h.ticks(5 * BAR);
  h.engine.setHold(false);
  h.ticks(BAR);
  assert.equal(songPos(h), 4);
  h.ticks(2 * BAR);
  assert.equal(ended(h), true);
  assert.deepEqual(words(h), ['chorus@7']);
});

test('tapping a section during endless cues it and leaves the endless click with the jump', () => {
  const h = harness({ track: song, countIn: 0, hold: true });
  h.ticks(5 * BAR);
  h.engine.jumpTo(0);
  h.ticks(3 * BAR);
  // "Intro" on the next bar line; two bars later the jump, and the 2-bar intro's first bar already cues the verse
  assert.deepEqual(
    h.said.map((s) => s.word),
    ['intro', 'verse', '1'],
  );
  assert.equal(h.engine.holding, false);
  assert.equal(schedulerOf(h.engine).cursor.index, 0);
});

const short: Track = {
  bpm: 120,
  meter: '4/4',
  sections: [
    { kind: 'verse', n: 1, bars: 4 },
    { kind: 'chorus', bars: 4 },
  ],
};

test('a section tapped during the last bar is cued and jumped to; the song does not end', () => {
  const h = harness({ track: short, countIn: 0 });
  h.ticks(7 * BAR + 3); // inside bar 8, the last bar of the song
  h.engine.jumpTo(0);
  h.ticks(BAR + 1); // into bar 9: the cue
  assert.deepEqual(words(h), ['chorus@4', 'verse@9', '1@9']);
  assert.equal(ended(h), false);
  h.ticks(BAR); // bar 10: the jump lands, one bar after the cue
  assert.equal(songPos(h), 0);
  assert.equal(ended(h), false);
  h.ticks(10 * BAR);
  assert.equal(ended(h), true, 'and the song plays out after the jump');
});

test('a section tapped in the second-last bar is cued, jumped to, and the click does not stop', () => {
  const h = harness({ track: short, countIn: 0 });
  h.ticks(6 * BAR + 3); // inside bar 7
  h.engine.jumpTo(0);
  h.ticks(2 * BAR + 1); // bar 8 cues, bar 9 (which would have ended the song) jumps
  assert.deepEqual(words(h).slice(-2), ['verse@8', '1@8']);
  assert.equal(ended(h), false);
  assert.equal(songPos(h), 0);
  h.ticks(BAR);
  assert.equal(ended(h), false);
});

test('without a tap the song still ends on the bar line after its last bar', () => {
  const h = harness({ track: short, countIn: 0 });
  h.ticks(8 * BAR);
  assert.equal(ended(h), false);
  h.ticks(1);
  assert.equal(ended(h), true);
});

test('cue after a 1-bar section: Verse 2 is still spoken one bar ahead', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'chorus', bars: 8 },
      { kind: 'interlude', bars: 1 },
      { kind: 'verse', n: 2, bars: 8 },
    ],
  };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(10 * BAR);
  // verse starts at bar 10, so its cue is at bar 9; the interlude (bar 9) is cued at bar 8
  assert.deepEqual(words(h), ['interlude@8', 'verse@9', '2@9']);
});

test('two 1-bar sections in a row: one cue word per bar line, each one bar ahead', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 8 },
      { kind: 'interlude', bars: 1 },
      { kind: 'tag', bars: 1 },
      { kind: 'chorus', bars: 8 },
    ],
  };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(11 * BAR);
  // interlude starts at bar 9, tag at 10, chorus at 11
  assert.deepEqual(words(h), ['interlude@8', 'tag@9', 'chorus@10']);
});

test('a section starting after a 1-bar intro is cued on the first bar line; the first section gets no cue', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'intro', bars: 1 },
      { kind: 'verse', n: 1, bars: 4 },
      { kind: 'chorus', bars: 4 },
    ],
  };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(6 * BAR);
  assert.deepEqual(words(h), ['verse@1', '1@1', 'chorus@5']);
});

test('a manual jump takes priority over the automatic cue on the same bar line', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 4 },
      { kind: 'chorus', bars: 4 },
      { kind: 'bridge', bars: 4 },
    ],
  };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(BAR + 3); // inside bar 2
  h.engine.jumpTo(2);
  h.ticks(2 * BAR);
  assert.deepEqual(words(h), ['bridge@3']);
  h.ticks(2 * BAR); // the jump lands at bar 5 (bridge), no stale chorus cue follows
  assert.equal(songPos(h), 2);
});

test('an empty section is never announced, neither by itself nor when it is tapped; what follows it is', () => {
  const t: Track = {
    bpm: 68,
    meter: '4/4',
    sections: [
      { kind: 'verse', n: 2, bars: 7 },
      { kind: 'empty', bars: 1, meter: '2/4' },
      { kind: 'empty', bars: 2 },
      { kind: 'chorus', bars: 7 },
      { kind: 'chorus', bars: 8 },
    ],
  };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(1000);
  // 7 + 1 + 2 bars: the chorus starts at bar 11, the repeated one at bar 18; both are announced
  assert.deepEqual(words(h), ['chorus@10', 'chorus@17']);
  assert.equal(ended(h), true);
  h.engine.stop(); // drops the timer for the song's end, else the test run waits for it

  const tapped = harness({ track: t, countIn: 0 });
  tapped.ticks(BAR + 3); // inside bar 2
  tapped.engine.jumpTo(2);
  tapped.ticks(2 * BAR); // bar 3 takes the tap, bar 4 lands
  assert.deepEqual(words(tapped), []);
  assert.equal(songPos(tapped), 2);
});

test('a short 2/4 bar as an empty section: every part is announced once, one bar ahead, and no beat is lost', () => {
  const half = { kind: 'empty', bars: 1, meter: '2/4' } as const;
  const t: Track = {
    bpm: 68,
    meter: '4/4',
    sections: [
      { kind: 'intro', bars: 4 },
      { kind: 'verse', n: 1, bars: 7 },
      half,
      { kind: 'interlude', bars: 2 },
      { kind: 'verse', n: 2, bars: 7 },
      half,
      { kind: 'empty', bars: 2 },
      { kind: 'chorus', bars: 7 },
      { kind: 'interlude', bars: 2 },
      { kind: 'verse', n: 3, bars: 7 },
      half,
      { kind: 'empty', bars: 1 },
      { kind: 'chorus', bars: 7 },
      { kind: 'instrumental', bars: 8 },
      { kind: 'verse', n: 4, bars: 7 },
      half,
      { kind: 'tag', bars: 2 },
      { kind: 'empty', bars: 2 },
      { kind: 'chorus', bars: 8 },
      { kind: 'chorus', bars: 8 },
      { kind: 'tag', bars: 1 },
      { kind: 'outro', bars: 5 },
    ],
  };
  const h = harness({ track: t, countIn: 0 });
  h.ticks(2 * 356);
  assert.equal(ended(h), false, '356 beats');
  h.ticks(1);
  assert.equal(ended(h), true);
  assert.deepEqual(words(h), [
    'verse@4',
    '1@4',
    'interlude@12',
    'verse@14',
    '2@14',
    'chorus@24',
    'interlude@31',
    'verse@33',
    '3@33',
    'chorus@42',
    'instrumental@49',
    'verse@57',
    '4@57',
    'tag@65',
    'chorus@69',
    'chorus@77',
    'tag@85',
    'outro@86',
  ]);
  h.engine.stop();
});
