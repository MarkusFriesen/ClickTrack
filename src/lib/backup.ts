// The backup of all clicktracks: what the server and the backup page tell each other.

import type { MeterName } from './track';

/** One saved clicktrack in the list of the backup page (GET /api/backup/songs). */
export interface SavedTrackSummary {
  songId: number;
  arrangementId: number;
  /** Names from ChurchTools; null when it does not know the song or arrangement (any more), or did not answer. */
  title: string | null;
  arrangement: string | null;
  /** ChurchTools has the song, and this person may change its track. */
  canEdit: boolean;
  bpm: number;
  meter: MeterName;
  /** Parts and bars; 0 for a plain click without sections. */
  parts: number;
  bars: number;
  updatedAt: string;
  updatedBy: string;
}

/**
 * check: only compare. missing: bring back what is not there any more. all: also replace what is different now.
 * Nothing is ever deleted: clicktracks that are not in the backup stay.
 */
export const RESTORE_MODES = ['check', 'missing', 'all'] as const;
export type RestoreMode = (typeof RESTORE_MODES)[number];

export interface RestoreCounts {
  /** In the backup, but not here. */
  missing: number;
  /** Here, but different from the backup. */
  changed: number;
  same: number;
}

/** What a backup holds compared with what was here before the restore (POST /api/backup/restore). */
export interface RestoreReport {
  createdAt: string;
  tracks: RestoreCounts & {
    /** Of the changed ones: saved here after the backup was made. */
    newer: number;
  };
  /** 8th notes, click pattern and count-in of the songs. */
  options: RestoreCounts;
  /** Clicktracks of the backup that could not be read, and are left out. */
  unreadable: number;
}

/** clicktrack-backup-2026-12-29.zip, by the calendar day of whoever calls it. */
export function backupFileName(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `clicktrack-backup-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.zip`;
}
