// Checks a page cue before it leaves for EventSong: only what EventSong knows, nothing missing, nothing extra. Used by
// this app's server for what a browser sends it, and by the browser for what it sends to a hub on the same computer.

import { appConfig } from './app-config';
import { MAX_AHEAD, PLAY_ID, type CueSection, type NextSection, type PageCue, type PlayedSection } from './page-cue';
import type { CueSong } from './page-cue-tracker';
import { SECTION_KINDS } from './track';

type Raw = Record<string, unknown>;
const limits = appConfig.server.pageCue;
/** Limits of PageCue.aliveMs, the same in EventSong. */
const MIN_ALIVE_MS = 1000;
const MAX_ALIVE_MS = 60_000;

const invalid = (what: string) => new Error(`Invalid cue: ${what}`);

function count(value: unknown, what: string, max: number, min = 0): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw invalid(what);
  return value;
}

/** Which song of the agenda a cue is about, the same three numbers as in EventSong. */
const songOf = (raw: Raw): Pick<PageCue, 'songId' | 'arrangementId' | 'position'> => ({
  songId: count(raw.songId, 'song', Number.MAX_SAFE_INTEGER, 1),
  arrangementId: count(raw.arrangementId, 'arrangement', Number.MAX_SAFE_INTEGER),
  position: count(raw.position, 'position', limits.maxPosition, 1),
});

/** Whether cues can name this song. Not so for an old copy of a service on the device that lacks one of the numbers. */
export function canNameSong(song: Partial<CueSong>): boolean {
  try {
    songOf(song);
    return true;
  } catch {
    return false;
  }
}

function section(raw: unknown): CueSection {
  const { kind, n } = (typeof raw === 'object' && raw !== null ? raw : {}) as Raw;
  const known = SECTION_KINDS.find((k) => k === kind);
  if (!known) throw invalid('section');
  return n === undefined ? { kind: known } : { kind: known, n: count(n, 'section number', limits.maxSectionNumber, 1) };
}

const played = (raw: unknown): PlayedSection => ({
  ...section(raw),
  index: count((raw as Raw).index, 'section index', appConfig.limits.maxSections),
});

const upcoming = (raw: unknown): NextSection => ({
  ...played(raw),
  inMs: count((raw as Raw).inMs, 'time', limits.maxAheadMs),
});

/** The plan after the next section: later and later. */
function plan(raw: unknown, next: NextSection | undefined): NextSection[] {
  if (!next || !Array.isArray(raw) || raw.length > MAX_AHEAD) throw invalid('plan');
  const ahead = raw.map(upcoming);
  if (ahead.some(({ inMs }, i) => inMs <= (ahead[i - 1] ?? next).inMs)) throw invalid('plan');
  return ahead;
}

/** The cue as it is sent on; throws when something is wrong with it. EventSong checks it again. */
export function checkPageCue(body: object): PageCue {
  const raw = body as Raw;
  const { play, sections } = raw;
  if (typeof play !== 'string' || !PLAY_ID.test(play)) throw invalid('play');
  if (sections !== undefined && (!Array.isArray(sections) || sections.length > limits.maxSections))
    throw invalid('sections');
  const next = raw.next === undefined ? undefined : upcoming(raw.next);
  const ahead = raw.ahead === undefined || raw.stop === true ? [] : plan(raw.ahead, next);
  return {
    ...songOf(raw),
    play,
    seq: count(raw.seq, 'number', limits.maxSeq, 1),
    ...(raw.start === true && { start: true, sections: (sections ?? []).map(section) }),
    ...(raw.now !== undefined && { now: played(raw.now) }),
    ...(next && { next }),
    ...(ahead.length > 0 && { ahead }),
    ...(raw.aliveMs !== undefined &&
      raw.stop !== true && { aliveMs: count(raw.aliveMs, 'alive time', MAX_ALIVE_MS, MIN_ALIVE_MS) }),
    ...(raw.stop === true && { stop: true }),
  };
}

/** The cue after it has waited: its sections are that much nearer. Of those that are due by now the latest is next. */
export function agedCue({ next, ahead = [], ...cue }: PageCue, ms: number): PageCue {
  if (!next) return cue;
  const plan = [next, ...ahead].map((s) => ({ ...s, inMs: Math.max(0, Math.round(s.inMs - ms)) }));
  const due = plan.findLastIndex((s) => s.inMs === 0);
  const [first, ...rest] = plan.slice(Math.max(0, due));
  return { ...cue, next: first, ...(rest.length > 0 && { ahead: rest }) };
}
