// Reads a transcript pasted from YouTube into timed lines.

export interface Cue {
  time: number;
  text: string;
}

const TIME = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d+))?$/;

/**
 * "m:ss" or "h:mm:ss", either with a fraction ("0:19.5"), to seconds; null when it is not a time. The app's one time
 * parser.
 */
export function toSeconds(stamp: string): number | null {
  const m = TIME.exec(stamp.trim());
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number(`0.${m[4]}`) : 0);
}

/**
 * The spoken form YouTube's transcript panel puts after each timestamp for screen readers ("3 seconds",
 * "1 minute, 3 seconds", "2 Minuten, 3 Sekunden"). Copying the panel takes it along, either on a line of its own
 * or glued to the time and the text ("0:033 seconds[Music]").
 */
const UNITS: [singular: string[], plural: string[]][] = [
  [
    ['hour', 'stunde', 'std.'],
    ['hours', 'stunden', 'std.'],
  ],
  [
    ['minute', 'min.'],
    ['minutes', 'minuten', 'min.'],
  ],
  [
    ['second', 'sekunde', 'sek.'],
    ['seconds', 'sekunden', 'sek.'],
  ],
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
  const said = parts
    .map((n, i) => {
      if (!n) return null;
      const [one, many] = UNITS[i];
      const words = (n === 1 ? [...one, ...many] : [...many, ...one]).map(escape).join('|');
      return `${n}\\s*(?:${words})`;
    })
    .filter(Boolean);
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
    if (vtt) {
      pending = toSeconds(vtt[1].replace(',', '.'));
      continue;
    }
    const own = toSeconds(line);
    if (own !== null) {
      pending = own;
      continue;
    }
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
      if (rest) {
        cues.push({ time, text: rest });
        pending = null;
      } else pending = time;
      continue;
    }
    if (pending !== null) {
      cues.push({ time: pending, text: stripSpoken(line, pending) });
      pending = null;
    } else if (cues.length) cues[cues.length - 1].text += ' ' + line;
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

export const isNoise = (text: string) =>
  /^\s*[[(♪].*[\])♪]?\s*$/.test(text) || /^\s*\[?(music|musik|applause|applaus)\]?\s*$/i.test(text);
