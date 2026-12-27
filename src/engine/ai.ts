import { SPECIAL_METER_COST, THROW_RANGE } from './constants';
import type { Fighter } from './fighter';
import type { InputState, Projectile } from './types';

type AiIntent = 'APPROACH' | 'RETREAT' | 'STRIKE' | 'DEFEND' | 'JUMP_IN';

/**
 * Fair, reactive arcade CPU AI state controller.
 * Adapts to Block Fatigue, Sudden Death (no blocking), Card 21 silence,
 * Dash i-frames through projectiles, close-range Throws against blockers,
 * 3-hit combos, and airborne attacks.
 */
export class FighterAI {
  private intent: AiIntent = 'APPROACH';
  private decisionCooldown = 14;
  private attackCooldown = 0;

  public reset(): void {
    this.intent = 'APPROACH';
    this.decisionCooldown = 18;
    this.attackCooldown = 0;
  }

  public computeInput(
    self: Fighter,
    opponent: Fighter,
    projectiles: Projectile[],
    suddenDeathActive = false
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
    };

    if (self.state === 'KO' || opponent.state === 'KO') return input;

    const dx = opponent.x - self.x;
    const dist = Math.abs(dx);
    const towardDir: 1 | -1 = dx >= 0 ? 1 : -1;
    const towardLeft = dx < 0;
    const canDefend = !suddenDeathActive && self.canBlock && self.guardMeter >= 26;

    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.decisionCooldown > 0) this.decisionCooldown--;

    // Continue 3-hit auto-combo cleanly when in COMBO_1 or COMBO_2!
    if (!self.isSilenced && (self.state === 'COMBO_1' || self.state === 'COMBO_2') && dist < 56) {
      if (self.stateFrame === 6 && Math.random() < 0.72) {
        input.light = true;
        input.lightPressed = true;
        return input;
      }
    }

    // Air attack when jumping close to opponent!
    if (!self.isSilenced && !self.isGrounded && self.state === 'JUMP' && dist < 64 && self.vy > -1 && Math.random() < 0.25) {
      input.light = true;
      input.lightPressed = true;
      return input;
    }

    // If silenced by Card 21, focus on defense/evasion
    if (self.isSilenced) {
      if (dist < 76 && canDefend) {
        input.block = true;
      } else {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
      return input;
    }

    // React to incoming enemy projectile: Dash through with i-frames, Jump over, or timed Parry!
    const incomingProjectile = projectiles.find(
      (p) =>
        p.ownerIndex !== self.playerIndex &&
        Math.abs(p.x - self.x) < 110 &&
        Math.sign(p.vx) === Math.sign(self.x - p.x)
    );
    if (incomingProjectile && self.isGrounded) {
      const pDist = Math.abs(incomingProjectile.x - self.x);
      if (pDist < 54 && self.canDash() && Math.random() < 0.35) {
        input.dashDir = towardDir;
        return input;
      }
      if (pDist < 72 && (incomingProjectile.isSpecial || !canDefend || Math.random() < 0.35)) {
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
    if (opponentAttacking && dist < 74 && this.intent === 'DEFEND' && canDefend && opponent.state !== 'SPECIAL') {
      input.block = true;
      return input;
    }

    if (this.decisionCooldown === 0) {
      this.decisionCooldown = 14 + Math.floor(Math.random() * 16);
      const roll = Math.random();

      if (opponentAttacking && dist < 76 && roll < 0.38 && canDefend) {
        this.intent = 'DEFEND';
      } else if (dist > 110) {
        this.intent = roll < 0.72 ? 'APPROACH' : roll < 0.88 ? 'JUMP_IN' : 'RETREAT';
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
      if (dist < 130) {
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
      if (dist < 78 && canDefend) {
        input.block = true;
      } else {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
    }

    if (this.attackCooldown === 0 && this.intent !== 'DEFEND') {
      // Counter blocking opponents with a Guard-Break Throw!
      if (opponent.state === 'BLOCK' && dist <= THROW_RANGE && self.isGrounded && Math.random() < 0.28) {
        input.throwPressed = true;
        this.attackCooldown = 32;
        return input;
      }

      const canSpecial = self.canUseSpecial(SPECIAL_METER_COST);
      const spType = self.config.specialMove.type;

      const goodSpecialRange =
        spType === 'BANANA_BUFF' ||
        (spType === 'PHONE_VIDEO' && dist <= 205) ||
        ((spType === 'MEDICINE_DOT' || spType === 'CARD_21_SILENCE' || spType === 'VIBECODE_GLITCH' || spType === 'PROJECTILE') &&
          dist >= 70 &&
          dist <= 340) ||
        (spType === 'DASH_STRIKE' && dist >= 65 && dist <= 185) ||
        (spType === 'AREA_SLAM' && dist <= 115) ||
        (spType === 'UPPERCUT_LAUNCH' && dist <= 56);

      if (canSpecial && goodSpecialRange && Math.random() < 0.22) {
        input.special = true;
        input.specialPressed = true;
        this.attackCooldown = 36;
        return input;
      }

      if (dist <= 50 && Math.random() < 0.24) {
        if (Math.random() < 0.64) {
          input.light = true;
          input.lightPressed = true;
          this.attackCooldown = 14;
        } else {
          input.heavy = true;
          input.heavyPressed = true;
          this.attackCooldown = 26;
        }
      } else if (dist <= 64 && Math.random() < 0.12) {
        input.heavy = true;
        input.heavyPressed = true;
        this.attackCooldown = 26;
      }
    }

    return input;
  }
}
