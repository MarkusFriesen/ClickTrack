'use client';

import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/client/api';
import type { AuthState, CtEventSummary } from '@/lib/types';
import { type EventFilter, dateRange, isCurrent } from './event-filter';

/** The services in ChurchTools that the filter asks for (null: not loaded yet), loaded while signed in and online. */
export function useEventList(user: AuthState, online: boolean, filter: EventFilter | null, onOffline: () => void) {
  const [events, setEvents] = useState<CtEventSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const weeks = filter?.weeks;
  // stable, so the list reloads only when the days change
  const daysKey = filter ? [...filter.days].sort().join(',') : undefined;

  useEffect(() => {
    if (!user || !online || !weeks || !daysKey) return;
    let current = true;
    const { from, to } = dateRange(weeks);
    api
      .events(from, to, daysKey.split(',').map(Number))
      .then((list) => {
        if (!current) return;
        setFailed(false);
        setEvents(list.filter(isCurrent));
      })
      .catch((err) => {
        if (!current) return;
        if (err instanceof ApiError && err.status === 0) onOffline();
        else setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [user, online, onOffline, weeks, daysKey]);

  return { events, failed };
}
