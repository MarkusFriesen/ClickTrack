'use client';

import { Segmented } from '@/components/shared/Segmented';
import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';

/** Starting the beamer window, and how early it changes the words. */
export function BeamerGroup({
  open,
  onStart,
  lead,
  onLead,
}: {
  open: boolean;
  onStart: () => void;
  lead: number;
  onLead: (seconds: number) => void;
}) {
  const { t, lang } = useI18n();
  return (
    <div className="group">
      <span className="group-label">{t('beamer')}</span>
      <button className="btn" onClick={onStart} disabled={open}>
        {t(open ? 'beamer_running' : 'beamer_start')}
      </button>
      <p className="hint">{t('beamer_hint')}</p>
      <span>{t('beamer_lead')}</span>
      <Segmented<number>
        label={t('beamer_lead')}
        value={lead}
        onChange={onLead}
        options={appConfig.beamer.leadChoices.map((s) => ({ value: s, label: `${s.toLocaleString(lang)} s` }))}
      />
      <p className="hint">{t('beamer_lead_hint')}</p>
    </div>
  );
}
