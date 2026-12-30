'use client';

import { useI18n } from '@/lib/i18n';

/** Instead of the editor, when the song of its address could not be loaded. */
export function SongNotLoaded({
  reason,
  online,
  onBack,
  onRetry,
}: {
  /** gone: ChurchTools does not know the song, or does not show it to this person. */
  reason: 'gone' | 'failed';
  online: boolean;
  onBack: () => void;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  const text = reason === 'gone' ? 'backup_song_gone' : online ? 'backup_song_failed' : 'needsNetwork';
  return (
    <div className="app">
      <main className="page">
        <p className="page-sub" role="alert">
          {t(text)}
        </p>
        <div className="backup-buttons">
          {reason === 'failed' && (
            <button className="btn primary" onClick={onRetry}>
              {t('retry')}
            </button>
          )}
          <button className="btn" onClick={onBack}>
            {t('back')}
          </button>
        </div>
      </main>
    </div>
  );
}
