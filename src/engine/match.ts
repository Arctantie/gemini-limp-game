import { FighterAI } from './ai';
import { rectsOverlap, resolveFighterPushbox } from './combat';
import {
  FIXED_FPS,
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
  InputState,
  MatchMode,
  MatchPhase,
  Particle,
  Projectile,
  Shockwave,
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
  public afterimages: Afterimage[] = [];
  public floatingTexts: FloatingText[] = [];
  public callout: CalloutBanner | null = null;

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
    this.afterimages = [];
    this.floatingTexts = [];
    this.callout = null;
    this.fighters[0].resetForRound();
    this.fighters[1].resetForRound();
    this.ai.reset();
    this.sound.playRoundStart();
  }

  public step(p1Input: InputState, p2Input: InputState): void {
    // Decay screen shake and visual timers every frame
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - 0.55);
    }
    if (this.callout) {
      this.callout.framesRemaining--;
      if (this.callout.framesRemaining <= 0) this.callout = null;
    }

    this.updateEffects();

    // Hit-stop freezes combat logic briefly for arcade impact
    if (this.hitStopFrames > 0) {
      this.hitStopFrames--;
      return;
    }

    // Brief dramatic slow-mo right after a KO
    if (this.phase === 'ROUND_OVER' && this.roundEndReason === 'KO' && this.phaseFrames < 36) {
      this.koSlowMoTick++;
      if (this.koSlowMoTick % 2 === 1) {
        return;
      }
    }

    this.phaseFrames++;

    if (this.phase === 'ROUND_INTRO') {
      // Allow subtle idle animation during round intro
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

    this.updateFighterFsm(this.fighters[0], this.fighters[1], p1Input);
    this.updateFighterFsm(this.fighters[1], this.fighters[0], effectiveP2Input);

    this.fighters[0].tickTimersAndPhysics();
    this.fighters[1].tickTimersAndPhysics();

    resolveFighterPushbox(this.fighters[0], this.fighters[1]);

    // Resolve melee attacks, projectiles, and shockwaves
    this.resolveMeleeHit(this.fighters[0], this.fighters[1]);
    this.resolveMeleeHit(this.fighters[1], this.fighters[0]);
    this.updateProjectiles();
    this.updateShockwaves();

    // Check KO or time-over win conditions
    this.checkRoundEnd();
  }

  private getSpecialContext(): SpecialMoveContext {
    return {
      nextProjectileId: () => this.projectileCounter++,
      spawnProjectile: (p) => this.projectiles.push(p),
      spawnShockwave: (s) => this.shockwaves.push(s),
      spawnAfterimage: (a) => this.afterimages.push(a),
      spawnParticles: (list) => this.particles.push(...list),
      triggerScreenShake: (amt) => {
        this.screenShake = Math.max(this.screenShake, amt);
      },
      showCallout: (banner) => {
        this.callout = banner;
      },
      playSound: (kind) => this.sound.playSpecial(kind),
    };
  }

  private updateFighterFsm(fighter: Fighter, opponent: Fighter, input: InputState): void {
    if (fighter.state === 'KO') return;

    // Auto-face opponent whenever grounded and neutral
    if (
      fighter.isGrounded &&
      (fighter.state === 'IDLE' || fighter.state === 'WALK' || fighter.state === 'BLOCK')
    ) {
      if (Math.abs(opponent.x - fighter.x) > 4) {
        fighter.facing = opponent.x >= fighter.x ? 1 : -1;
      }
    }

    // Handle active HITSTUN
    if (fighter.state === 'HITSTUN') {
      fighter.hitstunFrames--;
      if (fighter.hitstunFrames <= 0 && fighter.isGrounded) {
        fighter.setState('IDLE');
      }
      return;
    }

    // Handle active LIGHT_ATTACK
    if (fighter.state === 'LIGHT_ATTACK') {
      if (fighter.stateFrame >= 16) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    // Handle active HEAVY_ATTACK
    if (fighter.state === 'HEAVY_ATTACK') {
      if (fighter.stateFrame >= 28) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    // Handle active SPECIAL
    if (fighter.state === 'SPECIAL') {
      const done = updateSpecialMove(fighter, this.getSpecialContext());
      if (done) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    // Handle BLOCK state
    if (fighter.state === 'BLOCK') {
      if (!input.block || !fighter.isGrounded) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      } else {
        fighter.vx *= 0.6;
        return;
      }
    }

    // From IDLE, WALK, or JUMP -> check Special, Attacks, Block, Jump, Movement
    if (input.specialPressed && fighter.canUseSpecial(SPECIAL_METER_COST)) {
      // Face opponent immediately on special activation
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

    if (input.block && fighter.isGrounded) {
      fighter.setState('BLOCK');
      fighter.vx = 0;
      return;
    }

    // Horizontal movement
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (fighter.isGrounded) {
      if (input.jumpPressed) {
        fighter.vx = moveDir * fighter.moveSpeed * 1.05;
        fighter.startJump();
        this.sound.playJump();
        return;
      }

      if (moveDir !== 0) {
        fighter.vx = moveDir * fighter.moveSpeed;
        if (fighter.state !== 'WALK') fighter.setState('WALK');
      } else {
        if (fighter.state !== 'IDLE') fighter.setState('IDLE');
      }
    } else {
      // Air control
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
    const hitX = (Math.max(hitbox.rect.x, hurtbox.x) + Math.min(hitbox.rect.x + hitbox.rect.w, hurtbox.x + hurtbox.w)) / 2;
    const hitY = (Math.max(hitbox.rect.y, hurtbox.y) + Math.min(hitbox.rect.y + hitbox.rect.h, hurtbox.y + hurtbox.h)) / 2;

    this.applyDamage(attacker, defender, {
      damage: hitbox.damage,
      knockbackX: attacker.facing * hitbox.knockbackX,
      knockbackY: hitbox.knockbackY,
      hitstunFrames: hitbox.hitstunFrames,
      hitstopFrames: hitbox.hitstopFrames,
      screenShake: hitbox.screenShake,
      isHeavy: hitbox.isHeavy,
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
      color: string;
      hitX: number;
      hitY: number;
    }
  ): void {
    const blocked = defender.state === 'BLOCK';

    if (blocked) {
      const chip = Math.max(1, Math.round(hit.damage * 0.25));
      defender.health = Math.max(0, defender.health - chip);
      defender.vx = hit.knockbackX * 0.45;
      defender.gainMeter(8);
      attacker.gainMeter(5);
      this.hitStopFrames = Math.max(this.hitStopFrames, 3);
      this.screenShake = Math.max(this.screenShake, 2);
      this.sound.playBlock();
      this.particles.push(...createBurstParticles(hit.hitX, hit.hitY, '#80edff', 9, 1.0, 3.2, 0.05));
      this.floatingTexts.push({
        x: hit.hitX,
        y: hit.hitY - 8,
        vy: -0.7,
        text: 'BLOCK',
        color: '#90e0ef',
        life: 24,
        maxLife: 24,
      });
    } else {
      defender.health = Math.max(0, defender.health - hit.damage);
      defender.vx = hit.knockbackX;
      defender.vy = hit.knockbackY;
      defender.hitFlashFrames = 8;
      defender.hitstunFrames = hit.hitstunFrames;
      defender.setState('HITSTUN');

      attacker.comboCount++;
      attacker.comboResetTimer = 75;
      attacker.gainMeter(hit.isHeavy ? 15 : 10);
      defender.gainMeter(hit.isHeavy ? 11 : 7);

      this.hitStopFrames = Math.max(this.hitStopFrames, hit.hitstopFrames);
      this.screenShake = Math.max(this.screenShake, hit.screenShake);
      this.sound.playHit(hit.isHeavy);
      this.particles.push(
        ...createBurstParticles(hit.hitX, hit.hitY, hit.color, hit.isHeavy ? 16 : 10, 1.5, 4.8, 0.14)
      );
      this.floatingTexts.push({
        x: hit.hitX,
        y: hit.hitY - 10,
        vy: -0.9,
        text: `-${hit.damage}`,
        color: hit.isHeavy ? '#ffb703' : '#ffffff',
        life: 28,
        maxLife: 28,
      });
    }

    if (defender.health <= 0) {
      defender.setState('KO');
      defender.vx = hit.knockbackX * 1.15;
      defender.vy = -5.6;
      this.hitStopFrames = 14;
      this.screenShake = 11;
      this.sound.playKo();
      this.particles.push(...createBurstParticles(defender.x, defender.y - 28, '#ffb703', 28, 2.0, 6.2, 0.16));
    }
  }

  private updateProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.lifeFrames--;

      if (p.lifeFrames % 2 === 0) {
        this.particles.push({
          x: p.x - p.facing * 6,
          y: p.y + (Math.random() - 0.5) * 6,
          vx: -p.vx * 0.2,
          vy: (Math.random() - 0.5) * 0.8,
          size: 2,
          color: p.color,
          life: 10,
          maxLife: 10,
          gravity: 0,
        });
      }

      const target = this.fighters[p.ownerIndex === 0 ? 1 : 0];
      const owner = this.fighters[p.ownerIndex];
      const projRect = { x: p.x - p.width / 2, y: p.y - p.height / 2, w: p.width, h: p.height };

      if (target.state !== 'KO' && target.invulnerableFrames <= 0 && rectsOverlap(projRect, target.getHurtbox())) {
        this.applyDamage(owner, target, {
          damage: p.damage,
          knockbackX: p.facing * p.knockbackX,
          knockbackY: p.knockbackY,
          hitstunFrames: 20,
          hitstopFrames: 6,
          screenShake: 5,
          isHeavy: true,
          color: p.color,
          hitX: p.x,
          hitY: p.y,
        });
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

    // Time over -> higher health percentage wins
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
