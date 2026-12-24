'use client';

import { Sheet } from '@/components/shared/Sheet';
import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';
import type { EventFilter } from './event-filter';
import { useDayName } from './useDayName';

/** Which weekdays and how many weeks ahead the list shows. */
export function EventFilterSheet({
  filter,
  onChange,
  onClose,
}: {
  filter: EventFilter;
  onChange: (next: EventFilter) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const dayName = useDayName();
  const toggleDay = (day: number) => {
    const days = filter.days.includes(day) ? filter.days.filter((d) => d !== day) : [...filter.days, day];
    if (days.length) onChange({ ...filter, days }); // at least one day stays on
  };
  return (
    <Sheet title={t('events_filter')} onClose={onClose} closeLabel={t('close')}>
      <div className="event-filter">
        <div className="group-label" id="filter-days">
          {t('events_filter_days')}
        </div>
        <div className="seg meters" role="group" aria-labelledby="filter-days">
          {appConfig.services.weekdayOrder.map((day) => (
            <button
              key={day}
              aria-pressed={filter.days.includes(day)}
              onClick={() => toggleDay(day)}
              aria-label={dayName(day, 'long')}
            >
              {dayName(day, 'short')}
            </button>
          ))}
        </div>
        <div className="group-label" id="filter-weeks">
          {t('events_filter_weeks')}
        </div>
        <div className="seg" role="group" aria-labelledby="filter-weeks">
          {appConfig.services.weeksChoices.map((w) => (
            <button key={w} aria-pressed={filter.weeks === w} onClick={() => onChange({ ...filter, weeks: w })}>
              {w}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
