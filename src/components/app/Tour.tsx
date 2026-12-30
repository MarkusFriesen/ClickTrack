'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { type TourName, tourRestarts } from '@/lib/client/tour';
import { useEngineFrame } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import type { Route } from '@/lib/routes';
import { runTour } from './run-tour';

const TOUR_OF: Record<Route['name'], TourName> = {
  home: 'home',
  event: 'stage',
  edit: 'editor',
  savedEdit: 'editor',
  record: 'recorder',
  savedRecord: 'recorder',
  free: 'free',
  backup: 'backup',
};

/** The guided tour of the screen that is open, the first time it is opened. It gives way as soon as a click runs. */
export function Tour({ route }: { route: Route['name'] }) {
  const { t } = useI18n();
  const playing = useEngineFrame() !== null;
  const restarts = useSyncExternalStore(tourRestarts.subscribe, tourRestarts.count, () => 0);
  const name = TOUR_OF[route];
  useEffect(() => (playing ? undefined : runTour(name, t)), [name, playing, restarts, t]);
  return null;
}
