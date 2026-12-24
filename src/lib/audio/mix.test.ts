import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { appConfig } from '../app-config';
import type { ClickLevel, MeterName } from '../track';
import { ClickEngine } from './engine';
import { fakeCtx, node, setContext, song } from './engine-harness';
import { mixer } from './mix-harness';

let mix: Awaited<ReturnType<typeof mixer>>;
before(async () => {
  mix = await mixer();
});

// The loudest combinations of a run over all tempos from 30 to 300 BPM: at a quick tempo the section's name still
// sounds when its number starts, and a click falls on both.
const LOUDEST: [number, MeterName, ClickLevel | null][] = [
  [255, '4/4', 'accent'],
  [271, '4/4', 'accent'],
  [260, '4/4', null],
  [230, '4/4', null],
  [150, '4/4', 'accent'],
  [120, '4/4', 'normal'],
  [290, '6/8', 'accent'],
];

test('click and voice together stay below full scale', () => {
  for (const [bpm, meter, level] of LOUDEST) {
    const peak = mix(bpm, meter, level) * appConfig.playback.outputGain;
    assert.ok(peak < 1, `${meter} at ${bpm} BPM, clicks ${level ?? 'default'}: ${peak.toFixed(2)} of full scale`);
  }
});

test('the output volume is not lower than it needs to be', () => {
  assert.ok(mix(255, '4/4', 'accent') * appConfig.playback.outputGain > 0.9);
});

test('the engine plays at the output volume', async () => {
  const made: ReturnType<typeof node>[] = [];
  const engine = new ClickEngine();
  engine.voices.ready = async () => {};
  const createGain = () => {
    made.push(node());
    return made.at(-1)!;
  };
  setContext(engine, { ...fakeCtx, createGain });
  await engine.start({
    track: song,
    bpm: 120,
    meter: '4/4',
    countIn: 0,
    subdivision: false,
    voice: false,
    startIndex: 0,
  });
  engine.stop();
  assert.equal(made[0].gain.value, appConfig.playback.outputGain);
});
