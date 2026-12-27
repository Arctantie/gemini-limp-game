import { SPECIAL_METER_COST } from './constants';
import type { Fighter } from './fighter';
import type {
  Afterimage,
  CalloutBanner,
  FloatingText,
  ImpactRing,
  Particle,
  ParticleShape,
  Projectile,
  Shockwave,
  SlashArc,
  SuperFlash,
} from './types';

export interface SpecialMoveContext {
  nextProjectileId: () => number;
  spawnProjectile: (p: Projectile) => void;
  spawnShockwave: (s: Shockwave) => void;
  spawnAfterimage: (a: Afterimage) => void;
  spawnParticles: (particles: Particle[]) => void;
  spawnRing: (ring: ImpactRing) => void;
  spawnSlash: (slash: SlashArc) => void;
  triggerSuperFlash: (flash: SuperFlash) => void;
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
  gravity = 0.12,
  shape: ParticleShape = 'square',
  secondaryColor = '#ffffff'
): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = 16 + Math.floor(Math.random() * 16);
    out.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.8,
      size: shape === 'spark' ? 4 : Math.random() > 0.45 ? 3 : 2,
      color: i % 3 === 0 ? secondaryColor : color,
      life: maxLife,
      maxLife,
      gravity,
      shape,
    });
  }
  return out;
}

const CODE_TOKENS = ['0', '1', '{}', '<>', 'AI', 'ERR', '404', ';;'];

function createThemedSuperBurst(fighter: Fighter, ctx: SpecialMoveContext): void {
  const sp = fighter.config.specialMove;
  const cx = fighter.x;
  const cy = fighter.y - 32;

  // Dramatic Super Combo Freeze / Speedline Flash
  const secondaryByStyle: Record<string, string> = {
    banana: '#7bf1a8',
    phone: '#ffb703',
    medicine: '#a8ff78',
    card21: '#ff6b9d',
    gemini: '#c084fc',
  };
  ctx.triggerSuperFlash({
    x: cx,
    y: cy,
    color: sp.projectileColor,
    secondaryColor: secondaryByStyle[sp.effectStyle] ?? '#ffffff',
    framesRemaining: 26,
    totalFrames: 26,
    style: sp.effectStyle,
  });

  // Expanding concentric super rings
  ctx.spawnRing({
    x: cx,
    y: cy,
    radius: 6,
    maxRadius: 72,
    color: sp.projectileColor,
    lineWidth: 3.5,
    life: 20,
    maxLife: 20,
  });
  ctx.spawnRing({
    x: cx,
    y: cy,
    radius: 2,
    maxRadius: 46,
    color: '#ffffff',
    lineWidth: 2,
    life: 14,
    maxLife: 14,
  });

  if (sp.type === 'BANANA_BUFF') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#ffd166', 22, 1.8, 5.4, 0.04, 'star', '#c98a2c'));
  } else if (sp.type === 'PHONE_VIDEO') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#ff3b4e', 24, 2.0, 5.8, 0.03, 'spark', '#ffe680'));
  } else if (sp.type === 'MEDICINE_DOT') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#2ec4b6', 18, 1.5, 4.8, 0.04, 'plus', '#a8ff78'));
    ctx.spawnParticles(createBurstParticles(cx, cy, '#e63946', 10, 1.8, 4.4, 0.08, 'pill', '#ffffff'));
  } else if (sp.type === 'CARD_21_SILENCE') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#ffd166', 18, 1.8, 5.4, 0.04, 'star', '#ff85b3'));
    ctx.spawnParticles(createBurstParticles(cx, cy, '#fffdf0', 10, 2.0, 4.6, 0.06, 'card', '#f5b700'));
  } else if (sp.type === 'VIBECODE_GLITCH') {
    const codeBurst: Particle[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20;
      const spd = 1.6 + Math.random() * 4.2;
      codeBurst.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.6,
        size: 3,
        color: i % 3 === 0 ? '#4ade80' : i % 3 === 1 ? '#38bdf8' : '#c084fc',
        life: 24 + Math.floor(Math.random() * 14),
        maxLife: 38,
        gravity: 0.02,
        shape: 'code',
        text: CODE_TOKENS[i % CODE_TOKENS.length],
      });
    }
    ctx.spawnParticles(codeBurst);
  } else {
    ctx.spawnParticles(createBurstParticles(cx, cy, sp.projectileColor, 20, 1.8, 5.2, 0.04, 'spark'));
  }
}

/**
 * Initiates a fighter's configured special move cleanly from their roster config.
 */
export function activateSpecialMove(
  fighter: Fighter,
  ctx: SpecialMoveContext,
  infiniteMeter = false
): void {
  const sp = fighter.config.specialMove;
  fighter.specialMeter = infiniteMeter
    ? 100
    : Math.max(0, fighter.specialMeter - SPECIAL_METER_COST);
  fighter.specialCooldownMs = infiniteMeter ? 1800 : sp.cooldownMs;
  fighter.setState('SPECIAL');

  ctx.showCallout({
    fighterName: fighter.config.name,
    moveName: sp.name,
    color: sp.projectileColor,
    playerIndex: fighter.playerIndex,
    framesRemaining: 78,
    totalFrames: 78,
  });

  ctx.playSound('special');
  ctx.triggerScreenShake(5);
  createThemedSuperBurst(fighter, ctx);

  switch (sp.type) {
    case 'BANANA_BUFF':
      fighter.vx = 0;
      fighter.invulnerableFrames = 24;
      break;
    case 'PHONE_VIDEO':
      fighter.vx = 0;
      fighter.invulnerableFrames = 12;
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
      // Haitin eats the peeled brown banana in 3 dramatic chomps with crumb bursts + rising golden pillar!
      if (f === 8 || f === 14 || f === 19) {
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 10, fighter.y - 38, '#9c6621', 10, 1.0, 3.2, 0.16, 'square', '#d99b26')
        );
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 32,
          radius: 4,
          maxRadius: 28,
          color: '#ffd166',
          lineWidth: 2,
          life: 10,
          maxLife: 10,
        });
      }
      if (f === 20 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        fighter.bananaBuffFrames = 300; // 5.0 seconds
        ctx.playSound('uppercut');
        ctx.triggerScreenShake(9);
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 24,
          radius: 8,
          maxRadius: 96,
          color: '#ffb703',
          lineWidth: 4,
          life: 22,
          maxLife: 22,
        });
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 24,
          radius: 4,
          maxRadius: 68,
          color: '#7bf1a8',
          lineWidth: 2.5,
          life: 18,
          maxLife: 18,
        });
        // Extravagant golden flame & green heal cross fountain!
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 28, '#ffb703', 30, 2.0, 6.4, 0.04, 'star', '#ffffff'));
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 24, '#7bf1a8', 14, 1.4, 4.4, -0.05, 'plus', '#ffffff'));
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 66,
          vy: -0.75,
          text: 'CAPTAIN BOOST!',
          color: '#ffd166',
          life: 44,
          maxLife: 44,
        });
      }
      return f >= 34;
    }

    case 'PHONE_VIDEO': {
      // Nadav films with blinking REC flash rings, then blasts a MASSIVE viral video laser beam!
      if (f === 6 || f === 12) {
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 18,
          y: fighter.y - 36,
          radius: 3,
          maxRadius: 34,
          color: '#ffffff',
          lineWidth: 2.5,
          life: 10,
          maxLife: 10,
        });
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 18, fighter.y - 36, '#ff3b4e', 10, 1.2, 3.6, 0.02, 'spark', '#ffffff')
        );
      }
      if (f === 17 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.playSound('slam');
        ctx.triggerScreenShake(11);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 26,
          y: fighter.y - 34,
          radius: 6,
          maxRadius: 72,
          color: '#ff3b4e',
          lineWidth: 4,
          life: 18,
          maxLife: 18,
        });
        // Streaming viral icons blasting down the beam!
        const beamParticles: Particle[] = [];
        const viralIcons = ['▶', '!', '#', '@', 'REC'];
        for (let i = 0; i < 28; i++) {
          beamParticles.push({
            x: fighter.x + fighter.facing * (24 + Math.random() * 140),
            y: fighter.y - 48 + Math.random() * 34,
            vx: fighter.facing * (4.5 + Math.random() * 5.2),
            vy: (Math.random() - 0.5) * 2.4,
            size: 3,
            color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ff3b4e' : '#ffb703',
            life: 18 + Math.floor(Math.random() * 12),
            maxLife: 30,
            gravity: 0.01,
            shape: i % 2 === 0 ? 'code' : 'spark',
            text: viralIcons[i % viralIcons.length],
          });
        }
        ctx.spawnParticles(beamParticles);
        ctx.spawnFloatingText({
          x: fighter.x + fighter.facing * 30,
          y: fighter.y - 62,
          vy: -0.7,
          text: 'VIRAL BLAST!',
          color: '#ff4d5a',
          life: 36,
          maxLife: 36,
        });
      }
      if (f > 17 && f <= 26 && f % 2 === 0) {
        ctx.spawnParticles(
          createBurstParticles(
            fighter.x + fighter.facing * (40 + (f - 17) * 18),
            fighter.y - 34,
            '#ffb703',
            6,
            1.4,
            4.2,
            0.03,
            'spark',
            '#ff3b4e'
          )
        );
      }
      return f >= 36;
    }

    case 'MEDICINE_DOT': {
      // Dr. Milstein conjures a glowing Rx prescription aura and fires an oversized spinning Mega-Capsule
      if (f === 6) {
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 14,
          y: fighter.y - 36,
          radius: 4,
          maxRadius: 36,
          color: '#2ec4b6',
          lineWidth: 2.5,
          life: 14,
          maxLife: 14,
        });
      }
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          vx: fighter.facing * 6.0,
          vy: 0,
          width: 24,
          height: 18,
          damage: 8,
          knockbackX: 3.4,
          knockbackY: -1.6,
          color: sp.projectileColor,
          effectStyle: 'medicine',
          lifeFrames: 86,
          maxLifeFrames: 86,
          facing: fighter.facing,
          isSpecial: true,
          statusEffect: {
            kind: 'POISON',
            durationFrames: 270,
            tickDamage: 3,
          },
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(5);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          radius: 4,
          maxRadius: 48,
          color: '#a8ff78',
          lineWidth: 3,
          life: 16,
          maxLife: 16,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#2ec4b6', 16, 1.4, 4.6, 0.04, 'plus', '#a8ff78'));
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#e63946', 10, 1.8, 5.0, 0.1, 'pill', '#ffffff'));
      }
      return f >= 30;
    }

    case 'CARD_21_SILENCE': {
      // Filus dazzles with golden Rizz sparkles & fires a blazing Card 21 wave + mini card fan!
      if (f === 6) {
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 38, '#ffd166', 12, 1.0, 3.6, -0.02, 'star', '#ff85b3'));
      }
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          vx: fighter.facing * 6.6,
          vy: 0,
          width: 24,
          height: 28,
          damage: sp.damage,
          knockbackX: 4.0,
          knockbackY: -1.8,
          color: sp.projectileColor,
          effectStyle: 'card21',
          lifeFrames: 82,
          maxLifeFrames: 82,
          facing: fighter.facing,
          isSpecial: true,
          statusEffect: {
            kind: 'SILENCE',
            durationFrames: 270,
          },
        });
        ctx.playSound('dash');
        ctx.triggerScreenShake(6);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          radius: 6,
          maxRadius: 58,
          color: '#ffd166',
          lineWidth: 3,
          life: 18,
          maxLife: 18,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#ffd166', 18, 1.8, 5.4, 0.03, 'star', '#ff85b3'));
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#fffdf0', 12, 2.0, 4.8, 0.08, 'card', '#f5b700'));
      }
      return f >= 32;
    }

    case 'VIBECODE_GLITCH': {
      // Eitan furiously vibecodes on his Gemini laptop — matrix code rain + Gemini Star Glitch Packet!
      if (f % 3 === 0 && f < 16) {
        const glyphs: Particle[] = [];
        for (let i = 0; i < 4; i++) {
          glyphs.push({
            x: fighter.x + fighter.facing * 14 + (Math.random() - 0.5) * 16,
            y: fighter.y - 36 + (Math.random() - 0.5) * 16,
            vx: fighter.facing * (0.8 + Math.random() * 1.8),
            vy: -1.2 - Math.random() * 1.5,
            size: 3,
            color: i % 2 === 0 ? '#38bdf8' : '#4ade80',
            life: 20,
            maxLife: 20,
            gravity: -0.02,
            shape: 'code',
            text: CODE_TOKENS[(f + i) % CODE_TOKENS.length],
          });
        }
        ctx.spawnParticles(glyphs);
      }
      if (f === 16 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          vx: fighter.facing * 7.2,
          vy: 0,
          width: 28,
          height: 26,
          damage: 6,
          knockbackX: 2.8,
          knockbackY: -1.5,
          color: sp.projectileColor,
          effectStyle: 'gemini',
          lifeFrames: 78,
          maxLifeFrames: 78,
          facing: fighter.facing,
          isSpecial: true,
          statusEffect: {
            kind: 'GLITCH',
            durationFrames: 240,
            tickDamage: 3,
          },
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(7);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          radius: 6,
          maxRadius: 62,
          color: '#38bdf8',
          lineWidth: 3.5,
          life: 18,
          maxLife: 18,
        });
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          radius: 4,
          maxRadius: 42,
          color: '#c084fc',
          lineWidth: 2,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#38bdf8', 22, 1.8, 5.6, 0.02, 'star', '#c084fc'));
      }
      return f >= 36;
    }

    case 'PROJECTILE': {
      if (f === 8 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const scaledDmg = Math.max(12, Math.round(sp.damage * (0.75 + fighter.config.stats.power * 0.035)));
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
          isSpecial: true,
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(4);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 34,
          radius: 4,
          maxRadius: 40,
          color: sp.projectileColor,
          lineWidth: 2.5,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 20, fighter.y - 34, sp.projectileColor, 16, 1.4, 4.4, 0.02, 'spark'));
      }
      return f >= 25;
    }

    case 'DASH_STRIKE': {
      if (f === 5) {
        ctx.playSound('dash');
        ctx.spawnSlash({
          x: fighter.x,
          y: fighter.y - 30,
          facing: fighter.facing,
          radius: 26,
          startAngle: -1.1,
          endAngle: 1.1,
          color: sp.projectileColor,
          coreColor: '#ffffff',
          thickness: 5,
          life: 12,
          maxLife: 12,
        });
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
            alpha: 0.8,
            state: 'SPECIAL',
          });
        }
        if (f % 2 === 0) {
          ctx.spawnParticles(createBurstParticles(fighter.x - fighter.facing * 8, fighter.y - 24, sp.projectileColor, 6, 1.0, 3.4, 0.02, 'spark'));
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
        ctx.triggerScreenShake(10);
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 4,
          radius: 8,
          maxRadius: 88,
          color: sp.projectileColor,
          lineWidth: 4,
          life: 20,
          maxLife: 20,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 4, sp.projectileColor, 26, 2.2, 6.0, 0.22, 'spark'));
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
          isSpecial: true,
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
          isSpecial: true,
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
        ctx.triggerScreenShake(6);
        ctx.spawnSlash({
          x: fighter.x,
          y: fighter.y - 34,
          facing: fighter.facing,
          radius: 30,
          startAngle: -1.8,
          endAngle: 0.7,
          color: sp.projectileColor,
          coreColor: '#ffffff',
          thickness: 6,
          life: 14,
          maxLife: 14,
        });
      }
      if (f >= 5 && f <= 16 && f % 2 === 0) {
        ctx.spawnAfterimage({
          x: fighter.x,
          y: fighter.y,
          facing: fighter.facing,
          color: sp.projectileColor,
          alpha: 0.75,
          state: 'SPECIAL',
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 10, fighter.y - 44, sp.projectileColor, 7, 1.2, 3.8, 0.05, 'star'));
      }
      return f >= 24 && fighter.isGrounded;
    }
  }
}
