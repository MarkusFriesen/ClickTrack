// The code with which a phone joins the hub: whoever stands in the room can read it from the computer.

import { randomInt } from 'node:crypto';
import { getHubPairingCode } from '../config';
import { sameSecret } from '../same-secret';

/** Without the letters and digits that look alike. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 6;

const store = globalThis as typeof globalThis & { __hubPairingCode?: string };

/** The code of this run: HUB_PAIRING_CODE, else a random one. */
export function pairingCode(): string {
  return (store.__hubPairingCode ??=
    getHubPairingCode() ?? Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''));
}

/** Capital letters, spaces and hyphens do not matter. */
export function isPairingCode(sent: string): boolean {
  return sameSecret(sent.replace(/[\s-]/g, '').toUpperCase(), pairingCode());
}
