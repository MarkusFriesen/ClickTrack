// What goes out though nothing is new: a sign of life, and the names of the sections again.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appConfig } from './app-config';
import { cueSections } from './page-cue';
import { checkPageCue } from './page-cue-check';
import { play } from './page-cue-harness';
import { heartbeatDue } from './page-cue-tracker';
import { parseMeter, type Track } from './track';
import { example } from './track/test-tracks';

const { aliveMs, namesMs } = appConfig.pageCues;

test('a cue is due when the next frame would come later than promised', () => {
  const fast = { bpm: 120, meter: parseMeter('4/4') }; // a tick of 250 ms
  const slow = { bpm: 30, meter: parseMeter('6/8') }; // of 2 s
  assert.equal(heartbeatDue(1000, 4500, fast), false);
  assert.equal(heartbeatDue(1000, 4501, fast), true);
  assert.equal(heartbeatDue(1000, 2750, slow), false);
  assert.equal(heartbeatDue(1000, 2751, slow), true);
});

test('while the click runs a cue goes out every 4 s at least and says so, also when nothing is new', () => {
  const slow: Track = { bpm: 30, meter: '6/8', sections: [{ kind: 'verse', bars: 40 }] };
  for (const [track, opts] of [
    [example, { countIn: 2 }],
    [example, { countIn: 0, startIndex: 1, hold: true }],
    [slow, { countIn: 0 }],
  ] as const) {
    const p = play(track, opts);
    p.run(400);
    const end = p.starts.length ? p.cues.at(-1)!.at : 0;
    assert.ok(end > 20_000);
    p.cues.forEach(({ at, cue }, i) => {
      assert.equal(cue.aliveMs, 4000);
      assert.equal(cue.seq, i + 1);
      if (i) assert.ok(at - p.cues[i - 1].at <= 4000, `${at - p.cues[i - 1].at} ms of silence`);
    });
    // not much more often than needed
    if (track === slow || 'hold' in opts) assert.ok(p.cues.length <= end / 1900 + 1, `${p.cues.length} cues`);
    const stop = p.tracker.stop()!;
    assert.deepEqual([stop.stop, stop.aliveMs], [true, undefined]);
  }
});

test('the sections are named again every few seconds, also when there are none, and not with every cue', () => {
  const plain: Track = { bpm: 100, meter: '4/4', sections: [] };
  for (const [track, opts] of [
    [example, { countIn: 2 }],
    [example, { countIn: 0, startIndex: 1, hold: true }],
    [plain, { countIn: 1 }],
  ] as const) {
    const p = play(track, opts);
    p.run(400);
    const named = p.cues.filter(({ cue }) => cue.start);
    assert.ok(named.length > 2);
    named.forEach(({ at, cue }, i) => {
      assert.deepEqual(cue.sections, cueSections(track));
      if (!i) return;
      const gap = at - named[i - 1].at;
      assert.ok(gap >= namesMs && gap <= namesMs + aliveMs, `${gap} ms`);
    });
    assert.ok(p.cues.every(({ cue }) => Boolean(cue.start) === Boolean(cue.sections)));
    assert.ok(p.cues.length > named.length);
  }
});

test('a song with only tempo and meter is cued from its start to its stop, as the hub takes it', () => {
  const p = play({ bpm: 100, meter: '4/4', sections: [] }, { countIn: 1 });
  p.run(200);
  const stop = p.tracker.stop()!;
  const cues = [...p.cues.map(({ cue }) => cue), stop];
  assert.deepEqual([cues[0].start, cues[0].sections, cues[0].aliveMs], [true, [], 4000]);
  assert.ok(cues.length > 5);
  cues.forEach((cue, i) => {
    assert.deepEqual([cue.songId, cue.arrangementId, cue.position, cue.play], [1, 10, 1, cues[0].play]);
    assert.deepEqual([cue.seq, cue.now, cue.next, cue.ahead], [i + 1, undefined, undefined, undefined]);
    assert.deepEqual(checkPageCue(cue), cue);
  });
  p.cues.slice(1).forEach(({ at }, i) => assert.ok(at - p.cues[i].at <= 4000));
  assert.equal(stop.stop, true);
});
