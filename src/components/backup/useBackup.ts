'use client';

import { useState } from 'react';
import { backupFileName, type RestoreMode, type RestoreReport } from '@/lib/backup';
import { ApiError, api } from '@/lib/client/api';
import type { MessageKey } from '@/lib/i18n';

function errorKey(err: unknown, restoring: boolean): MessageKey {
  const status = err instanceof ApiError ? err.status : null;
  if (status === 0) return 'needsNetwork';
  if (status === 403) return 'backup_notAllowed';
  if (restoring && status === 413) return 'backup_tooLarge';
  if (restoring && status === 422) return 'backup_unreadable';
  return 'error_generic';
}

/** Hands a file to the browser's download. */
function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // some browsers read it only after the click
}

/** The backup file that was picked, and how it compares with what is saved now. */
export interface PickedBackup {
  file: File;
  report: RestoreReport;
}

type Busy = 'download' | RestoreMode | null;

/** Downloading a backup, and restoring one: pick a file, see what it would do, then decide. */
export function useBackup(onRestored: () => void, onApiError: (err: unknown) => void) {
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [picked, setPicked] = useState<PickedBackup | null>(null);
  /** What the last restore wrote. */
  const [done, setDone] = useState<{ back: number; replaced: number; settings: number } | null>(null);

  const run = async (what: Exclude<Busy, null>, action: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    setDone(null);
    try {
      await action();
    } catch (err) {
      setError(errorKey(err, what !== 'download'));
      onApiError(err);
    } finally {
      setBusy(null);
    }
  };

  return {
    busy,
    error,
    picked,
    done,
    download: () => run('download', async () => saveFile(await api.backup(), backupFileName(new Date()))),
    pick: (file: File) => {
      setPicked(null);
      return run('check', async () => setPicked({ file, report: await api.restoreBackup(file, 'check') }));
    },
    cancel: () => {
      setPicked(null);
      setError(null);
    },
    restore: (mode: 'missing' | 'all') =>
      run(mode, async () => {
        if (!picked) return;
        const { tracks, options } = await api.restoreBackup(picked.file, mode);
        setPicked(null);
        const replacing = mode === 'all';
        setDone({
          back: tracks.missing,
          replaced: replacing ? tracks.changed : 0,
          settings: options.missing + (replacing ? options.changed : 0),
        });
        onRestored();
      }),
  };
}
