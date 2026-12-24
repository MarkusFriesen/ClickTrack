'use client';

import { IconCheck } from '@/components/shared/Icons';
import type { Frame } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import type { Phase } from './useRecorder';

const PHASE_LABEL = { ready: 'rec_readyState', live: 'rec_live', done: 'rec_finished' } as const;

/** The sign over the recorder: whether it records, the song, and the bar. */
export function RecorderSign({ phase, live, title }: { phase: Phase; live: Frame | null; title: string }) {
  const { t } = useI18n();
  return (
    <div className={`rec-sign${phase === 'live' ? ' live' : ''}`} role="status" aria-label={t(PHASE_LABEL[phase])}>
      {phase === 'done' ? <IconCheck size={20} /> : <span className="dot" aria-hidden />}
      <b>{t('rec_title')}</b>
      <span className="song">{title}</span>
      {phase === 'live' &&
        (!live || live.countIn ? (
          <span className="bar">
            <small>{t('rec_countingIn')}</small>
          </span>
        ) : (
          <span className="bar num">
            <small>{t('bar')}</small>
            {live.bar}
          </span>
        ))}
    </div>
  );
}
