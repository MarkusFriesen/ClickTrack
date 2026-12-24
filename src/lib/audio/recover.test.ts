import { test } from 'node:test';
import { withTimeout } from './recover';
import assert from 'node:assert/strict';
import { clockMoved, keptRunning, silentWavDataUri } from './recover';

test('keptRunning: a background tab whose audio clock kept pace was not interrupted', () => {
  assert.equal(keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 61_000, audio: 70 }, 'running'), true);
  assert.equal(
    keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 61_000, audio: 69.8 }, 'running'),
    true,
    'small drift is fine',
  );
});

test('keptRunning: a clock that stood still or fell behind means the sound was interrupted', () => {
  assert.equal(
    keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 31_000, audio: 10 }, 'running'),
    false,
    'frozen, although "running"',
  );
  assert.equal(
    keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 31_000, audio: 12 }, 'running'),
    false,
    'ran for two of thirty seconds',
  );
  assert.equal(keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 31_000, audio: 40 }, 'interrupted'), false);
  assert.equal(keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 31_000, audio: 40 }, 'suspended'), false);
});

test('keptRunning: a glance away shorter than the tolerance does not count as an interruption', () => {
  assert.equal(keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 1150, audio: 10 }, 'running'), true);
  assert.equal(keptRunning({ wallMs: 1000, audio: 10 }, { wallMs: 1000, audio: 10 }, 'running'), true);
});

test('clockMoved: tells a started audio device from one that refused', () => {
  assert.equal(clockMoved(3, 3.4), true);
  assert.equal(clockMoved(3, 3), false);
  assert.equal(clockMoved(0, 0), false);
});

test('the silent kick sound is a valid, silent WAV', () => {
  const uri = silentWavDataUri();
  assert.match(uri, /^data:audio\/wav;base64,/);
  const bytes = Buffer.from(uri.split(',')[1], 'base64');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.readUInt32LE(40), bytes.length - 44);
  assert.ok(
    bytes.subarray(44).every((b) => b === 0x80),
    'only silence',
  );
  assert.equal(silentWavDataUri(), uri, 'built once');
});

test('withTimeout passes an answer through and gives up on a request that never answers', async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 50, 'x'), 7);
  await assert.rejects(withTimeout(Promise.reject(new Error('refused')), 50, 'x'), /refused/);
  await assert.rejects(
    withTimeout(new Promise(() => undefined), 20, 'starting the audio output'),
    /starting the audio output did not answer within 20 ms/,
  );
});
