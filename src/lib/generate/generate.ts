// Automatic track generation: section order from the lyrics structure, bar counts from a pasted
// YouTube transcript (timestamped lines) matched against the lyrics, converted to bars at the song's tempo.
// Every bar count says how it was found, so the editor can show what was measured and what was guessed.

import { appConfig } from '../app-config';
import { secondsPerBar } from '../track';
import { barOf, fillBars, type Recording, type Slot } from './fill-bars';
import { parseLabel, type LyricsBlock } from './lyrics';
import { alignSections, lineScore } from './matching';
import { instrumentalGaps, sungLineCount } from './sung';
import { alignByTiming } from './timing';
import { isNoise, type Cue } from './transcript';
import type { GeneratedSection, GenerateInput, GenerateResult } from './types';

const INSTRUMENTAL_KINDS: readonly string[] = ['intro', 'instrumental', 'interlude'];

const introBars = (input: GenerateInput) => input.introBars ?? appConfig.generator.introBars;
const guessedIntro = (input: GenerateInput): GeneratedSection => ({
  kind: 'intro',
  label: 'Intro',
  bars: introBars(input),
  confidence: 'guessed',
});

/** A section as the lyrics alone suggest it: its kind, and its length guessed from its lines. */
function guessSection(block: LyricsBlock, input: GenerateInput, barsPerLine: number): GeneratedSection {
  const info = parseLabel(block.label);
  // a labelled section without lyric lines (Intro, Instrumental, Interlude) is an instrumental part: intro length
  const bars = block.lines.length ? sungLineCount(block.lines) * barsPerLine : introBars(input);
  const lyrics = block.lines.join('\n') || undefined;
  return { kind: info.kind, n: info.n, label: block.label, bars, confidence: 'guessed', lyrics };
}

interface Placement {
  block: LyricsBlock;
  section: GeneratedSection;
  cue: number | null;
}

/** Finds the caption each section starts at: by its words, else by the transcript's timing alone. */
function placeSections(
  blocks: LyricsBlock[],
  sections: GeneratedSection[],
  cues: Cue[],
  allCues: Cue[],
  lineSeconds: number,
  warnings: string[],
): { placed: Placement[]; timingOnly: boolean } {
  const place = (assignment: (number | null)[]): Placement[] =>
    blocks.map((block, i) => ({ block, section: sections[i], cue: assignment[i] }));
  const byWords = alignSections(blocks, cues, lineSeconds);
  const lyricSections = blocks.filter((b) => b.lines.length).length;
  if (lyricSections < 2 || byWords.filter((a) => a !== null).length >= 2)
    return { placed: place(byWords), timingOnly: false };

  // Hardly any lyric line found in the captions (most often a video in another language): place the sections
  // by the transcript's timing instead. Those starts are estimates, so nothing is marked measured.
  const byTiming = alignByTiming(blocks, allCues);
  if (!byTiming.starts.some((a) => a !== null)) return { placed: place(byWords), timingOnly: false };
  warnings.push('timingOnly');
  const placed = place(byTiming.starts);
  // the video sings a chorus again where the lyrics list it once: give the repeat a section of its own
  for (const { section, cue } of [...byTiming.again].sort((a, b) => b.section - a.section || b.cue - a.cue)) {
    const first = placed[section];
    placed.splice(section + 1, 0, { block: first.block, section: { ...first.section }, cue });
    warnings.push('extraRepeat');
  }
  return { placed, timingOnly: true };
}

/** Intro: from the downbeat to the first sung section. */
function addIntro(slots: Slot[], hasIntro: boolean, downbeatGiven: boolean): void {
  const first = slots.findIndex((s) => s.startBar !== null);
  const leadIn = slots[first].startBar!;
  if (!hasIntro && first === 0 && leadIn > 0) {
    const confidence = downbeatGiven ? 'measured' : 'inferred';
    slots.unshift({ section: { kind: 'intro', label: 'Intro', bars: leadIn, confidence }, cue: null, startBar: 0 });
  } else if (hasIntro && slots[0].startBar === null) {
    slots[0].startBar = 0;
  }
}

/**
 * An instrumental stretch ([Music] captions) of two bars or more right before a found start, with no
 * instrumental section in the lyrics there, becomes an interlude of its own instead of padding the section before.
 */
function addInterludes(slots: Slot[], rec: Recording): void {
  const gaps = instrumentalGaps(rec.allCues);
  for (let i = slots.length - 1; i > 0; i--) {
    const { startBar, section } = slots[i];
    const at = section.startTime;
    if (at === undefined || startBar === null) continue;
    const gap = gaps.find((g) => g.to === at);
    if (!gap || INSTRUMENTAL_KINDS.includes(slots[i - 1].section.kind) || at - gap.from < 2 * rec.barSec) continue;
    const prevKnown = slots.slice(0, i).reduce((b, s) => s.startBar ?? b, -1);
    const bar = barOf(rec, gap.from);
    if (bar <= prevKnown || bar >= startBar) continue;
    const interlude: GeneratedSection = {
      kind: 'interlude',
      label: 'Interlude',
      bars: startBar - bar,
      confidence: 'inferred',
      startTime: gap.from,
    };
    slots.splice(i, 0, { section: interlude, cue: null, startBar: bar });
  }
}

/** What is known only from the context: a labelled intro is never a pure guess, timing alone never measures. */
function settleConfidence(sections: GeneratedSection[], hasIntro: boolean, timingOnly: boolean): void {
  for (const s of sections) {
    if (s.kind === 'intro' && s.bars > 0 && s.confidence === 'guessed' && hasIntro) s.confidence = 'inferred';
    if (timingOnly && s.confidence === 'measured' && s.kind !== 'intro') s.confidence = 'inferred';
  }
}

export function generateTrack(input: GenerateInput): GenerateResult {
  const barSec = secondsPerBar(input.bpm, input.meter);
  const barsPerLine = input.barsPerLine ?? appConfig.generator.barsPerLine;
  const lineSeconds = barSec * barsPerLine;
  const warnings: string[] = [];
  const allCues = [...(input.cues ?? [])].sort((a, b) => a.time - b.time);
  const cues = allCues.filter((c) => !isNoise(c.text));

  const blocks = input.blocks.filter((b) => b.lines.length || parseLabel(b.label).known);
  const hasIntro = blocks.length > 0 && parseLabel(blocks[0].label).kind === 'intro';
  const guessed = blocks.map((b) => guessSection(b, input, barsPerLine));
  const withIntro = (sections: GeneratedSection[]) => (hasIntro ? sections : [guessedIntro(input), ...sections]);

  if (!cues.length) {
    if (!input.cues?.length) warnings.push('noTranscript');
    return { sections: withIntro(guessed), matched: [], warnings };
  }

  const { placed, timingOnly } = placeSections(blocks, guessed, cues, allCues, lineSeconds, warnings);
  const matched: GenerateResult['matched'] = placed.flatMap(({ block, cue }) =>
    cue === null
      ? []
      : [
          {
            label: block.label,
            cue: cues[cue],
            score: timingOnly ? 0 : lineScore(cues[cue].text, block.lines),
          },
        ],
  );
  if (!matched.length) {
    warnings.push('noMatches');
    return { sections: withIntro(placed.map((p) => p.section)), matched, warnings };
  }

  const downbeat = input.downbeat ?? allCues.find((c) => isNoise(c.text))?.time ?? 0;
  const rec: Recording = { cues, allCues, barSec, downbeat, end: input.end, lineSeconds, timingOnly };
  // Start bars relative to the first downbeat. Singers often start a pickup just before the bar line,
  // so a start is rounded to the nearest bar rather than floored.
  const slots: Slot[] = placed.map(({ section, cue }) => {
    if (cue === null) return { section, cue, startBar: null };
    section.startTime = cues[cue].time;
    return { section, cue, startBar: Math.max(0, barOf(rec, cues[cue].time)) };
  });
  addIntro(slots, hasIntro, input.downbeat !== undefined);
  addInterludes(slots, rec);
  fillBars(slots, rec, warnings);

  const sections = slots.map((s) => s.section);
  settleConfidence(sections, hasIntro, timingOnly);
  return { sections, matched, warnings: [...new Set(warnings)] };
}
