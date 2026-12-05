'use client';

import { getEngine, useAudioStatus } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { IconClose, IconVoice } from './Icons';

/**
 * Says so when the phone took the sound away while the click ran, or would not start it, instead of leaving a
 * silent screen. Shown on top of every screen; goes away with the next successful Play or a tap.
 */
export function AudioNotice() {
  const { t } = useI18n();
  const status = useAudioStatus();
  if (status === 'ok') return null;
  return (
    <button className="banner audio-notice" role="alert" onClick={() => getEngine().setAudioStatus('ok')}>
      <IconVoice size={20} />
      <span><b>{t(status === 'blocked' ? 'audio_blocked' : 'audio_interrupted')}</b> {t(status === 'blocked' ? 'audio_blocked_sub' : 'audio_interrupted_sub')}</span>
      <IconClose size={18} />
    </button>
  );
}
