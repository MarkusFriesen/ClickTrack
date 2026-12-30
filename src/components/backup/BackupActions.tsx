'use client';

import { useEffect, useRef } from 'react';
import { IconDownload, IconUpload } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import { RestoreChoice } from './RestoreChoice';
import { useBackup } from './useBackup';

/**
 * Download the backup; pick one, compare it, and restore it. One button leads: the download, or on an empty server the
 * restore, or once a backup is picked the choice what to take from it.
 */
export function BackupActions({
  online,
  empty,
  onRestored,
  onApiError,
}: {
  online: boolean;
  /** There is no clicktrack to download. */
  empty: boolean;
  onRestored: () => void;
  onApiError: (err: unknown) => void;
}) {
  const { t, plural } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  const { busy, error, picked, done, download, pick, cancel, restore } = useBackup(onRestored, onApiError);
  // the buttons of the choice are gone after a restore: go on at the result
  useEffect(() => {
    if (done) result.current?.focus();
  }, [done]);
  const off = !online || busy !== null;
  return (
    <section className="backup-actions" aria-label={t('backup_section')}>
      <div className="backup-buttons" data-tour="backup-actions">
        <button
          className={`btn${empty || picked ? '' : ' primary'}`}
          onClick={() => void download()}
          disabled={off || empty}
        >
          <IconDownload size={20} />
          {busy === 'download' ? t('busy') : t('backup_download')}
        </button>
        <button
          className={`btn${empty && !picked ? ' primary' : ''}`}
          ref={restoreButton}
          onClick={() => input.current?.click()}
          disabled={off}
        >
          <IconUpload size={20} />
          {busy === 'check' ? t('busy') : t(picked ? 'backup_other' : 'backup_restore')}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void pick(file);
          e.target.value = '';
        }}
      />
      {picked && (
        <RestoreChoice
          report={picked.report}
          busy={busy}
          off={off}
          onRestore={restore}
          onCancel={() => {
            cancel();
            restoreButton.current?.focus();
          }}
        />
      )}
      {error && (
        <p className="error" role="alert">
          {t(error)}
        </p>
      )}
      {done && (
        <p className="backup-done" role="status" tabIndex={-1} ref={result}>
          {[
            t('backup_done'),
            done.back > 0 && plural('backup_done_back', done.back),
            done.replaced > 0 && plural('backup_done_replaced', done.replaced),
            done.settings > 0 && plural('backup_done_settings', done.settings),
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
    </section>
  );
}
