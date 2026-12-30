import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { beginAttempt } from '../attempt-limit';
import { getHubHandoverOrigins } from '../config';
import { safeReturnPath } from '../../return-path';
import { isPairingCode, pairingCode } from './pairing';

const store = globalThis as typeof globalThis & { __hubPairingCode?: string };
beforeEach(() => {
  delete store.__hubPairingCode;
  delete process.env.HUB_PAIRING_CODE;
});

test('a random code of six clear characters, the same until the server restarts', () => {
  const code = pairingCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(pairingCode(), code);
  assert.equal(isPairingCode(code), true);
  assert.equal(isPairingCode(` ${code.slice(0, 3)}-${code.slice(3).toLowerCase()}`), true);
  for (const wrong of ['', code.slice(1), `${code}A`]) assert.equal(isPairingCode(wrong), false);
});

test('a fixed code from the settings; a weak one is refused', () => {
  process.env.HUB_PAIRING_CODE = 'drum-2026';
  assert.equal(pairingCode(), 'DRUM2026');
  assert.equal(isPairingCode('drum2026'), true);
  delete store.__hubPairingCode;
  process.env.HUB_PAIRING_CODE = '1234';
  assert.throws(pairingCode, /6 to 32/);
});

test('wrong codes are limited per device, right ones do not count', () => {
  for (let i = 0; i < 5; i++) beginAttempt('a', 3)();
  for (let i = 0; i < 3; i++) beginAttempt('a', 3);
  assert.throws(() => beginAttempt('a', 3), /Too many/);
  assert.doesNotThrow(() => beginAttempt('b', 3));
});

test('the pages that may hand over', () => {
  process.env.HUB_HANDOVER_ORIGINS = ' https://click.example.org/, http://localhost:3991 ,';
  assert.deepEqual(getHubHandoverOrigins(), ['https://click.example.org', 'http://localhost:3991']);
  for (const bad of ['*', 'click.example.org', 'https://click.example.org/app', 'ftp://x']) {
    process.env.HUB_HANDOVER_ORIGINS = bad;
    assert.throws(getHubHandoverOrigins, /HUB_HANDOVER_ORIGINS/, bad);
  }
});

test('after joining only pages of this app open', () => {
  assert.equal(safeReturnPath('/#/e/5'), '/#/e/5');
  assert.equal(safeReturnPath('/display'), '/display');
  const elsewhere = [null, '', 'x', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example'];
  for (const bad of [...elsewhere, '/.//evil.example', '/join?code=x', '/api/events'])
    assert.equal(safeReturnPath(bad), '/');
});
