// Opens the beamer window, full-screen on the projector where the browser can do that (Chrome and Edge on a computer,
// Window Management API). Everywhere else it is a plain window that is moved there by hand.

import { BEAMER_CHANNEL, BEAMER_PATH } from '@/lib/beamer/messages';

/** The parts of the Window Management API that are used here; TypeScript does not know it yet. */
export interface ScreenInfo {
  isPrimary: boolean;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
}
export interface Screens {
  screens: readonly ScreenInfo[];
  currentScreen: ScreenInfo;
}
type ScreenWindow = Window & { getScreenDetails?: () => Promise<Screens> };

/** The projector: a screen the stage is not on, if possible not the main one. */
export function pickBeamerScreen({ screens, currentScreen }: Screens): ScreenInfo | null {
  const others = screens.filter((s) => s !== currentScreen);
  return others.find((s) => !s.isPrimary) ?? others[0] ?? null;
}

async function findBeamerScreen(): Promise<ScreenInfo | null> {
  const w = window as ScreenWindow;
  // one screen only: do not ask for the permission
  if (!w.getScreenDetails || (w.screen as Screen & { isExtended?: boolean }).isExtended === false) return null;
  try {
    return pickBeamerScreen(await w.getScreenDetails());
  } catch {
    return null; // not allowed
  }
}

/** Must be called from a tap. False: the browser did not open the window. */
export async function openBeamerWindow(): Promise<boolean> {
  const s = await findBeamerScreen();
  // `fullscreen` is not known to every version; the others open a window as large as the screen
  const features = s
    ? `popup,fullscreen,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}`
    : 'popup,width=960,height=540';
  return window.open(BEAMER_PATH, BEAMER_CHANNEL, features) !== null;
}
