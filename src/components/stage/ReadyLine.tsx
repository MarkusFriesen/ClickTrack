'use client';

import { useState, useEffect } from 'react';
import { IconCheck } from '@/components/shared/Icons';
import { appConfig } from '@/lib/app-config';
import { loadSavedSetlist } from '@/lib/client/offline';
import { appFilesStatus } from '@/lib/client/pwa';
import { useI18n } from '@/lib/i18n';

type Ready = 'unknown' | 'unsupported' | 'pending' | 'ready';

/**
 * "Ready for flight mode": shown when this device has everything to play this service without a network, checked,
 * not assumed: the service worker in charge holds every app file and voice, and the service is in IndexedDB.
 * Until then a short line asks to stay online. Nothing is shown where there is no service worker (development).
 */
export function ReadyLine({ eventId }: { eventId: number }) {
  const { t } = useI18n();
  const [ready, setReady] = useState<Ready>('unknown');

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      clearTimeout(timer);
      const files = await appFilesStatus();
      const saved = files.state === 'ready' && !!(await loadSavedSetlist(eventId).catch(() => undefined));
      if (stopped) return;
      const next: Ready = files.state === 'unsupported' ? 'unsupported' : saved ? 'ready' : 'pending';
      setReady(next);
      if (next === 'pending') timer = setTimeout(() => void check(), appConfig.device.readyCheckRetryMs);
    };
    void check();
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    const onChange = () => void check();
    sw?.addEventListener('controllerchange', onChange);
    return () => {
      stopped = true;
      clearTimeout(timer);
      sw?.removeEventListener('controllerchange', onChange);
    };
  }, [eventId]);

  if (ready === 'ready')
    return (
      <p className="ready">
        <IconCheck size={16} />
        <span>
          <b>{t('ready_title')}</b> {t('ready_offline')}
        </span>
      </p>
    );
  if (ready === 'pending') return <p>{t('ready_pending')}</p>;
  return null;
}
