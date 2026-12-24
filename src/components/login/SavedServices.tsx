'use client';

import { useEffect, useState } from 'react';
import { EventRow } from '@/components/shared/EventRow';
import { type SavedSetlist, listSavedSetlists, recentSetlists } from '@/lib/client/offline';
import { useI18n } from '@/lib/i18n';

/** Services saved on this device stay reachable when the session has expired (they open without signing in). */
export function SavedServices() {
  const { t } = useI18n();
  const [saved, setSaved] = useState<SavedSetlist[]>([]);
  useEffect(() => {
    void listSavedSetlists().then((all) => setSaved(recentSetlists(all)));
  }, []);
  if (!saved.length) return null;
  return (
    <div className="group" style={{ marginTop: 8 }}>
      <span className="group-label">{t('login_saved')}</span>
      <nav aria-label={t('login_saved')}>
        {saved.map((s) => (
          <EventRow key={s.event.id} event={s.event} songs={s.songs.length} saved />
        ))}
      </nav>
      <p className="hint">{t('login_saved_hint')}</p>
    </div>
  );
}
