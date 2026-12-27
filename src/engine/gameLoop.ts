import { FIXED_DT } from './constants';

/**
 * Decoupled 60 Hz fixed-timestep game loop with spiral-of-death clamping.
 */
export class FixedTimestepLoop {
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private running = false;

  private readonly onUpdate: () => void;
  private readonly onRender: () => void;

  constructor(onUpdate: () => void, onRender: () => void) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (now: number): void => {
    if (!this.running) return;

    const rawDelta = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    // Clamp max frame delta to 100ms to prevent simulation spiral after tab switch
    const frameDelta = Math.min(rawDelta, 0.1);
    this.accumulator += frameDelta;

    while (this.accumulator >= FIXED_DT) {
      this.onUpdate();
      this.accumulator -= FIXED_DT;
    }

    this.onRender();
    this.rafId = requestAnimationFrame(this.tick);
  };
}
