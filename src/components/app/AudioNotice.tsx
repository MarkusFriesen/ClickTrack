'use client';

import { IconVoice, IconClose } from '@/components/shared/Icons';
import { useAudioStatus, getEngine } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';

/**
 * What the sound is doing when it is not simply playing, on top of every screen:
 *  - the app is getting it back by itself after a start that stayed silent (nothing to do, it starts on its own);
 *  - the phone took it away while the click ran (the click was stopped: tap Play);
 *  - the phone does not give it even after the app rebuilt its audio output (what to check; from the second
 *    time in a row also a button that reloads the app, which keeps the chosen service and song).
 * Goes away with the next successful Play or a tap on the cross.
 */
export function AudioNotice() {
  const { t } = useI18n();
  const status = useAudioStatus();
  if (status === 'ok') return null;
  if (status === 'recovering') {
    return (
      <div className="banner audio-notice" role="status">
        <IconVoice size={20} />
        <span>
          <b>{t('audio_recovering')}</b> {t('audio_recovering_sub')}
        </span>
      </div>
    );
  }
  const stuck = status === 'blocked' && getEngine().output.blockedInARow >= 2;
  return (
    <div className="banner audio-notice" role="alert">
      <IconVoice size={20} />
      <span className="notice-body">
        <span>
          <b>{t(status === 'blocked' ? 'audio_blocked' : 'audio_interrupted')}</b>{' '}
          {t(status === 'blocked' ? 'audio_blocked_sub' : 'audio_interrupted_sub')}
        </span>
        {stuck && (
          <>
            <span>{t('audio_blocked_stuck')}</span>
            <span className="notice-actions">
              <button className="btn small" onClick={() => window.location.reload()}>
                {t('audio_reload')}
              </button>
            </span>
          </>
        )}
      </span>
      <button className="dismiss" onClick={() => getEngine().output.setStatus('ok')} aria-label={t('close')}>
        <IconClose size={18} />
      </button>
    </div>
  );
}
