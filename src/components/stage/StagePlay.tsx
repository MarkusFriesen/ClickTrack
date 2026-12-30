'use client';

import { BeatPlates } from '@/components/shared/BeatPlates';
import { Slot } from '@/components/shared/Slot';
import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';
import { type ClickLevel, parseMeter, sectionBpm, sectionClicks, sectionMeter } from '@/lib/track';
import { NowPlaying } from './NowPlaying';
import { SectionStrip } from './SectionStrip';
import type { ServiceTempo } from './useServiceTempo';
import type { StagePlayer } from './useStagePlayer';

/** The upper half of the stage: the beat, what plays now and next, and the strip of sections. */
export function StagePlay({
  player,
  tempo,
  eighths,
  onClicks,
  onTrack,
}: {
  player: StagePlayer;
  tempo: ServiceTempo;
  eighths: boolean;
  onClicks: (next: ClickLevel[] | null) => void;
  /** Opens the editor for the shown song; left out where that is not possible now. */
  onTrack?: () => void;
}) {
  const { t } = useI18n();
  const { song, index, startIndex, live, playing } = player;
  const { savedTrack, slide } = tempo;
  const track = song?.track ?? null;
  const curIndex = live && track?.sections.length ? live.sectionIndex : startIndex;
  const meter = track ? sectionMeter(track, curIndex) : appConfig.playback.defaultMeter;
  /** The time the beat plates show: the playing bar's, else the start section's. They re-slot when it changes. */
  const beatMeter = live ? live.meter : parseMeter(meter);
  /** The song's accents belong to its own time: in a section in another time the plates only show the default. */
  const clicksHere = track ? sectionClicks(track, curIndex, song?.clicks ?? null) : null;
  const canToggle = !!track && meter === track.meter;
  return (
    <section className="stage-play" aria-label={t('nowPlaying')}>
      {/* while a song plays, a sideways slide across the plates changes its tempo (taps still set the accents) */}
      <div
        className={`slide-zone${tempo.slidable ? ' on' : ''}${slide.sliding ? ' sliding' : ''}`}
        data-tour="beats"
        {...slide.handlers}
      >
        <Slot
          block
          key={song ? `${song.songId}-${song.arrangementId}-${index}` : 'none'}
          value={`${beatMeter.num}/${beatMeter.den}`}
        >
          <BeatPlates
            meter={meter}
            frame={live}
            eighths={eighths}
            clicks={clicksHere}
            onToggle={canToggle ? onClicks : undefined}
          />
        </Slot>
      </div>
      <NowPlaying
        song={song}
        curIndex={curIndex}
        frame={live}
        savedTrack={savedTrack}
        savedBpm={savedTrack ? sectionBpm(savedTrack, curIndex) : undefined}
        bpmChanged={tempo.changed}
        onBpm={track ? tempo.setBpm : undefined}
        slideBpm={playing ? slide.bpm : null}
        onTrack={onTrack}
      />
      <SectionStrip
        track={track}
        current={curIndex}
        startIndex={startIndex}
        live={live}
        onTap={player.tapSection}
        onTrack={onTrack}
      />
      <div className="rail mid" style={{ marginTop: 18 }} />
    </section>
  );
}
