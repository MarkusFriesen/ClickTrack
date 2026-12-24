// Tracks the tests share.

import assert from 'node:assert/strict';
import type { Track } from './index';

/** The brief's example song (made up): 4/4 at 72, choruses in 3/4, a bridge speeding up, an outro slowing to 56. */
export const example: Track = {
  bpm: 72,
  meter: '4/4',
  sections: [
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

export const plain: Track = {
  bpm: 72,
  meter: '4/4',
  sections: [
    { kind: 'intro', bars: 4 },
    { kind: 'verse', n: 1, bars: 8 },
    { kind: 'chorus', bars: 8 },
  ],
};

export const near = (a: number, b: number, msg?: string) =>
  assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} ≈ ${b}`);
