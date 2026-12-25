'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { appConfig } from '@/lib/app-config';
import { BeamerShow, NO_SHOW } from '@/lib/client/beamerShow';
import { getEngine } from '@/lib/client/usePlayer';
import { useUserPref } from '@/lib/client/userPrefs';
import type { SetlistSong } from '@/lib/types';
import type { StagePlayer } from './useStagePlayer';

/** The words on the projector: feeds the show with what plays, and hands its state and controls to the stage. */
export function useBeamer(songs: SetlistSong[], player: StagePlayer) {
  const [show] = useState(() => new BeamerShow());
  const status = useSyncExternalStore(show.subscribe, show.getStatus, () => NO_SHOW);
  const [lead, setLead] = useUserPref<number>('beamerLead', appConfig.beamer.defaultLeadSeconds);
  const { live: frame, index, queued, startIndex } = player;

  useEffect(() => show.connect(), [show]);
  useEffect(() => {
    const tempoScale = getEngine().tempoFactor;
    show.update({ frame, songs, index, queued, startIndex, tempoScale, leadMs: lead * 1000 });
  }, [show, frame, songs, index, queued, startIndex, lead]);

  return { show, status, lead, setLead };
}

export type Beamer = ReturnType<typeof useBeamer>;
