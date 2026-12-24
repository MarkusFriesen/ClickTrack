'use client';

import { useEffect, useState } from 'react';
import { IconClose } from '@/components/shared/Icons';
import { appConfig } from '@/lib/app-config';
import { ApiError, api } from '@/lib/client/api';
import { type DeletedTrack, setDeletedTrack } from '@/lib/client/deletedTrack';
import { useI18n } from '@/lib/i18n';
import type { RestoredTrack } from '@/lib/types';

function errorKey(err: unknown) {
  const status = err instanceof ApiError ? err.status : null;
  if (status === 0) return 'needsNetwork';
  if (status === 401) return 'error_signedOut';
  if (status === 403) return 'edit_notAllowed';
  if (status === 404) return 'undo_gone';
  if (status === 409) return 'undo_replaced';
  return 'error_generic';
}

/**
 * The notice after deleting a track: "Undo" brings it back. It goes away by itself after a while, but not while the
 * pointer or the keyboard is on it, and not after a failed try, so the reason can be read and the tap repeated.
 */
export function UndoDelete({
  deleted,
  raised,
  onRestored,
}: {
  deleted: DeletedTrack;
  /** Sits above the transport buttons of the screen. */
  raised: boolean;
  onRestored: (songId: number, arrangementId: number, restored: RestoredTrack) => void;
}) {
  const { t } = useI18n();
  const [held, setHeld] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof errorKey> | null>(null);
  const stays = held || busy || error !== null;

  useEffect(() => {
    if (stays) return;
    const id = setTimeout(() => setDeletedTrack(null), appConfig.device.undoNoticeMs);
    return () => clearTimeout(id);
  }, [stays]);

  const undo = async () => {
    setBusy(true);
    try {
      const restored = await api.restoreTrack(deleted.songId, deleted.arrangementId);
      onRestored(deleted.songId, deleted.arrangementId, restored);
      setDeletedTrack(null);
    } catch (err) {
      setError(errorKey(err));
      setBusy(false);
    }
  };

  return (
    <div
      className={`banner undo-notice${raised ? ' raised' : ''}`}
      role={error ? 'alert' : 'status'}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span>{error ? t(error) : t('undo_deleted', { title: deleted.title })}</span>
      <button className="btn small" onClick={() => void undo()} disabled={busy}>
        {busy ? t('busy') : t('undo')}
      </button>
      <button className="dismiss" onClick={() => setDeletedTrack(null)} aria-label={t('close')}>
        <IconClose size={18} />
      </button>
    </div>
  );
}
