'use client';

import { useKeys } from '@/lib/client/useKeys';
import { trackParts } from '@/lib/track';
import type { Beamer } from './useBeamer';
import type { StagePlayer } from './useStagePlayer';

/** Keyboard: Space play/stop, arrows previous/next song, 1-9 the parts on the strip, E or 0 endless click.
 * With the beamer: Page Up/Down previous/next slide, B black. */
export function useStageKeys(player: StagePlayer, { show, status }: Beamer, paused: boolean): void {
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
    else if (status.active && (e.key === 'PageDown' || e.key === 'PageUp')) {
      e.preventDefault();
      show.step(e.key === 'PageDown' ? 1 : -1);
    } else if (status.active && e.key === 'b') show.toggleBlack();
  }, paused);
}
