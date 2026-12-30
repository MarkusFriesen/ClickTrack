'use client';

// Preferences of the signed-in person on this device (a shared stage tablet keeps one set per person).
// The person is the one the server last confirmed; it is remembered, so offline play keeps their settings.

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { getPref, setPref } from './offline';

const LAST_USER = 'lastUser';
let currentUser: number | null = null;
let recall: Promise<void> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const prefKeyOf = (key: string, user: number | null) => `${key}:${user ?? 'anon'}`;

/** Called when the server confirms who is signed in (null on an explicit sign-out). */
export function setCurrentUser(id: number | null): void {
  recall = Promise.resolve();
  if (id === currentUser) return;
  currentUser = id;
  void setPref(LAST_USER, id);
  notify();
}

/** Finds out once who used this device last, unless the server has said so already. */
function lastUser(): Promise<void> {
  recall ??= getPref<number | null>(LAST_USER, null).then((id) => {
    if (currentUser === null && id !== null) {
      currentUser = id;
      notify();
    }
  });
  return recall;
}

/** The key of a person's own preference outside of components, and whether it is known who that person is. */
export async function personalKey(key: string): Promise<{ key: string; known: boolean }> {
  await lastUser();
  return { key: prefKeyOf(key, currentUser), known: currentUser !== null };
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  void lastUser();
  return () => {
    listeners.delete(cb);
  };
}

/** A preference of the current person (shared by everyone on the device while nobody is known). */
export function useUserPref<T>(key: string, fallback: T): readonly [T, (value: T) => void] {
  const user = useSyncExternalStore(
    subscribe,
    () => currentUser,
    () => null,
  );
  const prefKey = prefKeyOf(key, user);
  const [state, setState] = useState<{ key: string; value: T }>({ key: prefKey, value: fallback });
  useEffect(() => {
    let cancelled = false;
    void getPref<T>(prefKey, fallback).then((value) => {
      if (!cancelled) setState({ key: prefKey, value });
    });
    return () => {
      cancelled = true;
    };
  }, [prefKey]); // eslint-disable-line react-hooks/exhaustive-deps -- fallback is a constant per call site
  const set = useCallback(
    (value: T) => {
      setState({ key: prefKey, value });
      void setPref(prefKey, value);
    },
    [prefKey],
  );
  return [state.key === prefKey ? state.value : fallback, set] as const;
}
