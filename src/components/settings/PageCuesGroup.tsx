'use client';

import { Toggle } from '@/components/shared/Toggle';
import { useI18n } from '@/lib/i18n';

/** The switch that makes this device turn the pages of the chord sheets in EventSong. */
export function PageCuesGroup({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useI18n();
  return (
    <div className="group">
      <Toggle label={t('pageCues')} checked={on} onChange={onChange} />
      {on && <p className="hint">{t('pageCues_hint')}</p>}
    </div>
  );
}
