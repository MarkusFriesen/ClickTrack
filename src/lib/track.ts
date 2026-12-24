// A track is data, not audio: tempo, time signature and an ordered list of sections with
// their length in bars. The engine plays it as clicks plus spoken count-in and cues.

import { appConfig } from './app-config';

/** The sections that are announced, in the order the app lists them. Each has a recorded word. */
export const SECTION_KINDS = [
  'intro', 'verse', 'prechorus', 'chorus', 'bridge',
  'instrumental', 'interlude', 'tag', 'outro', 'ending',
] as const;
/**
 * Every section a track can have. 'empty' plays its bars like any other but is never announced: for bars that belong to
 * the part before them, such as a single 2/4 bar at the end of a verse in 4/4.
 */
export const TRACK_SECTION_KINDS = [...SECTION_KINDS, 'empty'] as const;
export type SectionKind = (typeof TRACK_SECTION_KINDS)[number];

export const METERS = ['2/4', '3/4', '4/4', '5/4', '6/8', '9/8', '12/8'] as const;
export type MeterName = (typeof METERS)[number];

export interface Section {
  kind: SectionKind;
  /** Verse 1, Verse 2 …; spoken on beat 2 of the cue bar. */
  n?: number;
  bars: number;
  /** Lyrics of this section, kept from the generator for the editor (not used for playback). */
  lyrics?: string;
  /** Own time signature; absent = the song's. Never stored equal to the song's (see minimizeTrack). */
  meter?: MeterName;
  /**
   * Own tempo, in the unit of this section's meter (see Meter.ticksPerTempo); absent = the song's tempo at the same
   * 8th-note speed (72 in a 4/4 song is 144 in a 6/8 section). Never stored equal to what it would inherit.
   */
  bpm?: number;
  /** A gradual tempo change over the last bars of this section (see sectionRamp). */
  ramp?: Ramp;
}

/** Allowed lengths of a gradual tempo change, in bars. */
export type RampBars = (typeof appConfig.limits.rampBarsChoices)[number];

export interface Ramp {
  /** The tempo moves over the last this many bars of the section (never more than the section has). */
  bars: RampBars;
  /** Last section only: the tempo reached at the end of the song, in the section's unit. Elsewhere the target is the
   *  next section's tempo. */
  to?: number;
}

export interface Track {
  bpm: number;
  meter: MeterName;
  sections: Section[];
}

export interface Meter {
  num: number;
  den: number;
  compound: boolean;
  /** 8th-note ticks per beat: 2 in x/4, 3 in compound meters (dotted quarter). The tempo counts this beat. */
  ticksPerBeat: number;
  /** 8th-note ticks per tempo beat: x/4 counts quarters (2); x/8 counts 8th notes (1), like common metronome
   *  apps: 190 BPM in 6/8 = 190 8ths a minute, a bar every 1.9 s. */
  ticksPerTempo: number;
  beats: number;
  ticks: number;
}

export const MIN_BPM = appConfig.limits.minBpm;
export const MAX_BPM = appConfig.limits.maxBpm;
export const MAX_BARS = appConfig.limits.maxBars;
/** A cue is spoken this many bars before its section starts (on beat 1 of the bar before it). */
export const CUE_LEAD_BARS = appConfig.playback.cueLeadBars;

export function isMeterName(value: unknown): value is MeterName {
  return typeof value === 'string' && (METERS as readonly string[]).includes(value);
}

export function isSectionKind(value: unknown): value is SectionKind {
  return typeof value === 'string' && (TRACK_SECTION_KINDS as readonly string[]).includes(value);
}

export function parseMeter(name: MeterName): Meter {
  const [num, den] = name.split('/').map(Number);
  const compound = den === 8 && num % 3 === 0;
  const ticksPerBeat = compound ? 3 : 2;
  const beats = compound ? num / 3 : num;
  const ticks = beats * ticksPerBeat;
  return { num, den, compound, ticksPerBeat, ticksPerTempo: compound ? 1 : 2, beats, ticks };
}

/**
 * The clicks of a bar that sound (and show) as even beats, depending on the song's 8th-note setting:
 * - x/4: always the quarters; with 8ths on, quiet 8th clicks sound in between.
 * - x/8 with 8ths on: every 8th is an even click, only the first accented (6/8 = six clicks).
 * - x/8 with 8ths off: only the dotted quarters (6/8 = two clicks, on 1 and 4).
 */
export function pulseGrid(m: Meter, eighths: boolean): { pulses: number; ticksPerPulse: number } {
  const ticksPerPulse = m.compound && eighths ? 1 : m.ticksPerBeat;
  return { pulses: m.ticks / ticksPerPulse, ticksPerPulse };
}

/** How one click of the bar sounds; tapping a beat plate steps through them in this order. */
export const CLICK_LEVELS = ['accent', 'normal', 'mute'] as const;
export type ClickLevel = (typeof CLICK_LEVELS)[number];

/**
 * The level of every 8th-note tick of the bar. A song keeps one entry per tick (not per plate), so turning 8th notes
 * on or off in 6/8 keeps what was chosen for 1 and 4. null, or a pattern saved for another meter, is the default:
 * the first click accented, every other one normal.
 */
export function clickLevels(pattern: readonly ClickLevel[] | null | undefined, m: Meter): ClickLevel[] {
  if (pattern && pattern.length === m.ticks) return [...pattern];
  return Array.from({ length: m.ticks }, (_, i) => (i === 0 ? 'accent' : 'normal'));
}

/** The pattern after tapping the plate on this tick: accent → normal → mute → accent. null when it is the default again. */
export function toggleClick(pattern: readonly ClickLevel[] | null | undefined, m: Meter, tick: number): ClickLevel[] | null {
  const next = clickLevels(pattern, m);
  next[tick] = CLICK_LEVELS[(CLICK_LEVELS.indexOf(next[tick]) + 1) % CLICK_LEVELS.length];
  const def = clickLevels(null, m);
  return next.every((l, i) => l === def[i]) ? null : next;
}

/** Validates an untrusted click pattern (API bodies, IndexedDB). Throws on invalid input; null stays null. */
export function normalizeClicks(raw: unknown): ClickLevel[] | null {
  if (raw === null) return null;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 12 || !raw.every((l) => (CLICK_LEVELS as readonly unknown[]).includes(l))) {
    throw new Error('clicks must be a list of accent, normal or mute');
  }
  return raw as ClickLevel[];
}

/** Shortest gap between two spoken count-in numbers; a number word needs about this long to be understood. */
export const MIN_COUNT_GAP_SECONDS = appConfig.playback.minCountGapSeconds;

/** Seconds of one 8th-note tick at this tempo. */
export function tickSeconds(bpm: number, m: Meter): number {
  return 60 / bpm / m.ticksPerTempo;
}

/** Fast 6/8 speaks "4 5 6" on three 8ths in a row only while an 8th lasts at least this long (about 214 BPM). */
export const MIN_PICKUP_GAP_SECONDS = appConfig.playback.minPickupGapSeconds;

/**
 * How the count-in is spoken:
 * - beats: every beat, the first bar opens with the last number ("4 2 3 4"; 9/8 and 12/8 when fast: "3 2 3", "4 2 3 4").
 * - eighths: x/8 slow enough (an 8th at least MIN_COUNT_GAP_SECONDS) counts every 8th ("6 2 3 4 5 6").
 * - pickup: fast 6/8, "6 · · 4 5 6 | 1 · · 4 5 6": the number of 8ths up front, the 8th grid right before each downbeat.
 * - pairs: very fast 6/8, two bars counted as one 4-count ("4 · · 2 · · | 3 · · 4 · ·"); needs a 2-bar count-in.
 */
export type CountStyle = 'beats' | 'eighths' | 'pickup' | 'pairs';

export function countStyle(m: Meter, bpm: number): CountStyle {
  if (!m.compound) return 'beats';
  const ts = tickSeconds(bpm, m);
  // every 8th only while there is time to say it and the numbers go no higher than 8 (the recorded words)
  if (ts >= MIN_COUNT_GAP_SECONDS && m.ticks <= 8) return 'eighths';
  if (m.beats !== 2) return 'beats';
  return ts >= MIN_PICKUP_GAP_SECONDS ? 'pickup' : 'pairs';
}

/** Count-in bars that are played: a 1-bar count-in of very fast 6/8 becomes 2 bars (one count of 4 over the pair). */
export function countInBars(m: Meter, bpm: number, countIn: number): number {
  return countIn === 1 && countStyle(m, bpm) === 'pairs' ? 2 : countIn;
}

/** The number spoken on this 8th tick of count-in bar `bar` (0 = the first count-in bar), or null. */
export function countWord(m: Meter, bpm: number, bar: number, tick: number): string | null {
  const style = countStyle(m, bpm);
  if (style === 'pickup') {
    if (tick === 0) return bar === 0 ? String(m.ticks) : '1';
    return tick >= m.ticks - 3 ? String(tick + 1) : null;
  }
  if (style === 'pairs') {
    if (tick % m.ticksPerBeat) return null;
    const n = bar * m.beats + tick / m.ticksPerBeat;      // dotted quarters since the count-in started
    return n === 0 ? '4' : String((n % 4) + 1);
  }
  const every = style === 'eighths' ? 1 : m.ticksPerBeat;
  if (tick % every) return null;
  const n = tick / every;
  return String(bar === 0 && n === 0 ? m.ticks / every : n + 1);
}

export const clampBpm = (bpm: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm) || appConfig.playback.defaultBpm));

export function totalBars(track: Pick<Track, 'sections'>): number {
  return track.sections.reduce((sum, s) => sum + s.bars, 0);
}

/** Seconds for the whole track (count-in excluded), with each section's time, tempo and gradual change. */
export function durationSeconds(track: Track): number {
  if (!hasSectionChanges(track)) {
    const m = parseMeter(track.meter);
    return totalBars(track) * m.ticks * tickSeconds(track.bpm, m);
  }
  return track.sections.reduce((sum, _s, i) => sum + sectionSeconds(track, i), 0);
}

export function secondsPerBar(bpm: number, meter: MeterName): number {
  const m = parseMeter(meter);
  return m.ticks * tickSeconds(bpm, m);
}

/** Where playback is (as in the engine's frame). */
export interface PlayPosition { countIn: boolean; bar: number; tick: number; sectionIndex: number; barInSection: number }

/**
 * Seconds until a playing track ends: the rest of the current bar, the rest of the count-in, the rest of the
 * current section and all sections after it. A manual jump changes this; it is recomputed on every frame.
 */
export function remainingSeconds(track: Track, pos: PlayPosition): number {
  if (hasSectionChanges(track)) {
    const i = pos.sectionIndex;
    const later = track.sections.reduce((sum, _s, j) => sum + (j > i ? sectionSeconds(track, j) : 0), 0);
    if (!track.sections[i]) return later;
    if (!pos.countIn) return sectionSeconds(track, i, pos.barInSection, pos.tick) + later;
    // the count-in plays in the meter and tempo of the section the song starts from
    const cm = parseMeter(sectionMeter(track, i));
    return (cm.ticks - pos.tick - pos.bar * cm.ticks) * tickSeconds(sectionBpm(track, i), cm) + sectionSeconds(track, i) + later;
  }
  const m = parseMeter(track.meter);
  const ts = tickSeconds(track.bpm, m);
  const rest = (from: number) => track.sections.slice(from).reduce((n, s) => n + s.bars, 0);
  let fullBars: number;
  if (pos.countIn) fullBars = -pos.bar + rest(pos.sectionIndex);          // count-in bars after this one, then the song
  else fullBars = Math.max(0, (track.sections[pos.sectionIndex]?.bars ?? 0) - pos.barInSection) + rest(pos.sectionIndex + 1);
  return (m.ticks - pos.tick) * ts + fullBars * m.ticks * ts;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Short mark for strips: In, V1, PC, C, Br, Tag … */
export const SECTION_SHORT: Record<SectionKind, string> = {
  intro: 'In', verse: 'V', prechorus: 'PC', chorus: 'C', bridge: 'Br',
  instrumental: 'Inst', interlude: 'Int', tag: 'Tag', outro: 'Out', ending: 'End', empty: '–',
};

export function sectionShort(s: Pick<Section, 'kind' | 'n'>): string {
  return SECTION_SHORT[s.kind] + (s.n ? String(s.n) : '');
}

// ---- time and tempo per section ------------------------------------------------------------
// A section plays in its own meter and tempo when it has them, else in the song's. Changes happen where a section
// starts; a gradual change (ramp) moves the tempo over the section's last bars towards the next section's tempo, or
// on the last section towards ramp.to. All tempos are in the unit of their own meter (x/4 quarters, x/8 8ths).

const round2 = (bpm: number) => Math.round(bpm * 100) / 100;
/** A tempo within the limits, to two decimals (how tempos are stored). */
const limitBpm = (bpm: number) => round2(Math.min(MAX_BPM, Math.max(MIN_BPM, bpm)));

/** Two tempos are the same when they agree to two decimals (how tempos are stored). */
export function sameBpm(a: number, b: number): boolean {
  return round2(a) === round2(b);
}

/** Tempo `bpm` counted in meter `from`, expressed in meter `to` at the same 8th-note speed (72 in 4/4 = 144 in 6/8, and back). */
export function convertBpm(bpm: number, from: MeterName, to: MeterName): number {
  const a = parseMeter(from).ticksPerTempo, b = parseMeter(to).ticksPerTempo;
  return a === b ? bpm : (bpm * a) / b;
}

/** The time signature section i plays in: its own, else the song's. */
export function sectionMeter(track: Track, i: number): MeterName {
  return track.sections[i]?.meter ?? track.meter;
}

/** The tempo section i starts at, in its own meter's unit: its own, else the song's at the same 8th-note speed. */
export function sectionBpm(track: Track, i: number): number {
  return track.sections[i]?.bpm ?? convertBpm(track.bpm, track.meter, sectionMeter(track, i));
}

/** The section has its own time or tempo (a lit plate). */
export function hasOwnValues(s: Section): boolean {
  return s.meter !== undefined || s.bpm !== undefined;
}

/** A gradual change as it plays (see sectionRamp). */
export interface RampInfo {
  /** Bars the change takes (at most the section's length) and the 1-based bar of the section where it begins. */
  bars: number;
  startBar: number;
  /** The section's tempo and the target, both in this section's unit; the target is reached on the next section's first click. */
  from: number;
  to: number;
  /** The target as it is shown: the next section's tempo in its own unit, or the end tempo on the last section. */
  shown: number;
  /** true: the end of the song (ramp.to); false: towards the next section. */
  end: boolean;
  faster: boolean;
}

/** The gradual change at the end of section i, or null when it has none or it would not change the tempo. */
export function sectionRamp(track: Track, i: number): RampInfo | null {
  const s = track.sections[i];
  if (!s?.ramp) return null;
  const from = sectionBpm(track, i);
  const end = i === track.sections.length - 1;
  let to: number, shown: number;
  if (end) {
    if (s.ramp.to === undefined) return null;
    to = shown = s.ramp.to;
  } else {
    shown = sectionBpm(track, i + 1);
    to = convertBpm(shown, sectionMeter(track, i + 1), sectionMeter(track, i));
  }
  if (sameBpm(to, from)) return null;
  const bars = Math.max(1, Math.min(s.ramp.bars, s.bars));
  return { bars, startBar: s.bars - bars + 1, from, to, shown, end, faster: to > from };
}

/**
 * The tempo of one 8th-note tick inside a gradual change (bar 1-based in the section, tick 0-based in the bar). The
 * tempo moves linearly over the change's n ticks; tick k (0 … n-1 from the change's first bar line) lasts as long as
 * the tempo halfway through it: from + (to - from) · (k + ½) / n. So the tempo leaves `from` at the change's first
 * bar line and reaches `to` exactly on the next section's first click (or the end of the song).
 */
export function rampTempo(r: RampInfo, m: Meter, bar: number, tick: number): number {
  const n = r.bars * m.ticks;
  const k = Math.min(n - 1, Math.max(0, (bar - r.startBar) * m.ticks + tick));
  return r.from + ((r.to - r.from) * (k + 0.5)) / n;
}

/** The tempo the given tick of section i plays at (bar 1-based, tick 0-based), the gradual change included. */
export function tempoAt(track: Track, i: number, bar: number, tick: number): number {
  const r = sectionRamp(track, i);
  if (r && bar >= r.startBar) return rampTempo(r, parseMeter(sectionMeter(track, i)), bar, tick);
  return sectionBpm(track, i);
}

/** Seconds from the given tick of section i (bar 1-based, tick 0-based; default its start) to the section's end. */
export function sectionSeconds(track: Track, i: number, bar = 1, tick = 0): number {
  const s = track.sections[i];
  if (!s) return 0;
  const m = parseMeter(sectionMeter(track, i));
  const r = sectionRamp(track, i);
  const at = (bar - 1) * m.ticks + tick;                             // ticks of the section already played
  const rampAt = r ? (r.startBar - 1) * m.ticks : s.bars * m.ticks;   // first tick of the gradual change
  let sec = Math.max(0, rampAt - at) * tickSeconds(sectionBpm(track, i), m);
  if (r) for (let k = Math.max(0, at - rampAt); k < r.bars * m.ticks; k++) sec += tickSeconds(rampTempo(r, m, r.startBar, k), m);
  return sec;
}

/** The song changes time or tempo somewhere: a section with its own values, or a gradual change. */
export function hasSectionChanges(track: Track): boolean {
  return track.sections.some((s, i) => hasOwnValues(s) || sectionRamp(track, i) !== null);
}

/** The song's only change is a gradual change at its very end (the song otherwise looks plain). */
export function hasOnlyEndRamp(track: Track): boolean {
  const last = track.sections.length - 1;
  return last >= 0 && sectionRamp(track, last) !== null
    && track.sections.every((s, i) => !hasOwnValues(s) && (i === last || sectionRamp(track, i) === null));
}

/** What changes where section `to` follows section `from`: its meter and/or tempo where they differ (tempo compared at the same 8th-note speed), null where not. */
export function sectionChange(track: Track, from: number, to: number): { meter: MeterName | null; bpm: number | null } {
  const fm = sectionMeter(track, from), tm = sectionMeter(track, to), tb = sectionBpm(track, to);
  return { meter: fm === tm ? null : tm, bpm: sameBpm(convertBpm(tb, tm, fm), sectionBpm(track, from)) ? null : tb };
}

export interface TempoPair { meter: MeterName; bpm: number; /** The song's own pair ("Wie das Lied"). */ song: boolean }

/** The distinct time/tempo pairs the song plays in: the song's own first, then the sections' in order of appearance. */
export function tempoPairs(track: Track): TempoPair[] {
  const out: TempoPair[] = [{ meter: track.meter, bpm: track.bpm, song: true }];
  track.sections.forEach((_s, i) => {
    const meter = sectionMeter(track, i), bpm = sectionBpm(track, i);
    if (!out.some((p) => p.meter === meter && sameBpm(p.bpm, bpm))) out.push({ meter, bpm, song: false });
  });
  return out;
}

/** The click pattern section i plays: the song's pattern in sections in the song's meter, the default accents elsewhere. */
export function sectionClicks(track: Track | null, i: number, pattern: readonly ClickLevel[] | null | undefined): readonly ClickLevel[] | null {
  if (!track || sectionMeter(track, i) === track.meter) return pattern ?? null;
  return null;
}

/** The end tempo proposed for a gradual change at the end of section i (appConfig.editor.endTempoShare of its tempo, whole BPM). */
export function proposedEndTempo(track: Track, i = track.sections.length - 1): number {
  return limitBpm(Math.round(sectionBpm(track, i) * appConfig.editor.endTempoShare));
}

/** The largest allowed ramp length that fits into a section of `bars` bars and is not longer than `want`. */
function fitRampBars(want: number, bars: number): RampBars {
  const cap = Math.min(want, bars);
  const choices = appConfig.limits.rampBarsChoices;
  return [...choices].reverse().find((b) => b <= cap) ?? choices[0];
}

/**
 * The track stored minimal: an own meter or tempo equal to what the section would inherit is removed, a ramp is
 * capped at the section's length (to the largest allowed length that fits), ramp.to is kept on the last section only,
 * and a ramp that would not change the tempo is removed. Expects valid values (see normalizeTrack).
 */
export function minimizeTrack(track: Track): Track {
  const last = track.sections.length - 1;
  const sections = track.sections.map((s) => {
    if (s.meter === undefined && s.bpm === undefined && s.ramp === undefined) return s;
    const out: Section = { ...s };
    if (out.meter === track.meter) delete out.meter;
    if (out.bpm !== undefined && sameBpm(out.bpm, convertBpm(track.bpm, track.meter, out.meter ?? track.meter))) delete out.bpm;
    return out;
  });
  const result: Track = { ...track, sections };
  // ramps last: the target depends on the next section's (already minimal) values
  sections.forEach((s, i) => {
    if (!s.ramp) return;
    // A ramp with an end tempo is the slow-down at the end of the song. When its section is no longer the last
    // one (moved up, or a section added after it) it is dropped; it must not turn into a gradual change toward
    // whatever follows now.
    if (s.ramp.to !== undefined && i !== last) { delete s.ramp; return; }
    const ramp: Ramp = { bars: fitRampBars(s.ramp.bars, s.bars) };
    if (i === last && s.ramp.to !== undefined) ramp.to = s.ramp.to;
    s.ramp = ramp;                     // s is a copy made above
    if (!sectionRamp(result, i)) delete s.ramp;
  });
  return result;
}

const replaceSection = (track: Track, i: number, s: Section): Track =>
  minimizeTrack({ ...track, sections: track.sections.map((x, j) => (j === i ? s : x)) });

/**
 * Section i with its own meter and/or tempo set (a value) or back to the song's (null); undefined leaves a value as it
 * is. A new meter in the other family keeps an own tempo at the same 8th-note speed. Returns the minimised track.
 */
export function setSectionValues(track: Track, i: number, values: { meter?: MeterName | null; bpm?: number | null }): Track {
  const s = track.sections[i];
  if (!s) return track;
  const next: Section = { ...s };
  if (values.meter !== undefined) {
    const meter = values.meter ?? track.meter;
    if (values.bpm === undefined && next.bpm !== undefined) next.bpm = limitBpm(convertBpm(next.bpm, sectionMeter(track, i), meter));
    if (values.meter === null) delete next.meter; else next.meter = values.meter;
  }
  if (values.bpm === null) delete next.bpm;
  else if (values.bpm !== undefined) next.bpm = limitBpm(values.bpm);
  return replaceSection(track, i, next);
}

/**
 * Section i with a gradual change over its last `bars` bars, or none (null). On the last section the end tempo is
 * `to`, else the one it had, else proposedEndTempo; elsewhere the target is the next section. Returns the minimised
 * track (a change towards the same tempo is not kept).
 */
export function setSectionRamp(track: Track, i: number, ramp: { bars: RampBars; to?: number } | null): Track {
  const s = track.sections[i];
  if (!s) return track;
  const next: Section = { ...s };
  if (!ramp) delete next.ramp;
  else if (i === track.sections.length - 1) next.ramp = { bars: ramp.bars, to: limitBpm(ramp.to ?? s.ramp?.to ?? proposedEndTempo(track, i)) };
  else next.ramp = { bars: ramp.bars };
  return replaceSection(track, i, next);
}

/** The other sections of section i's kind: those that still follow the song (targets) and those with values of their own that differ (kept). */
export function sameKindSections(track: Track, i: number): { targets: number[]; kept: number[] } {
  const s = track.sections[i];
  const targets: number[] = [], kept: number[] = [];
  track.sections.forEach((x, j) => {
    if (!s || j === i || x.kind !== s.kind) return;
    if (!hasOwnValues(x)) targets.push(j);
    else if (x.meter !== s.meter || x.bpm !== s.bpm) kept.push(j);
  });
  return { targets, kept };
}

/** Section i's own meter and tempo also for the sections of its kind that still follow the song; the others stay. Minimised. */
export function applyToSameKind(track: Track, i: number): Track {
  const s = track.sections[i];
  if (!s || !hasOwnValues(s)) return track;
  const { targets } = sameKindSections(track, i);
  return minimizeTrack({
    ...track,
    sections: track.sections.map((x, j) => {
      if (!targets.includes(j)) return x;
      const out: Section = { ...x };
      if (s.meter !== undefined) out.meter = s.meter;
      if (s.bpm !== undefined) out.bpm = s.bpm;
      return out;
    }),
  });
}

/**
 * The track played at song tempo `bpm` (a tempo typed on the stage for one service): every own tempo and end tempo
 * scales by the same factor, so the song keeps its shape. A track without own tempos only gets the new song tempo.
 */
export function scaleTempo(track: Track, bpm: number): Track {
  if (!track.sections.some((s) => s.bpm !== undefined || s.ramp?.to !== undefined)) return { ...track, bpm };
  const f = bpm / track.bpm;
  return minimizeTrack({
    ...track,
    bpm,
    sections: track.sections.map((s) => {
      if (s.bpm === undefined && s.ramp?.to === undefined) return s;
      const out: Section = { ...s };
      if (out.bpm !== undefined) out.bpm = limitBpm(out.bpm * f);
      if (out.ramp?.to !== undefined) out.ramp = { ...out.ramp, to: limitBpm(out.ramp.to * f) };
      return out;
    }),
  });
}

/**
 * The song tempo that makes section i play at `bpm` (a tempo typed on the stage while that section is selected): the
 * stage keeps one song tempo per service and scales the sections with it (see scaleTempo). Two decimals.
 */
export function songBpmForSection(track: Track, i: number, bpm: number): number {
  return round2((bpm * track.bpm) / sectionBpm(track, i));
}

/** Where section i (not the last) heads at its end: the next section's tempo as shown, the same in this section's unit, and whether that differs. */
export function transitionTo(track: Track, i: number): { shown: number; to: number; same: boolean; faster: boolean } | null {
  if (i < 0 || i >= track.sections.length - 1) return null;
  const shown = sectionBpm(track, i + 1);
  const to = convertBpm(shown, sectionMeter(track, i + 1), sectionMeter(track, i));
  const from = sectionBpm(track, i);
  return { shown, to, same: sameBpm(to, from), faster: to > from };
}

/** What the setlist says about a song's changes: own meters and/or tempos, else only a gradual change at the end, else nothing. */
export type ChangeSummary = 'both' | 'meter' | 'tempo' | 'endSlower' | 'endFaster' | null;

export function changeSummary(track: Track): ChangeSummary {
  const meter = track.sections.some((s) => s.meter !== undefined);
  const tempo = track.sections.some((s) => s.bpm !== undefined);
  if (meter || tempo) return meter && tempo ? 'both' : meter ? 'meter' : 'tempo';
  const end = sectionRamp(track, track.sections.length - 1);
  return end ? (end.faster ? 'endFaster' : 'endSlower') : null;
}

/** An untrusted tempo: throws outside the limits, else rounded to two decimals. */
function parseBpm(raw: unknown): number {
  const bpm = Number(raw);
  if (typeof raw === 'boolean' || !Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM) throw new Error(`BPM must be between ${MIN_BPM} and ${MAX_BPM}`);
  return round2(bpm);
}

/** Validates and normalises untrusted track data (API bodies, IndexedDB, imports). Throws on invalid input. */
export function normalizeTrack(raw: unknown): Track {
  if (typeof raw !== 'object' || raw === null) throw new Error('Track must be an object');
  const r = raw as Record<string, unknown>;
  const bpm = Number(r.bpm);
  if (!Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM) throw new Error(`BPM must be between ${MIN_BPM} and ${MAX_BPM}`);
  if (!isMeterName(r.meter)) throw new Error('Unknown time signature');
  if (!Array.isArray(r.sections) || r.sections.length > appConfig.limits.maxSections) throw new Error(`Sections must be a list (max. ${appConfig.limits.maxSections})`);
  const sections: Section[] = r.sections.map((s: unknown) => {
    const o = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
    if (!isSectionKind(o.kind)) throw new Error('Unknown section');
    const bars = Number(o.bars);
    if (!Number.isInteger(bars) || bars < 1 || bars > MAX_BARS) throw new Error(`Bars must be 1–${MAX_BARS}`);
    const section: Section = { kind: o.kind, bars };
    const n = Number(o.n);
    if (o.n !== undefined && o.n !== null && Number.isInteger(n) && n > 0 && n < 100) section.n = n;
    if (typeof o.lyrics === 'string' && o.lyrics.trim()) section.lyrics = o.lyrics.slice(0, appConfig.limits.maxLyricsChars);
    // own time, tempo and gradual change (null counts as absent)
    if (o.meter !== undefined && o.meter !== null) {
      if (!isMeterName(o.meter)) throw new Error('Unknown time signature');
      section.meter = o.meter;
    }
    if (o.bpm !== undefined && o.bpm !== null) section.bpm = parseBpm(o.bpm);
    if (o.ramp !== undefined && o.ramp !== null) {
      const rr = (typeof o.ramp === 'object' ? o.ramp : {}) as Record<string, unknown>;
      const rampBars = appConfig.limits.rampBarsChoices.find((b) => b === rr.bars);
      if (rampBars === undefined) throw new Error(`A gradual change must take ${appConfig.limits.rampBarsChoices.join(', ')} bars`);
      section.ramp = { bars: rampBars };
      if (rr.to !== undefined && rr.to !== null) section.ramp.to = parseBpm(rr.to);
    }
    return section;
  });
  return minimizeTrack({ bpm: Math.round(bpm * 100) / 100, meter: r.meter, sections });
}
