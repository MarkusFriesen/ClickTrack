'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { getEngine } from '@/lib/client/usePlayer';
import { useUserPref } from '@/lib/client/userPrefs';
import type { PageCue } from '@/lib/page-cue';
import { CueTracker } from '@/lib/page-cue-tracker';
import type { SetlistSong } from '@/lib/types';
import type { StagePlayer } from './useStagePlayer';

/** Sent and forgotten: the click never waits for it, and a cue that did not arrive is not sent again. */
const send = (eventId: number, cue: PageCue) => void api.pageCue(eventId, cue).catch(() => undefined);

interface Options {
  eventId: number | null;
  songs: SetlistSong[];
  player: StagePlayer;
  /** The server is set up to send cues to EventSong. */
  available: boolean;
  online: boolean;
}

/**
 * Turns the pages in EventSong while a song plays (page-cue.ts), when this person has switched it on for this device.
 * It only watches the frames that have been heard; the audio does not know about it. A hidden page draws no frames:
 * the click plays on, but no cues are sent. Returns the switch, or undefined when the server is not set up for it.
 */
export function usePageCues({ eventId, songs, player, available, online }: Options) {
  const [on, setOn] = useUserPref('pageCues', false);
  const [tracker] = useState(() => new CueTracker());
  const { live, index, queued } = player;
  const frame = available && on && online ? live : null;

  useEffect(() => {
    if (eventId === null) return;
    const tempoScale = getEngine().tempoFactor;
    const cue = tracker.step({ frame, songs, index, queued, tempoScale, at: performance.now() });
    if (cue) send(eventId, cue);
  }, [tracker, eventId, songs, frame, index, queued]);

  // leaving the stage stops the click
  useEffect(
    () => () => {
      const cue = tracker.stop();
      if (cue && eventId !== null) send(eventId, cue);
    },
    [tracker, eventId],
  );

  return available ? { on, onChange: setOn } : undefined;
}
