// From a recording to its treated words (see ../split-countdown.mjs for the steps).
import fs from 'node:fs';
import path from 'node:path';
import { biquad, levelCurve, loudness, readWav, toDb, voicedCurve, zeroPhase } from '../count-dsp.mjs';
import { levelWords } from './level.mjs';
import { PER_WORD, SETS, SETTINGS } from './settings.mjs';
import { findWords, shapeWord } from './words.mjs';

/** Mean loudness of the reference voice: what these words are heard next to. null when it is missing. */
function referenceLoudness({ dir, include }) {
  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.wav') && include(f.slice(0, -4)));
    if (!files.length) return null;
    const each = files.map((f) => {
      const { rate, samples } = readWav(path.join(dir, f));
      return loudness(samples, rate);
    });
    return each.reduce((s, v) => s + v, 0) / each.length;
  } catch {
    return null;
  }
}

/**
 * The whole treatment. Returns { rate, words: [{ word, samples, beatOffset, info }], … } or, when the recording
 * does not hold exactly the expected words, { words: null, segments } so the caller can list what was found.
 * `set` is a key of SETS; `overrides` has the shape of PER_WORD and wins over it; its key `all` holds
 * settings for the whole recording (the tone).
 */
export function splitRecording(input, { set = 'count', overrides = {} } = {}) {
  const names = SETS[set].words(),
    reference = SETS[set].reference;
  const raw = readWav(input),
    rate = raw.rate;
  const x = zeroPhase(raw.samples, biquad('highpass', rate, 50));
  const found = findWords(x, rate),
    { win, segs } = found;
  const segments = segs.map(([a, b]) => [(a * win) / rate, (b * win) / rate]);
  const summary = { rate, duration: x.length / rate, peakDb: toDb(found.peak), noiseDb: toDb(found.floor), segments };
  const summaryAll = { ...summary, expected: names.length, reference: reference.name };
  if (segs.length !== names.length) return { ...summaryAll, words: null };

  const level = levelCurve(x, rate),
    voiced = voicedCurve(x, rate);
  const tone = { ...SETTINGS, ...overrides.all };
  let voice = x;
  if (tone.trebleDb && tone.trebleHz < rate / 2)
    voice = zeroPhase(voice, biquad('highshelf', rate, tone.trebleHz, Math.SQRT1_2, tone.trebleDb / 2));
  if (tone.bassDb) voice = zeroPhase(voice, biquad('lowshelf', rate, tone.bassHz, Math.SQRT1_2, tone.bassDb / 2));
  const words = segs.map(([a, b], i) => {
    const cfg = { ...tone, ...PER_WORD[names[i]], ...overrides[names[i]] };
    return {
      word: names[i],
      cfg,
      ...shapeWord(x, voice, rate, level, voiced, a * win, Math.min(x.length, b * win), cfg),
    };
  });

  const ref = referenceLoudness(reference);
  const target = levelWords(words, rate, ref ?? SETTINGS.fallbackLoudnessDb);
  return { ...summaryAll, words, targetDb: target, referenceDb: ref, tone };
}
