'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Frame } from '@/lib/audio/types';
import type { SavedSetlist } from '@/lib/client/offline';
import { type PlayerSettings, engineFrame, getEngine, useEngineFrame, usePlayer } from '@/lib/client/usePlayer';
import { useUserPref } from '@/lib/client/userPrefs';
import type { SetlistSong } from '@/lib/types';
import { songRequest } from './song-request';
import { useSongIndex } from './useSongIndex';

/**
 * A ref that holds the value of the latest render, for callbacks that run later (the song ends, the bar line comes).
 */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

/** How much of the current bar is still to play for the queued song, from the tick at which it was queued. */
function queueProgress(live: Frame, queuedTick: number): number {
  const ticks = live.meter.ticks;
  const from = Math.min(queuedTick, ticks - 1);
  return Math.min(1, Math.max(0, (live.tick - from + 1) / (ticks - from)));
}

/** Playing a setlist: which song is shown, played and queued, where it starts, and whether it goes on without end. */
export function useStagePlayer(setlist: SavedSetlist | null, songs: SetlistSong[], settings: PlayerSettings) {
  const [index, setIndex] = useSongIndex(setlist);
  const [startIndex, setStartIndex] = useState(0);
  const [played, setPlayed] = useState<Set<number>>(new Set());
  /** Endless click: a setting of the signed-in person, kept across songs and Stop. While playing the engine's frame
   *  shows whether this song still holds (a tapped section goes on with the song, the setting stays). */
  const [endless, setEndless] = useUserPref('endless', false);
  /** A song chosen while another plays: it takes over at the end of the current bar. */
  const [queued, setQueued] = useState<number | null>(null);
  /** Tick of the bar when the song was queued: the progress bar runs from there to the bar line. */
  const [queuedTick, setQueuedTick] = useState(0);
  const endlessRef = useLatest(endless);
  const indexRef = useLatest(index);
  const songsRef = useLatest(songs);
  const queuedRef = useLatest(queued);

  const markPlayed = useCallback(() => {
    const done = indexRef.current;
    setPlayed((p) => new Set(p).add(done));
  }, [indexRef]);
  const show = useCallback(
    (i: number) => {
      setIndex(i);
      setStartIndex(0);
    },
    [setIndex],
  );

  const onEnded = useCallback(() => {
    markPlayed();
    setQueued(null);
    // the next song is slotted in, ready for one tap
    if (indexRef.current < songsRef.current.length - 1) show(indexRef.current + 1);
  }, [markPlayed, show, indexRef, songsRef]);
  const player = usePlayer(settings, onEnded);
  const frame = useEngineFrame();
  const live = player.playing ? frame : null;

  /** While a song plays, song i is queued: the playing one finishes its bar, then i starts (with its count-in). */
  const queueSong = useCallback(
    (i: number) => {
      // the same song again, or the queued one again, cancels
      if (i === indexRef.current || queuedRef.current === i) {
        setQueued(null);
        player.switchAtBarEnd(null);
        return;
      }
      const request = songRequest(songsRef.current[i], 0, endlessRef.current);
      if (!request) {
        // nothing to play for that song: stop and show it
        player.stop();
        markPlayed();
        setQueued(null);
        show(i);
        return;
      }
      setQueued(i);
      setQueuedTick(engineFrame()?.tick ?? 0);
      player.switchAtBarEnd(request, () => {
        markPlayed();
        show(i);
        setQueued(null);
      });
    },
    [player, markPlayed, show, indexRef, queuedRef, songsRef, endlessRef],
  );

  const select = useCallback(
    (i: number) => {
      if (i < 0 || i >= songs.length) return;
      if (player.playing) queueSong(i);
      else if (i !== indexRef.current) show(i);
    },
    [songs.length, player, queueSong, show, indexRef],
  );

  const song = songs[index];
  const play = useCallback(() => {
    const request = songRequest(song, startIndex, endless);
    if (request) void player.play(request);
  }, [song, startIndex, player, endless]);
  const stop = () => {
    player.stop();
    setQueued(null);
  };

  const tapSection = (i: number) => {
    if (player.playing && song?.track?.sections.length) player.jumpTo(i);
    else setStartIndex(i);
  };

  const endlessOn = live ? live.hold : endless;
  /** Endless on: the song's click goes on with no cues and no end. Off while playing: the next section is cued. */
  const toggleEndless = () => {
    if (player.playing) getEngine().setHold(!endlessOn);
    setEndless(!endlessOn);
  };

  return {
    playing: player.playing,
    live,
    song,
    index,
    startIndex,
    played,
    queued,
    queueFraction: queued !== null && live ? queueProgress(live, queuedTick) : null,
    endlessOn,
    select,
    /** One song on or back, counted from the queued song if there is one. */
    step: (d: -1 | 1) => select((queued ?? index) + d),
    /** The same from the song that is shown (arrow keys). */
    stepFromShown: (d: -1 | 1) => select(index + d),
    play,
    stop,
    tapSection,
    toggleEndless,
  };
}

export type StagePlayer = ReturnType<typeof useStagePlayer>;
