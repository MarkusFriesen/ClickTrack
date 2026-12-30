import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { QueuedFrame } from './audio/types';
import { cueSections } from './page-cue';
import { checkPageCue } from './page-cue-check';
import { close, play, songOf } from './page-cue-harness';
import { CueTracker, heartbeatDue } from './page-cue-tracker';
import { parseMeter, type Track } from './track';
import { example } from './track/test-tracks';

test('every section is cued with the time it really starts, tempo changes and gradual changes included', () => {
  for (const scale of [1, 1.2]) {
    const p = play(example, { countIn: 2 }, scale);
    p.run(10_000);
    assert.equal(p.starts.length, example.sections.length);
    for (const { index, at } of p.starts) {
      const before = p.cues.filter((c) => c.cue.next?.index === index);
      assert.ok(before.length >= (index ? 2 : 1), `section ${index}: first cue and refresher`);
      for (const c of before) close(c.at + c.cue.next!.inMs, at, 2);
    }
    // the last section: nothing comes after it
    const last = p.cues.at(-1)!.cue;
    assert.equal(last.now?.kind, 'outro');
    assert.equal(last.next, undefined);
  }
});

test('the first cue has the sections and the start; the numbers count up', () => {
  const p = play(example, { countIn: 1 });
  p.run(400);
  const [first, ...rest] = p.cues.map((c) => c.cue);
  assert.equal(first.start, true);
  assert.deepEqual(first.sections, cueSections(example));
  assert.equal(first.now, undefined);
  assert.equal(first.next?.kind, 'intro');
  assert.ok(rest.every((c) => !c.start && !c.sections && c.play === first.play));
  assert.deepEqual(
    [first, ...rest].map((c) => c.seq),
    [first, ...rest].map((_, i) => i + 1),
  );
});

test('an empty section belongs to the part before it', () => {
  const track: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', n: 1, bars: 4 },
      { kind: 'empty', bars: 1, meter: '2/4' },
      { kind: 'chorus', bars: 4 },
    ],
  };
  assert.deepEqual(cueSections(track), [{ kind: 'verse', n: 1 }, { kind: 'chorus' }]);
  const p = play(track, { countIn: 0 });
  p.run(8 * 4 + 1); // the empty section sounds
  assert.ok(p.cues.every((c) => c.cue.now?.index === 0 && c.cue.next?.index === 2));
  assert.equal(p.cues[0].cue.next?.inMs, 9000); // 4 bars of 2 s, one of 1 s
});

test('a tapped jump is cued with the time it lands', () => {
  const p = play(example, { countIn: 0, startIndex: 3 });
  p.run(8 * 2 + 3);
  p.h.engine.jumpTo(2);
  p.run(8 * 3);
  const cue = p.cues.find((c) => c.cue.next?.index === 2)!;
  const landed = p.starts.find((s) => s.index === 2)!;
  close(cue.at + cue.cue.next!.inMs, landed.at, 2);
  assert.equal(cue.cue.now?.index, 3);
  // and from there the song goes on
  assert.equal(p.cues.at(-1)!.cue.now?.index, 2);
  assert.equal(p.cues.at(-1)!.cue.next?.index, 3);
});

test('endless click: nothing is known to come, until a section is tapped', () => {
  const p = play(example, { countIn: 0, startIndex: 1, hold: true });
  p.run(8 * 12);
  assert.ok(p.cues.every((c) => c.cue.now?.index === 1 && !c.cue.next && !c.cue.ahead));
  p.h.engine.jumpTo(2);
  p.run(8);
  assert.equal(p.cues.at(-1)!.cue.next?.index, 2);
});

test('a slid tempo gives a new time, but not with every click', () => {
  const p = play(example, { countIn: 0, startIndex: 1 });
  p.run(5);
  const before = p.cues.length;
  for (let k = 1; k <= 10; k++) {
    p.scheduler.tempoScale = 1 + k / 100;
    p.run(1);
  }
  const sent = p.cues.slice(before);
  assert.ok(sent.length > 0 && sent.length < 10, `${sent.length} cues`);
  p.run(8 * 8);
  const chorus = p.starts.find((s) => s.index === 2)!;
  const last = p.cues.filter((c) => c.cue.next?.index === 2).at(-1)!;
  close(last.at + last.cue.next!.inMs, chorus.at, 250);
});

const frameAt = (bar: number, tick: number, patch: Partial<QueuedFrame> = {}) => {
  const p = play(example, { countIn: 0 });
  p.run(1);
  return { ...p.cues[0].frame, bar, tick, countIn: bar <= 0, ...patch };
};

test('a queued song that takes over starts a new run, whichever the stage sees first', () => {
  const songs = [songOf(example, 1), songOf(example, 2)];
  const base = { songs, tempoScale: 1, at: 0 };
  // the frame of the new song comes before the stage has changed the song
  const a = new CueTracker();
  const first = a.step({ ...base, frame: frameAt(5, 7, { sectionIndex: 1 }), index: 0, queued: 1 })!;
  const next = a.step({ ...base, frame: frameAt(0, 0), index: 0, queued: 1 })!;
  assert.deepEqual([next.songId, next.start, next.seq], [2, true, 1]);
  assert.notEqual(next.play, first.play);
  assert.equal(a.step({ ...base, frame: frameAt(0, 0), index: 1, queued: null }), null);
  // the stage has changed the song first, and the new one goes on without a count-in
  const b = new CueTracker();
  b.step({ ...base, frame: frameAt(0, 7), index: 0, queued: 1 });
  assert.equal(b.step({ ...base, frame: frameAt(0, 7), index: 1, queued: null }), null);
  assert.equal(b.step({ ...base, frame: frameAt(1, 0), index: 1, queued: null })!.songId, 2);
});

test('stop is sent once; a song without sections only shows itself', () => {
  const t = new CueTracker();
  const base = { songs: [songOf(example, 1), songOf(null, 2)], queued: null, tempoScale: 1, at: 0 };
  t.step({ ...base, frame: frameAt(1, 0), index: 0 });
  const stop = t.step({ ...base, frame: null, index: 0 })!;
  assert.deepEqual([stop.stop, stop.next, stop.ahead], [true, undefined, undefined]);
  assert.equal(t.step({ ...base, frame: null, index: 0 }), null);
  const plain = t.step({ ...base, frame: frameAt(1, 0), index: 1 })!;
  assert.deepEqual([plain.start, plain.sections, plain.next], [true, [], undefined]);
  assert.equal(t.step({ ...base, frame: frameAt(2, 0), index: 1 }), null);
  const again = t.step({ ...base, frame: frameAt(3, 0), index: 1, at: 4000 })!;
  assert.deepEqual([again.start, again.seq, again.aliveMs], [undefined, 2, 4000]);
  assert.equal(t.stop()?.stop, true);
  assert.equal(t.stop(), null);
});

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
