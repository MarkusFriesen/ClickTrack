'use client';

import { useEffect, useState } from 'react';
import { type Route, parseHash } from '@/lib/routes';

/** The screen the address asks for. */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}
