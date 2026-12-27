import { SPECIAL_METER_COST, THROW_RANGE } from './constants';
import type { Fighter } from './fighter';
import { getPlatformAt } from './platforms';
import type { InputState, Projectile, StagePlatform } from './types';

type AiIntent = 'APPROACH' | 'RETREAT' | 'STRIKE' | 'DEFEND' | 'JUMP_IN';

/**
 * Fair, reactive arcade CPU AI state controller.
 * Adapts to Block Fatigue, Sudden Death (no blocking), Card 21 silence,
 * Dash i-frames through projectiles, close-range Throws against blockers,
 * 3-hit combos, airborne attacks, and vertical one-way platform navigation.
 */
export class FighterAI {
  private intent: AiIntent = 'APPROACH';
  private decisionCooldown = 14;
  private attackCooldown = 0;
  private platformActionCooldown = 0;
  /** Natural human-like reaction timer before firing a ready Special (prevents frame-1 robotic spam) */
  private specialReactionTimer = 0;
  private wasSpecialReady = false;

  public reset(): void {
    this.intent = 'APPROACH';
    this.decisionCooldown = 18;
    this.attackCooldown = 0;
    this.platformActionCooldown = 0;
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
        // Self-buffs and full-stage specials are always good to fire (prefer slight breathing room if melee)
        return { readyNow: true, shouldApproach: false, shouldBackOff: false };

      case 'EPILEPSY_FREEZE':
        return {
          readyNow: dist <= 340,
          shouldApproach: dist > 340,
          shouldBackOff: false,
        };

      case 'PHONE_VIDEO':
        return {
          readyNow: sameHeight && dist <= 210,
          shouldApproach: dist > 210,
          shouldBackOff: false,
        };

      case 'PROJECTILE':
      case 'MEDICINE_DOT':
      case 'CARD_21_SILENCE':
      case 'VIBECODE_GLITCH':
      case 'GUITAR_NOTES':
      case 'OREO_BOOMERANG':
        // Fire cleanly from mid/long range, or even close range when on same level (never deadlock at 100% meter!)
        return {
          readyNow: sameHeight && dist >= 42 && dist <= 430,
          shouldApproach: dist > 430,
          shouldBackOff: sameHeight && dist < 42,
        };

      case 'BILBO_CHARGE':
        return {
          readyNow: dist >= 40 && dist <= 450,
          shouldApproach: dist > 450,
          shouldBackOff: dist < 40,
        };

      case 'DASH_STRIKE':
        return {
          readyNow: sameHeight && dist >= 36 && dist <= 220,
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
    const dy = opponent.y - self.y; // negative = opponent is higher, positive = opponent is lower
    const dist = Math.abs(dx);
    const sameHeight = Math.abs(dy) <= 32;
    const towardDir: 1 | -1 = dx >= 0 ? 1 : -1;
    const towardLeft = dx < 0;
    const canDefend = !suddenDeathActive && self.canBlock && self.guardMeter >= 26;

    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.decisionCooldown > 0) this.decisionCooldown--;
    if (this.platformActionCooldown > 0) this.platformActionCooldown--;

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
        // Brief natural 0.35s-0.75s human-like reaction window before firing
        this.specialReactionTimer = 20 + Math.floor(Math.random() * 26);
      } else if (this.specialReactionTimer > 0) {
        this.specialReactionTimer--;
      }
    } else {
      this.wasSpecialReady = false;
      this.specialReactionTimer = 0;
    }

    // Continue 3-hit auto-combo cleanly when in COMBO_1 or COMBO_2!
    if (!self.isSilenced && sameHeight && (self.state === 'COMBO_1' || self.state === 'COMBO_2') && dist < 56) {
      if (self.stateFrame === 6 && Math.random() < 0.72) {
        input.light = true;
        input.lightPressed = true;
        return input;
      }
    }

    // Air attack when jumping close to opponent (works both jumping onto platforms and jump-ins!)
    if (
      !self.isSilenced &&
      !self.isGrounded &&
      self.state === 'JUMP' &&
      dist < 64 &&
      Math.abs(dy) < 48 &&
      self.vy > -3.2 &&
      Math.random() < 0.28
    ) {
      input.light = true;
      input.lightPressed = true;
      return input;
    }

    // If silenced by Card 21, focus on defense/evasion
    if (self.isSilenced) {
      if (dist < 76 && sameHeight && canDefend) {
        input.block = true;
      } else {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
      return input;
    }

    // React to incoming enemy projectile: Dash through with i-frames, Jump over, or timed Block!
    const incomingProjectile = projectiles.find(
      (p) =>
        p.ownerIndex !== self.playerIndex &&
        Math.abs(p.x - self.x) < 120 &&
        Math.abs(p.y - (self.y - 28)) < 48 &&
        Math.sign(p.vx) === Math.sign(self.x - p.x)
    );
    if (incomingProjectile && self.isGrounded) {
      const pDist = Math.abs(incomingProjectile.x - self.x);
      if (pDist < 58 && self.canDash() && Math.random() < 0.35) {
        input.dashDir = towardDir;
        return input;
      }
      if (pDist < 78 && (incomingProjectile.isSpecial || !canDefend || Math.random() < 0.38)) {
        input.jump = true;
        input.jumpPressed = true;
        if (towardLeft) input.left = true;
        else input.right = true;
        return input;
      }
      if (canDefend && !incomingProjectile.isSpecial) {
        input.block = true;
        return input;
      }
    }

    const opponentAttacking =
      opponent.state === 'LIGHT_ATTACK' ||
      opponent.state === 'COMBO_1' ||
      opponent.state === 'COMBO_2' ||
      opponent.state === 'COMBO_3' ||
      opponent.state === 'HEAVY_ATTACK' ||
      opponent.state === 'SPECIAL';

    // === PRIORITY SPECIAL MOVE EXECUTION (when meter + cooldown ready & natural delay elapsed) ===
    if (meterAndCooldownReady && this.specialReactionTimer <= 0) {
      const spRange = this.isSpecialInGoodRange(self, dist, sameHeight, dy);

      if (spRange.readyNow) {
        // Release BLOCK if holding guard while opponent isn't actively swinging so canUseSpecial unlocks next tick
        if (self.state === 'BLOCK' && !opponentAttacking) {
          return input;
        }
        if (self.canUseSpecial(SPECIAL_METER_COST)) {
          input.special = true;
          input.specialPressed = true;
          this.attackCooldown = 34;
          // Space out repeated specials cleanly even when Infinite Meter house rule is enabled
          this.specialReactionTimer = 54 + Math.floor(Math.random() * 48);
          return input;
        }
      } else if (spRange.shouldBackOff && self.isGrounded && !opponentAttacking) {
        // Step back slightly to create ideal projectile spacing instead of deadlocking at point-blank
        if (towardLeft) input.right = true;
        else input.left = true;
        return input;
      } else if (spRange.shouldApproach && self.isGrounded && sameHeight) {
        if (towardLeft) input.left = true;
        else input.right = true;
        return input;
      }
    }

    // === PLATFORM-AWARE VERTICAL NAVIGATION ===
    if (platforms.length > 0) {
      // Case A: Opponent is higher up (standing on a platform) -> path to a reachable takeoff spot & jump up!
      if (dy < -28) {
        const oppPlat =
          getPlatformAt(platforms, opponent.x, opponent.y) ??
          platforms.find((p) => Math.abs(p.y - opponent.y) < 30 && Math.abs(p.x + p.width / 2 - opponent.x) < p.width);

        // Aim horizontally for the opponent's position clamped safely onto their platform
        const targetX = oppPlat
          ? Math.max(oppPlat.x + 12, Math.min(oppPlat.x + oppPlat.width - 12, opponent.x))
          : opponent.x;
        const navDx = targetX - self.x;

        if (!self.isGrounded) {
          // Steer cleanly in midair onto the platform / toward the elevated opponent
          if (Math.abs(navDx) > 8) {
            if (navDx < 0) input.left = true;
            else input.right = true;
          }
          return input;
        }

        if (Math.abs(navDx) > 46) {
          // Run toward a clean jump takeoff spot beneath or just beside the platform
          if (navDx < 0) input.left = true;
          else input.right = true;
          // Jump early from just outside the platform edge for a smooth arc onto it
          if (Math.abs(navDx) <= 74 && this.platformActionCooldown === 0 && Math.random() < 0.28) {
            input.jump = true;
            input.jumpPressed = true;
            this.platformActionCooldown = 26;
          }
          return input;
        } else {
          // Directly below or right next to the elevated opponent: jump straight up to contest!
          if (Math.abs(navDx) > 6) {
            if (navDx < 0) input.left = true;
            else input.right = true;
          }
          if (this.platformActionCooldown === 0) {
            input.jump = true;
            input.jumpPressed = true;
            this.platformActionCooldown = 24;
          }
          return input;
        }
      }

      // Case B: CPU is on a platform and opponent is on the floor below -> drop through or step off edge!
      if (self.isOnPlatform && dy > 28) {
        const myPlat = getPlatformAt(platforms, self.x, self.y);
        if (this.platformActionCooldown === 0 && dist < 96 && Math.random() < 0.36) {
          // Drop cleanly through the one-way platform to pursue!
          input.dropPressed = true;
          if (dist > 14) {
            if (towardLeft) input.left = true;
            else input.right = true;
          }
          this.platformActionCooldown = 24;
          return input;
        }
        // Otherwise walk purposefully off the side of the platform toward the opponent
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

    if (opponentAttacking && sameHeight && dist < 74 && this.intent === 'DEFEND' && canDefend && opponent.state !== 'SPECIAL') {
      input.block = true;
      return input;
    }

    if (this.decisionCooldown === 0) {
      this.decisionCooldown = 14 + Math.floor(Math.random() * 16);
      const roll = Math.random();

      if (opponentAttacking && sameHeight && dist < 76 && roll < 0.38 && canDefend) {
        this.intent = 'DEFEND';
      } else if (dist > 125) {
        this.intent = roll < 0.74 ? 'APPROACH' : roll < 0.9 ? 'JUMP_IN' : 'RETREAT';
      } else if (dist > 54) {
        this.intent = roll < 0.54 ? 'APPROACH' : roll < 0.78 ? 'STRIKE' : roll < 0.9 && canDefend ? 'DEFEND' : 'RETREAT';
      } else {
        this.intent = roll < 0.6 ? 'STRIKE' : roll < 0.8 && canDefend ? 'DEFEND' : 'RETREAT';
      }
    }

    if (this.intent === 'APPROACH') {
      if (dist > 40) {
        if (towardLeft) input.left = true;
        else input.right = true;
      }
    } else if (this.intent === 'RETREAT') {
      if (dist < 145) {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
    } else if (this.intent === 'JUMP_IN') {
      if (towardLeft) input.left = true;
      else input.right = true;
      if (self.isGrounded && Math.random() < 0.14) {
        input.jump = true;
        input.jumpPressed = true;
      }
    } else if (this.intent === 'DEFEND') {
      if (dist < 78 && sameHeight && canDefend) {
        input.block = true;
      } else {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
    }

    if (this.attackCooldown === 0 && this.intent !== 'DEFEND') {
      // Counter blocking opponents with a Guard-Break Throw!
      if (opponent.state === 'BLOCK' && sameHeight && dist <= THROW_RANGE && self.isGrounded && Math.random() < 0.28) {
        input.throwPressed = true;
        this.attackCooldown = 32;
        return input;
      }

      if (sameHeight && dist <= 50 && Math.random() < 0.24) {
        if (Math.random() < 0.64) {
          input.light = true;
          input.lightPressed = true;
          this.attackCooldown = 14;
        } else {
          input.heavy = true;
          input.heavyPressed = true;
          this.attackCooldown = 26;
        }
      } else if (sameHeight && dist <= 64 && Math.random() < 0.12) {
        input.heavy = true;
        input.heavyPressed = true;
        this.attackCooldown = 26;
      }
    }

    return input;
  }
}
