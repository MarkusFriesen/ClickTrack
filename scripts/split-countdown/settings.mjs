// How the words of a recording are treated, and which words a recording holds (see ../split-countdown.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SETTINGS = {
  maxLead: 0.1, // s of consonant kept before the vowel onset
  trimFade: 0.05, // s, longest fade-in where a consonant was shortened (never longer than what was cut)
  preRoll: 0.01, // s of silence kept before a word that was not shortened, faded in
  onsetCeilingDb: -14, // the onset consonant's average level may be this close to the vowel's loudest 10 ms
  maxOnsetCutDb: 3, // … and is lowered by at most this much to get there
  onsetGainDb: 0, // extra gain on the onset consonant (per-word use)
  tailFloorDb: -30, // the word ends where it has decayed this far below its loudest 10 ms
  tailFade: 0.06, // s of fade-out after that point
  trebleDb: 6, // treble lift, reached above about twice trebleHz; 0 = as recorded
  trebleHz: 3500, // middle of the lift's slope
  bassDb: 0, // level change below about half of bassHz (negative = less body, a clearer voice); 0 = as recorded
  bassHz: 200, // middle of that slope
  ceilingDb: -0.5, // no sample above this
  maxLimitDb: 2, // most peak limiting any word may need to reach the common loudness
  fallbackLoudnessDb: -14, // target when the reference voice is not there to compare with
};

// Per-word exceptions, keyed by word (a number or a section name); the same settings as above. This is the place for
// a choice made by ear, which no measurement can make (scripts/count-compare lets you hear the alternatives).
export const PER_WORD = {
  // "four": a shorter and 3 dB quieter "f" than the general 100 ms, picked by ear on 2026-11-21
  // (the complaint was "too much f").
  4: { maxLead: 0.07, onsetGainDb: -3 },
};

const here = path.dirname(fileURLToPath(import.meta.url));
const NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8'];

/** The section names in the app's own order, read from src/lib/track/types.ts so the two cannot drift apart. */
function sectionKinds() {
  const source = fs.readFileSync(path.join(here, '../../src/lib/track/types.ts'), 'utf8');
  const list = /SECTION_KINDS\s*=\s*\[([^\]]+)\]/.exec(source)?.[1].match(/[a-z]+/g);
  if (!list?.length) throw new Error('SECTION_KINDS not found in src/lib/track/types.ts');
  return list;
}

/** What a recording holds, where its words go, and which voice sets their loudness. */
export const SETS = {
  count: {
    words: () => NUMBERS,
    outDir: 'public/voices/count',
    reference: { name: "Nova's section names", dir: 'public/voices/nova', include: (word) => !NUMBERS.includes(word) },
  },
  sections: {
    words: sectionKinds,
    outDir: 'public/voices/sections',
    reference: { name: 'the count-in numbers', dir: 'public/voices/count', include: (word) => NUMBERS.includes(word) },
  },
};
