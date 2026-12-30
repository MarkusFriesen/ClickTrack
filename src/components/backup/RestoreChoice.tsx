'use client';

import { useEffect, useRef } from 'react';
import type { RestoreMode, RestoreReport } from '@/lib/backup';
import { type MessageKey, useI18n } from '@/lib/i18n';

/** What the button that only adds would write, in words. */
function missingLabel({ tracks, options }: RestoreReport): MessageKey {
  if (options.missing === 0) return 'backup_take_missing';
  return tracks.missing > 0 ? 'backup_take_missing_both' : 'backup_take_missing_settings';
}

/** What the button that also replaces would write, in words. */
function replaceLabel({ tracks, options }: RestoreReport): MessageKey {
  if (tracks.missing + options.missing > 0) return tracks.changed > 0 ? 'backup_take_all' : 'backup_take_all_settings';
  if (options.changed === 0) return 'backup_take_changed';
  return tracks.changed > 0 ? 'backup_take_changed_both' : 'backup_take_changed_settings';
}

/** What a picked backup holds compared with the clicktracks here, and the choice what to take from it. */
export function RestoreChoice({
  report,
  busy,
  off,
  onRestore,
  onCancel,
}: {
  report: RestoreReport;
  busy: 'download' | RestoreMode | null;
  off: boolean;
  onRestore: (mode: 'missing' | 'all') => Promise<void>;
  onCancel: () => void;
}) {
  const { t, plural, dateTime } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  // the choice appears after the comparison: bring it to the reader, also of a screen reader
  useEffect(() => box.current?.focus(), []);

  const { tracks, options, unreadable } = report;
  const settings = options.missing + options.changed;
  const missing = tracks.missing + options.missing > 0;
  const changed = tracks.changed + options.changed > 0;
  // a plate is lit where the restore would write something
  const rows = [
    { count: tracks.missing, text: plural('backup_missing', tracks.missing), lit: tracks.missing > 0 },
    { count: tracks.changed, text: plural('backup_changed', tracks.changed), lit: tracks.changed > 0 },
    { count: tracks.same, text: plural('backup_same', tracks.same), lit: false },
    ...(settings > 0
      ? [{ count: settings, text: plural('backup_settings', settings), note: t('backup_settings_what'), lit: true }]
      : []),
  ];
  const hint = changed
    ? 'backup_replace_hint'
    : missing
      ? null
      : unreadable > 0
        ? 'backup_nothing_else'
        : 'backup_nothing';
  return (
    <div className="restore" role="group" aria-labelledby="restore-title" tabIndex={-1} ref={box}>
      <h2 id="restore-title">
        {t('backup_from', { date: dateTime(report.createdAt, { dateStyle: 'long', timeStyle: 'short' }) })}
      </h2>
      <ul>
        {rows.map(({ count, text, note, lit }) => (
          <li key={text}>
            <span className={`plate${lit ? ' on' : ''}`}>{count}</span>
            <span>
              {text}
              {note && <small>{note}</small>}
            </span>
          </li>
        ))}
      </ul>
      {unreadable > 0 && <p className="error">{plural('backup_damaged', unreadable)}</p>}
      {hint && <p className="hint">{t(hint)}</p>}
      {tracks.newer > 0 && <p className="restore-newer">{plural('backup_newer', tracks.newer)}</p>}
      <div className="backup-buttons">
        {missing && (
          <button className="btn primary" onClick={() => void onRestore('missing')} disabled={off}>
            {busy === 'missing' ? t('busy') : t(missingLabel(report))}
          </button>
        )}
        {changed && (
          <button className="btn danger" onClick={() => void onRestore('all')} disabled={off}>
            {busy === 'all' ? t('busy') : t(replaceLabel(report))}
          </button>
        )}
        <button className="btn quiet" onClick={onCancel} disabled={busy !== null}>
          {t(missing || changed ? 'backup_cancel' : 'close')}
        </button>
      </div>
    </div>
  );
}
