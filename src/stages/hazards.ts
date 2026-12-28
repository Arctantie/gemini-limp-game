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
  hitCooldowns: number[];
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
        (h.kind === 'AIR_TRACK' || h.kind === 'SPILLED_DRINK') &&
        h.phase === 'ACTIVE' &&
        x >= h.x - h.width / 2 &&
        x <= h.x + h.width / 2
    );
  }

  public isSmokeHazeAt(x: number, y: number): boolean {
    if (this.disabled) return false;
    return this.hazards.some(
      (h) =>
        h.kind === 'SMOKE_CLOUD' &&
        h.phase === 'ACTIVE' &&
        x >= h.x - h.width / 2 &&
        x <= h.x + h.width / 2 &&
        y >= h.y - h.height &&
        y <= h.y + 12
    );
  }

  /** Returns active gentle horizontal wind velocity (px/tick) during Outdoor Gust hazard. */
  public getActiveGustForce(): number {
    if (this.disabled) return 0;
    const gust = this.hazards.find((h) => h.kind === 'OUTDOOR_GUST' && h.phase === 'ACTIVE');
    if (!gust) return 0;
    const env = Math.sin(gust.progress * Math.PI);
    return gust.direction * (0.65 + env * 1.15);
  }

  public step(onTelegraphWarn: () => void): void {
    if (this.disabled) {
      this.hazards = [];
      return;
    }

    // Spawn new hazard periodically (max 1 damage hazard + 1 zone hazard at a time for fairness)
    if (this.nextSpawnCooldown > 0) {
      this.nextSpawnCooldown--;
    } else if (this.hazards.length < 2) {
      this.spawnNextHazard();
      onTelegraphWarn();
      this.nextSpawnCooldown = 370 + Math.floor(Math.random() * 140); // ~6.2-8.5s between hazards
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      for (let c = 0; c < h.hitCooldowns.length; c++) {
        if (h.hitCooldowns[c] > 0) h.hitCooldowns[c]--;
      }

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
        const angle = Math.sin(h.progress * Math.PI * 2 - Math.PI / 2) * 0.96 * h.direction;
        const armLen = 124;
        h.x = STAGE_WIDTH / 2 + Math.sin(angle) * armLen;
        h.y = 54 + Math.cos(angle) * armLen;
      } else if (h.kind === 'GANTRY_CRANE') {
        const startX = h.direction === 1 ? STAGE_LEFT - 12 : STAGE_RIGHT + 12;
        const endX = h.direction === 1 ? STAGE_RIGHT + 12 : STAGE_LEFT - 12;
        h.x = startX + (endX - startX) * h.progress;
        h.y = 148 + Math.sin(h.progress * Math.PI * 3) * 6;
      } else if (h.kind === 'ROLLING_CHAIR') {
        const startX = h.direction === 1 ? STAGE_LEFT - 18 : STAGE_RIGHT + 18;
        const endX = h.direction === 1 ? STAGE_RIGHT + 18 : STAGE_LEFT - 18;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y;
      } else if (h.kind === 'TEXTBOOK_DROP' || h.kind === 'SANDBAG_DROP' || h.kind === 'PASTRY_DROP') {
        const dropT = Math.min(1, h.progress * 2.3);
        h.y = 50 + (GROUND_Y - 50) * (dropT * dropT);
      } else if (h.kind === 'LUNCH_TRAY') {
        const startX = h.direction === 1 ? STAGE_LEFT - 20 : STAGE_RIGHT + 20;
        const endX = h.direction === 1 ? STAGE_RIGHT + 20 : STAGE_LEFT - 20;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y - 38 + Math.sin(h.progress * Math.PI * 4) * 5;
      } else if (h.kind === 'FOOD_CART' || h.kind === 'SHOPPING_CART') {
        const startX = h.direction === 1 ? STAGE_LEFT - 26 : STAGE_RIGHT + 26;
        const endX = h.direction === 1 ? STAGE_RIGHT + 26 : STAGE_LEFT - 26;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y;
      } else if (h.kind === 'DELIVERY_SCOOTER') {
        const startX = h.direction === 1 ? STAGE_LEFT - 34 : STAGE_RIGHT + 34;
        const endX = h.direction === 1 ? STAGE_RIGHT + 34 : STAGE_LEFT - 34;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y;
      } else if (h.kind === 'SPEEDING_CAR') {
        const startX = h.direction === 1 ? STAGE_LEFT - 68 : STAGE_RIGHT + 68;
        const endX = h.direction === 1 ? STAGE_RIGHT + 68 : STAGE_LEFT - 68;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y;
      } else if (h.kind === 'MIC_FEEDBACK') {
        // Expanding circular shockwave ring radiating out from the auditorium podium
        h.width = 24 + h.progress * 220;
        h.height = 24 + h.progress * 220;
      } else if (h.kind === 'PATROL_FLASHLIGHT') {
        const startX = h.direction === 1 ? STAGE_LEFT + 16 : STAGE_RIGHT - 16;
        const endX = h.direction === 1 ? STAGE_RIGHT - 16 : STAGE_LEFT + 16;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y - 40;
      } else if (h.kind === 'SMOKE_CLOUD') {
        const startX = h.direction === 1 ? STAGE_LEFT + 60 : STAGE_RIGHT - 60;
        const endX = h.direction === 1 ? STAGE_RIGHT - 60 : STAGE_LEFT + 60;
        h.x = startX + (endX - startX) * h.progress;
        h.y = GROUND_Y - 6;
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
      case 'SPILLED_DRINK':
      case 'SMOKE_CLOUD':
      case 'OUTDOOR_GUST':
        return null; // Surface / status / wind modifiers, not direct damage hitboxes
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
      case 'LUNCH_TRAY':
        return { x: h.x - 16, y: h.y - 7, w: 32, h: 14 };
      case 'FOOD_CART':
        return { x: h.x - 21, y: GROUND_Y - 34, w: 42, h: 34 };
      case 'MIC_FEEDBACK': {
        const r = h.width / 2;
        return { x: h.x - r, y: h.y - 28, w: h.width, h: 56 };
      }
      case 'SPOTLIGHT_FLARE':
        return { x: h.x - h.width / 2, y: GROUND_Y - 155, w: h.width, h: 155 };
      case 'SANDBAG_DROP':
        if (h.progress > 0.74) return null;
        return { x: h.x - 16, y: h.y - 28, w: 32, h: 28 };
      case 'PATROL_FLASHLIGHT':
        // High sweeping light cone — standing fighters get hit; ducking/blocking avoids it!
        return { x: h.x - 22, y: GROUND_Y - 58, w: 44, h: 22 };
      case 'OVEN_HEAT': {
        const sx = h.direction === 1 ? STAGE_LEFT : STAGE_RIGHT - h.width;
        return { x: sx, y: GROUND_Y - 46, w: h.width, h: 42 };
      }
      case 'DELIVERY_SCOOTER':
        return { x: h.x - 24, y: GROUND_Y - 34, w: 48, h: 34 };
      case 'PASTRY_DROP':
        if (h.progress > 0.74) return null;
        return { x: h.x - 16, y: h.y - 24, w: 32, h: 24 };
      case 'SPEEDING_CAR':
        return { x: h.x - 42, y: GROUND_Y - 32, w: 84, h: 32 };
      case 'SHOPPING_CART':
        return { x: h.x - 20, y: GROUND_Y - 30, w: 40, h: 30 };
      case 'LAMP_BUZZ':
        return { x: h.x - h.width / 2, y: GROUND_Y - 125, w: h.width, h: 125 };
    }
  }

  public evaluateHitForFighter(
    playerIndex: number,
    hurtbox: Rect,
    overlaps: (a: Rect, b: Rect) => boolean,
    isBlockingOrDucking = false
  ): HazardHitEvent | null {
    if (this.disabled) return null;

    for (const h of this.hazards) {
      if ((h.hitCooldowns[playerIndex] ?? 0) > 0) continue;
      if (h.kind === 'PATROL_FLASHLIGHT' && isBlockingOrDucking) continue;

      const box = this.getHazardHitbox(h);
      if (!box) continue;
      if (!overlaps(box, hurtbox)) continue;

      // For expanding Mic Feedback ring, only hit fighters near the outer shockwave edge
      if (h.kind === 'MIC_FEEDBACK') {
        const fighterCx = hurtbox.x + hurtbox.w / 2;
        const distFromPodium = Math.abs(fighterCx - h.x);
        const ringRadius = h.width / 2;
        if (distFromPodium < ringRadius - 24 || distFromPodium > ringRadius + 12) continue;
      }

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
            knockbackY: -9.6,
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
        case 'LUNCH_TRAY':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 4.6,
            knockbackY: -2.4,
            stunFrames: 14,
            label: 'TRAY BONK!',
            color: '#4ade80',
          };
        case 'FOOD_CART':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 5.8,
            knockbackY: -4.2,
            stunFrames: 18,
            label: 'LUNCH CART!',
            color: '#fbbf24',
          };
        case 'MIC_FEEDBACK':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 5.4,
            knockbackY: -2.6,
            stunFrames: 15,
            label: 'SCREECH!',
            color: '#f43f5e',
          };
        case 'SPOTLIGHT_FLARE':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 3.2,
            knockbackY: -2.2,
            stunFrames: 16,
            label: 'SPOTLIGHT!',
            color: '#fef08a',
          };
        case 'SANDBAG_DROP':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 2.8,
            knockbackY: -2.2,
            stunFrames: 16,
            label: 'SANDBAG!',
            color: '#f59e0b',
          };
        case 'PATROL_FLASHLIGHT':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 4.4,
            knockbackY: -2.6,
            stunFrames: 16,
            label: 'CAUGHT!',
            color: '#fde047',
          };
        case 'OVEN_HEAT':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 4.8,
            knockbackY: -2.0,
            stunFrames: 14,
            label: 'OVEN BLAST!',
            color: '#fb923c',
          };
        case 'DELIVERY_SCOOTER':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 5.6,
            knockbackY: -3.2,
            stunFrames: 18,
            label: 'BEEP BEEP!',
            color: '#f59e0b',
          };
        case 'PASTRY_DROP':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 2.8,
            knockbackY: -2.0,
            stunFrames: 16,
            label: 'HOT PITA!',
            color: '#fdba74',
          };
        case 'SPEEDING_CAR':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 7.2,
            knockbackY: -4.0,
            stunFrames: 22,
            label: 'WHOA!!',
            color: '#ef4444',
          };
        case 'SHOPPING_CART':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: h.direction * 5.0,
            knockbackY: -2.8,
            stunFrames: 16,
            label: 'CARTED!',
            color: '#38bdf8',
          };
        case 'LAMP_BUZZ':
          return {
            hazard: h,
            damage: h.damage,
            knockbackX: pushDir * 2.6,
            knockbackY: -1.6,
            stunFrames: 16,
            label: 'ZAP!',
            color: '#fde047',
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
      case 'SPILLED_DRINK':
        x = [centerX - 140, centerX, centerX + 140][Math.floor(Math.random() * 3)];
        width = 128;
        height = 10;
        break;
      case 'LUNCH_TRAY':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = GROUND_Y - 38;
        width = 32;
        height = 14;
        break;
      case 'FOOD_CART':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = GROUND_Y;
        width = 42;
        height = 34;
        break;
      case 'MIC_FEEDBACK':
        // Matches podium mic position in center-back of Auditorium
        x = centerX;
        y = GROUND_Y - 40;
        width = 24;
        height = 24;
        break;
      case 'SPOTLIGHT_FLARE':
        x = [centerX - 160, centerX, centerX + 160][Math.floor(Math.random() * 3)];
        y = GROUND_Y;
        width = 66;
        height = 155;
        break;
      case 'SANDBAG_DROP':
        x = STAGE_LEFT + 78 + Math.random() * (STAGE_RIGHT - STAGE_LEFT - 156);
        y = 50;
        width = 32;
        height = 28;
        break;
      case 'PATROL_FLASHLIGHT':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = GROUND_Y - 40;
        width = 44;
        height = 22;
        break;
      case 'SMOKE_CLOUD':
        x = dir === 1 ? STAGE_LEFT + 60 : STAGE_RIGHT - 60;
        y = GROUND_Y - 6;
        width = 108;
        height = 68;
        break;
      case 'OUTDOOR_GUST':
        x = centerX;
        y = GROUND_Y - 48;
        width = STAGE_RIGHT - STAGE_LEFT;
        height = 96;
        break;
      case 'OVEN_HEAT':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        width = 210;
        height = 42;
        break;
      case 'DELIVERY_SCOOTER':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = GROUND_Y;
        width = 48;
        height = 34;
        break;
      case 'PASTRY_DROP':
        x = STAGE_LEFT + 76 + Math.random() * (STAGE_RIGHT - STAGE_LEFT - 152);
        y = 50;
        width = 32;
        height = 24;
        break;
      case 'SPEEDING_CAR':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = GROUND_Y;
        width = 84;
        height = 32;
        break;
      case 'SHOPPING_CART':
        x = dir === 1 ? STAGE_LEFT : STAGE_RIGHT;
        y = GROUND_Y;
        width = 40;
        height = 30;
        break;
      case 'LAMP_BUZZ':
        x = [centerX - 160, centerX, centerX + 160][Math.floor(Math.random() * 3)];
        y = GROUND_Y;
        width = 62;
        height = 125;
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
      hitCooldowns: [0, 0, 0, 0],
      progress: 0,
    });
  }
}
