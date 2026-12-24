'use client';

import { usePwa, applyUpdate } from '@/lib/client/pwa';
import { useI18n } from '@/lib/i18n';
import { IconRefresh } from './Icons';

/** A downloaded new version: one tap restarts into it. Shown only where nothing plays. */
export function UpdateReady() {
  const { t } = useI18n();
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <div className="banner notice" role="status">
      <IconRefresh size={20} />
      <div className="notice-body">
        <p>
          <b>{t('update_ready')}</b>
        </p>
        <div className="notice-actions">
          <button className="btn small" onClick={applyUpdate}>
            {t('update_apply')}
          </button>
        </div>
      </div>
    </div>
  );
}
