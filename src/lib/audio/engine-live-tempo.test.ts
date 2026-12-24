import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Track } from '../track';
import { ClickEngine } from './engine';
import { loaded, near, interruptible, RAMP_TEMPOS } from './engine-harness';

test('a live tempo factor applies from the next scheduled click and is reported in the frames', () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const h = loaded(t);
  h.ticks(8);
  h.engine.setTempoScale(0.5); // half as fast
  h.ticks(8);
  h.engine.setTempoScale(1.5);
  h.ticks(8);
  const f = h.frames();
  for (const x of f.slice(0, 8)) {
    near(x.gap, 0.25, 'as written, 120');
    assert.equal(x.bpm, 120);
  }
  for (const x of f.slice(8, 16)) {
    near(x.gap, 0.5, 'at 60');
    assert.equal(x.bpm, 60);
    assert.equal(x.beatBpm, 60);
  }
  for (const x of f.slice(16, 24)) {
    near(x.gap, 1 / 6, 'at 180');
    assert.equal(x.bpm, 180);
  }
  assert.equal(h.engine.tempoFactor, 1.5);
  assert.equal(h.engine.writtenBpm, 120);
});

test('a live tempo factor keeps the proportions of sections with their own tempo and of a gradual change', () => {
  const t: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 1 },
      { kind: 'chorus', bars: 1, bpm: 60 },
      { kind: 'outro', bars: 1, ramp: { bars: 1, to: 60 } },
    ],
  };
  const h = loaded(t);
  h.engine.setTempoScale(2);
  h.ticks(24);
  const f = h.frames();
  for (const x of f.filter((x) => x.sectionIndex === 0)) near(x.gap, 0.125, 'verse at 240');
  for (const x of f.filter((x) => x.sectionIndex === 1)) {
    near(x.gap, 0.25, 'chorus at 120');
    assert.equal(x.bpm, 120);
  }
  const ramp = f.filter((x) => x.sectionIndex === 2);
  ramp.forEach((x, k) => near(x.gap, 30 / (RAMP_TEMPOS[k] * 2), `ramp tick ${k} at twice its written tempo`));
});

test('a live tempo factor also changes a click without sections, from the next scheduled click', () => {
  // a song that is "click only" plays without a track, at the tempo and time handed in
  const h = loaded(null, { bpm: 190, meter: '6/8' });
  assert.equal(h.engine.writtenBpm, 190);
  h.ticks(6);
  h.engine.setTempoScale(200 / 190); // slid up to 200
  h.ticks(12); // across a bar line: the tempo handed in is read again there, the factor stays
  const f = h.frames();
  for (const x of f.slice(0, 6)) {
    near(x.gap, 60 / 190, 'as started, 190');
    assert.equal(x.bpm, 190);
  }
  for (const x of f.slice(6, 18)) {
    near(x.gap, 60 / 200, 'at 200');
    near(x.bpm, 200);
    near(x.beatBpm, 200);
  }
  assert.equal(h.engine.writtenBpm, 190, 'the tempo it was started with');
  near(h.engine.tempoFactor, 200 / 190);
});

test('a live tempo factor is limited, ignored for nonsense and when nothing plays, and reset by the next start', async () => {
  const t: Track = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', bars: 4 }] };
  const h = loaded(t);
  h.engine.setTempoScale(100);
  assert.equal(h.engine.tempoFactor, 4);
  h.engine.setTempoScale(0.001);
  assert.equal(h.engine.tempoFactor, 0.25);
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) h.engine.setTempoScale(bad);
  assert.equal(h.engine.tempoFactor, 0.25, 'unchanged by nonsense');
  const stopped = new ClickEngine();
  stopped.setTempoScale(2);
  assert.equal(stopped.tempoFactor, 1);
  assert.equal(stopped.writtenBpm, null);
  // a real start hands in the track anew: the factor is back to 1
  const { engine, opts } = interruptible();
  await engine.start({ ...opts, track: t });
  engine.setTempoScale(1.25);
  assert.equal(engine.tempoFactor, 1.25);
  engine.stop();
  await engine.start({ ...opts, track: t });
  assert.equal(engine.tempoFactor, 1);
  engine.stop();
});
