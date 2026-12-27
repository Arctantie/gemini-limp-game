import { GROUND_Y } from './constants';
import type { StagePlatform } from './types';

/** Small horizontal grace so feet at the very lip of a platform still count as standing on it */
const EDGE_GRACE = 3;

export function isOverPlatform(p: StagePlatform, x: number, grace = EDGE_GRACE): boolean {
  return x >= p.x - grace && x <= p.x + p.width + grace;
}

/**
 * One-way landing test: returns the platform whose top surface was crossed from above
 * between the previous and current physics tick (never snaps upward from underneath).
 */
export function findLandingPlatform(
  platforms: readonly StagePlatform[],
  x: number,
  prevY: number,
  nextY: number
): StagePlatform | null {
  let best: StagePlatform | null = null;
  for (const p of platforms) {
    if (prevY <= p.y + 0.01 && nextY >= p.y && isOverPlatform(p, x)) {
      if (!best || p.y < best.y) best = p;
    }
  }
  return best;
}

/** Highest walkable surface (platform top or main floor) at or below `fromY` at horizontal position `x`. */
export function getSurfaceYBelow(platforms: readonly StagePlatform[], x: number, fromY: number): number {
  let surface = GROUND_Y;
  for (const p of platforms) {
    if (p.y >= fromY - 0.5 && p.y < surface && isOverPlatform(p, x, 0)) {
      surface = p.y;
    }
  }
  return surface;
}

/** Platform directly under a fighter standing at (x, y), if any. */
export function getPlatformAt(platforms: readonly StagePlatform[], x: number, y: number): StagePlatform | null {
  for (const p of platforms) {
    if (Math.abs(p.y - y) < 1 && isOverPlatform(p, x)) return p;
  }
  return null;
}
