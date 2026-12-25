'use client';

import { useEffect } from 'react';
import { BeamerSlide } from '@/components/shared/BeamerSlide';
import { useWakeLock } from '@/lib/client/useWakeLock';
import { useI18n } from '@/lib/i18n';
import { useBeamerState } from './useBeamerState';
import { useFullscreen } from './useFullscreen';

/** The beamer window: only the words, black everywhere else. */
export function Display() {
  const { t } = useI18n();
  const { full, enter } = useFullscreen();
  const state = useBeamerState(full);
  useWakeLock(true);
  useEffect(() => {
    document.documentElement.dataset.ready = '1'; // no launch picture here
    document.title = t('beamer_window');
  }, [t]);
  return (
    <main className={`beamer${full ? ' full' : ''}`} onClick={enter}>
      <BeamerSlide state={state} />
      {!full && <p className="beamer-hint">{t('beamer_fullscreen')}</p>}
    </main>
  );
}
