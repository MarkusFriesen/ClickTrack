import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countTranscriptLines, generateTrack, MIN_TRANSCRIPT_LINES, parseTranscript, similarity, sungLineCount } from './generate';
import { parseLabel, parseLyricsText, parseSng } from './lyrics';

test('labels map to section kinds (English and German)', () => {
  assert.deepEqual(parseLabel('Verse 2'), { kind: 'verse', n: 2, known: true });
  assert.deepEqual(parseLabel('Strophe 1a'), { kind: 'verse', n: 1, known: true });
  assert.equal(parseLabel('Refrain').kind, 'chorus');
  assert.equal(parseLabel('Pre-Chorus').kind, 'prechorus');
  assert.equal(parseLabel('[Bridge]').kind, 'bridge');
  assert.equal(parseLabel('Zwischenspiel').kind, 'interlude');
  assert.equal(parseLabel('Something').known, false);
});

test('parseSng follows #VerseOrder and keeps repeated sections', () => {
  const sng = ['#LangCount=1', '#Title=X', '#VerseOrder=Verse 1,Chorus,Verse 2,Chorus', '---', 'Verse 1', 'a b c', 'd e f', '--', 'g h i',
    '---', 'Chorus', 'x y z', '---', 'Verse 2', 'k l m'].join('\r\n');
  const blocks = parseSng(sng);
  assert.deepEqual(blocks.map((b) => b.label), ['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
  assert.deepEqual(blocks[0].lines, ['a b c', 'd e f', 'g h i']);
});

test('parseLyricsText drops chord lines and reads headings', () => {
  const blocks = parseLyricsText('[Verse 1]\nG   D/F#  Em\nThe first line here\nSecond line\n\nChorus:\nC  G\nSing it loud');
  assert.deepEqual(blocks.map((b) => [b.label, b.lines.length]), [['Verse 1', 2], ['Chorus', 1]]);
});

test('parseTranscript reads YouTube transcript copy in both layouts', () => {
  assert.deepEqual(parseTranscript('0:00\n[Music]\n0:19\nfirst line\n1:02:03\nlate'), [
    { time: 0, text: '[Music]' }, { time: 19, text: 'first line' }, { time: 3723, text: 'late' },
  ]);
  assert.deepEqual(parseTranscript('0:05 hello there\n0:09 again'), [{ time: 5, text: 'hello there' }, { time: 9, text: 'again' }]);
});

test('parseTranscript reads the panel copy with the spoken time glued to the timestamp and the text', () => {
  assert.deepEqual(parseTranscript('0:033 seconds[Music]\n0:1717 secondsI have seen\n1:031 minute, 3 secondsThorn so in faith\n2:002 minutesnext'), [
    { time: 3, text: '[Music]' }, { time: 17, text: 'I have seen' }, { time: 63, text: 'Thorn so in faith' }, { time: 120, text: 'next' },
  ]);
  // spoken time on a line of its own, and German
  assert.deepEqual(parseTranscript('0:19\n19 seconds\nfirst line\n1:05\n1 Minute, 5 Sekunden\nzweite Zeile'), [
    { time: 19, text: 'first line' }, { time: 65, text: 'zweite Zeile' },
  ]);
  // German panel, spoken time on its own line, plural minutes (not cut after "Minute") and full minutes
  assert.deepEqual(parseTranscript('1:03\n1 Minute, 3 Sekunden\neins\n2:03\n2 Minuten, 3 Sekunden\nzwei\n3:00\n3 Minuten\ndrei\n0:01\n1 Sekunde\nvier'), [
    { time: 1, text: 'vier' }, { time: 63, text: 'eins' }, { time: 123, text: 'zwei' }, { time: 180, text: 'drei' },
  ]);
  assert.deepEqual(parseTranscript('1:02:03\n1 Stunde, 2 Minuten, 3 Sekunden\nspät\n0:2323 Sekundenglued'), [
    { time: 23, text: 'glued' }, { time: 3723, text: 'spät' },
  ]);
  // another panel language: a line of only the timestamp's numbers and a few words is the spoken time
  assert.deepEqual(parseTranscript('1:03\n1 minute et 3 secondes\nla ligne\n0:03\n3 little birds sing'), [
    { time: 3, text: '3 little birds sing' }, { time: 63, text: 'la ligne' },
  ]);
  // a line that starts with a number is not mistaken for the spoken time
  assert.deepEqual(parseTranscript('0:5353 seconds10,000 reasons\n1:00 10 thousand'), [
    { time: 53, text: '10,000 reasons' }, { time: 60, text: '10 thousand' },
  ]);
});

test('sungLineCount counts lines inside |: … :| twice', () => {
  assert.equal(sungLineCount(['a', 'b', '|: c', 'd :|']), 6);
  assert.equal(sungLineCount(['a', '|: b :|']), 3);
});

test('a transcript in another language is placed by timing, breaks and repeated choruses', () => {
  // German lyrics, English captions (no shared words). 68 BPM 4/4: one bar = 3.53 s.
  const de = (w: string, n: number) => Array.from({ length: n }, (_, i) => `${w} zeile ${i}`);
  const chorus = de('refrain', 5);
  const lyr = [
    { label: 'Verse 1', lines: de('eins', 8) }, { label: 'Verse 2', lines: de('zwei', 8) }, { label: 'Chorus', lines: chorus },
    { label: 'Verse 3', lines: de('drei', 8) }, { label: 'Chorus', lines: chorus },
    { label: 'Verse 4', lines: [...de('vier', 6), '|: vier a', 'vier b :|'] }, { label: 'Chorus', lines: chorus },
  ];
  const v = (t: number, w: string) => [0, 7, 15, 22].map((d, i) => ({ time: t + d, text: `${w}${i} ${w}x${i} ${w}y${i} ${w}z${i}` }));
  const c = (t: number) => ['to our god be the glory', 'praise he alone the name above all', 'names i will boast only in the lord', 'my god for i know his glory is my'].map((text, i) => ({ time: t + i * 8, text }));
  const cues = [
    { time: 3, text: '[Music]' }, ...v(17, 'alpha'), ...v(49, 'bravo'), ...c(82), { time: 111, text: '[Music]' }, ...v(114, 'charlie'), ...c(144),
    { time: 174, text: '[Music]' }, { time: 186, text: '[Music]' }, ...v(199, 'delta'), ...c(233), ...c(266), { time: 302, text: '[Music]' },
  ];
  const r = generateTrack({ blocks: lyr, bpm: 68, meter: '4/4', cues });
  assert.ok(r.warnings.includes('timingOnly'));
  assert.ok(r.warnings.includes('extraRepeat'));
  assert.deepEqual(r.sections.map((s) => [s.kind, s.n ?? null, s.bars]), [
    ['intro', null, 4], ['verse', 1, 9], ['verse', 2, 9], ['chorus', null, 9], ['verse', 3, 9], ['chorus', null, 8],
    ['interlude', null, 8], ['verse', 4, 9], ['chorus', null, 10], ['chorus', null, 10],
  ]);
  assert.ok(r.sections.every((s) => s.confidence !== 'measured'), 'timing alone never counts as measured');
});

test('similarity matches lyric starts despite caption noise', () => {
  assert.ok(similarity('the lord is my shepherd i', 'The Lord is my shepherd, I shall not want') >= 0.6);
  assert.ok(similarity('something else entirely', 'The Lord is my shepherd') < 0.6);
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
const sung = (block: { lines: string[] }, bar: number, jitter = 0) => block.lines.map((text, i) => ({ time: (bar + i * 4) * BAR + jitter, text }));

test('transcript timing gives measured bar counts and an intro', () => {
  const cues = [
    { time: 0, text: '[Music]' },
    ...sung(blocks[0], 12, -0.4), // pickup just before the bar line
    ...sung(blocks[1], 36),
    ...sung(blocks[2], 60, 0.3),
    ...sung(blocks[3], 72),
  ];
  const r = generateTrack({ blocks, bpm: 225, meter: '6/8', cues, end: 96 * BAR });
  assert.deepEqual(r.sections.map((s) => [s.kind, s.n ?? null, s.bars, s.confidence]), [
    ['intro', null, 12, 'inferred'],
    ['verse', 1, 24, 'measured'],
    ['chorus', null, 24, 'measured'],
    ['verse', 2, 12, 'measured'],
    ['chorus', null, 24, 'measured'],
  ]);
});

test('a chorus heard only once is matched to the right repeat; the gap is split by line count', () => {
  const cues = [
    { time: 0, text: '[Music]' },
    ...sung(blocks[0], 12),
    // loud middle: first chorus and verse 2 not captioned
    ...sung(blocks[3], 72),
  ];
  const r = generateTrack({ blocks, bpm: 225, meter: '6/8', cues, end: 96 * BAR });
  assert.deepEqual(r.sections.map((s) => s.bars), [12, 24, 24, 12, 24]);
  assert.deepEqual(r.sections.map((s) => s.confidence), ['inferred', 'inferred', 'inferred', 'inferred', 'measured']);
  assert.ok(r.warnings.includes('splitInferred'));
});

test('without a transcript every count is a guess from line counts', () => {
  const r = generateTrack({ blocks, bpm: 225, meter: '6/8', barsPerLine: 4 });
  assert.equal(r.sections[0].kind, 'intro');
  assert.ok(r.sections.every((s) => s.confidence === 'guessed'));
  assert.equal(r.sections[1].bars, 24);
});

// ---- gaps with fewer bars than sections (Q4) -------------------------------------------

test('a gap with fewer bars than sections keeps every section, marks them guessed and warns', () => {
  // 60 BPM in 4/4: one bar = 4 s. Verse 1 is heard at 0 s and the Bridge at 8 s: two bars for three sections.
  const gapBlocks = [
    { label: 'Verse 1', lines: ['alpha morning light again'] },
    { label: 'Chorus', lines: ['bravo open door again'] },
    { label: 'Tag', lines: ['charlie golden field again'] },
    { label: 'Bridge', lines: ['delta quiet harbour again'] },
  ];
  const cues = [{ time: 0, text: 'alpha morning light again' }, { time: 8, text: 'delta quiet harbour again' }];
  const r = generateTrack({ blocks: gapBlocks, bpm: 60, meter: '4/4', cues, downbeat: 0, end: 24, barsPerLine: 1 });
  assert.deepEqual(r.sections.map((s) => s.kind), ['verse', 'chorus', 'tag', 'bridge'], 'no section is dropped');
  assert.ok(r.warnings.includes('orderMismatch'));
  assert.deepEqual(r.sections.slice(0, 3).map((s) => s.confidence), ['guessed', 'guessed', 'guessed']);
  assert.deepEqual(r.sections.slice(0, 3).map((s) => s.bars), [1, 1, 1], 'the line-count guesses are kept');
});

test('whatever the captions say, no section is dropped and none gets zero or negative bars', () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const kinds = ['Verse 1', 'Chorus', 'Tag', 'Bridge', 'Verse 2', 'Chorus'];
  for (let run = 0; run < 300; run++) {
    const gen = kinds.map((label, k) => ({ label, lines: Array.from({ length: 1 + Math.floor(rnd() * 4) }, (_, l) => `w${k}x${l} sing the line ${k} ${l}`) }));
    // random captions: a random subset of first lines, at random times (possibly out of step with the lyric order)
    const cues = gen.filter(() => rnd() < 0.6).map((b) => ({ time: Math.floor(rnd() * 120), text: b.lines[0] })).sort((a, b) => a.time - b.time);
    const r = generateTrack({ blocks: gen, bpm: 60 + Math.floor(rnd() * 60), meter: '4/4', cues, barsPerLine: 1 + Math.floor(rnd() * 3) });
    assert.ok(r.sections.length >= gen.length, `run ${run}: ${r.sections.length} of ${gen.length} sections`);
    assert.ok(r.sections.every((s) => Number.isInteger(s.bars) && s.bars >= 1), `run ${run}: a section has no bars`);
  }
});

// ---- labelled sections without lyric lines (Q7) ---------------------------------------

test('an Intro / Instrumental in the verse order without lyrics gets the intro length, not one bar', () => {
  const withEmpty = [
    { label: 'Intro', lines: [] },
    { label: 'Verse 1', lines: ['alpha morning light again', 'alpha river wide again'] },
    { label: 'Instrumental', lines: [] },
    { label: 'Chorus', lines: ['bravo open door again'] },
  ];
  const r = generateTrack({ blocks: withEmpty, bpm: 120, meter: '4/4' });
  assert.deepEqual(r.sections.map((s) => [s.kind, s.bars]), [['intro', 4], ['verse', 4], ['instrumental', 4], ['chorus', 2]]);
  const custom = generateTrack({ blocks: withEmpty, bpm: 120, meter: '4/4', introBars: 2 });
  assert.deepEqual(custom.sections.map((s) => s.bars), [2, 4, 2, 2]);
});

// ---- pasting from the clipboard ---------------------------------------------------------

test('a copied YouTube transcript is recognised, other clipboard content is not', () => {
  assert.equal(countTranscriptLines('0:00\n[Music]\n0:19\nThough I walk through the valley\n0:24\nand I cannot see the way'), 3);
  assert.ok(countTranscriptLines('0:05 hello there\n0:09 again\n0:14 and more') >= MIN_TRANSCRIPT_LINES);
  for (const other of ['', 'https://www.youtube.com/watch?v=abc', 'Though I walk through the valley\nand I cannot see the way', '4:35', 'Strophe 1\n0:19 only one timed line']) {
    assert.ok(countTranscriptLines(other) < MIN_TRANSCRIPT_LINES, JSON.stringify(other));
  }
});
