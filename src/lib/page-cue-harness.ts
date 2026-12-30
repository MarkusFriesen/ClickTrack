// Plays a track through the real scheduler and collects the page cues, for the tests.

import assert from 'node:assert/strict';
import { harness, schedulerOf } from './audio/engine-harness';
import type { PlayOptions, QueuedFrame } from './audio/types';
import type { PageCue } from './page-cue';
import { CueTracker, type CueSong } from './page-cue-tracker';
import type { Track } from './track';

export const songOf = (track: Track | null, songId = 1): CueSong => ({
  songId,
  arrangementId: 10,
  position: songId,
  track,
});

/** Plays through the real scheduler, and passes every frame to the tracker as the stage does. */
export function play(track: Track, opts: Partial<PlayOptions> = {}, scale = 1) {
  // the engine gets no track without sections, only tempo and meter (song-request.ts)
  const heard = { track: track.sections.length ? track : null, bpm: track.bpm, meter: track.meter };
  const h = harness({ ...heard, ...opts });
  const scheduler = schedulerOf(h.engine);
  scheduler.load({ ...scheduler.opts!, ...opts, ...heard });
  scheduler.tempoScale = scale;
  scheduler.startAt(0);
  const tracker = new CueTracker();
  const cues: { at: number; cue: PageCue; frame: QueuedFrame }[] = [];
  /** When each section really started. */
  const starts: { index: number; at: number }[] = [];
  let last = -1;
  const run = (ticks: number) => {
    for (let k = 0; k < ticks && !scheduler.ended; k++) {
      h.ticks(1);
      for (const queued of scheduler.queue.splice(0)) {
        const pending = scheduler.cursor.pending;
        const frame = { ...queued, cuedIndex: pending ?? queued.cuedIndex };
        const at = frame.time * 1000;
        if (!frame.countIn && (frame.sectionIndex !== last || (frame.barInSection === 1 && frame.tick === 0)))
          starts.push({ index: (last = frame.sectionIndex), at });
        const cue = tracker.step({
          frame,
          songs: [songOf(track)],
          index: 0,
          queued: null,
          tempoScale: scheduler.tempoScale,
          at,
        });
        if (cue) cues.push({ at, cue, frame });
      }
    }
  };
  return { h, scheduler, tracker, cues, starts, run };
}

export const close = (a: number, b: number, within: number) =>
  assert.ok(Math.abs(a - b) <= within, `${a} is not near ${b}`);
