'use client';

import { restartTour } from '@/lib/client/tour';
import { useI18n } from '@/lib/i18n';
import { IconHelp } from './Icons';

/** Starts the guided tour again, from a menu (`onStart` closes it first). */
export function TourButton({ onStart }: { onStart: () => void }) {
  const { t } = useI18n();
  return (
    <button
      className="menu-item"
      onClick={() => {
        onStart();
        void restartTour();
      }}
    >
      <IconHelp />
      {t('tour')}
    </button>
  );
}
