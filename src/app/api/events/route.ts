import type { CtEvent, CtEventSummary } from '@/lib/types';
import { appConfig } from '@/lib/app-config';
import { withChurchTools } from '@/lib/server/auth';
import { fetchAllEvents } from '@/lib/server/churchtools';
import { HttpError, json } from '@/lib/server/http';
import { countAgendaSongs, toCtEvent } from '@/lib/server/songs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_RANGE_DAYS = appConfig.services.maxRangeDays;
const DAY_MS = 24 * 3600 * 1000;

/** Adds each event's song count, reading at most `agendaConcurrency` agendas at once. */
async function withSongCounts(
  client: Parameters<typeof countAgendaSongs>[0],
  events: CtEvent[],
): Promise<CtEventSummary[]> {
  const result: CtEventSummary[] = new Array(events.length);
  let next = 0;
  const worker = async () => {
    while (next < events.length) {
      const i = next++;
      result[i] = { ...events[i], songs: await countAgendaSongs(client, events[i].id) };
    }
  };
  await Promise.all(Array.from({ length: Math.min(appConfig.services.agendaConcurrency, events.length) }, worker));
  return result;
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

/** Weekday of the event's start in the device's time zone, so it matches what the filter shows. */
function weekdayIn(timeZone: string): (event: CtEvent) => number {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' });
  } catch {
    throw new HttpError(400, 'Query parameter "tz" is not a known time zone');
  }
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return (event) => names.indexOf(format.format(new Date(event.startDate)));
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const from = params.get('from');
  const to = params.get('to');

  return withChurchTools(async ({ client }) => {
    const fromTime = parseDay(from, 'from');
    const toTime = parseDay(to, 'to');
    const days = parseDays(params.get('days'));
    const weekdayOf = weekdayIn(params.get('tz') || 'UTC');
    if (fromTime > toTime) throw new HttpError(400, '"from" must not be after "to"');
    if ((toTime - fromTime) / DAY_MS > MAX_RANGE_DAYS)
      throw new HttpError(400, `The range must not exceed ${MAX_RANGE_DAYS} days`);

    const events = await fetchAllEvents(client, from as string, to as string);
    // only the filter's weekdays (before reading agendas), and only services with at least one song in their agenda;
    // events without an agenda are left out too
    const onDays = events.map(toCtEvent).filter((e) => days.has(weekdayOf(e)));
    const counted = await withSongCounts(client, onDays);
    return json<CtEventSummary[]>(counted.filter((e) => e.songs > 0));
  });
}
