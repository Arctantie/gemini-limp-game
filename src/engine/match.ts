import { FighterAI } from './ai';
import { rectsOverlap, resolveFighterPushbox } from './combat';
import {
  FIXED_FPS,
  GROUND_Y,
  GUARD_BREAK_RECOVER_VALUE,
  GUARD_BREAK_STUN_FRAMES,
  GUARD_HOLD_DRAIN,
  GUARD_MAX,
  GUARD_REGEN_DELAY_FRAMES,
  GUARD_REGEN_RATE,
  ROUND_INTRO_FRAMES,
  ROUND_OVER_FRAMES,
  ROUND_TIME_SECONDS,
  ROUNDS_TO_WIN,
  SPECIAL_METER_COST,
  STAGE_LEFT,
  STAGE_RIGHT,
} from './constants';
import { Fighter } from './fighter';
import {
  activateSpecialMove,
  createBurstParticles,
  updateSpecialMove,
  type SpecialMoveContext,
} from './specialMoves';
import type {
  Afterimage,
  CalloutBanner,
  FighterConfig,
  FloatingText,
  ImpactRing,
  InputState,
  MatchMode,
  MatchPhase,
  Particle,
  Projectile,
  Shockwave,
  SlashArc,
  SuperFlash,
} from './types';

export interface SoundHooks {
  playLightAttack: () => void;
  playHeavyAttack: () => void;
  playHit: (heavy: boolean) => void;
  playBlock: () => void;
  playJump: () => void;
  playSpecial: (type: 'special' | 'slam' | 'dash' | 'projectile' | 'uppercut') => void;
  playRoundStart: () => void;
  playFight: () => void;
  playKo: () => void;
  playVictory: () => void;
}

export interface MatchCallbacks {
  onMatchOver?: (winnerIndex: 0 | 1 | null) => void;
}

export class MatchEngine {
  public readonly mode: MatchMode;
  public readonly fighters: [Fighter, Fighter];
  public readonly ai = new FighterAI();

  public phase: MatchPhase = 'ROUND_INTRO';
  public phaseFrames = 0;
  public roundNumber = 1;
  public roundWins: [number, number] = [0, 0];
  public timerFrames: number = ROUND_TIME_SECONDS * FIXED_FPS;

  public lastRoundWinner: 0 | 1 | null = null;
  public matchWinner: 0 | 1 | null = null;
  public roundEndReason: 'KO' | 'TIME' | 'DRAW' = 'KO';

  public hitStopFrames = 0;
  public screenShake = 0;
  public koSlowMoTick = 0;

  public projectiles: Projectile[] = [];
  public shockwaves: Shockwave[] = [];
  public particles: Particle[] = [];
  public rings: ImpactRing[] = [];
  public slashes: SlashArc[] = [];
  public afterimages: Afterimage[] = [];
  public floatingTexts: FloatingText[] = [];
  public callout: CalloutBanner | null = null;
  public superFlash: SuperFlash | null = null;

  private projectileCounter = 1;
  private readonly sound: SoundHooks;
  private readonly callbacks: MatchCallbacks;

  constructor(
    p1Config: FighterConfig,
    p2Config: FighterConfig,
    mode: MatchMode,
    sound: SoundHooks,
    callbacks: MatchCallbacks = {}
  ) {
    this.mode = mode;
    this.fighters = [new Fighter(0, p1Config), new Fighter(1, p2Config)];
    this.sound = sound;
    this.callbacks = callbacks;
    this.startRound(1);
  }

  public get timerSeconds(): number {
    return Math.ceil(this.timerFrames / FIXED_FPS);
  }

  public startRound(roundNum: number): void {
    this.roundNumber = roundNum;
    this.phase = 'ROUND_INTRO';
    this.phaseFrames = 0;
    this.timerFrames = ROUND_TIME_SECONDS * FIXED_FPS;
    this.hitStopFrames = 0;
    this.screenShake = 0;
    this.projectiles = [];
    this.shockwaves = [];
    this.particles = [];
    this.rings = [];
    this.slashes = [];
    this.afterimages = [];
    this.floatingTexts = [];
    this.callout = null;
    this.superFlash = null;
    this.fighters[0].resetForRound();
    this.fighters[1].resetForRound();
    this.ai.reset();
    this.sound.playRoundStart();
  }

  public step(p1Input: InputState, p2Input: InputState): void {
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - 0.55);
    }
    if (this.callout) {
      this.callout.framesRemaining--;
      if (this.callout.framesRemaining <= 0) this.callout = null;
    }
    if (this.superFlash) {
      this.superFlash.framesRemaining--;
      if (this.superFlash.framesRemaining <= 0) this.superFlash = null;
    }

    this.updateEffects();

    if (this.hitStopFrames > 0) {
      this.hitStopFrames--;
      return;
    }

    if (this.phase === 'ROUND_OVER' && this.roundEndReason === 'KO' && this.phaseFrames < 36) {
      this.koSlowMoTick++;
      if (this.koSlowMoTick % 2 === 1) {
        return;
      }
    }

    this.phaseFrames++;

    if (this.phase === 'ROUND_INTRO') {
      this.fighters[0].animTick++;
      this.fighters[1].animTick++;
      if (this.phaseFrames === 60) {
        this.sound.playFight();
      }
      if (this.phaseFrames >= ROUND_INTRO_FRAMES) {
        this.phase = 'FIGHTING';
        this.phaseFrames = 0;
      }
      return;
    }

    if (this.phase === 'ROUND_OVER') {
      this.fighters[0].tickTimersAndPhysics();
      this.fighters[1].tickTimersAndPhysics();
      if (this.phaseFrames >= ROUND_OVER_FRAMES) {
        if (this.roundWins[0] >= ROUNDS_TO_WIN || this.roundWins[1] >= ROUNDS_TO_WIN) {
          this.phase = 'MATCH_OVER';
          this.phaseFrames = 0;
          this.matchWinner = this.roundWins[0] > this.roundWins[1] ? 0 : 1;
          this.sound.playVictory();
          this.callbacks.onMatchOver?.(this.matchWinner);
        } else {
          this.startRound(this.roundNumber + 1);
        }
      }
      return;
    }

    if (this.phase === 'MATCH_OVER') {
      this.fighters[0].animTick++;
      this.fighters[1].animTick++;
      return;
    }

    // === FIGHTING PHASE ===
    if (this.timerFrames > 0) {
      this.timerFrames--;
    }

    const effectiveP2Input =
      this.mode === 'CPU'
        ? this.ai.computeInput(this.fighters[1], this.fighters[0], this.projectiles)
        : p2Input;

    const p1WasAir = !this.fighters[0].isGrounded;
    const p2WasAir = !this.fighters[1].isGrounded;

    this.updateFighterFsm(this.fighters[0], this.fighters[1], p1Input);
    this.updateFighterFsm(this.fighters[1], this.fighters[0], effectiveP2Input);

    this.fighters[0].tickTimersAndPhysics();
    this.fighters[1].tickTimersAndPhysics();

    // Landing dust puffs
    if (p1WasAir && this.fighters[0].isGrounded) this.spawnDust(this.fighters[0].x, GROUND_Y, 7);
    if (p2WasAir && this.fighters[1].isGrounded) this.spawnDust(this.fighters[1].x, GROUND_Y, 7);

    this.tickFighterStatuses(this.fighters[0]);
    this.tickFighterStatuses(this.fighters[1]);

    resolveFighterPushbox(this.fighters[0], this.fighters[1]);

    this.resolveMeleeHit(this.fighters[0], this.fighters[1]);
    this.resolveMeleeHit(this.fighters[1], this.fighters[0]);
    this.updateProjectiles();
    this.updateShockwaves();

    this.checkRoundEnd();
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 2,
        vx: (Math.random() - 0.5) * 2.2,
        vy: -0.4 - Math.random() * 1.1,
        size: 3 + Math.floor(Math.random() * 2),
        color: '#cbd5e1',
        life: 14 + Math.floor(Math.random() * 8),
        maxLife: 22,
        gravity: 0.04,
        shape: 'dust',
      });
    }
  }

  private getSpecialContext(): SpecialMoveContext {
    return {
      nextProjectileId: () => this.projectileCounter++,
      spawnProjectile: (p) => this.projectiles.push(p),
      spawnShockwave: (s) => this.shockwaves.push(s),
      spawnAfterimage: (a) => this.afterimages.push(a),
      spawnParticles: (list) => this.particles.push(...list),
      spawnRing: (r) => this.rings.push(r),
      spawnSlash: (s) => this.slashes.push(s),
      triggerSuperFlash: (fl) => {
        this.superFlash = fl;
      },
      spawnFloatingText: (ft) => this.floatingTexts.push(ft),
      triggerScreenShake: (amt) => {
        this.screenShake = Math.max(this.screenShake, amt);
      },
      showCallout: (banner) => {
        this.callout = banner;
      },
      playSound: (kind) => this.sound.playSpecial(kind),
    };
  }

  private tickFighterStatuses(fighter: Fighter): void {
    if (fighter.state === 'KO') return;

    // 0. Block Fatigue & Guard Break recovery
    if (fighter.guardBrokenFrames > 0) {
      fighter.guardBrokenFrames--;
      if (fighter.guardBrokenFrames === 0) {
        fighter.guardMeter = GUARD_BREAK_RECOVER_VALUE;
      }
    } else if (fighter.state === 'BLOCK') {
      fighter.guardMeter = Math.max(0, fighter.guardMeter - GUARD_HOLD_DRAIN);
      fighter.guardRegenDelay = GUARD_REGEN_DELAY_FRAMES;
      if (fighter.guardMeter <= 0) {
        this.triggerGuardBreak(fighter, -fighter.facing * 2.4);
      }
    } else {
      if (fighter.guardRegenDelay > 0) {
        fighter.guardRegenDelay--;
      } else if (fighter.guardMeter < GUARD_MAX) {
        fighter.guardMeter = Math.min(GUARD_MAX, fighter.guardMeter + GUARD_REGEN_RATE);
      }
    }

    // 1. Haitin's Brown Banana Power-Up (5s health regen + extra damage + fiery golden aura)
    if (fighter.bananaBuffFrames > 0) {
      fighter.bananaBuffFrames--;
      if (fighter.bananaBuffFrames % 30 === 0 && fighter.health < fighter.maxHealth) {
        const healAmt = Math.min(2, fighter.maxHealth - fighter.health);
        fighter.health += healAmt;
        this.floatingTexts.push({
          x: fighter.x + (Math.random() - 0.5) * 14,
          y: fighter.y - 56,
          vy: -0.7,
          text: `+${healAmt} HP`,
          color: '#7bf1a8',
          life: 24,
          maxLife: 24,
        });
        this.particles.push(
          ...createBurstParticles(fighter.x, fighter.y - 30, '#7bf1a8', 5, 0.7, 2.0, -0.05, 'plus', '#ffffff')
        );
      }
      if (fighter.bananaBuffFrames % 4 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 26,
          y: fighter.y - 4 - Math.random() * 48,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -1.2 - Math.random() * 0.9,
          size: 3,
          color: fighter.bananaBuffFrames % 8 === 0 ? '#ffd166' : '#f59e0b',
          life: 16,
          maxLife: 16,
          gravity: -0.03,
          shape: fighter.bananaBuffFrames % 12 === 0 ? 'star' : 'spark',
        });
      }
    }

    // 2. Dr. Milstein's Rx Medicine Damage-Over-Time
    if (fighter.poisonFrames > 0) {
      fighter.poisonFrames--;
      if (fighter.poisonFrames % 6 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 24,
          y: fighter.y - 12 - Math.random() * 40,
          vx: (Math.random() - 0.5) * 0.7,
          vy: -0.9 - Math.random() * 0.6,
          size: 3,
          color: fighter.poisonFrames % 12 === 0 ? '#2ec4b6' : '#a8ff78',
          life: 20,
          maxLife: 20,
          gravity: -0.015,
          shape: fighter.poisonFrames % 18 === 0 ? 'plus' : 'pill',
        });
      }
      if (fighter.poisonFrames % 45 === 0) {
        const dmg = fighter.poisonTickDamage;
        fighter.health = Math.max(0, fighter.health - dmg);
        fighter.hitFlashFrames = 5;
        this.sound.playHit(false);
        this.rings.push({
          x: fighter.x,
          y: fighter.y - 30,
          radius: 4,
          maxRadius: 28,
          color: '#2ec4b6',
          lineWidth: 2,
          life: 12,
          maxLife: 12,
        });
        this.floatingTexts.push({
          x: fighter.x,
          y: fighter.y - 56,
          vy: -0.8,
          text: `-${dmg} RX`,
          color: '#2ec4b6',
          life: 28,
          maxLife: 28,
        });
        if (fighter.health <= 0) {
          this.triggerKo(fighter, -fighter.facing * 3.5);
          return;
        }
      }
    }

    // 3. Filus's Card 21 Silence (golden rizz lock sparkles)
    if (fighter.silenceFrames > 0) {
      fighter.silenceFrames--;
      if (fighter.silenceFrames % 10 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 28,
          y: fighter.y - 24 - Math.random() * 38,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -0.5,
          size: 3,
          color: fighter.silenceFrames % 20 === 0 ? '#ffd166' : '#ff85b3',
          life: 18,
          maxLife: 18,
          gravity: 0,
          shape: fighter.silenceFrames % 20 === 0 ? 'star' : 'card',
        });
      }
    }

    // 4. Eitan's Gemini Vibecode Glitch (lag rubber-banding + neon code shards + RGB glitch)
    if (fighter.glitchFrames > 0) {
      fighter.glitchFrames--;
      if (fighter.glitchFrames % 4 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 30,
          y: fighter.y - 8 - Math.random() * 50,
          vx: (Math.random() - 0.5) * 1.8,
          vy: (Math.random() - 0.5) * 0.9,
          size: 3,
          color: fighter.glitchFrames % 8 === 0 ? '#38bdf8' : fighter.glitchFrames % 12 === 0 ? '#4ade80' : '#f472b6',
          life: 12,
          maxLife: 12,
          gravity: 0,
          shape: fighter.glitchFrames % 8 === 0 ? 'code' : 'square',
          text: fighter.glitchFrames % 16 === 0 ? '0' : '1',
        });
      }
      if (fighter.glitchFrames % 34 === 0) {
        // Leave a lag ghost where the fighter was before rubber-banding!
        this.afterimages.push({
          x: fighter.x,
          y: fighter.y,
          facing: fighter.facing,
          color: '#38bdf8',
          alpha: 0.9,
          state: fighter.state,
        });
        const pull = (fighter.glitchAnchorX - fighter.x) * 0.45;
        const jitter = (Math.random() > 0.5 ? 1 : -1) * 11;
        fighter.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, fighter.x + pull + jitter));
        fighter.vx *= 0.1;
        fighter.glitchAnchorX = fighter.x;

        const dmg = fighter.glitchTickDamage;
        fighter.health = Math.max(0, fighter.health - dmg);
        fighter.hitFlashFrames = 6;
        if (fighter.state === 'IDLE' || fighter.state === 'WALK') {
          fighter.hitstunFrames = 7;
          fighter.setState('HITSTUN');
        }
        this.rings.push({
          x: fighter.x,
          y: fighter.y - 30,
          radius: 4,
          maxRadius: 34,
          color: '#38bdf8',
          lineWidth: 2,
          life: 12,
          maxLife: 12,
        });
        this.screenShake = Math.max(this.screenShake, 3);
        this.sound.playHit(false);
        this.floatingTexts.push({
          x: fighter.x,
          y: fighter.y - 58,
          vy: -0.8,
          text: `LAG! -${dmg}`,
          color: '#38bdf8',
          life: 26,
          maxLife: 26,
        });
        if (fighter.health <= 0) {
          this.triggerKo(fighter, -fighter.facing * 3.8);
          return;
        }
      }
    }
  }

  private triggerKo(defender: Fighter, knockbackX: number): void {
    defender.setState('KO');
    defender.vx = knockbackX;
    defender.vy = -5.8;
    this.hitStopFrames = 16;
    this.screenShake = 13;
    this.sound.playKo();
    this.rings.push({
      x: defender.x,
      y: defender.y - 30,
      radius: 8,
      maxRadius: 110,
      color: '#ffb703',
      lineWidth: 5,
      life: 24,
      maxLife: 24,
    });
    this.rings.push({
      x: defender.x,
      y: defender.y - 30,
      radius: 4,
      maxRadius: 72,
      color: '#ff4d5a',
      lineWidth: 3,
      life: 18,
      maxLife: 18,
    });
    this.particles.push(
      ...createBurstParticles(defender.x, defender.y - 28, '#ffb703', 32, 2.2, 7.0, 0.16, 'star', '#ffffff')
    );
    this.particles.push(
      ...createBurstParticles(defender.x, defender.y - 28, '#ff4d5a', 18, 1.8, 5.8, 0.14, 'spark', '#ffe680')
    );
  }

  private triggerGuardBreak(defender: Fighter, knockbackX: number): void {
    defender.guardMeter = 0;
    defender.guardBrokenFrames = GUARD_BREAK_STUN_FRAMES;
    defender.hitstunFrames = 54;
    defender.hitFlashFrames = 10;
    defender.vx = knockbackX;
    defender.vy = -2.2;
    defender.setState('HITSTUN');
    this.hitStopFrames = Math.max(this.hitStopFrames, 8);
    this.screenShake = Math.max(this.screenShake, 8);
    this.sound.playHit(true);
    this.rings.push({
      x: defender.x,
      y: defender.y - 34,
      radius: 6,
      maxRadius: 68,
      color: '#ff4d5a',
      lineWidth: 4,
      life: 18,
      maxLife: 18,
    });
    this.rings.push({
      x: defender.x,
      y: defender.y - 34,
      radius: 4,
      maxRadius: 46,
      color: '#80edff',
      lineWidth: 2.5,
      life: 14,
      maxLife: 14,
    });
    this.particles.push(
      ...createBurstParticles(defender.x, defender.y - 34, '#80edff', 18, 2.0, 5.8, 0.14, 'spark', '#ff4d5a')
    );
    this.floatingTexts.push({
      x: defender.x,
      y: defender.y - 70,
      vy: -0.75,
      text: 'GUARD BREAK!',
      color: '#ff4d5a',
      life: 44,
      maxLife: 44,
    });
  }

  private updateFighterFsm(fighter: Fighter, opponent: Fighter, input: InputState): void {
    if (fighter.state === 'KO') return;

    if (
      fighter.isGrounded &&
      (fighter.state === 'IDLE' || fighter.state === 'WALK' || fighter.state === 'BLOCK')
    ) {
      if (Math.abs(opponent.x - fighter.x) > 4) {
        fighter.facing = opponent.x >= fighter.x ? 1 : -1;
      }
    }

    if (fighter.state === 'HITSTUN') {
      fighter.hitstunFrames--;
      if (fighter.hitstunFrames <= 0 && fighter.isGrounded) {
        fighter.setState('IDLE');
      }
      return;
    }

    if (fighter.state === 'LIGHT_ATTACK') {
      if (fighter.stateFrame === 4) {
        // Crisp Light Punch crescent slash arc + micro wind sparks
        this.slashes.push({
          x: fighter.x + fighter.facing * 6,
          y: fighter.y - 34,
          facing: fighter.facing,
          radius: 20,
          startAngle: -0.9,
          endAngle: 0.7,
          color: fighter.hasBananaBuff ? '#ffb703' : '#fff3b0',
          coreColor: '#ffffff',
          thickness: fighter.hasBananaBuff ? 5 : 3.5,
          life: 7,
          maxLife: 7,
        });
      }
      if (fighter.stateFrame >= 16) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'HEAVY_ATTACK') {
      if (fighter.stateFrame === 8) {
        // Wide blazing Heavy Kick arc + energy sparks!
        this.slashes.push({
          x: fighter.x + fighter.facing * 8,
          y: fighter.y - 26,
          facing: fighter.facing,
          radius: 30,
          startAngle: -1.15,
          endAngle: 0.95,
          color: fighter.hasBananaBuff ? '#ffb703' : fighter.config.palette.accent,
          coreColor: '#ffffff',
          thickness: 6,
          life: 10,
          maxLife: 10,
        });
        this.particles.push(
          ...createBurstParticles(
            fighter.x + fighter.facing * 20,
            fighter.y - 26,
            fighter.hasBananaBuff ? '#ffb703' : fighter.config.palette.accent,
            7,
            1.4,
            3.6,
            0.04,
            'spark'
          )
        );
      }
      if (fighter.stateFrame >= 28) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'SPECIAL') {
      const done = updateSpecialMove(fighter, this.getSpecialContext());
      if (done) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'BLOCK') {
      if (!input.block || !fighter.isGrounded || !fighter.canBlock) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      } else {
        fighter.vx *= 0.6;
        return;
      }
    }

    if (fighter.isSilenced) {
      if (input.lightPressed || input.heavyPressed || input.specialPressed) {
        this.sound.playBlock();
        this.floatingTexts.push({
          x: fighter.x,
          y: fighter.y - 62,
          vy: -0.6,
          text: '21 LOCKED!',
          color: '#ffd166',
          life: 20,
          maxLife: 20,
        });
      }
    } else {
      if (input.specialPressed && fighter.canUseSpecial(SPECIAL_METER_COST)) {
        if (Math.abs(opponent.x - fighter.x) > 2) {
          fighter.facing = opponent.x >= fighter.x ? 1 : -1;
        }
        activateSpecialMove(fighter, this.getSpecialContext());
        return;
      }

      if (input.heavyPressed) {
        fighter.setState('HEAVY_ATTACK');
        if (fighter.isGrounded) fighter.vx = fighter.facing * 1.4;
        this.sound.playHeavyAttack();
        return;
      }

      if (input.lightPressed) {
        fighter.setState('LIGHT_ATTACK');
        if (fighter.isGrounded) fighter.vx = fighter.facing * 0.9;
        this.sound.playLightAttack();
        return;
      }
    }

    if (input.block && fighter.isGrounded && fighter.canStartBlock) {
      fighter.setState('BLOCK');
      fighter.vx = 0;
      return;
    }

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (fighter.isGrounded) {
      if (input.jumpPressed) {
        fighter.vx = moveDir * fighter.moveSpeed * 1.05;
        fighter.startJump();
        this.spawnDust(fighter.x, GROUND_Y, 6);
        this.sound.playJump();
        return;
      }

      if (moveDir !== 0) {
        fighter.vx = moveDir * fighter.moveSpeed;
        if (fighter.state !== 'WALK') fighter.setState('WALK');
        if (fighter.animTick % 12 === 0) {
          this.spawnDust(fighter.x - moveDir * 6, GROUND_Y, 2);
        }
      } else {
        if (fighter.state !== 'IDLE') fighter.setState('IDLE');
      }
    } else {
      if (moveDir !== 0) {
        fighter.vx += moveDir * 0.18;
        const maxAir = fighter.moveSpeed * 1.15;
        fighter.vx = Math.max(-maxAir, Math.min(maxAir, fighter.vx));
      }
      if (fighter.state !== 'JUMP') fighter.setState('JUMP');
    }
  }

  private resolveMeleeHit(attacker: Fighter, defender: Fighter): void {
    if (defender.state === 'KO' || defender.invulnerableFrames > 0) return;

    const hitbox = attacker.getActiveMeleeHitbox();
    if (!hitbox) return;

    const hurtbox = defender.getHurtbox();
    if (!rectsOverlap(hitbox.rect, hurtbox)) return;

    attacker.attackHasConnected = true;
    const hitX =
      (Math.max(hitbox.rect.x, hurtbox.x) + Math.min(hitbox.rect.x + hitbox.rect.w, hurtbox.x + hurtbox.w)) / 2;
    const hitY =
      (Math.max(hitbox.rect.y, hurtbox.y) + Math.min(hitbox.rect.y + hitbox.rect.h, hurtbox.y + hurtbox.h)) / 2;

    this.applyDamage(attacker, defender, {
      damage: hitbox.damage,
      knockbackX: attacker.facing * hitbox.knockbackX,
      knockbackY: hitbox.knockbackY,
      hitstunFrames: hitbox.hitstunFrames,
      hitstopFrames: hitbox.hitstopFrames,
      screenShake: hitbox.screenShake,
      isHeavy: hitbox.isHeavy,
      isSpecial: hitbox.isSpecial,
      color: hitbox.color,
      hitX,
      hitY,
    });
  }

  private applyDamage(
    attacker: Fighter,
    defender: Fighter,
    hit: {
      damage: number;
      knockbackX: number;
      knockbackY: number;
      hitstunFrames: number;
      hitstopFrames: number;
      screenShake: number;
      isHeavy: boolean;
      isSpecial?: boolean;
      color: string;
      hitX: number;
      hitY: number;
    }
  ): boolean {
    const blocked = defender.state === 'BLOCK';

    if (blocked) {
      const chip = Math.max(1, Math.round(hit.damage * (hit.isSpecial ? 0.35 : 0.25)));
      const guardDrain = hit.isSpecial ? 36 : hit.isHeavy ? 26 : 14;
      defender.health = Math.max(0, defender.health - chip);
      defender.guardMeter = Math.max(0, defender.guardMeter - guardDrain);
      defender.guardRegenDelay = GUARD_REGEN_DELAY_FRAMES;
      defender.vx = hit.knockbackX * 0.45;
      defender.gainMeter(7);
      if (!hit.isSpecial) attacker.gainMeter(4);
      this.hitStopFrames = Math.max(this.hitStopFrames, 3);
      this.screenShake = Math.max(this.screenShake, 2.5);
      this.sound.playBlock();
      this.rings.push({
        x: hit.hitX,
        y: hit.hitY,
        radius: 4,
        maxRadius: 28,
        color: defender.guardMeter < 30 ? '#ff4d5a' : '#80edff',
        lineWidth: 2.5,
        life: 10,
        maxLife: 10,
      });
      this.particles.push(
        ...createBurstParticles(
          hit.hitX,
          hit.hitY,
          defender.guardMeter < 30 ? '#ffb703' : '#80edff',
          12,
          1.4,
          4.0,
          0.05,
          'spark'
        )
      );
      if (defender.guardMeter <= 0 && defender.health > 0) {
        this.triggerGuardBreak(defender, hit.knockbackX * 0.8);
      } else {
        this.floatingTexts.push({
          x: hit.hitX,
          y: hit.hitY - 8,
          vy: -0.7,
          text: 'BLOCK',
          color: '#90e0ef',
          life: 24,
          maxLife: 24,
        });
      }
    } else {
      defender.health = Math.max(0, defender.health - hit.damage);
      defender.vx = hit.knockbackX;
      defender.vy = hit.knockbackY;
      defender.hitFlashFrames = 8;
      defender.hitstunFrames = hit.hitstunFrames;
      defender.setState('HITSTUN');

      attacker.comboCount++;
      attacker.comboResetTimer = 75;
      if (!hit.isSpecial) {
        attacker.gainMeter(hit.isHeavy ? 14 : 9);
      }
      defender.gainMeter(hit.isHeavy ? 10 : 7);

      this.hitStopFrames = Math.max(this.hitStopFrames, hit.hitstopFrames);
      this.screenShake = Math.max(this.screenShake, hit.screenShake);
      this.sound.playHit(hit.isHeavy);

      // Juicy impact rings + directional sparks & starburst!
      this.rings.push({
        x: hit.hitX,
        y: hit.hitY,
        radius: 3,
        maxRadius: hit.isHeavy ? 42 : 24,
        color: hit.color,
        lineWidth: hit.isHeavy ? 3.5 : 2,
        life: hit.isHeavy ? 14 : 9,
        maxLife: hit.isHeavy ? 14 : 9,
      });
      if (hit.isHeavy) {
        this.rings.push({
          x: hit.hitX,
          y: hit.hitY,
          radius: 2,
          maxRadius: 26,
          color: '#ffffff',
          lineWidth: 2,
          life: 10,
          maxLife: 10,
        });
      }
      this.particles.push(
        ...createBurstParticles(
          hit.hitX,
          hit.hitY,
          hit.color,
          hit.isHeavy ? 20 : 12,
          1.8,
          hit.isHeavy ? 6.0 : 4.2,
          0.12,
          hit.isHeavy ? 'star' : 'spark'
        )
      );
      this.floatingTexts.push({
        x: hit.hitX,
        y: hit.hitY - 10,
        vy: -0.95,
        text: `-${hit.damage}`,
        color: hit.isHeavy ? '#ffb703' : '#ffffff',
        life: 28,
        maxLife: 28,
      });
    }

    if (defender.health <= 0) {
      this.triggerKo(defender, hit.knockbackX * 1.15);
    }

    return !blocked;
  }

  private updateProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.lifeFrames--;

      // Extravagant themed projectile trails!
      if (p.lifeFrames % 2 === 0) {
        if (p.effectStyle === 'medicine') {
          this.particles.push({
            x: p.x - p.facing * 8,
            y: p.y + Math.sin(p.lifeFrames * 0.45) * 8,
            vx: -p.vx * 0.15,
            vy: -0.4,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? '#2ec4b6' : '#a8ff78',
            life: 16,
            maxLife: 16,
            gravity: -0.01,
            shape: p.lifeFrames % 6 === 0 ? 'plus' : 'pill',
          });
        } else if (p.effectStyle === 'card21') {
          this.particles.push({
            x: p.x - p.facing * 8,
            y: p.y + (Math.random() - 0.5) * 14,
            vx: -p.vx * 0.18,
            vy: (Math.random() - 0.5) * 0.8,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? '#ffd166' : '#ff85b3',
            life: 16,
            maxLife: 16,
            gravity: 0.02,
            shape: p.lifeFrames % 6 === 0 ? 'card' : 'star',
          });
        } else if (p.effectStyle === 'gemini') {
          this.particles.push({
            x: p.x - p.facing * 10,
            y: p.y + (Math.random() - 0.5) * 16,
            vx: -p.vx * 0.2,
            vy: (Math.random() - 0.5) * 1.2,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? '#38bdf8' : '#c084fc',
            life: 14,
            maxLife: 14,
            gravity: 0,
            shape: p.lifeFrames % 4 === 0 ? 'code' : 'spark',
            text: p.lifeFrames % 8 === 0 ? '1' : '0',
          });
        } else {
          this.particles.push({
            x: p.x - p.facing * 6,
            y: p.y + (Math.random() - 0.5) * 8,
            vx: -p.vx * 0.2,
            vy: (Math.random() - 0.5) * 0.8,
            size: 3,
            color: p.color,
            life: 12,
            maxLife: 12,
            gravity: 0,
            shape: 'spark',
          });
        }
      }

      const target = this.fighters[p.ownerIndex === 0 ? 1 : 0];
      const owner = this.fighters[p.ownerIndex];
      const projRect = { x: p.x - p.width / 2, y: p.y - p.height / 2, w: p.width, h: p.height };

      if (target.state !== 'KO' && target.invulnerableFrames <= 0 && rectsOverlap(projRect, target.getHurtbox())) {
        const cleanHit = this.applyDamage(owner, target, {
          damage: p.damage,
          knockbackX: p.facing * p.knockbackX,
          knockbackY: p.knockbackY,
          hitstunFrames: 20,
          hitstopFrames: 7,
          screenShake: 7,
          isHeavy: true,
          isSpecial: true,
          color: p.color,
          hitX: p.x,
          hitY: p.y,
        });

        // Extravagant themed detonation burst on projectile hit!
        this.rings.push({
          x: p.x,
          y: p.y,
          radius: 8,
          maxRadius: 64,
          color: p.color,
          lineWidth: 3.5,
          life: 18,
          maxLife: 18,
        });

        if (p.statusEffect && target.health > 0) {
          const dur = cleanHit
            ? p.statusEffect.durationFrames
            : Math.round(p.statusEffect.durationFrames * 0.6);

          if (p.statusEffect.kind === 'POISON') {
            target.poisonFrames = dur;
            target.poisonTickDamage = p.statusEffect.tickDamage ?? 4;
            this.particles.push(...createBurstParticles(p.x, p.y, '#2ec4b6', 18, 1.5, 4.8, 0.04, 'plus', '#a8ff78'));
            this.floatingTexts.push({
              x: target.x,
              y: target.y - 64,
              vy: -0.7,
              text: 'PRESCRIBED!',
              color: '#2ec4b6',
              life: 38,
              maxLife: 38,
            });
          } else if (p.statusEffect.kind === 'SILENCE') {
            target.silenceFrames = dur;
            this.particles.push(...createBurstParticles(p.x, p.y, '#ffd166', 18, 1.8, 5.2, 0.05, 'card', '#ff85b3'));
            this.floatingTexts.push({
              x: target.x,
              y: target.y - 64,
              vy: -0.7,
              text: 'CARD 21! NO ATK!',
              color: '#ffd166',
              life: 42,
              maxLife: 42,
            });
          } else if (p.statusEffect.kind === 'GLITCH') {
            target.glitchFrames = dur;
            target.glitchAnchorX = target.x;
            target.glitchTickDamage = p.statusEffect.tickDamage ?? 4;
            this.particles.push(...createBurstParticles(p.x, p.y, '#38bdf8', 22, 1.8, 5.6, 0.02, 'code', '#c084fc'));
            this.floatingTexts.push({
              x: target.x,
              y: target.y - 64,
              vy: -0.7,
              text: 'GLITCHED!',
              color: '#38bdf8',
              life: 40,
              maxLife: 40,
            });
          }
        }

        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.lifeFrames <= 0 || p.x < STAGE_LEFT - 30 || p.x > STAGE_RIGHT + 30) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateShockwaves(): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.x += s.vx;
      s.life--;

      const target = this.fighters[s.ownerIndex === 0 ? 1 : 0];
      const owner = this.fighters[s.ownerIndex];
      const rect = { x: s.x - s.width / 2, y: s.y - s.height, w: s.width, h: s.height };

      if (
        !s.hitApplied &&
        target.state !== 'KO' &&
        target.invulnerableFrames <= 0 &&
        rectsOverlap(rect, target.getHurtbox())
      ) {
        s.hitApplied = true;
        this.applyDamage(owner, target, {
          damage: s.damage,
          knockbackX: Math.sign(s.vx) * 5.0,
          knockbackY: -4.2,
          hitstunFrames: 20,
          hitstopFrames: 5,
          screenShake: 5,
          isHeavy: true,
          isSpecial: true,
          color: s.color,
          hitX: s.x,
          hitY: s.y - 10,
        });
      }

      if (s.life <= 0 || s.x < STAGE_LEFT - 20 || s.x > STAGE_RIGHT + 20) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  private updateEffects(): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += pt.gravity;
      pt.life--;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life--;
      const t = 1 - r.life / r.maxLife;
      r.radius = r.maxRadius * (1 - Math.pow(1 - t, 3));
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life--;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= 0.085;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy;
      ft.life--;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private checkRoundEnd(): void {
    const p1 = this.fighters[0];
    const p2 = this.fighters[1];

    const p1Dead = p1.health <= 0;
    const p2Dead = p2.health <= 0;
    const timeUp = this.timerFrames <= 0;

    if (!p1Dead && !p2Dead && !timeUp) return;

    this.phase = 'ROUND_OVER';
    this.phaseFrames = 0;
    this.koSlowMoTick = 0;

    if (p1Dead && p2Dead) {
      this.roundEndReason = 'DRAW';
      this.lastRoundWinner = null;
      return;
    }

    if (p1Dead) {
      this.roundEndReason = 'KO';
      this.lastRoundWinner = 1;
      this.roundWins[1]++;
      return;
    }

    if (p2Dead) {
      this.roundEndReason = 'KO';
      this.lastRoundWinner = 0;
      this.roundWins[0]++;
      return;
    }

    const p1Pct = p1.health / p1.maxHealth;
    const p2Pct = p2.health / p2.maxHealth;
    this.roundEndReason = 'TIME';
    if (Math.abs(p1Pct - p2Pct) < 0.001) {
      this.lastRoundWinner = null;
      this.roundEndReason = 'DRAW';
    } else if (p1Pct > p2Pct) {
      this.lastRoundWinner = 0;
      this.roundWins[0]++;
    } else {
      this.lastRoundWinner = 1;
      this.roundWins[1]++;
    }
  }
}
