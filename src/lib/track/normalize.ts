// Validation of untrusted track data.

import { appConfig } from '../app-config';
import { MIN_BPM, MAX_BPM, round2 } from './bpm';
import { minimizeTrack } from './edit';
import { type Track, isMeterName, type Section, isSectionKind, MAX_BARS } from './types';

/** An untrusted tempo: throws outside the limits, else rounded to two decimals. */
function parseBpm(raw: unknown): number {
  const bpm = Number(raw);
  if (typeof raw === 'boolean' || !Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM)
    throw new Error(`BPM must be between ${MIN_BPM} and ${MAX_BPM}`);
  return round2(bpm);
}

/** Validates and normalises untrusted track data (API bodies, IndexedDB, imports). Throws on invalid input. */
export function normalizeTrack(raw: unknown): Track {
  if (typeof raw !== 'object' || raw === null) throw new Error('Track must be an object');
  const r = raw as Record<string, unknown>;
  const bpm = Number(r.bpm);
  if (!Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM)
    throw new Error(`BPM must be between ${MIN_BPM} and ${MAX_BPM}`);
  if (!isMeterName(r.meter)) throw new Error('Unknown time signature');
  if (!Array.isArray(r.sections) || r.sections.length > appConfig.limits.maxSections)
    throw new Error(`Sections must be a list (max. ${appConfig.limits.maxSections})`);
  const sections: Section[] = r.sections.map((s: unknown) => {
    const o = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
    if (!isSectionKind(o.kind)) throw new Error('Unknown section');
    const bars = Number(o.bars);
    if (!Number.isInteger(bars) || bars < 1 || bars > MAX_BARS) throw new Error(`Bars must be 1–${MAX_BARS}`);
    const section: Section = { kind: o.kind, bars };
    const n = Number(o.n);
    if (o.n !== undefined && o.n !== null && Number.isInteger(n) && n > 0 && n < 100) section.n = n;
    if (typeof o.lyrics === 'string' && o.lyrics.trim())
      section.lyrics = o.lyrics.slice(0, appConfig.limits.maxLyricsChars);
    // own time, tempo and gradual change (null counts as absent)
    if (o.meter !== undefined && o.meter !== null) {
      if (!isMeterName(o.meter)) throw new Error('Unknown time signature');
      section.meter = o.meter;
    }
    if (o.bpm !== undefined && o.bpm !== null) section.bpm = parseBpm(o.bpm);
    if (o.ramp !== undefined && o.ramp !== null) {
      const rr = (typeof o.ramp === 'object' ? o.ramp : {}) as Record<string, unknown>;
      const rampBars = appConfig.limits.rampBarsChoices.find((b) => b === rr.bars);
      if (rampBars === undefined)
        throw new Error(`A gradual change must take ${appConfig.limits.rampBarsChoices.join(', ')} bars`);
      section.ramp = { bars: rampBars };
      if (rr.to !== undefined && rr.to !== null) section.ramp.to = parseBpm(rr.to);
    }
    return section;
  });
  return minimizeTrack({ bpm: Math.round(bpm * 100) / 100, meter: r.meter, sections });
}
