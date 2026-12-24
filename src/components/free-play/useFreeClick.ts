'use client';

import { useEffect, useRef, useState } from 'react';
import { appConfig } from '@/lib/app-config';
import { getPref, setPref } from '@/lib/client/offline';
import { type PlayerSettings, getEngine, useEngineFrame, usePlayer } from '@/lib/client/usePlayer';
import { useTempoSlide } from '@/lib/client/useTempoSlide';
import { type ClickLevel, type MeterName, type SectionKind, clampBpm } from '@/lib/track';

/** The click as it was last left on this device. clicks: accent / normal / mute per tick (null: the default). */
interface FreeClick {
  bpm: number;
  meter: MeterName;
  clicks?: ClickLevel[] | null;
}

const DEFAULT_CLICK: FreeClick = { bpm: appConfig.playback.defaultBpm, meter: appConfig.playback.defaultMeter };

/** The free click: tempo, time, accents and the cued section, all changed while it runs and kept on this device. */
export function useFreeClick(settings: PlayerSettings) {
  const player = usePlayer(settings);
  const { playing } = player;
  const frame = useEngineFrame();
  const live = playing ? frame : null;
  const [bpm, setBpm] = useState<number>(DEFAULT_CLICK.bpm);
  const [meter, setMeter] = useState<MeterName>(DEFAULT_CLICK.meter);
  const [clicks, setClicks] = useState<ClickLevel[] | null>(null);
  const [kind, setKind] = useState<SectionKind>('intro');

  useEffect(() => {
    void getPref<FreeClick>('free', DEFAULT_CLICK).then((p) => {
      setBpm(p.bpm);
      setMeter(p.meter);
      setClicks(p.clicks ?? null);
    });
  }, []);
  useEffect(() => {
    void setPref('free', { bpm, meter, clicks });
    getEngine().setFree(bpm, meter);
    getEngine().setOptions({ clicks });
  }, [bpm, meter, clicks]);

  /** Sliding across the beat plates while the click runs: right is faster, left is slower (see lib/tempo-slide.ts). */
  const slideFrom = useRef(bpm);
  const slide = useTempoSlide({
    enabled: settings.slideTempo && playing,
    begin: () => {
      slideFrom.current = bpm;
      return true;
    },
    change: (delta) => setBpm(clampBpm(slideFrom.current + delta)),
    end: () => undefined,
  });

  return {
    playing,
    live,
    bpm,
    setBpm,
    meter,
    /** A new time starts from its default accents again. */
    changeMeter: (m: MeterName) => {
      setMeter(m);
      setClicks(null);
    },
    clicks,
    setClicks,
    slide,
    /** The section shown: the one playing, or the one to start with; `cued` starts at the next bar line. */
    kind: live ? live.freeKind : kind,
    cued: live?.freeCued ?? null,
    /** While playing the section is cued; before that it is the one to start with. */
    chooseKind: (k: SectionKind) => {
      if (playing) player.cue(k);
      else {
        setKind(k);
        getEngine().setFreeKind(k);
      }
    },
    play: () => void player.play({ track: null, bpm, meter, startIndex: 0, clicks }),
    stop: player.stop,
  };
}

export type FreeClickState = ReturnType<typeof useFreeClick>;
