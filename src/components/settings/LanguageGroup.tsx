'use client';

import { Segmented } from '@/components/shared/Segmented';
import { useI18n, type Lang } from '@/lib/i18n';

export function LanguageGroup() {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="group">
      <span className="group-label">{t('language')}</span>
      <Segmented<Lang>
        label={t('language')}
        value={lang}
        onChange={setLang}
        options={[
          { value: 'en', label: 'English' },
          { value: 'de', label: 'Deutsch' },
        ]}
      />
    </div>
  );
}
