import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appConfig } from './app-config';
import { slideBpm, slideGain, slideMove, slideStart, type SlideState } from './tempo-slide';

const c = appConfig.playback.tempoSlide;

/** A straight slide of `distance` px (after arming) at `speed` px/ms, in 8 ms steps, from the middle of the screen. */
function slide(distance: number, speed: number): SlideState {
  const dir = Math.sign(distance);
  let s = slideStart(200, 100, 0);
  let t = 0;
  // travel the arming distance first
  s = slideMove(s, 200 + dir * c.armPx, 100, (t += c.armPx / speed));
  const step = speed * 8;
  for (let d = step; d <= Math.abs(distance) + 1e-9; d += step)
    s = slideMove(s, 200 + dir * (c.armPx + d), 100, (t += 8));
  return s;
}

test('nothing changes until the finger has travelled the arming distance sideways', () => {
  let s = slideStart(200, 100, 0);
  s = slideMove(s, 200 + c.armPx - 1, 100, 50);
  assert.equal(s.armed, false);
  assert.equal(slideBpm(s), 0);
  s = slideMove(s, 200 + c.armPx, 100, 60);
  assert.equal(s.armed, true);
  assert.equal(slideBpm(s), 0, 'counting starts where the slide begins');
});

test('a slow slide changes the tempo by about one BPM per pxPerBpm; right is faster, left is slower', () => {
  assert.equal(slideBpm(slide(10 * c.pxPerBpm, 0.1)), 10);
  assert.equal(slideBpm(slide(-10 * c.pxPerBpm, 0.1)), -10);
  assert.equal(slideBpm(slide(c.pxPerBpm, 0.1)), 1, 'one step is reachable');
});

test('the same distance changes more when the finger moves quickly', () => {
  const far = 10 * c.pxPerBpm;
  const slow = slideBpm(slide(far, c.slowSpeed / 2));
  const quick = slideBpm(slide(far, c.fastSpeed * 2));
  assert.equal(slow, 10);
  assert.ok(quick > slow, `quick ${quick} against slow ${slow}`);
  assert.ok(quick <= Math.ceil(10 * c.fastGain), 'never more than the fastest gain allows');
});

test('the gain rises from 1 to fastGain between the slow and the fast speed', () => {
  assert.equal(slideGain(0), 1);
  assert.equal(slideGain(c.slowSpeed), 1);
  assert.equal(slideGain(c.fastSpeed), c.fastGain);
  assert.equal(slideGain(c.fastSpeed * 10), c.fastGain);
  const mid = slideGain((c.slowSpeed + c.fastSpeed) / 2);
  assert.ok(mid > 1 && mid < c.fastGain);
});

test('a touch that moves up or down is not a slide, and stays ignored', () => {
  let s = slideStart(200, 100, 0);
  s = slideMove(s, 205, 100 + c.armPx, 40);
  assert.equal(s.dead, true);
  s = slideMove(s, 400, 100 + c.armPx, 80);
  assert.equal(s.armed, false);
  assert.equal(slideBpm(s), 0);
});

test('a diagonal move must be clearly sideways to count', () => {
  let s = slideStart(200, 100, 0);
  s = slideMove(s, 200 + c.armPx, 100 + c.armPx - 1, 40); // about 45 degrees
  assert.equal(s.armed, false);
  let w = slideStart(200, 100, 0);
  w = slideMove(w, 200 + c.armPx * 2, 100 + 10, 40);
  assert.equal(w.armed, true);
});

test('sliding back returns to where it started', () => {
  let s = slide(60, 0.1);
  const t0 = s.lastT;
  for (let d = 0.8; d <= 60 + 1e-9; d += 0.8) s = slideMove(s, 200 + c.armPx + 60 - d, 100, t0 + d / 0.1);
  assert.equal(slideBpm(s), 0);
});
