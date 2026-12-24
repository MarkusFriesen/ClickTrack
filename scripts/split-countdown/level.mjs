// Bringing all words of a recording to one loudness (see ../split-countdown.mjs).
import { fromDb, limit, loudness, toDb } from '../count-dsp.mjs';

/**
 * One loudness for all words: `high`, or the highest that no word needs more than maxLimitDb of limiting for.
 * Changes the words' samples and info; returns the loudness reached.
 */
export function levelWords(words, rate, high) {
  let low = high;
  for (const w of words) {
    w.info.rawLoudnessDb = loudness(w.samples, rate);
    w.info.rawPeakDb = toDb(w.samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    low = Math.min(low, w.cfg.ceilingDb - (w.info.rawPeakDb - w.info.rawLoudnessDb)); // needs no limiting at all
  }
  // brings every word to `target`; returns by how much the worst word exceeds its allowed limiting (dB, <= 0 is fine)
  const levelAll = (target) => {
    let over = -Infinity;
    for (const w of words) {
      let gain = fromDb(target - w.info.rawLoudnessDb);
      for (let pass = 0; pass < 10; pass++) {
        // limiting lowers the loudness a little: make up for it
        w.info.limitedDb = Math.max(0, w.info.rawPeakDb + toDb(gain) - w.cfg.ceilingDb);
        w.levelled = limit(
          w.samples.map((v) => v * gain),
          rate,
          fromDb(w.cfg.ceilingDb),
        );
        const miss = target - loudness(w.levelled, rate);
        if (Math.abs(miss) < 0.01) break;
        gain *= fromDb(miss);
      }
      w.info.gainDb = toDb(gain);
      over = Math.max(over, w.info.limitedDb - w.cfg.maxLimitDb);
    }
    return over;
  };
  let target = high;
  if (levelAll(high) > 0) {
    for (let step = 0; step < 12; step++) {
      const mid = (low + high) / 2;
      if (levelAll(mid) > 0) high = mid;
      else low = mid;
    }
    target = Math.floor(low * 10) / 10;
    levelAll(target);
  }
  for (const w of words) {
    w.samples = w.levelled;
    delete w.levelled;
    w.info.loudnessDb = loudness(w.samples, rate);
  }
  return target;
}
