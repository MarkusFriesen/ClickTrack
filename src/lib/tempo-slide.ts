// Sliding a finger across the beat plates changes the tempo of the playing song: to the right faster, to the left
// slower. A slow slide moves the tempo a little per distance, a quick one more, like a pointer that accelerates.
// Pure, so the feel can be tested and tuned (numbers in appConfig.playback.tempoSlide).

import { appConfig } from './app-config';

export interface SlideState {
  x0: number;
  y0: number;
  lastX: number;
  lastT: number;
  /**
   * The slide has begun: the finger travelled far enough sideways. Before that nothing changes (a brush is not a
   * slide).
   */
  armed: boolean;
  /** The touch turned out to be something else (it moved up or down): ignored until it ends. */
  dead: boolean;
  /** Smoothed finger speed in px per ms. */
  speed: number;
  /** Tempo change so far, in BPM (fractional; see slideBpm). */
  acc: number;
}

/** A touch went down at (x, y) at time t (ms). */
export function slideStart(x: number, y: number, t: number): SlideState {
  return { x0: x, y0: y, lastX: x, lastT: t, armed: false, dead: false, speed: 0, acc: 0 };
}

/** How much a pixel counts at this finger speed: 1 for a slow slide, up to fastGain for a quick one. */
export function slideGain(speed: number): number {
  const c = appConfig.playback.tempoSlide;
  if (speed <= c.slowSpeed) return 1;
  if (speed >= c.fastSpeed) return c.fastGain;
  return 1 + ((c.fastGain - 1) * (speed - c.slowSpeed)) / (c.fastSpeed - c.slowSpeed);
}

/** The touch moved to (x, y) at time t (ms). */
export function slideMove(s: SlideState, x: number, y: number, t: number): SlideState {
  if (s.dead) return s;
  const c = appConfig.playback.tempoSlide;
  if (!s.armed) {
    const dx = Math.abs(x - s.x0),
      dy = Math.abs(y - s.y0);
    // clearly sideways: the slide begins here, and counting starts from this point
    if (dx >= c.armPx && dx >= dy * 1.5) return { ...s, armed: true, lastX: x, lastT: t, speed: 0, acc: 0 };
    if (dy >= c.armPx) return { ...s, dead: true };
    return s;
  }
  const dx = x - s.lastX;
  const dt = Math.max(1, t - s.lastT);
  // single move events are jittery: smooth the speed a little
  const speed = s.speed * 0.6 + (Math.abs(dx) / dt) * 0.4;
  return { ...s, lastX: x, lastT: t, speed, acc: s.acc + (dx * slideGain(speed)) / c.pxPerBpm };
}

/** The tempo change of the slide so far, in whole BPM (positive = faster). */
export function slideBpm(s: SlideState): number {
  return s.armed ? Math.round(s.acc) || 0 : 0;
}
