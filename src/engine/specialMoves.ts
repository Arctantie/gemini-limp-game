import { SPECIAL_METER_COST } from './constants';
import type { Fighter } from './fighter';
import type { Afterimage, CalloutBanner, Particle, Projectile, Shockwave } from './types';

export interface SpecialMoveContext {
  nextProjectileId: () => number;
  spawnProjectile: (p: Projectile) => void;
  spawnShockwave: (s: Shockwave) => void;
  spawnAfterimage: (a: Afterimage) => void;
  spawnParticles: (particles: Particle[]) => void;
  triggerScreenShake: (amount: number) => void;
  showCallout: (banner: CalloutBanner) => void;
  playSound: (sound: 'special' | 'slam' | 'dash' | 'projectile' | 'uppercut') => void;
}

export function createBurstParticles(
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin = 1.2,
  speedMax = 4.6,
  gravity = 0.12
): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = 14 + Math.floor(Math.random() * 14);
    out.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.8,
      size: Math.random() > 0.45 ? 3 : 2,
      color: i % 3 === 0 ? '#ffffff' : color,
      life: maxLife,
      maxLife,
      gravity,
    });
  }
  return out;
}

/**
 * Initiates a fighter's configured special move cleanly from their roster config.
 */
export function activateSpecialMove(fighter: Fighter, ctx: SpecialMoveContext): void {
  const sp = fighter.config.specialMove;
  fighter.specialMeter = Math.max(0, fighter.specialMeter - SPECIAL_METER_COST);
  fighter.specialCooldownMs = sp.cooldownMs;
  fighter.setState('SPECIAL');

  ctx.showCallout({
    fighterName: fighter.config.name,
    moveName: sp.name,
    color: sp.projectileColor,
    playerIndex: fighter.playerIndex,
    framesRemaining: 62,
    totalFrames: 62,
  });

  ctx.playSound('special');
  ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 30, sp.projectileColor, 14, 1.5, 4.4, 0.04));

  switch (sp.type) {
    case 'PROJECTILE':
      fighter.vx = -fighter.facing * 0.8;
      break;
    case 'DASH_STRIKE':
      fighter.vx = 0;
      fighter.vy = 0;
      break;
    case 'AREA_SLAM':
      fighter.vy = -7.2;
      fighter.vx = fighter.facing * 2.1;
      break;
    case 'UPPERCUT_LAUNCH':
      fighter.invulnerableFrames = 14;
      fighter.vx = fighter.facing * 1.4;
      break;
  }
}

/**
 * Advances the active special move frame-by-frame based purely on the fighter's
 * `specialMove.type` archetype. Returns true when the special move completes.
 */
export function updateSpecialMove(fighter: Fighter, ctx: SpecialMoveContext): boolean {
  const sp = fighter.config.specialMove;
  const f = fighter.stateFrame;

  switch (sp.type) {
    case 'PROJECTILE': {
      if (f === 8 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const scaledDmg = Math.max(10, Math.round(sp.damage * (0.75 + fighter.config.stats.power * 0.04)));
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          vx: fighter.facing * 5.6,
          vy: 0,
          width: 18,
          height: 14,
          damage: scaledDmg,
          knockbackX: 5.0,
          knockbackY: -2.4,
          color: sp.projectileColor,
          effectStyle: sp.effectStyle,
          lifeFrames: 82,
          maxLifeFrames: 82,
          facing: fighter.facing,
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(3);
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 20, fighter.y - 34, sp.projectileColor, 10, 1.2, 3.8, 0.02)
        );
      }
      return f >= 25;
    }

    case 'DASH_STRIKE': {
      if (f === 5) {
        ctx.playSound('dash');
      }
      if (f >= 5 && f <= 18) {
        fighter.vx = fighter.facing * 7.6;
        fighter.vy = 0;
        if (f % 2 === 0) {
          ctx.spawnAfterimage({
            x: fighter.x,
            y: fighter.y,
            facing: fighter.facing,
            color: sp.projectileColor,
            alpha: 0.75,
            state: 'SPECIAL',
          });
        }
        if (f % 3 === 0) {
          ctx.spawnParticles(
            createBurstParticles(fighter.x - fighter.facing * 8, fighter.y - 24, sp.projectileColor, 4, 0.8, 2.5, 0.02)
          );
        }
      } else {
        fighter.vx *= 0.72;
      }
      return f >= 27;
    }

    case 'AREA_SLAM': {
      if (f === 11) {
        fighter.vy = 9.8;
        fighter.vx = fighter.facing * 1.1;
      }
      if (f >= 12 && fighter.isGrounded && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        fighter.vx = 0;
        ctx.playSound('slam');
        ctx.triggerScreenShake(9);
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 4, sp.projectileColor, 20, 2.0, 5.5, 0.22));
        const shockDmg = Math.max(8, Math.round(sp.damage * 0.65));
        // Spawn dual expanding shockwaves (left and right)
        ctx.spawnShockwave({
          ownerIndex: fighter.playerIndex,
          x: fighter.x - 16,
          y: fighter.y,
          vx: -4.2,
          width: 18,
          height: 16,
          damage: shockDmg,
          color: sp.projectileColor,
          life: 28,
          maxLife: 28,
          hitApplied: false,
        });
        ctx.spawnShockwave({
          ownerIndex: fighter.playerIndex,
          x: fighter.x + 16,
          y: fighter.y,
          vx: 4.2,
          width: 18,
          height: 16,
          damage: shockDmg,
          color: sp.projectileColor,
          life: 28,
          maxLife: 28,
          hitApplied: false,
        });
      }
      return f >= 34 && fighter.isGrounded;
    }

    case 'UPPERCUT_LAUNCH': {
      if (f === 5 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        fighter.vy = -8.2;
        fighter.vx = fighter.facing * 2.5;
        ctx.playSound('uppercut');
        ctx.triggerScreenShake(4);
      }
      if (f >= 5 && f <= 16 && f % 2 === 0) {
        ctx.spawnAfterimage({
          x: fighter.x,
          y: fighter.y,
          facing: fighter.facing,
          color: sp.projectileColor,
          alpha: 0.7,
          state: 'SPECIAL',
        });
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 10, fighter.y - 44, sp.projectileColor, 5, 1.0, 3.2, 0.05)
        );
      }
      return f >= 24 && fighter.isGrounded;
    }
  }
}
