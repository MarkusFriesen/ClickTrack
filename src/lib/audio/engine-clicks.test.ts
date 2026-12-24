import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Track } from '../track';
import { harness, internals, BAR, song, schedulerOf } from './engine-harness';

test('6/8 with 8th notes: six even clicks, only the first accented; without: clicks on 1 and 4 only', () => {
  const six: Track = { bpm: 75, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] };
  const levels = (eighths: boolean) => {
    const h = harness({ track: six, countIn: 0, subdivision: eighths });
    const out: number[] = [];
    internals(h.engine).click = (_t: number, l: number) => {
      out.push(l);
    };
    h.ticks(6);
    return out;
  };
  assert.deepEqual(levels(true), [2, 1, 1, 1, 1, 1]);
  assert.deepEqual(levels(false), [2, 1]);
});

test('4/4 with 8th notes: quiet clicks between the beats; without: beats only', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const levels = (eighths: boolean) => {
    const h = harness({ track: four, countIn: 0, subdivision: eighths });
    const out: number[] = [];
    internals(h.engine).click = (_t: number, l: number) => {
      out.push(l);
    };
    h.ticks(8);
    return out;
  };
  assert.deepEqual(levels(true), [2, 0, 1, 0, 1, 0, 1, 0]);
  assert.deepEqual(levels(false), [2, 1, 1, 1]);
});

test('click pattern: each beat sounds accented, normal or not at all; a change is heard from the next click', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  // ticks 0..7: beat 1 normal, beat 2 accent, beat 3 mute, beat 4 default (normal)
  const h = harness({
    track: four,
    countIn: 0,
    subdivision: false,
    clicks: ['normal', 'normal', 'accent', 'normal', 'mute', 'normal', 'normal', 'normal'],
  });
  const out: number[] = [];
  internals(h.engine).click = (_t: number, l: number) => {
    out.push(l);
  };
  h.ticks(BAR);
  assert.deepEqual(out, [1, 2, 1]);
  h.engine.setOptions({ clicks: null });
  h.ticks(BAR);
  assert.deepEqual(out.slice(3), [2, 1, 1, 1]);
});

test('click pattern with 8th notes: a muted beat also silences its 8th; an accent stays on the beat only', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  // beat 1 accent (default), beat 2 accent, beat 3 mute, beat 4 normal
  const h = harness({
    track: four,
    countIn: 0,
    subdivision: true,
    clicks: ['accent', 'normal', 'accent', 'normal', 'mute', 'normal', 'normal', 'normal'],
  });
  const out: number[] = [];
  internals(h.engine).click = (_t: number, l: number) => {
    out.push(l);
  };
  h.ticks(BAR);
  // 1 + | 2 + | (3 +) | 4 +
  assert.deepEqual(out, [2, 0, 2, 0, 1, 0]);
});

test('click pattern belongs to the song: the next song plays its own pattern, or the default when it has none', () => {
  const four: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const h = harness({
    track: four,
    countIn: 0,
    subdivision: false,
    clicks: ['accent', 'normal', 'mute', 'normal', 'mute', 'normal', 'mute', 'normal'],
  });
  const out: number[] = [];
  internals(h.engine).click = (_t: number, l: number) => {
    out.push(l);
  };
  h.ticks(BAR);
  assert.deepEqual(out, [2]);
  // a song without a pattern of its own (clicks left out) takes over on the bar line
  h.engine.switchAtBarEnd({
    track: four,
    bpm: 120,
    meter: '4/4',
    countIn: 0,
    subdivision: false,
    voice: true,
    startIndex: 0,
  });
  h.ticks(BAR);
  assert.deepEqual(out.slice(1), [2, 1, 1, 1]);
});

test('click pattern for another meter is ignored (default accent on 1)', () => {
  const h = harness({ track: song, countIn: 0, subdivision: false, clicks: ['mute', 'mute', 'mute'] });
  const out: number[] = [];
  internals(h.engine).click = (_t: number, l: number) => {
    out.push(l);
  };
  h.ticks(BAR);
  assert.deepEqual(out, [2, 1, 1, 1]);
});

test('fast 6/8 counts a pickup "6 · · 4 5 6 | 1 · · 4 5 6"; very fast counts two bars as "4 2 3 4"; slow 6/8 every 8th', () => {
  const fast = harness({ track: { bpm: 190, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] }, countIn: 2 });
  fast.ticks(12);
  assert.deepEqual(
    fast.said.map((s) => s.word),
    ['6', '4', '5', '6', '1', '4', '5', '6'],
  );
  assert.equal(fast.bar(), 1, 'the song starts after the 2 count-in bars');
  const veryFast = harness({ track: { bpm: 240, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] }, countIn: 1 });
  schedulerOf(veryFast.engine).load({
    track: { bpm: 240, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] },
    bpm: 240,
    meter: '6/8',
    countIn: 1,
    subdivision: true,
    voice: true,
    startIndex: 0,
  });
  veryFast.ticks(12);
  assert.deepEqual(
    veryFast.said.map((s) => s.word),
    ['4', '2', '3', '4'],
    'a 1-bar count-in becomes 2 bars',
  );
  assert.equal(veryFast.bar(), 1);
  const slow = harness({ track: { bpm: 100, meter: '6/8', sections: [{ kind: 'verse', bars: 4 }] }, countIn: 1 });
  slow.ticks(6);
  assert.deepEqual(
    slow.said.map((s) => s.word),
    ['6', '2', '3', '4', '5', '6'],
  );
});

test('switching songs: the playing song finishes its bar, the next one starts on the bar line with its count-in', () => {
  const a: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 8 }] };
  const b: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'chorus', bars: 8 }] };
  const h = harness({ track: a, countIn: 0 });
  const e = schedulerOf(h.engine);
  h.ticks(BAR + 3); // in the middle of bar 2
  h.engine.switchAtBarEnd({
    track: b,
    bpm: 120,
    meter: '4/4',
    countIn: 1,
    subdivision: false,
    voice: true,
    startIndex: 0,
  });
  h.ticks(BAR - 3); // up to the last tick of bar 2: still song a
  assert.equal(e.opts?.track, a);
  h.ticks(1); // the bar line: song b, count-in bar
  assert.equal(e.opts?.track, b);
  assert.equal(h.engine.switchPending, false);
  h.ticks(BAR - 1);
  assert.deepEqual(
    h.said.map((s) => s.word),
    ['4', '2', '3', '4'],
  );
});

test('section cues switched off: the count-in is still spoken, the cue is silent but the song plays on', () => {
  const h = harness({ track: song, countIn: 1, cues: false });
  h.ticks(BAR + 20 * BAR);
  assert.deepEqual(
    h.said.map((s) => s.word),
    ['4', '2', '3', '4'],
  );
  assert.equal(schedulerOf(h.engine).ended, true);
});
