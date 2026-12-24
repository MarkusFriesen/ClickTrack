'use client';

import { IconMinus, IconPlus } from '@/components/shared/Icons';
import type { Row } from '@/lib/editor-rows';
import { useI18n } from '@/lib/i18n';
import { MAX_BARS } from '@/lib/track';

/** How many bars a section has, and how sure that is when it was generated or recorded. */
export function BarsField({ row, onChange }: { row: Row; onChange: (bars: number) => void }) {
  const { t } = useI18n();
  const { bars, confidence } = row;
  return (
    <div className="bars">
      <button className="step small" onClick={() => onChange(Math.max(1, bars - 1))} aria-label={t('bars_less')}>
        <IconMinus size={18} />
      </button>
      <input
        className="input num"
        type="number"
        min={1}
        max={MAX_BARS}
        value={bars}
        aria-label={t('col_bars')}
        onChange={(e) => onChange(Math.min(MAX_BARS, Math.max(1, Math.round(Number(e.target.value)) || 1)))}
      />
      <button className="step small" onClick={() => onChange(Math.min(MAX_BARS, bars + 1))} aria-label={t('bars_more')}>
        <IconPlus size={18} />
      </button>
      {confidence && (
        <span className={`conf ${confidence}`} title={t(`conf_${confidence}_hint`)}>
          {t(`conf_${confidence}`)}
        </span>
      )}
    </div>
  );
}
