'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useI18n } from '@/lib/i18n';
import { getPref, setPref } from '@/lib/client/offline';
import { appConfig } from '@/lib/app-config';
import { applyUpdate, iosBrowser, isStandalone, promptInstall, usePwa } from '@/lib/client/pwa';
import { IconAddHome, IconCompass, IconDownload, IconRefresh, IconShare } from './Icons';

type Where = 'standalone' | 'ios-safari' | 'ios-other' | 'ios-inapp' | 'browser';
const subscribeDisplayMode = (cb: () => void) => {
  const mq = window.matchMedia('(display-mode: standalone)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const where = (): Where => {
  if (isStandalone()) return 'standalone';
  const ios = iosBrowser();
  return ios ? `ios-${ios}` : 'browser';
};

const HIDE_KEY = 'installHintHiddenUntil';
const HIDE_DAYS = appConfig.device.installHintHideDays;

/**
 * How to install the app. Where the browser offers it (Chrome, Edge, Samsung Internet): an Install button that opens
 * the install dialog at once. On iPhone and iPad no page can start an install, so: the two steps with the icons the
 * person will look for; in an app's built-in browser, which cannot install at all, a pointer to Safari.
 * Nothing when already installed. Only on the services and sign-in screens.
 */
export function InstallHint() {
  const { t } = useI18n();
  const { canInstall } = usePwa();
  const env = useSyncExternalStore(subscribeDisplayMode, where, () => 'standalone' as Where);
  const [hidden, setHidden] = useState(true);
  useEffect(() => { void getPref<number>(HIDE_KEY, 0).then((until) => setHidden(until > Date.now())); }, []);

  if (env === 'standalone' || hidden || (env === 'browser' && !canInstall)) return null;
  const later = () => { setHidden(true); void setPref(HIDE_KEY, Date.now() + HIDE_DAYS * 86_400_000); };
  const laterButton = <button className="btn small quiet" onClick={later}>{t('install_later')}</button>;

  if (env === 'browser') {
    return (
      <div className="banner notice" role="note">
        <IconDownload size={20} />
        <div className="notice-body">
          <p><b>{t('install_prompt')}</b> {t('install_sub')}</p>
          <div className="notice-actions">
            <button className="btn small" onClick={() => void promptInstall()}>{t('install_button')}</button>
            {laterButton}
          </div>
        </div>
      </div>
    );
  }

  if (env === 'ios-inapp') {
    return (
      <div className="banner notice" role="note">
        <IconCompass size={20} />
        <div className="notice-body">
          <p><b>{t('install_ios_inapp')}</b> {t('install_sub')}</p>
          <div className="notice-actions">{laterButton}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="banner notice" role="note">
      <IconDownload size={20} />
      <div className="notice-body">
        <p><b>{t('install_ios')}</b></p>
        <ol className="install-steps">
          <li><span className="install-step-icon"><IconShare size={18} /></span>{t(env === 'ios-safari' ? 'install_ios_share_safari' : 'install_ios_share_other')}</li>
          <li><span className="install-step-icon"><IconAddHome size={18} /></span>{t('install_ios_add')}</li>
        </ol>
        <p>{t('install_sub')}</p>
        <div className="notice-actions">{laterButton}</div>
      </div>
    </div>
  );
}

/** A downloaded new version: one tap restarts into it. Shown only where nothing plays. */
export function UpdateReady() {
  const { t } = useI18n();
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <div className="banner notice" role="status">
      <IconRefresh size={20} />
      <div className="notice-body">
        <p><b>{t('update_ready')}</b></p>
        <div className="notice-actions"><button className="btn small" onClick={applyUpdate}>{t('update_apply')}</button></div>
      </div>
    </div>
  );
}
