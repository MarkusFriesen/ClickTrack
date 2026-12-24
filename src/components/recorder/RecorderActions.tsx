'use client';

import { useI18n } from '@/lib/i18n';

/** After recording: check it in the editor, record again, or throw it away. */
export function RecorderActions({
  hasResult,
  onReview,
  onAgain,
  onDiscard,
}: {
  hasResult: boolean;
  onReview: () => void;
  onAgain: () => void;
  onDiscard: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="rec-actions">
      {hasResult && <p className="hint">{t('rec_kept')}</p>}
      {hasResult && (
        <button className="btn primary" onClick={onReview}>
          {t('rec_review')}
        </button>
      )}
      <div className="two">
        <button className="btn" onClick={onAgain}>
          {t('rec_again')}
        </button>
        {hasResult && (
          <button className="btn quiet" onClick={onDiscard}>
            {t('rec_discard')}
          </button>
        )}
      </div>
    </div>
  );
}
