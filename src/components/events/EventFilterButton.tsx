'use client';

import { IconFilter } from '@/components/shared/Icons';
import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';
import type { EventFilter } from './event-filter';
import { useDayName } from './useDayName';

/** Opens the filter, and says what it is set to. */
export function EventFilterButton({ filter, onOpen }: { filter: EventFilter; onOpen: () => void }) {
  const { t } = useI18n();
  const dayName = useDayName();
  const chosen = appConfig.services.weekdayOrder.filter((d) => filter.days.includes(d));
  const summary = t('events_filter_summary', {
    days: filter.days.length === 7 ? t('events_filter_everyDay') : chosen.map((d) => dayName(d, 'short')).join(', '),
    weeks: filter.weeks,
  });
  return (
    <button
      className="filter-btn"
      data-tour="filter"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`${t('events_filter')}: ${summary}`}
    >
      <IconFilter size={20} />
      <span>{summary}</span>
    </button>
  );
}
