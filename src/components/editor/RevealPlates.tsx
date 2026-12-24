'use client';

import { IconPlus } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';

/** Offers the tempo and time plates on every row while no section has values of its own. */
export function RevealPlates({ revealed, onChange }: { revealed: boolean; onChange: (revealed: boolean) => void }) {
  const { t } = useI18n();
  if (!revealed)
    return (
      <button className="btn quiet small" onClick={() => onChange(true)}>
        <IconPlus size={18} />
        {t('tt_reveal')}
      </button>
    );
  return (
    <div className="reveal-note">
      <span className="hint">{t('tt_reveal_hint')}</span>
      <button className="btn quiet small" onClick={() => onChange(false)}>
        {t('tt_hide')}
      </button>
    </div>
  );
}
