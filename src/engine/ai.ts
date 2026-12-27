import { SPECIAL_METER_COST } from './constants';
import type { Fighter } from './fighter';
import type { InputState, Projectile } from './types';

type AiIntent = 'APPROACH' | 'RETREAT' | 'STRIKE' | 'DEFEND' | 'JUMP_IN';

/**
 * Fair, reactive arcade CPU AI state controller.
 * Adapts to custom status effects (e.g. defending/evading while Card 21 silenced)
 * and uses all special move archetypes at appropriate ranges.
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

  public computeInput(self: Fighter, opponent: Fighter, projectiles: Projectile[]): InputState {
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
      specialPressed: false,
    };

    if (self.state === 'KO' || opponent.state === 'KO') return input;

    const dx = opponent.x - self.x;
    const dist = Math.abs(dx);
    const towardLeft = dx < 0;

    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.decisionCooldown > 0) this.decisionCooldown--;

    // If silenced by Card 21, focus on defense and spacing until it expires
    if (self.isSilenced) {
      if (dist < 76 && self.canBlock && self.guardMeter >= 26) {
        input.block = true;
      } else {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
      return input;
    }

    // React to incoming enemy projectile by jumping or blocking
    const incomingProjectile = projectiles.find(
      (p) =>
        p.ownerIndex !== self.playerIndex &&
        Math.abs(p.x - self.x) < 115 &&
        Math.sign(p.vx) === Math.sign(self.x - p.x)
    );
    if (incomingProjectile && self.isGrounded) {
      if (
        (Math.abs(incomingProjectile.x - self.x) < 68 && Math.random() < 0.28) ||
        !self.canBlock ||
        self.guardMeter < 26
      ) {
        input.jump = true;
        input.jumpPressed = true;
        if (towardLeft) input.left = true;
        else input.right = true;
        return input;
      }
      input.block = true;
      return input;
    }

    const opponentAttacking =
      opponent.state === 'LIGHT_ATTACK' ||
      opponent.state === 'HEAVY_ATTACK' ||
      opponent.state === 'SPECIAL';
    if (opponentAttacking && dist < 74 && this.intent === 'DEFEND' && self.canBlock && self.guardMeter >= 26) {
      input.block = true;
      return input;
    }

    if (this.decisionCooldown === 0) {
      this.decisionCooldown = 14 + Math.floor(Math.random() * 16);
      const roll = Math.random();

      if (opponentAttacking && dist < 76 && roll < 0.42 && self.canBlock && self.guardMeter >= 30) {
        this.intent = 'DEFEND';
      } else if (dist > 110) {
        this.intent = roll < 0.72 ? 'APPROACH' : roll < 0.88 ? 'JUMP_IN' : 'RETREAT';
      } else if (dist > 54) {
        this.intent = roll < 0.52 ? 'APPROACH' : roll < 0.76 ? 'STRIKE' : roll < 0.9 ? 'DEFEND' : 'RETREAT';
      } else {
        this.intent = roll < 0.56 ? 'STRIKE' : roll < 0.78 ? 'DEFEND' : 'RETREAT';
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
      if (dist < 78 && self.canBlock && self.guardMeter >= 26) {
        input.block = true;
      } else {
        if (towardLeft) input.right = true;
        else input.left = true;
      }
    }

    if (this.attackCooldown === 0 && this.intent !== 'DEFEND') {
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
        if (Math.random() < 0.62) {
          input.light = true;
          input.lightPressed = true;
          this.attackCooldown = 16;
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
