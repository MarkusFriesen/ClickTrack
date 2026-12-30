'use client';

import { type BpmOverrides, bpmKey } from '@/lib/client/bpmOverrides';
import { useHubMode } from '@/lib/client/hubMode';
import type { SavedSetlist } from '@/lib/client/offline';
import { useI18n } from '@/lib/i18n';
import type { SetlistSong } from '@/lib/types';
import { ReadyLine } from './ReadyLine';
import { SongRow } from './SongRow';
import type { StagePlayer } from './useStagePlayer';

/** The songs of the service, like a hymn board. `songs` carry this device's tempos, the setlist the saved ones. */
export function SetlistBoard({
  setlist,
  songs,
  player,
  overrides,
  onTrack,
}: {
  setlist: SavedSetlist;
  songs: SetlistSong[];
  player: StagePlayer;
  overrides: BpmOverrides;
  /** Opens the editor for a song (undefined: not possible for it now). */
  onTrack: (index: number) => (() => void) | undefined;
}) {
  const { t, plural, dateTime } = useI18n();
  const hub = useHubMode();
  const { index, played, queued, queueFraction } = player;
  const savedAt = dateTime(setlist.savedAt, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <section className="board" aria-label={t('setlist')} data-tour="setlist">
      <div className="board-head">
        <span>{t('setlist')}</span>
        <span>{plural('songs', songs.length)}</span>
      </div>
      {songs.map((s, i) => (
        <SongRow
          key={`${s.songId}-${i}`}
          song={s}
          index={i}
          current={i === index}
          played={played.has(i) && i !== index}
          queueFraction={i === queued ? queueFraction : null}
          onClick={() => player.select(i)}
          onTrack={onTrack(i)}
          savedBpm={overrides[bpmKey(s)] !== undefined ? setlist.songs[i]?.track?.bpm : undefined}
        />
      ))}
      <div className="board-foot">
        <ReadyLine eventId={setlist.event.id} />
        {!hub && <p>{t('offline_copy', { date: savedAt })}</p>}
      </div>
    </section>
  );
}
