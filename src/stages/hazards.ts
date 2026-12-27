import { GROUND_Y, STAGE_LEFT, STAGE_RIGHT, STAGE_WIDTH } from '../engine/constants';
import type { Rect, StageId } from '../engine/types';
import { getStageConfig, type HazardKind, type StageConfig } from './stages';

export interface ActiveHazard {
  id: number;
  kind: HazardKind;
  name: string;
  phase: 'TELEGRAPH' | 'ACTIVE';
  timerFrames: number;
  maxTimerFrames: number;
  activeDurationFrames: number;
  /** Primary anchor or current center X */
  x: number;
  /** Current Y (used for falling books, pendulum bob, crane hook) */
  y: number;
  width: number;
  height: number;
  direction: 1 | -1;
  damage: number;
  /** Per-player hit immunity timer so a single hazard doesn't multi-hit every frame */
  hitCooldowns: [number, number];
  /** Auxiliary animation phase (e.g. pendulum angle or crane progress 0..1) */
  progress: number;
}

export interface HazardHitEvent {
  hazard: ActiveHazard;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  stunFrames: number;
  label: string;
  color: string;
}

/**
 * Reusable, data-driven Stage Hazard controller.
 * Manages fair spawn cooldowns, ~1.0-1.5s visual/audio telegraphing,
 * bounded non-lethal hazard hitboxes, and clean pausing when `disabled` is true.
 */
export class StageHazardManager {
  public readonly stage: StageConfig;
  public readonly disabled: boolean;
  public hazards: ActiveHazard[] = [];

  private nextSpawnCooldown = 210;
  private hazardCounter = 1;
  private lastHazardIndex = -1;

  constructor(stageId: StageId, hazardsDisabled: boolean) {
    this.stage = getStageConfig(stageId);
    this.disabled = hazardsDisabled;
    this.resetForRound();
  }

  public resetForRound(): void {
    this.hazards = [];
    this.nextSpawnCooldown = 220; // ~3.6s grace at round start
    this.lastHazardIndex = -1;
  }

  public isLowFrictionAt(x: number): boolean {
    if (this.disabled) return false;
    return this.hazards.some(
      (h) =>
        h.kind === 'AIR_TRACK' &&
        h.phase === 'ACTIVE' &&
        x >= h.x - h.width / 2 &&
        x <= h.x + h.width / 2
    );
  }

  public step(onTelegraphWarn: () => void): void {
    if (this.disabled) {
      this.hazards = [];
      return;
    }

    // Spawn new hazard periodically (max 1 damage hazard + 1 air-track at a time for fairness)
    if (this.nextSpawnCooldown > 0) {
      this.nextSpawnCooldown--;
    } else if (this.hazards.length < 2) {
      this.spawnNextHazard();
      onTelegraphWarn();
      this.nextSpawnCooldown = 370 + Math.floor(Math.random() * 140); // ~6.2-8.5s between hazards
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (h.hitCooldowns[0] > 0) h.hitCooldowns[0]--;
      if (h.hitCooldowns[1] > 0) h.hitCooldowns[1]--;

      h.timerFrames--;
      if (h.phase === 'TELEGRAPH') {
        h.progress = 1 - h.timerFrames / Math.max(1, h.maxTimerFrames);
        if (h.timerFrames <= 0) {
          h.phase = 'ACTIVE';
          h.timerFrames = h.activeDurationFrames;
          h.maxTimerFrames = h.activeDurationFrames;
          h.progress = 0;
        }
        continue;
      }

      // === ACTIVE HAZARD MOTION ===
      h.progress = 1 - h.timerFrames / Math.max(1, h.maxTimerFrames);

      if (h.kind === 'PENDULUM') {
        // Swings smoothly across upper/mid arena around center ceiling pivot
        const angle = Math.sin(h.progress * Math.PI * 2 - Math.PI / 2) * 0.96 * h.direction;
        const armLen = 124;
        h.x = STAGE_WIDTH / 2 + Math.sin(angle) * armLen;
        h.y = 54 + Math.cos(angle) * armLen;
      } else if (h.kind === 'GANTRY_CRANE') {
        // Sweeps smoothly across mid-air just above the industrial catwalk
        const startX = h.direction === 1 ? STAGE_LEFT - 12 : STAGE_RIGHT + 12;
        const endX = h.direction === 1 ? STAGE_RIGHT + 12 : STAGE_LEFT - 12;
        h.x = startX + (endX - startX) * h.progress;
        h.y = 148 + Math.sin(h.progress * Math.PI * 3) * 6;
      } else if (h.kind === 'ROLLING_CHAIR') {
        // Zips across the classroom floor
        const startX = h.direction === 1 ? STAGE_LEFT - 18 : STAGE_RIGHT + 18;
        const endX = h.direction === 1 ? STAGE_RIGHT + 18 : STAGE_LEFT - 18;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y;
      } else if (h.kind === 'TEXTBOOK_DROP') {
        // Drops rapidly from ceiling onto the floor, then bounces briefly
        const dropT = Math.min(1, h.progress * 2.3);
        h.y = 50 + (GROUND_Y - 50) * (dropT * dropT);
      }

      if (h.timerFrames <= 0) {
        this.hazards.splice(i, 1);
      }
    }
  }

  public getHazardHitbox(h: ActiveHazard): Rect | null {
    if (h.phase !== 'ACTIVE') return null;

    switch (h.kind) {
      case 'AIR_TRACK':
        return null; // Surface modifier, not a damage hitbox
      case 'PENDULUM':
        return { x: h.x - 13, y: h.y - 13, w: 26, h: 26 };
      case 'CIRCUIT_SPARK':
        return { x: h.x - h.width / 2, y: GROUND_Y - 26, w: h.width, h: 26 };
      case 'LATHE_SPRAY': {
        const sx = h.direction === 1 ? STAGE_LEFT : STAGE_RIGHT - h.width;
        return { x: sx, y: GROUND_Y - 40, w: h.width, h: 24 };
      }
      case 'STEAM_VENT':
        return { x: h.x - h.width / 2, y: GROUND_Y - 125, w: h.width, h: 125 };
      case 'GANTRY_CRANE':
        return { x: h.x - 15, y: h.y - 14, w: 30, h: 28 };
      case 'COMPUTER_SURGE':
        return { x: h.x - h.width / 2, y: GROUND_Y - 76, w: h.width, h: 76 };
      case 'ROLLING_CHAIR':
        return { x: h.x - 15, y: GROUND_Y - 30, w: 30, h: 30 };
      case 'TEXTBOOK_DROP':
        if (h.progress > 0.72) return null;
        return { x: h.x - 18, y: h.y - 24, w: 36, h: 24 };
    }
  }

  public evaluateHitForFighter(
    playerIndex: 0 | 1,
    hurtbox: Rect,
    overlaps: (a: Rect, b: Rect) => boolean
  ): HazardHitEvent | null {
    if (this.disabled) return null;

    for (const h of this.hazards) {
      if (h.hitCooldowns[playerIndex] > 0) continue;
      const box = this.getHazardHitbox(h);
      if (!box) continue;
      if (!overlaps(box, hurtbox)) continue;

      h.hitCooldowns[playerIndex] = 36;
      const fighterCx = hurtbox.x + hurtbox.w / 2;
      const pushDir = fighterCx >= h.x ? 1 : -1;

      switch (h.kind) {
        case 'PENDULUM':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 4.5,
            knockbackY: -3.2,
            stunFrames: 14,
            label: 'PENDULUM!',
            color: '#38bdf8',
          };
        case 'CIRCUIT_SPARK':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 3.4,
            knockbackY: -2.4,
            stunFrames: 16,
            label: 'ZAP!',
            color: '#facc15',
          };
        case 'LATHE_SPRAY':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 5.2,
            knockbackY: -2.2,
            stunFrames: 14,
            label: 'SPARK SPRAY!',
            color: '#fb923c',
          };
        case 'STEAM_VENT':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 1.4,
            knockbackY: -9.6, // Launches fighter skyward for air combos!
            stunFrames: 10,
            label: 'STEAM LAUNCH!',
            color: '#e2e8f0',
          };
        case 'GANTRY_CRANE':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 4.6,
            knockbackY: -2.8,
            stunFrames: 14,
            label: 'CRANE BONK!',
            color: '#f59e0b',
          };
        case 'COMPUTER_SURGE':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 4.2,
            knockbackY: -3.0,
            stunFrames: 16,
            label: 'PC SURGE!',
            color: '#4ade80',
          };
        case 'ROLLING_CHAIR':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 5.6,
            knockbackY: -4.0,
            stunFrames: 18,
            label: 'CHAIR HIT!',
            color: '#60a5fa',
          };
        case 'TEXTBOOK_DROP':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 2.8,
            knockbackY: -2.2,
            stunFrames: 16,
            label: 'POP QUIZ!',
            color: '#fbbf24',
          };
        default:
          return null;
      }
    }

    return null;
  }

  private spawnNextHazard(): void {
    const list = this.stage.hazards;
    if (list.length === 0) return;

    // Pick a different hazard than the previous one for variety
    let idx = Math.floor(Math.random() * list.length);
    if (list.length > 1 && idx === this.lastHazardIndex) {
      idx = (idx + 1) % list.length;
    }
    this.lastHazardIndex = idx;
    const desc = list[idx];
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;

    const centerX = STAGE_WIDTH / 2;
    let x = STAGE_LEFT + 80 + Math.random() * (STAGE_RIGHT - STAGE_LEFT - 160);
    let y = GROUND_Y;
    let width = 82;
    let height = 30;

    switch (desc.kind) {
      case 'PENDULUM':
        x = centerX;
        y = 178;
        width = 26;
        height = 26;
        break;
      case 'CIRCUIT_SPARK':
        x = [centerX - 156, centerX, centerX + 156][Math.floor(Math.random() * 3)];
        width = 96;
        height = 26;
        break;
      case 'AIR_TRACK':
        x = [centerX - 132, centerX, centerX + 132][Math.floor(Math.random() * 3)];
        width = 152;
        height = 8;
        break;
      case 'LATHE_SPRAY':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        width = 188;
        height = 24;
        break;
      case 'STEAM_VENT':
        // Center grate (312) sits directly beneath the industrial catwalk so steam launches fighters up onto it!
        x = [centerX - 140, centerX, centerX + 140][Math.floor(Math.random() * 3)];
        width = 48;
        height = 132;
        break;
      case 'GANTRY_CRANE':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = 148;
        width = 30;
        height = 28;
        break;
      case 'COMPUTER_SURGE':
        x = [centerX - 160, centerX, centerX + 160][Math.floor(Math.random() * 3)];
        width = 86;
        height = 76;
        break;
      case 'ROLLING_CHAIR':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = GROUND_Y;
        width = 30;
        height = 30;
        break;
      case 'TEXTBOOK_DROP':
        x = STAGE_LEFT + 76 + Math.random() * (STAGE_RIGHT - STAGE_LEFT - 152);
        y = 50;
        width = 36;
        height = 24;
        break;
    }

    this.hazards.push({
      id: this.hazardCounter++,
      kind: desc.kind,
      name: desc.name,
      phase: 'TELEGRAPH',
      timerFrames: desc.telegraphFrames,
      maxTimerFrames: desc.telegraphFrames,
      activeDurationFrames: desc.activeFrames,
      x,
      y,
      width,
      height,
      direction: dir,
      damage: desc.damage,
      hitCooldowns: [0, 0],
      progress: 0,
    });
  }
}
