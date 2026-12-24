import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Track,
  normalizeTrack,
  parseMeter,
  clickLevels,
  toggleClick,
  normalizeClicks,
  pulseGrid,
  secondsPerBar,
  countStyle,
  countInBars,
  countWord,
  remainingSeconds,
} from './index';

/** The words of a count-in, bars joined by "|", silent 8ths as "·". */
function countIn(meter: Parameters<typeof parseMeter>[0], bpm: number, bars: number): string {
  const m = parseMeter(meter);
  const n = countInBars(m, bpm, bars);
  return Array.from({ length: n }, (_, b) =>
    Array.from({ length: m.ticks }, (_, t) => countWord(m, bpm, b, t))
      .filter((w, t) => w !== null || m.compound || t % 2 === 0)
      .map((w) => w ?? '·')
      .join(' '),
  ).join(' | ');
}

test('an empty section is stored like any other, with its own time; an unknown kind is refused', () => {
  const t: Track = {
    bpm: 68,
    meter: '4/4',
    sections: [
      { kind: 'verse', n: 1, bars: 7 },
      { kind: 'empty', bars: 1, meter: '2/4' },
    ],
  };
  assert.deepEqual(normalizeTrack(t), t);
  assert.throws(() => normalizeTrack({ ...t, sections: [{ kind: 'silence', bars: 1 }] }), /Unknown section/);
});

test('tapping a beat plate steps accent → normal → mute → accent; back to the default is null', () => {
  const m = parseMeter('4/4');
  assert.deepEqual(clickLevels(null, m), [
    'accent',
    'normal',
    'normal',
    'normal',
    'normal',
    'normal',
    'normal',
    'normal',
  ]);
  const a = toggleClick(null, m, 0); // beat 1: accent → normal
  assert.equal(a?.[0], 'normal');
  const b = toggleClick(a, m, 0); // → mute
  assert.equal(b?.[0], 'mute');
  assert.equal(toggleClick(b, m, 0), null); // → accent = default again
  assert.equal(toggleClick(null, m, 2)?.[2], 'mute'); // beat 2: normal → mute
});

test('click patterns from outside are validated', () => {
  assert.equal(normalizeClicks(null), null);
  assert.deepEqual(normalizeClicks(['accent', 'mute']), ['accent', 'mute']);
  assert.throws(() => normalizeClicks(['loud']));
  assert.throws(() => normalizeClicks('accent'));
  assert.throws(() => normalizeClicks([]));
});

test('x/4 meters: quarters are the beats, 8ths are the quiet subdivision', () => {
  const m = parseMeter('4/4');
  assert.deepEqual(pulseGrid(m, true), { pulses: 4, ticksPerPulse: 2 });
  assert.deepEqual(pulseGrid(m, false), { pulses: 4, ticksPerPulse: 2 });
});

test('x/8 meters with 8th notes on: every 8th is an even click (6/8 = six clicks, accent on the first)', () => {
  assert.deepEqual(
    (['6/8', '9/8', '12/8'] as const).map((x) => pulseGrid(parseMeter(x), true).pulses),
    [6, 9, 12],
  );
  assert.equal(pulseGrid(parseMeter('6/8'), true).ticksPerPulse, 1);
});

test('x/8 meters with 8th notes off: only the dotted quarters click (6/8 = 1 and 4)', () => {
  assert.deepEqual(pulseGrid(parseMeter('6/8'), false), { pulses: 2, ticksPerPulse: 3 });
  assert.deepEqual(pulseGrid(parseMeter('12/8'), false), { pulses: 4, ticksPerPulse: 3 });
});

test('x/8 tempos count 8th notes, like common metronome apps (190 BPM in 6/8 = a click every 0.316 s)', () => {
  assert.ok(Math.abs(secondsPerBar(190, '6/8') - 6 * 0.3158) < 0.001);
  assert.ok(Math.abs(secondsPerBar(225, '6/8') - 1.6) < 1e-9);
  assert.equal(secondsPerBar(120, '4/4'), 2);
});

test('count-in style: x/4 beats; 6/8 every 8th up to 120 BPM, pickup up to ~214, then bar pairs; 9/8 and 12/8 beats', () => {
  assert.equal(countStyle(parseMeter('4/4'), 180), 'beats');
  assert.equal(countStyle(parseMeter('6/8'), 120), 'eighths');
  assert.equal(countStyle(parseMeter('6/8'), 121), 'pickup');
  assert.equal(countStyle(parseMeter('6/8'), 214), 'pickup');
  assert.equal(countStyle(parseMeter('6/8'), 215), 'pairs');
  assert.equal(countStyle(parseMeter('9/8'), 190), 'beats');
  assert.equal(countStyle(parseMeter('12/8'), 50), 'beats', 'the recorded numbers stop at 8');
});

test('count-in words per meter and tempo', () => {
  assert.equal(countIn('4/4', 120, 2), '4 2 3 4 | 1 2 3 4');
  assert.equal(countIn('6/8', 100, 2), '6 2 3 4 5 6 | 1 2 3 4 5 6');
  assert.equal(countIn('6/8', 190, 2), '6 · · 4 5 6 | 1 · · 4 5 6');
  assert.equal(countIn('6/8', 190, 1), '6 · · 4 5 6');
  assert.equal(countIn('6/8', 240, 2), '4 · · 2 · · | 3 · · 4 · ·');
  assert.equal(countIn('6/8', 240, 1), '4 · · 2 · · | 3 · · 4 · ·', 'a 1-bar count-in of bar pairs becomes 2 bars');
  assert.equal(countIn('12/8', 190, 1), '4 · · 2 · · 3 · · 4 · ·');
  assert.equal(countIn('9/8', 190, 1), '3 · · 2 · · 3 · ·');
  assert.equal(countInBars(parseMeter('6/8'), 240, 0), 0, 'no count-in stays none');
});

test('remainingSeconds: rest of the bar, of the section and of all later sections (and of the count-in)', () => {
  const tr = {
    bpm: 120,
    meter: '4/4' as const,
    sections: [
      { kind: 'intro' as const, bars: 2 },
      { kind: 'verse' as const, n: 1, bars: 4 },
    ],
  };
  // 4/4 at 120: a bar is 2 s, a tick 0.25 s
  assert.equal(
    remainingSeconds(tr, { countIn: false, bar: 1, tick: 0, sectionIndex: 0, barInSection: 1 }),
    2 + 1 * 2 + 4 * 2,
  );
  assert.equal(remainingSeconds(tr, { countIn: false, bar: 6, tick: 4, sectionIndex: 1, barInSection: 4 }), 1);
  assert.equal(
    remainingSeconds(tr, { countIn: true, bar: -1, tick: 0, sectionIndex: 0, barInSection: 1 }),
    2 + 2 + 6 * 2,
  );
});
