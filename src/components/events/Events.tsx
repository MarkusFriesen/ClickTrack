'use client';

import { useCallback, useEffect, useState } from 'react';
import { EventRow } from '@/components/shared/EventRow';
import { FreePlayLink } from '@/components/shared/FreePlayLink';
import { IconCloudOff, IconHelp, IconSignOut } from '@/components/shared/Icons';
import { InstallHint } from '@/components/shared/InstallHint';
import { UpdateReady } from '@/components/shared/UpdateReady';
import { Wordmark } from '@/components/shared/Wordmark';
import { useHubMode } from '@/lib/client/hubMode';
import { type SavedSetlist, listSavedSetlists, recentSetlists } from '@/lib/client/offline';
import { restartTour } from '@/lib/client/tour';
import { useI18n } from '@/lib/i18n';
import type { AuthState, CtEvent } from '@/lib/types';
import { BackupLink } from './BackupLink';
import { EventFilterButton } from './EventFilterButton';
import { EventFilterSheet } from './EventFilterSheet';
import { DEFAULT_FILTER, HUB_FILTER, weekdayOf } from './event-filter';
import { useEventFilter } from './useEventFilter';
import { useEventList } from './useEventList';

/** The home screen: the coming services; offline (or until they are loaded) the ones saved on this device. */
export function Events({
  user,
  online,
  onSignOut,
  onOffline,
}: {
  user: AuthState;
  online: boolean;
  onSignOut: () => void;
  onOffline: () => void;
}) {
  const { t } = useI18n();
  const [saved, setSaved] = useState<SavedSetlist[]>([]);
  useEffect(() => {
    void listSavedSetlists().then(setSaved);
  }, []);
  const hub = useHubMode();
  const [chosen, setFilter] = useEventFilter();
  const filter = hub ? HUB_FILTER : chosen;
  const [filterOpen, setFilterOpen] = useState(false);
  const closeFilter = useCallback(() => setFilterOpen(false), []);
  const { events, failed } = useEventList(user, online, filter, onOffline);

  const checking = online && user === undefined;
  const loading = checking || (online && events === null && !failed);
  const savedIds = new Set(saved.map((s) => s.event.id));
  const list: { event: CtEvent; songs?: number }[] =
    !online || !events
      ? recentSetlists(saved)
          .filter((s) => s.songs.length > 0)
          .map((s) => ({ event: s.event, songs: s.songs.length }))
      : events
          .filter((e) => !filter || filter.days.includes(weekdayOf(e))) // hides a day at once while the list reloads
          .map(({ songs, ...event }) => ({ event, songs }));

  const noEvents = hub ? t('hub_noEvents') : t('events_none', { weeks: filter?.weeks ?? DEFAULT_FILTER.weeks });
  const emptyText = online ? noEvents : t('events_noneSaved');

  return (
    <div className="app">
      <header className="topbar">
        <div className="title">
          <Wordmark />
        </div>
        <button
          className="icon-btn"
          onClick={() => void restartTour()}
          aria-label={t('tour')}
          title={t('tour')}
          data-tour="help"
        >
          <IconHelp />
        </button>
        {user && !hub && (
          <button className="icon-btn" onClick={onSignOut} aria-label={t('signOut')}>
            <IconSignOut />
          </button>
        )}
      </header>
      <main className="page">
        <div className="page-title-row">
          <h1 className="page-title">{t('events_title')}</h1>
          {online && filter && !hub && <EventFilterButton filter={filter} onOpen={() => setFilterOpen(true)} />}
        </div>
        <UpdateReady />
        <InstallHint />
        {!online && (
          <p className="banner">
            <IconCloudOff size={18} />
            {t('offline_banner')}
          </p>
        )}
        {failed && (
          <p className="error" role="alert">
            {t('events_failed')}
          </p>
        )}
        {loading && <p className="hint">{t('loading')}</p>}
        {list.length === 0 && !checking && (!online || events !== null) && (
          <div className="empty">
            <p>{emptyText}</p>
          </div>
        )}
        <nav aria-label={t('events_title')} data-tour="services" data-hub={hub || undefined}>
          {list.map(({ event, songs }) => (
            <EventRow key={event.id} event={event} songs={songs} saved={!hub && savedIds.has(event.id)} />
          ))}
        </nav>
        <FreePlayLink marginTop={24} />
        {!hub && <BackupLink user={user} online={online} />}
      </main>
      {filterOpen && filter && !hub && <EventFilterSheet filter={filter} onChange={setFilter} onClose={closeFilter} />}
    </div>
  );
}
