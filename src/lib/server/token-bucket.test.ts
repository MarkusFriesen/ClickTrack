import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TokenBuckets } from './token-bucket';

test('a burst passes, then only as many as are refilled; each key has its own', () => {
  const buckets = new TokenBuckets(10, 20);
  const passed = (key: number, now: number, tries: number) =>
    Array.from({ length: tries }, () => buckets.take(key, now)).filter(Boolean).length;
  assert.equal(passed(1, 0, 100), 20);
  assert.equal(passed(1, 500, 100), 5);
  assert.equal(passed(2, 500, 1), 1);
  assert.equal(passed(1, 60_000, 100), 20);
});

test('the app itself, with a cue every 250 ms, is never held up', () => {
  const buckets = new TokenBuckets(10, 20);
  for (let now = 0; now < 60_000; now += 250) assert.ok(buckets.take(1, now));
});

test('a clock that is set back does not lock anybody out', () => {
  const buckets = new TokenBuckets(10, 20);
  buckets.take(1, 3_600_000);
  assert.ok(buckets.take(1, 0));
});
