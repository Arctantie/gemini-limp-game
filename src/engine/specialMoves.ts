import { SPECIAL_METER_COST } from './constants';
import type { Fighter } from './fighter';
import type {
  Afterimage,
  CalloutBanner,
  FloatingText,
  Particle,
  Projectile,
  Shockwave,
} from './types';

export interface SpecialMoveContext {
  nextProjectileId: () => number;
  spawnProjectile: (p: Projectile) => void;
  spawnShockwave: (s: Shockwave) => void;
  spawnAfterimage: (a: Afterimage) => void;
  spawnParticles: (particles: Particle[]) => void;
  spawnFloatingText: (ft: FloatingText) => void;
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
    framesRemaining: 74,
    totalFrames: 74,
  });

  ctx.playSound('special');
  ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 30, sp.projectileColor, 16, 1.5, 4.4, 0.04));

  switch (sp.type) {
    case 'BANANA_BUFF':
      fighter.vx = 0;
      fighter.invulnerableFrames = 20;
      break;
    case 'PHONE_VIDEO':
      fighter.vx = 0;
      fighter.invulnerableFrames = 10;
      break;
    case 'MEDICINE_DOT':
    case 'CARD_21_SILENCE':
    case 'VIBECODE_GLITCH':
      fighter.vx = -fighter.facing * 0.5;
      break;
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
    case 'BANANA_BUFF': {
      // Haitin eats the peeled brown banana in 3 chomps and powers up for 5 seconds (300 frames)
      if (f === 10 || f === 18) {
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 10, fighter.y - 36, '#9c6621', 7, 0.8, 2.6, 0.14)
        );
      }
      if (f === 20 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        fighter.bananaBuffFrames = 300; // 5.0 seconds
        ctx.playSound('uppercut');
        ctx.triggerScreenShake(5);
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 28, '#ffb703', 24, 1.8, 5.2, 0.05));
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 62,
          vy: -0.7,
          text: 'POWER UP!',
          color: '#ffd166',
          life: 40,
          maxLife: 40,
        });
      }
      return f >= 34;
    }

    case 'PHONE_VIDEO': {
      // Nadav records a quick video (frames 1..16), then flashes the phone screen to blast the enemy (17..27)
      if (f === 8) {
        // Camera recording flash sparkle
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 16, fighter.y - 36, '#ff3b4e', 8, 0.8, 2.6, 0.02)
        );
      }
      if (f === 17 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.playSound('slam');
        ctx.triggerScreenShake(7);
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 36, fighter.y - 34, sp.projectileColor, 22, 2.2, 6.2, 0.03)
        );
        ctx.spawnFloatingText({
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - 60,
          vy: -0.7,
          text: 'REC -> SEND!',
          color: '#ff4d5a',
          life: 32,
          maxLife: 32,
        });
      }
      return f >= 36;
    }

    case 'MEDICINE_DOT': {
      // Dr. Milstein prescribes a giant glowing 8-bit medicine capsule dealing DoT over 4.5 seconds
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          vx: fighter.facing * 6.0,
          vy: 0,
          width: 22,
          height: 16,
          damage: 8,
          knockbackX: 3.4,
          knockbackY: -1.6,
          color: sp.projectileColor,
          effectStyle: 'medicine',
          lifeFrames: 86,
          maxLifeFrames: 86,
          facing: fighter.facing,
          statusEffect: {
            kind: 'POISON',
            durationFrames: 270, // 4.5 seconds -> 6 ticks x 4 dmg = 24 DoT (32 total)
            tickDamage: 4,
          },
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(3);
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 20, fighter.y - 34, '#2ec4b6', 12, 1.2, 3.8, 0.04)
        );
      }
      return f >= 30;
    }

    case 'CARD_21_SILENCE': {
      // Filus flashes & launches the giant glowing "21" card silencing enemy attacks for 4.5s
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          vx: fighter.facing * 6.6,
          vy: 0,
          width: 22,
          height: 26,
          damage: sp.damage,
          knockbackX: 4.0,
          knockbackY: -1.8,
          color: sp.projectileColor,
          effectStyle: 'card21',
          lifeFrames: 82,
          maxLifeFrames: 82,
          facing: fighter.facing,
          statusEffect: {
            kind: 'SILENCE',
            durationFrames: 270, // 4.5 seconds of NO ATTACK!
          },
        });
        ctx.playSound('dash');
        ctx.triggerScreenShake(4);
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 20, fighter.y - 34, '#ffd166', 16, 1.4, 4.4, 0.03)
        );
      }
      return f >= 32;
    }

    case 'VIBECODE_GLITCH': {
      // Eitan opens Gemini laptop and vibecodes, launching a rapid code wave that glitches & lags the foe
      if (f % 4 === 0 && f < 16) {
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 14, fighter.y - 34, '#38bdf8', 5, 0.8, 2.8, -0.02)
        );
      }
      if (f === 16 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          vx: fighter.facing * 7.2,
          vy: 0,
          width: 26,
          height: 24,
          damage: 6,
          knockbackX: 2.8,
          knockbackY: -1.5,
          color: sp.projectileColor,
          effectStyle: 'gemini',
          lifeFrames: 78,
          maxLifeFrames: 78,
          facing: fighter.facing,
          statusEffect: {
            kind: 'GLITCH',
            durationFrames: 240, // 4.0 seconds of lag stutters + glitch damage ticks
            tickDamage: 4,
          },
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(5);
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#38bdf8', 18, 1.5, 4.8, 0.02)
        );
      }
      return f >= 36;
    }

    case 'PROJECTILE': {
      if (f === 8 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const scaledDmg = Math.max(12, Math.round(sp.damage * (0.75 + fighter.config.stats.power * 0.04)));
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          vx: fighter.facing * 5.8,
          vy: 0,
          width: 18,
          height: 14,
          damage: scaledDmg,
          knockbackX: 5.2,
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
      if (f === 5) ctx.playSound('dash');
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
        const shockDmg = Math.max(10, Math.round(sp.damage * 0.65));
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
