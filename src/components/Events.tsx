'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CtEvent, CtEventSummary } from '@/lib/types';
import { api, ApiError } from '@/lib/client/api';
import { getPref, listSavedSetlists, recentSetlists, setPref, type SavedSetlist } from '@/lib/client/offline';
import { useI18n } from '@/lib/i18n';
import { go, type AuthState } from './App';
import { EventRow } from './EventRow';
import { Wordmark } from './Login';
import { IconCloudOff, IconFilter, IconMetronome, IconSignOut } from './Icons';
import { Sheet } from './Sheet';
import { InstallHint, UpdateReady } from './PwaNotices';
import { appConfig } from '@/lib/app-config';

/** Which services the list shows: weekdays (0 = Sunday, as Date.getDay) and how many weeks ahead. Saved per device. */
interface EventFilter { days: number[]; weeks: number }
const DEFAULT_FILTER: EventFilter = { days: [...appConfig.services.defaultDays], weeks: appConfig.services.defaultWeeks };
const WEEK_CHOICES = appConfig.services.weeksChoices;
const WEEK_ORDER = appConfig.services.weekdayOrder; // Monday first
const weekdayOf = (e: CtEvent) => new Date(e.startDate).getDay();

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function Events({ user, online, onSignOut, onOffline }: { user: AuthState; online: boolean; onSignOut: () => void; onOffline: () => void }) {
  const { t, dateTime } = useI18n();
  const [events, setEvents] = useState<CtEventSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState<SavedSetlist[]>([]);
  const [filter, setFilterState] = useState<EventFilter | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const closeFilter = useCallback(() => setFilterOpen(false), []);
  const weeks = filter?.weeks;
  const daysKey = filter ? [...filter.days].sort().join(',') : undefined; // stable, so the list reloads only when the days change

  useEffect(() => { void listSavedSetlists().then(setSaved); }, []);
  useEffect(() => { void getPref('events-filter', DEFAULT_FILTER).then((f) => setFilterState({ ...DEFAULT_FILTER, ...f })); }, []);
  useEffect(() => {
    if (!user || !online || !weeks || !daysKey) return;
    let current = true;
    const from = new Date(); from.setDate(from.getDate() - appConfig.services.daysBack);
    const to = new Date(); to.setDate(to.getDate() + weeks * 7);
    api.events(ymd(from), ymd(to), daysKey.split(',').map(Number))
      .then((list) => {
        if (!current) return;
        setError(false);
        setEvents(list.filter((e) => Date.parse(e.endDate || e.startDate) > Date.now() - appConfig.services.hideAfterEndHours * 3600_000));
      })
      .catch((err) => {
        if (!current) return;
        if (err instanceof ApiError && err.status === 0) onOffline();
        else setError(true);
      });
    return () => { current = false; };
  }, [user, online, onOffline, weeks, daysKey]);

  const dayName = (day: number, weekday: 'short' | 'long') =>
    dateTime(new Date(2024, 0, 7 + day).toISOString(), { weekday }).replace(/\.$/, ''); // 7 Jan 2024 is a Sunday
  const summary = !filter ? '' : t('events_filter_summary', {
    days: filter.days.length === 7 ? t('events_filter_everyDay') : WEEK_ORDER.filter((d) => filter.days.includes(d)).map((d) => dayName(d, 'short')).join(', '),
    weeks: filter.weeks,
  });
  const setFilter = (next: EventFilter) => { setFilterState(next); void setPref('events-filter', next); };
  const toggleDay = (day: number) => {
    if (!filter) return;
    const days = filter.days.includes(day) ? filter.days.filter((d) => d !== day) : [...filter.days, day];
    if (days.length) setFilter({ ...filter, days }); // at least one day stays on
  };

  const savedIds = new Set(saved.map((s) => s.event.id));
  const offlineOnly = !online;
  const checking = online && user === undefined;
  const list: { event: CtEvent; songs?: number }[] = offlineOnly || !events
    ? recentSetlists(saved).filter((s) => s.songs.length > 0).map((s) => ({ event: s.event, songs: s.songs.length }))
    : events
      .filter((e) => !filter || filter.days.includes(weekdayOf(e))) // hides a day at once while the list reloads
      .map(({ songs, ...event }) => ({ event, songs }));

  return (
    <div className="app">
      <header className="topbar">
        <div className="title"><Wordmark /></div>
        {user && <button className="icon-btn" onClick={onSignOut} aria-label={t('signOut')}><IconSignOut /></button>}
      </header>
      <main className="page">
        <div className="page-title-row">
          <h1 className="page-title">{t('events_title')}</h1>
          {!offlineOnly && filter && (
            <button className="filter-btn" onClick={() => setFilterOpen(true)} aria-haspopup="dialog" aria-label={`${t('events_filter')}: ${summary}`}>
              <IconFilter size={20} /><span>{summary}</span>
            </button>
          )}
        </div>
        <p className="page-sub">{offlineOnly ? t('events_offline') : t('events_sub')}</p>
        <UpdateReady />
        <InstallHint />
        {offlineOnly && <p className="banner"><IconCloudOff size={18} />{t('offline_banner')}</p>}
        {error && <p className="error" role="alert">{t('events_failed')}</p>}
        {(checking || (!offlineOnly && events === null && !error)) && <p className="hint">{t('loading')}</p>}
        {list.length === 0 && !checking && (offlineOnly || events !== null) && (
          <div className="empty"><p>{offlineOnly ? t('events_noneSaved') : t('events_none', { weeks: filter?.weeks ?? DEFAULT_FILTER.weeks })}</p></div>
        )}
        <nav aria-label={t('events_title')}>
          {list.map(({ event, songs }) => <EventRow key={event.id} event={event} songs={songs} saved={savedIds.has(event.id)} />)}
        </nav>
        <div className="group" style={{ marginTop: 24 }}>
          <button className="menu-item" onClick={() => go('#/free')}><IconMetronome />{t('free_title')}</button>
          <p className="hint">{t('free_sub')}</p>
        </div>
      </main>
      {filterOpen && filter && (
        <Sheet title={t('events_filter')} onClose={closeFilter} closeLabel={t('close')}>
          <div className="event-filter">
            <div className="group-label" id="filter-days">{t('events_filter_days')}</div>
            <div className="seg meters" role="group" aria-labelledby="filter-days">
              {WEEK_ORDER.map((day) => (
                <button key={day} aria-pressed={filter.days.includes(day)} onClick={() => toggleDay(day)} aria-label={dayName(day, 'long')}>
                  {dayName(day, 'short')}
                </button>
              ))}
            </div>
            <div className="group-label" id="filter-weeks">{t('events_filter_weeks')}</div>
            <div className="seg" role="group" aria-labelledby="filter-weeks">
              {WEEK_CHOICES.map((w) => (
                <button key={w} aria-pressed={filter.weeks === w} onClick={() => setFilter({ ...filter, weeks: w })}>{w}</button>
              ))}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
