import assert from 'node:assert/strict';
import { test } from 'node:test';
import { example } from './test-tracks';
import {
  normalizeTrack,
  hasSectionChanges,
  durationSeconds,
  scaleTempo,
  tempoPairs,
  minimizeTrack,
  sectionRamp,
} from './index';

export const ok = { bpm: 120, meter: '4/4', sections: [{ kind: 'verse', n: 1, bars: 8 }] };

test('normalizeTrack accepts a valid track and rounds the tempo to two decimals', () => {
  assert.deepEqual(normalizeTrack({ ...ok, bpm: 72.456 }), {
    bpm: 72.46,
    meter: '4/4',
    sections: [{ kind: 'verse', n: 1, bars: 8 }],
  });
});

test('normalizeTrack accepts a track without sections (tempo and meter only: the song plays as a plain click)', () => {
  assert.deepEqual(normalizeTrack({ bpm: 190, meter: '6/8', sections: [] }), { bpm: 190, meter: '6/8', sections: [] });
});

test('normalizeTrack bounds the tempo to 30–300 BPM', () => {
  for (const bpm of [29.9, 301, 0, -5, NaN, 'fast', undefined])
    assert.throws(() => normalizeTrack({ ...ok, bpm }), /BPM/, String(bpm));
  assert.equal(normalizeTrack({ ...ok, bpm: 30 }).bpm, 30);
  assert.equal(normalizeTrack({ ...ok, bpm: 300 }).bpm, 300);
});

test('normalizeTrack accepts only the known meters and section kinds', () => {
  assert.throws(() => normalizeTrack({ ...ok, meter: '7/8' }), /time signature/);
  assert.throws(() => normalizeTrack({ ...ok, sections: [{ kind: 'solo', bars: 4 }] }), /Unknown section/);
  assert.throws(() => normalizeTrack(null), /object/);
});

test('normalizeTrack bounds bars to whole numbers from 1 to 999', () => {
  for (const bars of [0, -1, 1000, 2.5, NaN, 'many'])
    assert.throws(() => normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars }] }), /Bars/, String(bars));
  assert.equal(normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 999 }] }).sections[0].bars, 999);
  assert.equal(normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 1 }] }).sections[0].bars, 1);
});

test('normalizeTrack allows at most 100 sections', () => {
  const many = (n: number) => ({ ...ok, sections: Array.from({ length: n }, () => ({ kind: 'verse', bars: 2 })) });
  assert.equal(normalizeTrack(many(100)).sections.length, 100);
  assert.throws(() => normalizeTrack(many(101)), /max\. 100/);
});

test('normalizeTrack keeps section numbers 1–99 only and truncates lyrics to 4000 characters', () => {
  const sec = (extra: object) =>
    normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 4, ...extra }] }).sections[0];
  assert.equal(sec({ n: 3 }).n, 3);
  for (const n of [0, -1, 100, 1.5, 'x']) assert.equal(sec({ n }).n, undefined, String(n));
  assert.equal(sec({ lyrics: 'x'.repeat(5000) }).lyrics?.length, 4000);
  assert.equal(sec({ lyrics: '   ' }).lyrics, undefined);
});

test('tracks without the new fields: normalizeTrack returns them unchanged and nothing counts as a change', () => {
  // in the key order normalizeTrack has always written
  const old = {
    bpm: 72.5,
    meter: '6/8',
    sections: [
      { kind: 'intro', bars: 4 },
      { kind: 'verse', bars: 8, n: 1, lyrics: 'a\nb' },
    ],
  };
  assert.equal(JSON.stringify(normalizeTrack(old)), JSON.stringify(old));
  assert.equal(
    JSON.stringify(normalizeTrack(JSON.parse(JSON.stringify(normalizeTrack(old))))),
    JSON.stringify(old),
    'read back as saved',
  );
  const t = normalizeTrack(old);
  assert.equal(hasSectionChanges(t), false);
  assert.equal(durationSeconds(t), 12 * 6 * (60 / 72.5));
  assert.deepEqual(scaleTempo(t, 80), { ...t, bpm: 80 }, 'a tempo changed on the stage only replaces the song tempo');
  assert.deepEqual(tempoPairs(t), [{ meter: '6/8', bpm: 72.5, song: true }]);
});

test('normalizeTrack keeps own values only where they differ from what the section would inherit', () => {
  const t = normalizeTrack({
    bpm: 72,
    meter: '4/4',
    sections: [
      { kind: 'verse', bars: 4, meter: '4/4', bpm: 72 },
      { kind: 'chorus', bars: 4, meter: '6/8', bpm: 144 },
      { kind: 'bridge', bars: 4, meter: '6/8', bpm: 144.001 },
      { kind: 'verse', bars: 4, bpm: 72.004 },
      { kind: 'tag', bars: 4, meter: '3/4', bpm: 96.456 },
      { kind: 'outro', bars: 4, meter: null, bpm: null, ramp: null },
    ],
  });
  assert.deepEqual(t.sections, [
    { kind: 'verse', bars: 4 },
    { kind: 'chorus', bars: 4, meter: '6/8' },
    { kind: 'bridge', bars: 4, meter: '6/8' },
    { kind: 'verse', bars: 4 },
    { kind: 'tag', bars: 4, meter: '3/4', bpm: 96.46 },
    { kind: 'outro', bars: 4 },
  ]);
  assert.deepEqual(normalizeTrack(example), example, 'the example is minimal already');
});

test('normalizeTrack caps ramps, keeps ramp.to on the last section only and drops ramps that change nothing', () => {
  const sec = (sections: object[]) => normalizeTrack({ bpm: 72, meter: '4/4', sections }).sections;
  // capped at the section's length (to an allowed length that fits)
  assert.deepEqual(
    sec([
      { kind: 'verse', bars: 3, ramp: { bars: 4 } },
      { kind: 'chorus', bars: 4, bpm: 100 },
    ])[0].ramp,
    { bars: 2 },
  );
  assert.deepEqual(
    sec([
      { kind: 'verse', bars: 1, ramp: { bars: 2 } },
      { kind: 'chorus', bars: 4, bpm: 100 },
    ])[0].ramp,
    { bars: 1 },
  );
  assert.deepEqual(sec([{ kind: 'outro', bars: 2, ramp: { bars: 4, to: 56 } }])[0].ramp, { bars: 2, to: 56 });
  // a ramp with an end tempo is the slow-down at the end of the song: on any other section it is dropped, it does
  // not become a change toward the next section (a slow-down must never turn into "schneller werden" by moving a row)
  assert.equal(
    sec([
      { kind: 'verse', bars: 4, ramp: { bars: 2, to: 50 } },
      { kind: 'chorus', bars: 4, bpm: 100 },
    ])[0].ramp,
    undefined,
  );
  // a ramp without an end tempo on a middle section still heads for the next section
  assert.deepEqual(
    sec([
      { kind: 'verse', bars: 4, ramp: { bars: 2 } },
      { kind: 'chorus', bars: 4, bpm: 100 },
    ])[0].ramp,
    { bars: 2 },
  );
  // nothing to change: no target on the last section, the next section in the same tempo, an end tempo equal to the
  // section's
  assert.equal(sec([{ kind: 'outro', bars: 4, ramp: { bars: 2 } }])[0].ramp, undefined);
  assert.equal(
    sec([
      { kind: 'verse', bars: 4, ramp: { bars: 2 } },
      { kind: 'chorus', bars: 4 },
    ])[0].ramp,
    undefined,
  );
  assert.equal(sec([{ kind: 'outro', bars: 4, ramp: { bars: 2, to: 72 } }])[0].ramp, undefined);
  // a section added after the old last one: the end slow-down goes with it, whatever the new section's tempo
  const added = minimizeTrack({ ...example, sections: [...example.sections, { kind: 'tag', bars: 2, bpm: 60 }] });
  assert.equal(added.sections[7].ramp, undefined);
  assert.equal(sectionRamp(added, 7), null);
  // the last section moved up (the example's Outro, slowing to 56, in front of the Refrain at 104): no ramp at all
  const moved = minimizeTrack({
    ...example,
    sections: [...example.sections.slice(0, 6), example.sections[7], example.sections[6]],
  });
  assert.equal(moved.sections[6].kind, 'outro');
  assert.equal(moved.sections[6].ramp, undefined);
  assert.equal(sectionRamp(moved, 6), null);
});

test('normalizeTrack rejects bad own values like the existing fields', () => {
  const one = (extra: object) => normalizeTrack({ ...ok, sections: [{ kind: 'verse', bars: 4, ...extra }] });
  assert.throws(() => one({ meter: '7/8' }), /time signature/);
  assert.throws(() => one({ meter: 44 }), /time signature/);
  for (const bpm of [29, 301, 0, 'fast', true, NaN]) assert.throws(() => one({ bpm }), /BPM/, String(bpm));
  for (const r of [{ bars: 3 }, { bars: 0 }, { bars: '2' }, {}, 'slow', 2])
    assert.throws(() => one({ ramp: r }), /gradual/, JSON.stringify(r));
  assert.throws(() => one({ ramp: { bars: 2, to: 20 } }), /BPM/);
  assert.equal(one({ bpm: '96' }).sections[0].bpm, 96, 'a number as text is read like the song tempo');
});
