'use client';

import { useEffect, useState } from 'react';
import { getPref, setPref } from '@/lib/client/offline';
import { DEFAULT_FILTER, type EventFilter } from './event-filter';

/** The filter as saved on this device; null until it is read. */
export function useEventFilter() {
  const [filter, setState] = useState<EventFilter | null>(null);
  useEffect(() => {
    void getPref('events-filter', DEFAULT_FILTER).then((f) => setState({ ...DEFAULT_FILTER, ...f }));
  }, []);
  const setFilter = (next: EventFilter) => {
    setState(next);
    void setPref('events-filter', next);
  };
  return [filter, setFilter] as const;
}
