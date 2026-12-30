// Lyrics structure: the ordered sections of a song with their lines, read from a SongBeamer .sng file
// (ChurchTools keeps one per arrangement) or from pasted text with [Verse 1] / "Chorus:" style headings.

import type { SectionKind } from '../track';

export interface LyricsBlock {
  /** Label as written ("Verse 1", "Refrain", "Strophe 2"). */
  label: string;
  lines: string[];
  /** Indexes of the lines that start a new page (not the first one), where the file has page breaks. */
  pages?: number[];
  /** The other languages of a file that has several: per language one line for every one of `lines` ('' = none). */
  translations?: string[][];
}

/** A song's text as its SongBeamer file has it: the sections in the order they are sung, and who owns it. */
export interface SongLyrics {
  blocks: LyricsBlock[];
  /** Copyright and CCLI number, if the file names them. */
  credits?: string;
}

export interface LabelInfo {
  kind: SectionKind;
  n?: number;
  known: boolean;
}

const LABELS: [RegExp, SectionKind][] = [
  [/^(pre[\s-]?(chorus|refrain)|vor[\s-]?refrain|pre)$/, 'prechorus'],
  [/^(verse|vers|strophe|str|v)$/, 'verse'],
  [/^(chorus|refrain|ref|chor|c)$/, 'chorus'],
  [/^(bridge|br(ü|u)cke|br)$/, 'bridge'],
  [/^(intro|vorspiel|einleitung)$/, 'intro'],
  [/^(outro|nachspiel)$/, 'outro'],
  [/^(tag|coda)$/, 'tag'],
  [/^(instrumental|solo|inst)$/, 'instrumental'],
  [/^(interlude|zwischenspiel|turnaround)$/, 'interlude'],
  [/^(ending|end|schluss|ende)$/, 'ending'],
];

/**
 * "Verse 2" → verse 2, "Refrain 2" → chorus 2, "Strophe 1a" → verse 1. Unknown labels become verses, marked unknown.
 */
export function parseLabel(label: string): LabelInfo {
  const clean = label
    .toLowerCase()
    .replace(/[[\]():]/g, ' ')
    .trim();
  const match = /^(.*?)(?:[\s.]*(\d+)[a-z]?)?$/.exec(clean);
  const word = (match?.[1] ?? clean).trim();
  const n = match?.[2] ? Number(match[2]) : undefined;
  for (const [re, kind] of LABELS) if (re.test(word)) return { kind, n, known: true };
  return { kind: 'verse', n, known: false };
}

export function isSectionLabel(line: string): boolean {
  const t = line.trim().replace(/:$/, '');
  if (!t || t.length > 24) return false;
  if (/^\[.*\]$/.test(t)) return true;
  return parseLabel(t).known;
}

/** The copyright line of a SongBeamer file: "© 1995 Someone · CCLI 12345". */
function creditsOf(headers: Map<string, string>): string | undefined {
  const header = (name: string) => headers.get(name)?.trim() ?? '';
  const owner = (header('(c)') || header('rights')).replace(/^(©|\(c\)|copyright)\s*/i, '');
  const ccli = header('ccli').replace(/^ccli\D*/i, '');
  return [owner && `© ${owner}`, ccli && `CCLI ${ccli}`].filter(Boolean).join(' · ') || undefined;
}

/** The sections of a SongBeamer .sng file, see parseSngSong. */
export const parseSng = (text: string): LyricsBlock[] => parseSngSong(text).blocks;

/** With several languages SongBeamer interleaves them line by line: the first one is the text. */
function addPage(block: LyricsBlock, content: string[], langCount: number): void {
  if (!content.length) return;
  if (block.lines.length) (block.pages ??= []).push(block.lines.length);
  block.lines.push(...content.filter((_, i) => i % langCount === 0));
  if (langCount === 1) return;
  block.translations ??= Array.from({ length: langCount - 1 }, () => []);
  block.translations.forEach((lines, k) => {
    for (let i = 0; i < content.length; i += langCount) lines.push(content[i + k + 1] ?? '');
  });
}

/**
 * Parses a SongBeamer .sng file. Blocks are separated by "---" and pages by "--"; a block whose first line is a known
 * label starts a section, unlabeled blocks continue the previous one on a new page.
 * #VerseOrder, when present, gives the sung order (labels may repeat).
 */
export function parseSngSong(text: string): SongLyrics {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const headers = new Map<string, string>();
  let i = 0;
  for (; i < lines.length && lines[i].startsWith('#'); i++) {
    const eq = lines[i].indexOf('=');
    if (eq > 0) headers.set(lines[i].slice(1, eq).toLowerCase(), lines[i].slice(eq + 1));
  }
  const langCount = Math.max(1, Math.floor(Number(headers.get('langcount'))) || 1);
  const credits = creditsOf(headers);
  const song = (blocks: LyricsBlock[]): SongLyrics => (credits ? { blocks, credits } : { blocks });
  const blocks: LyricsBlock[] = [];
  let current: LyricsBlock | null = null;
  let chunk: string[] = [];
  let atBlockStart = true;
  const flush = (endsBlock: boolean) => {
    const newBlock = atBlockStart;
    atBlockStart = endsBlock;
    const content = chunk.map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    chunk = [];
    if (!content.length) return;
    if (newBlock && isSectionLabel(content[0])) {
      current = { label: content[0].replace(/^\[|\]$/g, '').replace(/:$/, ''), lines: [] };
      blocks.push(current);
      content.shift();
    } else if (!current) {
      current = { label: 'Verse', lines: [] };
      blocks.push(current);
    }
    addPage(current, content, langCount);
  };
  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '---') flush(true);
    else if (t === '--') flush(false);
    else chunk.push(lines[i]);
  }
  flush(true);

  const order = headers
    .get('verseorder')
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!order?.length) return song(blocks);
  const byLabel = new Map(blocks.map((b) => [b.label.toLowerCase(), b]));
  const ordered = order.map((label) => byLabel.get(label.toLowerCase()) ?? { label, lines: [] });
  return song(ordered.some((b) => b.lines.length) ? ordered : blocks);
}

/**
 * Parses pasted lyrics: headings like "[Verse 1]", "Chorus:", "Strophe 2" on their own line start a section;
 * blank lines inside a section are ignored. Chord-only lines (e.g. "G  D/F#  Em") are dropped.
 */
export function parseLyricsText(text: string): LyricsBlock[] {
  const blocks: LyricsBlock[] = [];
  let current: LyricsBlock | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (isSectionLabel(line)) {
      current = {
        label: line
          .replace(/^\[|\]$/g, '')
          .replace(/:$/, '')
          .trim(),
        lines: [],
      };
      blocks.push(current);
      continue;
    }
    if (isChordLine(line)) continue;
    if (!current) {
      current = { label: 'Verse 1', lines: [] };
      blocks.push(current);
    }
    current.lines.push(
      line
        .replace(/\[[^\]]*\]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
  }
  return blocks.filter((b) => b.lines.length || parseLabel(b.label).kind !== 'verse');
}

const CHORD = /^[A-H](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-H](#|b)?)?$/;
export function isChordLine(line: string): boolean {
  const tokens = line.split(/\s+/).filter((t) => t && t !== '|' && t !== '-');
  return tokens.length > 0 && tokens.every((t) => CHORD.test(t.replace(/[()]/g, '')));
}
