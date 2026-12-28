import { GROUND_Y, SPECIAL_METER_COST, STAGE_LEFT, STAGE_RIGHT } from './constants';
import type { Fighter } from './fighter';
import type {
  ActiveDeployable,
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
  triggerStinkyRain: (caster: Fighter) => void;
  triggerBananaRain: (caster: Fighter) => void;
  triggerFlashbang: (caster: Fighter) => void;
  triggerBeerInvite: (caster: Fighter) => void;
  stepBeerSequence: (caster: Fighter) => boolean;
  stepRollerCoaster: (caster: Fighter) => boolean;
  executeDeadlockPullPunch: (caster: Fighter) => void;
  spawnDeployable: (d: ActiveDeployable) => void;
  trimOreoMines: (ownerIndex: number) => void;
  getOpponent: (caster: Fighter) => Fighter;
  getOpponents: (caster: Fighter) => Fighter[];
  applyMotoBurnoutTick: (caster: Fighter, isFinalHit: boolean) => void;
  applyGalactusChompTick: (caster: Fighter, isSpitOut: boolean) => void;
  applyFootBiteHit: (caster: Fighter) => void;
  applyFlagKnockback: (caster: Fighter, centerX: number, radius: number) => void;
  applyPhoneFlashArc: (caster: Fighter) => void;
  applyDirectStatus: (
    caster: Fighter,
    kind: 'POISON' | 'SILENCE',
    durationFrames: number,
    directDamage: number,
    tickDamage?: number
  ) => void;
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
    epilepsy: '#38bdf8',
    gorilla: '#facc15',
    guitar: '#fde047',
    bilbo: '#fb923c',
    airstrike: '#fbbf24',
    oreo: '#38bdf8',
    rain: '#38bdf8',
    flashbang: '#ef4444',
    frc_bot: '#f59e0b',
    bullet: '#ef4444',
    beer: '#fde047',
    coaster: '#fbbf24',
    kipa: '#ffffff',
    deadlock: '#38bdf8',
    bottle: '#fde047',
    protest_sign: '#ef4444',
    protest_van: '#ef4444',
    motorcycle: '#ef4444',
    tent: '#facc15',
    battery_trap: '#38bdf8',
    oreo_mine: '#38bdf8',
    trash_talk: '#f472b6',
    glasses: '#fde047',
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
  } else if (sp.type === 'VIBECODE_GLITCH' || sp.type === 'FRC_AUTONOMOUS') {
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
        color: i % 3 === 0 ? '#4ade80' : i % 3 === 1 ? '#38bdf8' : '#f59e0b',
        life: 24 + Math.floor(Math.random() * 14),
        maxLife: 38,
        gravity: 0.02,
        shape: 'code',
        text: CODE_TOKENS[i % CODE_TOKENS.length],
      });
    }
    ctx.spawnParticles(codeBurst);
  } else if (sp.type === 'EPILEPSY_FREEZE') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#e879f9', 22, 1.8, 5.6, 0.02, 'spark', '#38bdf8'));
    ctx.spawnParticles(createBurstParticles(cx, cy, '#fde047', 12, 1.4, 4.2, 0.02, 'star', '#ffffff'));
  } else if (sp.type === 'GORILLA_MODE') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#22c55e', 28, 2.0, 6.2, 0.06, 'spark', '#facc15'));
    ctx.spawnParticles(createBurstParticles(cx, cy, '#4ade80', 14, 1.6, 4.6, -0.04, 'star', '#ffffff'));
  } else if (sp.type === 'GUITAR_NOTES') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#fb923c', 18, 1.5, 4.8, -0.02, 'note', '#fde047'));
  } else if (sp.type === 'BILBO_CHARGE') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#fbbf24', 20, 1.6, 5.0, 0.08, 'star', '#ffffff'));
  } else if (sp.type === 'LIAN_AIRSTRIKE') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#ef4444', 22, 1.8, 5.6, 0.04, 'star', '#fbbf24'));
  } else if (sp.type === 'OREO_BOOMERANG') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#ffffff', 20, 1.6, 5.2, 0.05, 'star', '#1e293b'));
  } else if (sp.type === 'STINKY_RAIN') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#84cc16', 22, 1.4, 4.6, -0.04, 'dust', '#38bdf8'));
  } else if (sp.type === 'CANADIAN_FLASHBANG') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#ffffff', 30, 2.4, 6.8, 0.01, 'star', '#ef4444'));
  } else if (sp.type === 'M16_BARRAGE') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#fbbf24', 22, 2.0, 5.8, 0.08, 'spark', '#ef4444'));
  } else if (sp.type === 'BEER_SCREWDRIVER') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#f59e0b', 20, 1.4, 4.8, -0.04, 'star', '#fef3c7'));
  } else if (sp.type === 'ROLLER_COASTER') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#f43f5e', 24, 1.8, 5.6, 0.06, 'spark', '#fbbf24'));
  } else if (sp.type === 'KIPA_BASH') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#38bdf8', 22, 1.8, 5.4, 0.03, 'star', '#ffffff'));
  } else if (sp.type === 'SKIP_CLASS') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#a855f7', 22, 1.6, 5.2, 0.02, 'star', '#38bdf8'));
  } else if (sp.type === 'HOMING_BOTTLE') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#10b981', 22, 1.6, 5.4, 0.05, 'star', '#fde047'));
  } else if (sp.type === 'PROTEST_DRIVEBY') {
    ctx.spawnParticles(createBurstParticles(cx, cy, '#60a5fa', 22, 1.6, 5.2, 0.04, 'card', '#ef4444'));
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
    case 'GORILLA_MODE':
    case 'CANADIAN_FLASHBANG':
    case 'STINKY_RAIN':
      fighter.vx = 0;
      fighter.invulnerableFrames = 26;
      break;
    case 'PHONE_VIDEO':
    case 'GUITAR_NOTES':
    case 'BILBO_CHARGE':
    case 'LIAN_AIRSTRIKE':
    case 'FRC_AUTONOMOUS':
    case 'M16_BARRAGE':
    case 'PROTEST_DRIVEBY':
    case 'WOLT_ABULAFYA_DELIVERY':
    case 'PAPA_LOUIE_PIZZA':
    case 'AI_PROMPT_BURST':
    case 'PING_PONG_SWARM_60':
    case 'PARROT_EGG_FLOCK':
    case 'JAMAICAN_DANCE_LOCK':
    case 'FLAG_TERRITORY_HOUSE':
    case 'SCAR_DOG_RIDE':
    case 'YOGA_DRAGON_BEAM':
    case 'CHISEL_MOG_BATTLE':
    case 'PODIUM_DEBATE':
      fighter.vx = 0;
      fighter.invulnerableFrames = 18;
      break;
    case 'GALACTUS_CHOMP':
      fighter.vx = 0;
      fighter.invulnerableFrames = 24;
      fighter.galactusScaleFrames = 195;
      fighter.galactusChewFrames = 0;
      break;
    case 'FOOT_BITE_DEBILITATE':
      fighter.vx = 0;
      fighter.invulnerableFrames = 14;
      fighter.footBiteActiveFrames = 0;
      break;
    case 'LATHE_SPEAR_THRUST':
      fighter.vx = 0;
      fighter.invulnerableFrames = 20;
      fighter.specialInvulnActive = true;
      fighter.latheWindupFrames = 150;
      fighter.latheThrustFrames = 0;
      break;
    case 'BEER_SCREWDRIVER':
      fighter.vx = 0;
      fighter.invulnerableFrames = 22;
      fighter.beerSeqPhase = 'LURE';
      fighter.beerSeqTimer = 0;
      break;
    case 'ROLLER_COASTER':
      fighter.vx = 0;
      fighter.invulnerableFrames = 20;
      fighter.coasterActive = true;
      fighter.coasterRidingWithEnemy = false;
      break;
    case 'KIPA_BASH':
      fighter.vx = 0;
      fighter.invulnerableFrames = 18;
      break;
    case 'SKIP_CLASS':
      fighter.vx = 0;
      fighter.invulnerableFrames = 28;
      // True 50/50 coin flip between Deadlock (gaming -> pull+punch) and University (study -> permanent 1.4x buff)!
      fighter.skipClassBranch = Math.random() < 0.5 ? 'DEADLOCK' : 'UNIVERSITY';
      break;
    case 'MEDICINE_DOT':
    case 'CARD_21_SILENCE':
    case 'VIBECODE_GLITCH':
    case 'EPILEPSY_FREEZE':
    case 'OREO_BOOMERANG':
    case 'HOMING_BOTTLE':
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
        ctx.triggerBananaRain(fighter);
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
          text: 'BANANA RAIN!',
          color: '#ffd166',
          life: 44,
          maxLife: 44,
        });
      }
      return f >= 34;
    }

    case 'PHONE_VIDEO': {
      // Nadav raises his phone and unleashes a bright 180-degree semi-circle flash burst!
      if (f === 6 || f === 10) {
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 16,
          y: fighter.y - 34,
          radius: 3,
          maxRadius: 28,
          color: '#ffffff',
          lineWidth: 2.5,
          life: 9,
          maxLife: 9,
        });
      }
      if (f === 14 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.playSound('slam');
        ctx.triggerScreenShake(9);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 16,
          y: fighter.y - 34,
          radius: 10,
          maxRadius: 94,
          color: '#fef08a',
          lineWidth: 4,
          life: 16,
          maxLife: 16,
        });
        const arcParticles: Particle[] = [];
        const flashIcons = ['✦', '★', '!', 'REC'];
        for (let i = 0; i < 24; i++) {
          const theta = -Math.PI / 2 + (Math.PI * i) / 23;
          const speed = 2.8 + Math.random() * 4.4;
          arcParticles.push({
            x: fighter.x + fighter.facing * 14,
            y: fighter.y - 34,
            vx: Math.cos(theta) * speed * fighter.facing,
            vy: Math.sin(theta) * speed,
            size: 3,
            color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#fef08a' : '#ff3b4e',
            life: 14 + Math.floor(Math.random() * 10),
            maxLife: 24,
            gravity: 0.01,
            shape: i % 4 === 0 ? 'code' : 'spark',
            text: flashIcons[i % flashIcons.length],
          });
        }
        ctx.spawnParticles(arcParticles);
        ctx.spawnFloatingText({
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - 62,
          vy: -0.7,
          text: 'PHONE FLASH!',
          color: '#fef08a',
          life: 32,
          maxLife: 32,
        });
      }
      if (f >= 14 && f <= 22 && !fighter.attackHasConnected) {
        ctx.applyPhoneFlashArc(fighter);
      }
      return f >= 32;
    }

    case 'MEDICINE_DOT': {
      // Dr. Milstein applies an undodgeable Rx Poison prescription directly onto the opponent!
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
        ctx.playSound('special');
        ctx.triggerScreenShake(6);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 14,
          y: fighter.y - 34,
          radius: 4,
          maxRadius: 52,
          color: '#a8ff78',
          lineWidth: 3,
          life: 16,
          maxLife: 16,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 34, '#2ec4b6', 14, 1.4, 4.2, 0.03, 'plus', '#a8ff78'));
        ctx.applyDirectStatus(fighter, 'POISON', 270, 6, 3);
      }
      return f >= 28;
    }

    case 'CARD_21_SILENCE': {
      // Fellus flashes Profile 21 — undodgeable direct silence applied onto the opponent!
      if (f === 6) {
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 38, '#ffd166', 12, 1.0, 3.6, -0.02, 'star', '#ff85b3'));
      }
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.playSound('dash');
        ctx.triggerScreenShake(6);
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 34,
          radius: 6,
          maxRadius: 62,
          color: '#ffd166',
          lineWidth: 3,
          life: 18,
          maxLife: 18,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 34, '#ffd166', 16, 1.8, 4.8, 0.03, 'star', '#ff85b3'));
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 34, '#fffdf0', 10, 1.8, 4.4, 0.08, 'card', '#f5b700'));
        ctx.applyDirectStatus(fighter, 'SILENCE', 270, Math.min(8, sp.damage));
      }
      return f >= 30;
    }

    case 'VIBECODE_GLITCH': {
      // Eitan charges his Gemini laptop (f=1..15) and fires a thin, far-reaching horizontal laser beam (f=16..28)!
      if (f % 3 === 0 && f < 16) {
        const glyphs: Particle[] = [];
        for (let i = 0; i < 4; i++) {
          glyphs.push({
            x: fighter.x + fighter.facing * 14 + (Math.random() - 0.5) * 16,
            y: fighter.y - 36 + (Math.random() - 0.5) * 14,
            vx: fighter.facing * (0.8 + Math.random() * 1.8),
            vy: -1.0 - Math.random() * 1.3,
            size: 3,
            color: i % 2 === 0 ? '#38bdf8' : '#4ade80',
            life: 16,
            maxLife: 16,
            gravity: -0.02,
            shape: 'code',
            text: CODE_TOKENS[(f + i) % CODE_TOKENS.length],
          });
        }
        ctx.spawnParticles(glyphs);
      }
      if (f === 12) {
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 16,
          y: fighter.y - 34,
          radius: 18,
          maxRadius: 4,
          color: '#7dd3fc',
          lineWidth: 2.5,
          life: 6,
          maxLife: 6,
        });
      }
      if (f === 16 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.playSound('projectile');
        ctx.triggerScreenShake(8);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 18,
          y: fighter.y - 34,
          radius: 5,
          maxRadius: 48,
          color: '#38bdf8',
          lineWidth: 3.5,
          life: 16,
          maxLife: 16,
        });
        const beamSparks: Particle[] = [];
        for (let i = 0; i < 24; i++) {
          beamSparks.push({
            x: fighter.x + fighter.facing * (24 + i * 24),
            y: fighter.y - 34 + (Math.random() - 0.5) * 8,
            vx: fighter.facing * (2.5 + Math.random() * 3.5),
            vy: (Math.random() - 0.5) * 2.2,
            size: 2.5,
            color: i % 2 === 0 ? '#ffffff' : '#38bdf8',
            life: 14 + Math.floor(Math.random() * 8),
            maxLife: 22,
            gravity: 0.01,
            shape: i % 3 === 0 ? 'code' : 'spark',
            text: CODE_TOKENS[i % CODE_TOKENS.length],
          });
        }
        ctx.spawnParticles(beamSparks);
        ctx.spawnFloatingText({
          x: fighter.x + fighter.facing * 26,
          y: fighter.y - 62,
          vy: -0.7,
          text: 'GEMINI LASER!',
          color: '#38bdf8',
          life: 32,
          maxLife: 32,
        });
      }
      if (f > 16 && f <= 148 && f % 6 === 0) {
        // Sustained electric sparks humming along the thin horizontal beam over its +2s extended duration
        ctx.spawnParticles(
          createBurstParticles(
            fighter.x + fighter.facing * (30 + ((f * 37) % 420)),
            fighter.y - 34,
            f % 12 === 0 ? '#ffffff' : '#38bdf8',
            4,
            0.8,
            2.6,
            0.01,
            'spark',
            '#c084fc'
          )
        );
      }
      return f >= 156;
    }

    case 'EPILEPSY_FREEZE': {
      // Shahar Mizrahi fires a chaotic neon-static freeze pulse that immobilizes the enemy for 2.0s!
      if (f === 6 || f === 10) {
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 16,
          y: fighter.y - 34,
          radius: 4,
          maxRadius: 42,
          color: f === 6 ? '#e879f9' : '#38bdf8',
          lineWidth: 2.5,
          life: 12,
          maxLife: 12,
        });
      }
      if (f === 13 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          vx: fighter.facing * 6.8,
          vy: 0,
          width: 30,
          height: 34,
          damage: sp.damage,
          knockbackX: 1.5,
          knockbackY: 0,
          color: sp.projectileColor,
          effectStyle: 'epilepsy',
          lifeFrames: 82,
          maxLifeFrames: 82,
          facing: fighter.facing,
          isSpecial: true,
          statusEffect: {
            kind: 'FREEZE',
            durationFrames: 120, // Capped at 2.0 seconds (2000ms) for fair balance
          },
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(7);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          radius: 6,
          maxRadius: 66,
          color: '#e879f9',
          lineWidth: 3.5,
          life: 18,
          maxLife: 18,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#e879f9', 22, 1.8, 5.6, 0.02, 'spark', '#38bdf8'));
      }
      return f >= 32;
    }

    case 'GORILLA_MODE': {
      // Shaked pounds his chest and hulk-transforms into Gorilla Mode for 5.5s (1.5x dmg + shield-piercing)!
      if (f === 8 || f === 14) {
        ctx.playSound('slam');
        ctx.triggerScreenShake(6);
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 32,
          radius: 6,
          maxRadius: 56,
          color: '#22c55e',
          lineWidth: 3,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 32, '#22c55e', 14, 1.8, 5.2, 0.08, 'spark', '#facc15'));
      }
      if (f === 20 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        fighter.gorillaModeFrames = 330; // 5.5 seconds of Gorilla Mode!
        ctx.playSound('uppercut');
        ctx.triggerScreenShake(11);
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 28,
          radius: 10,
          maxRadius: 108,
          color: '#22c55e',
          lineWidth: 4.5,
          life: 24,
          maxLife: 24,
        });
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 28,
          radius: 6,
          maxRadius: 74,
          color: '#facc15',
          lineWidth: 3,
          life: 18,
          maxLife: 18,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 30, '#22c55e', 34, 2.2, 7.0, 0.06, 'spark', '#facc15'));
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 72,
          vy: -0.75,
          text: 'GORILLA MODE!',
          color: '#4ade80',
          life: 48,
          maxLife: 48,
        });
      }
      return f >= 34;
    }

    case 'GUITAR_NOTES': {
      // Eilam pulls out his guitar and strums 3 wide soundwave note projectiles (medium dmg each)!
      const strumFrames = [9, 17, 25];
      const noteHeights = [30, 38, 26];
      const noteColors = ['#fb923c', '#facc15', '#38bdf8'];
      const idx = strumFrames.indexOf(f);
      if (idx !== -1) {
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - noteHeights[idx],
          vx: fighter.facing * 5.7,
          vy: 0,
          width: 34,
          height: 30,
          damage: sp.damage,
          knockbackX: 4.2,
          knockbackY: -2.0,
          color: noteColors[idx],
          effectStyle: 'guitar',
          lifeFrames: 84,
          maxLifeFrames: 84,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound(idx === 2 ? 'uppercut' : 'projectile');
        ctx.triggerScreenShake(4.5);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - noteHeights[idx],
          radius: 4,
          maxRadius: 42,
          color: noteColors[idx],
          lineWidth: 2.5,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnParticles(
          createBurstParticles(
            fighter.x + fighter.facing * 22,
            fighter.y - noteHeights[idx],
            noteColors[idx],
            12,
            1.4,
            4.2,
            -0.02,
            'note',
            '#ffffff'
          )
        );
      }
      return f >= 36;
    }

    case 'BILBO_CHARGE': {
      // Mantsour whistles and summons his chonky fat dog BILBO to stampede across the floor (jump to dodge!)
      if (f === 7) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 66,
          vy: -0.7,
          text: 'COME BILBO!!',
          color: '#fbbf24',
          life: 36,
          maxLife: 36,
        });
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 8,
          y: fighter.y - 44,
          radius: 3,
          maxRadius: 34,
          color: '#22d3ee',
          lineWidth: 2,
          life: 14,
          maxLife: 14,
        });
      }
      if (f === 13 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        // Bilbo enters from behind Mantsour at floor height so opponents can jump cleanly over him!
        const spawnX =
          fighter.facing === 1
            ? Math.max(STAGE_LEFT - 12, fighter.x - 44)
            : Math.min(STAGE_RIGHT + 12, fighter.x + 44);
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: spawnX,
          y: GROUND_Y - 15,
          vx: fighter.facing * 5.2,
          vy: 0,
          width: 44,
          height: 28,
          damage: sp.damage,
          knockbackX: 7.5,
          knockbackY: -5.4,
          color: sp.projectileColor,
          effectStyle: 'bilbo',
          lifeFrames: 145,
          maxLifeFrames: 145,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('slam');
        ctx.triggerScreenShake(8);
        ctx.spawnParticles(createBurstParticles(spawnX, GROUND_Y - 10, '#e2e8f0', 18, 1.5, 4.6, 0.14, 'dust', '#fbbf24'));
      }
      return f >= 28;
    }

    case 'LIAN_AIRSTRIKE': {
      // Tamir spends ~2.5s (150 frames) calling Lian with full i-frames & floating hearts,
      // then clears invincibility cleanly and launches Lian's Russian plane airstrike!
      if (f <= 150) {
        fighter.invulnerableFrames = Math.max(fighter.invulnerableFrames, 3);
        fighter.specialInvulnActive = true;
        fighter.vx = 0;

        if (f === 4) {
          ctx.playSound('special');
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 72,
            vy: -0.5,
            text: 'CALLING LIAN... ♥',
            color: '#ff6b9d',
            life: 60,
            maxLife: 60,
          });
        }
        if (f === 75) {
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 72,
            vy: -0.5,
            text: 'LIAN ON THE WAY! ♥',
            color: '#ff85b3',
            life: 60,
            maxLife: 60,
          });
        }

        // Gently rising floating pixel heart particles around Tamir during the call
        if (f % 10 === 0) {
          const hearts: Particle[] = [];
          for (let i = 0; i < 2; i++) {
            hearts.push({
              x: fighter.x + (Math.random() - 0.5) * 34,
              y: fighter.y - 34 - Math.random() * 20,
              vx: (Math.random() - 0.5) * 0.6,
              vy: -0.75 - Math.random() * 0.55,
              size: 3.5,
              color: i % 2 === 0 ? '#ff4d8d' : '#ff99c8',
              life: 32,
              maxLife: 32,
              gravity: -0.01,
              shape: 'code',
              text: '♥',
            });
          }
          ctx.spawnParticles(hearts);
        }
        return false;
      }

      // Calling finished — clear invincibility cleanly and launch airstrike!
      fighter.specialInvulnActive = false;
      if (f === 151 && !fighter.specialActionTriggered) {
        fighter.invulnerableFrames = 0;
        fighter.specialActionTriggered = true;
        const startX = fighter.facing === 1 ? STAGE_LEFT - 32 : STAGE_RIGHT + 32;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: startX,
          y: 68,
          vx: fighter.facing * 5.8,
          vy: 0,
          width: 48,
          height: 22,
          damage: sp.damage,
          knockbackX: 4.5,
          knockbackY: -3.2,
          color: '#ef4444',
          effectStyle: 'airstrike',
          behavior: 'plane',
          dropCooldown: 12,
          lifeFrames: 135,
          maxLifeFrames: 135,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('dash');
        ctx.triggerScreenShake(6);
      }
      return f >= 166;
    }

    case 'OREO_BOOMERANG': {
      // Eyal hurls a giant spinning Oreo that flies forward, slows down, and boomerangs straight back!
      if (f === 10 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          vx: fighter.facing * 8.4,
          vy: 0,
          width: 28,
          height: 28,
          damage: sp.damage,
          knockbackX: 4.5,
          knockbackY: -2.0,
          color: '#f8fafc',
          effectStyle: 'oreo',
          behavior: 'boomerang',
          hitCooldown: 0,
          turnaroundDone: false,
          lifeFrames: 136,
          maxLifeFrames: 136,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(5);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 34,
          radius: 5,
          maxRadius: 48,
          color: '#ffffff',
          lineWidth: 3,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 22, fighter.y - 34, '#ffffff', 16, 1.4, 4.6, 0.04, 'star', '#1e293b'));
      }
      return f >= 26;
    }

    case 'STINKY_RAIN': {
      // Evyatar summons rain across the entire map, smells awful, and hypnotizes the enemy to turn around and flee!
      if (f === 8) {
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 34,
          radius: 6,
          maxRadius: 68,
          color: '#84cc16',
          lineWidth: 3,
          life: 18,
          maxLife: 18,
        });
      }
      if (f === 16 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.triggerStinkyRain(fighter);
      }
      return f >= 32;
    }

    case 'CANADIAN_FLASHBANG': {
      // Wajchberg becomes blindingly pure white and flashbangs the opponent's vision for 3.5 seconds!
      if (f === 6 || f === 12) {
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 36,
          radius: 8,
          maxRadius: 92,
          color: '#ffffff',
          lineWidth: 4,
          life: 14,
          maxLife: 14,
        });
      }
      if (f === 16 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.triggerFlashbang(fighter);
      }
      return f >= 32;
    }

    case 'FRC_AUTONOMOUS': {
      // Amir quickly programs an FRC autonomous routine and deploys a swerve bot that zips across the floor 3 times!
      if (f % 3 === 0 && f < 16) {
        const glyphs: Particle[] = [];
        for (let i = 0; i < 3; i++) {
          glyphs.push({
            x: fighter.x + fighter.facing * 12 + (Math.random() - 0.5) * 14,
            y: fighter.y - 36 + (Math.random() - 0.5) * 14,
            vx: fighter.facing * (0.8 + Math.random() * 1.4),
            vy: -1.1 - Math.random() * 1.2,
            size: 3,
            color: i % 2 === 0 ? '#38bdf8' : '#f59e0b',
            life: 18,
            maxLife: 18,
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
          x: fighter.x + fighter.facing * 24,
          y: GROUND_Y - 14,
          vx: fighter.facing * 6.4,
          vy: 0,
          width: 38,
          height: 26,
          damage: sp.damage,
          knockbackX: 5.4,
          knockbackY: -3.6,
          color: '#38bdf8',
          effectStyle: 'frc_bot',
          behavior: 'frc_bot',
          bouncesRemaining: 2, // Zips across the field 3 times!
          hitCooldown: 0,
          lifeFrames: 275,
          maxLifeFrames: 275,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('dash');
        ctx.triggerScreenShake(7);
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.75,
          text: 'AUTO DEPLOYED!',
          color: '#38bdf8',
          life: 40,
          maxLife: 40,
        });
      }
      return f >= 32;
    }

    case 'M16_BARRAGE': {
      // Yoni rapidly assembles his M16 (frames 1..17), then fires nonstop bullets for 3.0s (180 frames)
      // with backward recoil knockback on himself from every single bullet!
      if (f === 4) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: 'ASSEMBLING M16!',
          color: '#fbbf24',
          life: 32,
          maxLife: 32,
        });
      }
      if (f === 8 || f === 14) {
        ctx.playSound('dash');
        ctx.spawnParticles(
          createBurstParticles(fighter.x + fighter.facing * 14, fighter.y - 34, '#cbd5e1', 8, 1.0, 3.2, 0.12, 'spark', '#fbbf24')
        );
      }
      if (f === 18) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.75,
          text: 'M16 OPEN FIRE!',
          color: '#ef4444',
          life: 36,
          maxLife: 36,
        });
      }
      // 35% shorter firing time: 180f * 0.65 = 117f (~1.95s, frames 18..135, firing every 10 frames = 12 bullets total)
      if (f >= 18 && f <= 135 && (f - 18) % 10 === 0) {
        const muzzleX = fighter.x + fighter.facing * 26;
        const muzzleY = fighter.y - 35 + ((f % 20 === 0) ? -2 : 2);
        const bulletDmg = Math.max(4, Math.round(sp.damage * fighter.specialDamageMultiplier));
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: muzzleX,
          y: muzzleY,
          vx: fighter.facing * 8.8,
          vy: (Math.random() - 0.5) * 0.25,
          width: 14,
          height: 6,
          damage: bulletDmg,
          knockbackX: 2.2,
          knockbackY: -0.6,
          color: '#fbbf24',
          effectStyle: 'bullet',
          lifeFrames: 76,
          maxLifeFrames: 76,
          facing: fighter.facing,
          isSpecial: true,
        });
        // Every bullet applies noticeable recoil knockback to Yoni himself!
        fighter.vx = -fighter.facing * 2.75;
        ctx.playSound('projectile');
        ctx.triggerScreenShake(2.2);
        // Muzzle flash + brass shell casing ejecting backwards!
        ctx.spawnParticles([
          ...createBurstParticles(muzzleX, muzzleY, '#fef08a', 6, 1.4, 4.2, 0.02, 'spark', '#ef4444'),
          {
            x: fighter.x + fighter.facing * 8,
            y: fighter.y - 36,
            vx: -fighter.facing * (1.2 + Math.random() * 1.4),
            vy: -2.2 - Math.random() * 1.0,
            size: 3,
            color: '#f59e0b',
            life: 22,
            maxLife: 22,
            gravity: 0.18,
            shape: 'square',
          },
        ]);
      } else if (f >= 18) {
        fighter.vx *= 0.84;
      }
      return f >= 141;
    }

    case 'BEER_SCREWDRIVER': {
      // Toled invites the enemy for a beer -> enemy is hypnotized to walk over ->
      // drinks a beer for 1.0s (60f) -> Toled drills into him with a screwdriver for 2.0s (120f)!
      if (f === 6) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: 'WANT A BEER?',
          color: '#fbbf24',
          life: 40,
          maxLife: 40,
        });
      }
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.triggerBeerInvite(fighter);
      }
      if (f > 12) {
        return ctx.stepBeerSequence(fighter);
      }
      return false;
    }

    case 'ROLLER_COASTER': {
      // Matan hops into a roller coaster cart and speeds toward the enemy!
      // If the enemy doesn't dodge, they get pulled into the cart and ride straight into the wall!
      if (f === 5) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: 'ALL ABOARD!',
          color: '#f43f5e',
          life: 36,
          maxLife: 36,
        });
        ctx.playSound('dash');
      }
      if (f >= 14) {
        return ctx.stepRollerCoaster(fighter);
      }
      return false;
    }

    case 'KIPA_BASH': {
      // Micha uses his kipa as a glowing energy shield and bashes forward!
      // On hit (handled in MatchEngine.resolveMeleeHit): 1.0s stun -> 2.0s flashbang!
      if (f === 4) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 66,
          vy: -0.7,
          text: 'KIPA SHIELD!',
          color: '#38bdf8',
          life: 32,
          maxLife: 32,
        });
      }
      if (f === 8) {
        ctx.playSound('dash');
        ctx.spawnSlash({
          x: fighter.x + fighter.facing * 8,
          y: fighter.y - 30,
          facing: fighter.facing,
          radius: 26,
          startAngle: -1.1,
          endAngle: 1.1,
          color: '#38bdf8',
          coreColor: '#ffffff',
          thickness: 5.5,
          life: 14,
          maxLife: 14,
        });
      }
      if (f >= 8 && f <= 24) {
        fighter.vx = fighter.facing * (fighter.attackHasConnected ? 1.2 : 6.6);
        if (f % 2 === 0 && !fighter.attackHasConnected) {
          ctx.spawnAfterimage({
            x: fighter.x,
            y: fighter.y,
            facing: fighter.facing,
            color: '#38bdf8',
            alpha: 0.78,
            state: 'SPECIAL',
          });
          ctx.spawnParticles(
            createBurstParticles(fighter.x + fighter.facing * 14, fighter.y - 28, '#38bdf8', 5, 1.0, 3.0, 0.02, 'star', '#ffffff')
          );
        }
      } else {
        fighter.vx *= 0.7;
      }
      return f >= 32;
    }

    case 'SKIP_CLASS': {
      // Asaf skips class: 50% Deadlock (laptop 2s -> pull & auto-punch enemy),
      // 50% University (scribbles on paper 2s -> permanent 1.4x damage buff for ALL abilities)!
      const isDeadlock = fighter.skipClassBranch === 'DEADLOCK';
      if (f === 4) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 72,
          vy: -0.7,
          text: isDeadlock ? 'SKIPPED: DEADLOCK!' : 'SKIPPED: UNIVERSITY!',
          color: isDeadlock ? '#a855f7' : '#38bdf8',
          life: 48,
          maxLife: 48,
        });
      }
      // 2.0 seconds (frames 1..120) gaming or studying animation particles
      if (f < 120 && f % 8 === 0) {
        const studyTokens = ['A+', 'dx', '∫', '∑', '1.4X'];
        const gameTokens = ['GG', 'Q', 'ULT', 'WIN', 'FPS'];
        const tokens = isDeadlock ? gameTokens : studyTokens;
        ctx.spawnParticles([
          {
            x: fighter.x + fighter.facing * 12 + (Math.random() - 0.5) * 16,
            y: fighter.y - 40 + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 0.9,
            vy: -1.1 - Math.random() * 0.6,
            size: 3,
            color: isDeadlock ? (f % 16 === 0 ? '#a855f7' : '#38bdf8') : (f % 16 === 0 ? '#fbbf24' : '#ffffff'),
            life: 24,
            maxLife: 24,
            gravity: -0.02,
            shape: 'code',
            text: tokens[(f / 8) % tokens.length],
          },
        ]);
      }
      if (f === 120 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        if (isDeadlock) {
          ctx.executeDeadlockPullPunch(fighter);
        } else {
          fighter.universityBuff = true;
          ctx.playSound('uppercut');
          ctx.triggerScreenShake(9);
          ctx.spawnRing({
            x: fighter.x,
            y: fighter.y - 32,
            radius: 8,
            maxRadius: 96,
            color: '#fbbf24',
            lineWidth: 4,
            life: 22,
            maxLife: 22,
          });
          ctx.spawnRing({
            x: fighter.x,
            y: fighter.y - 32,
            radius: 4,
            maxRadius: 68,
            color: '#a855f7',
            lineWidth: 2.5,
            life: 16,
            maxLife: 16,
          });
          ctx.spawnParticles(createBurstParticles(fighter.x, fighter.y - 32, '#fbbf24', 28, 1.8, 5.8, 0.03, 'star', '#ffffff'));
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 72,
            vy: -0.75,
            text: 'PERM 1.4X DMG!',
            color: '#fde047',
            life: 52,
            maxLife: 52,
          });
        }
      }
      return f >= (isDeadlock ? 142 : 136);
    }

    case 'HOMING_BOTTLE': {
      // Yahel turns 18 and legally buys alcohol -> throws a high-damage homing beer bottle!
      if (f === 4) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: '18+ LEGAL BEER!',
          color: '#10b981',
          life: 36,
          maxLife: 36,
        });
      }
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const bottleDmg = Math.max(24, Math.round(sp.damage * fighter.specialDamageMultiplier));
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 38,
          vx: fighter.facing * 5.0,
          vy: -1.6,
          width: 22,
          height: 22,
          damage: bottleDmg,
          knockbackX: 6.2,
          knockbackY: -3.6,
          color: '#10b981',
          effectStyle: 'bottle',
          behavior: 'homing_bottle',
          lifeFrames: 185,
          maxLifeFrames: 185,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(5);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 38,
          radius: 5,
          maxRadius: 46,
          color: '#10b981',
          lineWidth: 3,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnParticles(createBurstParticles(fighter.x + fighter.facing * 20, fighter.y - 38, '#10b981', 16, 1.4, 4.6, 0.06, 'star', '#fde047'));
      }
      return f >= 28;
    }

    case 'PROTEST_DRIVEBY': {
      // Ziv Guy calls his friends from the protest — a van drives by throwing a dense volley of protest signs!
      if (f === 5) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: 'PROTEST SQUAD!',
          color: '#60a5fa',
          life: 40,
          maxLife: 40,
        });
      }
      if (f === 14 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const startX = fighter.facing === 1 ? STAGE_LEFT - 36 : STAGE_RIGHT + 36;
        const signDmg = Math.max(5, Math.round(sp.damage * fighter.specialDamageMultiplier));
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: startX,
          y: 122,
          vx: fighter.facing * 6.0,
          vy: 0,
          width: 56,
          height: 28,
          damage: signDmg,
          knockbackX: 3.2,
          knockbackY: -1.8,
          color: '#60a5fa',
          effectStyle: 'protest_van',
          behavior: 'protest_van',
          dropCooldown: 7,
          lifeFrames: 135,
          maxLifeFrames: 135,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('dash');
        ctx.triggerScreenShake(6);
      }
      return f >= 30;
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

    case 'MOTORCYCLE_BURNOUT': {
      // SAGI ("The Hummus Heir"): invincible mounting & revving motorcycle (f=1..26),
      // then rips a multi-hit tire burnout if opponent is within short-to-medium range!
      const isWindup = f <= 26;
      if (isWindup) {
        fighter.invulnerableFrames = Math.max(fighter.invulnerableFrames, 3);
        fighter.specialInvulnActive = true;
        fighter.vx = 0;
        if (f === 6) {
          ctx.playSound('dash');
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 72,
            vy: -0.65,
            text: 'VROOM! VROOM!',
            color: '#f59e0b',
            life: 32,
            maxLife: 32,
          });
        }
        if (f % 4 === 0) {
          ctx.spawnParticles(
            createBurstParticles(fighter.x - fighter.facing * 20, fighter.y - 8, '#94a3b8', 4, 0.8, 2.4, -0.04, 'dust', '#f59e0b')
          );
        }
        return false;
      }

      // Wind-up complete: clear invincibility immediately!
      fighter.specialInvulnActive = false;
      if (f === 27) {
        const opp = ctx.getOpponent(fighter);
        const dist = Math.abs(opp.x - fighter.x);
        if (dist <= 118 && opp.state !== 'KO') {
          fighter.motoBurnoutActive = true;
          fighter.lockedTargetIndex = opp.playerIndex;
          opp.lockedByIndex = fighter.playerIndex;
          fighter.facing = opp.x >= fighter.x ? 1 : -1;
          ctx.playSound('slam');
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 72,
            vy: -0.7,
            text: 'TIRE BURNOUT!',
            color: '#ef4444',
            life: 36,
            maxLife: 36,
          });
        } else {
          fighter.motoBurnoutActive = false;
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 68,
            vy: -0.6,
            text: 'OUT OF RANGE',
            color: '#cbd5e1',
            life: 24,
            maxLife: 24,
          });
        }
      }

      if (fighter.motoBurnoutActive) {
        const opp = ctx.getOpponent(fighter);
        if (opp.state === 'KO') {
          fighter.motoBurnoutActive = false;
          fighter.lockedTargetIndex = -1;
          opp.lockedByIndex = -1;
          opp.motoPinnedFrames = 0;
          return true;
        }
        // Pin enemy horizontally flat directly beneath Sagi's rear motorcycle tire (x - facing*16)
        const rearTireX = Math.max(STAGE_LEFT + 18, Math.min(STAGE_RIGHT - 18, fighter.x - fighter.facing * 16));
        if (f < 120) {
          opp.x = rearTireX;
          opp.y = GROUND_Y;
          opp.vx = 0;
          opp.vy = 0;
          opp.facing = fighter.facing;
          opp.motoPinnedFrames = 3;
          opp.hitstunFrames = Math.max(opp.hitstunFrames, 6);
          if (opp.state !== 'HITSTUN') opp.setState('HITSTUN');
        }
        // Heavy pixel tire smoke & sparks pouring from rear tire on top of enemy's head!
        if (f % 2 === 0) {
          ctx.spawnParticles(
            createBurstParticles(rearTireX, GROUND_Y - 12, '#cbd5e1', 6, 1.4, 4.2, -0.07, 'dust', '#f59e0b')
          );
        }
        if (f % 5 === 0) {
          ctx.spawnParticles(
            createBurstParticles(rearTireX, GROUND_Y - 10, '#fde047', 4, 1.6, 4.8, 0.08, 'spark', '#ef4444')
          );
        }
        // 2.5x longer burnout (~95 active frames: f=28..123), 8 friction ticks + 1 final launch at f=120
        const tickFrames = [32, 43, 54, 65, 76, 87, 98, 109, 120];
        if (tickFrames.includes(f)) {
          const isFinal = f === 120;
          if (isFinal) {
            opp.motoPinnedFrames = 0;
          }
          ctx.applyMotoBurnoutTick(fighter, isFinal);
          ctx.playSound(isFinal ? 'uppercut' : 'slam');
          ctx.triggerScreenShake(isFinal ? 9 : 3.2);
        }
        if (f >= 128) {
          opp.motoPinnedFrames = 0;
          opp.lockedByIndex = -1;
          fighter.lockedTargetIndex = -1;
          fighter.motoBurnoutActive = false;
          return true;
        }
        return false;
      }
      return f >= 38;
    }

    case 'CONTRACTOR_TENT': {
      // PINTO ("The Contractor"): invincible while pitching a large 5s tent on the floor!
      if (f <= 24) {
        fighter.invulnerableFrames = Math.max(fighter.invulnerableFrames, 3);
        fighter.specialInvulnActive = true;
        fighter.vx = 0;
        if (f === 6) {
          ctx.playSound('slam');
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 70,
            vy: -0.65,
            text: 'PITCHING TENT!',
            color: '#fb923c',
            life: 32,
            maxLife: 32,
          });
        }
        if (f % 5 === 0) {
          ctx.spawnParticles(
            createBurstParticles(fighter.x, fighter.y - 16, '#fbbf24', 5, 1.0, 2.8, 0.1, 'dust', '#f97316')
          );
        }
        return false;
      }

      // Tent finished building — clear invincibility immediately!
      fighter.specialInvulnActive = false;
      if (f === 25 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnDeployable({
          id: ctx.nextProjectileId(),
          kind: 'tent',
          ownerIndex: fighter.playerIndex,
          x: fighter.x,
          y: GROUND_Y,
          width: 96,
          height: 68,
          lifeFrames: 300, // 5.0 seconds
          maxLifeFrames: 300,
          tickCooldown: 18,
          intruderActive: false,
        });
        ctx.playSound('uppercut');
        ctx.triggerScreenShake(5);
        ctx.spawnRing({
          x: fighter.x,
          y: GROUND_Y - 24,
          radius: 8,
          maxRadius: 68,
          color: '#f97316',
          lineWidth: 3,
          life: 16,
          maxLife: 16,
        });
      }
      return f >= 32;
    }

    case 'FRC_BATTERY_TRAP': {
      // YOHAN ("Electronics Lead"): deploys two chunky FRC batteries linked by a sparking wire!
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const trapX = Math.max(
          STAGE_LEFT + 48,
          Math.min(STAGE_RIGHT - 48, fighter.x + fighter.facing * 54)
        );
        ctx.spawnDeployable({
          id: ctx.nextProjectileId(),
          kind: 'battery_trap',
          ownerIndex: fighter.playerIndex,
          x: trapX,
          y: GROUND_Y,
          width: 84,
          height: 28,
          lifeFrames: 360, // 6.0 seconds active trap
          maxLifeFrames: 360,
          tickCooldown: 0,
        });
        ctx.playSound('projectile');
        ctx.spawnFloatingText({
          x: trapX,
          y: GROUND_Y - 38,
          vy: -0.6,
          text: '12V LIVE WIRE!',
          color: '#fde047',
          life: 36,
          maxLife: 36,
        });
        ctx.spawnParticles(
          createBurstParticles(trapX, GROUND_Y - 8, '#fde047', 16, 1.4, 4.2, 0.08, 'spark', '#38bdf8')
        );
      }
      return f >= 26;
    }

    case 'OREO_MINES': {
      // ALON PATT ("The Oreo Prince"): tosses 4 small-to-medium pixel Oreo mines in a spread arc!
      if (f === 10 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        // Enforce cap by cleaning up previous mines from the same owner
        ctx.trimOreoMines(fighter.playerIndex);
        const spreads = [1.8, 3.0, 4.2, 5.4];
        const vyArcs = [-3.8, -4.4, -5.0, -5.4];
        const mineDmg = Math.max(8, Math.round(sp.damage * fighter.specialDamageMultiplier));
        for (let idx = 0; idx < 4; idx++) {
          ctx.spawnProjectile({
            id: ctx.nextProjectileId(),
            ownerIndex: fighter.playerIndex,
            x: fighter.x + fighter.facing * 12,
            y: fighter.y - 32,
            vx: fighter.facing * spreads[idx],
            vy: vyArcs[idx],
            width: 18,
            height: 14,
            damage: mineDmg,
            knockbackX: 4.0,
            knockbackY: -3.0,
            color: '#ffffff',
            effectStyle: 'oreo_mine',
            behavior: 'oreo_mine',
            gravity: 0.28,
            armed: false,
            lifeFrames: 420, // 7.0s mine lifetime
            maxLifeFrames: 420,
            facing: fighter.facing,
            isSpecial: true,
          });
        }
        ctx.playSound('projectile');
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: 'OREO MINES!',
          color: '#ffffff',
          life: 32,
          maxLife: 32,
        });
      }
      return f >= 24;
    }

    case 'INSOMNIA_TRASH_TALK': {
      // YANAI ("The Clone"): invincible while trying to sleep (f=1..28),
      // then snaps awake frustrated firing flying pixel text-box projectiles!
      if (f <= 28) {
        fighter.invulnerableFrames = Math.max(fighter.invulnerableFrames, 3);
        fighter.specialInvulnActive = true;
        fighter.vx = 0;
        if (f === 8) {
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 72,
            vy: -0.5,
            text: 'Zzz...',
            color: '#c084fc',
            life: 24,
            maxLife: 24,
          });
        }
        return false;
      }

      // Snap awake! Clear invincibility immediately.
      fighter.specialInvulnActive = false;
      if (f === 29) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 74,
          vy: -0.75,
          text: 'CAN\'T SLEEP!!',
          color: '#f472b6',
          life: 32,
          maxLife: 32,
        });
        ctx.triggerScreenShake(4.5);
      }

      const fireFrames = [31, 39, 47, 55, 63];
      const roasts = ['SKILL ISSUE', 'GO TO SLEEP', 'L RATIO', 'FREE WIN', 'MID', 'BRO IS LOST'];
      const rIdx = fireFrames.indexOf(f);
      if (rIdx !== -1) {
        const yOff = [36, 26, 42, 30, 34][rIdx];
        const msg = roasts[(rIdx + Math.floor(Math.random() * 2)) % roasts.length];
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - yOff,
          vx: fighter.facing * (6.2 + (rIdx % 2) * 0.8),
          vy: 0,
          width: 48,
          height: 16,
          damage: Math.max(4, Math.round(sp.damage * fighter.specialDamageMultiplier)),
          knockbackX: 3.1,
          knockbackY: -1.4,
          color: '#c084fc',
          effectStyle: 'trash_talk',
          behavior: 'trash_talk',
          signLabel: msg,
          lifeFrames: 82,
          maxLifeFrames: 82,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('projectile');
      }
      return f >= 72;
    }

    case 'GLASSES_BLIND_THROW': {
      // SHAHAR SHOAM ("Basketball Monster"): throws his glasses;
      // on hit applies a 10s (600f) vision debuff giving 70% chance attacks MISS!
      if (f === 10 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 22,
          y: fighter.y - 38,
          vx: fighter.facing * 7.8,
          vy: 0,
          width: 24,
          height: 14,
          damage: Math.max(5, Math.round(sp.damage * fighter.specialDamageMultiplier)),
          knockbackX: 3.2,
          knockbackY: -1.6,
          color: '#38bdf8',
          effectStyle: 'glasses',
          behavior: 'glasses',
          lifeFrames: 84,
          maxLifeFrames: 84,
          facing: fighter.facing,
          isSpecial: true,
          statusEffect: {
            kind: 'GLASSES_MISS',
            durationFrames: 600, // 10.0 seconds!
          },
        });
        ctx.playSound('projectile');
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: 'NO GLASSES!',
          color: '#fdba74',
          life: 32,
          maxLife: 32,
        });
      }
      return f >= 26;
    }

    case 'WOLT_ABULAFYA_DELIVERY': {
      // DOLLY ("Abulafya King"): flashes phone order ("WOLT ORDERED!"), then a cyan Wolt scooter
      // speeds across from behind Dolly tossing arcing pixel pitas toward the opponent!
      if (f === 4) {
        ctx.playSound('special');
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 14,
          y: fighter.y - 36,
          radius: 4,
          maxRadius: 34,
          color: '#00c2e8',
          lineWidth: 2.5,
          life: 12,
          maxLife: 12,
        });
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 70,
          vy: -0.65,
          text: 'WOLT ORDERED!',
          color: '#00c2e8',
          life: 44,
          maxLife: 44,
        });
      }
      if (f === 14 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const startX = fighter.facing === 1 ? STAGE_LEFT - 36 : STAGE_RIGHT + 36;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: startX,
          y: GROUND_Y - 20,
          vx: fighter.facing * 6.4,
          vy: 0,
          width: 44,
          height: 30,
          damage: Math.max(8, Math.round(sp.damage * fighter.specialDamageMultiplier)),
          knockbackX: 3.4,
          knockbackY: -2.2,
          color: '#00c2e8',
          effectStyle: 'wolt_scooter',
          behavior: 'wolt_scooter',
          dropCooldown: 12,
          lifeFrames: 145,
          maxLifeFrames: 145,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('dash');
        ctx.triggerScreenShake(5);
      }
      return f >= 28;
    }

    case 'GALACTUS_CHOMP': {
      // PELEG ("Galactus"): scales up into a giant, lunges forward to chomp;
      // if opponent is within close bite range, traps/hides them and chews for ~2.5s (150f)
      // with periodic chomp ticks, then spits them out horizontally with heavy knockback!
      const target = ctx.getOpponent(fighter);

      // Phase 2: Actively chewing a caught opponent
      if (fighter.galactusChewFrames > 0) {
        fighter.vx = 0;
        fighter.galactusScaleFrames = Math.max(fighter.galactusScaleFrames, 12);
        fighter.galactusChewFrames--;

        // If target was KO'd mid-chew, immediately spit out & clean up
        if (target.state === 'KO') {
          target.eatenByGalactusFrames = 0;
          fighter.galactusChewFrames = 0;
          fighter.galactusScaleFrames = 0;
          return true;
        }

        // Keep opponent trapped/hidden inside Peleg's mouth
        target.eatenByGalactusFrames = Math.max(target.eatenByGalactusFrames, 6);
        target.x = fighter.x + fighter.facing * 10;
        target.y = fighter.y;
        target.vx = 0;
        target.vy = 0;

        // Periodic chomp ticks every 30 frames (5 ticks over 2.5s)
        if (fighter.galactusChewFrames > 1 && fighter.galactusChewFrames % 30 === 0) {
          ctx.applyGalactusChompTick(fighter, false);
          ctx.triggerScreenShake(5.5);
          ctx.spawnParticles(
            createBurstParticles(
              fighter.x + fighter.facing * 18,
              fighter.y - 58,
              '#e879f9',
              10,
              1.4,
              4.2,
              0.14,
              'square',
              '#fde047'
            )
          );
          ctx.spawnFloatingText({
            x: fighter.x + (Math.random() - 0.5) * 20,
            y: fighter.y - 96,
            vy: -0.75,
            text: fighter.galactusChewFrames % 60 === 0 ? 'CHOMP!' : 'CRUNCH!',
            color: '#e879f9',
            life: 24,
            maxLife: 24,
          });
        }

        // Final spit-out!
        if (fighter.galactusChewFrames <= 0) {
          target.eatenByGalactusFrames = 0;
          target.x = fighter.x + fighter.facing * 26;
          target.y = Math.min(target.y, GROUND_Y - 10);
          ctx.applyGalactusChompTick(fighter, true);
          target.lockedByIndex = -1;
          fighter.lockedTargetIndex = -1;
          ctx.triggerScreenShake(9);
          ctx.playSound('slam');
          ctx.spawnRing({
            x: fighter.x + fighter.facing * 24,
            y: fighter.y - 54,
            radius: 8,
            maxRadius: 68,
            color: '#c084fc',
            lineWidth: 4,
            life: 16,
            maxLife: 16,
          });
          ctx.spawnParticles(
            createBurstParticles(
              fighter.x + fighter.facing * 24,
              fighter.y - 54,
              '#c084fc',
              20,
              2.2,
              6.2,
              0.12,
              'star',
              '#fde047'
            )
          );
          ctx.spawnFloatingText({
            x: fighter.x + fighter.facing * 28,
            y: fighter.y - 88,
            vy: -0.9,
            text: 'SPAT OUT!!',
            color: '#f0abfc',
            life: 36,
            maxLife: 36,
          });
          fighter.galactusScaleFrames = 0;
          return true;
        }
        return false;
      }

      // Phase 1: Grow into giant & lunge forward to chomp
      fighter.galactusScaleFrames = Math.max(fighter.galactusScaleFrames, 14);
      if (f === 4) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 92,
          vy: -0.6,
          text: 'GALACTUS MODE!',
          color: '#e879f9',
          life: 32,
          maxLife: 32,
        });
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 42,
          radius: 10,
          maxRadius: 72,
          color: '#a855f7',
          lineWidth: 4,
          life: 16,
          maxLife: 16,
        });
      }

      if (f >= 12 && f <= 26) {
        fighter.vx = fighter.facing * 6.0;
        if (!fighter.specialActionTriggered && target.state !== 'KO' && target.invulnerableFrames <= 0) {
          const dx = (target.x - fighter.x) * fighter.facing;
          const dy = Math.abs(target.y - fighter.y);
          if (dx >= -20 && dx <= 76 && dy <= 64) {
            // CAUGHT! Enter 2.5s chew state
            fighter.specialActionTriggered = true;
            fighter.lockedTargetIndex = target.playerIndex;
            target.lockedByIndex = fighter.playerIndex;
            fighter.vx = 0;
            fighter.galactusChewFrames = 150;
            fighter.galactusScaleFrames = 165;
            target.eatenByGalactusFrames = 156;
            target.x = fighter.x + fighter.facing * 10;
            target.y = fighter.y;
            target.vx = 0;
            target.vy = 0;
            ctx.playSound('slam');
            ctx.triggerScreenShake(7.5);
            ctx.spawnParticles(
              createBurstParticles(
                fighter.x + fighter.facing * 20,
                fighter.y - 56,
                '#e879f9',
                18,
                1.8,
                5.2,
                0.12,
                'star',
                '#ffffff'
              )
            );
            ctx.spawnFloatingText({
              x: fighter.x,
              y: fighter.y - 98,
              vy: -0.7,
              text: 'EATEN!!',
              color: '#fde047',
              life: 34,
              maxLife: 34,
            });
            return false;
          }
        }
      } else {
        fighter.vx *= 0.72;
      }

      if (f >= 34) {
        fighter.galactusScaleFrames = 0;
        fighter.galactusChewFrames = 0;
        fighter.lockedTargetIndex = -1;
        return true;
      }
      return false;
    }

    case 'FOOT_BITE_DEBILITATE': {
      // AMIT HAIMI ("Hummus"): lunges slightly forward to catch the opponent by the feet;
      // on catch, lifts them briefly, bites their feet for high damage, and applies a ~3.5s (210f)
      // debuff inflicting slowed movement speed and disabled jumping!
      const target = ctx.getOpponent(fighter);

      if (fighter.footBiteActiveFrames > 0) {
        fighter.vx = 0;
        fighter.footBiteActiveFrames--;

        if (target.state === 'KO') {
          target.footBiteLiftedFrames = 0;
          target.lockedByIndex = -1;
          fighter.lockedTargetIndex = -1;
          fighter.footBiteActiveFrames = 0;
          return true;
        }

        // Hold target lifted by the feet right in front of Amit Haimi
        target.footBiteLiftedFrames = Math.max(target.footBiteLiftedFrames, 4);
        target.x = fighter.x + fighter.facing * 22;
        target.y = Math.min(GROUND_Y - 16, fighter.y - 16);
        target.vx = 0;
        target.vy = 0;

        // Bite impact midway through lift!
        if (fighter.footBiteActiveFrames === 16) {
          ctx.applyFootBiteHit(fighter);
          target.footDebuffFrames = 210; // 3.5 seconds of Slow + No Jump!
          ctx.triggerScreenShake(8);
          ctx.spawnRing({
            x: target.x,
            y: target.y - 8,
            radius: 6,
            maxRadius: 52,
            color: '#f59e0b',
            lineWidth: 3.5,
            life: 16,
            maxLife: 16,
          });
          ctx.spawnParticles(
            createBurstParticles(target.x, target.y - 8, '#f59e0b', 20, 1.8, 5.4, 0.14, 'spark', '#fde68a')
          );
          ctx.spawnFloatingText({
            x: target.x,
            y: target.y - 68,
            vy: -0.8,
            text: 'FOOT BITTEN! NO JUMP!',
            color: '#fbbf24',
            life: 48,
            maxLife: 48,
          });
        }

        if (fighter.footBiteActiveFrames <= 0) {
          target.footBiteLiftedFrames = 0;
          target.lockedByIndex = -1;
          fighter.lockedTargetIndex = -1;
          if (target.health > 0) {
            target.vx = fighter.facing * 4.4;
            target.vy = -2.2;
          }
          return true;
        }
        return false;
      }

      // Lunge forward attempting to grab the opponent's feet
      if (f >= 4 && f <= 18) {
        fighter.vx = fighter.facing * 5.6;
        if (!fighter.specialActionTriggered && target.state !== 'KO' && target.invulnerableFrames <= 0) {
          const dx = (target.x - fighter.x) * fighter.facing;
          const dy = Math.abs(target.y - fighter.y);
          if (dx >= -14 && dx <= 62 && dy <= 52) {
            fighter.specialActionTriggered = true;
            fighter.lockedTargetIndex = target.playerIndex;
            target.lockedByIndex = fighter.playerIndex;
            fighter.vx = 0;
            fighter.footBiteActiveFrames = 36;
            target.footBiteLiftedFrames = 40;
            target.vx = 0;
            target.vy = 0;
            ctx.playSound('dash');
            ctx.spawnFloatingText({
              x: fighter.x + fighter.facing * 16,
              y: fighter.y - 66,
              vy: -0.7,
              text: 'ANKLE GRAB!',
              color: '#fde68a',
              life: 28,
              maxLife: 28,
            });
            return false;
          }
        }
      } else {
        fighter.vx *= 0.7;
      }

      return f >= 28;
    }

    case 'PAPA_LOUIE_PIZZA': {
      // TOMER LEVI ("Daddy"): calls Papa Louie ("CALLING PAPA LOUIE..."), spawning a spinning
      // 8-bit flying pizza that smoothly chases/steers toward the opponent for ~8s (480f)
      // with medium damage per hit and a per-target hit cooldown!
      if (f === 4) {
        ctx.playSound('special');
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 12,
          y: fighter.y - 42,
          radius: 4,
          maxRadius: 34,
          color: '#f97316',
          lineWidth: 2.5,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 72,
          vy: -0.6,
          text: 'CALLING PAPA LOUIE...',
          color: '#fbbf24',
          life: 48,
          maxLife: 48,
        });
      }

      if (f === 16 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 26,
          y: fighter.y - 46,
          vx: fighter.facing * 3.8,
          vy: -1.4,
          width: 28,
          height: 28,
          damage: Math.max(8, Math.round(sp.damage * fighter.specialDamageMultiplier)),
          knockbackX: 3.6,
          knockbackY: -2.0,
          color: '#f97316',
          effectStyle: 'pizza',
          behavior: 'homing_pizza',
          hitCooldown: 0,
          lifeFrames: 480, // 8.0 seconds!
          maxLifeFrames: 480,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(4.5);
        ctx.spawnParticles(
          createBurstParticles(
            fighter.x + fighter.facing * 26,
            fighter.y - 46,
            '#fbbf24',
            14,
            1.4,
            4.2,
            0.05,
            'star',
            '#ef4444'
          )
        );
      }
      return f >= 26;
    }

    case 'AI_PROMPT_BURST': {
      // AMITAI ("AI Master"): pulls out his phone and snaps a photo forward;
      // if opponent is within medium range, shows camera flash + "GENERATING AI..." timer
      // and deals undodgeable high damage after ~7 seconds (420f)!
      if (f === 12 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const target = ctx.getOpponent(fighter);
        const flashX = fighter.x + fighter.facing * 26;
        const flashY = fighter.y - 40;

        // Camera flash VFX regardless of hit
        ctx.playSound('projectile');
        ctx.spawnRing({
          x: flashX,
          y: flashY,
          radius: 4,
          maxRadius: 56,
          color: '#ffffff',
          lineWidth: 3.5,
          life: 12,
          maxLife: 12,
        });
        ctx.spawnParticles(
          createBurstParticles(flashX, flashY, '#22d3ee', 16, 1.8, 5.2, 0.02, 'spark', '#ffffff')
        );

        const dx = (target.x - fighter.x) * fighter.facing;
        const dy = Math.abs(target.y - fighter.y);
        if (target.state !== 'KO' && dx >= -20 && dx <= 235 && dy <= 95) {
          target.aiPromptFrames = 420; // 7.0 seconds!
          target.aiPromptDamage = Math.max(24, Math.round(sp.damage * fighter.specialDamageMultiplier));
          target.aiPromptCasterIndex = fighter.playerIndex;
          ctx.triggerScreenShake(5);
          ctx.spawnRing({
            x: target.x,
            y: target.y - 34,
            radius: 6,
            maxRadius: 48,
            color: '#22d3ee',
            lineWidth: 3,
            life: 16,
            maxLife: 16,
          });
          ctx.spawnFloatingText({
            x: target.x,
            y: target.y - 72,
            vy: -0.65,
            text: 'SNAP! GENERATING AI...',
            color: '#22d3ee',
            life: 52,
            maxLife: 52,
          });
        } else {
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 68,
            vy: -0.65,
            text: 'OUT OF FRAME!',
            color: '#94a3b8',
            life: 32,
            maxLife: 32,
          });
        }
      }
      return f >= 24;
    }

    case 'PING_PONG_SWARM_60': {
      // BARDUGO ("Bardugo 60"): swings his ping-pong paddle to launch 60 tiny, fast,
      // ricocheting ping-pong balls across the arena (5 rapid waves × 12 balls = 60)!
      const waveFrames = [10, 12, 14, 16, 18];
      const waveIdx = waveFrames.indexOf(f);
      if (waveIdx !== -1) {
        const ballsPerWave = 12;
        const dmg = Math.max(2, Math.round(sp.damage * fighter.specialDamageMultiplier));
        for (let k = 0; k < ballsPerWave; k++) {
          // Spread angles fan smoothly from -62 deg to +42 deg around forward direction (Host-authoritative RNG)
          const t = (k + Math.random() * 0.65) / ballsPerWave;
          const angleDeg = -64 + t * 106 + (Math.random() - 0.5) * 8;
          const rad = (angleDeg * Math.PI) / 180;
          const speed = 5.4 + Math.random() * 2.8;
          const vx = Math.cos(rad) * speed * fighter.facing;
          const vy = Math.sin(rad) * speed;
          ctx.spawnProjectile({
            id: ctx.nextProjectileId(),
            ownerIndex: fighter.playerIndex,
            x: fighter.x + fighter.facing * 20,
            y: fighter.y - 36 + (Math.random() - 0.5) * 10,
            vx,
            vy,
            width: 7,
            height: 7,
            damage: dmg,
            knockbackX: 1.2,
            knockbackY: -0.6,
            color: k % 2 === 0 ? '#fef08a' : '#ffffff',
            effectStyle: 'ping_pong',
            behavior: 'ping_pong',
            bouncesRemaining: 4,
            lifeFrames: 155 + Math.floor(Math.random() * 25),
            maxLifeFrames: 180,
            facing: vx >= 0 ? 1 : -1,
            isSpecial: false,
          });
        }
        if (waveIdx === 0) {
          ctx.playSound('projectile');
          ctx.triggerScreenShake(5.5);
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 70,
            vy: -0.75,
            text: '60x PING-PONG!',
            color: '#fef08a',
            life: 40,
            maxLife: 40,
          });
        } else if (waveIdx === 2 || waveIdx === 4) {
          ctx.playSound('dash');
        }
      }
      return f >= 26;
    }

    case 'PARROT_EGG_FLOCK': {
      // TUBI ("Tubi 60"): summons 3 pixel parrots from his shoulder that fly autonomously
      // across the upper arena for 7.5s (450f), periodically dropping egg projectiles!
      if (f === 10 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const eggDmg = Math.max(6, Math.round(sp.damage * fighter.specialDamageMultiplier));
        const parrotColors = ['#22c55e', '#ef4444', '#38bdf8'];
        for (let idx = 0; idx < 3; idx++) {
          const dir: 1 | -1 = idx === 1 ? -fighter.facing as (1 | -1) : fighter.facing;
          const speed = 2.6 + idx * 0.55;
          ctx.spawnProjectile({
            id: ctx.nextProjectileId(),
            ownerIndex: fighter.playerIndex,
            x: fighter.x + (idx - 1) * 14,
            y: fighter.y - 46 - idx * 6,
            vx: dir * speed,
            vy: -3.8 - idx * 0.4,
            width: 24,
            height: 18,
            damage: eggDmg,
            knockbackX: 2.8,
            knockbackY: -1.8,
            color: parrotColors[idx],
            effectStyle: 'parrot',
            behavior: 'parrot',
            dropCooldown: 30 + idx * 24,
            lifeFrames: 450, // 7.5 seconds!
            maxLifeFrames: 450,
            facing: dir,
            isSpecial: true,
          });
        }
        ctx.playSound('uppercut');
        ctx.triggerScreenShake(4.5);
        ctx.spawnParticles(
          createBurstParticles(fighter.x, fighter.y - 48, '#4ade80', 18, 1.4, 4.4, -0.02, 'star', '#fde047')
        );
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 72,
          vy: -0.7,
          text: 'PARROT FLOCK!',
          color: '#4ade80',
          life: 40,
          maxLife: 40,
        });
      }
      return f >= 24;
    }

    case 'LATHE_SPEAR_THRUST': {
      // SCOPE ("Scope The Third"): pulls out an 8-bit lathe machine and works on it for ~2.5s (150f)
      // with full invincibility (i-frames) and sparks/machining SFX, then clears i-frames immediately
      // and lunges forward thrusting a very long, sharp machined metal rod!
      if (f <= 150) {
        fighter.vx = 0;
        fighter.invulnerableFrames = Math.max(fighter.invulnerableFrames, 3);
        fighter.specialInvulnActive = true;
        fighter.latheWindupFrames = 151 - f;

        if (f === 6) {
          ctx.spawnFloatingText({
            x: fighter.x,
            y: fighter.y - 74,
            vy: -0.55,
            text: 'MACHINING ROD...',
            color: '#e2e8f0',
            life: 44,
            maxLife: 44,
          });
        }

        // Periodic sparks & machining SFX during lathe wind-up
        if (f % 8 === 0) {
          const sparkX = fighter.x + fighter.facing * 26;
          const sparkY = fighter.y - 26;
          ctx.spawnParticles(
            createBurstParticles(sparkX, sparkY, '#fbbf24', 4, 1.4, 3.8, 0.14, 'spark', '#ffffff')
          );
        }
        if (f % 26 === 0) {
          ctx.playSound('dash');
        }
        return false;
      }

      // Wind-up complete! Clear i-frames immediately and thrust the very long machined metal rod!
      if (f === 151) {
        fighter.invulnerableFrames = 0;
        fighter.specialInvulnActive = false;
        fighter.latheWindupFrames = 0;
        fighter.latheThrustFrames = 26;
        fighter.vx = fighter.facing * 5.2;
        ctx.playSound('slam');
        ctx.triggerScreenShake(7.5);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 26,
          y: fighter.y - 34,
          radius: 6,
          maxRadius: 54,
          color: '#e2e8f0',
          lineWidth: 3.5,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnFloatingText({
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - 72,
          vy: -0.85,
          text: 'SPEAR THRUST!!',
          color: '#f8fafc',
          life: 36,
          maxLife: 36,
        });
      } else {
        fighter.vx *= 0.82;
      }

      if (f >= 177) {
        fighter.latheThrustFrames = 0;
        fighter.specialInvulnActive = false;
        return true;
      }
      return false;
    }

    case 'JAMAICAN_DANCE_LOCK': {
      // CASPI ("Hamakpitz"): spawns an 8-bit Jamaican singer playing music for ~3.5s (210f)
      // and immediately applies an UNDODGEABLE 3.5s dance-lock debuff (opponents can move freely,
      // but cannot attack, grab, or use specials)!
      if (f === 8 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const enemies = ctx.getOpponents(fighter);
        const singerX = Math.max(STAGE_LEFT + 28, Math.min(STAGE_RIGHT - 28, fighter.x - fighter.facing * 32));
        ctx.spawnDeployable({
          id: ctx.nextProjectileId(),
          kind: 'jamaican_singer',
          ownerIndex: fighter.playerIndex,
          x: singerX,
          y: GROUND_Y,
          width: 34,
          height: 52,
          lifeFrames: 210, // 3.5 seconds!
          maxLifeFrames: 210,
          tickCooldown: 0,
        });

        // Direct UNDODGEABLE dance lock across living opposing-team fighters
        for (const target of enemies) {
          if (target.state === 'KO') continue;
          target.danceLockFrames = 210;
          if (
            target.state === 'LIGHT_ATTACK' ||
            target.state === 'HEAVY_ATTACK' ||
            target.state === 'COMBO_1' ||
            target.state === 'COMBO_2' ||
            target.state === 'COMBO_3' ||
            target.state === 'AIR_ATTACK' ||
            target.state === 'THROW'
          ) {
            target.setState(target.isGrounded ? 'IDLE' : 'JUMP');
          }
          ctx.spawnRing({
            x: target.x,
            y: target.y - 34,
            radius: 6,
            maxRadius: 56,
            color: '#facc15',
            lineWidth: 3.5,
            life: 16,
            maxLife: 16,
          });
          ctx.spawnParticles(
            createBurstParticles(target.x, target.y - 40, '#22c55e', 16, 1.4, 4.4, -0.04, 'note', '#facc15')
          );
          ctx.spawnFloatingText({
            x: target.x,
            y: target.y - 74,
            vy: -0.75,
            text: 'DANCE LOCK! 3.5s',
            color: '#fde047',
            life: 48,
            maxLife: 48,
          });
        }
        ctx.playSound('special');
        ctx.triggerScreenShake(4.5);
      }
      return f >= 20;
    }

    case 'FLAG_TERRITORY_HOUSE': {
      // NUNI ("The Right Winger"): plants an Israeli flag marking a medium knockback zone
      // and builds a persistent 8-bit house that heals Nuni on a 6s (360f) cooldown!
      if (f === 10 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const zoneCenterX = Math.max(STAGE_LEFT + 52, Math.min(STAGE_RIGHT - 52, fighter.x));
        const zoneRadius = 115;

        // Knock back opponent if inside the planted zone!
        ctx.applyFlagKnockback(fighter, zoneCenterX, zoneRadius);

        // Spawn persistent Israeli flag + healing house (only one active per Nuni, enforced by spawnDeployable)
        ctx.spawnDeployable({
          id: ctx.nextProjectileId(),
          kind: 'flag_house',
          ownerIndex: fighter.playerIndex,
          x: zoneCenterX,
          y: GROUND_Y,
          width: 110,
          height: 58,
          lifeFrames: 99999, // Persists for the rest of the round!
          maxLifeFrames: 99999,
          tickCooldown: 0, // Ready for first heal immediately (then 360f = 6s cooldown!)
        });

        ctx.playSound('slam');
        ctx.triggerScreenShake(6.5);
        ctx.spawnRing({
          x: zoneCenterX,
          y: GROUND_Y - 18,
          radius: 12,
          maxRadius: zoneRadius,
          color: '#3b82f6',
          lineWidth: 4,
          life: 20,
          maxLife: 20,
        });
        ctx.spawnParticles(
          createBurstParticles(zoneCenterX, GROUND_Y - 26, '#3b82f6', 20, 1.6, 5.2, 0.08, 'star', '#ffffff')
        );
        ctx.spawnFloatingText({
          x: zoneCenterX,
          y: GROUND_Y - 78,
          vy: -0.7,
          text: 'TERRITORY CLAIMED!',
          color: '#60a5fa',
          life: 44,
          maxLife: 44,
        });
      }
      return f >= 24;
    }

    case 'SCAR_DOG_RIDE': {
      // OLIVER ("Hamecarfer"): mounts his small blonde pixel dog "Scar" for 7.0s (420f)
      // of fast free-roam movement with ramming attacks!
      if (f === 8 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        fighter.scarRideFrames = 420; // 7.0 seconds!
        fighter.scarRamCooldownFrames = 0;
        ctx.playSound('dash');
        ctx.triggerScreenShake(4.5);
        ctx.spawnRing({
          x: fighter.x,
          y: fighter.y - 24,
          radius: 6,
          maxRadius: 48,
          color: '#fbbf24',
          lineWidth: 3.5,
          life: 14,
          maxLife: 14,
        });
        ctx.spawnParticles(
          createBurstParticles(fighter.x, fighter.y - 20, '#fbbf24', 18, 1.5, 4.8, 0.08, 'star', '#fef3c7')
        );
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 72,
          vy: -0.75,
          text: 'GO SCAR!! 7s',
          color: '#fde68a',
          life: 42,
          maxLife: 42,
        });
      }
      return f >= 16;
    }

    case 'YOGA_DRAGON_BEAM': {
      // VIENTE ("The Bullet"): strikes a serene yoga pose (f=1..22), then unleashes
      // a full-stage 8-bit flying dragon projectile for high damage & strong knockback!
      if (f === 4) {
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 72,
          vy: -0.55,
          text: 'NAMASTE...',
          color: '#2dd4bf',
          life: 24,
          maxLife: 24,
        });
      }
      if (f % 6 === 0 && f < 22) {
        ctx.spawnParticles(
          createBurstParticles(fighter.x, fighter.y - 34, '#2dd4bf', 5, 1.0, 2.8, -0.04, 'star', '#fde047')
        );
      }
      if (f === 22 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 32,
          y: fighter.y - 38,
          vx: fighter.facing * 8.2,
          vy: 0,
          width: 68,
          height: 30,
          damage: Math.max(24, Math.round(sp.damage * fighter.specialDamageMultiplier)),
          knockbackX: 8.8,
          knockbackY: -4.2,
          color: '#2dd4bf',
          effectStyle: 'yoga_dragon',
          behavior: 'yoga_dragon',
          lifeFrames: 140,
          maxLifeFrames: 140,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('projectile');
        ctx.triggerScreenShake(7);
        ctx.spawnRing({
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - 38,
          radius: 8,
          maxRadius: 58,
          color: '#2dd4bf',
          lineWidth: 4,
          life: 16,
          maxLife: 16,
        });
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 74,
          vy: -0.85,
          text: 'YOGA DRAGON!!',
          color: '#5eead4',
          life: 38,
          maxLife: 38,
        });
      }
      return f >= 32;
    }

    case 'CHISEL_MOG_BATTLE': {
      // WEXLER ("Mogger"): throws a small, thin, fast ricocheting pixel chisel;
      // if it connects, locks both fighters into a 3.0s MOG BATTLE for high damage!
      if (f === 10 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const speed = 8.8;
        const angleRad = (-14 * Math.PI) / 180;
        ctx.spawnProjectile({
          id: ctx.nextProjectileId(),
          ownerIndex: fighter.playerIndex,
          x: fighter.x + fighter.facing * 20,
          y: fighter.y - 38,
          vx: Math.cos(angleRad) * speed * fighter.facing,
          vy: Math.sin(angleRad) * speed,
          width: 12,
          height: 6,
          damage: Math.max(24, Math.round(sp.damage * fighter.specialDamageMultiplier)),
          knockbackX: 4.5,
          knockbackY: -2.4,
          color: '#67e8f9',
          effectStyle: 'chisel',
          behavior: 'chisel',
          bouncesRemaining: 5,
          lifeFrames: 210,
          maxLifeFrames: 210,
          facing: fighter.facing,
          isSpecial: true,
        });
        ctx.playSound('projectile');
        ctx.spawnFloatingText({
          x: fighter.x,
          y: fighter.y - 68,
          vy: -0.7,
          text: 'CHISEL THROW!',
          color: '#67e8f9',
          life: 32,
          maxLife: 32,
        });
      }
      return f >= 22;
    }

    case 'PODIUM_DEBATE': {
      // STOLLER ("The Voter"): spawns two 8-bit debate podiums and locks ONLY Stoller and the
      // nearest living opposing fighter facing each other for 5.0s (300f) of heated debate!
      if (f === 6 && !fighter.specialActionTriggered) {
        fighter.specialActionTriggered = true;
        const target = ctx.getOpponent(fighter);
        if (target.state !== 'KO') {
          const midX = Math.max(STAGE_LEFT + 90, Math.min(STAGE_RIGHT - 90, (fighter.x + target.x) / 2));
          const stollerLeft = fighter.x <= target.x;
          fighter.x = stollerLeft ? midX - 58 : midX + 58;
          target.x = stollerLeft ? midX + 58 : midX - 58;
          fighter.y = GROUND_Y;
          target.y = GROUND_Y;
          fighter.vx = 0;
          fighter.vy = 0;
          target.vx = 0;
          target.vy = 0;
          fighter.facing = stollerLeft ? 1 : -1;
          target.facing = stollerLeft ? -1 : 1;

          fighter.lockedTargetIndex = target.playerIndex;
          target.lockedByIndex = fighter.playerIndex;
          fighter.debateFrames = 300; // 5.0 seconds!
          fighter.debateWinner = true;
          target.debateFrames = 300;
          target.debateWinner = false;

          ctx.playSound('special');
          ctx.triggerScreenShake(5);
          ctx.spawnFloatingText({
            x: midX,
            y: GROUND_Y - 96,
            vy: -0.5,
            text: 'DEBATE TIME! 5s',
            color: '#f59e0b',
            life: 48,
            maxLife: 48,
          });
        }
      }
      return f >= 14;
    }
  }
}
