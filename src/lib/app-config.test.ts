import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appConfig } from './app-config';
import { CUE_LEAD_BARS, MAX_BPM, MIN_BPM } from './track';

test('the server date range covers the largest weeks choice plus the days back', () => {
  const { weeksChoices, daysBack, maxRangeDays } = appConfig.services;
  assert.ok(maxRangeDays >= Math.max(...weeksChoices) * 7 + daysBack);
});

test('saved services are kept at least as long as the list shows them', () => {
  assert.ok(appConfig.device.savedServiceRetentionDays >= appConfig.services.savedDaysBack);
});

test('min tempo is below max tempo and the default tempo lies between them', () => {
  const { minBpm, maxBpm } = appConfig.limits;
  assert.ok(minBpm < maxBpm);
  assert.ok(appConfig.playback.defaultBpm >= minBpm && appConfig.playback.defaultBpm <= maxBpm);
  assert.equal(MIN_BPM, minBpm);
  assert.equal(MAX_BPM, maxBpm);
});

test('the default weeks value is one of the choices; default weekdays are valid weekdays', () => {
  const { defaultWeeks, weeksChoices, defaultDays, weekdayOrder } = appConfig.services;
  assert.ok((weeksChoices as readonly number[]).includes(defaultWeeks));
  for (const d of defaultDays) assert.ok((weekdayOrder as readonly number[]).includes(d));
  assert.deepEqual([...weekdayOrder].sort(), [0, 1, 2, 3, 4, 5, 6]);
});

test('the three click levels each have a frequency and a gain', () => {
  const { frequencies, gains } = appConfig.playback.click;
  assert.equal(frequencies.length, 3);
  assert.equal(gains.length, 3);
  for (const f of frequencies) assert.ok(f > 0);
  for (const g of gains) assert.ok(g > 0 && g <= 1);
});

test('the exported aliases follow the config', () => {
  assert.equal(CUE_LEAD_BARS, appConfig.playback.cueLeadBars);
});
