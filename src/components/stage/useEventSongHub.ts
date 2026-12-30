'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { askHub, hubSender, type HubAnswer } from '@/lib/client/eventSongHub';
import { type SavedSetlist, getPref, setPref } from '@/lib/client/offline';
import { parseHubAddress, withTracks, type HubState } from '@/lib/eventsong-hub';
import { canNameSong } from '@/lib/page-cue-check';
import type { SetlistSong } from '@/lib/types';
import { useHandOver } from './useHandOver';

const PREF = 'eventSongHub';
const NO_HUB = '';
const CONNECTED: HubState[] = ['connected', 'complete', 'noTracks'];

/**
 * The EventSong hub on this computer: its address (a setting of the device), how it is, and the way to send cues. Where
 * the hub names a ClickTrack for the Music Director's phone, that gets the service.
 */
export function useEventSongHub(setlist: SavedSetlist | null, songs: SetlistSong[]) {
  const eventId = setlist?.event.id ?? null;
  /** undefined: not read from the device yet. */
  const [address, setAddress] = useState<string>();
  const [answer, setAnswer] = useState<HubAnswer & { of: string }>();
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
      const next = await askHub(address, eventId);
      if (cancelled) return;
      setAnswer({ of, ...next });
      timer = setTimeout(ask, appConfig.network.eventSongHub.statusIntervalMs);
    };
    void ask();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [address, eventId, of, asked]);

  const current = answer?.of === of ? answer : null;
  const handedOver = useHandOver(current?.clickTrack ?? null, setlist, current);
  const state: HubState = current ? withTracks(current.state, handedOver) : 'checking';
  const send = useMemo(() => (address ? hubSender(address, () => setAsked((n) => n + 1)) : null), [address]);

  const change = useCallback((next: string) => {
    setAddress(next);
    void setPref(PREF, next);
  }, []);

  const incomplete = songs.some((s) => !canNameSong(s));

  return {
    /** Read from the device: before that nobody knows where cues go. */
    ready: address !== undefined,
    address: address ?? NO_HUB,
    change,
    /**
     * How the hub is, as the screen says it (`hub_…` in the messages); null: no hub. incomplete: connected, but the
     * copy of the service on this device is too old to name every song in a cue.
     */
    shown: !address ? null : incomplete && CONNECTED.includes(state) ? ('incomplete' as const) : state,
    send,
  };
}

export type EventSongHub = ReturnType<typeof useEventSongHub>;
