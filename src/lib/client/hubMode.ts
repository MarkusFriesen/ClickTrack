'use client';

import { useSyncExternalStore } from 'react';

// Whether this page comes from a server in hub mode (HUB_MODE=offline): GET /api/auth/me says so, signed in or not.
// Nothing can be edited there, and nobody signs in with ChurchTools.

let hub = false;
const listeners = new Set<() => void>();

export function setHubMode(next: boolean): void {
  if (next === hub) return;
  hub = next;
  listeners.forEach((l) => l());
}

export const inHubMode = () => hub;

export const useHubMode = (): boolean =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    inHubMode,
    () => false,
  );
