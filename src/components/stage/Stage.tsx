'use client';

import { useMemo, useState } from 'react';
import { Transport } from '@/components/shared/Transport';
import { applyBpmOverrides, useBpmOverrides } from '@/lib/client/bpmOverrides';
import type { SavedSetlist } from '@/lib/client/offline';
import { usePlayerSettings } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import type { SetlistSong } from '@/lib/types';
import { BeamerBar } from './BeamerBar';
import { SetlistBoard } from './SetlistBoard';
import { StageHeader } from './StageHeader';
import { StageLoading } from './StageLoading';
import { StageMenu } from './StageMenu';
import { StagePlay } from './StagePlay';
import { useBeamer } from './useBeamer';
import { useEventSongHub } from './useEventSongHub';
import { usePageCues } from './usePageCues';
import { useServiceTempo } from './useServiceTempo';
import { useSongOptions } from './useSongOptions';
import { useStageKeys } from './useStageKeys';
import { useStagePlayer } from './useStagePlayer';

/** Playing a service: the beat and the current song above, the songs of the service below. */
export function Stage({
  setlist,
  state,
  online,
  eventSong,
  onRefresh,
  onSignOut,
  onSongChange,
}: {
  setlist: SavedSetlist | null;
  state: 'idle' | 'loading' | 'error';
  online: boolean;
  /** The server is set up to turn pages in EventSong. */
  eventSong: boolean;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
  /** Updates one song of the setlist (and its offline copy). */
  onSongChange: (index: number, patch: Partial<SetlistSong>) => void;
}) {
  const { t } = useI18n();
  const [settings, updateSettings] = usePlayerSettings();
  const [menu, setMenu] = useState(false);
  /** Tempo changed for this service on this device only: played and shown instead of the saved tempo. */
  const [overrides, setOverride] = useBpmOverrides(setlist?.event.id ?? null);
  const songs = useMemo(() => applyBpmOverrides(setlist?.songs ?? [], overrides), [setlist, overrides]);
  const player = useStagePlayer(setlist, songs, settings);
  const { song, index } = player;
  const options = useSongOptions(player, onSongChange);
  const savedTrack = setlist?.songs[index]?.track ?? undefined;
  const tempo = useServiceTempo({ player, savedTrack, overrides, setOverride, canSlide: settings.slideTempo });
  const beamer = useBeamer(songs, player);
  useStageKeys(player, beamer, menu);
  const hub = useEventSongHub(setlist, songs);
  const eventId = setlist?.event.id ?? null;
  const pageCues = usePageCues({ eventId, songs, player, available: eventSong, online, hub });

  if (!setlist) return <StageLoading failed={state === 'error'} online={online} onRetry={() => void onRefresh()} />;

  const leaveTo = (hash: string) => {
    player.stop();
    go(hash);
  };
  const songPath = (screen: 'edit' | 'record') => `#/e/${setlist.event.id}/${screen}/${index}`;
  const mayEdit = !!song && song.canEdit !== false;
  /** Making a song's track leaves the stage: not while the click runs, where a tap beside the row would stop it. */
  const trackOf = (i: number) =>
    online && !player.playing && songs[i]?.canEdit !== false
      ? () => leaveTo(`#/e/${setlist.event.id}/edit/${i}`)
      : undefined;
  const slotted = player.queued ?? index;
  return (
    <div className="app fixed">
      <StageHeader
        setlist={setlist}
        online={online}
        player={player}
        eighths={options.eighths}
        onToggleEighths={options.toggleEighths}
        beamer={beamer}
        hub={hub}
        mayEdit={mayEdit}
        onMenu={() => setMenu(true)}
      />
      {songs.length === 0 ? (
        <main className="page">
          <div className="empty">
            <p>{t('setlist_empty')}</p>
          </div>
        </main>
      ) : (
        <div className="stage">
          <StagePlay
            player={player}
            tempo={tempo}
            eighths={options.eighths}
            onClicks={options.setClicks}
            onTrack={trackOf(index)}
          />
          <SetlistBoard setlist={setlist} songs={songs} player={player} overrides={overrides} onTrack={trackOf} />
        </div>
      )}
      {beamer.status.active && <BeamerBar beamer={beamer} song={song} />}
      <Transport
        playing={player.playing}
        canPlay={!!song?.track}
        onPlay={player.play}
        onStop={player.stop}
        onPrev={() => player.step(-1)}
        onNext={() => player.step(1)}
        prevDisabled={slotted === 0}
        nextDisabled={slotted >= songs.length - 1}
      />
      {menu && (
        <StageMenu
          onClose={() => setMenu(false)}
          settings={settings}
          updateSettings={updateSettings}
          online={online}
          song={song}
          onEdit={mayEdit ? () => leaveTo(songPath('edit')) : undefined}
          onRecord={mayEdit ? () => leaveTo(songPath('record')) : undefined}
          onRefresh={onRefresh}
          onSignOut={() => {
            player.stop();
            onSignOut();
          }}
          onSongCountIn={song ? options.setCountIn : undefined}
          pageCues={pageCues}
          hub={hub}
          beamer={beamer}
        />
      )}
    </div>
  );
}
