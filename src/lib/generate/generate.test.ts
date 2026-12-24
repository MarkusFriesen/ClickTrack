import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateTrack } from './generate';

test('a transcript in another language is placed by timing, breaks and repeated choruses', () => {
  // German lyrics, English captions (no shared words). 68 BPM 4/4: one bar = 3.53 s.
  const de = (w: string, n: number) => Array.from({ length: n }, (_, i) => `${w} zeile ${i}`);
  const chorus = de('refrain', 5);
  const lyr = [
    { label: 'Verse 1', lines: de('eins', 8) },
    { label: 'Verse 2', lines: de('zwei', 8) },
    { label: 'Chorus', lines: chorus },
    { label: 'Verse 3', lines: de('drei', 8) },
    { label: 'Chorus', lines: chorus },
    { label: 'Verse 4', lines: [...de('vier', 6), '|: vier a', 'vier b :|'] },
    { label: 'Chorus', lines: chorus },
  ];
  const v = (t: number, w: string) =>
    [0, 7, 15, 22].map((d, i) => ({ time: t + d, text: `${w}${i} ${w}x${i} ${w}y${i} ${w}z${i}` }));
  const c = (t: number) =>
    [
      'to our god be the glory',
      'praise he alone the name above all',
      'names i will boast only in the lord',
      'my god for i know his glory is my',
    ].map((text, i) => ({ time: t + i * 8, text }));
  const cues = [
    { time: 3, text: '[Music]' },
    ...v(17, 'alpha'),
    ...v(49, 'bravo'),
    ...c(82),
    { time: 111, text: '[Music]' },
    ...v(114, 'charlie'),
    ...c(144),
    { time: 174, text: '[Music]' },
    { time: 186, text: '[Music]' },
    ...v(199, 'delta'),
    ...c(233),
    ...c(266),
    { time: 302, text: '[Music]' },
  ];
  const r = generateTrack({ blocks: lyr, bpm: 68, meter: '4/4', cues });
  assert.ok(r.warnings.includes('timingOnly'));
  assert.ok(r.warnings.includes('extraRepeat'));
  assert.deepEqual(
    r.sections.map((s) => [s.kind, s.n ?? null, s.bars]),
    [
      ['intro', null, 4],
      ['verse', 1, 9],
      ['verse', 2, 9],
      ['chorus', null, 9],
      ['verse', 3, 9],
      ['chorus', null, 8],
      ['interlude', null, 8],
      ['verse', 4, 9],
      ['chorus', null, 10],
      ['chorus', null, 10],
    ],
  );
  assert.ok(
    r.sections.every((s) => s.confidence !== 'measured'),
    'timing alone never counts as measured',
  );
});

// 225 BPM in 6/8 (8th notes): one bar = 6 x 0.267 s = 1.6 s. Every sung line lasts 4 bars here.
const BAR = 1.6;

const WORDS = ['morning light', 'river wide', 'open door', 'silent hill', 'golden field', 'quiet harbour'];

const lines = (word: string, n: number) => WORDS.slice(0, n).map((w) => `${word} ${w} again`);

const blocks = [
  { label: 'Verse 1', lines: lines('alpha', 6) },
  { label: 'Chorus', lines: lines('bravo', 6) },
  { label: 'Verse 2', lines: lines('charlie', 3) },
  { label: 'Chorus', lines: lines('bravo', 6) },
];

/** One caption per sung line, starting at `bar`. */
const sung = (block: { lines: string[] }, bar: number, jitter = 0) =>
  block.lines.map((text, i) => ({ time: (bar + i * 4) * BAR + jitter, text }));

test('transcript timing gives measured bar counts and an intro', () => {
  const cues = [
    { time: 0, text: '[Music]' },
    ...sung(blocks[0], 12, -0.4), // pickup just before the bar line
    ...sung(blocks[1], 36),
    ...sung(blocks[2], 60, 0.3),
    ...sung(blocks[3], 72),
  ];
  const r = generateTrack({ blocks, bpm: 225, meter: '6/8', cues, end: 96 * BAR });
  assert.deepEqual(
    r.sections.map((s) => [s.kind, s.n ?? null, s.bars, s.confidence]),
    [
      ['intro', null, 12, 'inferred'],
      ['verse', 1, 24, 'measured'],
      ['chorus', null, 24, 'measured'],
      ['verse', 2, 12, 'measured'],
      ['chorus', null, 24, 'measured'],
    ],
  );
});

test('a chorus heard only once is matched to the right repeat; the gap is split by line count', () => {
  const cues = [
    { time: 0, text: '[Music]' },
    ...sung(blocks[0], 12),
    // loud middle: first chorus and verse 2 not captioned
    ...sung(blocks[3], 72),
  ];
  const r = generateTrack({ blocks, bpm: 225, meter: '6/8', cues, end: 96 * BAR });
  assert.deepEqual(
    r.sections.map((s) => s.bars),
    [12, 24, 24, 12, 24],
  );
  assert.deepEqual(
    r.sections.map((s) => s.confidence),
    ['inferred', 'inferred', 'inferred', 'inferred', 'measured'],
  );
  assert.ok(r.warnings.includes('splitInferred'));
});

test('without a transcript every count is a guess from line counts', () => {
  const r = generateTrack({ blocks, bpm: 225, meter: '6/8', barsPerLine: 4 });
  assert.equal(r.sections[0].kind, 'intro');
  assert.ok(r.sections.every((s) => s.confidence === 'guessed'));
  assert.equal(r.sections[1].bars, 24);
});

test('a gap with fewer bars than sections keeps every section, marks them guessed and warns', () => {
  // 60 BPM in 4/4: one bar = 4 s. Verse 1 is heard at 0 s and the Bridge at 8 s: two bars for three sections.
  const gapBlocks = [
    { label: 'Verse 1', lines: ['alpha morning light again'] },
    { label: 'Chorus', lines: ['bravo open door again'] },
    { label: 'Tag', lines: ['charlie golden field again'] },
    { label: 'Bridge', lines: ['delta quiet harbour again'] },
  ];
  const cues = [
    { time: 0, text: 'alpha morning light again' },
    { time: 8, text: 'delta quiet harbour again' },
  ];
  const r = generateTrack({ blocks: gapBlocks, bpm: 60, meter: '4/4', cues, downbeat: 0, end: 24, barsPerLine: 1 });
  assert.deepEqual(
    r.sections.map((s) => s.kind),
    ['verse', 'chorus', 'tag', 'bridge'],
    'no section is dropped',
  );
  assert.ok(r.warnings.includes('orderMismatch'));
  assert.deepEqual(
    r.sections.slice(0, 3).map((s) => s.confidence),
    ['guessed', 'guessed', 'guessed'],
  );
  assert.deepEqual(
    r.sections.slice(0, 3).map((s) => s.bars),
    [1, 1, 1],
    'the line-count guesses are kept',
  );
});

test('whatever the captions say, no section is dropped and none gets zero or negative bars', () => {
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const kinds = ['Verse 1', 'Chorus', 'Tag', 'Bridge', 'Verse 2', 'Chorus'];
  for (let run = 0; run < 300; run++) {
    const gen = kinds.map((label, k) => ({
      label,
      lines: Array.from({ length: 1 + Math.floor(rnd() * 4) }, (_, l) => `w${k}x${l} sing the line ${k} ${l}`),
    }));
    // random captions: a random subset of first lines, at random times (possibly out of step with the lyric order)
    const cues = gen
      .filter(() => rnd() < 0.6)
      .map((b) => ({ time: Math.floor(rnd() * 120), text: b.lines[0] }))
      .sort((a, b) => a.time - b.time);
    const r = generateTrack({
      blocks: gen,
      bpm: 60 + Math.floor(rnd() * 60),
      meter: '4/4',
      cues,
      barsPerLine: 1 + Math.floor(rnd() * 3),
    });
    assert.ok(r.sections.length >= gen.length, `run ${run}: ${r.sections.length} of ${gen.length} sections`);
    assert.ok(
      r.sections.every((s) => Number.isInteger(s.bars) && s.bars >= 1),
      `run ${run}: a section has no bars`,
    );
  }
});

test('an Intro / Instrumental in the verse order without lyrics gets the intro length, not one bar', () => {
  const withEmpty = [
    { label: 'Intro', lines: [] },
    { label: 'Verse 1', lines: ['alpha morning light again', 'alpha river wide again'] },
    { label: 'Instrumental', lines: [] },
    { label: 'Chorus', lines: ['bravo open door again'] },
  ];
  const r = generateTrack({ blocks: withEmpty, bpm: 120, meter: '4/4' });
  assert.deepEqual(
    r.sections.map((s) => [s.kind, s.bars]),
    [
      ['intro', 4],
      ['verse', 4],
      ['instrumental', 4],
      ['chorus', 2],
    ],
  );
  const custom = generateTrack({ blocks: withEmpty, bpm: 120, meter: '4/4', introBars: 2 });
  assert.deepEqual(
    custom.sections.map((s) => s.bars),
    [2, 4, 2, 2],
  );
});
