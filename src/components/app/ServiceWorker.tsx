'use client';

import { useEffect } from 'react';
import { startPwa } from '@/lib/client/pwa';

/**
 * Registers the service worker (production only), which downloads the complete app (scripts, fonts, icons, voices)
 * when it installs, and keeps the install offer and update checks running. See src/lib/client/pwa.ts.
 */
export function ServiceWorker() {
  useEffect(() => {
    startPwa();
  }, []);
  return null;
}
