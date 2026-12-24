// Finds the lyrics' sections in a transcript by comparing words.

import { appConfig } from '../app-config';
import type { LyricsBlock } from './lyrics';
import type { Cue } from './transcript';

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ß\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * How well a transcript cue matches the start of a lyric line: share of the line's first words found, in
 * order-insensitive fashion.
 */
export function similarity(cueText: string, line: string): number {
  const want = words(line).slice(0, 6);
  if (!want.length) return 0;
  const have = new Set(words(cueText));
  return want.filter((w) => have.has(w)).length / want.length;
}

export const MATCH_THRESHOLD = appConfig.generator.matchThreshold;

export function lineScore(cueText: string, lines: string[]): number {
  if (!lines.length) return 0;
  return Math.max(similarity(cueText, lines[0]), lines[1] ? similarity(cueText, `${lines[0]} ${lines[1]}`) : 0);
}

/** Typical seconds per sung line: median gap between consecutive caption lines (captions are roughly one line each). */
export function secondsPerLine(cues: Cue[], fallback: number): number {
  const gaps = cues
    .slice(1)
    .map((c, i) => c.time - cues[i].time)
    .filter((g) => g > 0.5 && g < 15)
    .sort((a, b) => a - b);
  return gaps.length >= 3 ? gaps[Math.floor(gaps.length / 2)] : fallback;
}

/**
 * Assigns each section's first line to a transcript cue (or none), in order. Repeated sections (choruses)
 * make the first good match ambiguous when captions are missing, so this picks the assignment that balances
 * the number of matches against how well the gaps fit the song's pace (lines × seconds per line).
 */
export function alignSections(blocks: LyricsBlock[], cues: Cue[], fallbackLineSec: number): (number | null)[] {
  const perLine = secondsPerLine(cues, fallbackLineSec);
  const scores = blocks.map((b) => cues.map((c) => lineScore(c.text, b.lines)));
  const candidates = scores.map((row) => row.map((sc, j) => (sc >= MATCH_THRESHOLD ? j : -1)).filter((j) => j >= 0));
  const linesBefore = blocks.reduce<number[]>(
    (acc, b, i) => [...acc, (acc[i] ?? 0) + Math.max(1, b.lines.length)],
    [0],
  );
  type Node = { matches: number; cost: number; prev: [number, number] | null };
  // best[i].get(j): best path whose last match is section i at cue j
  const best: Map<number, Node>[] = blocks.map(() => new Map());
  // each match is worth 1; misfit (weak text, implausible pace) costs against it
  const better = (a: Node, b: Node | undefined) => !b || a.matches - a.cost > b.matches - b.cost;
  for (let i = 0; i < blocks.length; i++) {
    for (const j of candidates[i]) {
      // a weaker text match costs like a poor fit, so line one beats a similar-looking line three
      const miss = (1 - scores[i][j]) * 2;
      let node: Node = { matches: 1, cost: miss, prev: null };
      for (let p = 0; p < i; p++) {
        for (const [k, prev] of best[p]) {
          if (k >= j) continue;
          const expected = (linesBefore[i] - linesBefore[p]) * perLine;
          const actual = cues[j].time - cues[k].time;
          const cand: Node = {
            matches: prev.matches + 1,
            cost: prev.cost + miss + Math.abs(Math.log(Math.max(actual, 0.1) / Math.max(expected, 0.1))),
            prev: [p, k],
          };
          if (better(cand, node)) node = cand;
        }
      }
      best[i].set(j, node);
    }
  }
  let end: [number, number] | null = null,
    top: Node | undefined;
  best.forEach((m, i) =>
    m.forEach((n, j) => {
      if (better(n, top)) {
        top = n;
        end = [i, j];
      }
    }),
  );
  const result: (number | null)[] = blocks.map(() => null);
  for (let at: [number, number] | null = end; at; at = best[at[0]].get(at[1])!.prev) result[at[0]] = at[1];
  return result;
}
