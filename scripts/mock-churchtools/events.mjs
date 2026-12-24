// The services of the fake ChurchTools, around today, with their agendas.
import { SONG_BY_ID, arrId } from './songs.mjs';

const DAY = 86_400_000;

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
export const EVENTS = [];
for (
  let d = new Date(today.getTime() - 60 * DAY);
  d < new Date(today.getTime() + 90 * DAY);
  d = new Date(d.getTime() + DAY)
) {
  const id = Number(ymd(d).replace(/-/g, ''));
  if (d.getUTCDay() === 0)
    EVENTS.push({
      id: id * 10 + 1,
      name: 'Gottesdienst',
      startDate: `${ymd(d)}T09:00:00Z`,
      endDate: `${ymd(d)}T10:30:00Z`,
    });
  if (d.getUTCDay() === 4)
    EVENTS.push({
      id: id * 10 + 2,
      name: 'Bandprobe',
      startDate: `${ymd(d)}T18:00:00Z`,
      endDate: `${ymd(d)}T20:00:00Z`,
    });
  // events the services list leaves out: one without an agenda, one whose agenda has no songs
  if (d.getUTCDay() === 0)
    EVENTS.push({
      id: id * 10 + 3,
      name: 'Kirchencafé',
      startDate: `${ymd(d)}T11:00:00Z`,
      endDate: `${ymd(d)}T12:00:00Z`,
      agenda: 'none',
    });
  if (d.getUTCDay() === 0)
    EVENTS.push({
      id: id * 10 + 4,
      name: 'Abendandacht',
      startDate: `${ymd(d)}T18:00:00Z`,
      endDate: `${ymd(d)}T19:00:00Z`,
      agenda: 'empty',
    });
}
export const EVENT_BY_ID = new Map(EVENTS.map((e) => [e.id, e]));
export function songsOf(event) {
  const w = Math.floor(Date.parse(event.startDate) / (7 * DAY));
  const order = [101, 102, 103, 104, 105];
  const k = ((w % 5) + 5) % 5;
  return [...order.slice(k), ...order.slice(0, k)].map((id) => SONG_BY_ID.get(id));
}
export function agenda(event) {
  const base = event.id * 100;
  let pos = 1;
  const items = [{ id: base + pos, position: pos++, type: 'header', title: 'Lobpreis', song: null }];
  for (const s of songsOf(event))
    items.push({
      id: base + pos,
      position: pos++,
      type: 'song',
      title: s.name,
      song: { songId: s.id, arrangementId: arrId(s), title: s.name, arrangement: 'Standard' },
    });
  items.push({ id: base + pos, position: pos++, type: 'normal', title: 'Predigt', song: null });
  return { id: event.id, name: event.name, items };
}
