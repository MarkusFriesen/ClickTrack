'use client';

import { useKeys } from '@/lib/client/useKeys';
import { trackParts } from '@/lib/track';
import type { StagePlayer } from './useStagePlayer';

/** Keyboard: Space play/stop, arrows previous/next song, 1-9 the parts on the strip, E or 0 endless click. */
export function useStageKeys(player: StagePlayer, paused: boolean): void {
  useKeys((e) => {
    const parts = player.song?.track ? trackParts(player.song.track) : [];
    if (e.code === 'Space') {
      e.preventDefault();
      if (player.playing) player.stop();
      else player.play();
    } else if (e.key === 'ArrowRight') player.stepFromShown(1);
    else if (e.key === 'ArrowLeft') player.stepFromShown(-1);
    else if (/^[1-9]$/.test(e.key) && Number(e.key) <= parts.length) player.tapSection(parts[Number(e.key) - 1].start);
    else if ((e.key === 'e' || e.key === '0') && parts.length) player.toggleEndless();
  }, paused);
}
