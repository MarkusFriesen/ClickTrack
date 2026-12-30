import { appConfig } from '@/lib/app-config';
import type { CtEvent, CtEventSummary } from '@/lib/types';

/** Which services the list shows: weekdays (0 = Sunday, as Date.getDay) and how many weeks ahead. Saved per device. */
export interface EventFilter {
  days: number[];
  weeks: number;
}

export const DEFAULT_FILTER: EventFilter = {
  days: [...appConfig.services.defaultDays],
  weeks: appConfig.services.defaultWeeks,
};

/** Hub mode: there are only the few services handed over to it, so all of them are shown and there is no filter. */
export const HUB_FILTER: EventFilter = {
  days: [...appConfig.services.weekdayOrder],
  weeks: Math.max(...appConfig.services.weeksChoices),
};

export const weekdayOf = (e: CtEvent) => new Date(e.startDate).getDay();

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** First and last day to ask ChurchTools for: a little back, so a service that is on now is still listed. */
export function dateRange(weeks: number): { from: string; to: string } {
  const from = new Date();
  from.setDate(from.getDate() - appConfig.services.daysBack);
  const to = new Date();
  to.setDate(to.getDate() + weeks * 7);
  return { from: ymd(from), to: ymd(to) };
}

/** Still to come, on now, or over only a short while. */
export const isCurrent = (e: CtEventSummary) =>
  Date.parse(e.endDate || e.startDate) > Date.now() - appConfig.services.hideAfterEndHours * 3600_000;
