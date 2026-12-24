'use client';

import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import { IconMetronome } from './Icons';

/** The way to the click without a song (home and sign-in screen: it works without signing in). */
export function FreePlayLink({ marginTop }: { marginTop: number }) {
  const { t } = useI18n();
  return (
    <div className="group" style={{ marginTop }}>
      <button className="menu-item" onClick={() => go('#/free')}>
        <IconMetronome />
        {t('free_title')}
      </button>
      <p className="hint">{t('free_sub')}</p>
    </div>
  );
}
