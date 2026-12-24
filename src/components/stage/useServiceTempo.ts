'use client';

import { useEffect } from 'react';
import { type BpmOverrides, bpmKey } from '@/lib/client/bpmOverrides';
import { getEngine } from '@/lib/client/usePlayer';
import { type Track, hasSectionChanges, songBpmForSection } from '@/lib/track';
import { useSlideTempo } from './useSlideTempo';
import type { StagePlayer } from './useStagePlayer';

/**
 * The shown song's tempo for this service, kept on this device only: typed on the tempo plate or slid on the beat
 * plates. savedTrack is the song as the server has it; `slide` is the slide under way.
 */
export function useServiceTempo({
  player,
  savedTrack,
  overrides,
  setOverride,
  canSlide,
}: {
  player: StagePlayer;
  savedTrack?: Track;
  overrides: BpmOverrides;
  setOverride: (key: string, bpm: number | null) => void;
  canSlide: boolean;
}) {
  const { song, playing, startIndex } = player;
  const track = song?.track ?? null;
  const savedBpm = savedTrack?.bpm;

  /** Keeps a song tempo; the saved tempo again means no change. */
  const keep = (songBpm: number) => {
    if (!song?.track || savedBpm === undefined) return;
    setOverride(bpmKey(song), Math.abs(songBpm - savedBpm) < 0.01 ? null : songBpm);
  };

  /**
   * Tempo typed for this service (null or the saved tempo goes back to it). It is a song tempo: typed while a section
   * with a tempo of its own is the start point, it becomes the song tempo that plays that section at the typed tempo
   * (every own tempo scales with it, see applyBpmOverrides).
   */
  const setBpm = (bpm: number | null) => {
    if (!song?.track || savedBpm === undefined) return;
    if (bpm === null || !hasSectionChanges(song.track)) {
      setOverride(bpmKey(song), bpm === null || bpm === Math.round(savedBpm) ? null : bpm);
      return;
    }
    keep(songBpmForSection(song.track, startIndex, bpm));
  };

  // A tempo changed while the song plays (slide, or back to the saved tempo) reaches the running click as a
  // factor on what it was started with (a track, or just a tempo for a song that is click only); the next start
  // hands in the changed tempo itself.
  const songBpmNow = track?.bpm;
  useEffect(() => {
    if (!playing || songBpmNow === undefined) return;
    const written = getEngine().writtenBpm;
    if (written) getEngine().setTempoScale(songBpmNow / written);
  }, [playing, songBpmNow]);

  const slidable = canSlide && playing && !!track;
  const slide = useSlideTempo(slidable, keep);

  return { savedTrack, changed: !!song?.track && overrides[bpmKey(song)] !== undefined, setBpm, slidable, slide };
}

export type ServiceTempo = ReturnType<typeof useServiceTempo>;
