/**
 * Limits how often each key may do something: `burst` times at once, and `perSecond` times a second in the long run.
 * Kept in this process's memory.
 */
export class TokenBuckets {
  private readonly buckets = new Map<number, { tokens: number; at: number }>();

  constructor(
    private readonly perSecond: number,
    private readonly burst: number,
  ) {}

  /** False when `key` has to wait. `now` in ms. */
  take(key: number, now: number): boolean {
    const known = this.buckets.get(key);
    // a clock that was set back refills nothing, and takes nothing away
    const refill = known ? (Math.max(0, now - known.at) / 1000) * this.perSecond : 0;
    const tokens = known ? Math.min(this.burst, known.tokens + refill) : this.burst;
    if (!known) this.forgetFull(now);
    const allowed = tokens >= 1;
    this.buckets.set(key, { tokens: allowed ? tokens - 1 : tokens, at: now });
    return allowed;
  }

  /** A bucket that is full again is the same as none. */
  private forgetFull(now: number): void {
    const refillMs = (this.burst / this.perSecond) * 1000;
    for (const [key, { at }] of this.buckets) if (now - at >= refillMs) this.buckets.delete(key);
  }
}
