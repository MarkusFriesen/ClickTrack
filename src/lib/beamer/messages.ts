// What the stage and the beamer window tell each other over a BroadcastChannel: same browser, no server, no network.

import type { BeamerCue } from './timeline';

export const BEAMER_CHANNEL = 'clicktrack-beamer';
export const BEAMER_PATH = '/display';

/** Everything the beamer window needs; each message replaces the one before. */
export interface BeamerState {
  title: string;
  /** Copyright line of the song. */
  credits?: string;
  /** Switched to black by hand. */
  black: boolean;
  /** Section to section, the slides with the time of each. */
  cues: BeamerCue[];
}

export const EMPTY_STATE: BeamerState = { title: '', black: false, cues: [] };

export type BeamerMessage =
  /** From the stage: what to show, whether a beamer is there, and that it should close. */
  | { type: 'state'; state: BeamerState }
  | { type: 'ping' }
  | { type: 'close' }
  /** From the beamer: it is there (`full`: it fills its screen) and wants the state; it goes away. */
  | { type: 'hello'; full: boolean }
  | { type: 'bye' };
