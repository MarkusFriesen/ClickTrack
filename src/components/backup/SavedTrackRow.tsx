'use client';

import { useEffect, useRef } from 'react';
import type { SavedTrackSummary } from '@/lib/backup';
import { useI18n } from '@/lib/i18n';

/**
 * One saved clicktrack: the song, what the track consists of, who saved it, and its tempo and meter plates. Opens
 * the editor, unless this person may not change the track.
 */
export function SavedTrackRow({
  saved,
  wasOpen,
  online,
  onOpen,
}: {
  saved: SavedTrackSummary;
  /** The person comes back from this song: go on at its row. */
  wasOpen: boolean;
  online: boolean;
  onOpen: () => void;
}) {
  const { t, dateTime } = useI18n();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!wasOpen) return;
    button.current?.focus({ preventScroll: true });
    button.current?.scrollIntoView({ block: 'center' });
  }, [wasOpen]);
  const { title, arrangement, parts, bars, updatedAt, updatedBy } = saved;
  // stays on one line: "2 sections · 16 bars"
  const size = (parts > 0 ? t('row_sections', { count: parts, bars }) : t('row_clickOnly')).replaceAll(' ', '\u00a0');
  const date = dateTime(updatedAt, { day: 'numeric', month: 'short', year: 'numeric' });
  const content = (
    <>
      <span className="t">
        {title ?? t('backup_noTitle', { id: saved.songId })}
        <small>{[title ? arrangement : t('backup_noName'), size].filter(Boolean).join(' · ')}</small>
        <small>{[updatedBy, date].filter(Boolean).join(' · ')}</small>
      </span>
      <span className="plate p">
        {Math.round(saved.bpm)}
        <span className="sr-only"> BPM</span>
      </span>
      <span className="plate p wide">{saved.meter}</span>
    </>
  );
  return (
    <li>
      {saved.canEdit ? (
        <button className="song-row saved-track" ref={button} onClick={onOpen} disabled={!online}>
          {content}
        </button>
      ) : (
        <div className="song-row saved-track">{content}</div>
      )}
    </li>
  );
}
