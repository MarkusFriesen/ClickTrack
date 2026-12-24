import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Track, durationSeconds } from '../track';
import { RAMP_TEMPOS, loaded, BAR, near, ended, schedulerOf } from './engine-harness';

const RAMP_SECONDS = RAMP_TEMPOS.reduce((s, b) => s + 30 / b, 0);

test('a gradual change: the tick spacing grows steadily over the last bar and the next section starts exactly at its tempo', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'bridge', bars: 2, ramp: { bars: 1 } },
      { kind: 'chorus', bars: 1, bpm: 60 },
    ],
  };
  const h = loaded(t);
  h.ticks(3 * BAR);
  const f = h.frames();
  const bar1 = f.slice(0, 8),
    bar2 = f.slice(8, 16),
    next = f.slice(16, 24);
  for (const x of bar1) {
    near(x.gap, 0.25);
    assert.equal(x.ramping, false);
  }
  bar2.forEach((x, k) => {
    near(x.bpm, RAMP_TEMPOS[k], `ramp tick ${k}`);
    near(x.gap, 30 / RAMP_TEMPOS[k]);
    assert.equal(x.ramping, true);
  });
  for (let k = 1; k < 8; k++) assert.ok(bar2[k].gap > bar2[k - 1].gap, 'spacing grows monotonically');
  near(next[0].time, 2 + RAMP_SECONDS, 'the chorus starts where the ramp ends');
  for (const x of next) {
    near(x.gap, 0.5);
    assert.equal(x.bpm, 60);
    assert.equal(x.ramping, false);
  }
  near(next[0].time + 4, durationSeconds(t), 'the engine and durationSeconds agree');
});

test('a gradual change at the end of the song heads for ramp.to and the song ends where durationSeconds says', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 2, ramp: { bars: 1, to: 60 } }] };
  const h = loaded(t);
  h.ticks(3 * BAR);
  const f = h.frames().slice(8);
  assert.equal(f.length, 8);
  f.forEach((x, k) => near(x.bpm, RAMP_TEMPOS[k]));
  // the tempo line reaches 60 at the end: half a step past the last tick
  near(f[7].bpm + (f[7].bpm - f[6].bpm) / 2, 60);
  assert.equal(ended(h), true);
  near(schedulerOf(h.engine).nextTickTime, 2 + RAMP_SECONDS);
  near(durationSeconds(t), 2 + RAMP_SECONDS);
});

test('beatBpm steps once per beat plate during a gradual change', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } }] };
  const h = loaded(t);
  h.ticks(BAR);
  assert.deepEqual(
    h.frames().map((x) => x.beatBpm),
    [116.25, 116.25, 101.25, 101.25, 86.25, 86.25, 71.25, 71.25],
  );
});

test('a jump asked for during a gradual change stops the change: the tempo stays until the jump lands', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 2 },
      { kind: 'bridge', bars: 2, ramp: { bars: 2 } },
      { kind: 'chorus', bars: 2, bpm: 60 },
    ],
  };
  const h = loaded(t);
  h.ticks(2 * BAR + 4); // halfway through the bridge's first bar, the ramp is running
  h.engine.jumpTo(0);
  h.ticks(BAR + BAR + 1);
  const f = h.frames();
  const frozen = f[2 * BAR + 3].bpm; // the last tick before the tap
  assert.ok(frozen < 120 && frozen > 60);
  for (const x of f.slice(2 * BAR + 4, 4 * BAR)) {
    assert.equal(x.bpm, frozen);
    assert.equal(x.ramping, false);
  }
  assert.equal(f[4 * BAR].sectionIndex, 0);
  assert.equal(f[4 * BAR].bpm, 120, 'the target starts at its own tempo');
});

test("endless click: no gradual change, the section's tempo holds bar after bar", () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'bridge', bars: 2, ramp: { bars: 1 } },
      { kind: 'chorus', bars: 2, bpm: 60 },
    ],
  };
  const h = loaded(t, { hold: true });
  h.ticks(6 * BAR);
  for (const x of h.frames()) {
    assert.equal(x.bpm, 120);
    assert.equal(x.ramping, false);
    near(x.gap, 0.25);
  }
});

test('endless switched on during a gradual change keeps the tempo reached', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } }] };
  const h = loaded(t);
  h.ticks(3);
  h.engine.setHold(true);
  h.ticks(3 * BAR);
  const f = h.frames();
  for (const x of f.slice(3)) assert.equal(x.bpm, RAMP_TEMPOS[2]);
  assert.equal(ended(h), false);
});
