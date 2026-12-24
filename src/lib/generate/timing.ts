// Places sections by timing alone, for a transcript whose words cannot be matched (often another language).

import type { LyricsBlock } from './lyrics';
import { secondsPerLine, words } from './matching';
import { instrumentalGaps, overlap, repeatStructure, sungLineCount } from './sung';
import { isNoise, type Cue } from './transcript';

export interface TimingAlignment {
  /** Index into the sung cues where each section starts, or null. */
  starts: (number | null)[];
  /** A repeated section sung again right after itself in the video: where the repeat starts. */
  again: { section: number; cue: number }[];
}

/** Sections whose first line comes back in another section (a chorus). */
function repeatedSections(blocks: LyricsBlock[]): boolean[] {
  const key = (b: LyricsBlock) => words(b.lines[0] ?? '').join(' ');
  return blocks.map(
    (b) => b.lines.length > 0 && blocks.some((o) => o !== b && o.lines.length > 0 && key(o) === key(b)),
  );
}

/** Costs and rewards of placing section starts on sung captions, or null when there is too little to go by. */
function timingModel(blocks: LyricsBlock[], all: Cue[]) {
  const cues = all.filter((c) => !isNoise(c.text));
  const lines = blocks.map((b) => (b.lines.length ? sungLineCount(b.lines) : 0));
  const total = lines.reduce((a, b) => a + b, 0);
  if (cues.length < 3 || !total) return null;
  const t0 = cues[0].time;
  const lastSung = cues[cues.length - 1].time;
  const trailing = all.find((c) => c.time > lastSung && isNoise(c.text));
  const vocalEnd = trailing ? trailing.time : lastSung + secondsPerLine(cues, 4);
  const gaps = instrumentalGaps(all).filter((g) => g.from > t0 && g.to <= lastSung);
  const sungTime = (a: number, b: number) => b - a - overlap(gaps, a, b);
  const perLine = sungTime(t0, vocalEnd) / total;
  const before = lines.reduce<number[]>((acc, n, i) => [...acc, acc[i] + n], [0]);
  const rep = repeatStructure(cues, 4 * perLine);
  const repeated = repeatedSections(blocks);
  // any break in the singing ([Music], even a short one) is a likely section boundary
  const afterGap = cues.map((c) => gaps.some((g) => g.to === c.time));

  // pace misfit: how far a stretch is from its share of lines, relative to its length (zero-length tolerant)
  const pace = (a: number, b: number, n: number) => {
    const expected = n * perLine;
    return Math.abs(sungTime(a, b) - expected) / (expected + 2 * perLine);
  };
  // an instrumental stretch inside a section (not right before the next one) is unlikely
  const gapInside = (a: number, b: number) =>
    gaps.filter((g) => g.from > a && g.to < b && g.to - g.from >= 2 * perLine).length;
  // a repeated section (chorus) should start where a repeated passage starts; any other section should not start
  // inside one
  const repeatSignal = (i: number, j: number) => {
    if (repeated[i]) return rep.start[j] ? 1 : 0;
    return rep.start[j] || rep.inside[j] ? -0.5 : 0;
  };
  const signal = (i: number, j: number) => (afterGap[j] ? 0.4 : 0) + repeatSignal(i, j);
  // Section p from cue k to cue j (time tj) with n lines' worth of singing. A repeated section may be sung twice or
  // three times in a row in the video (a chorus the lyrics list once); a section sung once should not swallow a
  // repeated passage.
  const span = (p: number, k: number, j: number, tj: number, n: number) => {
    const tk = cues[k].time;
    if (repeated[p] && n === lines[p]) {
      return Math.min(...[1, 2, 3].map((m) => pace(tk, tj, m * n) + 0.15 * (m - 1))) + gapInside(tk, tj);
    }
    const swallowed = rep.start.slice(k + 1, j).filter(Boolean).length;
    return pace(tk, tj, n) + 0.6 * swallowed + gapInside(tk, tj);
  };

  return {
    cues,
    lines,
    repeated,
    repeatStart: rep.start,
    /** Cost of the first placed section i starting at cue j. */
    open: (i: number, j: number) => pace(t0, cues[j].time, before[i]) - signal(i, j),
    signal,
    /** Cost of section p running from cue k to where section i starts, at cue j. */
    step: (p: number, k: number, i: number, j: number) => span(p, k, j, cues[j].time, before[i] - before[p]),
    /** Cost of section i, started at cue j, running to the end of the singing. */
    close: (i: number, j: number) => span(i, j, cues.length, vocalEnd, total - before[i]),
  };
}
type TimingModel = NonNullable<ReturnType<typeof timingModel>>;

type Node = { matches: number; cost: number; prev: [number, number] | null };
const value = (n: Node) => n.matches - n.cost;

/** The cheapest assignment of sections to cues, in order (dynamic programming over the last placed section). */
function bestStarts(model: TimingModel, count: number): (number | null)[] {
  const { cues, lines } = model;
  // best[i].get(j): best path whose last placed section is i, starting at cue j
  const best: Map<number, Node>[] = Array.from({ length: count }, () => new Map());
  for (let i = 0; i < count; i++) {
    if (!lines[i]) continue;
    for (let j = 0; j < cues.length; j++) {
      let node: Node = { matches: 1, cost: model.open(i, j), prev: null };
      for (let p = 0; p < i; p++) {
        for (const [k, prev] of best[p]) {
          if (k >= j) continue;
          const cost = prev.cost + model.step(p, k, i, j) - model.signal(i, j);
          const cand: Node = { matches: prev.matches + 1, cost, prev: [p, k] };
          if (value(cand) > value(node)) node = cand;
        }
      }
      best[i].set(j, node);
    }
  }
  let end: [number, number] | null = null,
    top = -Infinity;
  best.forEach((m, i) =>
    m.forEach((n, j) => {
      // the last start also has to leave its lines' worth of singing before the vocals end
      const v = value(n) - model.close(i, j);
      if (v > top) {
        top = v;
        end = [i, j];
      }
    }),
  );
  const starts: (number | null)[] = Array.from({ length: count }, () => null);
  for (let at: [number, number] | null = end; at; at = best[at[0]].get(at[1])!.prev) starts[at[0]] = at[1];
  return starts;
}

/** Repeats of a repeated section inside its own span: the video sings it again right away. */
function sungAgain({ cues, repeated, repeatStart }: TimingModel, starts: (number | null)[]): TimingAlignment['again'] {
  return starts.flatMap((from, section) => {
    if (from === null || !repeated[section]) return [];
    const next = starts.slice(section + 1).find((x) => x !== null) ?? cues.length;
    return cues.flatMap((_, cue) => (cue > from && cue < next && repeatStart[cue] ? [{ section, cue }] : []));
  });
}

/**
 * Places each section's start on a transcript caption by timing alone, for a transcript whose words cannot be
 * matched (most often: the video is sung in another language than the lyrics). The sections share the sung time
 * by their line counts; a start right after an instrumental stretch ([Music]) and, for repeated sections, a start
 * inside captions that come back later in the song are preferred. Returns indices into the sung (non-noise) cues.
 */
export function alignByTiming(blocks: LyricsBlock[], all: Cue[]): TimingAlignment {
  const model = timingModel(blocks, all);
  if (!model) return { starts: blocks.map(() => null), again: [] };
  const starts = bestStarts(model, blocks.length);
  return { starts, again: sungAgain(model, starts) };
}
