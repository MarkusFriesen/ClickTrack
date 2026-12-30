'use client';

import { IconPlus } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import { totalBars, changeSummary, trackParts } from '@/lib/track';
import type { SetlistSong } from '@/lib/types';

/** One song of the service: a tap selects it. Without sections it offers to make its track (`onTrack`). */
export function SongRow({
  song,
  index,
  current,
  played,
  queueFraction,
  onClick,
  onTrack,
  savedBpm,
}: {
  song: SetlistSong;
  index: number;
  current: boolean;
  played: boolean;
  /** Set while this song waits for the end of the current bar: how much of it is over (0 to 1). */
  queueFraction: number | null;
  onClick: () => void;
  /** Opens the editor for this song; left out where that is not possible now. */
  onTrack?: () => void;
  /** Set when this device plays the song at another tempo than this saved one. */
  savedBpm?: number;
}) {
  const { t } = useI18n();
  const tr = song.track;
  const queue = queueFraction !== null;
  const bars = tr ? totalBars(tr) : 0;
  const summary = tr ? changeSummary(tr) : null;
  const changes =
    summary &&
    (
      {
        both: 'row_changes_both',
        meter: 'row_changes_meter',
        tempo: 'row_changes_tempo',
        endSlower: 'row_end_slower',
        endFaster: 'row_end_faster',
      } as const
    )[summary];
  /** Nothing but a click, or not even a tempo: the row keeps room for the button, also while it is left out. */
  const bare = !tr?.sections.length;
  const offer = bare && !queue ? onTrack : undefined;
  const row = (
    <button
      className={`song-row${current ? ' cur' : ''}${played ? ' played' : ''}${queue ? ' queued' : ''}`}
      onClick={onClick}
      aria-current={current ? 'true' : undefined}
    >
      <span className="plate n">{index + 1}</span>
      <span className="t">
        {song.title}
        {queue ? (
          <small className="queue-label">{t('queue_bar')}</small>
        ) : offer ? (
          <span className="track-room" />
        ) : (
          <small>
            {tr
              ? tr.sections.length
                ? t('row_sections', { count: trackParts(tr).length, bars })
                : t('row_clickOnly')
              : t('row_noTrack')}
            {changes && ` · ${t(changes)}`}
          </small>
        )}
      </span>
      {queue && <span className="qbar" aria-hidden style={{ width: `${queueFraction * 100}%` }} />}
      <span
        className={`plate p${tr ? '' : ' missing'}${savedBpm !== undefined ? ' changed' : ''}`}
        title={savedBpm !== undefined ? t('bpm_changed', { bpm: Math.round(savedBpm) }) : undefined}
      >
        {tr ? Math.round(tr.bpm) : '–'}
      </span>
      <span className={`plate p wide${tr ? '' : ' missing'}`}>{tr?.meter ?? '–'}</span>
    </button>
  );
  if (!bare) return row;
  const label = t(tr ? 'track_create' : 'track_add');
  return (
    <div className="song-line">
      {row}
      {offer && (
        <button className="track-btn" onClick={offer} aria-label={`${label}: ${song.title}`}>
          <IconPlus size={16} />
          {label}
        </button>
      )}
    </div>
  );
}
