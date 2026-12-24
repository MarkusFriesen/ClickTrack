// Finding the words in a recording, and cutting and shaping one of them (see ../split-countdown.mjs).
import { fromDb, maxIn, toDb, vowelOnset } from '../count-dsp.mjs';

const smooth = (t) => Math.sin((Math.min(1, Math.max(0, t)) * Math.PI) / 2) ** 2; // 0 → 1, flat at both ends

/** Finds the words as [startWindow, endWindow) pairs of 10 ms windows. */
export function findWords(x, rate) {
  const win = Math.round(rate * 0.01),
    env = [];
  for (let i = 0; i + win <= x.length; i += win) {
    let sum = 0;
    for (let k = i; k < i + win; k++) sum += x[k] * x[k];
    env.push(Math.sqrt(sum / win));
  }
  const peak = Math.max(...env);
  const floor = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.1)]; // background noise level
  const threshold = Math.max(floor * 4, peak * 0.06);
  let segs = [];
  for (let i = 0, start = -1; i <= env.length; i++) {
    const loud = i < env.length && env[i] > threshold;
    if (loud && start < 0) start = i;
    if (!loud && start >= 0) {
      segs.push([start, i]);
      start = -1;
    }
  }
  // bridge short dips inside a word, drop clicks and breaths
  segs = segs
    .reduce((acc, s) => {
      const last = acc[acc.length - 1];
      if (last && s[0] - last[1] < 18) last[1] = s[1];
      else acc.push([...s]);
      return acc;
    }, [])
    .filter(([a, b]) => b - a >= 8);
  // widen each word to its soft edges (a breathy onset, a trailing "s" or "t") down to just above the room noise
  const edge = Math.max(floor * 6, peak * 0.004);
  segs.forEach((s, i) => {
    const minStart = i ? segs[i - 1][1] + 2 : 0,
      maxEnd = i + 1 < segs.length ? segs[i + 1][0] - 2 : env.length;
    for (let n = 0; n < 30 && s[0] - 1 >= minStart && env[s[0] - 1] > edge; n++) s[0]--;
    for (let n = 0; n < 40 && s[1] < maxEnd && env[s[1]] > edge; n++) s[1]++;
  });
  return { win, segs, peak, floor, threshold };
}

/**
 * Cuts and shapes one word; levelling happens afterwards, for all words together. All decisions are taken
 * on the recording as it is (x), the samples are taken from the tone-shaped copy (voice).
 */
export function shapeWord(x, voice, rate, level, voiced, a, b, cfg) {
  const n = (s) => Math.round(rate * s);
  const onset = vowelOnset(voiced, rate, a, b),
    top = maxIn(level, a, b);

  // start: the natural one, or later when there is more consonant than maxLead before the vowel.
  // A burst (within 8 dB of the consonant's full level after 15 ms) is left whole.
  const ramp = n(0.015),
    consonantEnd = Math.max(a, onset - ramp);
  const burst = consonantEnd - a > n(0.03) && level[a + n(0.015)] >= maxIn(level, a, consonantEnd) * fromDb(-8);
  let loud = a; // first moment within 12 dB of the loudest: never cut into it
  while (loud < onset && level[loud] < top * fromDb(-12)) loud++;
  const cut = burst ? 0 : Math.max(0, Math.min(onset - n(cfg.maxLead) - a, loud - ramp - a));
  const from = cut ? a + cut : Math.max(0, a - n(cfg.preRoll));
  const fadeIn = Math.min(n(cfg.trimFade), Math.max(n(cfg.preRoll), cut));

  // end: last moment within tailFloorDb of the loudest point, then the fade
  let last = b - 1;
  while (last > onset && level[last] < top * fromDb(cfg.tailFloorDb)) last--;
  const to = Math.min(x.length, b + n(cfg.tailFade), last + n(cfg.tailFade));
  const fadeOut = Math.min(n(cfg.tailFade), to - last);

  // onset consonant: lowered when it stands out against the vowel, back to full level over the 15 ms before the vowel
  const consonantFrom = Math.max(a + cut, from);
  let sum = 0;
  for (let k = consonantFrom; k < consonantEnd; k++) sum += x[k] * x[k];
  const consonantDb =
    consonantEnd - consonantFrom > n(0.02)
      ? toDb(Math.sqrt(sum / (consonantEnd - consonantFrom))) - toDb(top)
      : -Infinity;
  const onsetDb = cfg.onsetGainDb - Math.min(cfg.maxOnsetCutDb, Math.max(0, consonantDb - cfg.onsetCeilingDb));

  const word = voice.slice(from, to);
  for (let k = 0; k < word.length; k++) {
    const consonantGain = fromDb(onsetDb * (1 - smooth((k - (onset - from - ramp)) / ramp)));
    word[k] *= consonantGain * smooth(k / fadeIn) * smooth((word.length - 1 - k) / fadeOut);
  }
  return {
    samples: word,
    beatOffset: (onset - from) / rate,
    info: {
      start: a / rate,
      end: b / rate,
      onset: onset / rate,
      lead: (onset - a) / rate,
      leadCut: cut / rate,
      fadeIn: fadeIn / rate,
      burst,
      consonantDb,
      onsetDb,
      tailCut: (b + n(cfg.tailFade) - to) / rate,
    },
  };
}
