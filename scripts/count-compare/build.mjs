// Builds the data for the before/after listening page of the team's voice (index.html next to this file).
//
//   node scripts/count-compare/build.mjs
//
// Numbers: "before" are the files kept in scripts/count-compare/before (the count voice as it was before
// the recording got its treatment). Section names: "before" is the generated Nova voice (public/voices/nova).
// "After" is what the app ships now (public/voices/count and public/voices/sections), plus the same words
// in other tones made in memory, so the tone can be chosen by ear (TONES below).
// Writes data.js (audio and measured figures); open index.html from disk, no server needed.
// Nothing in this folder is part of the app: it is not in public/, and the Docker image leaves scripts/ out.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeWav, measureWord, readWav } from '../count-dsp.mjs';
import { SETS, SETTINGS, splitRecording } from '../split-countdown.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RECORDINGS = { count: 'data/countdown.wav', sections: 'data/sampels.wav' };

// Tones of "After" to choose from. The first is what the app ships (SETTINGS in split-countdown.mjs); `all`
// is what to put there (or pass as --set all.<setting>=<value>) to ship another one.
const signed = (v) => `${v > 0 ? '+' : ''}${v}`;
const TONES = [
  {
    id: 'shipped',
    label: 'Clearer',
    note: `in the app now: treble ${signed(SETTINGS.trebleDb)} dB${SETTINGS.bassDb ? `, bass ${signed(SETTINGS.bassDb)} dB` : ''}`,
    all: null,
  },
  { id: 'more', label: 'Clearest', note: 'treble +10 dB, bass -4 dB', all: { trebleDb: 10, bassDb: -4 } },
  { id: 'plain', label: 'As recorded', note: 'no tone change', all: { trebleDb: 0, bassDb: 0 } },
];

const measured = (rate, samples, wav, beatOffset) => ({
  audio: wav.toString('base64'),
  beatOffset,
  measured: measureWord(samples, rate),
});
/** Every word of a folder; without a manifest the words start on the beat, as the app plays Nova. */
const fromDir = (dir, words) => {
  const file = path.join(dir, 'manifest.json');
  const manifest = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { beatOffset: {} };
  return Object.fromEntries(
    words.map((w) => {
      const wav = path.join(dir, `${w}.wav`),
        { rate, samples } = readWav(wav);
      return [w, measured(rate, samples, fs.readFileSync(wav), manifest.beatOffset[w] ?? 0)];
    }),
  );
};
/** Every word of both recordings in one tone, made in memory. */
const inTone = (all) =>
  Object.fromEntries(
    Object.entries(RECORDINGS).flatMap(([set, recording]) => {
      const res = splitRecording(recording, { set, overrides: all ? { all } : {} });
      if (!res.words) {
        console.error(`${recording}: expected ${res.expected} words, found ${res.segments.length}`);
        process.exit(2);
      }
      return res.words.map((w) => [
        w.word,
        measured(res.rate, w.samples, encodeWav(res.rate, w.samples), Math.round(w.beatOffset * 1000) / 1000),
      ]);
    }),
  );

const numbers = SETS.count.words(),
  sections = SETS.sections.words();
const shipped = { ...fromDir(SETS.count.outDir, numbers), ...fromDir(SETS.sections.outDir, sections) };

// the shipped files must be what the script makes from the recordings now, or the page compares something stale
const now = inTone(null);
for (const [word, e] of Object.entries(now)) {
  if (e.audio !== shipped[word].audio) {
    const set = numbers.includes(word) ? 'count' : 'sections';
    console.error(
      `${SETS[set].outDir}/${word}.wav is not what split-countdown.mjs makes from ${RECORDINGS[set]} now.\nRun: node scripts/split-countdown.mjs ${RECORDINGS[set]}${set === 'sections' ? ' --sections' : ''}`,
    );
    process.exit(1);
  }
}

const data = {
  built: new Date().toISOString(),
  numbers,
  sections,
  before: { ...fromDir(path.join(here, 'before'), numbers), ...fromDir('public/voices/nova', sections) },
  tones: TONES.map((t) => ({
    id: t.id,
    label: t.label,
    note: t.note,
    set: t.all,
    words: t.all ? inTone(t.all) : shipped,
  })),
};
fs.writeFileSync(path.join(here, 'data.js'), `window.COUNT_DATA = ${JSON.stringify(data)};\n`);

const ms = (v) => `${Math.round(v * 1000)}`.padStart(4),
  dB = (v) => (v == null ? '   –' : v.toFixed(1)).padStart(6);
const row = (name, e) =>
  `${name.padEnd(20)} ${ms(e.measured.onsetLength)} ms ${dB(e.measured.onsetDb)} dB  ${dB(e.measured.loudnessDb)} dB  ${dB(e.measured.peakDb)} dBFS  ${ms(e.measured.duration)} ms  ${ms(e.measured.tail)} ms  ${ms(e.beatOffset)} ms  ${ms(e.measured.vowelOnset - e.beatOffset)} ms`;
console.log(
  '                     consonant before vowel  loudness        peak   length  tail <-30  beat offset  vowel after click',
);
for (const w of [...numbers, ...sections]) {
  console.log(row(`${w} before`, data.before[w]));
  console.log(row(`${w} after`, shipped[w]));
}
console.log(
  `wrote ${path.relative('.', path.join(here, 'data.js'))}; open ${path.relative('.', path.join(here, 'index.html'))} in a browser`,
);
