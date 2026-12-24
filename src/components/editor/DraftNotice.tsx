'use client';

import { useI18n } from '@/lib/i18n';
import { rowsToTrack } from '@/lib/editor-rows';
import { type Track, hasSectionChanges, totalBars } from '@/lib/track';
import type { SongDetail } from '@/lib/types';
import type { RecordingDraft } from './useRecordingDraft';
import type { EditedTrack } from './useTrackEdit';

const RECORDED_AT = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } as const;

/** A live recording of this song: waiting to be inserted, or inserted and what it replaced. */
export function DraftNotice({
  recording,
  track,
  before,
  detail,
}: {
  recording: RecordingDraft;
  /** The track on screen, and the one before the recording was inserted (null once it was edited by hand). */
  track: Track;
  before: EditedTrack | null;
  detail: SongDetail | null;
}) {
  const { t, plural, dateTime } = useI18n();
  const { draft } = recording;
  if (!draft) return null;
  const counts = { sections: plural('rec_sections', draft.sections.length), bars: plural('bars', totalBars(draft)) };

  if (!recording.inserted) {
    return (
      <div className="draft">
        <span>
          {t('draft_pending', { ...counts, date: dateTime(draft.recordedAt, RECORDED_AT) })}
          {hasSectionChanges(track) && ` ${t('draft_loses_changes')}`}
        </span>
        <div className="row">
          <button className="btn small primary" onClick={recording.insert}>
            {t('draft_use')}
          </button>
          <button className="btn small quiet" onClick={recording.discard}>
            {t('rec_discard')}
          </button>
        </div>
      </div>
    );
  }
  const savedTrack = detail?.source === 'saved' ? detail.track : null;
  const lostChanges = !!before && hasSectionChanges(rowsToTrack(before.bpm, before.meter, before.rows));
  return (
    <div className="draft" role="status">
      <span>
        <b>{t('draft_applied', { ...counts, bpm: Math.round(draft.bpm) })}</b>{' '}
        {savedTrack
          ? t('draft_replaces_saved', { old: plural('rec_sections', savedTrack.sections.length) })
          : t('draft_replaces_new')}
        {lostChanges && ` ${t('draft_lost_changes')}`}
      </span>
      {before && (
        <div className="row">
          <button className="btn small" onClick={recording.undo}>
            {t('gen_undo')}
          </button>
        </div>
      )}
    </div>
  );
}
