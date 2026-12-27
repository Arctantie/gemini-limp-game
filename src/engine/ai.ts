import { SPECIAL_METER_COST, STAGE_LEFT, STAGE_RIGHT, THROW_RANGE } from './constants';
import type { Fighter } from './fighter';
import { getPlatformAt } from './platforms';
import type { InputState, Projectile, StagePlatform } from './types';

type AiIntent = 'APPROACH' | 'DISENGAGE' | 'STRIKE' | 'IDLE_PAUSE' | 'JUMP_IN';
type AttackReaction = 'PENDING' | 'BLOCK' | 'PARRY' | 'IGNORE';

const CORNER_MARGIN = 104;
const MAX_BLOCK_HOLD_FRAMES = 36; // 0.6s max continuous guard

/**
 * Fair, fun, human-paced arcade CPU AI controller.
 *
 * Design guardrails:
 * - Realistic human reaction delay (~220-350ms = 14-21 frames) before reacting to swings (no input-reading).
 * - Strictly bounded blocking (~28% chance, <=0.6s hold, ~2.0s cooldown) and rare Parries (~7% max, 6s cooldown).
 * - Actively disengages/resets to mid-range after combos, throws, or pushing the player near a corner.
 * - Leaves clear ~400-650ms neutral breathing windows and occasional whiffed swings for fair player punishes.
 * - Reliably activates each character's Special Move when meter/cooldown/spacing are ready (non-spammy cadence).
 * - Platform-aware vertical navigation on stages with one-way platforms.
 */
export class FighterAI {
  private intent: AiIntent = 'APPROACH';
  private decisionCooldown = 18;
  private attackCooldown = 20;
  private platformActionCooldown = 0;

  // Human reaction & anti-spam guard timers
  private opponentAttackFrames = 0;
  private reactionDelayFrames = 16;
  private attackReaction: AttackReaction = 'PENDING';
  private blockHoldRemaining = 0;
  private blockCooldownFrames = 0;
  private parryCooldownFrames = 0;

  // Post-combo/corner disengage & neutral breathing timers
  private wasSelfAttacking = false;
  private pauseFrames = 0;

  // Natural non-spammy special move timer
  private specialReactionTimer = 0;
  private wasSpecialReady = false;

  public reset(): void {
    this.intent = 'APPROACH';
    this.decisionCooldown = 20;
    this.attackCooldown = 24;
    this.platformActionCooldown = 0;
    this.opponentAttackFrames = 0;
    this.reactionDelayFrames = 16;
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
        return { readyNow: true, shouldApproach: false, shouldBackOff: false };

      case 'BEER_SCREWDRIVER':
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

      case 'PHONE_VIDEO':
      case 'M16_BARRAGE':
        return {
          readyNow: sameHeight && dist >= 45 && dist <= 360,
          shouldApproach: dist > 360,
          shouldBackOff: sameHeight && dist < 45,
        };

      case 'ROLLER_COASTER':
      case 'KIPA_BASH':
        return {
          readyNow: sameHeight && dist >= 32 && dist <= 260,
          shouldApproach: dist > 260,
          shouldBackOff: false,
        };

      case 'PROJECTILE':
      case 'MEDICINE_DOT':
      case 'CARD_21_SILENCE':
      case 'VIBECODE_GLITCH':
      case 'GUITAR_NOTES':
      case 'OREO_BOOMERANG':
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

    const dx = opponent.x - self.x;
    const dy = opponent.y - self.y;
    const dist = Math.abs(dx);
    const sameHeight = Math.abs(dy) <= 32;
    const towardDir: 1 | -1 = dx >= 0 ? 1 : -1;
    const towardLeft = dx < 0;
    const canDefend = !suddenDeathActive && self.canBlock && self.guardMeter >= 28;

    const opponentNearCorner =
      opponent.x <= STAGE_LEFT + CORNER_MARGIN || opponent.x >= STAGE_RIGHT - CORNER_MARGIN;

    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.decisionCooldown > 0) this.decisionCooldown--;
    if (this.platformActionCooldown > 0) this.platformActionCooldown--;
    if (this.blockCooldownFrames > 0) this.blockCooldownFrames--;
    if (this.parryCooldownFrames > 0) this.parryCooldownFrames--;
    if (this.pauseFrames > 0) this.pauseFrames--;

    // Detect end of CPU's own attack/throw string -> open up a fair neutral breathing / disengage window!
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
      // ~380-620ms hesitation between offensive strings so players have clear counter windows
      this.attackCooldown = Math.max(this.attackCooldown, 23 + Math.floor(Math.random() * 15));
      const disengageRoll = Math.random();
      if (opponentNearCorner && disengageRoll < 0.65) {
        this.intent = 'DISENGAGE';
        this.decisionCooldown = 28 + Math.floor(Math.random() * 20);
      } else if (disengageRoll < 0.36) {
        this.intent = 'DISENGAGE';
        this.decisionCooldown = 22 + Math.floor(Math.random() * 16);
      } else if (disengageRoll < 0.6) {
        this.intent = 'IDLE_PAUSE';
        this.pauseFrames = 20 + Math.floor(Math.random() * 18);
        this.decisionCooldown = this.pauseFrames;
      }
    }
    this.wasSelfAttacking = isSelfAttacking;

    // === TRACK OPPONENT ATTACK WITH REALISTIC HUMAN REACTION DELAY (~220-350ms) ===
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
        // Fresh swing spotted: decide once with human delay (no frame-1 input-reading!)
        if (canDefend && this.blockCooldownFrames === 0) {
          const roll = Math.random();
          if (this.parryCooldownFrames === 0 && roll < 0.07) {
            // Rare ~7% Parry max, never back-to-back (6s cooldown!)
            this.attackReaction = 'PARRY';
            this.reactionDelayFrames = 4 + Math.floor(Math.random() * 4);
          } else if (roll < 0.35) {
            // ~28% normal block chance after realistic ~230-350ms human delay
            this.attackReaction = 'BLOCK';
            this.reactionDelayFrames = 14 + Math.floor(Math.random() * 8);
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

    // Active bounded block hold (strictly capped at <=0.6s, followed by ~2s cooldown)
    if (this.blockHoldRemaining > 0) {
      this.blockHoldRemaining--;
      if (canDefend && self.isGrounded && dist < 96) {
        input.block = true;
        if (this.blockHoldRemaining === 0) {
          this.blockCooldownFrames = 115 + Math.floor(Math.random() * 40);
        }
        return input;
      } else {
        this.blockHoldRemaining = 0;
        this.blockCooldownFrames = 95;
      }
    }

    // Trigger delayed human reaction to an opponent's swing (if chosen and delay elapsed)
    if (
      canDefend &&
      self.isGrounded &&
      this.blockCooldownFrames === 0 &&
      this.opponentAttackFrames >= this.reactionDelayFrames &&
      (this.attackReaction === 'BLOCK' || this.attackReaction === 'PARRY')
    ) {
      if (this.attackReaction === 'PARRY') {
        this.parryCooldownFrames = 360; // 6.0s before another parry roll is even allowed
        this.blockHoldRemaining = 10;
      } else {
        this.blockHoldRemaining = Math.min(
          MAX_BLOCK_HOLD_FRAMES,
          20 + Math.floor(Math.random() * 16)
        );
      }
      this.blockCooldownFrames = 115 + Math.floor(Math.random() * 40);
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
        // Fair ~0.65s-1.2s natural reaction window before unleashing special
        this.specialReactionTimer = 38 + Math.floor(Math.random() * 34);
      } else if (this.specialReactionTimer > 0) {
        this.specialReactionTimer--;
      }
    } else {
      this.wasSpecialReady = false;
      this.specialReactionTimer = 0;
    }

    // Moderate 3-hit combo continuation (drops combos naturally so player can recover & punish!)
    if (!self.isSilenced && sameHeight && dist < 56) {
      if (self.state === 'COMBO_1' && self.stateFrame === 7 && Math.random() < 0.48) {
        input.light = true;
        input.lightPressed = true;
        return input;
      }
      if (self.state === 'COMBO_2' && self.stateFrame === 7 && Math.random() < 0.34) {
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
      Math.random() < 0.16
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

    // Fair projectile response (occasional jump/dash rather than frame-perfect auto-dodge!)
    const incomingProjectile = projectiles.find(
      (p) =>
        p.ownerIndex !== self.playerIndex &&
        Math.abs(p.x - self.x) < 92 &&
        Math.abs(p.y - (self.y - 28)) < 44 &&
        Math.sign(p.vx) === Math.sign(self.x - p.x)
    );
    if (incomingProjectile && self.isGrounded && this.decisionCooldown <= 4) {
      const pDist = Math.abs(incomingProjectile.x - self.x);
      if (pDist < 54 && self.canDash() && Math.random() < 0.16) {
        input.dashDir = towardDir;
        this.decisionCooldown = 26;
        return input;
      }
      if (pDist < 72 && Math.random() < 0.24) {
        input.jump = true;
        input.jumpPressed = true;
        if (towardLeft) input.left = true;
        else input.right = true;
        this.decisionCooldown = 26;
        return input;
      }
    }

    // === PRIORITY SPECIAL MOVE EXECUTION (fair, reliable, non-spammy cadence) ===
    if (meterAndCooldownReady && this.specialReactionTimer <= 0) {
      const spRange = this.isSpecialInGoodRange(self, dist, sameHeight, dy);

      if (spRange.readyNow) {
        if (self.state === 'BLOCK') {
          return input;
        }
        if (self.canUseSpecial(SPECIAL_METER_COST)) {
          input.special = true;
          input.specialPressed = true;
          this.attackCooldown = 42;
          // Generous spacing between specials even with Infinite Meter house rule
          this.specialReactionTimer = 84 + Math.floor(Math.random() * 54);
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

    // Brief neutral hesitation / breathing pause (gives player clean openings!)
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
          if (Math.abs(navDx) <= 74 && this.platformActionCooldown === 0 && Math.random() < 0.22) {
            input.jump = true;
            input.jumpPressed = true;
            this.platformActionCooldown = 34;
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
            this.platformActionCooldown = 32;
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
          this.platformActionCooldown = 28;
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

    // === NEUTRAL SPACING & ANTI-CORNER-TRAP DECISION LOOP ===
    if (this.decisionCooldown === 0) {
      this.decisionCooldown = 20 + Math.floor(Math.random() * 22);
      const roll = Math.random();

      if (opponentNearCorner && dist < 115) {
        // Give trapped players room to breathe & reset neutral instead of corner-pinning!
        this.intent = roll < 0.48 ? 'DISENGAGE' : roll < 0.72 ? 'IDLE_PAUSE' : 'STRIKE';
      } else if (dist > 145) {
        this.intent = roll < 0.62 ? 'APPROACH' : roll < 0.78 ? 'JUMP_IN' : 'IDLE_PAUSE';
      } else if (dist > 62) {
        this.intent =
          roll < 0.42
            ? 'APPROACH'
            : roll < 0.64
              ? 'STRIKE'
              : roll < 0.84
                ? 'IDLE_PAUSE'
                : 'DISENGAGE';
      } else {
        this.intent =
          roll < 0.44
            ? 'STRIKE'
            : roll < 0.76
              ? 'DISENGAGE'
              : 'IDLE_PAUSE';
      }

      if (this.intent === 'IDLE_PAUSE') {
        this.pauseFrames = 18 + Math.floor(Math.random() * 20);
      }
    }

    if (this.intent === 'APPROACH') {
      if (dist > 46) {
        if (towardLeft) input.left = true;
        else input.right = true;
      }
    } else if (this.intent === 'DISENGAGE') {
      // Backstep cleanly toward mid-stage so the player isn't corner-trapped
      if (dist < 155) {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
    } else if (this.intent === 'JUMP_IN') {
      if (towardLeft) input.left = true;
      else input.right = true;
      if (self.isGrounded && Math.random() < 0.09) {
        input.jump = true;
        input.jumpPressed = true;
      }
    }

    // === FAIR OFFENSIVE WINDOWS WITH CLEAR PUNISH OPENINGS ===
    if (this.attackCooldown === 0 && this.intent !== 'DISENGAGE' && this.intent !== 'IDLE_PAUSE') {
      // Occasional grab against a blocking player (not instant every time)
      if (opponent.state === 'BLOCK' && sameHeight && dist <= THROW_RANGE && self.isGrounded && Math.random() < 0.14) {
        input.throwPressed = true;
        this.attackCooldown = 42;
        return input;
      }

      if (sameHeight && dist <= 52 && Math.random() < 0.14) {
        if (Math.random() < 0.66) {
          input.light = true;
          input.lightPressed = true;
          this.attackCooldown = 24 + Math.floor(Math.random() * 14);
        } else {
          input.heavy = true;
          input.heavyPressed = true;
          this.attackCooldown = 34 + Math.floor(Math.random() * 14);
        }
      } else if (sameHeight && dist > 56 && dist <= 82 && Math.random() < 0.045) {
        // Occasional mistimed poke slightly out of range -> clear whiff punish window for player!
        input.light = true;
        input.lightPressed = true;
        this.attackCooldown = 30 + Math.floor(Math.random() * 14);
      }
    }

    return input;
  }
}
