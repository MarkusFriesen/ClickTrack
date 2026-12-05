// Automatic track generation: section order from the lyrics structure, bar counts from a pasted
// YouTube transcript (timestamped lines) matched against the lyrics, converted to bars at the song's tempo.
// Every bar count says how it was found, so the editor can show what was measured and what was guessed.

import { secondsPerBar, type MeterName, type Section } from '../track';
import { appConfig } from '../app-config';
import { parseLabel, type LyricsBlock } from './lyrics';

export interface Cue { time: number; text: string }

export type Confidence = 'measured' | 'inferred' | 'guessed';

export interface GeneratedSection extends Section {
  label: string;
  confidence: Confidence;
  /** Seconds into the recording where the section was found to start (measured sections only). */
  startTime?: number;
}

export interface GenerateInput {
  blocks: LyricsBlock[];
  bpm: number;
  meter: MeterName;
  cues?: Cue[];
  /** Seconds into the recording of the first downbeat (bar 1 of the intro). Default: first non-lyric cue or 0. */
  downbeat?: number;
  /** Seconds into the recording where the song ends; used for the last section. */
  end?: number;
  /** For sections without timing: bars per lyric line (default 2). */
  barsPerLine?: number;
  /** Bars of intro to assume when there is no timing (default 4). */
  introBars?: number;
}

export interface GenerateResult {
  sections: GeneratedSection[];
  /** Transcript lines that were used as section starts, for display. */
  matched: { label: string; cue: Cue; score: number }[];
  warnings: string[];
}

// ---- transcript ------------------------------------------------------------------------

const TIME = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d+))?$/;

/** "m:ss" or "h:mm:ss", either with a fraction ("0:19.5"), to seconds; null when it is not a time. The app's one time parser. */
export function toSeconds(stamp: string): number | null {
  const m = TIME.exec(stamp.trim());
  if (!m) return null;
  return (Number(m[1] ?? 0) * 3600) + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number(`0.${m[4]}`) : 0);
}

/**
 * The spoken form YouTube's transcript panel puts after each timestamp for screen readers ("3 seconds",
 * "1 minute, 3 seconds", "2 Minuten, 3 Sekunden"). Copying the panel takes it along, either on a line of its own
 * or glued to the time and the text ("0:033 seconds[Music]").
 */
const UNITS: [singular: string[], plural: string[]][] = [
  [['hour', 'stunde', 'std.'], ['hours', 'stunden', 'std.']],
  [['minute', 'min.'], ['minutes', 'minuten', 'min.']],
  [['second', 'sekunde', 'sek.'], ['seconds', 'sekunden', 'sek.']],
];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The spoken time for exactly `seconds` at the start of a text: built from the timestamp's own numbers, so a
 * lyric that starts with a number ("10,000 reasons") is never taken for it. Units in English and German, the
 * fitting singular or plural first so "2 Minuten" is not cut after "Minute".
 */
function spokenPattern(seconds: number): RegExp {
  const t = Math.floor(seconds);
  const parts = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60];
  const said = parts.map((n, i) => {
    if (!n) return null;
    const [one, many] = UNITS[i];
    const words = (n === 1 ? [...one, ...many] : [...many, ...one]).map(escape).join('|');
    return `${n}\\s*(?:${words})`;
  }).filter(Boolean);
  if (!said.length) said.push(`0\\s*(?:${UNITS[2][1].map(escape).join('|')})`);
  return new RegExp(`^\\s*${said.join('\\s*(?:,|und|and)?\\s*')}`, 'i');
}

/** Strips the spoken time at the start of `rest` when it says `seconds`; else returns `rest` unchanged. */
function stripSpoken(rest: string, seconds: number): string {
  const m = spokenPattern(seconds).exec(rest);
  return m ? rest.slice(m[0].length).trim() : rest;
}

/**
 * A whole line that only says the time in some other language ("1 minute et 3 secondes"): the timestamp's
 * numbers in order, a few words, nothing else. Only checked on the line right after a timestamp.
 */
function isSpokenLine(line: string, seconds: number): boolean {
  const t = Math.floor(seconds);
  const parts = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].filter((n, i) => n || (i === 2 && !t));
  const nums = line.match(/\d+/g)?.map(Number) ?? [];
  if (nums.length !== parts.length || nums.some((n, i) => n !== parts[i])) return false;
  const rest = line.replace(/\d+/g, ' ');
  return /^[\p{L}\s,.]*$/u.test(rest) && rest.split(/\s+/).filter(Boolean).length <= parts.length + 1;
}

// no word boundary after the seconds: the spoken time may follow without a space ("0:033 seconds")
const LEADING_TIME = /^((?:\d+:)?\d{1,2}:\d{2})/;

/**
 * Parses a transcript copied from YouTube's "Show transcript" panel. Accepts a timestamp on its own line
 * followed by text, "0:19 text" on one line, the panel's glued copy with a spoken time ("0:1919 secondsfirst line",
 * or the spoken time on a line of its own), and WebVTT/SRT cue timings ("00:00:19.000 --> …").
 */
export function parseTranscript(text: string): Cue[] {
  const cues: Cue[] = [];
  let pending: number | null = null;
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    if (!line || line === 'WEBVTT' || /^\d+$/.test(line)) continue; // SRT cue numbers
    const vtt = /^(\S+)\s+-->\s+\S+/.exec(line);
    if (vtt) { pending = toSeconds(vtt[1].replace(',', '.')); continue; }
    const own = toSeconds(line);
    if (own !== null) { pending = own; continue; }
    // the spoken time on its own line, right after the timestamp; the caption text follows it, so a line followed
    // by the next timestamp is the caption itself, even when it starts with the same number
    if (pending !== null && (stripSpoken(line, pending) === '' || isSpokenLine(line, pending))) {
      const next = lines.slice(n + 1).find(Boolean);
      if (next !== undefined && toSeconds(next) === null && !LEADING_TIME.test(next)) continue;
    }
    const lead = LEADING_TIME.exec(line);
    if (lead) {
      const time = toSeconds(lead[1])!;
      const rest = stripSpoken(line.slice(lead[0].length), time).trim();
      if (rest) { cues.push({ time, text: rest }); pending = null; } else pending = time;
      continue;
    }
    if (pending !== null) { cues.push({ time: pending, text: stripSpoken(line, pending) }); pending = null; }
    else if (cues.length) cues[cues.length - 1].text += ' ' + line;
  }
  return cues.sort((a, b) => a.time - b.time);
}

/**
 * How many timed lines a pasted text holds. Used before taking over the clipboard: fewer than three means it
 * is something else that happened to be copied (a link, a lyric line), not a transcript.
 */
export const MIN_TRANSCRIPT_LINES = 3;
export function countTranscriptLines(text: string): number {
  return parseTranscript(text).length;
}

const isNoise = (text: string) => /^\s*[[(♪].*[\])♪]?\s*$/.test(text) || /^\s*\[?(music|musik|applause|applaus)\]?\s*$/i.test(text);

// ---- matching -------------------------------------------------------------------------

function words(text: string): string[] {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ß\s]/g, ' ').split(/\s+/).filter(Boolean);
}

/** How well a transcript cue matches the start of a lyric line: share of the line's first words found, in order-insensitive fashion. */
export function similarity(cueText: string, line: string): number {
  const want = words(line).slice(0, 6);
  if (!want.length) return 0;
  const have = new Set(words(cueText));
  return want.filter((w) => have.has(w)).length / want.length;
}

const MATCH_THRESHOLD = appConfig.generator.matchThreshold;

function lineScore(cueText: string, lines: string[]): number {
  if (!lines.length) return 0;
  return Math.max(similarity(cueText, lines[0]), lines[1] ? similarity(cueText, `${lines[0]} ${lines[1]}`) : 0);
}

/** Typical seconds per sung line: median gap between consecutive caption lines (captions are roughly one line each). */
function secondsPerLine(cues: Cue[], fallback: number): number {
  const gaps = cues.slice(1).map((c, i) => c.time - cues[i].time).filter((g) => g > 0.5 && g < 15).sort((a, b) => a - b);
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
  const linesBefore = blocks.reduce<number[]>((acc, b, i) => [...acc, (acc[i] ?? 0) + Math.max(1, b.lines.length)], [0]);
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
          const cand: Node = { matches: prev.matches + 1, cost: prev.cost + miss + Math.abs(Math.log(Math.max(actual, 0.1) / Math.max(expected, 0.1))), prev: [p, k] };
          if (better(cand, node)) node = cand;
        }
      }
      best[i].set(j, node);
    }
  }
  let end: [number, number] | null = null, top: Node | undefined;
  best.forEach((m, i) => m.forEach((n, j) => { if (better(n, top)) { top = n; end = [i, j]; } }));
  const result: (number | null)[] = blocks.map(() => null);
  for (let at: [number, number] | null = end; at; at = best[at[0]].get(at[1])!.prev) result[at[0]] = at[1];
  return result;
}

// ---- timing only (transcript in another language) ---------------------------------------

/** Lines a section is sung with: lines inside SongBeamer repeat marks "|: … :|" count twice. */
export function sungLineCount(lines: string[]): number {
  let n = 0, inRepeat = false;
  for (const l of lines) {
    if (/^\s*\|:/.test(l)) inRepeat = true;
    n += inRepeat ? 2 : 1;
    if (/:\|\s*$/.test(l)) inRepeat = false;
  }
  return n;
}

interface Gap { from: number; to: number }

/** Instrumental stretches between sung captions: a run of noise captions ([Music]) up to the next sung caption. */
function instrumentalGaps(all: Cue[]): Gap[] {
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

const overlap = (gaps: Gap[], a: number, b: number) => gaps.reduce((s, g) => s + Math.max(0, Math.min(b, g.to) - Math.max(a, g.from)), 0);

/**
 * Captions where a repeated passage begins (a chorus coming back): the caption and at least the next two match
 * captions elsewhere in the song, one for one, while the caption before does not. Language-independent: the
 * captions are compared with each other, not with the lyrics.
 */
export function repeatStructure(cues: Cue[], minApart: number): { start: boolean[]; inside: boolean[] } {
  const sets = cues.map((c) => new Set(words(c.text)));
  const same = (a: number, b: number, min = 0.6) => {
    if (a < 0 || b < 0 || a >= cues.length || b >= cues.length) return false;
    const x = sets[a], y = sets[b];
    if (!x.size || !y.size) return false;
    let inter = 0;
    for (const w of x) if (y.has(w)) inter++;
    return (2 * inter) / (x.size + y.size) >= min;
  };
  // the first caption must match closely: captions split the same lines differently each time, and a caption
  // ending one line and starting the next would otherwise pass as the start of the repeat
  const far = (j: number, k: number) => Math.abs(cues[k].time - cues[j].time) >= minApart;
  const start = cues.map((_, j) => cues.some((_, k) => far(j, k)
    && same(j, k, 0.8) && same(j + 1, k + 1) && same(j + 2, k + 2) && !same(j - 1, k - 1)));
  // part of a repeated passage, not only one shared phrase: the neighbouring caption repeats along with it
  const inside = cues.map((_, j) => !start[j] && cues.some((_, k) => far(j, k) && same(j, k) && (same(j - 1, k - 1) || same(j + 1, k + 1))));
  return { start, inside };
}

/**
 * Places each section's start on a transcript caption by timing alone, for a transcript whose words cannot be
 * matched (most often: the video is sung in another language than the lyrics). The sections share the sung time
 * by their line counts; a start right after an instrumental stretch ([Music]) and, for repeated sections, a start
 * inside captions that come back later in the song are preferred. Returns indices into the sung (non-noise) cues.
 */
export function alignByTiming(blocks: LyricsBlock[], all: Cue[]): TimingAlignment {
  const none = { starts: blocks.map(() => null), again: [] };
  const cues = all.filter((c) => !isNoise(c.text));
  const lines = blocks.map((b) => (b.lines.length ? sungLineCount(b.lines) : 0));
  const total = lines.reduce((a, b) => a + b, 0);
  if (cues.length < 3 || !total) return none;
  const t0 = cues[0].time;
  const lastSung = cues[cues.length - 1].time;
  const trailing = all.find((c) => c.time > lastSung && isNoise(c.text));
  const vocalEnd = trailing ? trailing.time : lastSung + secondsPerLine(cues, 4);
  const gaps = instrumentalGaps(all).filter((g) => g.from > t0 && g.to <= lastSung);
  const sungTime = (a: number, b: number) => b - a - overlap(gaps, a, b);
  const perLine = sungTime(t0, vocalEnd) / total;
  const before = lines.reduce<number[]>((acc, n, i) => [...acc, acc[i] + n], [0]);
  // pace misfit: how far a stretch is from its share of lines, relative to its length (zero-length tolerant)
  const pace = (a: number, b: number, n: number) => {
    const expected = n * perLine;
    return Math.abs(sungTime(a, b) - expected) / (expected + 2 * perLine);
  };
  // any break in the singing ([Music], even a short one) is a likely section boundary
  const afterGap = cues.map((c) => gaps.some((g) => g.to === c.time));
  // an instrumental stretch inside a section (not right before the next one) is unlikely
  const gapInside = (a: number, b: number) => gaps.filter((g) => g.from > a && g.to < b && g.to - g.from >= 2 * perLine).length;
  const rep = repeatStructure(cues, 4 * perLine);
  const key = (b: LyricsBlock) => words(b.lines[0] ?? '').join(' ');
  const repeated = blocks.map((b) => b.lines.length > 0 && blocks.filter((o) => o !== b && o.lines.length && key(o) === key(b)).length > 0);
  // a repeated section (chorus) should start where a repeated passage starts; any other section should not start
  // inside one
  const signal = (i: number, j: number) => (afterGap[j] ? 0.4 : 0)
    + (repeated[i] ? (rep.start[j] ? 1 : 0) : rep.start[j] || rep.inside[j] ? -0.5 : 0);
  // Section p from tk to tj with n lines' worth of singing. A repeated section may be sung twice or three times in
  // a row in the video (a chorus the lyrics list once); a section sung once should not swallow a repeated passage.
  const span = (p: number, k: number, tk: number, j: number, tj: number, n: number) => {
    let swallowed = 0;
    for (let x = k + 1; x < j; x++) if (rep.start[x]) swallowed++;
    const fit = repeated[p] && n === lines[p]
      ? Math.min(...[1, 2, 3].map((m) => pace(tk, tj, m * n) + 0.15 * (m - 1)))
      : pace(tk, tj, n) + 0.6 * swallowed;
    return fit + gapInside(tk, tj);
  };

  type Node = { matches: number; cost: number; prev: [number, number] | null };
  const best: Map<number, Node>[] = blocks.map(() => new Map());
  const value = (n: Node) => n.matches - n.cost;
  for (let i = 0; i < blocks.length; i++) {
    if (!lines[i]) continue;
    for (let j = 0; j < cues.length; j++) {
      const tj = cues[j].time;
      let node: Node = { matches: 1, cost: pace(t0, tj, before[i]) - signal(i, j), prev: null };
      for (let p = 0; p < i; p++) {
        for (const [k, prev] of best[p]) {
          if (k >= j) continue;
          const cand: Node = { matches: prev.matches + 1, cost: prev.cost + span(p, k, cues[k].time, j, tj, before[i] - before[p]) - signal(i, j), prev: [p, k] };
          if (value(cand) > value(node)) node = cand;
        }
      }
      best[i].set(j, node);
    }
  }
  let end: [number, number] | null = null, top = -Infinity;
  best.forEach((m, i) => m.forEach((n, j) => {
    // the last start also has to leave its lines' worth of singing before the vocals end
    const v = value(n) - span(i, j, cues[j].time, cues.length, vocalEnd, total - before[i]);
    if (v > top) { top = v; end = [i, j]; }
  }));
  const starts: (number | null)[] = blocks.map(() => null);
  for (let at: [number, number] | null = end; at; at = best[at[0]].get(at[1])!.prev) starts[at[0]] = at[1];
  // repeats of a repeated section inside its own span: the video sings it again right away
  const again: TimingAlignment['again'] = [];
  starts.forEach((j, i) => {
    if (j === null || !repeated[i]) return;
    const next = starts.slice(i + 1).find((x) => x !== null) ?? cues.length;
    for (let x = j + 1; x < next; x++) if (rep.start[x]) again.push({ section: i, cue: x });
  });
  return { starts, again };
}

export interface TimingAlignment {
  /** Index into the sung cues where each section starts, or null. */
  starts: (number | null)[];
  /** A repeated section sung again right after itself in the video: where the repeat starts. */
  again: { section: number; cue: number }[];
}

// ---- generation ----------------------------------------------------------------------

export function generateTrack(input: GenerateInput): GenerateResult {
  const { bpm, meter } = input;
  const barSec = secondsPerBar(bpm, meter);
  const barsPerLine = input.barsPerLine ?? appConfig.generator.barsPerLine;
  const warnings: string[] = [];
  const matched: GenerateResult['matched'] = [];
  const allCues = [...(input.cues ?? [])].sort((a, b) => a.time - b.time);
  const cues = allCues.filter((c) => !isNoise(c.text));

  const blocks = input.blocks.filter((b) => b.lines.length || parseLabel(b.label).known);
  const hasIntro = blocks.length > 0 && parseLabel(blocks[0].label).kind === 'intro';

  const sections: GeneratedSection[] = blocks.map((b) => {
    const info = parseLabel(b.label);
    // a labelled section without lyric lines (Intro, Instrumental, Interlude) is an instrumental part: intro length
    const bars = b.lines.length ? sungLineCount(b.lines) * barsPerLine : input.introBars ?? appConfig.generator.introBars;
    return { kind: info.kind, n: info.n, label: b.label, bars, confidence: 'guessed' as Confidence, lyrics: b.lines.join('\n') || undefined };
  });

  if (!cues.length) {
    if (!hasIntro) sections.unshift({ kind: 'intro', label: 'Intro', bars: input.introBars ?? appConfig.generator.introBars, confidence: 'guessed' });
    if (!input.cues?.length) warnings.push('noTranscript');
    return { sections, matched, warnings };
  }

  let assignment = alignSections(blocks, cues, barSec * barsPerLine);
  // Hardly any lyric line found in the captions (most often a video in another language): place the sections
  // by the transcript's timing instead. Those starts are estimates, so nothing is marked measured.
  let timingOnly = false;
  const lyricSections = blocks.filter((b) => b.lines.length).length;
  if (lyricSections >= 2 && assignment.filter((a) => a !== null).length < 2) {
    const byTiming = alignByTiming(blocks, allCues);
    if (byTiming.starts.some((a) => a !== null)) {
      assignment = byTiming.starts;
      timingOnly = true;
      warnings.push('timingOnly');
      // the video sings a chorus again where the lyrics list it once: give the repeat a section of its own
      for (const { section, cue } of [...byTiming.again].sort((a, b) => b.section - a.section || b.cue - a.cue)) {
        blocks.splice(section + 1, 0, blocks[section]);
        sections.splice(section + 1, 0, { ...sections[section] });
        assignment.splice(section + 1, 0, cue);
        warnings.push('extraRepeat');
      }
    }
  }
  const startCue: (number | null)[] = [...assignment];
  const perLine = secondsPerLine(cues, barSec * barsPerLine);
  /** Bars a section lasts judging by its own captioned lines (start cue to its last line, plus one line), or null. */
  const ownBars = (i: number): number | null => {
    const ci = startCue[i];
    const lines = sections[i].lyrics?.split('\n') ?? [];
    if (ci === null || lines.length < 2 || timingOnly) return null;
    let last = ci, misses = 0;
    for (let j = ci + 1; j < cues.length && misses < 2; j++) {
      if (lines.some((l) => similarity(cues[j].text, l) >= MATCH_THRESHOLD)) { last = j; misses = 0; } else misses++;
    }
    if (last === ci) return null;
    return Math.max(1, Math.round((cues[last].time + perLine - cues[ci].time) / barSec));
  };
  const starts: (number | null)[] = assignment.map((ci, i) => {
    if (ci === null) return null;
    matched.push({ label: blocks[i].label, cue: cues[ci], score: timingOnly ? 0 : lineScore(cues[ci].text, blocks[i].lines) });
    return cues[ci].time;
  });

  const firstMeasured = starts.find((t) => t !== null) ?? null;
  const downbeat = input.downbeat ?? allCues.find((c) => isNoise(c.text))?.time ?? 0;
  if (firstMeasured === null) {
    warnings.push('noMatches');
    if (!hasIntro) sections.unshift({ kind: 'intro', label: 'Intro', bars: input.introBars ?? appConfig.generator.introBars, confidence: 'guessed' });
    return { sections, matched, warnings };
  }

  // Start bars relative to the first downbeat. Singers often start a pickup just before the bar line,
  // so a start is rounded to the nearest bar rather than floored.
  const startBar = starts.map((t) => (t === null ? null : Math.max(0, Math.round((t - downbeat) / barSec))));
  for (let i = 0; i < sections.length; i++) {
    if (startBar[i] !== null) { sections[i].startTime = starts[i]!; }
  }

  // Intro: from the downbeat to the first sung section.
  const firstIdx = startBar.findIndex((b) => b !== null);
  const leadIn = startBar[firstIdx]!;
  if (!hasIntro && firstIdx === 0 && leadIn > 0) {
    sections.unshift({ kind: 'intro', label: 'Intro', bars: leadIn, confidence: input.downbeat !== undefined ? 'measured' : 'inferred' });
    startBar.unshift(0);
    startCue.unshift(null);
  } else if (hasIntro && startBar[0] === null) {
    startBar[0] = 0;
  }

  // An instrumental stretch ([Music] captions) of two bars or more right before a found start, with no
  // instrumental section in the lyrics there, becomes an interlude of its own instead of padding the section before.
  const gaps = instrumentalGaps(allCues);
  for (let i = sections.length - 1; i > 0; i--) {
    const at = sections[i].startTime;
    if (at === undefined || startBar[i] === null) continue;
    const gap = gaps.find((g) => g.to === at);
    const prevKnown = startBar.slice(0, i).reduce<number>((b, v) => (v !== null ? v : b), -1);
    const instrumentalBefore = ['intro', 'instrumental', 'interlude'].includes(sections[i - 1].kind);
    if (!gap || instrumentalBefore || at - gap.from < 2 * barSec) continue;
    const bar = Math.round((gap.from - downbeat) / barSec);
    if (bar <= prevKnown || bar >= startBar[i]!) continue;
    sections.splice(i, 0, { kind: 'interlude', label: 'Interlude', bars: startBar[i]! - bar, confidence: 'inferred', startTime: gap.from });
    startBar.splice(i, 0, bar);
    startCue.splice(i, 0, null);
  }

  // End of the song: explicit, else the last section runs to where the singing stops (the [Music] after the last
  // sung caption), when the transcript shows that.
  const endBar = input.end !== undefined
    ? Math.round((input.end - downbeat) / barSec)
    : null;
  const lastSung = cues[cues.length - 1].time;
  const vocalEnd = allCues.find((c) => c.time > lastSung && isNoise(c.text))?.time;
  const vocalEndBar = vocalEnd !== undefined ? Math.round((vocalEnd - downbeat) / barSec) : null;

  // Fill bars between known starts; gaps with several unmatched sections are split by line count.
  const known = startBar.map((b, i) => (b !== null ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < known.length; k++) {
    const from = known[k];
    const to = k + 1 < known.length ? known[k + 1] : sections.length;
    const nextStart = k + 1 < known.length ? startBar[to]! : endBar;
    const span = to - from;
    if (nextStart === null) {
      // after the last measured start: the measured section keeps its line estimate
      for (let i = from; i < to; i++) sections[i].confidence = i === from && sections[i].startTime !== undefined ? 'inferred' : 'guessed';
      const own = ownBars(from);
      const toVocalEnd = own === null && span === 1 && to === sections.length && vocalEndBar !== null && vocalEndBar > startBar[from]!;
      if (own !== null) sections[from].bars = own;
      else if (toVocalEnd) sections[from].bars = vocalEndBar - startBar[from]!;
      if (to === sections.length && !toVocalEnd) warnings.push('endUnknown');
      continue;
    }
    const total = nextStart - startBar[from]!;
    if (total <= 0) { warnings.push('orderMismatch'); continue; }
    if (total < span) {
      // fewer bars than sections between two matched starts: the captions and the lyric order disagree.
      // Keep the line-count guesses for the whole gap instead of squeezing a section out of existence.
      warnings.push('orderMismatch');
      for (let i = from; i < to; i++) sections[i].confidence = 'guessed';
      continue;
    }
    if (span === 1) {
      sections[from].bars = total;
      if (sections[from].confidence !== 'measured') sections[from].confidence = sections[from].kind === 'intro' && sections[from].confidence === 'inferred' ? 'inferred' : 'measured';
    } else {
      // The section whose start was found may still show its length through its own captioned lines;
      // then only the rest of the gap is shared out by line count.
      const own = ownBars(from);
      const first = own !== null && own < total - (span - 1) ? own : null;
      const rest = first !== null ? from + 1 : from;
      if (first !== null) { sections[from].bars = first; sections[from].confidence = 'inferred'; }
      const remaining = total - (first ?? 0);
      const weights = sections.slice(rest, to).map((s) => Math.max(1, (s.lyrics ? sungLineCount(s.lyrics.split('\n')) : 0) || 2));
      const sum = weights.reduce((a, b) => a + b, 0);
      let used = 0;
      for (let i = rest; i < to; i++) {
        // every later section of the gap keeps at least one bar (remaining >= sections left is guaranteed above)
        const left = to - 1 - i;
        const bars = i === to - 1 ? remaining - used : Math.min(Math.max(1, Math.round((remaining * weights[i - rest]) / sum)), remaining - used - left);
        sections[i].bars = bars;
        sections[i].confidence = 'inferred';
        used += bars;
      }
      warnings.push('splitInferred');
    }
  }
  for (const s of sections) if (s.kind === 'intro' && s.bars > 0 && s.confidence === 'guessed' && hasIntro) s.confidence = 'inferred';
  if (timingOnly) for (const s of sections) if (s.confidence === 'measured' && s.kind !== 'intro') s.confidence = 'inferred';

  return { sections, matched, warnings: [...new Set(warnings)] };
}
