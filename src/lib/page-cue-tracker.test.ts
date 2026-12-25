import assert from 'node:assert/strict';
import { test } from 'node:test';
import { harness, schedulerOf } from './audio/engine-harness';
import type { PlayOptions, QueuedFrame } from './audio/types';
import { appConfig } from './app-config';
import { cueSections, type PageCue } from './page-cue';
import { CueTracker, type CueSong } from './page-cue-tracker';
import type { Track } from './track';
import { example } from './track/test-tracks';

const songOf = (track: Track | null, songId = 1): CueSong => ({ songId, arrangementId: 10, position: songId, track });

/** Plays through the real scheduler, and passes every frame to the tracker as the stage does. */
function play(track: Track, opts: Partial<PlayOptions> = {}, scale = 1) {
  const h = harness({ track, ...opts });
  const scheduler = schedulerOf(h.engine);
  scheduler.load({ ...scheduler.opts!, ...opts, track });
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

const close = (a: number, b: number, within: number) => assert.ok(Math.abs(a - b) <= within, `${a} is not near ${b}`);

/** 6/8 at 190 eighths a minute, a chorus in 9/8 with a tempo of its own, and back. */
const compound: Track = {
  bpm: 190,
  meter: '6/8',
  sections: [
    { kind: 'verse', n: 1, bars: 8 },
    { kind: 'chorus', bars: 4, meter: '9/8', bpm: 210 },
    { kind: 'outro', bars: 4 },
  ],
};

test('every section is cued with the time it really starts, tempo changes and gradual changes included', () => {
  for (const track of [example, compound]) {
    for (const scale of [1, 1.2]) {
      const p = play(track, { countIn: 2 }, scale);
      p.run(10_000);
      assert.equal(p.starts.length, track.sections.length);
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
  }
});

test('an empty section at the very start, after a count-in: nothing sounds, the verse comes after it', () => {
  const track: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'empty', bars: 2 },
      { kind: 'verse', n: 1, bars: 4 },
    ],
  };
  const p = play(track, { countIn: 1 });
  p.run(3 * 8);
  assert.equal(p.cues[0].cue.next?.inMs, 6000); // one bar of count-in, two empty ones, 2 s each
  assert.ok(p.cues.length > 1 && p.cues.every((c) => !c.cue.now && c.cue.next?.index === 1));
  p.run(1);
  assert.equal(p.cues.at(-1)!.cue.now?.index, 1);
  close(p.cues.at(-1)!.at, p.starts.find((s) => s.index === 1)!.at, 1);
});

test('the first cue has the sections and the start; the numbers count up', () => {
  const p = play(example, { countIn: 1 });
  p.run(400);
  const [first] = p.cues.map((c) => c.cue);
  assert.equal(first.start, true);
  assert.deepEqual(first.sections, cueSections(example));
  assert.equal(first.now, undefined);
  assert.equal(first.next?.kind, 'intro');
  assert.ok(p.cues.every((c) => c.cue.play === first.play));
  assert.deepEqual(
    p.cues.map((c) => c.cue.seq),
    p.cues.map((_, i) => i + 1),
  );
});

test('everything is said again every few seconds, the names of the sections with it', () => {
  const { repeatMs } = appConfig.pageCues;
  const p = play(example, { countIn: 0, startIndex: 1, hold: true });
  p.run(8 * 12); // 40 s
  assert.equal(p.cues.length, 4);
  assert.ok(p.cues.every((c) => c.cue.start && c.cue.sections?.length && c.cue.now?.index === 1 && !c.cue.next));
  // never silent for much longer, and not named more often, whatever else there is to say
  const song = play(example, { countIn: 2 });
  song.run(10_000);
  const gaps = (list: { at: number }[]) => list.slice(1).map((c, i) => c.at - list[i].at);
  assert.ok(Math.max(...gaps(song.cues)) < repeatMs + 1000);
  assert.ok(Math.min(...gaps(song.cues.filter((c) => c.cue.start))) >= repeatMs);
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

test('a jump to the section that follows anyway comes when the section is over, or sooner', () => {
  const p = play(example, { countIn: 0, startIndex: 1 });
  p.run(8 * 2 + 3);
  p.h.engine.jumpTo(2);
  p.run(8 * 3);
  const landed = p.starts.find((s) => s.index === 2)!;
  const cue = p.cues.find((c) => c.at > p.starts[0].at + 5000 && c.cue.next?.index === 2)!;
  close(cue.at + cue.cue.next!.inMs, landed.at, 2);
});

test('a jump that is cancelled again: back to what comes by itself', () => {
  const p = play(example, { countIn: 0, startIndex: 3 });
  p.run(8 * 2 + 2);
  p.h.engine.jumpTo(1);
  p.run(2);
  assert.equal(p.cues.at(-1)!.cue.next?.index, 1);
  p.h.engine.jumpTo(1);
  p.run(2);
  const { at, cue } = p.cues.at(-1)!;
  assert.equal(cue.next?.index, 4);
  p.run(8 * 8);
  close(at + cue.next!.inMs, p.starts.find((s) => s.index === 4)!.at, 2);
});

test('a jump onto an empty section: the one after it is cued, for when it sounds', () => {
  const track: Track = {
    bpm: 120,
    meter: '4/4',
    sections: [
      { kind: 'verse', n: 1, bars: 4 },
      { kind: 'empty', bars: 1 },
      { kind: 'chorus', bars: 8 },
    ],
  };
  const p = play(track, { countIn: 0, startIndex: 2 });
  p.run(8 + 3);
  p.h.engine.jumpTo(1);
  p.run(8 * 4);
  const cue = p.cues.find((c) => c.cue.now?.index === 2 && c.cue.next?.index === 2)!;
  const landed = p.starts.filter((s) => s.index === 2).at(-1)!;
  close(cue.at + cue.cue.next!.inMs, landed.at, 2);
});

test('endless click: nothing is known to come, until a section is tapped', () => {
  const p = play(example, { countIn: 0, startIndex: 1, hold: true });
  p.run(8 * 12);
  assert.ok(p.cues.every((c) => c.cue.now?.index === 1 && !c.cue.next));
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

test('cues that are switched on while a song is only queued are about the one that plays', () => {
  const songs = [songOf(example, 1), songOf(example, 2)];
  const base = { songs, tempoScale: 1, at: 0 };
  const t = new CueTracker();
  assert.equal(t.step({ ...base, frame: frameAt(5, 3), index: 0, queued: 1 })!.songId, 1);
  assert.equal(t.step({ ...base, frame: frameAt(0, 0), index: 0, queued: 1 })!.songId, 2);
});

test('stop is sent once; a song without sections only shows itself', () => {
  const t = new CueTracker();
  const base = { songs: [songOf(example, 1), songOf(null, 2)], queued: null, tempoScale: 1, at: 0 };
  t.step({ ...base, frame: frameAt(1, 0), index: 0 });
  assert.equal(t.step({ ...base, frame: null, index: 0 })!.stop, true);
  assert.equal(t.step({ ...base, frame: null, index: 0 }), null);
  const plain = t.step({ ...base, frame: frameAt(1, 0), index: 1 })!;
  assert.deepEqual([plain.start, plain.sections, plain.next], [true, [], undefined]);
  assert.equal(t.step({ ...base, frame: frameAt(2, 0), index: 1 }), null);
  assert.equal(t.stop()?.stop, true); // it led in EventSong all the same
  assert.equal(t.stop(), null);
});
