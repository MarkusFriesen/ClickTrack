// The plan in a page cue: next and all sections that follow it (PageCue.ahead).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sectionsAhead, type CueFrame, type PageCue } from './page-cue';
import { checkPageCue } from './page-cue-check';
import { close, play, songOf } from './page-cue-harness';
import { CueTracker } from './page-cue-tracker';
import { parseMeter, type Track } from './track';
import { example } from './track/test-tracks';

/** The plan of a cue (next and ahead) against what the scheduler then really played, to the end of the song. */
function followsPlan(p: ReturnType<typeof play>, { at, cue }: { at: number; cue: PageCue }, within = 3) {
  const plan = cue.next ? [cue.next, ...(cue.ahead ?? [])] : [];
  const played = p.starts.filter((s) => s.at > at + 1);
  assert.deepEqual(
    plan.map((s) => s.index),
    played.map((s) => s.index),
  );
  plan.forEach((s, i) => close(at + s.inMs, played[i].at, within));
  assert.ok(plan.every((s, i) => i === 0 || s.inMs > plan[i - 1].inMs));
}

test('every cue has the whole plan, and the song is played by it (count-in, meters, tempos, gradual changes)', () => {
  for (const [countIn, scale] of [
    [0, 1],
    [2, 1],
    [1, 1.2],
    [2, 0.8],
  ] as const) {
    const p = play(example, { countIn }, scale);
    p.run(10_000);
    for (const c of p.cues) followsPlan(p, c);
    assert.equal(p.cues[0].cue.ahead?.length, example.sections.length - (countIn ? 1 : 2));
    // nothing follows the last section, nor the one before it once it is next
    assert.equal('ahead' in p.cues.at(-1)!.cue, false);
    assert.ok(p.cues.filter((c) => c.cue.next?.kind === 'outro').every((c) => !('ahead' in c.cue)));
  }
});

test('after a tapped section the plan goes on from there, forwards, backwards and out of the endless click', () => {
  for (const [target, hold] of [
    [1, false],
    [6, false],
    [2, true],
  ] as const) {
    const p = play(example, { countIn: 0, startIndex: 3, hold });
    p.run(8 * 2 + 3);
    assert.equal(p.cues[0].cue.ahead === undefined, hold);
    p.h.engine.jumpTo(target);
    p.run(10_000);
    const from = p.cues.findIndex((c) => c.cue.next?.index === target);
    for (const c of p.cues.slice(from)) followsPlan(p, c);
    assert.equal(p.cues[from].cue.ahead?.length ?? 0, example.sections.length - 1 - target);
  }
});

test('a section tapped during the count-in: the song starts as chosen, then jumps', () => {
  const short: Track = { ...example, sections: [{ kind: 'intro', bars: 1 }, ...example.sections.slice(1)] };
  for (const [track, startIndex, hold] of [
    [example, 0, false],
    [example, 0, true],
    [example, 7, false],
  ] as const) {
    const p = play(track, { countIn: 2, startIndex, hold });
    p.run(3);
    p.h.engine.jumpTo(4);
    p.run(10_000);
    const cue = p.cues.find((c) => c.cue.ahead?.[0]?.index === 4)!;
    assert.equal(cue.frame.countIn, true);
    followsPlan(p, cue);
  }
  // sections that start on their own before the jump are left out
  const p = play(short, { countIn: 2 });
  p.run(3);
  p.h.engine.jumpTo(4);
  p.run(10_000);
  const { at, cue } = p.cues.find((c) => c.cue.ahead?.[0]?.index === 4)!;
  close(at + cue.ahead![0].inMs, p.starts.find((s) => s.index === 4)!.at, 3);
});

test('switching the endless click on and off changes the plan, also after the next section was announced', () => {
  for (const ticks of [8 * 2, 8 * 7 + 3]) {
    const p = play(example, { countIn: 0, startIndex: 1 });
    p.run(ticks);
    assert.ok(p.cues.at(-1)!.cue.ahead);
    p.h.engine.setHold(true);
    p.run(8 * 12 + 1);
    const held = p.cues.at(-1)!.cue;
    assert.deepEqual([held.now?.index, held.next, held.ahead], [1, undefined, undefined]);
    const before = p.cues.length;
    p.h.engine.setHold(false);
    p.run(10_000);
    for (const c of p.cues.slice(before)) followsPlan(p, c);
  }
});

test('a small change of tempo just before the next section still brings the rest of the plan up to date', () => {
  const p = play(example, { countIn: 0, startIndex: 1 });
  p.run(8 * 7 + 5); // three ticks before the chorus
  const before = p.cues.length;
  p.scheduler.tempoScale = 1.02;
  p.run(2);
  assert.equal(p.cues.length, before + 1);
  p.run(10_000);
  followsPlan(p, p.cues[before], 20);
});

const still: CueFrame = {
  tick: 0,
  bar: 1,
  countIn: false,
  sectionIndex: 0,
  barInSection: 1,
  cuedIndex: null,
  hold: false,
  bpm: 120,
  meter: parseMeter('4/4'),
};

test('the plan skips empty sections and counts them to the part before', () => {
  const track: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'intro', bars: 1 },
      { kind: 'verse', n: 1, bars: 4 },
      { kind: 'empty', bars: 1, meter: '2/4' },
      { kind: 'chorus', bars: 4, meter: '3/4' },
      { kind: 'outro', bars: 1 },
      { kind: 'empty', bars: 2 },
    ],
  };
  const verse = { kind: 'verse', n: 1, index: 1 };
  assert.deepEqual(sectionsAhead(track, still, 1, 0), {
    now: { kind: 'intro', index: 0 },
    next: { ...verse, inMs: 2000 },
    ahead: [
      { kind: 'chorus', index: 3, inMs: 11_000 },
      { kind: 'outro', index: 4, inMs: 17_000 },
    ],
  });
  // twice as fast
  const fast = sectionsAhead(track, { ...still, bpm: 240 }, 2, 0);
  assert.deepEqual(
    [fast.next!, ...fast.ahead!].map((s) => s.inMs),
    [1000, 5500, 8500],
  );
  // a jump to an empty section: the first real one after it is next
  const jump = sectionsAhead(track, { ...still, cuedIndex: 2 }, 1, 3);
  assert.deepEqual([jump.next?.index, jump.next?.inMs], [3, 5000]);
  assert.deepEqual(jump.ahead, [{ kind: 'outro', index: 4, inMs: 11_000 }]);
  // in the endless click nothing follows, not even during the count-in
  const counting = sectionsAhead(track, { ...still, hold: true, countIn: true, bar: 0 }, 1, 0);
  assert.deepEqual(counting, { next: { kind: 'intro', index: 0, inMs: 2000 } });
});

test('the plan has 64 sections at most, none a day away, and the largest cue stays below 8 KB', () => {
  const long = (bars: number): Track => ({
    bpm: 30,
    meter: '4/4',
    // each name once: all of them are sent
    sections: Array.from({ length: 100 }, (_, i) => ({
      kind: i ? 'instrumental' : 'interlude',
      n: (i % 99) + 1,
      bars,
    })),
  });
  const cue = new CueTracker().step({
    frame: { ...still, bpm: 30 },
    songs: [{ ...songOf(long(150)), songId: Number.MAX_SAFE_INTEGER, arrangementId: Number.MAX_SAFE_INTEGER }],
    index: 0,
    queued: null,
    tempoScale: 1,
    at: 0,
  })!;
  assert.equal(cue.ahead?.length, 64);
  assert.equal(cue.sections?.length, 100);
  assert.deepEqual(checkPageCue(cue), cue);
  const bytes = JSON.stringify(cue).length;
  assert.ok(bytes < 8192, `${bytes} bytes`);
  const slow = sectionsAhead(long(999), { ...still, bpm: 30 }, 1, 0);
  assert.equal(slow.ahead?.length, 9); // of 7992 s each
});
