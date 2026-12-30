'use client';

import { useEffect, useState } from 'react';
import { IconList } from '@/components/shared/Icons';
import { api } from '@/lib/client/api';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import type { AuthState } from '@/lib/types';

/** The way to all clicktracks and their backup; only shown to people who may use it. */
export function BackupLink({ user, online }: { user: AuthState; online: boolean }) {
  const { t } = useI18n();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (!user || !online) return;
    let current = true;
    api
      .backupAccess()
      .then((access) => {
        if (current) setAllowed(access.allowed);
      })
      .catch(() => undefined); // not offered then; the list of services tells about the connection
    return () => {
      current = false;
    };
  }, [user, online]);
  if (!user || !online || !allowed) return null;
  return (
    <div className="group" data-tour="backup">
      <button className="menu-item" onClick={() => go('#/backup')}>
        <IconList />
        {t('backup_link')}
      </button>
    </div>
  );
}
