import { SPECIAL_METER_COST, STAGE_LEFT, STAGE_RIGHT, THROW_RANGE } from './constants';
import type { Fighter } from './fighter';
import { getPlatformAt } from './platforms';
import type { CpuDifficulty, InputState, Projectile, StagePlatform } from './types';

type AiIntent = 'APPROACH' | 'DISENGAGE' | 'STRIKE' | 'IDLE_PAUSE' | 'JUMP_IN';
type AttackReaction = 'PENDING' | 'BLOCK' | 'PARRY' | 'IGNORE';

const CORNER_MARGIN = 104;

export interface CpuDifficultyPreset {
  readonly id: CpuDifficulty;
  readonly label: string;
  readonly hudTag: string;
  readonly description: string;

  // Defense & reaction timing (frames at 60 FPS)
  readonly guardMinMeter: number;
  readonly parryChance: number;
  readonly parryDelayMin: number;
  readonly parryDelaySpan: number;
  readonly parryCooldownFrames: number;
  readonly blockChance: number;
  readonly blockDelayMin: number;
  readonly blockDelaySpan: number;
  readonly blockHoldMin: number;
  readonly blockHoldSpan: number;
  readonly maxBlockHoldFrames: number;
  readonly blockCooldownMin: number;
  readonly blockCooldownSpan: number;

  // Post-attack breathing & anti-corner-trap behavior
  readonly postAttackCooldownMin: number;
  readonly postAttackCooldownSpan: number;
  readonly cornerDisengageChance: number;
  readonly midDisengageChance: number;
  readonly postAttackPauseThreshold: number;
  readonly pauseMinFrames: number;
  readonly pauseSpanFrames: number;

  // Neutral decision cadence & aggression
  readonly decisionMinFrames: number;
  readonly decisionSpanFrames: number;
  readonly cornerRetreatThreshold: number;
  readonly cornerPauseThreshold: number;
  readonly farApproachThreshold: number;
  readonly farJumpThreshold: number;
  readonly midApproachThreshold: number;
  readonly midStrikeThreshold: number;
  readonly midPauseThreshold: number;
  readonly closeStrikeThreshold: number;
  readonly closeDisengageThreshold: number;
  readonly jumpInChance: number;

  // Offense, combos, throws, air attacks & specials
  readonly combo2Chance: number;
  readonly combo3Chance: number;
  readonly airAttackChance: number;
  readonly throwOnBlockChance: number;
  readonly throwCooldown: number;
  readonly closeAttackChance: number;
  readonly lightAttackBias: number;
  readonly lightCooldownMin: number;
  readonly lightCooldownSpan: number;
  readonly heavyCooldownMin: number;
  readonly heavyCooldownSpan: number;
  readonly whiffPokeChance: number;

  // Projectile & special move cadence
  readonly projDashChance: number;
  readonly projJumpChance: number;
  readonly projReactCooldown: number;
  readonly specialDelayMin: number;
  readonly specialDelaySpan: number;
  readonly specialRepeatMin: number;
  readonly specialRepeatSpan: number;
  readonly specialAttackCooldown: number;
}

export const DEFAULT_CPU_DIFFICULTY: CpuDifficulty = 'medium';

/**
 * Centralized 3-tier CPU difficulty profiles:
 * - `easy`   : Exact forgiving arcade CPU (slow human reaction, low block/parry, generous punish windows).
 * - `medium` : Skewed ~65-70% toward Hard (130-180ms reaction, ~55% block, ~17% parry, assertive combos/throws, fair openings).
 * - `hard`   : Restored aggressive CPU (fast reaction, relentless corner pressure, high block/parry, tight combos & specials).
 */
export const CPU_DIFFICULTY_PRESETS: Record<CpuDifficulty, CpuDifficultyPreset> = {
  easy: {
    id: 'easy',
    label: 'EASY',
    hudTag: 'CPU: EASY',
    description: 'Forgiving pace, slow reactions & wide punish windows',
    guardMinMeter: 28,
    parryChance: 0.07,
    parryDelayMin: 4,
    parryDelaySpan: 4,
    parryCooldownFrames: 360,
    blockChance: 0.28,
    blockDelayMin: 14,
    blockDelaySpan: 8,
    blockHoldMin: 20,
    blockHoldSpan: 16,
    maxBlockHoldFrames: 36,
    blockCooldownMin: 115,
    blockCooldownSpan: 40,
    postAttackCooldownMin: 23,
    postAttackCooldownSpan: 15,
    cornerDisengageChance: 0.65,
    midDisengageChance: 0.36,
    postAttackPauseThreshold: 0.6,
    pauseMinFrames: 20,
    pauseSpanFrames: 18,
    decisionMinFrames: 20,
    decisionSpanFrames: 22,
    cornerRetreatThreshold: 0.48,
    cornerPauseThreshold: 0.72,
    farApproachThreshold: 0.62,
    farJumpThreshold: 0.78,
    midApproachThreshold: 0.42,
    midStrikeThreshold: 0.64,
    midPauseThreshold: 0.84,
    closeStrikeThreshold: 0.44,
    closeDisengageThreshold: 0.76,
    jumpInChance: 0.09,
    combo2Chance: 0.48,
    combo3Chance: 0.34,
    airAttackChance: 0.16,
    throwOnBlockChance: 0.14,
    throwCooldown: 42,
    closeAttackChance: 0.14,
    lightAttackBias: 0.66,
    lightCooldownMin: 24,
    lightCooldownSpan: 14,
    heavyCooldownMin: 34,
    heavyCooldownSpan: 14,
    whiffPokeChance: 0.045,
    projDashChance: 0.16,
    projJumpChance: 0.24,
    projReactCooldown: 26,
    specialDelayMin: 38,
    specialDelaySpan: 34,
    specialRepeatMin: 84,
    specialRepeatSpan: 54,
    specialAttackCooldown: 42,
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    hudTag: 'CPU: MED',
    description: 'Sharp combos, ~55% guard & fair openings',
    guardMinMeter: 22,
    parryChance: 0.17,
    parryDelayMin: 3,
    parryDelaySpan: 4,
    parryCooldownFrames: 168,
    blockChance: 0.55,
    blockDelayMin: 8,
    blockDelaySpan: 4, // ~133-183ms human-beatable reaction
    blockHoldMin: 22,
    blockHoldSpan: 18,
    maxBlockHoldFrames: 42,
    blockCooldownMin: 56,
    blockCooldownSpan: 24,
    postAttackCooldownMin: 14,
    postAttackCooldownSpan: 10,
    cornerDisengageChance: 0.28,
    midDisengageChance: 0.16,
    postAttackPauseThreshold: 0.34,
    pauseMinFrames: 12,
    pauseSpanFrames: 10,
    decisionMinFrames: 15,
    decisionSpanFrames: 15,
    cornerRetreatThreshold: 0.22,
    cornerPauseThreshold: 0.36,
    farApproachThreshold: 0.72,
    farJumpThreshold: 0.88,
    midApproachThreshold: 0.52,
    midStrikeThreshold: 0.78,
    midPauseThreshold: 0.88,
    closeStrikeThreshold: 0.66,
    closeDisengageThreshold: 0.86,
    jumpInChance: 0.12,
    combo2Chance: 0.68,
    combo3Chance: 0.56,
    airAttackChance: 0.24,
    throwOnBlockChance: 0.24,
    throwCooldown: 34,
    closeAttackChance: 0.22,
    lightAttackBias: 0.65,
    lightCooldownMin: 16,
    lightCooldownSpan: 8,
    heavyCooldownMin: 26,
    heavyCooldownSpan: 10,
    whiffPokeChance: 0.025,
    projDashChance: 0.28,
    projJumpChance: 0.34,
    projReactCooldown: 18,
    specialDelayMin: 24,
    specialDelaySpan: 20,
    specialRepeatMin: 60,
    specialRepeatSpan: 38,
    specialAttackCooldown: 34,
  },
  hard: {
    id: 'hard',
    label: 'HARD',
    hudTag: 'CPU: HARD',
    description: 'Relentless pressure, tight combos & high parry',
    guardMinMeter: 16,
    parryChance: 0.26,
    parryDelayMin: 1,
    parryDelaySpan: 3,
    parryCooldownFrames: 72,
    blockChance: 0.62,
    blockDelayMin: 2,
    blockDelaySpan: 3,
    blockHoldMin: 24,
    blockHoldSpan: 22,
    maxBlockHoldFrames: 48,
    blockCooldownMin: 20,
    blockCooldownSpan: 14,
    postAttackCooldownMin: 8,
    postAttackCooldownSpan: 7,
    cornerDisengageChance: 0.08,
    midDisengageChance: 0.06,
    postAttackPauseThreshold: 0.14,
    pauseMinFrames: 6,
    pauseSpanFrames: 6,
    decisionMinFrames: 11,
    decisionSpanFrames: 12,
    cornerRetreatThreshold: 0.08,
    cornerPauseThreshold: 0.14,
    farApproachThreshold: 0.76,
    farJumpThreshold: 0.92,
    midApproachThreshold: 0.56,
    midStrikeThreshold: 0.84,
    midPauseThreshold: 0.9,
    closeStrikeThreshold: 0.78,
    closeDisengageThreshold: 0.92,
    jumpInChance: 0.15,
    combo2Chance: 0.84,
    combo3Chance: 0.74,
    airAttackChance: 0.32,
    throwOnBlockChance: 0.32,
    throwCooldown: 28,
    closeAttackChance: 0.28,
    lightAttackBias: 0.64,
    lightCooldownMin: 12,
    lightCooldownSpan: 6,
    heavyCooldownMin: 22,
    heavyCooldownSpan: 6,
    whiffPokeChance: 0.01,
    projDashChance: 0.38,
    projJumpChance: 0.42,
    projReactCooldown: 12,
    specialDelayMin: 14,
    specialDelaySpan: 16,
    specialRepeatMin: 46,
    specialRepeatSpan: 32,
    specialAttackCooldown: 28,
  },
};

export class FighterAI {
  private readonly difficulty: CpuDifficulty;
  private readonly preset: CpuDifficultyPreset;

  private intent: AiIntent = 'APPROACH';
  private decisionCooldown = 18;
  private attackCooldown = 20;
  private platformActionCooldown = 0;

  // Reaction & guard timers
  private opponentAttackFrames = 0;
  private reactionDelayFrames = 16;
  private attackReaction: AttackReaction = 'PENDING';
  private blockHoldRemaining = 0;
  private blockCooldownFrames = 0;
  private parryCooldownFrames = 0;

  // Post-combo/corner disengage & neutral breathing timers
  private wasSelfAttacking = false;
  private pauseFrames = 0;

  // Natural special move timer
  private specialReactionTimer = 0;
  private wasSpecialReady = false;

  constructor(difficulty: CpuDifficulty = DEFAULT_CPU_DIFFICULTY) {
    this.difficulty = difficulty;
    this.preset = CPU_DIFFICULTY_PRESETS[difficulty] ?? CPU_DIFFICULTY_PRESETS[DEFAULT_CPU_DIFFICULTY];
  }

  public getDifficulty(): CpuDifficulty {
    return this.difficulty;
  }

  public reset(): void {
    this.intent = 'APPROACH';
    this.decisionCooldown = this.preset.decisionMinFrames;
    this.attackCooldown = this.preset.postAttackCooldownMin;
    this.platformActionCooldown = 0;
    this.opponentAttackFrames = 0;
    this.reactionDelayFrames = this.preset.blockDelayMin;
    this.attackReaction = 'PENDING';
    this.blockHoldRemaining = 0;
    this.blockCooldownFrames = 0;
    this.parryCooldownFrames = 0;
    this.wasSelfAttacking = false;
    this.pauseFrames = 0;
    this.specialReactionTimer = 0;
    this.wasSpecialReady = false;
  }

  private isSpecialInGoodRange(
    self: Fighter,
    dist: number,
    sameHeight: boolean,
    dy: number
  ): { readyNow: boolean; shouldApproach: boolean; shouldBackOff: boolean } {
    const spType = self.config.specialMove.type;
    switch (spType) {
      case 'BANANA_BUFF':
      case 'GORILLA_MODE':
      case 'LIAN_AIRSTRIKE':
      case 'STINKY_RAIN':
      case 'CANADIAN_FLASHBANG':
      case 'FRC_AUTONOMOUS':
      case 'SKIP_CLASS':
      case 'PROTEST_DRIVEBY':
      case 'HOMING_BOTTLE':
      case 'CONTRACTOR_TENT':
      case 'FRC_BATTERY_TRAP':
      case 'OREO_MINES':
      case 'MEDICINE_DOT':
      case 'CARD_21_SILENCE':
      case 'WOLT_ABULAFYA_DELIVERY':
      case 'PAPA_LOUIE_PIZZA':
      case 'PING_PONG_SWARM_60':
      case 'PARROT_EGG_FLOCK':
      case 'JAMAICAN_DANCE_LOCK':
      case 'FLAG_TERRITORY_HOUSE':
      case 'SCAR_DOG_RIDE':
      case 'PODIUM_DEBATE':
        return { readyNow: true, shouldApproach: false, shouldBackOff: false };

      case 'MOTORCYCLE_BURNOUT':
      case 'PHONE_VIDEO':
      case 'GALACTUS_CHOMP':
      case 'FOOT_BITE_DEBILITATE':
        return {
          readyNow: sameHeight && dist <= 94,
          shouldApproach: dist > 94,
          shouldBackOff: false,
        };

      case 'AI_PROMPT_BURST':
        return {
          readyNow: sameHeight && dist <= 215,
          shouldApproach: dist > 215,
          shouldBackOff: false,
        };

      case 'BEER_SCREWDRIVER':
      case 'INSOMNIA_TRASH_TALK':
        return {
          readyNow: dist <= 340,
          shouldApproach: dist > 340,
          shouldBackOff: false,
        };

      case 'EPILEPSY_FREEZE':
        return {
          readyNow: dist <= 340,
          shouldApproach: dist > 340,
          shouldBackOff: false,
        };

      case 'M16_BARRAGE':
        return {
          readyNow: sameHeight && dist >= 45 && dist <= 360,
          shouldApproach: dist > 360,
          shouldBackOff: sameHeight && dist < 45,
        };

      case 'ROLLER_COASTER':
      case 'KIPA_BASH':
      case 'LATHE_SPEAR_THRUST':
        return {
          readyNow: sameHeight && dist >= 32 && dist <= 275,
          shouldApproach: dist > 275,
          shouldBackOff: false,
        };

      case 'VIBECODE_GLITCH':
        return {
          readyNow: sameHeight && dist >= 24 && dist <= 580,
          shouldApproach: dist > 580,
          shouldBackOff: false,
        };

      case 'PROJECTILE':
      case 'GUITAR_NOTES':
      case 'OREO_BOOMERANG':
      case 'GLASSES_BLIND_THROW':
      case 'YOGA_DRAGON_BEAM':
      case 'CHISEL_MOG_BATTLE':
        return {
          readyNow: sameHeight && dist >= 44 && dist <= 430,
          shouldApproach: dist > 430,
          shouldBackOff: sameHeight && dist < 44,
        };

      case 'BILBO_CHARGE':
        return {
          readyNow: dist >= 42 && dist <= 450,
          shouldApproach: dist > 450,
          shouldBackOff: dist < 42,
        };

      case 'DASH_STRIKE':
        return {
          readyNow: sameHeight && dist >= 38 && dist <= 220,
          shouldApproach: dist > 220,
          shouldBackOff: false,
        };

      case 'AREA_SLAM':
        return {
          readyNow: dist <= 130 && Math.abs(dy) <= 44,
          shouldApproach: dist > 130,
          shouldBackOff: false,
        };

      case 'UPPERCUT_LAUNCH':
        return {
          readyNow: dist <= 78 && Math.abs(dy) <= 56,
          shouldApproach: dist > 78,
          shouldBackOff: false,
        };

      default:
        return { readyNow: dist <= 260, shouldApproach: dist > 260, shouldBackOff: false };
    }
  }

  public computeInput(
    self: Fighter,
    opponent: Fighter,
    projectiles: Projectile[],
    suddenDeathActive = false,
    platforms: readonly StagePlatform[] = []
  ): InputState {
    const input: InputState = {
      left: false,
      right: false,
      jump: false,
      light: false,
      heavy: false,
      block: false,
      special: false,
      jumpPressed: false,
      lightPressed: false,
      heavyPressed: false,
      blockPressed: false,
      specialPressed: false,
      dashDir: 0,
      throwPressed: false,
      anyPressed: false,
      dropPressed: false,
    };

    if (self.state === 'KO' || opponent.state === 'KO') return input;

    const cfg = this.preset;
    const dx = opponent.x - self.x;
    const dy = opponent.y - self.y;
    const dist = Math.abs(dx);
    const sameHeight = Math.abs(dy) <= 32;
    const towardDir: 1 | -1 = dx >= 0 ? 1 : -1;
    const towardLeft = dx < 0;
    const canDefend = !suddenDeathActive && self.canBlock && self.guardMeter >= cfg.guardMinMeter;

    const opponentNearCorner =
      opponent.x <= STAGE_LEFT + CORNER_MARGIN || opponent.x >= STAGE_RIGHT - CORNER_MARGIN;

    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.decisionCooldown > 0) this.decisionCooldown--;
    if (this.platformActionCooldown > 0) this.platformActionCooldown--;
    if (this.blockCooldownFrames > 0) this.blockCooldownFrames--;
    if (this.parryCooldownFrames > 0) this.parryCooldownFrames--;
    if (this.pauseFrames > 0) this.pauseFrames--;

    // Detect end of CPU's own attack/throw string -> open up breathing / disengage window based on difficulty
    const isSelfAttacking =
      self.state === 'LIGHT_ATTACK' ||
      self.state === 'COMBO_1' ||
      self.state === 'COMBO_2' ||
      self.state === 'COMBO_3' ||
      self.state === 'HEAVY_ATTACK' ||
      self.state === 'AIR_ATTACK' ||
      self.state === 'THROW' ||
      self.state === 'SPECIAL';

    if (this.wasSelfAttacking && !isSelfAttacking) {
      this.attackCooldown = Math.max(
        this.attackCooldown,
        cfg.postAttackCooldownMin + Math.floor(Math.random() * cfg.postAttackCooldownSpan)
      );
      const disengageRoll = Math.random();
      if (opponentNearCorner && disengageRoll < cfg.cornerDisengageChance) {
        this.intent = 'DISENGAGE';
        this.decisionCooldown = 26 + Math.floor(Math.random() * 18);
      } else if (disengageRoll < cfg.midDisengageChance) {
        this.intent = 'DISENGAGE';
        this.decisionCooldown = 20 + Math.floor(Math.random() * 14);
      } else if (disengageRoll < cfg.postAttackPauseThreshold) {
        this.intent = 'IDLE_PAUSE';
        this.pauseFrames = cfg.pauseMinFrames + Math.floor(Math.random() * cfg.pauseSpanFrames);
        this.decisionCooldown = this.pauseFrames;
      }
    }
    this.wasSelfAttacking = isSelfAttacking;

    // === TRACK OPPONENT ATTACK WITH DIFFICULTY-SCALED REACTION DELAY ===
    const opponentAttacking =
      opponent.state === 'LIGHT_ATTACK' ||
      opponent.state === 'COMBO_1' ||
      opponent.state === 'COMBO_2' ||
      opponent.state === 'COMBO_3' ||
      opponent.state === 'HEAVY_ATTACK' ||
      opponent.state === 'AIR_ATTACK' ||
      opponent.state === 'SPECIAL';

    if (opponentAttacking && dist < 86 && sameHeight && opponent.state !== 'SPECIAL') {
      if (this.opponentAttackFrames === 0) {
        if (canDefend && this.blockCooldownFrames === 0) {
          const roll = Math.random();
          if (this.parryCooldownFrames === 0 && roll < cfg.parryChance) {
            this.attackReaction = 'PARRY';
            this.reactionDelayFrames =
              cfg.parryDelayMin + Math.floor(Math.random() * cfg.parryDelaySpan);
          } else if (roll < cfg.parryChance + cfg.blockChance) {
            this.attackReaction = 'BLOCK';
            this.reactionDelayFrames =
              cfg.blockDelayMin + Math.floor(Math.random() * cfg.blockDelaySpan);
          } else {
            this.attackReaction = 'IGNORE';
          }
        } else {
          this.attackReaction = 'IGNORE';
        }
      }
      this.opponentAttackFrames++;
    } else {
      this.opponentAttackFrames = 0;
      this.attackReaction = 'PENDING';
    }

    // Active bounded block hold
    if (this.blockHoldRemaining > 0) {
      this.blockHoldRemaining--;
      if (canDefend && self.isGrounded && dist < 96) {
        input.block = true;
        if (this.blockHoldRemaining === 0) {
          this.blockCooldownFrames =
            cfg.blockCooldownMin + Math.floor(Math.random() * cfg.blockCooldownSpan);
        }
        return input;
      } else {
        this.blockHoldRemaining = 0;
        this.blockCooldownFrames = Math.max(18, Math.round(cfg.blockCooldownMin * 0.8));
      }
    }

    // Trigger delayed reaction to an opponent's swing (if chosen and delay elapsed)
    if (
      canDefend &&
      self.isGrounded &&
      this.blockCooldownFrames === 0 &&
      this.opponentAttackFrames >= this.reactionDelayFrames &&
      (this.attackReaction === 'BLOCK' || this.attackReaction === 'PARRY')
    ) {
      if (this.attackReaction === 'PARRY') {
        this.parryCooldownFrames = cfg.parryCooldownFrames;
        this.blockHoldRemaining = 10;
      } else {
        this.blockHoldRemaining = Math.min(
          cfg.maxBlockHoldFrames,
          cfg.blockHoldMin + Math.floor(Math.random() * cfg.blockHoldSpan)
        );
      }
      this.blockCooldownFrames =
        cfg.blockCooldownMin + Math.floor(Math.random() * cfg.blockCooldownSpan);
      this.attackReaction = 'IGNORE';
      input.block = true;
      input.blockPressed = true;
      return input;
    }

    // Track natural reaction delay once Special meter & cooldown become ready
    const meterAndCooldownReady =
      !self.isSilenced &&
      !self.isFrozen &&
      !self.isFleeing &&
      self.specialMeter >= SPECIAL_METER_COST &&
      self.specialCooldownMs <= 0;

    if (meterAndCooldownReady) {
      if (!this.wasSpecialReady) {
        this.wasSpecialReady = true;
        this.specialReactionTimer =
          cfg.specialDelayMin + Math.floor(Math.random() * cfg.specialDelaySpan);
      } else if (this.specialReactionTimer > 0) {
        this.specialReactionTimer--;
      }
    } else {
      this.wasSpecialReady = false;
      this.specialReactionTimer = 0;
    }

    // 3-hit combo continuation scaled by difficulty
    if (!self.isSilenced && sameHeight && dist < 56) {
      if (self.state === 'COMBO_1' && self.stateFrame === 7 && Math.random() < cfg.combo2Chance) {
        input.light = true;
        input.lightPressed = true;
        return input;
      }
      if (self.state === 'COMBO_2' && self.stateFrame === 7 && Math.random() < cfg.combo3Chance) {
        input.light = true;
        input.lightPressed = true;
        return input;
      }
    }

    // Air attack when jumping near opponent
    if (
      !self.isSilenced &&
      !self.isGrounded &&
      self.state === 'JUMP' &&
      dist < 62 &&
      Math.abs(dy) < 48 &&
      self.vy > -2.6 &&
      Math.random() < cfg.airAttackChance
    ) {
      input.light = true;
      input.lightPressed = true;
      return input;
    }

    // If silenced by Card 21, back off briefly
    if (self.isSilenced) {
      if (dist < 110) {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
      return input;
    }

    // Projectile response scaled by difficulty
    const incomingProjectile = projectiles.find(
      (p) =>
        p.ownerIndex !== self.playerIndex &&
        (p.teamId === undefined || p.teamId !== self.teamId) &&
        Math.abs(p.x - self.x) < 104 &&
        Math.abs(p.y - (self.y - 28)) < 46 &&
        Math.sign(p.vx) === Math.sign(self.x - p.x)
    );
    if (incomingProjectile && self.isGrounded && this.decisionCooldown <= 4) {
      const pDist = Math.abs(incomingProjectile.x - self.x);
      if (pDist < 58 && self.canDash() && Math.random() < cfg.projDashChance) {
        input.dashDir = towardDir;
        this.decisionCooldown = cfg.projReactCooldown;
        return input;
      }
      if (pDist < 76 && Math.random() < cfg.projJumpChance) {
        input.jump = true;
        input.jumpPressed = true;
        if (towardLeft) input.left = true;
        else input.right = true;
        this.decisionCooldown = cfg.projReactCooldown;
        return input;
      }
    }

    // === PRIORITY SPECIAL MOVE EXECUTION ===
    if (meterAndCooldownReady && this.specialReactionTimer <= 0) {
      const spRange = this.isSpecialInGoodRange(self, dist, sameHeight, dy);

      if (spRange.readyNow) {
        if (self.state === 'BLOCK') {
          return input;
        }
        if (self.canUseSpecial(SPECIAL_METER_COST)) {
          input.special = true;
          input.specialPressed = true;
          this.attackCooldown = cfg.specialAttackCooldown;
          this.specialReactionTimer =
            cfg.specialRepeatMin + Math.floor(Math.random() * cfg.specialRepeatSpan);
          return input;
        }
      } else if (spRange.shouldBackOff && self.isGrounded && !opponentAttacking) {
        if (towardLeft) input.right = true;
        else input.left = true;
        return input;
      } else if (spRange.shouldApproach && self.isGrounded && sameHeight) {
        if (towardLeft) input.left = true;
        else input.right = true;
        return input;
      }
    }

    // Brief neutral hesitation / breathing pause
    if (this.pauseFrames > 0 && self.isGrounded) {
      return input;
    }

    // === PLATFORM-AWARE VERTICAL NAVIGATION ===
    if (platforms.length > 0) {
      if (dy < -28) {
        const oppPlat =
          getPlatformAt(platforms, opponent.x, opponent.y) ??
          platforms.find((p) => Math.abs(p.y - opponent.y) < 30 && Math.abs(p.x + p.width / 2 - opponent.x) < p.width);

        const targetX = oppPlat
          ? Math.max(oppPlat.x + 12, Math.min(oppPlat.x + oppPlat.width - 12, opponent.x))
          : opponent.x;
        const navDx = targetX - self.x;

        if (!self.isGrounded) {
          if (Math.abs(navDx) > 8) {
            if (navDx < 0) input.left = true;
            else input.right = true;
          }
          return input;
        }

        if (Math.abs(navDx) > 46) {
          if (navDx < 0) input.left = true;
          else input.right = true;
          if (Math.abs(navDx) <= 74 && this.platformActionCooldown === 0 && Math.random() < 0.24) {
            input.jump = true;
            input.jumpPressed = true;
            this.platformActionCooldown = 30;
          }
          return input;
        } else {
          if (Math.abs(navDx) > 6) {
            if (navDx < 0) input.left = true;
            else input.right = true;
          }
          if (this.platformActionCooldown === 0) {
            input.jump = true;
            input.jumpPressed = true;
            this.platformActionCooldown = 28;
          }
          return input;
        }
      }

      if (self.isOnPlatform && dy > 28) {
        const myPlat = getPlatformAt(platforms, self.x, self.y);
        if (this.platformActionCooldown === 0 && dist < 96 && Math.random() < 0.34) {
          input.dropPressed = true;
          if (dist > 14) {
            if (towardLeft) input.left = true;
            else input.right = true;
          }
          this.platformActionCooldown = 26;
          return input;
        }
        if (myPlat) {
          const stepDir = opponent.x >= self.x ? 1 : -1;
          if (stepDir < 0) input.left = true;
          else input.right = true;
        } else {
          if (towardLeft) input.left = true;
          else input.right = true;
        }
        return input;
      }
    }

    // === NEUTRAL SPACING & DECISION LOOP ===
    if (this.decisionCooldown === 0) {
      this.decisionCooldown =
        cfg.decisionMinFrames + Math.floor(Math.random() * cfg.decisionSpanFrames);
      const roll = Math.random();

      if (opponentNearCorner && dist < 115) {
        this.intent =
          roll < cfg.cornerRetreatThreshold
            ? 'DISENGAGE'
            : roll < cfg.cornerPauseThreshold
              ? 'IDLE_PAUSE'
              : 'STRIKE';
      } else if (dist > 145) {
        this.intent =
          roll < cfg.farApproachThreshold
            ? 'APPROACH'
            : roll < cfg.farJumpThreshold
              ? 'JUMP_IN'
              : 'IDLE_PAUSE';
      } else if (dist > 62) {
        this.intent =
          roll < cfg.midApproachThreshold
            ? 'APPROACH'
            : roll < cfg.midStrikeThreshold
              ? 'STRIKE'
              : roll < cfg.midPauseThreshold
                ? 'IDLE_PAUSE'
                : 'DISENGAGE';
      } else {
        this.intent =
          roll < cfg.closeStrikeThreshold
            ? 'STRIKE'
            : roll < cfg.closeDisengageThreshold
              ? 'DISENGAGE'
              : 'IDLE_PAUSE';
      }

      if (this.intent === 'IDLE_PAUSE') {
        this.pauseFrames = cfg.pauseMinFrames + Math.floor(Math.random() * cfg.pauseSpanFrames);
      }
    }

    if (this.intent === 'APPROACH') {
      if (dist > 44) {
        if (towardLeft) input.left = true;
        else input.right = true;
      }
    } else if (this.intent === 'DISENGAGE') {
      if (dist < 155) {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
    } else if (this.intent === 'JUMP_IN') {
      if (towardLeft) input.left = true;
      else input.right = true;
      if (self.isGrounded && Math.random() < cfg.jumpInChance) {
        input.jump = true;
        input.jumpPressed = true;
      }
    }

    // === OFFENSIVE WINDOWS ===
    if (this.attackCooldown === 0 && this.intent !== 'DISENGAGE' && this.intent !== 'IDLE_PAUSE') {
      if (
        opponent.state === 'BLOCK' &&
        sameHeight &&
        dist <= THROW_RANGE &&
        self.isGrounded &&
        Math.random() < cfg.throwOnBlockChance
      ) {
        input.throwPressed = true;
        this.attackCooldown = cfg.throwCooldown;
        return input;
      }

      if (sameHeight && dist <= 52 && Math.random() < cfg.closeAttackChance) {
        if (Math.random() < cfg.lightAttackBias) {
          input.light = true;
          input.lightPressed = true;
          this.attackCooldown =
            cfg.lightCooldownMin + Math.floor(Math.random() * cfg.lightCooldownSpan);
        } else {
          input.heavy = true;
          input.heavyPressed = true;
          this.attackCooldown =
            cfg.heavyCooldownMin + Math.floor(Math.random() * cfg.heavyCooldownSpan);
        }
      } else if (sameHeight && dist > 56 && dist <= 82 && Math.random() < cfg.whiffPokeChance) {
        input.light = true;
        input.lightPressed = true;
        this.attackCooldown =
          cfg.lightCooldownMin + Math.floor(Math.random() * cfg.lightCooldownSpan);
      }
    }

    return input;
  }
}
