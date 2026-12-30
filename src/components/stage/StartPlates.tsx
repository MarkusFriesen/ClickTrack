'use client';

import { Slot } from '@/components/shared/Slot';
import { type Track, durationSeconds, formatDuration, sectionBpm, sectionMeter } from '@/lib/track';
import type { SetlistSong } from '@/lib/types';
import { BpmPlate } from './BpmPlate';
import { BpmReset } from './BpmReset';

/**
 * Stopped: the start section's tempo and meter plates (they change like hymn-board plates when the song or the start
 * section changes), and how long the song takes.
 */
export function StartPlates({
  song,
  track,
  curIndex,
  savedTrack,
  savedBpm,
  bpmChanged,
  onBpm,
}: {
  song: SetlistSong;
  track: Track;
  curIndex: number;
  savedTrack?: Track;
  savedBpm?: number;
  bpmChanged: boolean;
  onBpm?: (bpm: number | null) => void;
}) {
  const bpm = Math.round(sectionBpm(track, curIndex)),
    meter = sectionMeter(track, curIndex);
  const savedKey = savedTrack ? Math.round(sectionBpm(savedTrack, curIndex)) : '';
  return (
    <>
      <small>
        {track.sections.length > 0 && formatDuration(durationSeconds(track))}
        {bpmChanged && savedBpm !== undefined && onBpm && (
          <>
            {track.sections.length > 0 && ' · '}
            <BpmReset savedBpm={savedBpm} onReset={() => onBpm(null)} />
          </>
        )}
      </small>
      <span className="where-plates" data-tour="tempo">
        <Slot value={`${song.songId}-bpm-${savedKey}`}>
          {onBpm ? (
            <BpmPlate
              key={`${song.songId}/${song.arrangementId}`}
              bpm={bpm}
              changed={bpmChanged}
              savedBpm={savedBpm}
              onChange={onBpm}
            />
          ) : (
            <span className="plate on">{bpm}</span>
          )}
        </Slot>
        <Slot value={`${song.songId}-meter-${meter}`}>
          <span className="plate on">{meter}</span>
        </Slot>
      </span>
    </>
  );
}
