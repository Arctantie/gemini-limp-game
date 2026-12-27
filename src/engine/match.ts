import { FighterAI } from './ai';
import { rectsOverlap, resolveFighterPushbox } from './combat';
import {
  DASH_COOLDOWN_FRAMES,
  DASH_DURATION_FRAMES,
  DASH_IFRAMES,
  DASH_SPEED,
  FIXED_FPS,
  GROUND_Y,
  GUARD_BREAK_RECOVER_VALUE,
  GUARD_BREAK_STUN_FRAMES,
  GUARD_HOLD_DRAIN,
  GUARD_MAX,
  GUARD_REGEN_DELAY_FRAMES,
  GUARD_REGEN_RATE,
  LOW_GRAVITY_MULTIPLIER,
  PARRY_ATTACKER_STAGGER_FRAMES,
  PARRY_FLASH_FRAMES,
  RIVAL_INTRO_BEAT_FRAMES,
  ROUND_INTRO_FRAMES,
  ROUND_OVER_FRAMES,
  ROUND_TIME_SECONDS,
  ROUNDS_TO_WIN,
  SPECIAL_METER_COST,
  SPECIAL_METER_MAX,
  STAGE_LEFT,
  STAGE_RIGHT,
  SUDDEN_DEATH_MAX_INSET,
  SUDDEN_DEATH_SECONDS,
  SUDDEN_DEATH_WALL_SPEED,
  THROW_DURATION_FRAMES,
  THROW_RANGE,
  THROWN_DURATION_FRAMES,
} from './constants';
import { DropManager } from './drops';
import { Fighter } from './fighter';
import {
  activateSpecialMove,
  createBurstParticles,
  updateSpecialMove,
  type SpecialMoveContext,
} from './specialMoves';
import { computePlayerBadges, createEmptyPlayerStats, recordMatchStreak } from './stats';
import type {
  Afterimage,
  CalloutBanner,
  FighterConfig,
  FloatingText,
  ImpactRing,
  InputState,
  MatchConfig,
  MatchMode,
  MatchPhase,
  MatchSummary,
  Particle,
  PlayerMatchStats,
  Projectile,
  RivalIntroState,
  Shockwave,
  SlashArc,
  SuperFlash,
} from './types';
import { resolveRivalIntro } from '../fighters/roster';
import { StageHazardManager } from '../stages/hazards';
import { getStageConfig, type StageConfig } from '../stages/stages';

export interface SoundHooks {
  playLightAttack: () => void;
  playHeavyAttack: () => void;
  playHit: (heavy: boolean) => void;
  playBlock: () => void;
  playParry: () => void;
  playDash: () => void;
  playThrow: () => void;
  playPickup: () => void;
  playSuddenDeath: () => void;
  playHazardWarn: () => void;
  playHazardHit: () => void;
  playDialogueBlip: (speakerIndex: 0 | 1) => void;
  playJump: () => void;
  playSpecial: (type: 'special' | 'slam' | 'dash' | 'projectile' | 'uppercut') => void;
  playRoundStart: () => void;
  playFight: () => void;
  playKo: () => void;
  playVictory: () => void;
}

export interface MatchCallbacks {
  onMatchOver?: (summary: MatchSummary) => void;
}

export class MatchEngine {
  public readonly config: MatchConfig;
  public readonly stageConfig: StageConfig;
  public readonly mode: MatchMode;
  public readonly fighters: [Fighter, Fighter];
  public readonly ai = new FighterAI();
  public readonly hazardManager: StageHazardManager;
  public readonly dropManager = new DropManager();

  public phase: MatchPhase = 'RIVAL_INTRO';
  public phaseFrames = 0;
  public roundNumber = 1;
  public roundWins: [number, number] = [0, 0];
  public timerFrames: number = ROUND_TIME_SECONDS * FIXED_FPS;

  public rivalIntro: RivalIntroState | null = null;
  public suddenDeathActive = false;
  public suddenDeathWallInset = 0;
  private wallBurnCooldown: [number, number] = [0, 0];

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
  /** Map-wide rainstorm timer for Evyatar's Stinky Rain */
  public rainFrames = 0;
  /** Blinding whiteout timer for Wajchberg's Canadian Flashbang */
  public flashbangFrames = 0;

  public readonly stats: [PlayerMatchStats, PlayerMatchStats] = [
    createEmptyPlayerStats(),
    createEmptyPlayerStats(),
  ];
  /** Tracks worst HP deficit percentage faced by each player in the current round (for Comeback King badge) */
  private roundMaxDeficit: [number, number] = [0, 0];

  private projectileCounter = 1;
  private readonly sound: SoundHooks;
  private readonly callbacks: MatchCallbacks;

  constructor(
    p1Config: FighterConfig,
    p2Config: FighterConfig,
    matchConfig: MatchConfig,
    sound: SoundHooks,
    callbacks: MatchCallbacks = {}
  ) {
    this.config = matchConfig;
    this.stageConfig = getStageConfig(matchConfig.stageId);
    this.mode = matchConfig.mode;
    this.fighters = [new Fighter(0, p1Config), new Fighter(1, p2Config)];
    this.hazardManager = new StageHazardManager(
      matchConfig.stageId,
      matchConfig.houseRules.stageHazardsOff
    );
    this.sound = sound;
    this.callbacks = callbacks;

    // Initialize Round 1 with two-beat turn-based Pre-Match Intro Dialogue
    this.prepareRoundEntities(1);
    const lines = resolveRivalIntro(p1Config, p2Config);
    this.phase = 'RIVAL_INTRO';
    this.phaseFrames = 0;
    this.rivalIntro = {
      lines,
      speakerIndex: 0,
      beatFrames: 0,
      beatDurationFrames: RIVAL_INTRO_BEAT_FRAMES,
      revealedChars: 0,
    };
  }

  public get timerSeconds(): number {
    return Math.ceil(this.timerFrames / FIXED_FPS);
  }

  public get activeStageLeft(): number {
    return STAGE_LEFT + this.suddenDeathWallInset;
  }

  public get activeStageRight(): number {
    return STAGE_RIGHT - this.suddenDeathWallInset;
  }

  /**
   * Advances the pre-match intro cleanly:
   * - Beat 1 (P1 speaking) -> Beat 2 (P2 responds)
   * - Beat 2 (P2 speaking) -> ROUND 1 — FIGHT!
   */
  public advanceRivalIntro(): void {
    if (this.phase !== 'RIVAL_INTRO' || !this.rivalIntro) return;
    if (this.rivalIntro.speakerIndex === 0) {
      this.rivalIntro.speakerIndex = 1;
      this.rivalIntro.beatFrames = 0;
      this.rivalIntro.revealedChars = 0;
      this.sound.playDialogueBlip(1);
    } else {
      this.skipRivalIntro();
    }
  }

  /** Immediately skips any remaining intro dialogue straight into Round 1. */
  public skipRivalIntro(): void {
    if (this.phase !== 'RIVAL_INTRO') return;
    this.rivalIntro = null;
    this.beginRoundIntro();
  }

  private prepareRoundEntities(roundNum: number): void {
    this.roundNumber = roundNum;
    this.timerFrames = ROUND_TIME_SECONDS * FIXED_FPS;
    this.hitStopFrames = 0;
    this.screenShake = 0;
    this.suddenDeathActive = false;
    this.suddenDeathWallInset = 0;
    this.wallBurnCooldown = [0, 0];
    this.roundMaxDeficit = [0, 0];
    this.projectiles = [];
    this.shockwaves = [];
    this.particles = [];
    this.rings = [];
    this.slashes = [];
    this.afterimages = [];
    this.floatingTexts = [];
    this.callout = null;
    this.superFlash = null;
    this.rainFrames = 0;
    this.flashbangFrames = 0;
    this.fighters[0].resetForRound(
      this.config.houseRules.oneHpSuddenDeath,
      this.config.houseRules.infiniteMeter
    );
    this.fighters[1].resetForRound(
      this.config.houseRules.oneHpSuddenDeath,
      this.config.houseRules.infiniteMeter
    );
    this.hazardManager.resetForRound();
    this.dropManager.resetForRound();
    this.ai.reset();
  }

  private beginRoundIntro(): void {
    this.phase = 'ROUND_INTRO';
    this.phaseFrames = 0;
    this.sound.playRoundStart();
  }

  public startRound(roundNum: number): void {
    this.prepareRoundEntities(roundNum);
    this.beginRoundIntro();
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

    // === PRE-MATCH TWO-BEAT RIVAL INTRO ===
    if (this.phase === 'RIVAL_INTRO') {
      this.fighters[0].animTick++;
      this.fighters[1].animTick++;
      if (this.rivalIntro) {
        const intro = this.rivalIntro;
        intro.beatFrames++;
        const fullLine = intro.lines[intro.speakerIndex];
        const prevChars = intro.revealedChars;
        const targetChars = Math.min(fullLine.length, Math.floor(intro.beatFrames * 0.72));
        intro.revealedChars = targetChars;

        // Soft retro chiptune speech blips while typing non-space characters
        if (targetChars > prevChars && targetChars <= fullLine.length) {
          const ch = fullLine[targetChars - 1];
          if (ch && ch !== ' ' && targetChars % 3 === 1) {
            this.sound.playDialogueBlip(intro.speakerIndex);
          }
        }

        const allowAdvance = intro.beatFrames > 14 && (p1Input.anyPressed || p2Input.anyPressed);
        if (allowAdvance || intro.beatFrames >= intro.beatDurationFrames) {
          this.advanceRivalIntro();
        }
      } else {
        this.beginRoundIntro();
      }
      return;
    }

    // === ROUND INTRO ===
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

    // === ROUND OVER ===
    if (this.phase === 'ROUND_OVER') {
      const grav = this.config.houseRules.lowGravity ? LOW_GRAVITY_MULTIPLIER : 1.0;
      const platforms = this.stageConfig.platforms;
      this.fighters[0].tickTimersAndPhysics(
        grav,
        false,
        this.activeStageLeft,
        this.activeStageRight,
        false,
        platforms
      );
      this.fighters[1].tickTimersAndPhysics(
        grav,
        false,
        this.activeStageLeft,
        this.activeStageRight,
        false,
        platforms
      );
      if (this.phaseFrames >= ROUND_OVER_FRAMES) {
        if (this.roundWins[0] >= ROUNDS_TO_WIN || this.roundWins[1] >= ROUNDS_TO_WIN) {
          this.phase = 'MATCH_OVER';
          this.phaseFrames = 0;
          this.matchWinner = this.roundWins[0] > this.roundWins[1] ? 0 : 1;
          this.sound.playVictory();

          const totalKOs = this.stats[0].kos + this.stats[1].kos;
          const winStreaks = recordMatchStreak(this.matchWinner, totalKOs);
          const summary: MatchSummary = {
            winnerIndex: this.matchWinner,
            roundWins: [...this.roundWins] as [number, number],
            stats: [{ ...this.stats[0] }, { ...this.stats[1] }],
            badges: [
              computePlayerBadges(this.stats[0], this.matchWinner === 0),
              computePlayerBadges(this.stats[1], this.matchWinner === 1),
            ],
            winStreaks,
          };
          this.callbacks.onMatchOver?.(summary);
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

    // === ACTIVE FIGHTING PHASE ===
    if (this.timerFrames > 0) {
      this.timerFrames--;
    }

    // Trigger Sudden Death during final 10 seconds!
    if (!this.suddenDeathActive && this.timerSeconds <= SUDDEN_DEATH_SECONDS) {
      this.activateSuddenDeath();
    }

    // Advance closing Sudden Death hazard walls
    if (this.suddenDeathActive) {
      this.suddenDeathWallInset = Math.min(
        SUDDEN_DEATH_MAX_INSET,
        this.suddenDeathWallInset + SUDDEN_DEATH_WALL_SPEED
      );
      for (let i = 0; i < 2; i++) {
        if (this.wallBurnCooldown[i] > 0) this.wallBurnCooldown[i]--;
      }
    }

    // Update contextual throw range flags (used by mobile UI for Grab pill)
    const distBetween = Math.abs(this.fighters[0].x - this.fighters[1].x);
    const sameLevel = Math.abs(this.fighters[0].y - this.fighters[1].y) <= 28;
    const closeAndGrounded =
      distBetween <= THROW_RANGE &&
      sameLevel &&
      this.fighters[0].isGrounded &&
      this.fighters[1].isGrounded &&
      this.fighters[0].state !== 'KO' &&
      this.fighters[1].state !== 'KO';
    this.fighters[0].inThrowRange = closeAndGrounded && !this.fighters[0].isSilenced;
    this.fighters[1].inThrowRange = closeAndGrounded && !this.fighters[1].isSilenced;

    // Track per-frame activity & comeback HP deficits
    this.stats[0].totalActiveFrames++;
    this.stats[1].totalActiveFrames++;
    const p1Pct = this.fighters[0].health / Math.max(1, this.fighters[0].maxHealth);
    const p2Pct = this.fighters[1].health / Math.max(1, this.fighters[1].maxHealth);
    this.roundMaxDeficit[0] = Math.max(this.roundMaxDeficit[0], p2Pct - p1Pct);
    this.roundMaxDeficit[1] = Math.max(this.roundMaxDeficit[1], p1Pct - p2Pct);

    const platforms = this.stageConfig.platforms;

    const effectiveP2Input =
      this.mode === 'CPU'
        ? this.ai.computeInput(
            this.fighters[1],
            this.fighters[0],
            this.projectiles,
            this.suddenDeathActive,
            platforms
          )
        : p2Input;

    const p1WasAir = !this.fighters[0].isGrounded;
    const p2WasAir = !this.fighters[1].isGrounded;

    this.updateFighterFsm(this.fighters[0], this.fighters[1], p1Input);
    this.updateFighterFsm(this.fighters[1], this.fighters[0], effectiveP2Input);

    const gravMult = this.config.houseRules.lowGravity ? LOW_GRAVITY_MULTIPLIER : 1.0;
    const infMeter = this.config.houseRules.infiniteMeter;

    this.fighters[0].tickTimersAndPhysics(
      gravMult,
      this.hazardManager.isLowFrictionAt(this.fighters[0].x),
      this.activeStageLeft,
      this.activeStageRight,
      infMeter,
      platforms
    );
    this.fighters[1].tickTimersAndPhysics(
      gravMult,
      this.hazardManager.isLowFrictionAt(this.fighters[1].x),
      this.activeStageLeft,
      this.activeStageRight,
      infMeter,
      platforms
    );

    // Check Sudden Death closing wall burn/bounce
    if (this.suddenDeathActive) {
      this.checkSuddenDeathWalls(this.fighters[0]);
      this.checkSuddenDeathWalls(this.fighters[1]);
    }

    if (p1WasAir && this.fighters[0].isGrounded) this.spawnDust(this.fighters[0].x, this.fighters[0].y, 7);
    if (p2WasAir && this.fighters[1].isGrounded) this.spawnDust(this.fighters[1].x, this.fighters[1].y, 7);

    this.tickFighterStatuses(this.fighters[0]);
    this.tickFighterStatuses(this.fighters[1]);

    // Step Mid-Round Supply Drops & Stage Hazards
    this.dropManager.step(
      this.activeStageLeft,
      this.activeStageRight,
      () => this.sound.playHazardWarn(),
      platforms
    );
    this.resolveDrops();

    this.hazardManager.step(() => this.sound.playHazardWarn());
    this.resolveStageHazards();

    resolveFighterPushbox(this.fighters[0], this.fighters[1]);

    this.resolveMeleeHit(this.fighters[0], this.fighters[1]);
    this.resolveMeleeHit(this.fighters[1], this.fighters[0]);
    this.updateProjectiles();
    this.updateShockwaves();

    this.checkRoundEnd();
  }

  private activateSuddenDeath(): void {
    this.suddenDeathActive = true;
    this.sound.playSuddenDeath();
    this.screenShake = Math.max(this.screenShake, 7);
    for (const f of this.fighters) {
      if (f.state === 'BLOCK') {
        f.setState('IDLE');
      }
    }
  }

  private checkSuddenDeathWalls(fighter: Fighter): void {
    if (fighter.state === 'KO' || this.suddenDeathWallInset < 4) return;
    const idx = fighter.playerIndex;
    if (this.wallBurnCooldown[idx] > 0) return;

    const hitLeft = fighter.x <= this.activeStageLeft + 1;
    const hitRight = fighter.x >= this.activeStageRight - 1;
    if (!hitLeft && !hitRight) return;

    this.wallBurnCooldown[idx] = 28;
    const pushDir = hitLeft ? 1 : -1;
    fighter.vx = pushDir * 5.2;
    fighter.vy = -2.6;
    fighter.health = Math.max(0, fighter.health - 6);
    fighter.hitFlashFrames = 6;
    this.sound.playHazardHit();
    this.screenShake = Math.max(this.screenShake, 4);
    this.particles.push(
      ...createBurstParticles(fighter.x, fighter.y - 30, '#ff4d5a', 12, 1.5, 4.4, 0.08, 'spark', '#ffb703')
    );
    this.floatingTexts.push({
      x: fighter.x,
      y: fighter.y - 58,
      vy: -0.8,
      text: 'WALL BURN! -6',
      color: '#ff4d5a',
      life: 26,
      maxLife: 26,
    });
    if (fighter.health <= 0) {
      this.triggerKo(fighter, pushDir * 4.5, idx === 0 ? 1 : 0);
    }
  }

  private resolveDrops(): void {
    const drops = this.dropManager.drops;
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      const rect = this.dropManager.getDropRect(drop);
      if (!rect) continue;

      if (drop.phase === 'CRATE') {
        let claimedBy: Fighter | null = null;
        for (const f of this.fighters) {
          if (f.state === 'KO') continue;
          const melee = f.getActiveMeleeHitbox();
          if (rectsOverlap(rect, f.getHurtbox()) || (melee && rectsOverlap(rect, melee.rect))) {
            claimedBy = f;
            break;
          }
        }
        if (claimedBy) {
          this.particles.push(
            ...createBurstParticles(drop.x, drop.y - 12, '#d99b26', 14, 1.4, 4.4, 0.16, 'square', '#fff3b0')
          );
          this.rings.push({
            x: drop.x,
            y: drop.y - 12,
            radius: 4,
            maxRadius: 34,
            color: '#ffd166',
            lineWidth: 2.5,
            life: 12,
            maxLife: 12,
          });

          if (drop.kind === 'TRAP') {
            // Breaking/touching a Trap Crate deploys a live slippery oil/banana puddle!
            drop.phase = 'TRAP_ACTIVE';
            drop.timerFrames = 420; // 7s slippery zone
            drop.maxTimerFrames = 420;
            this.sound.playHazardWarn();
            this.floatingTexts.push({
              x: drop.x,
              y: drop.y - 34,
              vy: -0.7,
              text: 'SLIP TRAP!',
              color: '#facc15',
              life: 32,
              maxLife: 32,
            });
          } else {
            this.applyDropPickup(claimedBy, drop.kind);
            drops.splice(i, 1);
          }
        }
      } else if (drop.phase === 'TRAP_ACTIVE') {
        for (const f of this.fighters) {
          if (f.state === 'KO' || f.invulnerableFrames > 0 || !f.isGrounded) continue;
          if (rectsOverlap(rect, f.getHurtbox())) {
            f.hitstunFrames = 24;
            f.hitFlashFrames = 6;
            f.vx = f.facing * 4.2;
            f.vy = -3.4;
            f.setState('HITSTUN');
            this.sound.playHazardHit();
            this.particles.push(
              ...createBurstParticles(f.x, f.y - 6, '#facc15', 14, 1.4, 4.2, 0.14, 'star', '#ffffff')
            );
            this.floatingTexts.push({
              x: f.x,
              y: f.y - 58,
              vy: -0.8,
              text: 'SLIPPED!',
              color: '#facc15',
              life: 30,
              maxLife: 30,
            });
            drops.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private applyDropPickup(fighter: Fighter, kind: 'HEAL' | 'FULL_METER' | 'SPEED_BOOST'): void {
    this.sound.playPickup();
    if (kind === 'HEAL') {
      if (this.config.houseRules.oneHpSuddenDeath) {
        fighter.guardMeter = GUARD_MAX;
        fighter.gainMeter(25);
        this.floatingTexts.push({
          x: fighter.x,
          y: fighter.y - 60,
          vy: -0.8,
          text: 'SHIELD + SP!',
          color: '#7bf1a8',
          life: 32,
          maxLife: 32,
        });
      } else {
        const heal = Math.min(28, fighter.maxHealth - fighter.health);
        fighter.health = Math.min(fighter.maxHealth, fighter.health + 28);
        this.particles.push(
          ...createBurstParticles(fighter.x, fighter.y - 30, '#7bf1a8', 14, 1.2, 4.0, -0.04, 'plus', '#ffffff')
        );
        this.floatingTexts.push({
          x: fighter.x,
          y: fighter.y - 60,
          vy: -0.8,
          text: heal > 0 ? `+${heal} HP!` : 'MAX HP!',
          color: '#7bf1a8',
          life: 34,
          maxLife: 34,
        });
      }
    } else if (kind === 'FULL_METER') {
      fighter.specialMeter = SPECIAL_METER_MAX;
      fighter.specialCooldownMs = 0;
      this.particles.push(
        ...createBurstParticles(fighter.x, fighter.y - 32, '#ffd166', 18, 1.6, 5.0, 0.03, 'star', '#ffffff')
      );
      this.floatingTexts.push({
        x: fighter.x,
        y: fighter.y - 60,
        vy: -0.8,
        text: 'MAX SUPER!',
        color: '#ffd166',
        life: 36,
        maxLife: 36,
      });
    } else if (kind === 'SPEED_BOOST') {
      fighter.speedBoostFrames = 360; // 6.0s
      this.particles.push(
        ...createBurstParticles(fighter.x, fighter.y - 30, '#38bdf8', 16, 1.5, 4.8, 0.02, 'spark', '#ffffff')
      );
      this.floatingTexts.push({
        x: fighter.x,
        y: fighter.y - 60,
        vy: -0.8,
        text: 'SPEED BOOST!',
        color: '#38bdf8',
        life: 34,
        maxLife: 34,
      });
    }
  }

  private resolveStageHazards(): void {
    if (this.hazardManager.disabled) return;

    for (const fighter of this.fighters) {
      if (fighter.state === 'KO' || fighter.invulnerableFrames > 0) continue;

      const hit = this.hazardManager.evaluateHitForFighter(
        fighter.playerIndex,
        fighter.getHurtbox(),
        rectsOverlap
      );
      if (!hit) continue;

      // Bounded non-lethal chip damage (never kills cleanly by itself)
      const dmg = Math.min(hit.damage, Math.max(0, fighter.health - 1));
      if (dmg > 0) {
        fighter.health -= dmg;
      }
      fighter.vx = hit.knockbackX;
      fighter.vy = hit.knockbackY;
      fighter.hitFlashFrames = 6;
      if (hit.stunFrames > 0) {
        fighter.hitstunFrames = hit.stunFrames;
        fighter.setState('HITSTUN');
      }
      this.screenShake = Math.max(this.screenShake, 4.5);
      this.sound.playHazardHit();
      this.rings.push({
        x: fighter.x,
        y: fighter.y - 32,
        radius: 4,
        maxRadius: 34,
        color: hit.color,
        lineWidth: 2.5,
        life: 12,
        maxLife: 12,
      });
      this.particles.push(
        ...createBurstParticles(fighter.x, fighter.y - 30, hit.color, 14, 1.4, 4.6, 0.1, 'spark')
      );
      this.floatingTexts.push({
        x: fighter.x,
        y: fighter.y - 62,
        vy: -0.8,
        text: dmg > 0 ? `${hit.label} -${dmg}` : hit.label,
        color: hit.color,
        life: 30,
        maxLife: 30,
      });
    }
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
      triggerStinkyRain: (caster) => this.executeStinkyRain(caster),
      triggerFlashbang: (caster) => this.executeCanadianFlashbang(caster),
    };
  }

  private executeStinkyRain(caster: Fighter): void {
    const target = this.fighters[caster.playerIndex === 0 ? 1 : 0];
    this.rainFrames = 240; // 4.0s map-wide rain!
    caster.stinkFrames = 240;
    this.sound.playSpecial('slam');
    this.screenShake = Math.max(this.screenShake, 7);

    if (target.state === 'KO' || target.invulnerableFrames > 0) return;

    const outcome = this.applyDamage(caster, target, {
      damage: caster.config.specialMove.damage || 8,
      knockbackX: caster.facing * 2.4,
      knockbackY: -1.4,
      hitstunFrames: 12,
      hitstopFrames: 5,
      screenShake: 6,
      isHeavy: false,
      isSpecial: true,
      isMelee: false,
      color: '#84cc16',
      hitX: target.x,
      hitY: target.y - 34,
    });

    // Unless parried, Evyatar's rain stink hypnotizes the enemy to turn around and run away!
    if (outcome === 'HIT' && target.health > 0) {
      target.fleeFrames = 210; // 3.5 seconds forced flee!
      this.particles.push(...createBurstParticles(target.x, target.y - 40, '#84cc16', 18, 1.4, 4.4, -0.02, 'dust', '#38bdf8'));
      this.floatingTexts.push({
        x: target.x,
        y: target.y - 68,
        vy: -0.75,
        text: 'STINKY! RUN AWAY!',
        color: '#bef264',
        life: 46,
        maxLife: 46,
      });
    }
  }

  private executeCanadianFlashbang(caster: Fighter): void {
    const target = this.fighters[caster.playerIndex === 0 ? 1 : 0];
    this.flashbangFrames = 210; // 3.5s blinding Canadian whiteout!
    caster.whiteGlowFrames = 210;
    this.sound.playParry();
    this.sound.playSpecial('uppercut');
    this.screenShake = Math.max(this.screenShake, 9);

    if (target.state === 'KO' || target.invulnerableFrames > 0) return;

    const outcome = this.applyDamage(caster, target, {
      damage: caster.config.specialMove.damage || 10,
      knockbackX: caster.facing * 3.5,
      knockbackY: -2.0,
      hitstunFrames: 16,
      hitstopFrames: 6,
      screenShake: 8,
      isHeavy: true,
      isSpecial: true,
      isMelee: false,
      color: '#ffffff',
      hitX: target.x,
      hitY: target.y - 34,
    });

    if (outcome === 'HIT' && target.health > 0) {
      target.blindFrames = 210; // 3.5s blinded!
      this.floatingTexts.push({
        x: target.x,
        y: target.y - 68,
        vy: -0.75,
        text: 'FLASHBANGED!',
        color: '#ffffff',
        life: 46,
        maxLife: 46,
      });
    }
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
      this.stats[fighter.playerIndex].blockFrames++;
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

    // Speed Boost aura trail
    if (fighter.speedBoostFrames > 0 && fighter.animTick % 5 === 0) {
      this.afterimages.push({
        x: fighter.x,
        y: fighter.y,
        facing: fighter.facing,
        color: '#38bdf8',
        alpha: 0.55,
        state: fighter.state,
      });
    }

    // 1. Haitin's Brown Banana Power-Up (5s health regen + extra damage)
    if (fighter.bananaBuffFrames > 0) {
      fighter.bananaBuffFrames--;
      if (
        !this.config.houseRules.oneHpSuddenDeath &&
        fighter.bananaBuffFrames % 25 === 0 &&
        fighter.health < fighter.maxHealth
      ) {
        const healAmt = Math.min(3, fighter.maxHealth - fighter.health);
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

    // 2. Dr. Milstein's Rx Medicine DoT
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
        const oppIdx = fighter.playerIndex === 0 ? 1 : 0;
        this.stats[oppIdx].damageDealt += dmg;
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
          this.triggerKo(fighter, -fighter.facing * 3.5, oppIdx);
          return;
        }
      }
    }

    // 3. Filus's Card 21 Silence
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

    // 4. Eitan's Gemini Vibecode Glitch
    if (fighter.glitchFrames > 0) {
      fighter.glitchFrames--;
      if (fighter.glitchFrames % 4 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 30,
          y: fighter.y - 8 - Math.random() * 50,
          vx: (Math.random() - 0.5) * 1.8,
          vy: (Math.random() - 0.5) * 0.9,
          size: 3,
          color:
            fighter.glitchFrames % 8 === 0
              ? '#38bdf8'
              : fighter.glitchFrames % 12 === 0
                ? '#4ade80'
                : '#f472b6',
          life: 12,
          maxLife: 12,
          gravity: 0,
          shape: fighter.glitchFrames % 8 === 0 ? 'code' : 'square',
          text: fighter.glitchFrames % 16 === 0 ? '0' : '1',
        });
      }
      if (fighter.glitchFrames % 34 === 0) {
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
        fighter.x = Math.max(
          this.activeStageLeft,
          Math.min(this.activeStageRight, fighter.x + pull + jitter)
        );
        fighter.vx *= 0.1;
        fighter.glitchAnchorX = fighter.x;

        const dmg = fighter.glitchTickDamage;
        fighter.health = Math.max(0, fighter.health - dmg);
        const oppIdx = fighter.playerIndex === 0 ? 1 : 0;
        this.stats[oppIdx].damageDealt += dmg;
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
          this.triggerKo(fighter, -fighter.facing * 3.8, oppIdx);
          return;
        }
      }
    }

    // 5. Shaked's Gorilla Mode (5.5s Hulk-Ape form: 1.5x damage + shield-piercing melee!)
    if (fighter.gorillaModeFrames > 0) {
      fighter.gorillaModeFrames--;
      if (fighter.gorillaModeFrames % 5 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 34,
          y: fighter.y - 6 - Math.random() * 54,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -1.4 - Math.random() * 0.9,
          size: 3.5,
          color: fighter.gorillaModeFrames % 10 === 0 ? '#22c55e' : '#facc15',
          life: 16,
          maxLife: 16,
          gravity: -0.02,
          shape: fighter.gorillaModeFrames % 15 === 0 ? 'star' : 'spark',
        });
      }
    }

    // 6. Shahar Mizrahi's Epilepsy Attack Freeze (capped at 2.0s complete immobilization!)
    if (fighter.freezeFrames > 0) {
      fighter.freezeFrames--;
      if (fighter.freezeFrames % 6 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 28,
          y: fighter.y - 10 - Math.random() * 48,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -0.6 - Math.random() * 0.8,
          size: 3,
          color: fighter.freezeFrames % 12 === 0 ? '#e879f9' : '#38bdf8',
          life: 16,
          maxLife: 16,
          gravity: 0,
          shape: fighter.freezeFrames % 18 === 0 ? 'star' : 'spark',
        });
      }
      if (fighter.freezeFrames === 0 && fighter.state === 'HITSTUN') {
        fighter.hitstunFrames = 0;
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
    }

    // 7. Evyatar's Stinky Rain smell & enemy hypnosis flee
    if (fighter.stinkFrames > 0) {
      fighter.stinkFrames--;
      if (fighter.stinkFrames % 8 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 24,
          y: fighter.y - 24 - Math.random() * 28,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -0.9 - Math.random() * 0.5,
          size: 3.5,
          color: '#84cc16',
          life: 18,
          maxLife: 18,
          gravity: -0.02,
          shape: 'dust',
        });
      }
    }
    if (fighter.fleeFrames > 0) {
      fighter.fleeFrames--;
    }

    // 8. Wajchberg's Canadian Flashbang blindness & pure-white glow
    if (fighter.blindFrames > 0) {
      fighter.blindFrames--;
    }
    if (fighter.whiteGlowFrames > 0) {
      fighter.whiteGlowFrames--;
    }
  }

  private triggerKo(defender: Fighter, knockbackX: number, attackerIndex?: 0 | 1): void {
    defender.setState('KO');
    defender.vx = knockbackX;
    defender.vy = -5.8;
    if (attackerIndex !== undefined) {
      this.stats[attackerIndex].kos++;
    }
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

  private triggerParry(defender: Fighter, attacker: Fighter | null, hitX: number, hitY: number): void {
    defender.setState('PARRY_FLASH');
    defender.parryFlashFrames = PARRY_FLASH_FRAMES;
    defender.invulnerableFrames = PARRY_FLASH_FRAMES + 2;
    defender.gainMeter(22);
    defender.guardMeter = Math.min(GUARD_MAX, defender.guardMeter + 18);
    this.stats[defender.playerIndex].parries++;

    if (attacker && attacker.state !== 'KO') {
      attacker.hitstunFrames = PARRY_ATTACKER_STAGGER_FRAMES;
      attacker.vx = -attacker.facing * 3.4;
      attacker.setState('HITSTUN');
    }

    this.hitStopFrames = Math.max(this.hitStopFrames, 7);
    this.screenShake = Math.max(this.screenShake, 4.5);
    this.sound.playParry();

    this.rings.push({
      x: hitX,
      y: hitY,
      radius: 4,
      maxRadius: 56,
      color: '#ffffff',
      lineWidth: 4,
      life: 14,
      maxLife: 14,
    });
    this.rings.push({
      x: hitX,
      y: hitY,
      radius: 2,
      maxRadius: 38,
      color: '#ffe680',
      lineWidth: 2.5,
      life: 12,
      maxLife: 12,
    });
    this.particles.push(
      ...createBurstParticles(hitX, hitY, '#ffe680', 22, 1.8, 5.6, 0.04, 'star', '#ffffff')
    );
    this.floatingTexts.push({
      x: defender.x,
      y: defender.y - 68,
      vy: -0.85,
      text: 'PARRY!',
      color: '#ffe680',
      life: 36,
      maxLife: 36,
    });
  }

  private executeThrow(attacker: Fighter, defender: Fighter): void {
    const wasBlocking = defender.state === 'BLOCK';
    attacker.facing = defender.x >= attacker.x ? 1 : -1;
    attacker.setState('THROW');
    attacker.vx = 0;

    defender.setState('THROWN');
    defender.hitstunFrames = THROWN_DURATION_FRAMES;
    defender.hitFlashFrames = 8;
    defender.vx = attacker.facing * 7.2;
    defender.vy = -5.2;

    const dmg = Math.max(10, Math.round(14 * attacker.powerMultiplier));
    defender.health = Math.max(0, defender.health - dmg);
    attacker.gainMeter(10);
    defender.gainMeter(8);
    this.stats[attacker.playerIndex].damageDealt += dmg;
    this.stats[attacker.playerIndex].throwsLanded++;

    this.hitStopFrames = 7;
    this.screenShake = 6.5;
    this.sound.playThrow();

    const cx = (attacker.x + defender.x) / 2;
    const cy = attacker.y - 34;
    this.rings.push({
      x: cx,
      y: cy,
      radius: 6,
      maxRadius: 48,
      color: '#fb923c',
      lineWidth: 3.5,
      life: 14,
      maxLife: 14,
    });
    this.particles.push(
      ...createBurstParticles(cx, cy, '#fb923c', 16, 1.8, 5.4, 0.12, 'star', '#ffffff')
    );
    this.floatingTexts.push({
      x: defender.x,
      y: defender.y - 62,
      vy: -0.85,
      text: wasBlocking ? `GUARD THROW! -${dmg}` : `THROWN! -${dmg}`,
      color: '#fb923c',
      life: 36,
      maxLife: 36,
    });

    if (defender.health <= 0) {
      this.triggerKo(defender, attacker.facing * 7.6, attacker.playerIndex);
    }
  }

  private updateFighterFsm(fighter: Fighter, opponent: Fighter, input: InputState): void {
    if (fighter.state === 'KO') return;

    // Completely frozen during Shahar Mizrahi's Epilepsy Attack (4.0s immobilization!)
    if (fighter.isFrozen) {
      fighter.vx *= 0.65;
      if (fighter.state !== 'HITSTUN') {
        fighter.setState('HITSTUN');
      }
      return;
    }

    // Hypnotized to turn around and sprint AWAY from Evyatar during Stinky Rain!
    if (fighter.isFleeing && fighter.state !== 'HITSTUN' && fighter.state !== 'THROWN') {
      const awayDir: 1 | -1 = fighter.x >= opponent.x ? 1 : -1;
      fighter.facing = awayDir;
      fighter.vx = awayDir * fighter.moveSpeed * 1.12;
      if (fighter.isGrounded) {
        if (fighter.state !== 'WALK') fighter.setState('WALK');
        if (fighter.animTick % 10 === 0) {
          this.spawnDust(fighter.x - awayDir * 6, GROUND_Y, 2);
        }
      }
      return;
    }

    if (
      fighter.isGrounded &&
      (fighter.state === 'IDLE' || fighter.state === 'WALK' || fighter.state === 'BLOCK')
    ) {
      if (Math.abs(opponent.x - fighter.x) > 4) {
        fighter.facing = opponent.x >= fighter.x ? 1 : -1;
      }
    }

    // === PARRY FLASH ===
    if (fighter.state === 'PARRY_FLASH') {
      fighter.vx *= 0.65;
      if (fighter.stateFrame >= PARRY_FLASH_FRAMES) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    // === THROW / THROWN ===
    if (fighter.state === 'THROW') {
      const dur = fighter.attackHasConnected ? THROW_DURATION_FRAMES : 15;
      if (fighter.stateFrame >= dur) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'THROWN') {
      if (fighter.stateFrame >= THROWN_DURATION_FRAMES && fighter.isGrounded) {
        fighter.setState('IDLE');
      }
      return;
    }

    // === DODGE DASH / ROLL (with i-frames + afterimage trail!) ===
    if (fighter.state === 'DASH') {
      fighter.vx = fighter.dashDir * DASH_SPEED;
      if (fighter.isGrounded) fighter.vy = 0;
      if (fighter.stateFrame % 2 === 0) {
        this.afterimages.push({
          x: fighter.x,
          y: fighter.y,
          facing: fighter.facing,
          color: fighter.config.palette.accent,
          alpha: 0.8,
          state: 'DASH',
        });
      }
      if (fighter.stateFrame >= DASH_DURATION_FRAMES) {
        fighter.vx *= 0.45;
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'HITSTUN') {
      fighter.hitstunFrames--;
      if (fighter.hitstunFrames <= 0 && fighter.isGrounded) {
        fighter.setState('IDLE');
      }
      return;
    }

    // === 3-HIT LIGHT AUTO-COMBO ===
    if (fighter.state === 'COMBO_1' || fighter.state === 'LIGHT_ATTACK') {
      if (fighter.stateFrame === 4) {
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
      if (!fighter.isSilenced && input.lightPressed && fighter.stateFrame >= 4 && fighter.stateFrame <= 14) {
        fighter.comboBuffered = true;
      }
      if (fighter.comboBuffered && fighter.stateFrame >= 9) {
        fighter.setState('COMBO_2');
        fighter.vx = fighter.facing * 1.4;
        this.stats[fighter.playerIndex].lightAttacks++;
        this.sound.playLightAttack();
        return;
      }
      if (fighter.stateFrame >= 15) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'COMBO_2') {
      if (fighter.stateFrame === 4) {
        this.slashes.push({
          x: fighter.x + fighter.facing * 8,
          y: fighter.y - 32,
          facing: fighter.facing,
          radius: 24,
          startAngle: -0.8,
          endAngle: 1.0,
          color: '#ffe680',
          coreColor: '#ffffff',
          thickness: 4.5,
          life: 8,
          maxLife: 8,
        });
      }
      if (!fighter.isSilenced && input.lightPressed && fighter.stateFrame >= 4 && fighter.stateFrame <= 15) {
        fighter.comboBuffered = true;
      }
      if (fighter.comboBuffered && fighter.stateFrame >= 9) {
        fighter.setState('COMBO_3');
        fighter.vx = fighter.facing * 2.2;
        this.stats[fighter.playerIndex].lightAttacks++;
        this.sound.playHeavyAttack();
        return;
      }
      if (fighter.stateFrame >= 16) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'COMBO_3') {
      if (fighter.stateFrame === 6) {
        this.slashes.push({
          x: fighter.x + fighter.facing * 10,
          y: fighter.y - 32,
          facing: fighter.facing,
          radius: 32,
          startAngle: -1.2,
          endAngle: 1.05,
          color: fighter.config.palette.accent,
          coreColor: '#ffffff',
          thickness: 6.5,
          life: 11,
          maxLife: 11,
        });
      }
      if (fighter.stateFrame >= 24) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    // === AIR ATTACK ===
    if (fighter.state === 'AIR_ATTACK') {
      if (fighter.stateFrame === 4) {
        this.slashes.push({
          x: fighter.x + fighter.facing * 8,
          y: fighter.y - 18,
          facing: fighter.facing,
          radius: 26,
          startAngle: -0.4,
          endAngle: 1.45,
          color: fighter.config.palette.accent,
          coreColor: '#ffffff',
          thickness: 5,
          life: 9,
          maxLife: 9,
        });
      }
      if (fighter.isGrounded || fighter.stateFrame >= 18) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      }
      return;
    }

    if (fighter.state === 'HEAVY_ATTACK') {
      if (fighter.stateFrame === 8) {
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

    // === BLOCK (disabled during Sudden Death!) ===
    if (fighter.state === 'BLOCK') {
      if (input.dropPressed && fighter.isOnPlatform) {
        fighter.startDropThrough();
        this.spawnDust(fighter.x, fighter.y, 4);
        return;
      }
      if (this.suddenDeathActive || !input.block || !fighter.isGrounded || !fighter.canBlock) {
        fighter.setState(fighter.isGrounded ? 'IDLE' : 'JUMP');
      } else {
        // Allow dodging out of block with Dash
        if (input.dashDir !== 0 && fighter.canDash()) {
          const resolvedDir = !input.left && !input.right ? fighter.facing : input.dashDir;
          this.startDash(fighter, resolvedDir);
          return;
        }
        fighter.vx *= 0.6;
        return;
      }
    }

    // === DODGE DASH TRIGGER ===
    if (input.dashDir !== 0 && fighter.canDash()) {
      const resolvedDir = !input.left && !input.right ? fighter.facing : input.dashDir;
      this.startDash(fighter, resolvedDir);
      return;
    }

    // === OFFENSIVE ACTIONS ===
    if (fighter.isSilenced) {
      if (input.lightPressed || input.heavyPressed || input.specialPressed || input.throwPressed) {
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
      // Guard-Break Throw (lands in close range whether opponent blocks or not; whiffs cleanly if out of range)
      if (input.throwPressed && fighter.isGrounded) {
        const canLandThrow =
          opponent.isGrounded &&
          Math.abs(opponent.y - fighter.y) <= 28 &&
          opponent.state !== 'KO' &&
          opponent.state !== 'THROWN' &&
          opponent.invulnerableFrames <= 0 &&
          Math.abs(opponent.x - fighter.x) <= THROW_RANGE;
        if (canLandThrow) {
          this.executeThrow(fighter, opponent);
          fighter.attackHasConnected = true;
        } else {
          fighter.setState('THROW');
          fighter.attackHasConnected = false;
          fighter.vx = fighter.facing * 2.0;
          this.sound.playLightAttack();
        }
        return;
      }

      if (input.specialPressed && fighter.canUseSpecial(SPECIAL_METER_COST)) {
        if (Math.abs(opponent.x - fighter.x) > 2) {
          fighter.facing = opponent.x >= fighter.x ? 1 : -1;
        }
        this.stats[fighter.playerIndex].specialsUsed++;
        activateSpecialMove(fighter, this.getSpecialContext(), this.config.houseRules.infiniteMeter);
        return;
      }

      // Airborne attack (Light or Heavy while in the air!)
      if (!fighter.isGrounded && (input.lightPressed || input.heavyPressed)) {
        fighter.setState('AIR_ATTACK');
        this.stats[fighter.playerIndex].lightAttacks++;
        this.sound.playLightAttack();
        return;
      }

      if (input.heavyPressed) {
        fighter.setState('HEAVY_ATTACK');
        if (fighter.isGrounded) fighter.vx = fighter.facing * 1.4;
        this.stats[fighter.playerIndex].heavyAttacks++;
        this.sound.playHeavyAttack();
        return;
      }

      if (input.lightPressed) {
        fighter.setState('COMBO_1');
        if (fighter.isGrounded) fighter.vx = fighter.facing * 0.9;
        this.stats[fighter.playerIndex].lightAttacks++;
        this.sound.playLightAttack();
        return;
      }
    }

    // === ONE-WAY PLATFORM DROP-THROUGH (takes priority over BLOCK when standing on a platform!) ===
    if (input.dropPressed && fighter.isOnPlatform) {
      fighter.startDropThrough();
      this.spawnDust(fighter.x, fighter.y, 4);
      return;
    }

    // Enter BLOCK (disabled during Sudden Death!)
    if (!this.suddenDeathActive && input.block && fighter.isGrounded && fighter.canStartBlock) {
      fighter.setState('BLOCK');
      fighter.vx = 0;
      return;
    }

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (fighter.isGrounded) {
      if (input.jumpPressed) {
        const takeoffY = fighter.y;
        fighter.vx = moveDir * fighter.moveSpeed * 1.05;
        fighter.startJump();
        this.spawnDust(fighter.x, takeoffY, 6);
        this.sound.playJump();
        return;
      }

      if (moveDir !== 0) {
        fighter.vx = moveDir * fighter.moveSpeed;
        if (fighter.state !== 'WALK') fighter.setState('WALK');
        if (fighter.animTick % 12 === 0) {
          this.spawnDust(fighter.x - moveDir * 6, fighter.y, 2);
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

  private startDash(fighter: Fighter, dir: 1 | -1): void {
    fighter.dashDir = dir;
    fighter.facing = dir;
    fighter.dashCooldownFrames = DASH_COOLDOWN_FRAMES;
    fighter.invulnerableFrames = Math.max(fighter.invulnerableFrames, DASH_IFRAMES);
    fighter.setState('DASH');
    this.sound.playDash();
    this.spawnDust(fighter.x, fighter.y, 6);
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
      pierceBlock: attacker.hasGorillaMode,
      isMelee: true,
      color: attacker.hasGorillaMode ? '#22c55e' : hitbox.color,
      hitX,
      hitY,
    });
  }

  /**
   * Resolves hit impact with Perfect Block (Parry), Unblockable Specials rule
   * (specials can ONLY be blocked with a timed Parry, never regular Block!),
   * Shaked's shield-piercing Gorilla Mode, and Block Fatigue.
   */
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
      pierceBlock?: boolean;
      isMelee?: boolean;
      color: string;
      hitX: number;
      hitY: number;
    }
  ): 'PARRY' | 'BLOCK' | 'HIT' {
    // 1. PERFECT BLOCK (PARRY): negates ALL damage — including SPECIALS and Gorilla Mode!
    if (!this.suddenDeathActive && defender.isInParryWindow) {
      this.triggerParry(defender, hit.isMelee ? attacker : null, hit.hitX, hit.hitY);
      return 'PARRY';
    }

    // 2. SPECIAL ATTACKS & GORILLA MODE PIERCE REGULAR SHIELDS (Parry only!)
    const regularBlockAttempt = !this.suddenDeathActive && defender.state === 'BLOCK';
    if (regularBlockAttempt && !hit.isSpecial && !hit.pierceBlock) {
      const chip = Math.max(1, Math.round(hit.damage * 0.22));
      const guardDrain = hit.isHeavy ? 26 : 14;
      defender.health = Math.max(0, defender.health - chip);
      this.stats[attacker.playerIndex].damageDealt += chip;
      defender.guardMeter = Math.max(0, defender.guardMeter - guardDrain);
      defender.guardRegenDelay = GUARD_REGEN_DELAY_FRAMES;
      defender.vx = hit.knockbackX * 0.45;
      defender.gainMeter(5);
      attacker.gainMeter(3);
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
      if (defender.health <= 0) {
        this.triggerKo(defender, hit.knockbackX * 1.15, attacker.playerIndex);
      }
      return 'BLOCK';
    }

    // 3. CLEAN HIT (or Special / Gorilla Mode blasting straight through a regular Block!)
    const piercedBySpecial = regularBlockAttempt && Boolean(hit.isSpecial);
    const piercedByGorilla = regularBlockAttempt && Boolean(hit.pierceBlock) && !hit.isSpecial;

    defender.health = Math.max(0, defender.health - hit.damage);
    this.stats[attacker.playerIndex].damageDealt += hit.damage;
    // Frozen enemies absorb hits with minimal knockback so they stay locked in place!
    defender.vx = defender.isFrozen ? hit.knockbackX * 0.25 : hit.knockbackX;
    defender.vy = defender.isFrozen ? 0 : hit.knockbackY;
    defender.hitFlashFrames = 8;
    defender.hitstunFrames = hit.hitstunFrames;
    defender.setState('HITSTUN');

    attacker.comboCount++;
    attacker.comboResetTimer = 75;
    this.stats[attacker.playerIndex].maxCombo = Math.max(
      this.stats[attacker.playerIndex].maxCombo,
      attacker.comboCount
    );

    if (!hit.isSpecial) {
      attacker.gainMeter(hit.isHeavy ? 10 : 6);
    }
    defender.gainMeter(hit.isHeavy ? 8 : 5);

    this.hitStopFrames = Math.max(this.hitStopFrames, hit.hitstopFrames);
    this.screenShake = Math.max(this.screenShake, hit.screenShake);
    this.sound.playHit(hit.isHeavy);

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
    const hitText = piercedByGorilla
      ? `SHIELD CRUSH! -${hit.damage}`
      : piercedBySpecial
        ? `UNBLOCKABLE! -${hit.damage}`
        : `-${hit.damage}`;
    const hitColor = piercedByGorilla
      ? '#4ade80'
      : piercedBySpecial
        ? '#ff4d5a'
        : hit.isHeavy
          ? '#ffb703'
          : '#ffffff';
    this.floatingTexts.push({
      x: hit.hitX,
      y: hit.hitY - 10,
      vy: -0.95,
      text: hitText,
      color: hitColor,
      life: piercedBySpecial || piercedByGorilla ? 34 : 28,
      maxLife: piercedBySpecial || piercedByGorilla ? 34 : 28,
    });

    if (defender.health <= 0) {
      this.triggerKo(defender, hit.knockbackX * 1.15, attacker.playerIndex);
    }

    return 'HIT';
  }

  private updateProjectiles(): void {
    const newlySpawned: Projectile[] = [];

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      // === SPECIALIZED BEHAVIORS ===
      if (p.hitCooldown && p.hitCooldown > 0) {
        p.hitCooldown--;
      }

      if (p.behavior === 'plane') {
        // Lian's Russian plane flies across the top of the battlefield dropping 5 bombs across the map!
        p.x += p.vx;
        p.lifeFrames--;
        if (p.dropCooldown !== undefined) {
          p.dropCooldown--;
          if (p.dropCooldown <= 0 && p.x >= STAGE_LEFT + 22 && p.x <= STAGE_RIGHT - 22) {
            p.dropCooldown = 17;
            newlySpawned.push({
              id: this.projectileCounter++,
              ownerIndex: p.ownerIndex,
              x: p.x,
              y: p.y + 12,
              vx: p.facing * 0.45,
              vy: 1.4,
              width: 18,
              height: 18,
              damage: p.damage,
              knockbackX: 4.4,
              knockbackY: -3.2,
              color: '#ef4444',
              effectStyle: 'bomb',
              behavior: 'bomb',
              lifeFrames: 80,
              maxLifeFrames: 80,
              facing: p.facing,
              isSpecial: true,
            });
            this.sound.playLightAttack();
          }
        }
        if (p.lifeFrames <= 0 || p.x < STAGE_LEFT - 70 || p.x > STAGE_RIGHT + 70) {
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.behavior === 'bomb') {
        p.vy += 0.28;
      } else if (p.behavior === 'boomerang') {
        // Eyal's Giant Oreo decelerates, reverses, and boomerangs back toward Eyal!
        p.vx -= p.facing * 0.145;
        if (!p.turnaroundDone && Math.sign(p.vx) !== p.facing && Math.abs(p.vx) > 0.3) {
          p.turnaroundDone = true;
          p.hitCooldown = 0; // Allow hitting a second time on the return trip!
          this.floatingTexts.push({
            x: p.x,
            y: p.y - 22,
            vy: -0.7,
            text: 'OREO RETURN!',
            color: '#ffffff',
            life: 28,
            maxLife: 28,
          });
        }
      } else if (p.behavior === 'frc_bot') {
        // Amir's FRC Autonomous swerve bot zips back and forth across the arena floor!
        if (
          (p.vx > 0 && p.x >= STAGE_RIGHT - 16) ||
          (p.vx < 0 && p.x <= STAGE_LEFT + 16)
        ) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.vx = -p.vx;
            p.facing = p.vx >= 0 ? 1 : -1;
            p.hitCooldown = 0; // Fresh sweep!
            this.sound.playDash();
            this.particles.push(
              ...createBurstParticles(p.x, GROUND_Y - 12, '#38bdf8', 12, 1.4, 4.2, 0.08, 'spark', '#f59e0b')
            );
          }
        }
      }

      p.x += p.vx;
      p.y += p.vy;
      p.lifeFrames--;

      // Floor bomb detonation across the battlefield!
      if (p.behavior === 'bomb' && p.y >= GROUND_Y - 6) {
        const target = this.fighters[p.ownerIndex === 0 ? 1 : 0];
        const owner = this.fighters[p.ownerIndex];
        const blastRect = { x: p.x - 24, y: GROUND_Y - 34, w: 48, h: 34 };
        this.sound.playSpecial('slam');
        this.screenShake = Math.max(this.screenShake, 5);
        this.rings.push({
          x: p.x,
          y: GROUND_Y - 6,
          radius: 6,
          maxRadius: 46,
          color: '#f97316',
          lineWidth: 3.5,
          life: 14,
          maxLife: 14,
        });
        this.particles.push(
          ...createBurstParticles(p.x, GROUND_Y - 8, '#ef4444', 18, 1.6, 5.2, 0.14, 'spark', '#fde047')
        );
        if (target.state !== 'KO' && target.invulnerableFrames <= 0 && rectsOverlap(blastRect, target.getHurtbox())) {
          this.applyDamage(owner, target, {
            damage: p.damage,
            knockbackX: (target.x >= p.x ? 1 : -1) * p.knockbackX,
            knockbackY: p.knockbackY,
            hitstunFrames: 18,
            hitstopFrames: 5,
            screenShake: 7,
            isHeavy: true,
            isSpecial: true,
            isMelee: false,
            color: '#ef4444',
            hitX: p.x,
            hitY: GROUND_Y - 18,
          });
        }
        this.projectiles.splice(i, 1);
        continue;
      }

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
        } else if (p.effectStyle === 'epilepsy') {
          this.particles.push({
            x: p.x - p.facing * 10,
            y: p.y + (Math.random() - 0.5) * 20,
            vx: -p.vx * 0.15,
            vy: (Math.random() - 0.5) * 1.6,
            size: 3.5,
            color: p.lifeFrames % 4 === 0 ? '#e879f9' : '#38bdf8',
            life: 14,
            maxLife: 14,
            gravity: 0,
            shape: p.lifeFrames % 6 === 0 ? 'star' : 'spark',
          });
        } else if (p.effectStyle === 'guitar') {
          this.particles.push({
            x: p.x - p.facing * 10,
            y: p.y + (Math.random() - 0.5) * 18,
            vx: -p.vx * 0.15,
            vy: -0.5 + (Math.random() - 0.5) * 0.7,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? p.color : '#ffffff',
            life: 16,
            maxLife: 16,
            gravity: -0.02,
            shape: p.lifeFrames % 4 === 0 ? 'note' : 'star',
            text: p.lifeFrames % 8 === 0 ? '♪' : '♫',
          });
        } else if (p.effectStyle === 'bilbo') {
          this.particles.push({
            x: p.x - p.facing * 18,
            y: GROUND_Y - 3,
            vx: -p.facing * (0.8 + Math.random() * 1.4),
            vy: -0.7 - Math.random() * 1.0,
            size: 4,
            color: p.lifeFrames % 4 === 0 ? '#e2e8f0' : '#fbbf24',
            life: 16,
            maxLife: 16,
            gravity: 0.06,
            shape: 'dust',
          });
        } else if (p.effectStyle === 'oreo') {
          this.particles.push({
            x: p.x,
            y: p.y + (Math.random() - 0.5) * 14,
            vx: -p.vx * 0.12,
            vy: (Math.random() - 0.5) * 0.8,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? '#ffffff' : '#1e293b',
            life: 14,
            maxLife: 14,
            gravity: 0.02,
            shape: 'star',
          });
        } else if (p.effectStyle === 'frc_bot') {
          this.particles.push({
            x: p.x - p.facing * 16,
            y: GROUND_Y - 4,
            vx: -p.vx * 0.25,
            vy: -0.8 - Math.random() * 0.6,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? '#38bdf8' : '#f97316',
            life: 12,
            maxLife: 12,
            gravity: 0.05,
            shape: 'spark',
          });
        } else if (p.effectStyle === 'bomb') {
          this.particles.push({
            x: p.x,
            y: p.y - 8,
            vx: (Math.random() - 0.5) * 0.6,
            vy: -0.8,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? '#ef4444' : '#94a3b8',
            life: 14,
            maxLife: 14,
            gravity: -0.02,
            shape: 'dust',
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

      // Boomerang caught cleanly by Eyal on its return trip!
      if (
        p.behavior === 'boomerang' &&
        p.turnaroundDone &&
        Math.abs(p.x - owner.x) < 18 &&
        Math.abs(p.y - (owner.y - 32)) < 36
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Dash i-frames (invulnerableFrames > 0) allow passing cleanly straight through projectiles!
      if (
        (!p.hitCooldown || p.hitCooldown <= 0) &&
        target.state !== 'KO' &&
        target.invulnerableFrames <= 0 &&
        rectsOverlap(projRect, target.getHurtbox())
      ) {
        const hitDir = Math.sign(p.vx) || p.facing;
        const outcome = this.applyDamage(owner, target, {
          damage: p.damage,
          knockbackX: hitDir * p.knockbackX,
          knockbackY: p.knockbackY,
          hitstunFrames: 20,
          hitstopFrames: 7,
          screenShake: p.effectStyle === 'bilbo' ? 11 : 7,
          isHeavy: true,
          isSpecial: p.isSpecial ?? true,
          isMelee: false,
          color: p.color,
          hitX: p.x,
          hitY: p.y,
        });

        this.rings.push({
          x: p.x,
          y: p.y,
          radius: 8,
          maxRadius: 64,
          color: outcome === 'PARRY' ? '#ffe680' : p.color,
          lineWidth: 3.5,
          life: 18,
          maxLife: 18,
        });

        if (outcome === 'HIT' && p.effectStyle === 'bilbo' && target.health > 0) {
          this.floatingTexts.push({
            x: target.x,
            y: target.y - 68,
            vy: -0.85,
            text: 'BILBO SMASH!',
            color: '#fbbf24',
            life: 40,
            maxLife: 40,
          });
        }

        // Parrying a special projectile negates its status effect completely!
        if (outcome === 'HIT' && p.statusEffect && target.health > 0) {
          const dur = p.statusEffect.durationFrames;
          if (p.statusEffect.kind === 'POISON') {
            target.poisonFrames = dur;
            target.poisonTickDamage = p.statusEffect.tickDamage ?? 3;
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
            target.glitchTickDamage = p.statusEffect.tickDamage ?? 3;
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
          } else if (p.statusEffect.kind === 'FREEZE') {
            target.freezeFrames = Math.min(dur, 120);
            target.vx = 0;
            target.setState('HITSTUN');
            this.particles.push(...createBurstParticles(p.x, p.y, '#e879f9', 26, 1.8, 5.8, 0.02, 'spark', '#38bdf8'));
            this.floatingTexts.push({
              x: target.x,
              y: target.y - 68,
              vy: -0.75,
              text: 'FROZEN 2s!',
              color: '#f5d0fe',
              life: 40,
              maxLife: 40,
            });
          }
        }

        // Boomerang Oreo and FRC Autonomous robot persist across passes unless parried!
        if ((p.behavior === 'boomerang' || p.behavior === 'frc_bot') && outcome !== 'PARRY') {
          p.hitCooldown = 22;
        } else {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.lifeFrames <= 0 || p.x < STAGE_LEFT - 60 || p.x > STAGE_RIGHT + 60) {
        this.projectiles.splice(i, 1);
      }
    }

    if (newlySpawned.length > 0) {
      this.projectiles.push(...newlySpawned);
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
          isSpecial: s.isSpecial ?? true,
          isMelee: false,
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
    if (this.rainFrames > 0) this.rainFrames--;
    if (this.flashbangFrames > 0) this.flashbangFrames--;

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

    // Close-health tie at 0 seconds extends cleanly into Sudden Death overtime!
    if (timeUp && !p1Dead && !p2Dead) {
      const p1Pct = p1.health / Math.max(1, p1.maxHealth);
      const p2Pct = p2.health / Math.max(1, p2.maxHealth);
      if (Math.abs(p1Pct - p2Pct) < 0.08 && this.suddenDeathWallInset < SUDDEN_DEATH_MAX_INSET - 4) {
        this.timerFrames = 10 * FIXED_FPS;
        if (!this.suddenDeathActive) this.activateSuddenDeath();
        return;
      }
    }

    this.phase = 'ROUND_OVER';
    this.phaseFrames = 0;
    this.koSlowMoTick = 0;

    let winner: 0 | 1 | null = null;
    if (p1Dead && p2Dead) {
      this.roundEndReason = 'DRAW';
      winner = null;
    } else if (p1Dead) {
      this.roundEndReason = 'KO';
      winner = 1;
    } else if (p2Dead) {
      this.roundEndReason = 'KO';
      winner = 0;
    } else {
      const p1Pct = p1.health / Math.max(1, p1.maxHealth);
      const p2Pct = p2.health / Math.max(1, p2.maxHealth);
      this.roundEndReason = 'TIME';
      if (Math.abs(p1Pct - p2Pct) < 0.001) {
        winner = null;
        this.roundEndReason = 'DRAW';
      } else {
        winner = p1Pct > p2Pct ? 0 : 1;
      }
    }

    this.lastRoundWinner = winner;
    if (winner !== null) {
      this.roundWins[winner]++;
      if (this.roundMaxDeficit[winner] >= 0.35) {
        this.stats[winner].comebackRoundWon = true;
      }
      const winFighter = this.fighters[winner];
      if (!this.config.houseRules.oneHpSuddenDeath && winFighter.health / winFighter.maxHealth >= 0.85) {
        this.stats[winner].flawlessRoundWon = true;
      }
    }
  }
}
