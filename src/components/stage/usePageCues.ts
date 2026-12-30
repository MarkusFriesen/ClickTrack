'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useHubMode } from '@/lib/client/hubMode';
import { getEngine } from '@/lib/client/usePlayer';
import { useUserPref } from '@/lib/client/userPrefs';
import { cueSender, fateOf } from '@/lib/page-cue-queue';
import { CueTracker } from '@/lib/page-cue-tracker';
import type { SetlistSong } from '@/lib/types';
import type { EventSongHub } from './useEventSongHub';
import type { StagePlayer } from './useStagePlayer';

/** The click never waits for it. One for the page: a stop is still sent again after the stage was left. */
const sendToServer = cueSender((eventId, cue) =>
  api.pageCue(eventId, cue).then(
    () => 'arrived',
    (err) => fateOf(err instanceof ApiError ? err.status : 0),
  ),
);

/** Whether the server is set up to send cues to EventSong; asked again when the network is back. */
function useAvailable(online: boolean): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    void api
      .me()
      .then((me) => !cancelled && setAvailable(me.eventSong === true))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [online]);
  return available;
}

/**
 * Turns the pages in EventSong while a song plays (page-cue.ts), when this person has switched it on for this device.
 * With a hub on this computer the cues go there and nowhere else, always and without the network.
 * It only watches the frames that have been heard; the audio does not know about it. Returns the switch, or undefined
 * when there is a hub or the server is not set up for it.
 */
export function usePageCues(
  eventId: number | null,
  songs: SetlistSong[],
  player: StagePlayer,
  online: boolean,
  hub: EventSongHub,
) {
  const available = useAvailable(online);
  const onHub = useHubMode();
  const [chosen, setOn] = useUserPref<boolean | null>('pageCues', null);
  // a phone joins a hub to lead
  const on = chosen ?? onHub;
  const [tracker] = useState(() => new CueTracker());
  const { live, index, queued } = player;
  const send = hub.send ?? sendToServer;
  const frame = hub.ready && (hub.send || (available && on && online)) ? live : null;

  useEffect(() => {
    if (eventId === null) return;
    const tempoScale = getEngine().tempoFactor;
    const cue = tracker.step({ frame, songs, index, queued, tempoScale, at: performance.now() });
    if (cue) send(eventId, cue);
  }, [tracker, send, eventId, songs, frame, index, queued]);

  // leaving the stage stops the click; another receiver gets the run from its beginning
  useEffect(
    () => () => {
      const cue = tracker.stop();
      if (cue && eventId !== null) send(eventId, cue);
    },
    [tracker, send, eventId],
  );

  // Closing or reloading the page runs no cleanup. If the browser brings the page back, the next frame starts a run.
  useEffect(() => {
    const onLeave = () => {
      const cue = tracker.stop();
      if (cue && eventId !== null) send(eventId, cue, true);
    };
    window.addEventListener('pagehide', onLeave);
    return () => window.removeEventListener('pagehide', onLeave);
  }, [tracker, send, eventId]);

  return available && !hub.send ? { on, onChange: setOn } : undefined;
}
