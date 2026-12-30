'use client';

import { IconPlay, IconPlus, IconRecord, IconStop } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import { type Track, durationSeconds, formatDuration, totalBars } from '@/lib/track';

/** Under the table: add a section, the length of the song, preview and record. */
export function TrackActions({
  track,
  playing,
  onAdd,
  onPlay,
  onStop,
  onRecord,
}: {
  track: Track;
  playing: boolean;
  onAdd: () => void;
  onPlay: () => void;
  onStop: () => void;
  onRecord: () => void;
}) {
  const { t, plural } = useI18n();
  const hasSections = track.sections.length > 0;
  return (
    <div className="editor-actions">
      <button className="btn small" onClick={onAdd} data-tour="add-section">
        <IconPlus size={18} />
        {t('addSection')}
      </button>
      <span className="hint num" style={{ fontSize: 17 }}>
        {plural('bars', totalBars(track))} · {formatDuration(hasSections ? durationSeconds(track) : 0)}
      </span>
      {playing ? (
        <button className="btn small" onClick={onStop}>
          <IconStop size={18} />
          {t('stop')}
        </button>
      ) : (
        <button className="btn small" onClick={onPlay} disabled={!hasSections}>
          <IconPlay size={18} />
          {t('preview')}
        </button>
      )}
      <button className="btn small" onClick={onRecord} data-tour="record">
        <IconRecord size={18} />
        {t('rec_button')}
      </button>
    </div>
  );
}
