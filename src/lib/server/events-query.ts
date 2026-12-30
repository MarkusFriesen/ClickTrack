// What GET /api/events is asked for: a range of days, the weekdays and the device's time zone.

import { appConfig } from '../app-config';
import type { CtEvent, CtEventSummary, Setlist } from '../types';
import { HttpError } from './http';

const MAX_RANGE_DAYS = appConfig.services.maxRangeDays;
const DAY_MS = 24 * 3600 * 1000;

export interface EventsQuery {
  /** First and last day, YYYY-MM-DD. */
  from: string;
  to: string;
  /** The event is on one of the weekdays, in the device's time zone. */
  onDays: (event: CtEvent) => boolean;
  /** The event's day (YYYY-MM-DD) in the device's time zone. */
  dayOf: (event: CtEvent) => string;
}

function parseDay(value: string | null, name: string): number {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) throw new HttpError(400, `Query parameter "${name}" must be a date in the form YYYY-MM-DD`);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new HttpError(400, `Query parameter "${name}" is not a valid date`);
  }
  return time;
}

/** Weekdays to keep, 0 = Sunday as in Date.getDay, e.g. "0,3". */
function parseDays(value: string | null): Set<number> {
  const days = (value ?? '').split(',').map((d) => d.trim());
  if (!value || days.some((d) => !/^[0-6]$/.test(d)))
    throw new HttpError(400, 'Query parameter "days" must list weekdays 0-6, separated by commas');
  return new Set(days.map(Number));
}

function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat(locale, options);
  } catch {
    throw new HttpError(400, 'Query parameter "tz" is not a known time zone');
  }
}

export function parseEventsQuery(params: URLSearchParams): EventsQuery {
  const from = params.get('from');
  const to = params.get('to');
  const fromTime = parseDay(from, 'from');
  const toTime = parseDay(to, 'to');
  const days = parseDays(params.get('days'));
  const timeZone = params.get('tz') || 'UTC';
  const weekday = dateFormat('en-US', { timeZone, weekday: 'short' });
  const day = dateFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  if (fromTime > toTime) throw new HttpError(400, '"from" must not be after "to"');
  if ((toTime - fromTime) / DAY_MS > MAX_RANGE_DAYS)
    throw new HttpError(400, `The range must not exceed ${MAX_RANGE_DAYS} days`);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    from: from as string,
    to: to as string,
    onDays: (event) => days.has(names.indexOf(weekday.format(new Date(event.startDate)))),
    dayOf: (event) => day.format(new Date(event.startDate)),
  };
}

/** Hub mode: the handed-over services the query asks for, like those from ChurchTools only with songs. */
export function hubEvents(setlists: readonly Setlist[], { from, to, onDays, dayOf }: EventsQuery): CtEventSummary[] {
  return setlists
    .map(({ event, songs }) => ({ ...event, songs: songs.length }))
    .filter((e) => e.songs > 0 && onDays(e) && dayOf(e) >= from && dayOf(e) <= to);
}
