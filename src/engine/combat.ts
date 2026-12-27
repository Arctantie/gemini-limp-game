import { FIGHTER_WIDTH, STAGE_LEFT, STAGE_RIGHT } from './constants';
import type { Fighter } from './fighter';
import type { Rect } from './types';

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Pushbox separation keeps grounded fighters from stacking inside each other,
 * while still allowing clean jump-overs in midair.
 */
export function resolveFighterPushbox(p1: Fighter, p2: Fighter): void {
  if (p1.state === 'KO' || p2.state === 'KO') return;

  const verticalOverlap = Math.abs(p1.y - p2.y) < 42;
  if (!verticalOverlap) return;

  const minDist = FIGHTER_WIDTH - 4;
  const dx = p2.x - p1.x;
  const absDx = Math.abs(dx);

  if (absDx < minDist) {
    const overlap = (minDist - absDx) / 2;
    const dir = dx >= 0 ? 1 : -1;
    p1.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p1.x - dir * overlap));
    p2.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p2.x + dir * overlap));
  }
}
