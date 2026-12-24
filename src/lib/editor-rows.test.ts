import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySectionEdit, rowsFromSections, rowsToTrack, trackToRows, type Row } from './editor-rows';
import { normalizeTrack, setSectionValues, type Track } from './track';

const example: Track = {
  bpm: 72,
  meter: '4/4',
  sections: [
    { kind: 'intro', bars: 4 },
    { kind: 'verse', n: 1, bars: 8, lyrics: 'Erste Zeile' },
    { kind: 'chorus', bars: 8, meter: '3/4', bpm: 96 },
    { kind: 'bridge', bars: 8, ramp: { bars: 2 } },
    { kind: 'chorus', bars: 16, meter: '3/4', bpm: 104 },
    { kind: 'outro', bars: 4, ramp: { bars: 2, to: 56 } },
  ],
};

test('a loaded track survives the editor unchanged: rows carry own time, tempo and gradual changes', () => {
  const rows = trackToRows(example);
  assert.deepEqual(rowsToTrack(72, '4/4', rows), example);
  // and a saved round trip through the server's validation
  assert.deepEqual(normalizeTrack(JSON.parse(JSON.stringify(rowsToTrack(72, '4/4', rows)))), example);
});

test("the editor's confidence never reaches the track, and no empty keys are added", () => {
  const rows: Row[] = [
    { kind: 'intro', bars: 4, confidence: 'measured' },
    { kind: 'chorus', bars: 8, confidence: 'recorded', meter: '3/4' },
  ];
  const tr = rowsToTrack(72, '4/4', rows);
  assert.equal('confidence' in tr.sections[0], false);
  assert.equal('meter' in tr.sections[0], false);
  assert.equal('bpm' in tr.sections[0], false);
  assert.equal('ramp' in tr.sections[0], false);
  assert.equal(tr.sections[1].meter, '3/4');
});

test("the track from the rows is minimal: a value equal to the song's is dropped when the song changes", () => {
  const rows = trackToRows(example);
  const t96 = rowsToTrack(96, '4/4', rows); // the song tempo is now the refrain's
  assert.equal(t96.sections[2].bpm, undefined);
  assert.equal(t96.sections[2].meter, '3/4');
  assert.equal(t96.sections[4].bpm, 104);
  assert.equal(rowsToTrack(72, '3/4', rows).sections[2].meter, undefined, 'a song in 3/4: the refrain follows it');
  assert.equal(rows[2].meter, '3/4', 'the rows themselves are not changed');
});

test("a sheet edit changes only the sections it edits; a value hidden by the song's tempo survives it", () => {
  const rows = trackToRows(example);
  const at96 = rowsToTrack(96, '4/4', rows); // the song now plays at the refrain's tempo
  assert.equal(at96.sections[2].bpm, undefined);
  const next = applySectionEdit(rows, at96, setSectionValues(at96, 0, { bpm: 80 }));
  assert.equal(next[0].bpm, 80);
  assert.equal(next[2].bpm, 96, 'the refrain keeps its 96 while it is hidden');
  assert.equal(rowsToTrack(72, '4/4', next).sections[2].bpm, 96, 'and it is back with the song at 72 again');
  const cleared = applySectionEdit(
    next,
    rowsToTrack(96, '4/4', next),
    setSectionValues(rowsToTrack(96, '4/4', next), 2, { bpm: null }),
  );
  assert.equal(
    cleared[2].bpm,
    96,
    'clearing a value that is already hidden changes nothing (the plate already said "as the song")',
  );
});

test("an edit of the sections keeps each row's confidence", () => {
  const rows: Row[] = trackToRows(example).map((r, i) => (i === 1 ? { ...r, confidence: 'guessed' } : r));
  const next = rowsFromSections(rows, setSectionValues(rowsToTrack(72, '4/4', rows), 1, { bpm: 80 }));
  assert.equal(next[1].confidence, 'guessed');
  assert.equal(next[1].bpm, 80);
  assert.equal(next[1].lyrics, 'Erste Zeile');
  assert.equal(next[2].bpm, 96);
  assert.equal(next[0].confidence, undefined);
});
