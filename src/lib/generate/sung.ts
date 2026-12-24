import { words } from './matching';
import { type Cue, isNoise } from './transcript';

/** Lines a section is sung with: lines inside SongBeamer repeat marks "|: … :|" count twice. */
export function sungLineCount(lines: string[]): number {
  let n = 0,
    inRepeat = false;
  for (const l of lines) {
    if (/^\s*\|:/.test(l)) inRepeat = true;
    n += inRepeat ? 2 : 1;
    if (/:\|\s*$/.test(l)) inRepeat = false;
  }
  return n;
}

interface Gap {
  from: number;
  to: number;
}

/** Instrumental stretches between sung captions: a run of noise captions ([Music]) up to the next sung caption. */
export function instrumentalGaps(all: Cue[]): Gap[] {
  const gaps: Gap[] = [];
  for (let i = 0; i < all.length; i++) {
    if (!isNoise(all[i].text)) continue;
    let j = i;
    while (j + 1 < all.length && isNoise(all[j + 1].text)) j++;
    if (j + 1 < all.length) gaps.push({ from: all[i].time, to: all[j + 1].time });
    i = j;
  }
  return gaps;
}

export const overlap = (gaps: Gap[], a: number, b: number) =>
  gaps.reduce((s, g) => s + Math.max(0, Math.min(b, g.to) - Math.max(a, g.from)), 0);

/**
 * Captions where a repeated passage begins (a chorus coming back): the caption and at least the next two match
 * captions elsewhere in the song, one for one, while the caption before does not. Language-independent: the
 * captions are compared with each other, not with the lyrics.
 */
export function repeatStructure(cues: Cue[], minApart: number): { start: boolean[]; inside: boolean[] } {
  const sets = cues.map((c) => new Set(words(c.text)));
  const same = (a: number, b: number, min = 0.6) => {
    if (a < 0 || b < 0 || a >= cues.length || b >= cues.length) return false;
    const x = sets[a],
      y = sets[b];
    if (!x.size || !y.size) return false;
    let inter = 0;
    for (const w of x) if (y.has(w)) inter++;
    return (2 * inter) / (x.size + y.size) >= min;
  };
  // the first caption must match closely: captions split the same lines differently each time, and a caption
  // ending one line and starting the next would otherwise pass as the start of the repeat
  const far = (j: number, k: number) => Math.abs(cues[k].time - cues[j].time) >= minApart;
  const start = cues.map((_, j) =>
    cues.some(
      (_, k) => far(j, k) && same(j, k, 0.8) && same(j + 1, k + 1) && same(j + 2, k + 2) && !same(j - 1, k - 1),
    ),
  );
  // part of a repeated passage, not only one shared phrase: the neighbouring caption repeats along with it
  const inside = cues.map(
    (_, j) => !start[j] && cues.some((_, k) => far(j, k) && same(j, k) && (same(j - 1, k - 1) || same(j + 1, k + 1))),
  );
  return { start, inside };
}
