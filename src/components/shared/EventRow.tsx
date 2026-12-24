'use client';

import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import type { CtEvent } from '@/lib/types';
import { IconCheck } from './Icons';

/** One service in a list (home screen, and the saved services on the sign-in screen). */
export function EventRow({ event, songs, saved }: { event: CtEvent; songs?: number; saved: boolean }) {
  const { t, dateTime, plural } = useI18n();
  return (
    <button className="event-row" onClick={() => go(`#/e/${event.id}`)}>
      <span className="plate day on">
        <b>{dateTime(event.startDate, { day: 'numeric' })}</b>
        <small>{dateTime(event.startDate, { month: 'short' }).replace('.', '')}</small>
      </span>
      <span className="what">
        <b>{event.name || t('events_untitled')}</b>
        <span>
          {dateTime(event.startDate, { weekday: 'long', hour: '2-digit', minute: '2-digit' })}
          {songs !== undefined ? ` · ${plural('songs', songs)}` : ''}
        </span>
      </span>
      {saved && (
        <span className="saved">
          <IconCheck size={16} />
          {t('events_saved')}
        </span>
      )}
    </button>
  );
}
