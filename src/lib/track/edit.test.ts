import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plain, example } from './test-tracks';
import {
  setSectionValues,
  proposedEndTempo,
  setSectionRamp,
  type Track,
  sameKindSections,
  applyToSameKind,
  scaleTempo,
  sectionBpm,
  sectionRamp,
  songBpmForSection,
} from './index';

test("setting and clearing a section's own values applies the minimising rules", () => {
  const a = setSectionValues(plain, 2, { meter: '3/4', bpm: 96 });
  assert.deepEqual(a.sections[2], { kind: 'chorus', bars: 8, meter: '3/4', bpm: 96 });
  // into the other family: the own tempo keeps its 8th-note speed
  assert.deepEqual(setSectionValues(a, 2, { meter: '6/8' }).sections[2], {
    kind: 'chorus',
    bars: 8,
    meter: '6/8',
    bpm: 192,
  });
  assert.deepEqual(
    setSectionValues(plain, 1, { bpm: 72 }).sections[1],
    plain.sections[1],
    'equal to the song: not stored',
  );
  assert.deepEqual(setSectionValues(a, 2, { meter: null, bpm: null }), plain, 'back to the song');
  assert.equal(setSectionValues(plain, 1, { bpm: 500 }).sections[1].bpm, 300);
  assert.deepEqual(plain.sections[2], { kind: 'chorus', bars: 8 }, 'the input is not changed');
});

test('setting and clearing a gradual change; the end tempo is proposed at 80 %', () => {
  assert.equal(proposedEndTempo(plain), 58);
  const end = setSectionRamp(plain, 2, { bars: 2 });
  assert.deepEqual(end.sections[2].ramp, { bars: 2, to: 58 });
  assert.deepEqual(setSectionRamp(end, 2, { bars: 4 }).sections[2].ramp, { bars: 4, to: 58 }, 'the end tempo is kept');
  assert.deepEqual(setSectionRamp(end, 2, { bars: 1, to: 56 }).sections[2].ramp, { bars: 1, to: 56 });
  assert.deepEqual(setSectionRamp(end, 2, null), plain);
  assert.equal(
    setSectionRamp(plain, 0, { bars: 2 }).sections[0].ramp,
    undefined,
    'towards the same tempo: nothing to keep',
  );
  assert.deepEqual(
    setSectionRamp(example, 3, { bars: 4 }).sections[3].ramp,
    { bars: 4 },
    'towards the next chorus at 96',
  );
});

test('"also for the other sections of this kind" fills only those that still follow the song', () => {
  const t = setSectionValues(plain, 2, { meter: '3/4', bpm: 96 });
  const more: Track = {
    ...t,
    sections: [
      ...t.sections,
      { kind: 'verse', n: 2, bars: 8 },
      { kind: 'chorus', bars: 8 },
      { kind: 'chorus', bars: 16, meter: '3/4', bpm: 104 },
    ],
  };
  assert.deepEqual(sameKindSections(more, 2), { targets: [4], kept: [5] });
  const applied = applyToSameKind(more, 2);
  assert.deepEqual(applied.sections[4], { kind: 'chorus', bars: 8, meter: '3/4', bpm: 96 });
  assert.deepEqual(applied.sections[5], more.sections[5]);
  assert.deepEqual(applyToSameKind(plain, 2), plain, 'a section without own values copies nothing');
});

test('a tempo changed on the stage scales every own tempo and the end tempo by the same factor', () => {
  const s = scaleTempo(example, 90); // 72 → 90: x 1.25
  assert.equal(s.bpm, 90);
  assert.deepEqual(
    [2, 4, 6].map((i) => sectionBpm(s, i)),
    [120, 120, 130],
  );
  assert.equal(sectionRamp(s, 7)?.to, 70);
  assert.equal(sectionBpm(s, 3), 90, 'sections that follow the song follow the new tempo');
  assert.equal(scaleTempo(example, 290).sections[6].bpm, 300, 'within the tempo limits');
});

test('a tempo typed on the stage for a section becomes the song tempo that plays that section at it', () => {
  assert.equal(songBpmForSection(example, 2, 120), 90); // the refrain at 96 → 120: song 72 → 90
  assert.equal(sectionBpm(scaleTempo(example, songBpmForSection(example, 2, 120)), 2), 120);
  assert.equal(songBpmForSection(example, 1, 80), 80); // a section that follows the song
  const eight: Track = {
    bpm: 72,
    meter: '4/4',
    sections: [
      { kind: 'intro', bars: 4 },
      { kind: 'verse', bars: 8, meter: '6/8' },
    ],
  };
  assert.equal(songBpmForSection(eight, 1, 160), 80, '160 8ths in 6/8 = 80 quarters in the song');
});
