'use client';

import { IconUndo } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import type { RecorderState } from './useRecorder';

/** Corrections while recording: undo the last section, or move its start a bar earlier or later. */
export function RecorderFix({ recorder: r }: { recorder: RecorderState }) {
  const { t } = useI18n();
  return (
    <div className="rec-fix">
      <button className="btn" onClick={r.undo} disabled={!r.canUndo}>
        <IconUndo size={18} />
        {t('rec_undo')}
      </button>
      <button
        className="btn"
        onClick={() => r.shift(-1)}
        disabled={!r.canShift(-1)}
        aria-label={t('rec_earlier_label')}
      >
        {t('rec_earlier')}
      </button>
      <button className="btn" onClick={() => r.shift(1)} disabled={!r.canShift(1)} aria-label={t('rec_later_label')}>
        {t('rec_later')}
      </button>
    </div>
  );
}
