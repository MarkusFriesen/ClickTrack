// The words of a song as slides for the beamer: which text belongs to which section of the track, and where it is cut.

import { appConfig } from '../app-config';
import { parseLabel, type LyricsBlock, type SongLyrics } from '../generate/lyrics';
import type { Section, Track } from '../track';

/** The lines shown together. */
export type Slide = string[];

type Text = Pick<LyricsBlock, 'lines' | 'pages'>;

/** Lines in as few slides as possible, about equally long, none longer than `max`. */
function splitEvenly(lines: readonly string[], max: number): Slide[] {
  const count = Math.ceil(lines.length / max);
  return Array.from({ length: count }, (_, i) =>
    lines.slice(Math.round((i * lines.length) / count), Math.round(((i + 1) * lines.length) / count)),
  );
}

/** Page breaks are slide breaks. Without any, a long text is split by its number of lines. */
export function toSlides({ lines, pages }: Text): Slide[] {
  const { maxLines, maxPageLines } = appConfig.beamer;
  if (!pages?.length) return splitEvenly(lines, maxLines);
  const starts = [0, ...pages];
  return starts.flatMap((from, i) => splitEvenly(lines.slice(from, starts[i + 1]), maxPageLines));
}

/** A line as the editor's text field would have it (see parseLyricsText), to find a track's text in the file. */
const plain = (line: string) =>
  line
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The track's own text of a section, with the page breaks of the place in the file where the same lines stand. That may
 * be a part of a block: a pre-chorus which the file has inside the verse.
 */
function withPages(lines: string[], blocks: readonly LyricsBlock[]): Text {
  const want = lines.map(plain);
  for (const block of blocks) {
    const have = block.lines.map(plain);
    for (let at = 0; at + want.length <= have.length; at++) {
      if (!want.every((line, i) => line === have[at + i])) continue;
      const pages = block.pages?.map((p) => p - at).filter((p) => p > 0 && p < want.length);
      return { lines, pages };
    }
  }
  return { lines };
}

type Named = Pick<Section, 'kind' | 'n'>;

/**
 * The file's text for section i of a track without lyrics (recorded, or entered by hand): the block with the same name.
 * Where only one side has numbers the blocks are counted, as many as there are of the kind.
 */
function blockFor(sections: readonly Named[], i: number, blocks: readonly LyricsBlock[]): Text | undefined {
  const { kind, n } = sections[i];
  const ofKind = blocks
    .map((block) => ({ block, name: parseLabel(block.label) }))
    .filter(({ block, name }) => name.known && name.kind === kind && block.lines.length);
  /** The one for the how-manieth section like this it is; the last one again when the file has fewer. */
  const inTurn = (found: typeof ofKind, like: (s: Named) => boolean) =>
    found[Math.min(sections.slice(0, i).filter(like).length, found.length - 1)]?.block;

  const exact = ofKind.filter(({ name }) => name.n === n);
  if (exact.length) return inTurn(exact, (s) => s.kind === kind && s.n === n);
  if (n === undefined) return inTurn(ofKind, (s) => s.kind === kind);
  const unnumbered = ofKind.filter(({ name }) => name.n === undefined);
  // another verse has other words, another chorus rarely does
  return kind === 'verse' ? unnumbered[n - 1]?.block : inTurn(unnumbered, (s) => s.kind === kind);
}

/**
 * The slides of every section of the track (none: nothing to show). The text in the track counts, because its sections
 * were made from it; the song's file adds the page breaks, and the words of sections that have no text.
 */
export function songSlides({ sections }: Pick<Track, 'sections'>, lyrics: SongLyrics | null | undefined): Slide[][] {
  const blocks = lyrics?.blocks ?? [];
  return sections.map((s, i) => {
    if (s.kind === 'empty') return [];
    const own = (s.lyrics ?? '').split('\n').filter((line) => line.trim());
    const text = own.length ? withPages(own, blocks) : blockFor(sections, i, blocks);
    return text ? toSlides(text) : [];
  });
}
