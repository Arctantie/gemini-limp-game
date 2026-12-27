import {
  DROP_MAX_INTERVAL_FRAMES,
  DROP_MIN_INTERVAL_FRAMES,
  DROP_TELEGRAPH_FRAMES,
  GROUND_Y,
} from './constants';
import { findLandingPlatform, getPlatformAt } from './platforms';
import type { DropKind, MidRoundDrop, Rect, StagePlatform } from './types';

/**
 * Manages telegraphed Mid-Round Supply Drops (Heal, Full Meter, Speed Boost,
 * and Slippery Banana/Oil Trap) spawning every ~15-19 seconds during active play.
 * Crates land cleanly on either one-way platforms or the main floor.
 */
export class DropManager {
  public drops: MidRoundDrop[] = [];
  private nextDropTimer = 0;
  private dropIdCounter = 1;

  constructor() {
    this.resetForRound();
  }

  public resetForRound(): void {
    this.drops = [];
    this.nextDropTimer =
      DROP_MIN_INTERVAL_FRAMES +
      Math.floor(Math.random() * (DROP_MAX_INTERVAL_FRAMES - DROP_MIN_INTERVAL_FRAMES));
  }

  public step(
    minX: number,
    maxX: number,
    onTelegraph: () => void,
    platforms: readonly StagePlatform[] = []
  ): void {
    if (this.nextDropTimer > 0) {
      this.nextDropTimer--;
    } else if (this.drops.length < 2) {
      const span = Math.max(80, maxX - minX - 80);
      const x = minX + 40 + Math.random() * span;
      const kinds: DropKind[] = ['HEAL', 'FULL_METER', 'SPEED_BOOST', 'TRAP'];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      this.drops.push({
        id: this.dropIdCounter++,
        x,
        y: 52,
        vy: 0,
        kind,
        phase: 'TELEGRAPH',
        timerFrames: DROP_TELEGRAPH_FRAMES,
        maxTimerFrames: DROP_TELEGRAPH_FRAMES,
      });
      onTelegraph();
      this.nextDropTimer =
        DROP_MIN_INTERVAL_FRAMES +
        Math.floor(Math.random() * (DROP_MAX_INTERVAL_FRAMES - DROP_MIN_INTERVAL_FRAMES));
    }

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (d.phase === 'TELEGRAPH') {
        d.timerFrames--;
        if (d.timerFrames <= 0) {
          d.phase = 'FALLING';
          d.y = 54;
          d.vy = 2.0;
        }
      } else if (d.phase === 'FALLING') {
        const prevY = d.y;
        d.vy += 0.42;
        d.y += d.vy;
        const landedPlat = findLandingPlatform(platforms, d.x, prevY, d.y);
        if (landedPlat) {
          d.y = landedPlat.y;
          d.vy = 0;
          d.phase = 'CRATE';
          d.timerFrames = 600; // Crate sits for 10s before despawning
          d.maxTimerFrames = 600;
        } else if (d.y >= GROUND_Y) {
          d.y = GROUND_Y;
          d.vy = 0;
          d.phase = 'CRATE';
          d.timerFrames = 600; // Crate sits for 10s before despawning
          d.maxTimerFrames = 600;
        }
      } else if (d.phase === 'CRATE' || d.phase === 'TRAP_ACTIVE') {
        d.timerFrames--;
        // Keep crates inside shrinking Sudden Death walls
        if (d.x < minX + 16) d.x = minX + 16;
        if (d.x > maxX - 16) d.x = maxX - 16;
        // If pushed off a platform edge by Sudden Death walls, drop smoothly to the floor
        if (d.y < GROUND_Y - 1 && !getPlatformAt(platforms, d.x, d.y)) {
          d.vy = Math.min(8, d.vy + 0.42);
          d.y = Math.min(GROUND_Y, d.y + d.vy);
          if (d.y >= GROUND_Y) d.vy = 0;
        }
        if (d.timerFrames <= 0) {
          this.drops.splice(i, 1);
        }
      }
    }
  }

  public getDropRect(d: MidRoundDrop): Rect | null {
    if (d.phase === 'CRATE') {
      return { x: d.x - 13, y: d.y - 24, w: 26, h: 24 };
    }
    if (d.phase === 'TRAP_ACTIVE') {
      return { x: d.x - 16, y: d.y - 10, w: 32, h: 10 };
    }
    return null;
  }
}
