'use client';

import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';

/** Instead of the editor or recorder, when their address is opened without the right to change the song's track. */
export function EditNotAllowed({ eventId }: { eventId: number }) {
  const { t } = useI18n();
  return (
    <div className="app">
      <main className="page">
        <p className="page-sub">{t('edit_notAllowed')}</p>
        <button className="btn" onClick={() => go(`#/e/${eventId}`)}>
          {t('back')}
        </button>
      </main>
    </div>
  );
}
