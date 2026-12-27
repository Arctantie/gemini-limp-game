import {
  AIR_FRICTION,
  FIGHTER_HEIGHT,
  FIGHTER_WIDTH,
  FIXED_DT_MS,
  GRAVITY,
  GROUND_FRICTION,
  GROUND_Y,
  JUMP_VELOCITY,
  SPECIAL_METER_MAX,
  SPECIAL_METER_START,
  STAGE_LEFT,
  STAGE_RIGHT,
} from './constants';
import type { FighterConfig, FighterState, Rect } from './types';

export interface ActiveHitbox {
  rect: Rect;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstunFrames: number;
  hitstopFrames: number;
  screenShake: number;
  isHeavy: boolean;
  isSpecial: boolean;
  color: string;
}

export class Fighter {
  public readonly playerIndex: 0 | 1;
  public readonly config: FighterConfig;

  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1;

  public state: FighterState = 'IDLE';
  public stateFrame = 0;
  public animTick = 0;

  public maxHealth: number;
  public health: number;
  public displayHealth: number;

  public specialMeter: number = SPECIAL_METER_START;
  public specialCooldownMs = 0;

  public hitstunFrames = 0;
  public hitFlashFrames = 0;
  public invulnerableFrames = 0;

  /** Prevents the same attack swing from landing more than once */
  public attackHasConnected = false;
  /** Tracks whether a special move's one-shot trigger (e.g. projectile spawn / slam impact) already fired */
  public specialActionTriggered = false;

  public comboCount = 0;
  public comboResetTimer = 0;

  constructor(playerIndex: 0 | 1, config: FighterConfig) {
    this.playerIndex = playerIndex;
    this.config = config;
    // Health scales smoothly from ~95 (health=5) to ~130 (health=10)
    this.maxHealth = Math.round(75 + config.stats.health * 5.5);
    this.health = this.maxHealth;
    this.displayHealth = this.maxHealth;
    this.x = playerIndex === 0 ? 132 : 348;
    this.y = GROUND_Y;
    this.facing = playerIndex === 0 ? 1 : -1;
  }

  public resetForRound(): void {
    this.x = this.playerIndex === 0 ? 132 : 348;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.playerIndex === 0 ? 1 : -1;
    this.state = 'IDLE';
    this.stateFrame = 0;
    this.health = this.maxHealth;
    this.displayHealth = this.maxHealth;
    this.specialMeter = SPECIAL_METER_START;
    this.specialCooldownMs = 0;
    this.hitstunFrames = 0;
    this.hitFlashFrames = 0;
    this.invulnerableFrames = 0;
    this.attackHasConnected = false;
    this.specialActionTriggered = false;
    this.comboCount = 0;
    this.comboResetTimer = 0;
  }

  public get isGrounded(): boolean {
    return this.y >= GROUND_Y - 0.5;
  }

  public get moveSpeed(): number {
    // Speed scales from ~2.1 (stat=4) to ~3.4 (stat=10)
    return 1.55 + this.config.stats.speed * 0.19;
  }

  public get powerMultiplier(): number {
    // Power scales from ~0.85 (stat=4) to ~1.24 (stat=10)
    return 0.68 + this.config.stats.power * 0.056;
  }

  public canUseSpecial(meterCost: number): boolean {
    return (
      this.specialMeter >= meterCost &&
      this.specialCooldownMs <= 0 &&
      (this.state === 'IDLE' || this.state === 'WALK' || this.state === 'JUMP')
    );
  }

  public setState(next: FighterState): void {
    this.state = next;
    this.stateFrame = 0;
    if (next === 'LIGHT_ATTACK' || next === 'HEAVY_ATTACK' || next === 'SPECIAL') {
      this.attackHasConnected = false;
      this.specialActionTriggered = false;
    }
  }

  public gainMeter(amount: number): void {
    this.specialMeter = Math.min(SPECIAL_METER_MAX, this.specialMeter + amount);
  }

  public getHurtbox(): Rect {
    const crouchAdjust = this.state === 'BLOCK' ? 6 : 0;
    const h = FIGHTER_HEIGHT - crouchAdjust;
    return {
      x: this.x - FIGHTER_WIDTH / 2,
      y: this.y - h,
      w: FIGHTER_WIDTH,
      h,
    };
  }

  public getActiveMeleeHitbox(): ActiveHitbox | null {
    if (this.attackHasConnected) return null;

    if (this.state === 'LIGHT_ATTACK' && this.stateFrame >= 4 && this.stateFrame <= 8) {
      const w = 24;
      const h = 16;
      const hx = this.facing === 1 ? this.x + 6 : this.x - 6 - w;
      return {
        rect: { x: hx, y: this.y - 42, w, h },
        damage: Math.max(4, Math.round(7 * this.powerMultiplier)),
        knockbackX: 3.1,
        knockbackY: -1.1,
        hitstunFrames: 13,
        hitstopFrames: 3,
        screenShake: 2,
        isHeavy: false,
        isSpecial: false,
        color: '#fff3b0',
      };
    }

    if (this.state === 'HEAVY_ATTACK' && this.stateFrame >= 8 && this.stateFrame <= 14) {
      const w = 32;
      const h = 22;
      const hx = this.facing === 1 ? this.x + 6 : this.x - 6 - w;
      return {
        rect: { x: hx, y: this.y - 38, w, h },
        damage: Math.max(8, Math.round(13.5 * this.powerMultiplier)),
        knockbackX: 5.8,
        knockbackY: -3.2,
        hitstunFrames: 21,
        hitstopFrames: 6,
        screenShake: 5,
        isHeavy: true,
        isSpecial: false,
        color: this.config.palette.accent,
      };
    }

    if (this.state === 'SPECIAL') {
      const sp = this.config.specialMove;
      const scaledDmg = Math.max(10, Math.round(sp.damage * (0.75 + this.config.stats.power * 0.04)));

      if (sp.type === 'DASH_STRIKE' && this.stateFrame >= 6 && this.stateFrame <= 18) {
        const w = 34;
        const h = 38;
        const hx = this.facing === 1 ? this.x - 2 : this.x + 2 - w;
        return {
          rect: { x: hx, y: this.y - 46, w, h },
          damage: scaledDmg,
          knockbackX: 6.8,
          knockbackY: -3.8,
          hitstunFrames: 25,
          hitstopFrames: 7,
          screenShake: 6,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }

      if (sp.type === 'UPPERCUT_LAUNCH' && this.stateFrame >= 5 && this.stateFrame <= 16) {
        const w = 28;
        const h = 46;
        const hx = this.facing === 1 ? this.x + 2 : this.x - 2 - w;
        return {
          rect: { x: hx, y: this.y - 58, w, h },
          damage: scaledDmg,
          knockbackX: 4.4,
          knockbackY: -7.5,
          hitstunFrames: 28,
          hitstopFrames: 8,
          screenShake: 7,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }

      if (sp.type === 'AREA_SLAM' && this.stateFrame >= 16 && this.stateFrame <= 24 && this.isGrounded) {
        return {
          rect: { x: this.x - 38, y: this.y - 26, w: 76, h: 26 },
          damage: scaledDmg,
          knockbackX: 6.2,
          knockbackY: -5.2,
          hitstunFrames: 26,
          hitstopFrames: 7,
          screenShake: 8,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }
    }

    return null;
  }

  public tickTimersAndPhysics(): void {
    this.animTick++;
    this.stateFrame++;

    if (this.specialCooldownMs > 0) {
      this.specialCooldownMs = Math.max(0, this.specialCooldownMs - FIXED_DT_MS);
    }
    if (this.hitFlashFrames > 0) this.hitFlashFrames--;
    if (this.invulnerableFrames > 0) this.invulnerableFrames--;

    if (this.comboResetTimer > 0) {
      this.comboResetTimer--;
      if (this.comboResetTimer === 0) this.comboCount = 0;
    }

    // Smooth trailing health bar decay
    if (this.displayHealth > this.health) {
      this.displayHealth = Math.max(this.health, this.displayHealth - 0.85);
    } else {
      this.displayHealth = this.health;
    }

    // Passive slight meter trickle during active fight
    if (this.state !== 'KO' && this.state !== 'SPECIAL') {
      this.gainMeter(0.045);
    }

    // Apply velocity & gravity
    this.x += this.vx;
    this.y += this.vy;

    if (!this.isGrounded) {
      this.vy += GRAVITY;
      this.vx *= AIR_FRICTION;
    } else {
      this.y = GROUND_Y;
      if (this.vy > 0) this.vy = 0;
      if (this.state !== 'WALK' && this.state !== 'SPECIAL') {
        this.vx *= GROUND_FRICTION;
        if (Math.abs(this.vx) < 0.08) this.vx = 0;
      }
    }

    // Clamp to arena walls
    if (this.x < STAGE_LEFT) {
      this.x = STAGE_LEFT;
      if (this.vx < 0) this.vx = 0;
    } else if (this.x > STAGE_RIGHT) {
      this.x = STAGE_RIGHT;
      if (this.vx > 0) this.vx = 0;
    }
  }

  public startJump(): void {
    if (!this.isGrounded) return;
    this.vy = JUMP_VELOCITY;
    this.setState('JUMP');
  }
}
