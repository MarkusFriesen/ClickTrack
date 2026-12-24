'use client';

import { IconBack } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';

/** The stage before its service is there: loading, or what went wrong with a button to try again. */
export function StageLoading({ failed, online, onRetry }: { failed: boolean; online: boolean; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" onClick={() => go('#/')} aria-label={t('back')}>
          <IconBack />
        </button>
        <div className="title" />
      </header>
      <main className="page">
        {failed ? (
          <div className="empty">
            <p>{online ? t('setlist_failed') : t('setlist_offlineMissing')}</p>
            <button className="btn" onClick={onRetry}>
              {t('retry')}
            </button>
          </div>
        ) : (
          <p className="hint">{t('loading')}</p>
        )}
      </main>
    </div>
  );
}
