'use client';

// The guided tour: which parts of it a person has seen on this device. Every screen has its own short part, shown the
// first time the screen is opened. Skipping one part skips them all; the tour can be started again at any time.

import { getPref, setPref } from './offline';
import { personalKey } from './userPrefs';

export type TourName = 'home' | 'stage' | 'editor' | 'recorder' | 'free' | 'backup';

/** Raise the number to show the tour to everyone again. */
const KEY = 'tour-v1';

interface TourState {
  skipped: boolean;
  seen: TourName[];
}
const FRESH: TourState = { skipped: false, seen: [] };

const load = async () => {
  const { key, known } = await personalKey(KEY);
  return { key, known, state: await getPref<TourState | null>(key, null) };
};

/**
 * Whether this part is still to be shown. Someone who has not signed in only gets it after asking for it: they may be
 * someone who has seen it all.
 */
export async function isTourDue(name: TourName): Promise<boolean> {
  const { known, state } = await load();
  return state ? !state.skipped && !state.seen.includes(name) : known;
}

export async function markTourSeen(name: TourName): Promise<void> {
  const { key, state } = await load();
  const { skipped, seen } = state ?? FRESH;
  await setPref(key, { skipped, seen: [...new Set([...seen, name])] });
}

export async function skipTour(): Promise<void> {
  const { key, state } = await load();
  await setPref(key, { ...(state ?? FRESH), skipped: true });
}

let restarts = 0;
const listeners = new Set<() => void>();
export const tourRestarts = {
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  count: () => restarts,
};

/** Shows the tour from the beginning: here at once, on every other screen when it is opened. */
export async function restartTour(): Promise<void> {
  const { key } = await load();
  await setPref(key, FRESH);
  restarts++;
  listeners.forEach((l) => l());
}

/** The tour is on screen: the keyboard belongs to it (driver.js marks the page while it shows a step). */
export const isTourOpen = () => document.body.classList.contains('driver-active');
