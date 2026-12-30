'use client';

import { IconBack, IconBeamer, IconCloudOff, IconEighth, IconInfinity, IconMenu } from '@/components/shared/Icons';
import type { SavedSetlist } from '@/lib/client/offline';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import { HubBadge } from './HubBadge';
import type { EventSongHub } from './useEventSongHub';
import type { Beamer } from './useBeamer';
import type { StagePlayer } from './useStagePlayer';

const DAY_AND_TIME = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } as const;

/** The top bar of the stage: the service, and the switches for the shown song (8th notes, endless click). */
export function StageHeader({
  setlist,
  online,
  player,
  eighths,
  onToggleEighths,
  beamer,
  hub,
  mayEdit,
  onMenu,
}: {
  setlist: SavedSetlist;
  online: boolean;
  player: StagePlayer;
  eighths: boolean;
  onToggleEighths: () => void;
  beamer: Beamer;
  hub: EventSongHub;
  /** The menu offers to edit and record the shown song. */
  mayEdit: boolean;
  onMenu: () => void;
}) {
  const { t, dateTime } = useI18n();
  const track = player.song?.track;
  const hasSections = !!track?.sections.length;
  return (
    <header className="topbar">
      <button
        className="icon-btn"
        onClick={() => {
          player.stop();
          go('#/');
        }}
        aria-label={t('events_title')}
      >
        <IconBack />
      </button>
      <div className="title">
        <b>{setlist.event.name || t('events_untitled')}</b>
        <span>{dateTime(setlist.event.startDate, { weekday: 'short', ...DAY_AND_TIME })}</span>
      </div>
      <HubBadge hub={hub} />
      {!online && (
        <span className="hint" title={t('offline_copy', { date: dateTime(setlist.savedAt, DAY_AND_TIME) })}>
          <IconCloudOff size={20} />
        </span>
      )}
      {setlist.songs.length > 0 && (
        <span className="switches" data-tour="switches">
          <button
            className="icon-btn switch-btn"
            aria-pressed={!!track && eighths}
            disabled={!track}
            onClick={onToggleEighths}
            aria-label={t('eighths_short')}
            title={t('eighths_short')}
          >
            <IconEighth size={22} />
          </button>
          <button
            className="icon-btn switch-btn"
            aria-pressed={hasSections && player.endlessOn}
            disabled={!hasSections}
            onClick={player.toggleEndless}
            aria-label={t('endless_short')}
            title={t('endless_short')}
          >
            <IconInfinity size={24} />
          </button>
          <button
            className="icon-btn switch-btn beamer-btn"
            aria-pressed={beamer.status.open}
            disabled={beamer.status.open}
            onClick={() => void beamer.show.open()}
            aria-label={t('beamer_start')}
            title={t('beamer_start')}
            data-tour="beamer"
          >
            <IconBeamer size={22} />
          </button>
        </span>
      )}
      <button
        className="icon-btn"
        onClick={onMenu}
        aria-label={t('menu')}
        data-tour="menu"
        data-edit={mayEdit || undefined}
      >
        <IconMenu />
      </button>
    </header>
  );
}
