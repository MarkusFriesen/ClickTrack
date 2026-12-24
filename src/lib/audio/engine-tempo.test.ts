import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Track, tickSeconds } from '../track';
import { loaded, near, BAR, ticksPerBar, ended, words } from './engine-harness';

test('free play: a new tempo is heard from the next click, a new time from the next bar line', () => {
  const h = loaded(null, { bpm: 100, meter: '4/4' });
  h.ticks(3);
  h.engine.setFree(120, '4/4');
  h.ticks(5); // the rest of the bar
  h.engine.setFree(120, '3/4');
  h.ticks(4);
  const f = h.frames();
  for (const x of f.slice(0, 3)) near(x.gap, 0.3, 'at 100');
  for (const x of f.slice(3, 8)) near(x.gap, 0.25, 'at 120, in the same bar');
  assert.equal(f[7].meter.num, 4);
  assert.equal(f[8].meter.num, 3, 'the new time starts with the next bar');
});

test('a section in another time: the clicks per bar change at the section start and change back', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 2 },
      { kind: 'chorus', bars: 2, meter: '3/4' },
      { kind: 'verse', bars: 2 },
    ],
  };
  const h = loaded(t);
  h.ticks(6 * BAR); // 2 x 8 + 2 x 6 + 2 x 8 ticks, and on into the end
  const f = h.frames();
  assert.deepEqual(ticksPerBar(f), [8, 8, 6, 6, 8, 8]);
  assert.deepEqual(
    f.filter((x) => x.tick === 0).map((x) => x.meter.num),
    [4, 4, 3, 3, 4, 4],
  );
  // beats heard per bar (8th notes off): 4 4 3 3 4 4
  const perBar = f
    .filter((x) => x.tick === 0)
    .map(
      (x) => h.clicks.filter((c) => c.time >= x.time - 1e-9 && c.time < x.time + x.meter.ticks * x.gap - 1e-9).length,
    );
  assert.deepEqual(perBar, [4, 4, 3, 3, 4, 4]);
  assert.equal(ended(h), true);
});

test("tick spacing follows each section's tempo; a 6/8 section without a tempo keeps the 8th-note speed", () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 1 },
      { kind: 'chorus', bars: 1, bpm: 60 },
      { kind: 'bridge', bars: 1, meter: '6/8' },
      { kind: 'verse', bars: 1 },
    ],
  };
  const h = loaded(t);
  h.ticks(8 + 8 + 6 + 8);
  const f = h.frames();
  for (const x of f.filter((x) => x.sectionIndex === 0)) near(x.gap, 0.25, 'verse at 120');
  for (const x of f.filter((x) => x.sectionIndex === 1)) {
    near(x.gap, 0.5, 'chorus at 60');
    assert.equal(x.bpm, 60);
  }
  for (const x of f.filter((x) => x.sectionIndex === 2)) {
    near(x.gap, 0.25, '6/8 at 240 8ths = the same 8th speed');
    assert.equal(x.bpm, 240);
    assert.equal(x.meter.ticks, 6);
  }
  for (const x of f.filter((x) => x.sectionIndex === 3)) {
    near(x.gap, 0.25, 'back to the song');
    assert.equal(x.bpm, 120);
  }
});

test("a jump lands in the target section's time and tempo from its first bar", () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 4 },
      { kind: 'bridge', bars: 4 },
      { kind: 'chorus', bars: 4, meter: '3/4', bpm: 90 },
    ],
  };
  const h = loaded(t);
  h.ticks(3); // inside bar 1
  h.engine.jumpTo(2);
  h.ticks(BAR - 3 + BAR + 6); // bar 2 cues, bar 3 is the chorus
  const f = h.frames();
  assert.deepEqual(words(h), ['chorus@2']);
  const landed = f.filter((x) => x.bar === 3);
  assert.equal(landed.length, 6);
  for (const x of landed) {
    assert.equal(x.sectionIndex, 2);
    assert.equal(x.meter.num, 3);
    assert.equal(x.bpm, 90);
    near(x.gap, 1 / 3);
  }
  for (const x of f.filter((x) => x.bar === 2)) {
    assert.equal(x.meter.ticks, 8);
    near(x.gap, 0.25, 'the cue bar stays in the old time');
  }
});

test("the count-in from a later section uses that section's time and tempo", () => {
  const t: Track = {
    bpm: 72,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 4 },
      { kind: 'chorus', bars: 4, meter: '6/8', bpm: 100 },
    ],
  };
  const h = loaded(t, { startIndex: 1, countIn: 1 });
  h.ticks(6);
  const f = h.frames();
  assert.deepEqual(
    h.said.map((s) => s.word),
    ['6', '2', '3', '4', '5', '6'],
    'slow 6/8 counts every 8th',
  );
  for (const x of f) {
    assert.equal(x.countIn, true);
    assert.equal(x.meter.ticks, 6);
    near(x.gap, 0.6);
  }
  assert.equal(h.bar(), 1);
  const fromStart = loaded(t, { countIn: 1 });
  fromStart.ticks(BAR);
  assert.deepEqual(
    fromStart.said.map((s) => s.word),
    ['4', '2', '3', '4'],
    "from the start: the song's 4/4",
  );
});

test("a section in another time plays the default accents, not the song's click pattern", () => {
  const t: Track = {
    bpm: 120,
    meter: '6/8',
    sections: [
      { kind: 'verse', bars: 1 },
      { kind: 'chorus', bars: 1, meter: '3/4' },
      { kind: 'verse', bars: 1 },
    ],
  };
  // 6/8 and 3/4 both have six 8ths: the pattern (1 muted) must not be read as 3/4's
  const h = loaded(t, { clicks: ['mute', 'normal', 'normal', 'normal', 'normal', 'normal'] });
  h.ticks(18);
  assert.deepEqual(
    h.clicks.map((c) => c.level),
    [1, 2, 1, 1, 1],
  );
});

test('cues are spoken one bar ahead as before, also across a change of time and tempo', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', n: 1, bars: 2, ramp: { bars: 1 } },
      { kind: 'chorus', n: 2, bars: 2, meter: '3/4', bpm: 90 },
      { kind: 'verse', n: 2, bars: 2 },
    ],
  };
  const h = loaded(t);
  const times: number[] = [];
  (h.engine.voices as unknown as { play: (w: string, time: number) => void }).play = (word: string, time: number) => {
    h.said.push({ word, bar: h.bar() });
    times.push(time);
  };
  h.ticks(BAR + BAR + 6 + 6);
  assert.deepEqual(words(h), ['chorus@2', '2@2', 'verse@4', '2@4']);
  const f = h.frames();
  near(times[1], f[BAR + 2].time, 'the number on beat 2 of the slowing bar');
  near(times[3], f[2 * BAR + 6 + 2].time, 'the number on beat 2 of the 3/4 bar');
});

test('a track without time or tempo changes schedules every tick on the same grid as before', () => {
  const t: Track = {
    bpm: 72,
    meter: '4/4',
    sections: [
      { kind: 'intro', bars: 2 },
      { kind: 'verse', n: 1, bars: 3 },
    ],
  };
  const h = loaded(t, { countIn: 1, subdivision: true });
  h.ticks(6 * BAR);
  let time = 0;
  for (const x of h.frames()) {
    assert.equal(x.time, time, 'bit for bit');
    assert.equal(x.bpm, 72);
    assert.equal(x.meter, h.frames()[0].meter, 'one meter object for the whole song');
    time += tickSeconds(72, x.meter);
  }
  assert.deepEqual(
    h.clicks.slice(0, 8).map((c) => c.level),
    [2, 0, 1, 0, 1, 0, 1, 0],
  );
});
