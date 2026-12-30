import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getConfig, getHubDataDir, isHubMode, parseBrandingConfig } from '../config';

test('hub mode needs no ChurchTools and never asks for a secure cookie', () => {
  assert.equal(isHubMode({}), false);
  assert.equal(isHubMode({ HUB_MODE: 'on' }), false);
  assert.throws(() => parseBrandingConfig({}), /CHURCHTOOLS_URL/);
  assert.equal(parseBrandingConfig({ HUB_MODE: 'offline', CHURCH_NAME: 'X' }).churchName, 'X');

  delete process.env.CHURCHTOOLS_URL;
  delete process.env.SESSION_SECRET;
  process.env.COOKIE_SECURE = 'true';
  assert.throws(getConfig, /CHURCHTOOLS_URL/);
  process.env.HUB_MODE = 'offline';
  assert.throws(getConfig, /SESSION_SECRET/);
  process.env.SESSION_SECRET = 'x'.repeat(32);
  assert.equal(getConfig().cookieSecure, false);
  process.env.DATA_DIR = 'some-data';
  assert.match(getHubDataDir(), /some-data[\\/]hub$/);
});
