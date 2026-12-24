import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLabel, parseSng, parseLyricsText } from './lyrics';
import { similarity } from './matching';
import { sungLineCount } from './sung';
import { parseTranscript, countTranscriptLines, MIN_TRANSCRIPT_LINES } from './transcript';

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
  const sng = [
    '#LangCount=1',
    '#Title=X',
    '#VerseOrder=Verse 1,Chorus,Verse 2,Chorus',
    '---',
    'Verse 1',
    'a b c',
    'd e f',
    '--',
    'g h i',
    '---',
    'Chorus',
    'x y z',
    '---',
    'Verse 2',
    'k l m',
  ].join('\r\n');
  const blocks = parseSng(sng);
  assert.deepEqual(
    blocks.map((b) => b.label),
    ['Verse 1', 'Chorus', 'Verse 2', 'Chorus'],
  );
  assert.deepEqual(blocks[0].lines, ['a b c', 'd e f', 'g h i']);
});

test('parseLyricsText drops chord lines and reads headings', () => {
  const blocks = parseLyricsText(
    '[Verse 1]\nG   D/F#  Em\nThe first line here\nSecond line\n\nChorus:\nC  G\nSing it loud',
  );
  assert.deepEqual(
    blocks.map((b) => [b.label, b.lines.length]),
    [
      ['Verse 1', 2],
      ['Chorus', 1],
    ],
  );
});

test('parseTranscript reads YouTube transcript copy in both layouts', () => {
  assert.deepEqual(parseTranscript('0:00\n[Music]\n0:19\nfirst line\n1:02:03\nlate'), [
    { time: 0, text: '[Music]' },
    { time: 19, text: 'first line' },
    { time: 3723, text: 'late' },
  ]);
  assert.deepEqual(parseTranscript('0:05 hello there\n0:09 again'), [
    { time: 5, text: 'hello there' },
    { time: 9, text: 'again' },
  ]);
});

test('parseTranscript reads the panel copy with the spoken time glued to the timestamp and the text', () => {
  assert.deepEqual(
    parseTranscript(
      '0:033 seconds[Music]\n0:1717 secondsI have seen\n1:031 minute, 3 secondsThorn so in faith\n2:002 minutesnext',
    ),
    [
      { time: 3, text: '[Music]' },
      { time: 17, text: 'I have seen' },
      { time: 63, text: 'Thorn so in faith' },
      { time: 120, text: 'next' },
    ],
  );
  // spoken time on a line of its own, and German
  assert.deepEqual(parseTranscript('0:19\n19 seconds\nfirst line\n1:05\n1 Minute, 5 Sekunden\nzweite Zeile'), [
    { time: 19, text: 'first line' },
    { time: 65, text: 'zweite Zeile' },
  ]);
  // German panel, spoken time on its own line, plural minutes (not cut after "Minute") and full minutes
  assert.deepEqual(
    parseTranscript(
      '1:03\n1 Minute, 3 Sekunden\neins\n2:03\n2 Minuten, 3 Sekunden\nzwei\n3:00\n3 Minuten\ndrei\n0:01\n1 Sekunde\nvier',
    ),
    [
      { time: 1, text: 'vier' },
      { time: 63, text: 'eins' },
      { time: 123, text: 'zwei' },
      { time: 180, text: 'drei' },
    ],
  );
  assert.deepEqual(parseTranscript('1:02:03\n1 Stunde, 2 Minuten, 3 Sekunden\nspät\n0:2323 Sekundenglued'), [
    { time: 23, text: 'glued' },
    { time: 3723, text: 'spät' },
  ]);
  // another panel language: a line of only the timestamp's numbers and a few words is the spoken time
  assert.deepEqual(parseTranscript('1:03\n1 minute et 3 secondes\nla ligne\n0:03\n3 little birds sing'), [
    { time: 3, text: '3 little birds sing' },
    { time: 63, text: 'la ligne' },
  ]);
  // a line that starts with a number is not mistaken for the spoken time
  assert.deepEqual(parseTranscript('0:5353 seconds10,000 reasons\n1:00 10 thousand'), [
    { time: 53, text: '10,000 reasons' },
    { time: 60, text: '10 thousand' },
  ]);
});

test('sungLineCount counts lines inside |: … :| twice', () => {
  assert.equal(sungLineCount(['a', 'b', '|: c', 'd :|']), 6);
  assert.equal(sungLineCount(['a', '|: b :|']), 3);
});

test('similarity matches lyric starts despite caption noise', () => {
  assert.ok(similarity('the lord is my shepherd i', 'The Lord is my shepherd, I shall not want') >= 0.6);
  assert.ok(similarity('something else entirely', 'The Lord is my shepherd') < 0.6);
});

test('a copied YouTube transcript is recognised, other clipboard content is not', () => {
  assert.equal(
    countTranscriptLines('0:00\n[Music]\n0:19\nThough I walk through the valley\n0:24\nand I cannot see the way'),
    3,
  );
  assert.ok(countTranscriptLines('0:05 hello there\n0:09 again\n0:14 and more') >= MIN_TRANSCRIPT_LINES);
  for (const other of [
    '',
    'https://www.youtube.com/watch?v=abc',
    'Though I walk through the valley\nand I cannot see the way',
    '4:35',
    'Strophe 1\n0:19 only one timed line',
  ]) {
    assert.ok(countTranscriptLines(other) < MIN_TRANSCRIPT_LINES, JSON.stringify(other));
  }
});
