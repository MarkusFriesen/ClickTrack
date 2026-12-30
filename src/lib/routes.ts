// The screens and their addresses. The app is one page: the address after the # says which screen is shown.

/** A song opened from the list of all clicktracks: its editor, or recording its sections. */
export interface SavedSongRoute {
  name: 'savedEdit' | 'savedRecord';
  songId: number;
  arrangementId: number;
}

export type Route =
  | { name: 'home' }
  | { name: 'event'; id: number }
  | { name: 'edit'; id: number; index: number }
  | { name: 'record'; id: number; index: number }
  | { name: 'free' }
  | { name: 'backup' }
  | SavedSongRoute;

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'free') return { name: 'free' };
  if (parts[0] === 'backup') {
    const [, songId = '', arrangementId = '', what] = parts;
    if (!/^\d+$/.test(songId) || !/^\d+$/.test(arrangementId)) return { name: 'backup' };
    const ids = { songId: Number(songId), arrangementId: Number(arrangementId) };
    if (what === 'edit') return { name: 'savedEdit', ...ids };
    if (what === 'record') return { name: 'savedRecord', ...ids };
    return { name: 'backup' };
  }
  if (parts[0] === 'e' && /^\d+$/.test(parts[1] ?? '')) {
    const id = Number(parts[1]);
    if (parts[2] === 'edit' && /^\d+$/.test(parts[3] ?? '')) return { name: 'edit', id, index: Number(parts[3]) };
    if (parts[2] === 'record' && /^\d+$/.test(parts[3] ?? '')) return { name: 'record', id, index: Number(parts[3]) };
    return { name: 'event', id };
  }
  return { name: 'home' };
}

const HOME: Route = { name: 'home' };

/** In hub mode there is no ChurchTools, so no list of all clicktracks and no backup: the services are shown instead. */
export const hubRoute = (route: Route): Route =>
  route.name === 'backup' || route.name === 'savedEdit' || route.name === 'savedRecord' ? HOME : route;

export const savedSongPath = (
  { songId, arrangementId }: { songId: number; arrangementId: number },
  what: 'edit' | 'record',
) => `#/backup/${songId}/${arrangementId}/${what}`;

export const go = (hash: string) => {
  window.location.hash = hash;
};
