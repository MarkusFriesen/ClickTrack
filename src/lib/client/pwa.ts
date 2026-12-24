// Installed-app plumbing: service worker registration and updates, the "ready for flight mode" check,
// persistent storage and the install offer. The worker itself is scripts/sw.src.js (built into public/sw.js).
//
// Update path: a new version downloads completely in the background and then waits. It takes over
//   - at the next launch: when the app starts and a finished update is already waiting, on the services or sign-in
//     screen (nothing can be playing there yet), or when no window of the app is left open;
//   - or when the person taps "Update now", which only the services and sign-in screens offer.
// It never takes over while the stage or free play is open, so a running click is never cut off.

import { useSyncExternalStore } from 'react';
import { appConfig } from '@/lib/app-config';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaState {
  /** A new version is downloaded and waits. */
  updateReady: boolean;
  /** The browser offers installing (Chrome, Edge, Samsung Internet). */
  canInstall: boolean;
}

let state: PwaState = { updateReady: false, canInstall: false };
const SERVER_STATE: PwaState = { updateReady: false, canInstall: false };
const listeners = new Set<() => void>();
const setState = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
    () => SERVER_STATE,
  );
}

const swEnabled = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && process.env.NODE_ENV === 'production';

/** Screens where nothing plays: only here may an update reload the page. */
const calmScreen = () => !/^#\/?(e|free)(\/|$)/.test(window.location.hash);

let registration: ServiceWorkerRegistration | null = null;
let installPrompt: InstallPromptEvent | null = null;
let started = false;
let applying = false;
let lastCheck = 0;

/** Starts once per page: install offer, service worker, update checks. */
export function startPwa(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  const early = (window as Window & { __ctInstall?: InstallPromptEvent }).__ctInstall;
  if (early) {
    installPrompt = early;
    setState({ canInstall: true });
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e as InstallPromptEvent;
    setState({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    setState({ canInstall: false });
  });

  if (!swEnabled()) return;
  const sw = navigator.serviceWorker;
  // the page reloads only after the person asked for the update (or at launch, see above)
  sw.addEventListener('controllerchange', () => {
    if (applying && calmScreen()) window.location.reload();
  });
  sw.register('/sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      registration = reg;
      const watch = (worker: ServiceWorker | null) => {
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && sw.controller) setState({ updateReady: true });
        });
      };
      if (reg.waiting && sw.controller) {
        // an update finished while the app was away: this is the next launch, so take it now if nothing can play
        if (calmScreen() && document.visibilityState === 'visible') applyUpdate();
        else setState({ updateReady: true });
      }
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      // an installed app can stay open for days: look for a new version when it comes back to the front
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate();
      });
    })
    .catch(() => undefined);
}

/** Asks the server for a new worker (in the background; a dead network only delays it). */
export function checkForUpdate(): void {
  if (!registration || Date.now() - lastCheck < appConfig.device.updateCheckIntervalMs) return;
  lastCheck = Date.now();
  registration.update().catch(() => undefined);
}

/** Lets the waiting version take over and reloads the page into it. Call only where nothing is playing. */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (!waiting || applying) return;
  applying = true;
  waiting.postMessage({ type: 'skip-waiting' });
  // if the switch does not happen (the worker was replaced meanwhile), a reload still lands on a working version
  setTimeout(() => {
    if (calmScreen()) window.location.reload();
  }, appConfig.device.updateReloadDelayMs);
}

export type AppFiles = { state: 'unsupported' } | { state: 'pending' | 'ready'; total?: number; missing?: number };

/** Whether the service worker in charge has every file of the app (shell, scripts, fonts, icons, voices). */
export function appFilesStatus(): Promise<AppFiles> {
  if (!swEnabled()) return Promise.resolve({ state: 'unsupported' });
  const ctrl = navigator.serviceWorker.controller;
  if (!ctrl) return Promise.resolve({ state: 'pending' });
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve({ state: 'pending' }), appConfig.device.appFilesStatusTimeoutMs);
    channel.port1.onmessage = (e: MessageEvent<{ total?: number; missing?: number }>) => {
      clearTimeout(timer);
      const { total = 0, missing = -1 } = e.data ?? {};
      resolve({ state: total > 0 && missing === 0 ? 'ready' : 'pending', total, missing });
    };
    ctrl.postMessage({ type: 'status' }, [channel.port2]);
  });
}

let persistAsked = false;
/** Asks the browser not to clear this site's storage (saved services, voices) when space runs low. Quiet if refused. */
export async function keepDataOnDevice(): Promise<void> {
  if (persistAsked) return;
  persistAsked = true;
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported or refused: the data is still stored, just not protected from eviction */
  }
}

/** Shows the browser's install dialog (only when `canInstall`). */
export async function promptInstall(): Promise<void> {
  const e = installPrompt;
  if (!e) return;
  installPrompt = null;
  setState({ canInstall: false });
  try {
    await e.prompt();
    await e.userChoice;
  } catch {
    /* dismissed or no longer allowed */
  }
}

/** Running as an installed app (home screen), not in a browser tab. */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Which kind of browser on iPhone or iPad, where no page can start an install: it is always Share -> Add to Home
 * Screen. 'safari': Safari's Share button. 'other': Chrome, Edge, Firefox... (iOS 16.4+), Share sits in the
 * address bar or the browser menu. 'inapp': a browser inside another app (Instagram, Facebook, Google app...),
 * which cannot add to the home screen at all. null: not iOS.
 */
export type IosBrowser = 'safari' | 'other' | 'inapp' | null;
export function iosBrowser(): IosBrowser {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios) return null;
  if (/FBAN|FBAV|Instagram|LinkedInApp|Line\/|Snapchat|TikTok|musical_ly|Twitter|GSA\/|WhatsApp/.test(ua))
    return 'inapp';
  if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave/.test(ua)) return 'other';
  // a web view without "Safari" in its user agent is some app's built-in browser
  return /Safari\//.test(ua) ? 'safari' : 'inapp';
}
