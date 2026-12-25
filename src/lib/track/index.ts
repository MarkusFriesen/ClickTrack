// The track model. Import from "@/lib/track"; the files in this folder import from each other directly.

export {
  SECTION_KINDS,
  TRACK_SECTION_KINDS,
  type SectionKind,
  METERS,
  type MeterName,
  type Section,
  type RampBars,
  type Ramp,
  type Track,
  MAX_BARS,
  CUE_LEAD_BARS,
  isMeterName,
  isSectionKind,
} from './types';
export { type Meter, parseMeter, pulseGrid, tickSeconds, secondsPerBar } from './meter';
export { MIN_BPM, MAX_BPM, clampBpm, sameBpm, convertBpm } from './bpm';
export { CLICK_LEVELS, type ClickLevel, clickLevels, toggleClick, normalizeClicks, sectionClicks } from './clicks';
export {
  MIN_COUNT_GAP_SECONDS,
  MIN_PICKUP_GAP_SECONDS,
  type CountStyle,
  countStyle,
  countInBars,
  countWord,
} from './count-in';
export {
  sectionMeter,
  sectionBpm,
  hasOwnValues,
  type RampInfo,
  sectionRamp,
  rampTempo,
  tempoAt,
  hasSectionChanges,
  hasOnlyEndRamp,
} from './sections';
export {
  totalBars,
  durationSeconds,
  type PlayPosition,
  remainingSeconds,
  formatDuration,
  sectionSeconds,
  sectionsSeconds,
} from './duration';
export {
  proposedEndTempo,
  minimizeTrack,
  setSectionValues,
  setSectionRamp,
  sameKindSections,
  applyToSameKind,
  scaleTempo,
  songBpmForSection,
} from './edit';
export {
  SECTION_SHORT,
  sectionShort,
  sectionChange,
  type TempoPair,
  tempoPairs,
  transitionTo,
  type ChangeSummary,
  changeSummary,
} from './summary';
export { type Part, trackParts, partOf, nextPartStart, barsBefore, type Switch, partSwitches } from './parts';
export { normalizeTrack } from './normalize';
