'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { askHub, hubSender } from '@/lib/client/eventSongHub';
import { getPref, setPref } from '@/lib/client/offline';
import { parseHubAddress, type HubState } from '@/lib/eventsong-hub';
import { canNameSong } from '@/lib/page-cue-check';
import type { SetlistSong } from '@/lib/types';

const PREF = 'eventSongHub';
const NO_HUB = '';

/** The EventSong hub on this computer: its address (a setting of the device), how it is, and the way to send cues. */
export function useEventSongHub(eventId: number | null, songs: SetlistSong[]) {
  /** undefined: not read from the device yet. */
  const [address, setAddress] = useState<string>();
  const [answer, setAnswer] = useState<{ of: string; state: HubState }>();
  const [asked, setAsked] = useState(0);
  const of = `${address} ${eventId}`;

  useEffect(() => {
    void getPref<string>(PREF, NO_HUB).then((saved) => setAddress(parseHubAddress(saved) ?? NO_HUB));
  }, []);

  // on load, when the address changes, after a cue that did not arrive, and slowly all the time
  useEffect(() => {
    if (!address || eventId === null) return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const ask = async () => {
      const state = await askHub(address, eventId);
      if (cancelled) return;
      setAnswer({ of, state });
      timer = setTimeout(ask, appConfig.network.eventSongHub.statusIntervalMs);
    };
    void ask();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [address, eventId, of, asked]);

  const state: HubState = answer?.of === of ? answer.state : 'checking';
  const send = useMemo(() => (address ? hubSender(address, () => setAsked((n) => n + 1)) : null), [address]);

  const change = useCallback((next: string) => {
    setAddress(next);
    void setPref(PREF, next);
  }, []);

  return {
    /** Read from the device: before that nobody knows where cues go. */
    ready: address !== undefined,
    address: address ?? NO_HUB,
    change,
    /** null: no hub. */
    state: address ? state : null,
    /** The copy of the service on this device is too old to name every song in a cue. */
    incomplete: songs.some((s) => !canNameSong(s)),
    send,
  };
}

export type EventSongHub = ReturnType<typeof useEventSongHub>;
