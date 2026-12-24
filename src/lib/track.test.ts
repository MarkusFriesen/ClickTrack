import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyToSameKind, clickLevels, convertBpm, countInBars, countStyle, countWord, durationSeconds, hasOnlyEndRamp, hasSectionChanges, minimizeTrack,
  normalizeClicks, normalizeTrack, parseMeter, proposedEndTempo, pulseGrid, remainingSeconds, sameKindSections, scaleTempo, secondsPerBar,
  sectionBpm, sectionChange, sectionClicks, sectionMeter, sectionRamp, sectionSeconds, setSectionRamp, setSectionValues, tempoAt, tempoPairs,
  toggleClick, type Track,
  changeSummary, songBpmForSection, transitionTo,
} from './track';

test('an empty section is stored like any other, with its own time; an unknown kind is refused', () => {
  const t: Track = { bpm: 68, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 7 }, { kind: 'empty', bars: 1, meter: '2/4' }] };
  assert.deepEqual(normalizeTrack(t), t);
  assert.throws(() => normalizeTrack({ ...t, sections: [{ kind: 'silence', bars: 1 }] }), /Unknown section/);
});

test('tapping a beat plate steps accent → normal → mute → accent; back to the default is null', () => {
  const m = parseMeter('4/4');
  assert.deepEqual(clickLevels(null, m), ['accent', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal']);
  const a = toggleClick(null, m, 0);               // beat 1: accent → normal
  assert.equal(a?.[0], 'normal');
  const b = toggleClick(a, m, 0);                  // → mute
  assert.equal(b?.[0], 'mute');
  assert.equal(toggleClick(b, m, 0), null);        // → accent = default again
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
  assert.deepEqual((['6/8', '9/8', '12/8'] as const).map((x) => pulseGrid(parseMeter(x), true).pulses), [6, 9, 12]);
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

// ---- normalizeTrack: untrusted input is bounded -----------------------------------------

const ok = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 8 }] };

test('normalizeTrack accepts a valid track and rounds the tempo to two decimals', () => {
  assert.deepEqual(normalizeTrack({ ...ok, bpm: 72.456 }), { bpm: 72.46, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 8 }] });
});

test('normalizeTrack accepts a track without sections (tempo and meter only: the song plays as a plain click)', () => {
  assert.deepEqual(normalizeTrack({ bpm: 190, meter: '6/8', sections: [] }), { bpm: 190, meter: '6/8', sections: [] });
});

test('normalizeTrack bounds the tempo to 30–300 BPM', () => {
  for (const bpm of [29.9, 301, 0, -5, NaN, 'fast', undefined]) assert.throws(() => normalizeTrack({ ...ok, bpm }), /BPM/, String(bpm));
  assert.equal(normalizeTrack({ ...ok, bpm: 30 }).bpm, 30);
  assert.equal(normalizeTrack({ ...ok, bpm: 300 }).bpm, 300);
});

test('normalizeTrack accepts only the known meters and section kinds', () => {
  assert.throws(() => normalizeTrack({ ...ok, meter: '7/8' }), /time signature/);
  assert.throws(() => normalizeTrack({ ...ok, sections: [{ kind: 'solo', bars: 4 }] }), /Unknown section/);
  assert.throws(() => normalizeTrack(null), /object/);
});

test('normalizeTrack bounds bars to whole numbers from 1 to 999', () => {
  for (const bars of [0, -1, 1000, 2.5, NaN, 'many']) assert.throws(() => normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars }] }), /Bars/, String(bars));
  assert.equal(normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 999 }] }).sections[0].bars, 999);
  assert.equal(normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 1 }] }).sections[0].bars, 1);
});

test('normalizeTrack allows at most 100 sections', () => {
  const many = (n: number) => ({ ...ok, sections: Array.from({ length: n }, () => ({ kind: 'verse', bars: 2 })) });
  assert.equal(normalizeTrack(many(100)).sections.length, 100);
  assert.throws(() => normalizeTrack(many(101)), /max\. 100/);
});

test('normalizeTrack keeps section numbers 1–99 only and truncates lyrics to 4000 characters', () => {
  const sec = (extra: object) => normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 4, ...extra }] }).sections[0];
  assert.equal(sec({ n: 3 }).n, 3);
  for (const n of [0, -1, 100, 1.5, 'x']) assert.equal(sec({ n }).n, undefined, String(n));
  assert.equal(sec({ lyrics: 'x'.repeat(5000) }).lyrics?.length, 4000);
  assert.equal(sec({ lyrics: '   ' }).lyrics, undefined);
});

/** The words of a count-in, bars joined by "|", silent 8ths as "·". */
function countIn(meter: Parameters<typeof parseMeter>[0], bpm: number, bars: number): string {
  const m = parseMeter(meter);
  const n = countInBars(m, bpm, bars);
  return Array.from({ length: n }, (_, b) => Array.from({ length: m.ticks }, (_, t) => countWord(m, bpm, b, t))
    .filter((w, t) => w !== null || m.compound || t % 2 === 0).map((w) => w ?? '·').join(' ')).join(' | ');
}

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
  const tr = { bpm: 120, meter: '4/4' as const, sections: [{ kind: 'intro' as const, bars: 2 }, { kind: 'verse' as const, n: 1, bars: 4 }] };
  // 4/4 at 120: a bar is 2 s, a tick 0.25 s
  assert.equal(remainingSeconds(tr, { countIn: false, bar: 1, tick: 0, sectionIndex: 0, barInSection: 1 }), 2 + 1 * 2 + 4 * 2);
  assert.equal(remainingSeconds(tr, { countIn: false, bar: 6, tick: 4, sectionIndex: 1, barInSection: 4 }), 1);
  assert.equal(remainingSeconds(tr, { countIn: true, bar: -1, tick: 0, sectionIndex: 0, barInSection: 1 }), 2 + 2 + 6 * 2);
});

// ---- time and tempo per section -----------------------------------------------------------

/** The brief's example song (made up): 4/4 at 72, choruses in 3/4, a bridge speeding up, an outro slowing to 56. */
const example: Track = {
  bpm: 72, meter: '4/4', sections: [
    { kind: 'intro', bars: 4 },
    { kind: 'verse', n: 1, bars: 8 },
    { kind: 'chorus', bars: 8, meter: '3/4', bpm: 96 },
    { kind: 'verse', n: 2, bars: 8 },
    { kind: 'chorus', bars: 8, meter: '3/4', bpm: 96 },
    { kind: 'bridge', bars: 8, ramp: { bars: 2 } },
    { kind: 'chorus', bars: 16, meter: '3/4', bpm: 104 },
    { kind: 'outro', bars: 4, ramp: { bars: 2, to: 56 } },
  ],
};
const plain: Track = { bpm: 72, meter: '4/4', sections: [{ kind: 'intro', bars: 4 }, { kind: 'verse', n: 1, bars: 8 }, { kind: 'chorus', bars: 8 }] };
const near = (a: number, b: number, msg?: string) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} ≈ ${b}`);

test('a section plays its own time and tempo, else the song\'s', () => {
  assert.deepEqual([0, 1, 2, 3, 6, 7].map((i) => [sectionMeter(example, i), sectionBpm(example, i)]),
    [['4/4', 72], ['4/4', 72], ['3/4', 96], ['4/4', 72], ['3/4', 104], ['4/4', 72]]);
  assert.equal(sectionMeter(plain, 2), '4/4');
  assert.equal(sectionBpm(plain, 2), 72);
  assert.equal(hasSectionChanges(example), true);
  assert.equal(hasSectionChanges(plain), false);
});

test('x/4 and x/8: a section in the other family inherits the song tempo at the same 8th-note speed, both ways', () => {
  assert.equal(convertBpm(72, '4/4', '6/8'), 144);
  assert.equal(convertBpm(144, '6/8', '4/4'), 72);
  assert.equal(convertBpm(90, '3/4', '2/4'), 90);
  assert.equal(convertBpm(120, '12/8', '9/8'), 120);
  const four: Track = { bpm: 72, meter: '4/4', sections: [{ kind: 'verse', bars: 1 }, { kind: 'chorus', bars: 1, meter: '6/8' }] };
  assert.equal(sectionBpm(four, 1), 144);
  assert.equal(secondsPerBar(sectionBpm(four, 1), '6/8') / 6, secondsPerBar(72, '4/4') / 8, 'the same 8th');
  const six: Track = { bpm: 144, meter: '6/8', sections: [{ kind: 'verse', bars: 1 }, { kind: 'chorus', bars: 1, meter: '4/4' }, { kind: 'tag', bars: 1, meter: '12/8' }, { kind: 'bridge', bars: 1, meter: '3/4', bpm: 96 }] };
  assert.equal(sectionBpm(six, 1), 72);
  assert.equal(sectionBpm(six, 2), 144);
  assert.equal(sectionBpm(six, 3), 96, 'an own tempo is never converted');
});

test('a gradual change heads for the next section\'s tempo (in this section\'s unit) or, at the end, for ramp.to', () => {
  assert.deepEqual(sectionRamp(example, 5), { bars: 2, startBar: 7, from: 72, to: 104, shown: 104, end: false, faster: true });
  assert.deepEqual(sectionRamp(example, 7), { bars: 2, startBar: 3, from: 72, to: 56, shown: 56, end: true, faster: false });
  assert.equal(sectionRamp(example, 0), null);
  const into68: Track = { bpm: 72, meter: '4/4', sections: [{ kind: 'bridge', bars: 4, ramp: { bars: 2 } }, { kind: 'chorus', bars: 4, meter: '6/8', bpm: 180 }] };
  const r = sectionRamp(into68, 0);
  assert.equal(r?.to, 90, '180 8ths in 6/8 are 90 quarters');
  assert.equal(r?.shown, 180);
});

// 4/4 at 120 slowing to 60 over one bar: tick k plays at 120 - 60 (k + 0.5) / 8, an 8th lasting 30 / tempo seconds
const RAMP_TEMPOS = [116.25, 108.75, 101.25, 93.75, 86.25, 78.75, 71.25, 63.75];
const ramp: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'bridge', bars: 2, ramp: { bars: 1 } }, { kind: 'chorus', bars: 1, bpm: 60 }] };

test('tempoAt: steady before the change, then one step per 8th, reaching the target on the next section\'s first click', () => {
  for (let k = 0; k < 8; k++) assert.equal(tempoAt(ramp, 0, 1, k), 120);
  RAMP_TEMPOS.forEach((b, k) => near(tempoAt(ramp, 0, 2, k), b));
  assert.equal(tempoAt(ramp, 1, 1, 0), 60);
});

test('durations sum each section in its own time and tempo, a gradual change tick by tick (hand calculation)', () => {
  // 4/4 at 120: 2 s a bar; 3/4 at 90: an 8th is 1/3 s, 2 s a bar; back to 4/4: 2 s
  const change: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 2 }, { kind: 'chorus', bars: 2, meter: '3/4', bpm: 90 }, { kind: 'verse', bars: 1 }] };
  near(durationSeconds(change), 4 + 4 + 2);
  // 4/4 at 60: 4 s a bar; 6/8 at the same 8th speed (120 8ths): 3 s a bar
  near(durationSeconds({ bpm: 60, meter: '4/4', sections: [{ kind: 'verse', bars: 1 }, { kind: 'chorus', bars: 1, meter: '6/8' }] }), 7);
  const rampSeconds = RAMP_TEMPOS.reduce((s, b) => s + 30 / b, 0);   // ≈ 3.08 s instead of 2 s at 120
  near(durationSeconds(ramp), 2 + rampSeconds + 4);
  near(sectionSeconds(ramp, 0), 2 + rampSeconds);
  near(durationSeconds({ bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } }] }), rampSeconds);
  // remaining: in the chorus' second bar at tick 3 (three 8ths of 1/3 s left) plus the last verse
  near(remainingSeconds(change, { countIn: false, bar: 4, tick: 3, sectionIndex: 1, barInSection: 2 }), 1 + 2);
  // the count-in of a song started at the chorus is in 3/4 at 90
  near(remainingSeconds(change, { countIn: true, bar: 0, tick: 0, sectionIndex: 1, barInSection: 1 }), 2 + 4 + 2);
  near(remainingSeconds(ramp, { countIn: false, bar: 2, tick: 4, sectionIndex: 0, barInSection: 2 }), RAMP_TEMPOS.slice(4).reduce((s, b) => s + 30 / b, 0) + 4);
});

test('tracks without the new fields: normalizeTrack returns them unchanged and nothing counts as a change', () => {
  // in the key order normalizeTrack has always written
  const old = { bpm: 72.5, meter: '6/8', sections: [{ kind: 'intro', bars: 4 }, { kind: 'verse', bars: 8, n: 1, lyrics: 'a\nb' }] };
  assert.equal(JSON.stringify(normalizeTrack(old)), JSON.stringify(old));
  assert.equal(JSON.stringify(normalizeTrack(JSON.parse(JSON.stringify(normalizeTrack(old))))), JSON.stringify(old), 'read back as saved');
  const t = normalizeTrack(old);
  assert.equal(hasSectionChanges(t), false);
  assert.equal(durationSeconds(t), 12 * 6 * (60 / 72.5));
  assert.deepEqual(scaleTempo(t, 80), { ...t, bpm: 80 }, 'a tempo changed on the stage only replaces the song tempo');
  assert.deepEqual(tempoPairs(t), [{ meter: '6/8', bpm: 72.5, song: true }]);
});

test('normalizeTrack keeps own values only where they differ from what the section would inherit', () => {
  const t = normalizeTrack({
    bpm: 72, meter: '4/4', sections: [
      { kind: 'verse', bars: 4, meter: '4/4', bpm: 72 },
      { kind: 'chorus', bars: 4, meter: '6/8', bpm: 144 },
      { kind: 'bridge', bars: 4, meter: '6/8', bpm: 144.001 },
      { kind: 'verse', bars: 4, bpm: 72.004 },
      { kind: 'tag', bars: 4, meter: '3/4', bpm: 96.456 },
      { kind: 'outro', bars: 4, meter: null, bpm: null, ramp: null },
    ],
  });
  assert.deepEqual(t.sections, [
    { kind: 'verse', bars: 4 }, { kind: 'chorus', bars: 4, meter: '6/8' }, { kind: 'bridge', bars: 4, meter: '6/8' },
    { kind: 'verse', bars: 4 }, { kind: 'tag', bars: 4, meter: '3/4', bpm: 96.46 }, { kind: 'outro', bars: 4 },
  ]);
  assert.deepEqual(normalizeTrack(example), example, 'the example is minimal already');
});

test('normalizeTrack caps ramps, keeps ramp.to on the last section only and drops ramps that change nothing', () => {
  const sec = (sections: object[]) => normalizeTrack({ bpm: 72, meter: '4/4', sections }).sections;
  // capped at the section's length (to an allowed length that fits)
  assert.deepEqual(sec([{ kind: 'verse', bars: 3, ramp: { bars: 4 } }, { kind: 'chorus', bars: 4, bpm: 100 }])[0].ramp, { bars: 2 });
  assert.deepEqual(sec([{ kind: 'verse', bars: 1, ramp: { bars: 2 } }, { kind: 'chorus', bars: 4, bpm: 100 }])[0].ramp, { bars: 1 });
  assert.deepEqual(sec([{ kind: 'outro', bars: 2, ramp: { bars: 4, to: 56 } }])[0].ramp, { bars: 2, to: 56 });
  // a ramp with an end tempo is the slow-down at the end of the song: on any other section it is dropped, it does
  // not become a change toward the next section (a slow-down must never turn into "schneller werden" by moving a row)
  assert.equal(sec([{ kind: 'verse', bars: 4, ramp: { bars: 2, to: 50 } }, { kind: 'chorus', bars: 4, bpm: 100 }])[0].ramp, undefined);
  // a ramp without an end tempo on a middle section still heads for the next section
  assert.deepEqual(sec([{ kind: 'verse', bars: 4, ramp: { bars: 2 } }, { kind: 'chorus', bars: 4, bpm: 100 }])[0].ramp, { bars: 2 });
  // nothing to change: no target on the last section, the next section in the same tempo, an end tempo equal to the section's
  assert.equal(sec([{ kind: 'outro', bars: 4, ramp: { bars: 2 } }])[0].ramp, undefined);
  assert.equal(sec([{ kind: 'verse', bars: 4, ramp: { bars: 2 } }, { kind: 'chorus', bars: 4 }])[0].ramp, undefined);
  assert.equal(sec([{ kind: 'outro', bars: 4, ramp: { bars: 2, to: 72 } }])[0].ramp, undefined);
  // a section added after the old last one: the end slow-down goes with it, whatever the new section's tempo
  const added = minimizeTrack({ ...example, sections: [...example.sections, { kind: 'tag', bars: 2, bpm: 60 }] });
  assert.equal(added.sections[7].ramp, undefined);
  assert.equal(sectionRamp(added, 7), null);
  // the last section moved up (the example's Outro, slowing to 56, in front of the Refrain at 104): no ramp at all
  const moved = minimizeTrack({ ...example, sections: [...example.sections.slice(0, 6), example.sections[7], example.sections[6]] });
  assert.equal(moved.sections[6].kind, 'outro');
  assert.equal(moved.sections[6].ramp, undefined);
  assert.equal(sectionRamp(moved, 6), null);
});

test('normalizeTrack rejects bad own values like the existing fields', () => {
  const one = (extra: object) => normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 4, ...extra }] });
  assert.throws(() => one({ meter: '7/8' }), /time signature/);
  assert.throws(() => one({ meter: 44 }), /time signature/);
  for (const bpm of [29, 301, 0, 'fast', true, NaN]) assert.throws(() => one({ bpm }), /BPM/, String(bpm));
  for (const r of [{ bars: 3 }, { bars: 0 }, { bars: '2' }, {}, 'slow', 2]) assert.throws(() => one({ ramp: r }), /gradual/, JSON.stringify(r));
  assert.throws(() => one({ ramp: { bars: 2, to: 20 } }), /BPM/);
  assert.equal(one({ bpm: '96' }).sections[0].bpm, 96, 'a number as text is read like the song tempo');
});

test('the pairs a song plays in, what changes between two sections, and what counts as an end slow-down only', () => {
  assert.deepEqual(tempoPairs(example), [{ meter: '4/4', bpm: 72, song: true }, { meter: '3/4', bpm: 96, song: false }, { meter: '3/4', bpm: 104, song: false }]);
  assert.deepEqual(tempoPairs({ bpm: 72, meter: '4/4', sections: [{ kind: 'verse', bars: 1, meter: '6/8' }] })[1], { meter: '6/8', bpm: 144, song: false });
  assert.deepEqual(sectionChange(example, 1, 2), { meter: '3/4', bpm: 96 });
  assert.deepEqual(sectionChange(example, 2, 3), { meter: '4/4', bpm: 72 });
  assert.deepEqual(sectionChange(example, 2, 4), { meter: null, bpm: null });
  assert.deepEqual(sectionChange({ bpm: 72, meter: '4/4', sections: [{ kind: 'verse', bars: 1 }, { kind: 'chorus', bars: 1, meter: '6/8' }] }, 0, 1), { meter: '6/8', bpm: null }, 'the same 8th speed is no tempo change');
  assert.equal(hasOnlyEndRamp(example), false);
  const ending = setSectionRamp(plain, 2, { bars: 2 });
  assert.equal(hasOnlyEndRamp(ending), true);
  assert.equal(hasSectionChanges(ending), true);
  assert.equal(hasOnlyEndRamp(plain), false);
});

test('setting and clearing a section\'s own values applies the minimising rules', () => {
  const a = setSectionValues(plain, 2, { meter: '3/4', bpm: 96 });
  assert.deepEqual(a.sections[2], { kind: 'chorus', bars: 8, meter: '3/4', bpm: 96 });
  // into the other family: the own tempo keeps its 8th-note speed
  assert.deepEqual(setSectionValues(a, 2, { meter: '6/8' }).sections[2], { kind: 'chorus', bars: 8, meter: '6/8', bpm: 192 });
  assert.deepEqual(setSectionValues(plain, 1, { bpm: 72 }).sections[1], plain.sections[1], 'equal to the song: not stored');
  assert.deepEqual(setSectionValues(a, 2, { meter: null, bpm: null }), plain, 'back to the song');
  assert.equal(setSectionValues(plain, 1, { bpm: 500 }).sections[1].bpm, 300);
  assert.deepEqual(plain.sections[2], { kind: 'chorus', bars: 8 }, 'the input is not changed');
});

test('setting and clearing a gradual change; the end tempo is proposed at 80 %', () => {
  assert.equal(proposedEndTempo(plain), 58);
  const end = setSectionRamp(plain, 2, { bars: 2 });
  assert.deepEqual(end.sections[2].ramp, { bars: 2, to: 58 });
  assert.deepEqual(setSectionRamp(end, 2, { bars: 4 }).sections[2].ramp, { bars: 4, to: 58 }, 'the end tempo is kept');
  assert.deepEqual(setSectionRamp(end, 2, { bars: 1, to: 56 }).sections[2].ramp, { bars: 1, to: 56 });
  assert.deepEqual(setSectionRamp(end, 2, null), plain);
  assert.equal(setSectionRamp(plain, 0, { bars: 2 }).sections[0].ramp, undefined, 'towards the same tempo: nothing to keep');
  assert.deepEqual(setSectionRamp(example, 3, { bars: 4 }).sections[3].ramp, { bars: 4 }, 'towards the next chorus at 96');
});

test('"also for the other sections of this kind" fills only those that still follow the song', () => {
  const t = setSectionValues(plain, 2, { meter: '3/4', bpm: 96 });
  const more: Track = { ...t, sections: [...t.sections, { kind: 'verse', n: 2, bars: 8 }, { kind: 'chorus', bars: 8 }, { kind: 'chorus', bars: 16, meter: '3/4', bpm: 104 }] };
  assert.deepEqual(sameKindSections(more, 2), { targets: [4], kept: [5] });
  const applied = applyToSameKind(more, 2);
  assert.deepEqual(applied.sections[4], { kind: 'chorus', bars: 8, meter: '3/4', bpm: 96 });
  assert.deepEqual(applied.sections[5], more.sections[5]);
  assert.deepEqual(applyToSameKind(plain, 2), plain, 'a section without own values copies nothing');
});

test('a tempo changed on the stage scales every own tempo and the end tempo by the same factor', () => {
  const s = scaleTempo(example, 90);       // 72 → 90: x 1.25
  assert.equal(s.bpm, 90);
  assert.deepEqual([2, 4, 6].map((i) => sectionBpm(s, i)), [120, 120, 130]);
  assert.equal(sectionRamp(s, 7)?.to, 70);
  assert.equal(sectionBpm(s, 3), 90, 'sections that follow the song follow the new tempo');
  assert.equal(scaleTempo(example, 290).sections[6].bpm, 300, 'within the tempo limits');
});

test('the song\'s click pattern is played in sections in the song\'s meter only', () => {
  const pattern = ['mute', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal'] as const;
  assert.deepEqual(sectionClicks(example, 1, pattern), pattern);
  assert.equal(sectionClicks(example, 2, pattern), null);
  assert.equal(sectionClicks(null, 0, pattern), pattern);
  assert.equal(sectionClicks(example, 2, null), null);
});

test('a tempo typed on the stage for a section becomes the song tempo that plays that section at it', () => {
  assert.equal(songBpmForSection(example, 2, 120), 90);           // the refrain at 96 → 120: song 72 → 90
  assert.equal(sectionBpm(scaleTempo(example, songBpmForSection(example, 2, 120)), 2), 120);
  assert.equal(songBpmForSection(example, 1, 80), 80);            // a section that follows the song
  const eight: Track = { bpm: 72, meter: '4/4', sections: [{ kind: 'intro', bars: 4 }, { kind: 'verse', bars: 8, meter: '6/8' }] };
  assert.equal(songBpmForSection(eight, 1, 160), 80, '160 8ths in 6/8 = 80 quarters in the song');
});

test('a transition heads for the next section; the last section has none', () => {
  assert.deepEqual(transitionTo(example, 5), { shown: 104, to: 104, same: false, faster: true });
  assert.deepEqual(transitionTo(example, 0), { shown: 72, to: 72, same: true, faster: false });
  assert.equal(transitionTo(example, 2)?.faster, false);
  assert.equal(transitionTo(example, 7), null);
  const eight: Track = { bpm: 72, meter: '4/4', sections: [{ kind: 'intro', bars: 4 }, { kind: 'verse', bars: 8, meter: '6/8' }] };
  assert.deepEqual(transitionTo(eight, 0), { shown: 144, to: 72, same: true, faster: false }, 'same 8th-note speed counts as the same tempo');
});

test('the setlist names what a song changes', () => {
  assert.equal(changeSummary(example), 'both');
  assert.equal(changeSummary(plain), null);
  assert.equal(changeSummary({ ...plain, sections: [plain.sections[0], { kind: 'verse', bars: 8, meter: '3/4' }] }), 'meter');
  assert.equal(changeSummary({ ...plain, sections: [plain.sections[0], { kind: 'verse', bars: 8, bpm: 80 }] }), 'tempo');
  assert.equal(changeSummary(setSectionRamp(plain, 2, { bars: 2, to: 56 })), 'endSlower');
  assert.equal(changeSummary(setSectionRamp(plain, 2, { bars: 2, to: 90 })), 'endFaster');
});
