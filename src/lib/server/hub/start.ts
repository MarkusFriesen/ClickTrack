import { getConfig, getEventSongConfig, getHubHandoverOrigins, isHubMode } from '../config';
import { pairingCode } from './pairing';
import { watchPeers } from './peer';

/** Prepares hub mode when the server starts (src/instrumentation.ts); does nothing without it. */
export function startHub(): void {
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  if (!isHubMode()) {
    const mode = process.env.HUB_MODE?.trim();
    if (mode) console.warn(`[hub] HUB_MODE=${mode} is unknown and ignored; the only value is "offline".`);
    return;
  }
  let code: string;
  try {
    getConfig();
    getEventSongConfig();
    if (!getHubHandoverOrigins().length)
      console.warn('[hub] HUB_HANDOVER_ORIGINS is not set: no page can hand over the click tracks of a service.');
    code = pairingCode();
  } catch (err) {
    // better now than when the band is waiting
    console.error(`[hub] cannot start: ${err instanceof Error ? err.message : 'unknown error'}`);
    process.exit(1);
  }
  watchPeers();
  const port = process.env.PORT || '3000';
  console.log(`[hub] Phones join at http://<address of this computer>:${port}/join?code=${code}`);
}
