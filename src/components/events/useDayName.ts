'use client';

import { useI18n } from '@/lib/i18n';

/** Names of weekdays (0 = Sunday) in the language of the app. */
export function useDayName(): (day: number, weekday: 'short' | 'long') => string {
  const { dateTime } = useI18n();
  // 7 Jan 2024 is a Sunday
  return (day, weekday) => dateTime(new Date(2024, 0, 7 + day).toISOString(), { weekday }).replace(/\.$/, '');
}
