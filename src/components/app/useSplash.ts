'use client';

import { useEffect, useState } from 'react';
import { appConfig } from '@/lib/app-config';

/**
 * Takes the launch picture (Splash.tsx) away once the first screen is known. On a network that hangs it
 * waits at most a second; the saved services are listed while the check goes on.
 */
export function useSplash(screenKnown: boolean): void {
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), appConfig.network.launchWaitMs);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (screenKnown || waited) document.documentElement.dataset.ready = '1';
  }, [screenKnown, waited]);
}
