import type { Frame, QueuedFrame } from './types';

type Listener = (frame: Frame | null) => void;

/** Hands each scheduled frame to the screens at the moment it is heard, on the browser's drawing beat. */
export class FrameFeed {
  /** The frame that is audible now (null while stopped). */
  last: Frame | null = null;
  private raf = 0;
  private readonly listeners = new Set<Listener>();

  /** `take` returns the latest frame that has become audible since the last call, or null when there is none. */
  constructor(private readonly take: () => Frame | null) {}

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.last);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.draw);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.emit(null);
  }

  /** Hands out the frame that is due. For a hidden page, which the browser does not draw. */
  update(): void {
    const frame = this.take();
    if (frame) this.emit(frame);
  }

  private draw = (): void => {
    this.update();
    this.raf = requestAnimationFrame(this.draw);
  };

  private emit(frame: Frame | null): void {
    this.last = frame;
    for (const l of this.listeners) l(frame);
  }
}

/** Takes everything due by `now` off the queue and returns the latest of it. */
export function takeDue(queue: QueuedFrame[], now: number): QueuedFrame | null {
  let frame: QueuedFrame | null = null;
  while (queue.length && queue[0].time <= now) frame = queue.shift()!;
  return frame;
}
