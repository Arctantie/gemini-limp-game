import { FIXED_DT } from './constants';

/**
 * Decoupled 60 Hz fixed-timestep game loop with spiral-of-death clamping
 * and optional simulation speed multiplier (used for Hyper Speed 1.5x House Rule).
 */
export class FixedTimestepLoop {
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private running = false;
  private speedMultiplier: number;

  private readonly onUpdate: () => void;
  private readonly onRender: () => void;

  constructor(onUpdate: () => void, onRender: () => void, speedMultiplier = 1.0) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
    this.speedMultiplier = speedMultiplier;
  }

  public setSpeedMultiplier(mult: number): void {
    this.speedMultiplier = Math.max(0.5, Math.min(2.0, mult));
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
    const frameDelta = Math.min(rawDelta, 0.1) * this.speedMultiplier;
    this.accumulator += frameDelta;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 6) {
      this.onUpdate();
      this.accumulator -= FIXED_DT;
      steps++;
    }

    this.onRender();
    this.rafId = requestAnimationFrame(this.tick);
  };
}
