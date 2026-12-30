'use client';

import { IconBack, IconCloudOff } from '@/components/shared/Icons';
import { Wordmark } from '@/components/shared/Wordmark';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import type { AuthState } from '@/lib/types';
import { BackupActions } from './BackupActions';
import { SavedTrackList } from './SavedTrackList';
import { useSavedTracks } from './useSavedTracks';

/** Every song that has a clicktrack, and the backup of them all: download it, or restore one. */
export function Backup({
  user,
  online,
  onApiError,
}: {
  user: AuthState;
  online: boolean;
  onApiError: (err: unknown) => void;
}) {
  const { t, plural } = useI18n();
  const { tracks, reload } = useSavedTracks(user, online, onApiError);
  const songs = Array.isArray(tracks) ? new Set(tracks.map((s) => s.songId)).size : null;
  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" onClick={() => go('#/')} aria-label={t('back')}>
          <IconBack />
        </button>
        <div className="title">
          <Wordmark />
        </div>
      </header>
      <main className="page">
        <h1 className="page-title">{t('backup_title')}</h1>
        {tracks === 'notAllowed' ? (
          <p className="page-sub">{t('backup_notAllowed')}</p>
        ) : (
          <>
            {songs !== null && Array.isArray(tracks) && (
              <p className="backup-count">
                <span className="plate on">{songs}</span>
                <span>
                  {plural('backup_songs', songs)}
                  {tracks.length > songs && ` ·\u00a0${t('backup_tracks', { count: tracks.length })}`}
                </span>
              </p>
            )}
            {!online && (
              <p className="banner backup-offline">
                <IconCloudOff size={18} />
                {t('needsNetwork')}
              </p>
            )}
            <BackupActions
              online={online && Boolean(user)}
              empty={songs === 0}
              onRestored={reload}
              onApiError={onApiError}
            />
            <div className="rail" />
            <SavedTrackList tracks={tracks} online={online} onRetry={reload} />
          </>
        )}
      </main>
    </div>
  );
}
