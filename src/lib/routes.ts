// The screens and their addresses. The app is one page: the address after the # says which screen is shown.

export type Route =
  | { name: 'home' }
  | { name: 'event'; id: number }
  | { name: 'edit'; id: number; index: number }
  | { name: 'record'; id: number; index: number }
  | { name: 'free' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'free') return { name: 'free' };
  if (parts[0] === 'e' && /^\d+$/.test(parts[1] ?? '')) {
    const id = Number(parts[1]);
    if (parts[2] === 'edit' && /^\d+$/.test(parts[3] ?? '')) return { name: 'edit', id, index: Number(parts[3]) };
    if (parts[2] === 'record' && /^\d+$/.test(parts[3] ?? '')) return { name: 'record', id, index: Number(parts[3]) };
    return { name: 'event', id };
  }
  return { name: 'home' };
}

export const go = (hash: string) => {
  window.location.hash = hash;
};
