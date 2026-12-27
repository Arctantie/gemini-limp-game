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

  public reset(): void {
    this.intent = 'APPROACH';
    this.decisionCooldown = 18;
    this.attackCooldown = 0;
    this.platformActionCooldown = 0;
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
    const sameHeight = Math.abs(dy) <= 30;
    const towardDir: 1 | -1 = dx >= 0 ? 1 : -1;
    const towardLeft = dx < 0;
    const canDefend = !suddenDeathActive && self.canBlock && self.guardMeter >= 26;

    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.decisionCooldown > 0) this.decisionCooldown--;
    if (this.platformActionCooldown > 0) this.platformActionCooldown--;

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

    const opponentAttacking =
      opponent.state === 'LIGHT_ATTACK' ||
      opponent.state === 'COMBO_1' ||
      opponent.state === 'COMBO_2' ||
      opponent.state === 'COMBO_3' ||
      opponent.state === 'HEAVY_ATTACK' ||
      opponent.state === 'SPECIAL';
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

      const canSpecial = self.canUseSpecial(SPECIAL_METER_COST);
      const spType = self.config.specialMove.type;

      const goodSpecialRange =
        spType === 'BANANA_BUFF' ||
        spType === 'GORILLA_MODE' ||
        spType === 'LIAN_AIRSTRIKE' ||
        spType === 'STINKY_RAIN' ||
        spType === 'CANADIAN_FLASHBANG' ||
        spType === 'FRC_AUTONOMOUS' ||
        (spType === 'EPILEPSY_FREEZE' && dist <= 320) ||
        (spType === 'PHONE_VIDEO' && sameHeight && dist <= 205) ||
        ((spType === 'MEDICINE_DOT' ||
          spType === 'CARD_21_SILENCE' ||
          spType === 'VIBECODE_GLITCH' ||
          spType === 'GUITAR_NOTES' ||
          spType === 'OREO_BOOMERANG' ||
          spType === 'PROJECTILE') &&
          sameHeight &&
          dist >= 65 &&
          dist <= 380) ||
        (spType === 'BILBO_CHARGE' && dist >= 55 && dist <= 420) ||
        (spType === 'DASH_STRIKE' && sameHeight && dist >= 65 && dist <= 200) ||
        (spType === 'AREA_SLAM' && dist <= 120) ||
        (spType === 'UPPERCUT_LAUNCH' && dist <= 60);

      if (canSpecial && goodSpecialRange && Math.random() < 0.22) {
        input.special = true;
        input.specialPressed = true;
        this.attackCooldown = 36;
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
