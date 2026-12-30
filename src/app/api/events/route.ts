import type { CtEvent, CtEventSummary } from '@/lib/types';
import { appConfig } from '@/lib/app-config';
import { withChurchTools } from '@/lib/server/auth';
import { isHubMode } from '@/lib/server/config';
import { fetchAllEvents } from '@/lib/server/churchtools';
import { hubEvents, parseEventsQuery } from '@/lib/server/events-query';
import { json } from '@/lib/server/http';
import { withHubUser } from '@/lib/server/hub/access';
import { listHubSetlists } from '@/lib/server/hub/setlists';
import { countAgendaSongs, toCtEvent } from '@/lib/server/songs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  if (isHubMode())
    return withHubUser(async () => json<CtEventSummary[]>(hubEvents(listHubSetlists(), parseEventsQuery(params))));

  return withChurchTools(async ({ client }) => {
    const { from, to, onDays } = parseEventsQuery(params);
    const events = await fetchAllEvents(client, from, to);
    // only the filter's weekdays (before reading agendas), and only services with at least one song in their agenda;
    // events without an agenda are left out too
    const counted = await withSongCounts(client, events.map(toCtEvent).filter(onDays));
    return json<CtEventSummary[]>(counted.filter((e) => e.songs > 0));
  });
}
