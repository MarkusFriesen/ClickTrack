'use client';

import { useI18n } from '@/lib/i18n';
import type { Section } from '@/lib/track';

/** The recorded sections as a list with their bars. */
export function RecorderResult({ sections }: { sections: Section[] }) {
  const { t, section } = useI18n();
  return (
    <ol className="rec-list" aria-label={t('sections')}>
      {sections.map((s, i) => (
        <li key={i}>
          <span className="plate">{i + 1}</span>
          <span>{section(s.kind, s.n)}</span>
          <span className="plate count">{s.bars}</span>
        </li>
      ))}
    </ol>
  );
}
