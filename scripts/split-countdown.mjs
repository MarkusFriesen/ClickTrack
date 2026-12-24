// Turns one recording of spoken words into the team's own voice: one WAV per word plus the beat offsets
// the player needs. Two recordings, one treatment:
//
//   node scripts/split-countdown.mjs data/countdown.wav               the numbers "1 … 8"  -> public/voices/count
//   node scripts/split-countdown.mjs data/sampels.wav --sections      the section names    -> public/voices/sections
//   node scripts/split-countdown.mjs <recording.wav> [outDir] [--sections] [--dry] [--set <word>.<setting>=<value> …]
//
// The section names are spoken in the order of SECTION_KINDS in src/lib/track/types.ts (the order the app lists
// them in): intro, verse, pre-chorus, chorus, bridge, instrumental, interlude, tag, outro, ending.
//
// What happens to the recording (everything is measured from the audio, nothing is a hand-set position):
//   1. Mixed to mono; DC and rumble below 50 Hz removed (a filter run forwards and backwards, so nothing moves).
//   2. Words found by loudness: 10 ms windows, a threshold relative to the loudest window, gaps shorter than
//      180 ms bridged (a word like "sieben" has a small dip). Exactly as many words as expected must be found
//      (8 numbers, 10 section names), otherwise nothing is written and the segments are listed.
//   3. Vowel onset per word: where the voiced band (below 1 kHz) first comes within 10 dB of its maximum
//      (count-dsp.mjs, vowelOnset). The player puts this point on the click (manifest.json, beatOffset =
//      seconds from the file start).
//   4. Onset: at most `maxLead` of consonant is kept before the vowel, faded in. A long "f", "s" or "th"
//      spoken alone would otherwise run across the previous count. A word that starts with a burst ("t") is
//      never shortened, the burst is the consonant, and nothing is cut once the word has come within 12 dB
//      of its loudest point. A consonant whose average level is closer to the vowel than `onsetCeilingDb`
//      (a hard "t" or "k") is lowered by up to `maxOnsetCutDb`.
//   5. End: the word ends where it has decayed `tailFloorDb` below its loudest point, with a fade after it
//      (cuts breath and room after the word, keeps a final "t", "s" or "v").
//   6. Tone: a treble lift (`trebleDb` above about `trebleHz`) so the voice sounds clear and not muffled
//      next to a click; the recordings hold little above 4 kHz. Optionally less bass (`bassDb`). Both are
//      gentle shelves run forwards and backwards, so nothing moves in time. Set them to 0 for the voice as
//      recorded. They apply to a whole recording: --set all.trebleDb=10
//   7. Level: all words of a recording get the same perceived loudness (count-dsp.mjs, loudness), as close
//      to their reference as the peaks allow when the tips of the tallest voice cycles may be lowered by
//      `maxLimitDb` at most (count-dsp.mjs, limit). The numbers' reference is the built-in Nova voice, the
//      section names' reference is the numbers, so both sets of the team's voice sit at one level.
// No pitch or time stretching, no noise reduction, no compression.
//
// This file is the command line. The parts are in scripts/split-countdown/: settings, words, level, split.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWav } from './count-dsp.mjs';
import { SETS, SETTINGS } from './split-countdown/settings.mjs';
import { splitRecording } from './split-countdown/split.mjs';

export { SETS, SETTINGS, splitRecording };

function main() {
  const args = process.argv.slice(2),
    plain = [],
    overrides = {};
  let dry = false,
    set = 'count';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dry') dry = true;
    else if (args[i] === '--sections') set = 'sections';
    else if (args[i] === '--set') {
      const m = /^([a-z0-9]+)\.(\w+)=(-?[\d.]+)$/.exec(args[++i] ?? '');
      if (!m || !(m[2] in SETTINGS)) {
        console.error(
          `--set expects <word>.<setting>=<number> (word "all" for the tone), settings: ${Object.keys(SETTINGS).join(', ')}`,
        );
        process.exit(1);
      }
      (overrides[m[1]] ??= {})[m[2]] = Number(m[3]);
    } else plain.push(args[i]);
  }
  const [input, outDir = SETS[set].outDir] = plain;
  if (!input) {
    console.error(
      'usage: node scripts/split-countdown.mjs <recording.wav> [outDir] [--sections] [--dry] [--set <word>.<setting>=<value> …]',
    );
    process.exit(1);
  }

  const res = splitRecording(input, { set, overrides });
  const s = (v) => `${v.toFixed(2)}s`,
    ms = (v) => `${Math.round(v * 1000)} ms`.padStart(6),
    dB = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} dB`.padStart(8);
  console.log(
    `${input}: ${res.duration.toFixed(2)} s at ${res.rate} Hz, loudest 10 ms ${res.peakDb.toFixed(1)} dBFS, noise ${res.noiseDb.toFixed(1)} dBFS`,
  );
  if (!res.words) {
    res.segments.forEach(([a, b], i) => console.log(`  word ${i + 1}: ${s(a)} – ${s(b)} (${s(b - a)})`));
    console.error(`found ${res.segments.length} words, expected ${res.expected}; nothing written`);
    process.exit(2);
  }
  console.log(
    `  ${'word'.padEnd(12)}  in recording   vowel at  consonant before vowel    its level, gain   tail cut     gain  peak tips  length  beat offset`,
  );
  for (const w of res.words) {
    const i = w.info;
    console.log(
      `  ${w.word.padEnd(12)}  ${s(i.start).padStart(6)} – ${s(i.end).padStart(6)}  ${s(i.onset).padStart(6)}  ${ms(i.lead)} → ${ms(i.lead - i.leadCut)} ${(i.burst ? '(burst)' : i.leadCut ? `(fade ${Math.round(i.fadeIn * 1000)})` : '').padEnd(9)}` +
        ` ${Number.isFinite(i.consonantDb) ? dB(i.consonantDb) : '       –'} ${dB(i.onsetDb)}  -${ms(i.tailCut)} ${dB(i.gainDb)} ${dB(-i.limitedDb)}  ${ms(w.samples.length / res.rate)}  ${w.beatOffset.toFixed(3)} s`,
    );
  }
  console.log(
    `  tone: treble ${res.tone.trebleDb >= 0 ? '+' : ''}${res.tone.trebleDb} dB above about ${res.tone.trebleHz} Hz${res.tone.bassDb ? `, bass ${res.tone.bassDb} dB below about ${res.tone.bassHz} Hz` : ''}`,
  );
  console.log(
    `  loudness ${res.targetDb.toFixed(1)} dB for every word` +
      (res.referenceDb == null
        ? ` (${res.reference} not found, default level)`
        : `; ${res.reference} are at ${res.referenceDb.toFixed(1)} dB${res.targetDb < res.referenceDb - 0.05 ? ` (closer would need more than ${SETTINGS.maxLimitDb} dB of peak limiting)` : ''}`),
  );
  if (dry) return;

  fs.mkdirSync(outDir, { recursive: true });
  const manifest = { source: path.basename(input), beatOffset: {} };
  for (const w of res.words) {
    writeWav(path.join(outDir, `${w.word}.wav`), res.rate, w.samples);
    manifest.beatOffset[w.word] = Math.round(w.beatOffset * 1000) / 1000;
  }
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wrote ${outDir}/${res.words[0].word}.wav … ${res.words.at(-1).word}.wav and manifest.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
