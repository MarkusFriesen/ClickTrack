'use client';

import { IconPlus } from '@/components/shared/Icons';
import { Slot } from '@/components/shared/Slot';
import type { Frame } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import { type Track, barsBefore, hasSectionChanges, partOf, trackParts } from '@/lib/track';
import type { SetlistSong } from '@/lib/types';
import { BarCount } from './BarCount';
import { NextSection } from './NextSection';
import { PlayingTempo } from './PlayingTempo';
import { StartPlates } from './StartPlates';

/** The board over the strip: the current part, where the click is (or the start tempo), and what comes next. */
export function NowPlaying({
  song,
  curIndex,
  frame,
  savedTrack,
  savedBpm,
  bpmChanged,
  onBpm,
  slideBpm,
  onTrack,
}: {
  song?: SetlistSong;
  curIndex: number;
  frame: Frame | null;
  /** The song's track as saved (song?.track may carry this device's tempo); its section tempos key the plate slots. */
  savedTrack?: Track;
  /** The song's saved tempo; bpmChanged: this device plays it at another tempo. */
  savedBpm?: number;
  bpmChanged: boolean;
  onBpm?: (bpm: number | null) => void;
  /** The tempo being set by a slide across the beat plates right now (null: no slide). */
  slideBpm: number | null;
  /** Opens the editor, where a song without a track gets one. */
  onTrack?: () => void;
}) {
  const { t, section } = useI18n();
  const track = song?.track;
  if (!song || !track) {
    return (
      <>
        <div className="now">
          {onTrack ? (
            <button className="btn primary" onClick={onTrack}>
              <IconPlus size={20} />
              {t('track_add')}
            </button>
          ) : (
            <h1 className="small">{t('noTrack')}</h1>
          )}
        </div>
        <div className="next" />
      </>
    );
  }

  const parts = trackParts(track);
  const part = parts[partOf(parts, curIndex)];
  const cur = part && track.sections[part.start];
  const barInPart = part && frame ? barsBefore(track, part, curIndex) + frame.barInSection : 0;
  const count = part && { bar: barInPart, bars: part.bars };
  // Playing, the tempo is on the board too when the song changes time or tempo somewhere (an end slow-down alone
  // included), while it is being slid, and when it differs from the saved tempo.
  const showsTempo = !!frame && (hasSectionChanges(track) || slideBpm !== null || bpmChanged);
  return (
    <>
      <div className="now">
        <h1>
          <Slot value={`${song.songId}-${part?.start}`}>
            <span>{cur ? section(cur.kind, cur.n) : t('clickOnly')}</span>
          </Slot>
        </h1>
        <div className={`where${showsTempo ? ' two' : ''}`}>
          {!frame && (
            <StartPlates
              song={song}
              track={track}
              curIndex={curIndex}
              savedTrack={savedTrack}
              savedBpm={savedBpm}
              bpmChanged={bpmChanged}
              onBpm={onBpm}
            />
          )}
          {frame && showsTempo && (
            <PlayingTempo
              track={track}
              savedTrack={savedTrack}
              frame={frame}
              slideBpm={slideBpm}
              savedBpm={savedBpm}
              onReset={bpmChanged && onBpm ? () => onBpm(null) : undefined}
            />
          )}
          {frame &&
            (showsTempo ? (
              <span className="where-bar">
                <BarCount frame={frame} part={count} />
              </span>
            ) : (
              <BarCount frame={frame} part={count} />
            ))}
        </div>
      </div>
      <div className="next">
        <p>
          <NextSection track={track} curIndex={curIndex} frame={frame} />
        </p>
      </div>
    </>
  );
}
