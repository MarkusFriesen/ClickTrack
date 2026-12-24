// A live recording of a song's sections, kept on the device until it is saved in the editor or discarded.
// Recording works offline; the draft waits here for the editor (saving needs the network).

import type { MeterName, Section } from '@/lib/track';
import { idbDelete } from './idb';
import { getPref, setPref } from './offline';

export interface RecordDraft {
  songId: number;
  arrangementId: number;
  bpm: number;
  meter: MeterName;
  sections: Section[];
  recordedAt: string;
}

const key = (songId: number, arrangementId: number) => `rec-draft-${songId}-${arrangementId}`;

export const loadDraft = (songId: number, arrangementId: number) =>
  getPref<RecordDraft | null>(key(songId, arrangementId), null);
export const saveDraft = (d: RecordDraft) => setPref(key(d.songId, d.arrangementId), d);
export const deleteDraft = (songId: number, arrangementId: number) =>
  idbDelete('prefs', key(songId, arrangementId)).catch(() => undefined);

// "Check in the editor": the editor opened next inserts the draft at once instead of only offering it.
let applyNext: string | null = null;
export function requestApply(songId: number, arrangementId: number): void {
  applyNext = key(songId, arrangementId);
}
/** True once, for the song a recording was just handed over for. */
export function takeApplyRequest(songId: number, arrangementId: number): boolean {
  const yes = applyNext === key(songId, arrangementId);
  applyNext = null;
  return yes;
}
