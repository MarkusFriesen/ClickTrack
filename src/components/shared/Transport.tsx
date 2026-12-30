'use client';

import { useI18n } from '@/lib/i18n';
import { IconPrev, IconStop, IconPlay, IconNext } from './Icons';

export function Transport({
  playing,
  canPlay,
  onPlay,
  onStop,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
}: {
  playing: boolean;
  canPlay: boolean;
  onPlay: () => void;
  onStop: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="transport-wrap">
      <div className="rail" />
      <div className="transport" data-tour="play">
        {onPrev && (
          <button className="tbtn" onClick={onPrev} disabled={prevDisabled} aria-label={t('prevSong')}>
            <IconPrev size={28} />
          </button>
        )}
        <button
          className={`tbtn main${playing ? ' playing' : ''}`}
          onClick={playing ? onStop : onPlay}
          disabled={!playing && !canPlay}
          aria-label={playing ? t('stop') : t('play')}
          style={{ color: 'var(--ink)' }}
        >
          {playing ? <IconStop size={34} /> : <IconPlay size={38} style={{ marginLeft: 4 }} />}
        </button>
        {onNext && (
          <button className="tbtn" onClick={onNext} disabled={nextDisabled} aria-label={t('nextSong')}>
            <IconNext size={28} />
          </button>
        )}
      </div>
    </div>
  );
}
