const TIMER_MS = 25;

/** Seconds of audio scheduled ahead. Covers the longest spoken lead-in (a soft consonant before the beat). */
const LOOKAHEAD_VISIBLE = 0.3;
/** Hidden pages get throttled timers: schedule further ahead so the click does not stutter. */
const LOOKAHEAD_HIDDEN = 1.6;

export const isHidden = () => typeof document !== 'undefined' && document.hidden;
export const lookahead = () => (isHidden() ? LOOKAHEAD_HIDDEN : LOOKAHEAD_VISIBLE);

// A worker timer keeps ticking at ~25 ms when the main thread's timers are throttled.
const WORKER_SOURCE = `
let id = null;
onmessage = (e) => {
  clearInterval(id);
  id = e.data === 'start' ? setInterval(() => postMessage(0), ${TIMER_MS}) : null;
};`;

/** Calls `onTick` about every 25 ms while started, also in a hidden page where the browser allows a worker. */
export class TickTimer {
  private worker: Worker | null = null;
  private fallback: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly onTick: () => void) {}

  start(): void {
    try {
      if (!this.worker) {
        this.worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
        this.worker.onmessage = () => this.onTick();
      }
      this.worker.postMessage('start');
    } catch {
      this.fallback = setInterval(this.onTick, TIMER_MS);
    }
  }

  stop(): void {
    this.worker?.postMessage('stop');
    if (this.fallback) clearInterval(this.fallback);
    this.fallback = null;
  }
}
