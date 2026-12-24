import assert from 'node:assert/strict';
import { test } from 'node:test';
import { example, plain, near } from './test-tracks';
import {
  sectionMeter,
  sectionBpm,
  hasSectionChanges,
  convertBpm,
  type Track,
  secondsPerBar,
  sectionRamp,
  tempoAt,
  durationSeconds,
  sectionSeconds,
  remainingSeconds,
  tempoPairs,
  sectionChange,
  hasOnlyEndRamp,
  setSectionRamp,
  sectionClicks,
  transitionTo,
  changeSummary,
} from './index';

test("a section plays its own time and tempo, else the song's", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 6, 7].map((i) => [sectionMeter(example, i), sectionBpm(example, i)]),
    [
      ['4/4', 72],
      ['4/4', 72],
      ['3/4', 96],
      ['4/4', 72],
      ['3/4', 104],
      ['4/4', 72],
    ],
  );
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
  const four: Track = {
    bpm: 72,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 1 },
      { kind: 'chorus', bars: 1, meter: '6/8' },
    ],
  };
  assert.equal(sectionBpm(four, 1), 144);
  assert.equal(secondsPerBar(sectionBpm(four, 1), '6/8') / 6, secondsPerBar(72, '4/4') / 8, 'the same 8th');
  const six: Track = {
    bpm: 144,
    meter: '6/8',
    sections: [
      { kind: 'verse', bars: 1 },
      { kind: 'chorus', bars: 1, meter: '4/4' },
      { kind: 'tag', bars: 1, meter: '12/8' },
      { kind: 'bridge', bars: 1, meter: '3/4', bpm: 96 },
    ],
  };
  assert.equal(sectionBpm(six, 1), 72);
  assert.equal(sectionBpm(six, 2), 144);
  assert.equal(sectionBpm(six, 3), 96, 'an own tempo is never converted');
});

test("a gradual change heads for the next section's tempo (in this section's unit) or, at the end, for ramp.to", () => {
  assert.deepEqual(sectionRamp(example, 5), {
    bars: 2,
    startBar: 7,
    from: 72,
    to: 104,
    shown: 104,
    end: false,
    faster: true,
  });
  assert.deepEqual(sectionRamp(example, 7), {
    bars: 2,
    startBar: 3,
    from: 72,
    to: 56,
    shown: 56,
    end: true,
    faster: false,
  });
  assert.equal(sectionRamp(example, 0), null);
  const into68: Track = {
    bpm: 72,
    meter: '4/4',
    sections: [
      { kind: 'bridge', bars: 4, ramp: { bars: 2 } },
      { kind: 'chorus', bars: 4, meter: '6/8', bpm: 180 },
    ],
  };
  const r = sectionRamp(into68, 0);
  assert.equal(r?.to, 90, '180 8ths in 6/8 are 90 quarters');
  assert.equal(r?.shown, 180);
});

// 4/4 at 120 slowing to 60 over one bar: tick k plays at 120 - 60 (k + 0.5) / 8, an 8th lasting 30 / tempo seconds
const RAMP_TEMPOS = [116.25, 108.75, 101.25, 93.75, 86.25, 78.75, 71.25, 63.75];

const ramp: Track = {
  bpm: 120,
  meter: '4/4',
  sections: [
    { kind: 'bridge', bars: 2, ramp: { bars: 1 } },
    { kind: 'chorus', bars: 1, bpm: 60 },
  ],
};

test("tempoAt: steady before the change, then one step per 8th, reaching the target on the next section's first click", () => {
  for (let k = 0; k < 8; k++) assert.equal(tempoAt(ramp, 0, 1, k), 120);
  RAMP_TEMPOS.forEach((b, k) => near(tempoAt(ramp, 0, 2, k), b));
  assert.equal(tempoAt(ramp, 1, 1, 0), 60);
});

test('durations sum each section in its own time and tempo, a gradual change tick by tick (hand calculation)', () => {
  // 4/4 at 120: 2 s a bar; 3/4 at 90: an 8th is 1/3 s, 2 s a bar; back to 4/4: 2 s
  const change: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 2 },
      { kind: 'chorus', bars: 2, meter: '3/4', bpm: 90 },
      { kind: 'verse', bars: 1 },
    ],
  };
  near(durationSeconds(change), 4 + 4 + 2);
  // 4/4 at 60: 4 s a bar; 6/8 at the same 8th speed (120 8ths): 3 s a bar
  near(
    durationSeconds({
      bpm: 60,
      meter: '4/4',
      sections: [
        { kind: 'verse', bars: 1 },
        { kind: 'chorus', bars: 1, meter: '6/8' },
      ],
    }),
    7,
  );
  const rampSeconds = RAMP_TEMPOS.reduce((s, b) => s + 30 / b, 0); // ≈ 3.08 s instead of 2 s at 120
  near(durationSeconds(ramp), 2 + rampSeconds + 4);
  near(sectionSeconds(ramp, 0), 2 + rampSeconds);
  near(
    durationSeconds({ bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } }] }),
    rampSeconds,
  );
  // remaining: in the chorus' second bar at tick 3 (three 8ths of 1/3 s left) plus the last verse
  near(remainingSeconds(change, { countIn: false, bar: 4, tick: 3, sectionIndex: 1, barInSection: 2 }), 1 + 2);
  // the count-in of a song started at the chorus is in 3/4 at 90
  near(remainingSeconds(change, { countIn: true, bar: 0, tick: 0, sectionIndex: 1, barInSection: 1 }), 2 + 4 + 2);
  near(
    remainingSeconds(ramp, { countIn: false, bar: 2, tick: 4, sectionIndex: 0, barInSection: 2 }),
    RAMP_TEMPOS.slice(4).reduce((s, b) => s + 30 / b, 0) + 4,
  );
});

test('the pairs a song plays in, what changes between two sections, and what counts as an end slow-down only', () => {
  assert.deepEqual(tempoPairs(example), [
    { meter: '4/4', bpm: 72, song: true },
    { meter: '3/4', bpm: 96, song: false },
    { meter: '3/4', bpm: 104, song: false },
  ]);
  assert.deepEqual(tempoPairs({ bpm: 72, meter: '4/4', sections: [{ kind: 'verse', bars: 1, meter: '6/8' }] })[1], {
    meter: '6/8',
    bpm: 144,
    song: false,
  });
  assert.deepEqual(sectionChange(example, 1, 2), { meter: '3/4', bpm: 96 });
  assert.deepEqual(sectionChange(example, 2, 3), { meter: '4/4', bpm: 72 });
  assert.deepEqual(sectionChange(example, 2, 4), { meter: null, bpm: null });
  assert.deepEqual(
    sectionChange(
      {
        bpm: 72,
        meter: '4/4',
        sections: [
          { kind: 'verse', bars: 1 },
          { kind: 'chorus', bars: 1, meter: '6/8' },
        ],
      },
      0,
      1,
    ),
    { meter: '6/8', bpm: null },
    'the same 8th speed is no tempo change',
  );
  assert.equal(hasOnlyEndRamp(example), false);
  const ending = setSectionRamp(plain, 2, { bars: 2 });
  assert.equal(hasOnlyEndRamp(ending), true);
  assert.equal(hasSectionChanges(ending), true);
  assert.equal(hasOnlyEndRamp(plain), false);
});

test("the song's click pattern is played in sections in the song's meter only", () => {
  const pattern = ['mute', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal'] as const;
  assert.deepEqual(sectionClicks(example, 1, pattern), pattern);
  assert.equal(sectionClicks(example, 2, pattern), null);
  assert.equal(sectionClicks(null, 0, pattern), pattern);
  assert.equal(sectionClicks(example, 2, null), null);
});

test('a transition heads for the next section; the last section has none', () => {
  assert.deepEqual(transitionTo(example, 5), { shown: 104, to: 104, same: false, faster: true });
  assert.deepEqual(transitionTo(example, 0), { shown: 72, to: 72, same: true, faster: false });
  assert.equal(transitionTo(example, 2)?.faster, false);
  assert.equal(transitionTo(example, 7), null);
  const eight: Track = {
    bpm: 72,
    meter: '4/4',
    sections: [
      { kind: 'intro', bars: 4 },
      { kind: 'verse', bars: 8, meter: '6/8' },
    ],
  };
  assert.deepEqual(
    transitionTo(eight, 0),
    { shown: 144, to: 72, same: true, faster: false },
    'same 8th-note speed counts as the same tempo',
  );
});

test('the setlist names what a song changes', () => {
  assert.equal(changeSummary(example), 'both');
  assert.equal(changeSummary(plain), null);
  assert.equal(
    changeSummary({ ...plain, sections: [plain.sections[0], { kind: 'verse', bars: 8, meter: '3/4' }] }),
    'meter',
  );
  assert.equal(
    changeSummary({ ...plain, sections: [plain.sections[0], { kind: 'verse', bars: 8, bpm: 80 }] }),
    'tempo',
  );
  assert.equal(changeSummary(setSectionRamp(plain, 2, { bars: 2, to: 56 })), 'endSlower');
  assert.equal(changeSummary(setSectionRamp(plain, 2, { bars: 2, to: 90 })), 'endFaster');
});
