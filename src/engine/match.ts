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
  STAGE_WIDTH,
  SUDDEN_DEATH_MAX_INSET,
  SUDDEN_DEATH_SECONDS,
  SUDDEN_DEATH_WALL_SPEED,
  THROW_COOLDOWN_FRAMES,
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
  ActiveDeployable,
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
  SlotControl,
  SuperFlash,
  TeamId,
} from './types';
import { resolveRivalIntro } from '../fighters/roster';
import { StageHazardManager } from '../stages/hazards';
import { getStageConfig, type StageConfig } from '../stages/stages';

const MAX_ACTIVE_PROJECTILES = 110;
const MAX_PING_PONG_PROJECTILES = 75;

function createEmptyInput(): InputState {
  return {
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
}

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
  public readonly is2v2: boolean;
  public readonly fighters: Fighter[];
  public readonly teamControls: SlotControl[];
  public readonly ai: FighterAI;
  private readonly aiSlots: FighterAI[];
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
  private wallBurnCooldown: number[] = [0, 0, 0, 0];

  public lastRoundWinner: 0 | 1 | null = null;
  public matchWinner: 0 | 1 | null = null;
  public roundEndReason: 'KO' | 'TIME' | 'DRAW' = 'KO';

  public hitStopFrames = 0;
  public screenShake = 0;
  public koSlowMoTick = 0;

  public projectiles: Projectile[] = [];
  public deployables: ActiveDeployable[] = [];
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
  /** Map-wide falling banana rain timer for Haitin's reworked special */
  public bananaRainFrames = 0;
  private bananaRainOwnerIndex: number | null = null;
  private bananaRainCooldown = 0;
  /** Blinding whiteout timer for Wajchberg's Canadian Flashbang & Micha's Kipa Flashbang */
  public flashbangFrames = 0;
  public flashbangSource: 'canadian' | 'kipa' = 'canadian';
  /** Player index of whoever triggered the active flashbang (immune to whiteout/blind) */
  public flashbangOwnerIndex: number | null = null;

  public readonly stats: [PlayerMatchStats, PlayerMatchStats] = [
    createEmptyPlayerStats(),
    createEmptyPlayerStats(),
  ];
  /** Tracks worst HP deficit percentage faced by each team in the current round (for Comeback King badge) */
  private roundMaxDeficit: [number, number] = [0, 0];

  private projectileCounter = 1;
  private readonly sound: SoundHooks;
  private readonly callbacks: MatchCallbacks;

  constructor(
    p1Config: FighterConfig,
    p2Config: FighterConfig,
    matchConfig: MatchConfig,
    sound: SoundHooks,
    callbacks: MatchCallbacks = {},
    extraTeamConfigs?: [FighterConfig, FighterConfig]
  ) {
    this.config = matchConfig;
    this.stageConfig = getStageConfig(matchConfig.stageId);
    this.mode = matchConfig.mode;
    this.is2v2 = matchConfig.mode === 'TEAM_2V2' || matchConfig.mode === 'ONLINE_2V2';

    if (this.is2v2) {
      const a2Config = extraTeamConfigs?.[0] ?? p1Config;
      const b2Config = extraTeamConfigs?.[1] ?? p2Config;
      const cx = STAGE_WIDTH / 2;
      this.fighters = [
        new Fighter(0, p1Config, 'A', cx - 156),
        new Fighter(1, a2Config, 'A', cx - 78),
        new Fighter(2, p2Config, 'B', cx + 78),
        new Fighter(3, b2Config, 'B', cx + 156),
      ];
      this.teamControls = matchConfig.teamControls?.length === 4
        ? [...matchConfig.teamControls]
        : matchConfig.mode === 'ONLINE_2V2'
          ? ['HUMAN', 'CPU', 'HUMAN', 'CPU']
          : ['HUMAN', 'CPU', 'CPU', 'CPU'];
    } else {
      this.fighters = [new Fighter(0, p1Config, 'A'), new Fighter(1, p2Config, 'B')];
      this.teamControls = matchConfig.mode === 'CPU' ? ['HUMAN', 'CPU'] : ['HUMAN', 'HUMAN'];
    }

    const mods = matchConfig.campaignModifiers;
    if (mods?.p1SpeedBonus) {
      this.fighters[0].campaignSpeedBonus = mods.p1SpeedBonus;
    }
    if (!this.is2v2 && mods?.p2HpMult && mods.p2HpMult !== 1) {
      this.fighters[1].maxHealth = Math.max(
        10,
        Math.round(this.fighters[1].maxHealth * mods.p2HpMult)
      );
    }

    this.ai = new FighterAI(matchConfig.cpuDifficulty);
    this.aiSlots = this.fighters.map((_, idx) =>
      idx === 1 && !this.is2v2 ? this.ai : new FighterAI(matchConfig.cpuDifficulty)
    );
    this.hazardManager = new StageHazardManager(
      matchConfig.stageId,
      matchConfig.houseRules.stageHazardsOff || Boolean(matchConfig.tutorialMode)
    );
    this.sound = sound;
    this.callbacks = callbacks;

    // Initialize Round 1
    this.prepareRoundEntities(1);
    if (matchConfig.tutorialMode) {
      this.phase = 'FIGHTING';
      this.phaseFrames = 0;
      this.rivalIntro = null;
      return;
    }

    const lines = mods?.customIntro ?? resolveRivalIntro(p1Config, p2Config);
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

  public teamIndexOf(fighter: Fighter): 0 | 1 {
    return fighter.teamId === 'A' ? 0 : 1;
  }

  public isEnemy(a: Fighter, b: Fighter): boolean {
    return a.playerIndex !== b.playerIndex && a.teamId !== b.teamId;
  }

  public getOpponents(fighter: Fighter): Fighter[] {
    if (!this.is2v2) {
      return [this.fighters[fighter.playerIndex === 0 ? 1 : 0]];
    }
    return this.fighters.filter((f) => f.teamId !== fighter.teamId);
  }

  public getLivingOpponents(fighter: Fighter): Fighter[] {
    return this.getOpponents(fighter).filter((f) => f.state !== 'KO');
  }

  public getTeammates(fighter: Fighter): Fighter[] {
    if (!this.is2v2) return [fighter];
    return this.fighters.filter((f) => f.teamId === fighter.teamId);
  }

  public getNearestLivingOpponent(fighter: Fighter, preferLocked = true): Fighter {
    if (!this.is2v2) {
      return this.fighters[fighter.playerIndex === 0 ? 1 : 0];
    }
    if (preferLocked && fighter.lockedTargetIndex >= 0) {
      const locked = this.fighters[fighter.lockedTargetIndex];
      if (locked && locked.teamId !== fighter.teamId && locked.state !== 'KO') {
        return locked;
      }
    }
    const living = this.getLivingOpponents(fighter);
    if (living.length === 0) {
      const enemies = this.getOpponents(fighter);
      return enemies[0] ?? this.fighters[0];
    }
    let best = living[0];
    let bestDist = Math.hypot(best.x - fighter.x, best.y - fighter.y);
    for (let i = 1; i < living.length; i++) {
      const d = Math.hypot(living[i].x - fighter.x, living[i].y - fighter.y);
      if (d < bestDist) {
        best = living[i];
        bestDist = d;
      }
    }
    return best;
  }

  private getLockedPartner(fighter: Fighter): Fighter | null {
    if (fighter.lockedTargetIndex >= 0) {
      return this.fighters[fighter.lockedTargetIndex] ?? null;
    }
    if (fighter.lockedByIndex >= 0) {
      return this.fighters[fighter.lockedByIndex] ?? null;
    }
    return null;
  }

  private releaseLocksFor(fighter: Fighter): void {
    const partnerIdx = fighter.lockedTargetIndex >= 0 ? fighter.lockedTargetIndex : fighter.lockedByIndex;
    fighter.lockedTargetIndex = -1;
    fighter.lockedByIndex = -1;
    if (partnerIdx >= 0) {
      const partner = this.fighters[partnerIdx];
      if (partner) {
        if (partner.lockedTargetIndex === fighter.playerIndex) partner.lockedTargetIndex = -1;
        if (partner.lockedByIndex === fighter.playerIndex) partner.lockedByIndex = -1;
        partner.eatenByGalactusFrames = 0;
        partner.galactusChewFrames = 0;
        partner.galactusScaleFrames = 0;
        partner.footBiteLiftedFrames = 0;
        partner.footBiteActiveFrames = 0;
        partner.motoPinnedFrames = 0;
        partner.motoBurnoutActive = false;
        partner.coasterTrappedFrames = 0;
        partner.coasterRidingWithEnemy = false;
        partner.beerLureFrames = 0;
        partner.beerDrinkFrames = 0;
        partner.beerDrillFrames = 0;
        if (partner.beerSeqPhase !== 'NONE') partner.beerSeqPhase = 'NONE';
        partner.mogBattleFrames = 0;
        partner.mogBattleWinner = false;
        partner.debateFrames = 0;
        partner.debateWinner = false;
      }
    }
  }

  private pushProjectileCapped(p: Projectile): void {
    const owner = this.fighters[p.ownerIndex];
    if (!p.teamId && owner) {
      p.teamId = owner.teamId;
    }
    if (p.behavior === 'ping_pong') {
      let pingPongCount = 0;
      let oldestPingPongIdx = -1;
      for (let i = 0; i < this.projectiles.length; i++) {
        if (this.projectiles[i].behavior === 'ping_pong') {
          if (oldestPingPongIdx === -1) oldestPingPongIdx = i;
          pingPongCount++;
        }
      }
      if (pingPongCount >= MAX_PING_PONG_PROJECTILES && oldestPingPongIdx !== -1) {
        this.projectiles.splice(oldestPingPongIdx, 1);
      }
    }
    if (this.projectiles.length >= MAX_ACTIVE_PROJECTILES) {
      const dropIdx = this.projectiles.findIndex(
        (pr) => pr.behavior === 'ping_pong' || pr.effectStyle === 'bullet' || pr.effectStyle === 'protest_sign'
      );
      if (dropIdx !== -1) {
        this.projectiles.splice(dropIdx, 1);
      } else {
        this.projectiles.shift();
      }
    }
    this.projectiles.push(p);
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
    this.wallBurnCooldown = this.fighters.map(() => 0);
    this.roundMaxDeficit = [0, 0];
    this.projectiles = [];
    this.deployables = [];
    this.shockwaves = [];
    this.particles = [];
    this.rings = [];
    this.slashes = [];
    this.afterimages = [];
    this.floatingTexts = [];
    this.callout = null;
    this.superFlash = null;
    this.rainFrames = 0;
    this.bananaRainFrames = 0;
    this.bananaRainOwnerIndex = null;
    this.bananaRainCooldown = 0;
    this.flashbangFrames = 0;
    this.flashbangSource = 'canadian';
    this.flashbangOwnerIndex = null;
    for (const fighter of this.fighters) {
      fighter.resetForRound(
        this.config.houseRules.oneHpSuddenDeath,
        this.config.houseRules.infiniteMeter
      );
    }

    const mods = this.config.campaignModifiers;
    if (mods && !this.config.houseRules.oneHpSuddenDeath) {
      if (roundNum === 1 && mods.p1StartHpRatio !== undefined && mods.p1StartHpRatio < 1) {
        this.fighters[0].health = Math.max(
          20,
          Math.round(this.fighters[0].maxHealth * Math.max(0.25, Math.min(1, mods.p1StartHpRatio)))
        );
      }
      if (mods.p1StartMeter && !this.config.houseRules.infiniteMeter) {
        this.fighters[0].specialMeter = Math.min(
          SPECIAL_METER_MAX,
          Math.max(this.fighters[0].specialMeter, mods.p1StartMeter)
        );
      }
      if (!this.is2v2 && mods.p2StartMeter && !this.config.houseRules.infiniteMeter) {
        this.fighters[1].specialMeter = Math.min(
          SPECIAL_METER_MAX,
          Math.max(this.fighters[1].specialMeter, mods.p2StartMeter)
        );
      }
    }

    this.hazardManager.resetForRound();
    this.dropManager.resetForRound();
    for (const ai of this.aiSlots) {
      ai.reset();
    }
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

  private getTeamHealthPct(teamId: TeamId): number {
    let hp = 0;
    let maxHp = 0;
    for (const f of this.fighters) {
      if (f.teamId === teamId) {
        hp += Math.max(0, f.health);
        maxHp += Math.max(1, f.maxHealth);
      }
    }
    return maxHp > 0 ? hp / maxHp : 0;
  }

  public step(p1Input: InputState, p2Input: InputState, allInputs?: InputState[]): void {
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
      for (const f of this.fighters) f.animTick++;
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

        const anyPressed =
          p1Input.anyPressed ||
          p2Input.anyPressed ||
          Boolean(allInputs?.some((inp) => inp.anyPressed));
        const allowAdvance = intro.beatFrames > 14 && anyPressed;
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
      for (const f of this.fighters) f.animTick++;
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
      for (const f of this.fighters) {
        f.tickTimersAndPhysics(
          grav,
          false,
          this.activeStageLeft,
          this.activeStageRight,
          false,
          platforms
        );
      }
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
            is2v2: this.is2v2,
          };
          this.callbacks.onMatchOver?.(summary);
        } else {
          this.startRound(this.roundNumber + 1);
        }
      }
      return;
    }

    if (this.phase === 'MATCH_OVER') {
      for (const f of this.fighters) f.animTick++;
      return;
    }

    // === ACTIVE FIGHTING PHASE ===
    const isTutorial = Boolean(this.config.tutorialMode);
    if (!isTutorial && this.timerFrames > 0) {
      this.timerFrames--;
    }

    // Boss slight meter edge (e.g. Campaign Finale)
    const p2MeterMult = this.config.campaignModifiers?.p2MeterRateMult;
    if (!this.is2v2 && !isTutorial && p2MeterMult && p2MeterMult > 1 && this.phaseFrames % 12 === 0) {
      this.fighters[1].specialMeter = Math.min(
        SPECIAL_METER_MAX,
        this.fighters[1].specialMeter + (p2MeterMult - 1) * 1.6
      );
    }

    // Tutorial auto-heal so player & Training Dummy never KO early
    if (isTutorial) {
      for (const f of this.fighters) {
        const floorHp = Math.max(25, Math.round(f.maxHealth * 0.3));
        if (f.health < floorHp) f.health = floorHp;
        if (f.health < f.maxHealth && f.state !== 'HITSTUN' && f.state !== 'THROWN' && this.phaseFrames % 6 === 0) {
          f.health = Math.min(f.maxHealth, f.health + 2);
        }
      }
    }

    // Trigger Sudden Death during final 10 seconds!
    if (!isTutorial && !this.suddenDeathActive && this.timerSeconds <= SUDDEN_DEATH_SECONDS) {
      this.activateSuddenDeath();
    }

    // Advance closing Sudden Death hazard walls
    if (this.suddenDeathActive) {
      this.suddenDeathWallInset = Math.min(
        SUDDEN_DEATH_MAX_INSET,
        this.suddenDeathWallInset + SUDDEN_DEATH_WALL_SPEED
      );
      for (let i = 0; i < this.wallBurnCooldown.length; i++) {
        if (this.wallBurnCooldown[i] > 0) this.wallBurnCooldown[i]--;
      }
    }

    // Update contextual throw range flags (used by mobile UI for Grab pill)
    for (const f of this.fighters) {
      if (f.state === 'KO' || !f.isGrounded || f.isSilenced || f.throwCooldownFrames > 0) {
        f.inThrowRange = false;
        continue;
      }
      const enemies = this.getLivingOpponents(f);
      f.inThrowRange = enemies.some(
        (opp) =>
          opp.isGrounded &&
          Math.abs(f.y - opp.y) <= 28 &&
          Math.abs(f.x - opp.x) <= THROW_RANGE
      );
    }

    // Track per-frame activity & comeback HP deficits
    this.stats[0].totalActiveFrames++;
    this.stats[1].totalActiveFrames++;
    const teamAPct = this.getTeamHealthPct('A');
    const teamBPct = this.getTeamHealthPct('B');
    this.roundMaxDeficit[0] = Math.max(this.roundMaxDeficit[0], teamBPct - teamAPct);
    this.roundMaxDeficit[1] = Math.max(this.roundMaxDeficit[1], teamAPct - teamBPct);

    const platforms = this.stageConfig.platforms;

    // Resolve inputs per fighter slot (preserving exact 1v1 fast-path)
    const resolvedInputs: InputState[] = this.fighters.map((f, idx) => {
      if (!this.is2v2) {
        if (idx === 0) return p1Input;
        return this.mode === 'CPU' && !isTutorial
          ? this.ai.computeInput(
              this.fighters[1],
              this.fighters[0],
              this.projectiles,
              this.suddenDeathActive,
              platforms
            )
          : p2Input;
      }
      if (f.state === 'KO') return createEmptyInput();
      const ctrl = this.teamControls[idx] ?? 'CPU';
      if (ctrl === 'CPU') {
        const nearestEnemy = this.getNearestLivingOpponent(f, false);
        return this.aiSlots[idx].computeInput(
          f,
          nearestEnemy,
          this.projectiles,
          this.suddenDeathActive,
          platforms
        );
      }
      if (allInputs && allInputs[idx]) {
        return allInputs[idx];
      }
      if (idx === 0) return p1Input;
      if (idx === 2) return p2Input;
      return createEmptyInput();
    });

    const wasAir = this.fighters.map((f) => !f.isGrounded);

    for (let i = 0; i < this.fighters.length; i++) {
      const fighter = this.fighters[i];
      const opp = this.getNearestLivingOpponent(fighter, true);
      this.updateFighterFsm(fighter, opp, resolvedInputs[i]);
    }

    const gravMult = this.config.houseRules.lowGravity ? LOW_GRAVITY_MULTIPLIER : 1.0;
    const infMeter = this.config.houseRules.infiniteMeter;

    for (const fighter of this.fighters) {
      fighter.tickTimersAndPhysics(
        gravMult,
        this.hazardManager.isLowFrictionAt(fighter.x),
        this.activeStageLeft,
        this.activeStageRight,
        infMeter,
        platforms
      );
    }

    // Check Sudden Death closing wall burn/bounce
    if (this.suddenDeathActive) {
      for (const fighter of this.fighters) {
        this.checkSuddenDeathWalls(fighter);
      }
    }

    for (let i = 0; i < this.fighters.length; i++) {
      if (wasAir[i] && this.fighters[i].isGrounded) {
        this.spawnDust(this.fighters[i].x, this.fighters[i].y, 7);
      }
    }

    for (const fighter of this.fighters) {
      this.tickFighterStatuses(fighter);
    }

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

    // Pushbox separation for all living fighter pairs
    for (let i = 0; i < this.fighters.length; i++) {
      for (let j = i + 1; j < this.fighters.length; j++) {
        resolveFighterPushbox(this.fighters[i], this.fighters[j]);
      }
    }

    // Melee hit resolution (Friendly Fire Off: opposing teams only!)
    for (const attacker of this.fighters) {
      if (attacker.state === 'KO') continue;
      for (const defender of this.fighters) {
        if (!this.isEnemy(attacker, defender) || defender.state === 'KO') continue;
        this.resolveMeleeHit(attacker, defender);
      }
    }

    this.updateProjectiles();
    this.updateDeployables();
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
    if ((this.wallBurnCooldown[idx] ?? 0) > 0) return;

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
      const creditTeam: 0 | 1 = this.teamIndexOf(fighter) === 0 ? 1 : 0;
      this.triggerKo(fighter, pushDir * 4.5, creditTeam);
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

    // Gentle outdoor wind gust pushes both fighters across the Smoking Area pavement
    const gustForce = this.hazardManager.getActiveGustForce();
    if (gustForce !== 0) {
      for (const fighter of this.fighters) {
        if (fighter.state === 'KO') continue;
        fighter.x = Math.max(
          this.activeStageLeft,
          Math.min(this.activeStageRight, fighter.x + gustForce)
        );
      }
    }

    for (const fighter of this.fighters) {
      if (fighter.state === 'KO') continue;

      if (fighter.smokeHazeFrames > 0) fighter.smokeHazeFrames--;
      if (this.hazardManager.isSmokeHazeAt(fighter.x, fighter.y)) {
        fighter.smokeHazeFrames = 24;
      }

      if (fighter.invulnerableFrames > 0) continue;

      const isDuckingOrBlocking = fighter.state === 'BLOCK';
      const hit = this.hazardManager.evaluateHitForFighter(
        fighter.playerIndex,
        fighter.getHurtbox(),
        rectsOverlap,
        isDuckingOrBlocking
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
      spawnProjectile: (p) => this.pushProjectileCapped(p),
      spawnShockwave: (s) => {
        const owner = this.fighters[s.ownerIndex];
        if (!s.teamId && owner) s.teamId = owner.teamId;
        this.shockwaves.push(s);
      },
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
        const owner = this.fighters[banner.playerIndex];
        if (!banner.teamId && owner) banner.teamId = owner.teamId;
        this.callout = banner;
      },
      playSound: (kind) => this.sound.playSpecial(kind),
      triggerStinkyRain: (caster) => this.executeStinkyRain(caster),
      triggerBananaRain: (caster) => this.executeBananaRain(caster),
      triggerFlashbang: (caster) => this.executeCanadianFlashbang(caster),
      triggerBeerInvite: (caster) => this.executeBeerInvite(caster),
      stepBeerSequence: (caster) => this.stepBeerSequence(caster),
      stepRollerCoaster: (caster) => this.stepRollerCoaster(caster),
      executeDeadlockPullPunch: (caster) => this.executeDeadlockPullPunch(caster),
      spawnDeployable: (d) => {
        const owner = this.fighters[d.ownerIndex];
        if (!d.teamId && owner) d.teamId = owner.teamId;
        // Replace any existing deployable of the same kind owned by the same fighter to prevent clutter
        this.deployables = this.deployables.filter(
          (ex) => !(ex.kind === d.kind && ex.ownerIndex === d.ownerIndex)
        );
        this.deployables.push(d);
      },
      trimOreoMines: (ownerIndex) => {
        this.projectiles = this.projectiles.filter(
          (pr) => !(pr.behavior === 'oreo_mine' && pr.ownerIndex === ownerIndex)
        );
      },
      getOpponent: (caster) => this.getNearestLivingOpponent(caster, true),
      getOpponents: (caster) => this.getLivingOpponents(caster),
      applyMotoBurnoutTick: (caster, isFinalHit) => {
        const opp = this.getNearestLivingOpponent(caster, true);
        if (opp.state === 'KO' || opp.invulnerableFrames > 0) return;
        const dist = Math.abs(opp.x - caster.x);
        if (dist > 136) return;
        const tickDmg = Math.max(2, Math.round(3 * caster.specialDamageMultiplier));
        const finalDmg = Math.max(6, Math.round(8 * caster.specialDamageMultiplier));
        this.applyDamage(caster, opp, {
          damage: isFinalHit ? finalDmg : tickDmg,
          knockbackX: (isFinalHit ? -caster.facing : caster.facing) * (isFinalHit ? 7.8 : 0),
          knockbackY: isFinalHit ? -4.6 : 0,
          hitstunFrames: isFinalHit ? 26 : 12,
          hitstopFrames: isFinalHit ? 7 : 1,
          screenShake: isFinalHit ? 9 : 2.5,
          isHeavy: isFinalHit,
          isSpecial: true,
          isMelee: false,
          color: isFinalHit ? '#ef4444' : '#f59e0b',
          hitX: opp.x,
          hitY: opp.y - 12,
        });
      },
      applyGalactusChompTick: (caster, isSpitOut) => {
        const opp = this.getNearestLivingOpponent(caster, true);
        if (opp.state === 'KO') return;
        const dmg = isSpitOut
          ? Math.max(7, Math.round(9 * caster.specialDamageMultiplier))
          : Math.max(3, Math.round(4 * caster.specialDamageMultiplier));
        opp.health = Math.max(0, opp.health - dmg);
        opp.hitFlashFrames = isSpitOut ? 12 : 6;
        opp.hitstunFrames = isSpitOut ? 30 : 12;
        this.stats[this.teamIndexOf(caster)].damageDealt += dmg;
        this.sound.playHit(isSpitOut);
        if (isSpitOut) {
          opp.vx = caster.facing * 10.5;
          opp.vy = -4.6;
          if (opp.health > 0) {
            opp.setState('HITSTUN');
          }
        }
        if (opp.health <= 0) {
          opp.eatenByGalactusFrames = 0;
          this.triggerKo(opp, caster.facing * 9.5, this.teamIndexOf(caster));
        }
      },
      applyFootBiteHit: (caster) => {
        const opp = this.getNearestLivingOpponent(caster, true);
        if (opp.state === 'KO') return;
        const sp = caster.config.specialMove;
        const dmg = Math.max(18, Math.round(sp.damage * caster.specialDamageMultiplier));
        opp.health = Math.max(0, opp.health - dmg);
        opp.hitFlashFrames = 12;
        opp.hitstunFrames = 24;
        this.stats[this.teamIndexOf(caster)].damageDealt += dmg;
        this.sound.playHit(true);
        if (opp.health <= 0) {
          opp.footBiteLiftedFrames = 0;
          this.triggerKo(opp, caster.facing * 6.5, this.teamIndexOf(caster));
        }
      },
      applyFlagKnockback: (caster, centerX, radius) => {
        for (const opp of this.getLivingOpponents(caster)) {
          if (opp.invulnerableFrames > 0) continue;
          const dist = Math.abs(opp.x - centerX);
          if (dist > radius) continue;
          const pushDir: 1 | -1 = opp.x >= centerX ? 1 : -1;
          const sp = caster.config.specialMove;
          const dmg = Math.max(8, Math.round(sp.damage * caster.specialDamageMultiplier));
          this.applyDamage(caster, opp, {
            damage: dmg,
            knockbackX: pushDir * 9.8,
            knockbackY: -4.2,
            hitstunFrames: 24,
            hitstopFrames: 6,
            screenShake: 7,
            isHeavy: true,
            isSpecial: true,
            isMelee: false,
            color: '#3b82f6',
            hitX: opp.x,
            hitY: opp.y - 28,
          });
        }
      },
      applyPhoneFlashArc: (caster) => {
        if (caster.attackHasConnected) return;
        const originX = caster.x + caster.facing * 14;
        const originY = caster.y - 34;
        let hitAny = false;
        for (const opp of this.getLivingOpponents(caster)) {
          if (opp.invulnerableFrames > 0) continue;
          const dx = opp.x - originX;
          const dy = opp.y - 30 - originY;
          const inFront = dx * caster.facing >= -10;
          const dist = Math.hypot(dx, dy);
          if (!inFront || dist > 96) continue;

          hitAny = true;
          const sp = caster.config.specialMove;
          const dmg = Math.max(
            20,
            Math.round(sp.damage * (0.8 + caster.config.stats.power * 0.025) * caster.specialDamageMultiplier)
          );
          this.applyDamage(caster, opp, {
            damage: dmg,
            knockbackX: caster.facing * 5.8,
            knockbackY: -3.2,
            hitstunFrames: 26,
            hitstopFrames: 8,
            screenShake: 9,
            isHeavy: true,
            isSpecial: true,
            isMelee: false,
            color: '#fef08a',
            hitX: opp.x,
            hitY: opp.y - 34,
          });
        }
        if (hitAny) caster.attackHasConnected = true;
      },
      applyDirectStatus: (caster, kind, durationFrames, directDamage, tickDamage) => {
        // Direct, undodgeable status effect: applies to nearest living opposing fighter!
        const opp = this.getNearestLivingOpponent(caster, false);
        if (opp.state === 'KO') return;

        const dmg = Math.max(0, Math.round(directDamage * caster.specialDamageMultiplier));
        if (dmg > 0) {
          opp.health = Math.max(0, opp.health - dmg);
          this.stats[this.teamIndexOf(caster)].damageDealt += dmg;
          opp.hitFlashFrames = 8;
        }

        if (kind === 'POISON') {
          opp.poisonFrames = Math.max(opp.poisonFrames, durationFrames);
          opp.poisonTickDamage = tickDamage ?? 3;
          this.rings.push({
            x: opp.x,
            y: opp.y - 34,
            radius: 6,
            maxRadius: 56,
            color: '#2ec4b6',
            lineWidth: 3.5,
            life: 18,
            maxLife: 18,
          });
          this.particles.push(
            ...createBurstParticles(opp.x, opp.y - 34, '#2ec4b6', 18, 1.4, 4.4, 0.04, 'plus', '#a8ff78'),
            ...createBurstParticles(opp.x, opp.y - 34, '#e63946', 10, 1.6, 4.2, 0.1, 'pill', '#ffffff')
          );
          this.floatingTexts.push({
            x: opp.x,
            y: opp.y - 66,
            vy: -0.7,
            text: 'PRESCRIBED! Rx',
            color: '#a8ff78',
            life: 44,
            maxLife: 44,
          });
        } else if (kind === 'SILENCE') {
          opp.silenceFrames = Math.max(opp.silenceFrames, durationFrames);
          this.rings.push({
            x: opp.x,
            y: opp.y - 34,
            radius: 6,
            maxRadius: 58,
            color: '#ffd166',
            lineWidth: 3.5,
            life: 18,
            maxLife: 18,
          });
          this.particles.push(
            ...createBurstParticles(opp.x, opp.y - 34, '#ffd166', 18, 1.6, 4.8, 0.03, 'star', '#ff85b3'),
            ...createBurstParticles(opp.x, opp.y - 34, '#fffdf0', 12, 1.8, 4.6, 0.08, 'card', '#f5b700')
          );
          this.floatingTexts.push({
            x: opp.x,
            y: opp.y - 66,
            vy: -0.7,
            text: 'PROFILE 21! LOCKED!',
            color: '#ffd166',
            life: 44,
            maxLife: 44,
          });
        }

        if (opp.health <= 0) {
          this.triggerKo(opp, caster.facing * 4.2, this.teamIndexOf(caster));
        }
      },
    };
  }

  private executeBananaRain(caster: Fighter): void {
    this.bananaRainFrames = 210; // 3.5 seconds (60 FPS)
    this.bananaRainOwnerIndex = caster.playerIndex;
    this.bananaRainCooldown = 0;
  }

  private executeStinkyRain(caster: Fighter): void {
    this.rainFrames = 240; // 4.0s map-wide rain!
    caster.stinkFrames = 240;
    this.sound.playSpecial('slam');
    this.screenShake = Math.max(this.screenShake, 7);

    for (const target of this.getLivingOpponents(caster)) {
      if (target.invulnerableFrames > 0) continue;

      const outcome = this.applyDamage(caster, target, {
        damage: Math.round((caster.config.specialMove.damage || 8) * caster.specialDamageMultiplier),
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

      // Unless parried, Evyatar's rain stink hypnotizes enemies to turn around and run away!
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
  }

  private executeCanadianFlashbang(caster: Fighter): void {
    this.flashbangFrames = 210; // 3.5s blinding Canadian whiteout!
    this.flashbangSource = 'canadian';
    this.flashbangOwnerIndex = caster.playerIndex;
    for (const ally of this.getTeammates(caster)) {
      ally.blindFrames = 0; // Caster & team are immune to friendly flashbang
    }
    caster.whiteGlowFrames = 210;
    this.sound.playParry();
    this.sound.playSpecial('uppercut');
    this.screenShake = Math.max(this.screenShake, 9);

    for (const target of this.getLivingOpponents(caster)) {
      if (target.invulnerableFrames > 0) continue;

      const outcome = this.applyDamage(caster, target, {
        damage: Math.round((caster.config.specialMove.damage || 10) * caster.specialDamageMultiplier),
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
  }

  private triggerKipaFlashbang(victim: Fighter): void {
    if (victim.state === 'KO') return;
    // Exact same blinding pure-whiteout flashbang as Wajchberg, lasting 2.0 seconds (120 frames)!
    const caster = this.getNearestLivingOpponent(victim, false);
    this.flashbangFrames = Math.max(this.flashbangFrames, 120);
    this.flashbangSource = 'kipa';
    this.flashbangOwnerIndex = caster.playerIndex;
    for (const ally of this.getTeammates(caster)) {
      ally.blindFrames = 0;
    }
    victim.blindFrames = Math.max(victim.blindFrames, 120);
    this.sound.playParry();
    this.sound.playSpecial('uppercut');
    this.screenShake = Math.max(this.screenShake, 8);
    this.rings.push({
      x: victim.x,
      y: victim.y - 34,
      radius: 8,
      maxRadius: 96,
      color: '#ffffff',
      lineWidth: 4.5,
      life: 18,
      maxLife: 18,
    });
    this.particles.push(
      ...createBurstParticles(victim.x, victim.y - 34, '#ffffff', 28, 2.0, 6.2, 0.02, 'star', '#38bdf8')
    );
    this.floatingTexts.push({
      x: victim.x,
      y: victim.y - 68,
      vy: -0.75,
      text: 'KIPA FLASHBANG! 2s',
      color: '#ffffff',
      life: 44,
      maxLife: 44,
    });
  }

  private executeBeerInvite(caster: Fighter): void {
    const target = this.getNearestLivingOpponent(caster, false);
    this.sound.playSpecial('projectile');
    this.rings.push({
      x: caster.x,
      y: caster.y - 34,
      radius: 6,
      maxRadius: 88,
      color: '#f59e0b',
      lineWidth: 3,
      life: 18,
      maxLife: 18,
    });

    if (target.state === 'KO' || target.invulnerableFrames > 0) {
      caster.beerSeqPhase = 'NONE';
      return;
    }

    // Parrying the beer invite cleanly cancels Toled's hypnosis!
    if (!this.suddenDeathActive && target.isInParryWindow) {
      this.triggerParry(target, caster, target.x, target.y - 34);
      caster.beerSeqPhase = 'NONE';
      return;
    }

    caster.lockedTargetIndex = target.playerIndex;
    target.lockedByIndex = caster.playerIndex;
    target.beerLureFrames = 140;
    target.vx = 0;
    caster.beerSeqPhase = 'LURE';
    caster.beerSeqTimer = 0;
    this.particles.push(
      ...createBurstParticles(target.x, target.y - 44, '#fde047', 16, 1.2, 3.8, -0.04, 'star', '#f59e0b')
    );
    this.floatingTexts.push({
      x: target.x,
      y: target.y - 68,
      vy: -0.75,
      text: 'HYPNOTIZED FOR BEER!',
      color: '#fde047',
      life: 44,
      maxLife: 44,
    });
  }

  private stepBeerSequence(caster: Fighter): boolean {
    const target = this.getNearestLivingOpponent(caster, true);
    if (target.state === 'KO' || caster.beerSeqPhase === 'NONE') {
      target.beerLureFrames = 0;
      target.beerDrinkFrames = 0;
      target.beerDrillFrames = 0;
      caster.beerSeqPhase = 'NONE';
      this.releaseLocksFor(caster);
      return true;
    }

    caster.vx = 0;
    caster.invulnerableFrames = Math.max(caster.invulnerableFrames, 3);
    caster.beerSeqTimer++;

    if (caster.beerSeqPhase === 'LURE') {
      if (Math.abs(target.x - caster.x) > 4) {
        caster.facing = target.x >= caster.x ? 1 : -1;
      }
      const dist = Math.abs(target.x - caster.x);
      // Once the hypnotized enemy walks up to Toled (or max lure timer hits), begin 1.0s beer drinking!
      if (dist <= 44 || caster.beerSeqTimer >= 120) {
        target.x = Math.max(
          this.activeStageLeft,
          Math.min(this.activeStageRight, caster.x + caster.facing * 30)
        );
        target.y = caster.y;
        target.vx = 0;
        target.vy = 0;
        target.facing = -caster.facing as 1 | -1;
        target.beerLureFrames = 0;
        target.beerDrinkFrames = 60; // 1.0 second drinking beer!
        caster.beerSeqPhase = 'DRINK';
        caster.beerSeqTimer = 0;
        this.sound.playPickup();
        this.rings.push({
          x: (caster.x + target.x) / 2,
          y: caster.y - 36,
          radius: 4,
          maxRadius: 38,
          color: '#fde047',
          lineWidth: 2.5,
          life: 14,
          maxLife: 14,
        });
        this.floatingTexts.push({
          x: (caster.x + target.x) / 2,
          y: caster.y - 68,
          vy: -0.7,
          text: 'CHEERS! 1s BEER',
          color: '#fde047',
          life: 44,
          maxLife: 44,
        });
      }
      return false;
    }

    if (caster.beerSeqPhase === 'DRINK') {
      target.x = Math.max(
        this.activeStageLeft,
        Math.min(this.activeStageRight, caster.x + caster.facing * 30)
      );
      target.y = caster.y;
      target.vx = 0;
      target.beerDrinkFrames = Math.max(1, 60 - caster.beerSeqTimer);
      if (caster.beerSeqTimer % 12 === 0) {
        this.particles.push(
          ...createBurstParticles(
            (caster.x + target.x) / 2,
            caster.y - 40,
            '#fef3c7',
            6,
            0.8,
            2.4,
            -0.06,
            'star',
            '#f59e0b'
          )
        );
      }
      // After 1.0 second (60 frames) of beer drinking, Toled whips out the screwdriver for 2.0s!
      if (caster.beerSeqTimer >= 60) {
        target.beerDrinkFrames = 0;
        target.beerDrillFrames = 120; // 2.0 seconds of screwdriver drilling!
        caster.beerSeqPhase = 'DRILL';
        caster.beerSeqTimer = 0;
        this.sound.playSpecial('slam');
        this.screenShake = Math.max(this.screenShake, 6);
        this.floatingTexts.push({
          x: target.x,
          y: target.y - 68,
          vy: -0.75,
          text: 'SCREWDRIVER DRILL!',
          color: '#f97316',
          life: 46,
          maxLife: 46,
        });
      }
      return false;
    }

    if (caster.beerSeqPhase === 'DRILL') {
      target.x = Math.max(
        this.activeStageLeft,
        Math.min(this.activeStageRight, caster.x + caster.facing * 26)
      );
      target.y = caster.y;
      target.vx = 0;
      target.beerDrillFrames = Math.max(1, 120 - caster.beerSeqTimer);

      // Continuous metallic screwdriver drill sparks & vibration
      if (caster.beerSeqTimer % 4 === 0) {
        this.screenShake = Math.max(this.screenShake, 2.4);
        this.particles.push(
          ...createBurstParticles(
            caster.x + caster.facing * 20,
            caster.y - 34,
            '#fde047',
            5,
            1.4,
            4.2,
            0.12,
            'spark',
            '#f97316'
          )
        );
      }

      // 6 ticks across 2.0 seconds (120 frames) -> ~28 medium total damage!
      if (caster.beerSeqTimer % 20 === 0) {
        this.applyScrewdriverDrillTick(caster, target);
        if (target.health <= 0) {
          target.beerDrillFrames = 0;
          caster.beerSeqPhase = 'NONE';
          this.releaseLocksFor(caster);
          this.triggerKo(target, caster.facing * 6.0, this.teamIndexOf(caster));
          return true;
        }
      }

      if (caster.beerSeqTimer >= 120) {
        target.beerDrillFrames = 0;
        target.vx = caster.facing * 5.8;
        target.vy = -3.4;
        target.hitstunFrames = 18;
        target.setState('HITSTUN');
        caster.beerSeqPhase = 'NONE';
        this.releaseLocksFor(caster);
        this.sound.playHit(true);
        return true;
      }
    }

    return false;
  }

  private stepRollerCoaster(caster: Fighter): boolean {
    caster.coasterActive = true;

    // Wheel rail sparks while riding!
    if (caster.stateFrame % 3 === 0) {
      this.particles.push(
        ...createBurstParticles(
          caster.x - caster.facing * 12,
          caster.y - 3,
          '#fbbf24',
          4,
          0.9,
          2.8,
          0.08,
          'spark',
          '#f43f5e'
        )
      );
    }

    if (!caster.coasterRidingWithEnemy) {
      caster.vx = caster.facing * 6.8;
      // Check if Matan scoops up any living opposing fighter into the cart!
      const cartRect = {
        x: caster.x - 20,
        y: caster.y - 44,
        w: 40,
        h: 44,
      };
      for (const target of this.getLivingOpponents(caster)) {
        if (target.invulnerableFrames > 0) continue;
        if (rectsOverlap(cartRect, target.getHurtbox())) {
          if (!this.suddenDeathActive && target.isInParryWindow) {
            this.triggerParry(target, caster, target.x, target.y - 30);
            caster.coasterActive = false;
            caster.coasterRidingWithEnemy = false;
            return true;
          }
          // Opponent didn't dodge — they hop right into the cart with Matan!
          caster.coasterRidingWithEnemy = true;
          caster.lockedTargetIndex = target.playerIndex;
          target.lockedByIndex = caster.playerIndex;
          target.coasterTrappedFrames = 140;
          target.vx = 0;
          target.vy = 0;
          target.setState('HITSTUN');
          this.sound.playThrow();
          this.screenShake = Math.max(this.screenShake, 5);
          this.rings.push({
            x: caster.x,
            y: caster.y - 26,
            radius: 6,
            maxRadius: 48,
            color: '#f43f5e',
            lineWidth: 3.5,
            life: 14,
            maxLife: 14,
          });
          this.floatingTexts.push({
            x: target.x,
            y: target.y - 68,
            vy: -0.8,
            text: 'CAUGHT IN CART!!',
            color: '#fbbf24',
            life: 38,
            maxLife: 38,
          });
          break;
        }
      }

      if (!caster.coasterRidingWithEnemy) {
        const hitWallEmpty =
          (caster.facing === 1 && caster.x >= this.activeStageRight - 8) ||
          (caster.facing === -1 && caster.x <= this.activeStageLeft + 8);
        if (hitWallEmpty || caster.stateFrame >= 92) {
          caster.vx = -caster.facing * 1.4;
          caster.coasterActive = false;
          return true;
        }
        return false;
      }
    }

    const target = this.getNearestLivingOpponent(caster, true);
    // Riding together straight into the stage wall!!
    caster.vx = caster.facing * 8.4;
    caster.invulnerableFrames = Math.max(caster.invulnerableFrames, 4);
    target.coasterTrappedFrames = Math.max(target.coasterTrappedFrames, 6);
    target.x = Math.max(
      this.activeStageLeft,
      Math.min(this.activeStageRight, caster.x + caster.facing * 14)
    );
    target.y = caster.y - 3;
    target.vx = 0;
    target.vy = 0;
    target.facing = caster.facing;

    const hitWall =
      (caster.facing === 1 && caster.x >= this.activeStageRight - 10) ||
      (caster.facing === -1 && caster.x <= this.activeStageLeft + 10);

    if (hitWall || caster.stateFrame >= 150 || target.state === 'KO') {
      target.coasterTrappedFrames = 0;
      caster.coasterActive = false;
      caster.coasterRidingWithEnemy = false;
      this.releaseLocksFor(caster);

      if (target.state !== 'KO') {
        const wallDmg = Math.max(
          26,
          Math.round(caster.config.specialMove.damage * caster.specialDamageMultiplier)
        );
        this.applyDamage(caster, target, {
          damage: wallDmg,
          knockbackX: -caster.facing * 6.4,
          knockbackY: -5.4,
          hitstunFrames: 28,
          hitstopFrames: 11,
          screenShake: 12,
          isHeavy: true,
          isSpecial: true,
          isMelee: false,
          color: '#f43f5e',
          hitX: target.x,
          hitY: target.y - 30,
        });
        this.sound.playSpecial('slam');
        this.rings.push({
          x: target.x,
          y: target.y - 30,
          radius: 10,
          maxRadius: 96,
          color: '#f43f5e',
          lineWidth: 4.5,
          life: 20,
          maxLife: 20,
        });
        this.particles.push(
          ...createBurstParticles(target.x, target.y - 28, '#fbbf24', 28, 2.2, 6.8, 0.14, 'spark', '#f43f5e')
        );
        this.floatingTexts.push({
          x: target.x,
          y: target.y - 70,
          vy: -0.85,
          text: `WALL CRASH! -${wallDmg}`,
          color: '#f43f5e',
          life: 44,
          maxLife: 44,
        });
      }

      caster.vx = -caster.facing * 3.0;
      caster.vy = -2.4;
      return true;
    }

    return false;
  }

  private executeDeadlockPullPunch(caster: Fighter): void {
    const target = this.getNearestLivingOpponent(caster, false);
    if (target.state === 'KO') return;

    if (Math.abs(target.x - caster.x) > 2) {
      caster.facing = target.x >= caster.x ? 1 : -1;
    }

    // Spirit-tether particle beam connecting opponent to Asaf!
    const startX = target.x;
    const startY = target.y - 32;
    const destX = Math.max(
      this.activeStageLeft,
      Math.min(this.activeStageRight, caster.x + caster.facing * 26)
    );
    const destY = caster.y - 32;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      this.particles.push({
        x: startX + (destX - startX) * t,
        y: startY + (destY - startY) * t,
        vx: (Math.random() - 0.5) * 1.4,
        vy: (Math.random() - 0.5) * 1.4,
        size: 4,
        color: i % 2 === 0 ? '#a855f7' : '#38bdf8',
        life: 18,
        maxLife: 18,
        gravity: 0,
        shape: 'star',
      });
    }

    // Pull enemy straight to Asaf and deliver an automatic Deadlock power punch!
    target.x = destX;
    target.y = caster.y;
    target.vx = 0;
    target.vy = 0;
    this.sound.playThrow();

    this.slashes.push({
      x: caster.x + caster.facing * 12,
      y: caster.y - 34,
      facing: caster.facing,
      radius: 34,
      startAngle: -1.2,
      endAngle: 1.1,
      color: '#a855f7',
      coreColor: '#ffffff',
      thickness: 6.5,
      life: 12,
      maxLife: 12,
    });

    const punchDmg = Math.max(
      22,
      Math.round(caster.config.specialMove.damage * caster.specialDamageMultiplier)
    );
    const outcome = this.applyDamage(caster, target, {
      damage: punchDmg,
      knockbackX: caster.facing * 7.6,
      knockbackY: -4.2,
      hitstunFrames: 26,
      hitstopFrames: 10,
      screenShake: 10,
      isHeavy: true,
      isSpecial: true,
      isMelee: true,
      color: '#a855f7',
      hitX: target.x,
      hitY: target.y - 34,
    });

    if (outcome === 'HIT') {
      this.floatingTexts.push({
        x: target.x,
        y: target.y - 70,
        vy: -0.85,
        text: `DEADLOCK PUNCH! -${punchDmg}`,
        color: '#c084fc',
        life: 44,
        maxLife: 44,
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
      this.stats[this.teamIndexOf(fighter)].blockFrames++;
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

    // 1. Haitin's Pearl Buff Power-Up (5s moderate health regen + 1.6x damage)
    if (fighter.bananaBuffFrames > 0) {
      fighter.bananaBuffFrames--;
      if (
        !this.config.houseRules.oneHpSuddenDeath &&
        fighter.bananaBuffFrames % 20 === 0 &&
        fighter.health < fighter.maxHealth
      ) {
        const healAmt = Math.min(4, fighter.maxHealth - fighter.health);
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
        const oppTeam: 0 | 1 = this.teamIndexOf(fighter) === 0 ? 1 : 0;
        this.stats[oppTeam].damageDealt += dmg;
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
          this.triggerKo(fighter, -fighter.facing * 3.5, oppTeam);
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
        const oppTeam: 0 | 1 = this.teamIndexOf(fighter) === 0 ? 1 : 0;
        this.stats[oppTeam].damageDealt += dmg;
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
          this.triggerKo(fighter, -fighter.facing * 3.5, oppTeam);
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

    // 8. Wajchberg's & Micha's Flashbang blindness & pure-white glow
    if (fighter.blindFrames > 0) {
      fighter.blindFrames--;
    }
    if (fighter.whiteGlowFrames > 0) {
      fighter.whiteGlowFrames--;
    }

    // 9. Micha's Kipa Shield Bash delayed 2s flashbang (fires right as the 1s stun finishes!)
    if (fighter.pendingFlashbangFrames > 0) {
      fighter.pendingFlashbangFrames--;
      if (fighter.pendingFlashbangFrames === 0) {
        this.triggerKipaFlashbang(fighter);
      }
    }

    // 10. Asaf's permanent University 1.4x damage buff ambient sparkle
    if (fighter.universityBuff && fighter.animTick % 10 === 0) {
      this.particles.push({
        x: fighter.x + (Math.random() - 0.5) * 26,
        y: fighter.y - 10 - Math.random() * 44,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.9 - Math.random() * 0.5,
        size: 3,
        color: fighter.animTick % 20 === 0 ? '#fde047' : '#a855f7',
        life: 16,
        maxLife: 16,
        gravity: -0.02,
        shape: 'star',
      });
    }

    // 11. Safety decay for Toled's Beer sequence & Matan's Coaster trap
    if (fighter.beerLureFrames > 0) {
      fighter.beerLureFrames--;
      if (fighter.beerLureFrames % 10 === 0) {
        this.particles.push({
          x: fighter.x + (Math.random() - 0.5) * 18,
          y: fighter.y - 50,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -0.8,
          size: 3,
          color: '#fde047',
          life: 16,
          maxLife: 16,
          gravity: -0.02,
          shape: 'star',
        });
      }
    }
    if (fighter.coasterTrappedFrames > 0) {
      fighter.coasterTrappedFrames--;
    }

    // Safety cleanup if Peleg or Amit Haimi was interrupted mid-grab/chew
    if (fighter.eatenByGalactusFrames > 0) {
      fighter.eatenByGalactusFrames--;
      const holder = this.getLockedPartner(fighter);
      if (!holder || holder.state !== 'SPECIAL' || holder.galactusChewFrames <= 0) {
        fighter.eatenByGalactusFrames = 0;
        fighter.lockedByIndex = -1;
      }
    }
    if (fighter.footBiteLiftedFrames > 0) {
      const holder = this.getLockedPartner(fighter);
      if (!holder || holder.state !== 'SPECIAL' || holder.footBiteActiveFrames <= 0) {
        fighter.footBiteLiftedFrames = 0;
        fighter.lockedByIndex = -1;
      }
    }

    // Amitai ("AI Master"): 7-second delayed undodgeable AI Prompt Burst detonation!
    if (fighter.aiPromptFrames > 0) {
      fighter.aiPromptFrames--;
      if (fighter.aiPromptFrames === 0 && this.phase === 'FIGHTING') {
        const dmg = Math.max(20, fighter.aiPromptDamage || 34);
        const casterIdx = fighter.aiPromptCasterIndex;
        fighter.aiPromptDamage = 0;
        fighter.aiPromptCasterIndex = -1;

        fighter.health = Math.max(0, fighter.health - dmg);
        fighter.hitFlashFrames = 14;
        fighter.hitstunFrames = 26;
        fighter.vx = (fighter.x >= (STAGE_LEFT + STAGE_RIGHT) / 2 ? 1 : -1) * 4.5;
        fighter.vy = -3.8;
        const casterFighter = casterIdx >= 0 ? this.fighters[casterIdx] : undefined;
        const creditTeam: 0 | 1 | undefined = casterFighter ? this.teamIndexOf(casterFighter) : undefined;
        if (creditTeam !== undefined) {
          this.stats[creditTeam].damageDealt += dmg;
        }
        this.hitStopFrames = Math.max(this.hitStopFrames, 8);
        this.screenShake = Math.max(this.screenShake, 10);
        this.sound.playHit(true);
        this.rings.push({
          x: fighter.x,
          y: fighter.y - 34,
          radius: 8,
          maxRadius: 84,
          color: '#22d3ee',
          lineWidth: 4.5,
          life: 20,
          maxLife: 20,
        });
        this.rings.push({
          x: fighter.x,
          y: fighter.y - 34,
          radius: 4,
          maxRadius: 56,
          color: '#e879f9',
          lineWidth: 3,
          life: 16,
          maxLife: 16,
        });
        this.particles.push(
          ...createBurstParticles(fighter.x, fighter.y - 34, '#22d3ee', 26, 2.0, 6.2, 0.08, 'code', '#e879f9')
        );
        this.floatingTexts.push({
          x: fighter.x,
          y: fighter.y - 76,
          vy: -0.9,
          text: `AI GENERATED! -${dmg}`,
          color: '#22d3ee',
          life: 48,
          maxLife: 48,
        });
        if (fighter.health <= 0) {
          this.triggerKo(fighter, fighter.vx * 1.4, creditTeam);
        } else {
          fighter.setState('HITSTUN');
        }
      }
    }

    // Caspi ("Hamakpitz"): floating music notes while opponent is dance-locked!
    if (fighter.danceLockFrames > 0 && fighter.danceLockFrames % 14 === 0) {
      this.particles.push({
        x: fighter.x + (Math.random() - 0.5) * 20,
        y: fighter.y - 54,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -0.9,
        size: 3.5,
        color: fighter.danceLockFrames % 28 === 0 ? '#facc15' : '#22c55e',
        life: 20,
        maxLife: 20,
        gravity: -0.02,
        shape: 'note',
        text: fighter.danceLockFrames % 28 === 0 ? '♪' : '♫',
      });
    }

    // Oliver ("Hamecarfer"): riding blonde dog Scar — dust trails & ramming hits with per-target cooldown!
    if (fighter.scarRideFrames > 0 && this.phase === 'FIGHTING') {
      if (Math.abs(fighter.vx) > 0.6 && fighter.isGrounded && fighter.animTick % 6 === 0) {
        this.particles.push({
          x: fighter.x - fighter.facing * 14,
          y: fighter.y - 4,
          vx: -fighter.facing * (0.6 + Math.random() * 0.9),
          vy: -0.5 - Math.random() * 0.5,
          size: 3,
          color: '#fde68a',
          life: 14,
          maxLife: 14,
          gravity: 0.05,
          shape: 'dust',
        });
      }
      if (fighter.scarRamCooldownFrames <= 0) {
        for (const opp of this.getLivingOpponents(fighter)) {
          if (
            opp.invulnerableFrames <= 0 &&
            Math.abs(opp.x - fighter.x) <= 36 &&
            Math.abs(opp.y - fighter.y) <= 44
          ) {
            fighter.scarRamCooldownFrames = 48; // ~0.8s ram cooldown!
            const hitDir: 1 | -1 = Math.abs(fighter.vx) > 0.4 ? (fighter.vx >= 0 ? 1 : -1) : fighter.facing;
            const dmg = Math.max(12, Math.round(fighter.config.specialMove.damage * fighter.specialDamageMultiplier));
            this.applyDamage(fighter, opp, {
              damage: dmg,
              knockbackX: hitDir * 7.2,
              knockbackY: -3.2,
              hitstunFrames: 20,
              hitstopFrames: 5,
              screenShake: 6.5,
              isHeavy: true,
              isSpecial: true,
              allowNormalBlock: true,
              isMelee: false,
              color: '#fbbf24',
              hitX: (fighter.x + opp.x) / 2,
              hitY: fighter.y - 24,
            });
            this.floatingTexts.push({
              x: opp.x,
              y: opp.y - 66,
              vy: -0.8,
              text: 'SCAR RAM!',
              color: '#fde68a',
              life: 30,
              maxLife: 30,
            });
            break;
          }
        }
      }
    }

    // Wexler ("Mogger"): 3.0s MOG BATTLE lock-in sequence!
    if (fighter.mogBattleFrames > 0) {
      fighter.mogBattleFrames--;
      const opp = this.getLockedPartner(fighter) ?? this.getNearestLivingOpponent(fighter, true);
      if (fighter.mogBattleWinner && this.phase === 'FIGHTING' && opp && opp.state !== 'KO') {
        if (fighter.mogBattleFrames === 120 || fighter.mogBattleFrames === 60) {
          const tickDmg = Math.max(6, Math.round(8 * fighter.specialDamageMultiplier));
          opp.health = Math.max(1, opp.health - tickDmg);
          opp.hitFlashFrames = 8;
          this.stats[this.teamIndexOf(fighter)].damageDealt += tickDmg;
          this.sound.playHit(false);
          this.screenShake = Math.max(this.screenShake, 4.5);
          this.particles.push(
            ...createBurstParticles(fighter.x, fighter.y - 52, '#67e8f9', 10, 1.2, 3.8, -0.02, 'star', '#ffffff')
          );
          this.floatingTexts.push({
            x: (fighter.x + opp.x) / 2,
            y: fighter.y - 84,
            vy: -0.7,
            text: fighter.mogBattleFrames === 120 ? 'MOGGING!!' : 'JAWLINE DIFF!',
            color: '#67e8f9',
            life: 32,
            maxLife: 32,
          });
        } else if (fighter.mogBattleFrames === 0) {
          // Climax mog finish + clean release with light separation!
          const finishDmg = Math.max(12, Math.round(16 * fighter.specialDamageMultiplier));
          opp.health = Math.max(0, opp.health - finishDmg);
          opp.hitFlashFrames = 14;
          opp.hitstunFrames = 24;
          this.stats[this.teamIndexOf(fighter)].damageDealt += finishDmg;
          this.sound.playHit(true);
          this.screenShake = Math.max(this.screenShake, 8.5);
          this.rings.push({
            x: opp.x,
            y: opp.y - 36,
            radius: 8,
            maxRadius: 72,
            color: '#67e8f9',
            lineWidth: 4,
            life: 18,
            maxLife: 18,
          });
          this.floatingTexts.push({
            x: opp.x,
            y: opp.y - 74,
            vy: -0.85,
            text: 'MOGGED!!',
            color: '#67e8f9',
            life: 44,
            maxLife: 44,
          });
          const sepDir: 1 | -1 = opp.x >= fighter.x ? 1 : -1;
          fighter.mogBattleWinner = false;
          opp.mogBattleFrames = 0;
          opp.mogBattleWinner = false;
          this.releaseLocksFor(fighter);
          if (opp.health <= 0) {
            this.triggerKo(opp, sepDir * 7.2, this.teamIndexOf(fighter));
          } else {
            opp.vx = sepDir * 5.2;
            opp.vy = -2.4;
            opp.setState('HITSTUN');
            fighter.vx = -sepDir * 2.2;
            fighter.setState('IDLE');
          }
        }
      } else if (fighter.mogBattleFrames === 0) {
        fighter.mogBattleWinner = false;
        this.releaseLocksFor(fighter);
      }
    }

    // Stoller ("The Voter"): 5.0s PODIUM DEBATE lock-in sequence!
    if (fighter.debateFrames > 0) {
      fighter.debateFrames--;
      const opp = this.getLockedPartner(fighter) ?? this.getNearestLivingOpponent(fighter, true);
      if (fighter.debateWinner && this.phase === 'FIGHTING' && opp && opp.state !== 'KO') {
        if (fighter.debateFrames > 20 && fighter.debateFrames % 48 === 0) {
          const lines = ['POINT OF ORDER!', 'CHECK THE POLLS!', 'FACT CHECK!', 'MOTION PASSED!', 'THE VOTERS AGREE!'];
          const speaker = (fighter.debateFrames / 48) % 2 === 0 ? fighter : opp;
          const line = lines[Math.floor(fighter.debateFrames / 48) % lines.length];
          this.sound.playDialogueBlip(this.teamIndexOf(speaker));
          this.floatingTexts.push({
            x: speaker.x,
            y: speaker.y - 78,
            vy: -0.55,
            text: line,
            color: speaker === fighter ? '#fbbf24' : '#cbd5e1',
            life: 36,
            maxLife: 36,
          });
          this.particles.push(
            ...createBurstParticles(speaker.x + speaker.facing * 16, speaker.y - 46, '#f59e0b', 5, 0.8, 2.4, -0.02, 'card', '#ffffff')
          );
        }
        if (fighter.debateFrames === 0) {
          // Climax: Stoller wins the debate for high damage + knockback!
          const dmg = Math.max(24, Math.round(fighter.config.specialMove.damage * fighter.specialDamageMultiplier));
          const pushDir: 1 | -1 = opp.x >= fighter.x ? 1 : -1;
          opp.health = Math.max(0, opp.health - dmg);
          opp.hitFlashFrames = 14;
          opp.hitstunFrames = 28;
          this.stats[this.teamIndexOf(fighter)].damageDealt += dmg;
          this.sound.playHit(true);
          this.screenShake = Math.max(this.screenShake, 9.5);
          this.rings.push({
            x: opp.x,
            y: opp.y - 36,
            radius: 10,
            maxRadius: 82,
            color: '#f59e0b',
            lineWidth: 4.5,
            life: 20,
            maxLife: 20,
          });
          this.particles.push(
            ...createBurstParticles(opp.x, opp.y - 36, '#f59e0b', 24, 1.8, 5.8, 0.1, 'star', '#ffffff')
          );
          this.floatingTexts.push({
            x: (fighter.x + opp.x) / 2,
            y: fighter.y - 92,
            vy: -0.85,
            text: `DEBATE WON! -${dmg}`,
            color: '#fde047',
            life: 54,
            maxLife: 54,
          });
          fighter.debateWinner = false;
          opp.debateFrames = 0;
          opp.debateWinner = false;
          this.releaseLocksFor(fighter);
          if (opp.health <= 0) {
            this.triggerKo(opp, pushDir * 8.2, this.teamIndexOf(fighter));
          } else {
            opp.vx = pushDir * 7.6;
            opp.vy = -3.8;
            opp.setState('HITSTUN');
            fighter.setState('IDLE');
          }
        }
      } else if (fighter.debateFrames === 0) {
        fighter.debateWinner = false;
        this.releaseLocksFor(fighter);
      }
    }
  }

  private triggerKo(defender: Fighter, knockbackX: number, attackerTeamIndex?: 0 | 1): void {
    if (this.config.tutorialMode) {
      defender.health = Math.max(25, Math.round(defender.maxHealth * 0.35));
      return;
    }
    // Guarantee clean reset of all trap, scale, pending delayed-damage, and i-frame states on KO
    defender.eatenByGalactusFrames = 0;
    defender.galactusScaleFrames = 0;
    defender.galactusChewFrames = 0;
    defender.footBiteActiveFrames = 0;
    defender.footBiteLiftedFrames = 0;
    defender.footDebuffFrames = 0;
    defender.aiPromptFrames = 0;
    defender.aiPromptDamage = 0;
    defender.aiPromptCasterIndex = -1;
    defender.latheWindupFrames = 0;
    defender.latheThrustFrames = 0;
    defender.danceLockFrames = 0;
    defender.scarRideFrames = 0;
    defender.scarRamCooldownFrames = 0;
    defender.mogBattleFrames = 0;
    defender.mogBattleWinner = false;
    defender.debateFrames = 0;
    defender.debateWinner = false;
    defender.specialInvulnActive = false;
    this.releaseLocksFor(defender);

    defender.setState('KO');
    defender.vx = knockbackX;
    defender.vy = -5.8;
    if (attackerTeamIndex !== undefined) {
      this.stats[attackerTeamIndex].kos++;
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
    defender.parryReadyFromFreshPress = false;
    defender.setState('PARRY_FLASH');
    defender.parryFlashFrames = PARRY_FLASH_FRAMES;
    defender.invulnerableFrames = PARRY_FLASH_FRAMES + 2;
    defender.gainMeter(22);
    defender.guardMeter = Math.min(GUARD_MAX, defender.guardMeter + 18);
    this.stats[this.teamIndexOf(defender)].parries++;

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
    if (!this.isEnemy(attacker, defender)) return;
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
    const attackerTeam = this.teamIndexOf(attacker);
    this.stats[attackerTeam].damageDealt += dmg;
    this.stats[attackerTeam].throwsLanded++;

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
      this.triggerKo(defender, attacker.facing * 7.6, attackerTeam);
    }
  }

  private updateFighterFsm(fighter: Fighter, opponent: Fighter, input: InputState): void {
    if (fighter.state === 'KO') return;

    // Completely frozen during Shahar Mizrahi's Epilepsy Attack or Micha's Kipa Stun
    if (fighter.isFrozen) {
      fighter.vx *= 0.65;
      if (fighter.state !== 'HITSTUN') {
        fighter.setState('HITSTUN');
      }
      return;
    }

    // Trapped riding inside Matan's Roller Coaster cart until wall crash!
    if (fighter.isCoasterTrapped) {
      fighter.vx = 0;
      fighter.vy = 0;
      if (fighter.state !== 'HITSTUN') {
        fighter.setState('HITSTUN');
      }
      return;
    }

    // Trapped/hidden inside Peleg's Galactus Chomp or lifted by Amit Haimi's Foot Bite!
    if (fighter.isEatenByGalactus || fighter.isFootBiteLifted) {
      fighter.vx = 0;
      fighter.vy = 0;
      if (fighter.state !== 'HITSTUN') {
        fighter.setState('HITSTUN');
      }
      return;
    }

    // Locked in Wexler's 3s MOG BATTLE or Stoller's 5s PODIUM DEBATE!
    if (fighter.isInMogBattle || fighter.isInDebate) {
      fighter.vx = 0;
      fighter.vy = 0;
      fighter.facing = opponent.x >= fighter.x ? 1 : -1;
      if (fighter.state !== 'IDLE') {
        fighter.setState('IDLE');
      }
      return;
    }

    // Locked drinking beer with Toled (1s) or getting drilled by his screwdriver (2s)!
    if (fighter.beerDrinkFrames > 0 || fighter.beerDrillFrames > 0) {
      fighter.vx = 0;
      const desiredState = fighter.beerDrillFrames > 0 ? 'HITSTUN' : 'IDLE';
      if (fighter.state !== desiredState) {
        fighter.setState(desiredState);
      }
      return;
    }

    // Hypnotized to walk toward Toled for a cold beer!
    if (fighter.beerLureFrames > 0 && fighter.state !== 'HITSTUN' && fighter.state !== 'THROWN') {
      const towardDir: 1 | -1 = opponent.x >= fighter.x ? 1 : -1;
      fighter.facing = towardDir;
      fighter.vx = towardDir * fighter.moveSpeed * 1.42;
      if (fighter.isGrounded && fighter.state !== 'WALK') {
        fighter.setState('WALK');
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
        this.stats[this.teamIndexOf(fighter)].lightAttacks++;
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
        this.stats[this.teamIndexOf(fighter)].lightAttacks++;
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
        if (!input.block) fighter.parryReadyFromFreshPress = false;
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
    if (fighter.isSilenced || fighter.isDanceLocked) {
      if (input.lightPressed || input.heavyPressed || input.specialPressed || input.throwPressed) {
        this.sound.playBlock();
        this.floatingTexts.push({
          x: fighter.x,
          y: fighter.y - 62,
          vy: -0.6,
          text: fighter.isDanceLocked ? 'DANCING!' : '21 LOCKED!',
          color: fighter.isDanceLocked ? '#fde047' : '#ffd166',
          life: 20,
          maxLife: 20,
        });
      }
    } else {
      // Guard-Break Throw (nerfed reach + 3s cooldown enforced on hit or whiff)
      if (input.throwPressed && fighter.isGrounded && fighter.throwCooldownFrames <= 0) {
        fighter.throwCooldownFrames = THROW_COOLDOWN_FRAMES;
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
        this.stats[this.teamIndexOf(fighter)].specialsUsed++;
        activateSpecialMove(fighter, this.getSpecialContext(), this.config.houseRules.infiniteMeter);
        return;
      }

      // Airborne attack (Light or Heavy while in the air!)
      if (!fighter.isGrounded && (input.lightPressed || input.heavyPressed)) {
        fighter.setState('AIR_ATTACK');
        this.stats[this.teamIndexOf(fighter)].lightAttacks++;
        this.sound.playLightAttack();
        return;
      }

      if (input.heavyPressed) {
        fighter.setState('HEAVY_ATTACK');
        if (fighter.isGrounded) fighter.vx = fighter.facing * 1.4;
        this.stats[this.teamIndexOf(fighter)].heavyAttacks++;
        this.sound.playHeavyAttack();
        return;
      }

      if (input.lightPressed) {
        fighter.setState('COMBO_1');
        if (fighter.isGrounded) fighter.vx = fighter.facing * 0.9;
        this.stats[this.teamIndexOf(fighter)].lightAttacks++;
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
      fighter.parryReadyFromFreshPress = input.blockPressed;
      fighter.setState('BLOCK');
      fighter.vx = 0;
      return;
    }

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (fighter.isGrounded) {
      if (input.jumpPressed) {
        if (fighter.hasFootDebuff) {
          this.floatingTexts.push({
            x: fighter.x,
            y: fighter.y - 62,
            vy: -0.65,
            text: 'NO JUMP!',
            color: '#fbbf24',
            life: 24,
            maxLife: 24,
          });
        } else {
          const takeoffY = fighter.y;
          fighter.vx = moveDir * fighter.moveSpeed * 1.05;
          fighter.startJump();
          this.spawnDust(fighter.x, takeoffY, 6);
          this.sound.playJump();
          return;
        }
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

    const outcome = this.applyDamage(attacker, defender, {
      damage: hitbox.damage,
      knockbackX: attacker.facing * hitbox.knockbackX,
      knockbackY: hitbox.knockbackY,
      hitstunFrames: hitbox.hitstunFrames,
      hitstopFrames: hitbox.hitstopFrames,
      screenShake: hitbox.screenShake,
      isHeavy: hitbox.isHeavy,
      isSpecial: hitbox.isSpecial,
      unparryable: attacker.hasGorillaMode,
      pierceBlock: false,
      isMelee: true,
      color: attacker.hasGorillaMode ? '#22c55e' : hitbox.color,
      hitX,
      hitY,
    });

    // Eitan's Gemini Laser Beam: applies GLITCH lag-stutter + DoT on clean hit!
    if (
      outcome === 'HIT' &&
      attacker.state === 'SPECIAL' &&
      attacker.config.specialMove.type === 'VIBECODE_GLITCH' &&
      defender.health > 0
    ) {
      defender.glitchFrames = Math.max(defender.glitchFrames, 240);
      defender.glitchTickDamage = 3;
      defender.glitchAnchorX = defender.x;
      this.particles.push(
        ...createBurstParticles(hitX, hitY, '#38bdf8', 18, 1.6, 4.8, 0.03, 'star', '#c084fc')
      );
      this.floatingTexts.push({
        x: defender.x,
        y: defender.y - 68,
        vy: -0.75,
        text: 'GLITCHED!',
        color: '#38bdf8',
        life: 40,
        maxLife: 40,
      });
    }

    // Micha's Kipa Shield Bash: 1.0s stun (60f), followed immediately by a 2.0s blinding flashbang!
    if (
      outcome === 'HIT' &&
      attacker.state === 'SPECIAL' &&
      attacker.config.specialMove.type === 'KIPA_BASH' &&
      defender.health > 0
    ) {
      defender.freezeFrames = 60;
      defender.hitstunFrames = 60;
      defender.pendingFlashbangFrames = 60;
      defender.vx = 0;
      this.particles.push(
        ...createBurstParticles(hitX, hitY, '#38bdf8', 22, 1.8, 5.4, 0.03, 'star', '#ffffff')
      );
      this.floatingTexts.push({
        x: defender.x,
        y: defender.y - 68,
        vy: -0.75,
        text: 'KIPA STUN 1s!',
        color: '#38bdf8',
        life: 44,
        maxLife: 44,
      });
    }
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
      allowNormalBlock?: boolean;
      unparryable?: boolean;
      pierceBlock?: boolean;
      isMelee?: boolean;
      color: string;
      hitX: number;
      hitY: number;
    }
  ): 'PARRY' | 'BLOCK' | 'HIT' {
    // Friendly Fire Off: teammates can never damage or debuff each other
    if (!this.isEnemy(attacker, defender)) {
      return 'BLOCK';
    }
    const attackerTeam = this.teamIndexOf(attacker);

    // 0. SHAHAR SHOAM'S 10s GLASSES DEBUFF: 70% chance every attack misses (evaluated on host!)
    if (attacker.glassesMissFrames > 0 && attacker !== defender && Math.random() < 0.7) {
      this.sound.playLightAttack();
      this.floatingTexts.push({
        x: defender.x + (Math.random() - 0.5) * 14,
        y: defender.y - 62,
        vy: -0.8,
        text: 'MISS!',
        color: '#38bdf8',
        life: 28,
        maxLife: 28,
      });
      return 'BLOCK';
    }

    // 1. PERFECT BLOCK (PARRY): negates ALL damage — except Shaked's unparryable Ape Mode attacks!
    const isUnparryable = Boolean(hit.unparryable) || attacker.hasGorillaMode;
    if (!this.suddenDeathActive && !isUnparryable && defender.isInParryWindow) {
      this.triggerParry(defender, hit.isMelee ? attacker : null, hit.hitX, hit.hitY);
      return 'PARRY';
    }

    // 2. SPECIAL ATTACKS PIERCE REGULAR SHIELDS (Parry only!) — except rapid bullets, pitas, or Ape Mode attacks which resolve as standard Block
    const regularBlockAttempt = !this.suddenDeathActive && defender.state === 'BLOCK';
    if (regularBlockAttempt && (!hit.isSpecial || hit.allowNormalBlock) && !hit.pierceBlock) {
      const chip = Math.max(1, Math.round(hit.damage * 0.22));
      const guardDrain = hit.isHeavy ? 26 : 14;
      defender.health = Math.max(0, defender.health - chip);
      this.stats[attackerTeam].damageDealt += chip;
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
        this.triggerKo(defender, hit.knockbackX * 1.15, attackerTeam);
      }
      return 'BLOCK';
    }

    // 3. CLEAN HIT (or Special / Gorilla Mode blasting straight through a regular Block!)
    const piercedBySpecial = regularBlockAttempt && Boolean(hit.isSpecial);
    const piercedByGorilla = regularBlockAttempt && Boolean(hit.pierceBlock) && !hit.isSpecial;

    defender.health = Math.max(0, defender.health - hit.damage);
    this.stats[attackerTeam].damageDealt += hit.damage;
    // Frozen enemies absorb hits with minimal knockback so they stay locked in place!
    defender.vx = defender.isFrozen ? hit.knockbackX * 0.25 : hit.knockbackX;
    defender.vy = defender.isFrozen ? 0 : hit.knockbackY;
    defender.hitFlashFrames = 8;
    defender.hitstunFrames = hit.hitstunFrames;
    defender.setState('HITSTUN');

    attacker.comboCount++;
    attacker.comboResetTimer = 75;
    this.stats[attackerTeam].maxCombo = Math.max(
      this.stats[attackerTeam].maxCombo,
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
      this.triggerKo(defender, hit.knockbackX * 1.15, attackerTeam);
    }

    return 'HIT';
  }

  private updateProjectiles(): void {
    const newlySpawned: Projectile[] = [];

    // Haitin's Banana Rain spawner (runs strictly inside Host-authoritative simulation)
    if (this.bananaRainFrames > 0 && this.bananaRainOwnerIndex !== null) {
      this.bananaRainFrames--;
      this.bananaRainCooldown--;
      if (this.bananaRainCooldown <= 0) {
        const owner = this.fighters[this.bananaRainOwnerIndex];
        const minX = STAGE_LEFT + 34;
        const maxX = STAGE_RIGHT - 34;
        const spawnX = minX + Math.random() * Math.max(20, maxX - minX);
        newlySpawned.push({
          id: this.projectileCounter++,
          ownerIndex: owner.playerIndex,
          x: spawnX,
          y: -12,
          vx: (Math.random() - 0.5) * 0.9,
          vy: 2.0 + Math.random() * 1.1,
          width: 18,
          height: 22,
          damage: 6,
          knockbackX: 2.2,
          knockbackY: -1.8,
          color: '#ffb703',
          effectStyle: 'banana',
          behavior: 'banana_rain',
          gravity: 0.13,
          lifeFrames: 180,
          maxLifeFrames: 180,
          facing: Math.random() < 0.5 ? 1 : -1,
          isSpecial: true,
        });
        this.bananaRainCooldown = 14; // ~15 bananas over 3.5s
      }
      if (this.bananaRainFrames === 0) {
        this.bananaRainOwnerIndex = null;
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      // === SPECIALIZED BEHAVIORS ===
      if (p.hitCooldown && p.hitCooldown > 0) {
        p.hitCooldown--;
      }

      if (p.behavior === 'plane') {
        // Lian's Russian plane flies across the top of the battlefield dropping ~8-9 bombs with AoE splash!
        p.x += p.vx;
        p.lifeFrames--;
        if (p.dropCooldown !== undefined) {
          p.dropCooldown--;
          if (p.dropCooldown <= 0 && p.x >= STAGE_LEFT + 18 && p.x <= STAGE_RIGHT - 18) {
            p.dropCooldown = 10;
            const spreadIdx = Math.floor(p.lifeFrames / 10) % 3;
            const spreadVx = (spreadIdx - 1) * 0.75;
            newlySpawned.push({
              id: this.projectileCounter++,
              ownerIndex: p.ownerIndex,
              x: p.x,
              y: p.y + 12,
              vx: p.facing * 0.55 + spreadVx,
              vy: 1.5,
              width: 18,
              height: 18,
              damage: p.damage,
              knockbackX: 4.4,
              knockbackY: -3.2,
              color: '#ef4444',
              effectStyle: 'bomb',
              behavior: 'bomb',
              lifeFrames: 85,
              maxLifeFrames: 85,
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

      if (p.behavior === 'protest_van') {
        // Ziv Guy's protest friends drive across the battlefield throwing a dense volley of protest signs!
        p.x += p.vx;
        p.lifeFrames--;
        if (p.dropCooldown !== undefined) {
          p.dropCooldown--;
          if (p.dropCooldown <= 0 && p.x >= STAGE_LEFT + 18 && p.x <= STAGE_RIGHT - 18) {
            p.dropCooldown = 11;
            const target = this.getNearestLivingOpponent(this.fighters[p.ownerIndex], false);
            const signLabels = ['NO!', 'DEMO', 'ZIV!', 'PROTEST', 'STRIKE', 'MARCH'];
            const idx = Math.abs(Math.floor(p.lifeFrames / 11)) % signLabels.length;
            // Aim toward the enemy with tricky staggered horizontal/vertical spread so signs are hard to dodge!
            const dx = target.x - p.x;
            const dy = (target.y - 28) - p.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const spread = ((idx % 3) - 1) * 1.45;
            const speed = 4.6 + (idx % 2) * 1.3;
            newlySpawned.push({
              id: this.projectileCounter++,
              ownerIndex: p.ownerIndex,
              x: p.x,
              y: p.y + 8,
              vx: (dx / dist) * speed + spread,
              vy: Math.min(2.6, (dy / dist) * speed - 1.1 + (idx % 3) * 0.55),
              width: 22,
              height: 22,
              damage: p.damage,
              knockbackX: 2.8,
              knockbackY: -1.6,
              color: idx % 2 === 0 ? '#60a5fa' : '#ef4444',
              effectStyle: 'protest_sign',
              behavior: 'protest_sign',
              gravity: 0.075,
              signLabel: signLabels[idx],
              lifeFrames: 85,
              maxLifeFrames: 85,
              facing: p.facing,
              isSpecial: true,
            });
            this.sound.playLightAttack();
          }
        }
        if (p.lifeFrames <= 0 || p.x < STAGE_LEFT - 80 || p.x > STAGE_RIGHT + 80) {
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.behavior === 'wolt_scooter') {
        // Dolly's cyan Wolt scooter speeds horizontally across tossing arcing pixel pitas toward the opponent!
        p.x += p.vx;
        p.lifeFrames--;
        if (p.lifeFrames % 4 === 0) {
          this.particles.push({
            x: p.x - p.facing * 20,
            y: p.y + 8,
            vx: -p.facing * (0.8 + Math.random() * 1.2),
            vy: -0.4 - Math.random() * 0.6,
            size: 2.5,
            color: p.lifeFrames % 8 === 0 ? '#00c2e8' : '#e2e8f0',
            life: 14,
            maxLife: 14,
            gravity: -0.02,
            shape: 'dust',
          });
        }
        if (p.dropCooldown !== undefined) {
          p.dropCooldown--;
          if (p.dropCooldown <= 0 && p.x >= STAGE_LEFT + 16 && p.x <= STAGE_RIGHT - 16) {
            p.dropCooldown = 14;
            const target = this.getNearestLivingOpponent(this.fighters[p.ownerIndex], false);
            const dx = target.x - p.x;
            const clampedVx = Math.max(-6.4, Math.min(6.4, dx / 24 + (Math.random() - 0.5) * 1.4));
            newlySpawned.push({
              id: this.projectileCounter++,
              ownerIndex: p.ownerIndex,
              x: p.x,
              y: p.y - 12,
              vx: clampedVx,
              vy: -5.2 - Math.random() * 1.2,
              width: 18,
              height: 14,
              damage: p.damage,
              knockbackX: 2.6,
              knockbackY: -1.6,
              color: '#f5c26b',
              effectStyle: 'pita',
              behavior: 'pita',
              gravity: 0.22,
              lifeFrames: 82,
              maxLifeFrames: 82,
              facing: clampedVx >= 0 ? 1 : -1,
              isSpecial: false, // Pitas have dodge/block/jump counterplay!
            });
            this.sound.playLightAttack();
          }
        }
        if (p.lifeFrames <= 0 || p.x < STAGE_LEFT - 90 || p.x > STAGE_RIGHT + 90) {
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.behavior === 'parrot') {
        // Tubi's 3 pixel parrots lift off into the upper arena (clearly below the top HUD) and drop eggs!
        const targetY = 84 + ((p.id * 17) % 34);
        if (p.y > targetY) {
          p.vy = Math.max(-3.6, (targetY - p.y) * 0.14);
        } else {
          p.vy = Math.sin(p.lifeFrames * 0.14 + p.id) * 0.85;
        }
        p.x += p.vx;
        p.y += p.vy;
        if (p.x <= STAGE_LEFT + 18) {
          p.x = STAGE_LEFT + 18;
          p.vx = Math.abs(p.vx);
          p.facing = 1;
        } else if (p.x >= STAGE_RIGHT - 18) {
          p.x = STAGE_RIGHT - 18;
          p.vx = -Math.abs(p.vx);
          p.facing = -1;
        }
        p.lifeFrames--;

        if (p.dropCooldown !== undefined) {
          p.dropCooldown--;
          if (p.dropCooldown <= 0 && p.lifeFrames > 20) {
            p.dropCooldown = 48 + Math.floor(Math.random() * 44);
            newlySpawned.push({
              id: this.projectileCounter++,
              ownerIndex: p.ownerIndex,
              x: p.x,
              y: p.y + 10,
              vx: p.vx * 0.25 + (Math.random() - 0.5) * 1.1,
              vy: 0.6,
              width: 12,
              height: 14,
              damage: p.damage,
              knockbackX: 2.6,
              knockbackY: -1.6,
              color: '#fef08a',
              effectStyle: 'egg',
              behavior: 'egg',
              gravity: 0.2,
              lifeFrames: 110,
              maxLifeFrames: 110,
              facing: p.facing,
              isSpecial: false,
            });
            this.sound.playLightAttack();
          }
        }
        if (p.lifeFrames <= 0) {
          this.particles.push(
            ...createBurstParticles(p.x, p.y, p.color, 8, 1.0, 2.8, 0.02, 'star', '#fde047')
          );
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.behavior === 'bomb') {
        p.vy += 0.28;
      } else if (p.behavior === 'protest_sign') {
        p.vy += p.gravity ?? 0.075;
      } else if (p.behavior === 'egg') {
        p.vy += p.gravity ?? 0.2;
        if (p.y >= GROUND_Y - 5) {
          this.particles.push(
            ...createBurstParticles(p.x, GROUND_Y - 5, '#fef08a', 8, 1.0, 3.0, 0.14, 'square', '#ffffff')
          );
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (p.behavior === 'pita') {
        p.vy += p.gravity ?? 0.22;
        if (p.y >= GROUND_Y - 6) {
          this.particles.push(
            ...createBurstParticles(p.x, GROUND_Y - 6, '#f5c26b', 8, 0.8, 2.8, 0.14, 'dust', '#d97706')
          );
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (p.behavior === 'banana_rain') {
        p.vy += p.gravity ?? 0.13;
        if (p.y >= GROUND_Y - 6) {
          this.particles.push(
            ...createBurstParticles(p.x, GROUND_Y - 6, '#a96e35', 7, 0.7, 2.4, 0.14, 'square', '#ffd166')
          );
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (p.behavior === 'oreo_mine') {
        if (!p.armed) {
          p.vy += p.gravity ?? 0.28;
          if (p.y >= GROUND_Y - 7) {
            p.y = GROUND_Y - 7;
            p.vy = 0;
            p.vx = 0;
            p.armed = true;
            this.particles.push(
              ...createBurstParticles(p.x, GROUND_Y - 4, '#ffffff', 6, 0.8, 2.2, 0.12, 'dust', '#1e293b')
            );
          }
        }
      } else if (p.behavior === 'homing_pizza') {
        // Tomer Levi's Papa Louie spinning pizza smoothly chases the opponent for ~8 seconds!
        const target = this.getNearestLivingOpponent(this.fighters[p.ownerIndex], false);
        if (target.state !== 'KO') {
          const dx = target.x - p.x;
          const dy = target.y - 34 - p.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const speed = 4.1;
          const desiredVx = (dx / dist) * speed;
          const desiredVy = (dy / dist) * speed;
          p.vx += (desiredVx - p.vx) * 0.11;
          p.vy += (desiredVy - p.vy) * 0.11;
          p.facing = p.vx >= 0 ? 1 : -1;
        }
        // Keep inside arena bounds
        if (p.x < STAGE_LEFT + 14) { p.x = STAGE_LEFT + 14; p.vx = Math.abs(p.vx); }
        if (p.x > STAGE_RIGHT - 14) { p.x = STAGE_RIGHT - 14; p.vx = -Math.abs(p.vx); }
        if (p.y < 36) { p.y = 36; p.vy = Math.abs(p.vy); }
        if (p.y > GROUND_Y - 14) { p.y = GROUND_Y - 14; p.vy = -Math.abs(p.vy); }
      } else if (p.behavior === 'ping_pong') {
        // Bardugo's 60 tiny ping-pong balls ricochet off arena walls, floor, and ceiling!
        p.vy += 0.08;
        if (p.x <= STAGE_LEFT + 4 && p.vx < 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.x = STAGE_LEFT + 4;
            p.vx = -p.vx * 0.94;
          }
        } else if (p.x >= STAGE_RIGHT - 4 && p.vx > 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.x = STAGE_RIGHT - 4;
            p.vx = -p.vx * 0.94;
          }
        }
        if (p.y >= GROUND_Y - 4 && p.vy > 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.y = GROUND_Y - 4;
            p.vy = -Math.max(3.6, Math.abs(p.vy) * 0.92);
          }
        } else if (p.y <= 32 && p.vy < 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.y = 32;
            p.vy = Math.abs(p.vy) * 0.92;
          }
        }
      } else if (p.behavior === 'chisel') {
        // Wexler ("Mogger"): small, thin, fast pixel chisel that ricochets off walls, floor, and ceiling!
        if (p.x <= STAGE_LEFT + 6 && p.vx < 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.x = STAGE_LEFT + 6;
            p.vx = -p.vx;
            p.facing = p.vx >= 0 ? 1 : -1;
            this.sound.playDash();
          }
        } else if (p.x >= STAGE_RIGHT - 6 && p.vx > 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.x = STAGE_RIGHT - 6;
            p.vx = -p.vx;
            p.facing = p.vx >= 0 ? 1 : -1;
            this.sound.playDash();
          }
        }
        if (p.y >= GROUND_Y - 5 && p.vy > 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.y = GROUND_Y - 5;
            p.vy = -p.vy;
            this.sound.playDash();
          }
        } else if (p.y <= 34 && p.vy < 0) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
            p.y = 34;
            p.vy = -p.vy;
            this.sound.playDash();
          }
        }
      } else if (p.behavior === 'homing_bottle') {
        // Yahel's 18+ Beer Bottle actively tracks and steers toward the enemy's live position!
        const target = this.getNearestLivingOpponent(this.fighters[p.ownerIndex], false);
        if (target.state !== 'KO') {
          const dx = target.x - p.x;
          const dy = target.y - 32 - p.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const speed = 5.4;
          const desiredVx = (dx / dist) * speed;
          const desiredVy = (dy / dist) * speed;
          p.vx += (desiredVx - p.vx) * 0.22;
          p.vy += (desiredVy - p.vy) * 0.22;
          p.facing = p.vx >= 0 ? 1 : -1;
        }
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

      // Floor impact or fuse expiration detonation across the battlefield!
      if (p.behavior === 'bomb' && (p.y >= GROUND_Y - 6 || p.lifeFrames <= 0)) {
        this.detonateBomb(p, null);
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
        } else if (p.effectStyle === 'bullet') {
          this.particles.push({
            x: p.x - p.facing * 8,
            y: p.y,
            vx: -p.vx * 0.15,
            vy: 0,
            size: 2.5,
            color: '#fef08a',
            life: 7,
            maxLife: 7,
            gravity: 0,
            shape: 'spark',
          });
        } else if (p.effectStyle === 'bottle') {
          this.particles.push({
            x: p.x - Math.sign(p.vx || p.facing) * 6,
            y: p.y + (Math.random() - 0.5) * 6,
            vx: -p.vx * 0.12,
            vy: -0.4,
            size: 3,
            color: p.lifeFrames % 4 === 0 ? '#10b981' : '#fef3c7',
            life: 14,
            maxLife: 14,
            gravity: -0.02,
            shape: 'star',
          });
        } else if (p.effectStyle === 'protest_sign') {
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: -p.vx * 0.1,
            vy: -0.3,
            size: 2.5,
            color: p.color,
            life: 10,
            maxLife: 10,
            gravity: 0.02,
            shape: 'card',
          });
        } else if (p.effectStyle === 'ping_pong' || p.effectStyle === 'egg') {
          // Intentionally skip per-frame trail particles so 60x ping-pong balls stay locked at 60 FPS
        } else if (p.effectStyle === 'pizza') {
          if (p.lifeFrames % 4 === 0) {
            this.particles.push({
              x: p.x + (Math.random() - 0.5) * 10,
              y: p.y + (Math.random() - 0.5) * 10,
              vx: -p.vx * 0.12,
              vy: -0.3,
              size: 2.5,
              color: p.lifeFrames % 8 === 0 ? '#fbbf24' : '#ef4444',
              life: 12,
              maxLife: 12,
              gravity: 0.02,
              shape: 'square',
            });
          }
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

      // Protest signs shatter cleanly on hitting the arena floor
      if (p.behavior === 'protest_sign' && p.y >= GROUND_Y - 2) {
        this.particles.push(
          ...createBurstParticles(p.x, GROUND_Y - 4, p.color, 6, 1.0, 2.8, 0.12, 'card', '#ffffff')
        );
        this.projectiles.splice(i, 1);
        continue;
      }

      const owner = this.fighters[p.ownerIndex];
      const ownerTeam = p.teamId ?? owner.teamId;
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

      // Friendly Fire Off: only check living opposing-team fighters (ownerIndex !== target.playerIndex && teamId !== target.teamId)
      let hitTarget: Fighter | null = null;
      if (!p.hitCooldown || p.hitCooldown <= 0) {
        for (const candidate of this.fighters) {
          if (
            candidate.playerIndex === p.ownerIndex ||
            candidate.teamId === ownerTeam ||
            candidate.state === 'KO' ||
            candidate.invulnerableFrames > 0
          ) {
            continue;
          }
          if (rectsOverlap(projRect, candidate.getHurtbox())) {
            hitTarget = candidate;
            break;
          }
        }
      }

      // Dash i-frames (invulnerableFrames > 0) allow passing cleanly straight through projectiles!
      if (hitTarget) {
        const target = hitTarget;
        if (p.behavior === 'bomb') {
          this.detonateBomb(p, target);
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'chisel') {
          // WEXLER ("Mogger"): Chisel connected! Lock ONLY Wexler and the hit opponent into a 3.0s MOG BATTLE!
          const midX = Math.max(STAGE_LEFT + 70, Math.min(STAGE_RIGHT - 70, (owner.x + target.x) / 2));
          const ownerLeft = owner.x <= target.x;
          owner.x = ownerLeft ? midX - 42 : midX + 42;
          target.x = ownerLeft ? midX + 42 : midX - 42;
          owner.y = GROUND_Y;
          target.y = GROUND_Y;
          owner.vx = 0;
          owner.vy = 0;
          target.vx = 0;
          target.vy = 0;
          owner.facing = ownerLeft ? 1 : -1;
          target.facing = ownerLeft ? -1 : 1;
          owner.lockedTargetIndex = target.playerIndex;
          target.lockedByIndex = owner.playerIndex;
          owner.mogBattleFrames = 180; // 3.0 seconds!
          owner.mogBattleWinner = true;
          target.mogBattleFrames = 180;
          target.mogBattleWinner = false;
          this.sound.playSpecial('special');
          this.screenShake = Math.max(this.screenShake, 7);
          this.rings.push({
            x: midX,
            y: GROUND_Y - 40,
            radius: 10,
            maxRadius: 88,
            color: '#67e8f9',
            lineWidth: 4.5,
            life: 20,
            maxLife: 20,
          });
          this.floatingTexts.push({
            x: midX,
            y: GROUND_Y - 94,
            vy: -0.55,
            text: 'MOG BATTLE!!',
            color: '#67e8f9',
            life: 54,
            maxLife: 54,
          });
          this.projectiles.splice(i, 1);
          continue;
        }
        const hitDir = Math.sign(p.vx) || p.facing;
        const isPingPong = p.behavior === 'ping_pong';
        const isRapidVolley =
          isPingPong ||
          p.effectStyle === 'bullet' ||
          p.effectStyle === 'protest_sign' ||
          p.behavior === 'banana_rain';
        const outcome = this.applyDamage(owner, target, {
          damage: p.damage,
          knockbackX: hitDir * p.knockbackX,
          knockbackY: p.knockbackY,
          hitstunFrames: isPingPong ? 5 : p.behavior === 'banana_rain' ? 12 : isRapidVolley ? 9 : 20,
          hitstopFrames: isPingPong ? 0 : isRapidVolley ? 2 : 7,
          screenShake: p.effectStyle === 'bilbo' ? 11 : isPingPong ? 1.2 : isRapidVolley ? 3 : 7,
          isHeavy: !isRapidVolley,
          isSpecial: p.isSpecial ?? true,
          allowNormalBlock: p.effectStyle === 'bullet' || isPingPong || p.behavior === 'egg',
          isMelee: false,
          color: p.color,
          hitX: p.x,
          hitY: p.y,
        });

        if (!isPingPong) {
          this.rings.push({
            x: p.x,
            y: p.y,
            radius: isRapidVolley ? 4 : 8,
            maxRadius: isRapidVolley ? 28 : 64,
            color: outcome === 'PARRY' ? '#ffe680' : p.color,
            lineWidth: isRapidVolley ? 2 : 3.5,
            life: isRapidVolley ? 10 : 18,
            maxLife: isRapidVolley ? 10 : 18,
          });
        }

        if (outcome === 'HIT' && p.behavior === 'egg') {
          this.particles.push(
            ...createBurstParticles(p.x, p.y, '#fef08a', 10, 1.2, 3.6, 0.14, 'square', '#ffffff')
          );
        }

        if (outcome === 'HIT' && p.effectStyle === 'bottle' && target.health > 0) {
          this.particles.push(
            ...createBurstParticles(p.x, p.y, '#10b981', 20, 1.8, 5.4, 0.14, 'spark', '#fef3c7')
          );
          this.floatingTexts.push({
            x: target.x,
            y: target.y - 68,
            vy: -0.85,
            text: '18+ BOTTLE SMASH!',
            color: '#10b981',
            life: 40,
            maxLife: 40,
          });
        }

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
              text: 'PROFILE 21! NO ATK!',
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
          } else if (p.statusEffect.kind === 'GLASSES_MISS') {
            target.glassesMissFrames = dur; // 10.0 seconds (600f) of 70% miss chance!
            this.particles.push(...createBurstParticles(p.x, p.y, '#38bdf8', 22, 1.6, 5.0, 0.04, 'star', '#ffffff'));
            this.floatingTexts.push({
              x: target.x,
              y: target.y - 68,
              vy: -0.75,
              text: 'NO GLASSES! 70% MISS!',
              color: '#38bdf8',
              life: 50,
              maxLife: 50,
            });
          }
        }

        // Boomerang Oreo, FRC Autonomous robot, and Papa Louie Homing Pizza persist across hits unless parried!
        if (p.behavior === 'homing_pizza' && outcome !== 'PARRY') {
          p.hitCooldown = 55;
        } else if ((p.behavior === 'boomerang' || p.behavior === 'frc_bot') && outcome !== 'PARRY') {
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
      for (const np of newlySpawned) {
        this.pushProjectileCapped(np);
      }
    }
  }

  private updateShockwaves(): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.x += s.vx;
      s.life--;

      const owner = this.fighters[s.ownerIndex];
      const ownerTeam = s.teamId ?? owner.teamId;
      const rect = { x: s.x - s.width / 2, y: s.y - s.height, w: s.width, h: s.height };

      for (const target of this.fighters) {
        if (
          target.playerIndex === s.ownerIndex ||
          target.teamId === ownerTeam ||
          target.state === 'KO' ||
          target.invulnerableFrames > 0
        ) {
          continue;
        }
        if (s.hitTargetIds?.includes(target.playerIndex)) continue;
        if (!this.is2v2 && s.hitApplied) continue;

        if (rectsOverlap(rect, target.getHurtbox())) {
          s.hitApplied = true;
          if (!s.hitTargetIds) s.hitTargetIds = [];
          s.hitTargetIds.push(target.playerIndex);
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
      }

      if (s.life <= 0 || s.x < STAGE_LEFT - 20 || s.x > STAGE_RIGHT + 20) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  /**
   * Detonates one of Tamir's bombs on direct hit, floor impact, or fuse expiration.
   * Renders a crisp 8-bit blast ring matching the 58px radial splash radius and applies
   * reduced falloff splash damage without ever double-hitting the same target.
   * Owner & teammates are always immune to friendly bomb damage.
   */
  private detonateBomb(p: Projectile, directHitTarget: Fighter | null): void {
    const splashRadius = 58;
    const directRadius = 22;
    const owner = this.fighters[p.ownerIndex];
    const ownerTeam = p.teamId ?? owner.teamId;
    const cx = p.x;
    const cy = Math.min(GROUND_Y - 6, p.y);

    this.sound.playSpecial('slam');
    this.screenShake = Math.max(this.screenShake, 5.5);

    // Outer blast ring matching the exact splash damage radius!
    this.rings.push({
      x: cx,
      y: cy,
      radius: 8,
      maxRadius: splashRadius,
      color: '#f97316',
      lineWidth: 3.5,
      life: 16,
      maxLife: 16,
    });
    // Crisp inner core flash ring
    this.rings.push({
      x: cx,
      y: cy,
      radius: 4,
      maxRadius: 28,
      color: '#fef08a',
      lineWidth: 3,
      life: 11,
      maxLife: 11,
    });
    this.particles.push(
      ...createBurstParticles(cx, cy - 2, '#ef4444', 20, 1.8, 5.4, 0.14, 'spark', '#fde047')
    );

    for (const target of this.fighters) {
      if (
        target.playerIndex === p.ownerIndex ||
        target.teamId === ownerTeam ||
        target.state === 'KO' ||
        target.invulnerableFrames > 0
      ) {
        continue;
      }

      const targetCenterX = target.x;
      const targetCenterY = target.y - 26;
      const dist = Math.hypot(targetCenterX - cx, targetCenterY - cy);

      if (directHitTarget === target || dist <= directRadius) {
        // Full direct-hit damage (never also applies splash on same detonation!)
        this.applyDamage(owner, target, {
          damage: p.damage,
          knockbackX: (target.x >= cx ? 1 : -1) * p.knockbackX,
          knockbackY: p.knockbackY,
          hitstunFrames: 18,
          hitstopFrames: 5,
          screenShake: 7,
          isHeavy: true,
          isSpecial: true,
          isMelee: false,
          color: '#ef4444',
          hitX: cx,
          hitY: cy - 10,
        });
      } else if (dist <= splashRadius) {
        // Reduced falloff AoE splash damage + light outward knockback
        const falloff = 1 - (dist - directRadius) / (splashRadius - directRadius);
        const splashMult = 0.48 + Math.max(0, Math.min(1, falloff)) * 0.28; // ~48%–76%
        const splashDmg = Math.max(4, Math.round(p.damage * splashMult));
        this.applyDamage(owner, target, {
          damage: splashDmg,
          knockbackX: (target.x >= cx ? 1 : -1) * (p.knockbackX * 0.58),
          knockbackY: p.knockbackY * 0.55,
          hitstunFrames: 11,
          hitstopFrames: 3,
          screenShake: 4,
          isHeavy: false,
          isSpecial: true,
          isMelee: false,
          color: '#fb923c',
          hitX: cx,
          hitY: cy - 10,
        });
      }
    }
  }

  /**
   * Shared screwdriver drill tick reused by both Toled's BEER_SCREWDRIVER special
   * and Pinto's CONTRACTOR_TENT intrusion counter-attack.
   */
  private applyScrewdriverDrillTick(caster: Fighter, target: Fighter, dmgOverride?: number): void {
    if (!this.isEnemy(caster, target)) return;
    const tickDmg =
      dmgOverride ??
      Math.max(
        4,
        Math.round((caster.config.specialMove.damage / 6) * caster.specialDamageMultiplier)
      );
    target.health = Math.max(0, target.health - tickDmg);
    this.stats[this.teamIndexOf(caster)].damageDealt += tickDmg;
    target.hitFlashFrames = 6;
    this.sound.playHit(false);
    this.screenShake = Math.max(this.screenShake, 2.4);
    this.particles.push(
      ...createBurstParticles(
        caster.x + caster.facing * 20,
        caster.y - 34,
        '#fde047',
        5,
        1.4,
        4.2,
        0.12,
        'spark',
        '#f97316'
      )
    );
    this.rings.push({
      x: target.x,
      y: target.y - 32,
      radius: 3,
      maxRadius: 24,
      color: '#f59e0b',
      lineWidth: 2,
      life: 10,
      maxLife: 10,
    });
    this.floatingTexts.push({
      x: target.x + (Math.random() - 0.5) * 14,
      y: target.y - 58,
      vy: -0.85,
      text: `-${tickDmg} DRILL!`,
      color: '#fbbf24',
      life: 24,
      maxLife: 24,
    });
    if (target.health <= 0) {
      this.triggerKo(target, caster.facing * 5.0, this.teamIndexOf(caster));
    }
  }

  /**
   * Updates persistent owner-tracked deployables:
   *  - Pinto's 5s Contractor Tent (heals owner/teammates inside; drills enemy intruders)
   *  - Yohan's Dual FRC Battery + sparking wire trap (2s stun + low DoT on enemies only)
   *  - Nuni's Flag House (heals owner/teammates only, never enemies)
   */
  private updateDeployables(): void {
    for (let i = this.deployables.length - 1; i >= 0; i--) {
      const d = this.deployables[i];
      const owner = this.fighters[d.ownerIndex];
      const allies = this.getTeammates(owner);
      const enemies = this.getOpponents(owner);
      d.lifeFrames--;
      if (d.lifeFrames <= 0) {
        if (d.kind === 'tent') {
          // Guarantee clean release of all tent/screwdriver locks on tent expiration!
          owner.pintoDrillFrames = 0;
          for (const opp of enemies) {
            if (owner.beerSeqPhase === 'NONE' && opp.beerDrillFrames > 0) {
              opp.beerDrillFrames = 0;
              if (opp.state === 'HITSTUN' && opp.hitstunFrames <= 0) {
                opp.setState('IDLE');
              }
            }
          }
        }
        this.particles.push(
          ...createBurstParticles(d.x, d.y - 18, d.kind === 'tent' ? '#fb923c' : '#fde047', 12, 1.0, 3.2, 0.08, 'dust', '#ffffff')
        );
        this.deployables.splice(i, 1);
        continue;
      }

      const halfW = d.width / 2;

      if (d.kind === 'tent') {
        const intruder =
          enemies.find(
            (opp) => opp.state !== 'KO' && Math.abs(opp.x - d.x) <= halfW && opp.y >= d.y - d.height
          ) ?? null;
        d.intruderActive = Boolean(intruder);

        // Release tent drill lock for any enemy outside the tent
        for (const opp of enemies) {
          const inside = opp.state !== 'KO' && Math.abs(opp.x - d.x) <= halfW && opp.y >= d.y - d.height;
          if (!inside && owner.beerSeqPhase === 'NONE' && opp.beerDrillFrames > 0) {
            opp.beerDrillFrames = 0;
            if (opp.state === 'HITSTUN' && opp.hitstunFrames <= 0) {
              opp.setState('IDLE');
            }
          }
        }
        if (!intruder && owner.beerSeqPhase === 'NONE') {
          owner.pintoDrillFrames = 0;
        }

        if (d.tickCooldown > 0) d.tickCooldown--;

        // Inside Tent (Owner & Teammates): steadily heal HP (clamped to maxHealth, respects 1-HP Sudden Death!)
        if (!this.config.houseRules.oneHpSuddenDeath && d.lifeFrames % 22 === 0) {
          for (const ally of allies) {
            const allyInside =
              ally.state !== 'KO' && Math.abs(ally.x - d.x) <= halfW && ally.y >= d.y - d.height;
            if (allyInside && ally.health < ally.maxHealth) {
              const healAmt = Math.min(4, ally.maxHealth - ally.health);
              ally.health += healAmt;
              this.floatingTexts.push({
                x: ally.x + (Math.random() - 0.5) * 12,
                y: ally.y - 56,
                vy: -0.65,
                text: `+${healAmt} HP`,
                color: '#7bf1a8',
                life: 22,
                maxLife: 22,
              });
              this.particles.push(
                ...createBurstParticles(ally.x, ally.y - 30, '#7bf1a8', 4, 0.6, 1.8, -0.05, 'plus', '#ffffff')
              );
            }
          }
        }

        // Enemy Intrusion: reuse Toled's screwdriver drill attack!
        if (intruder && d.tickCooldown <= 0 && intruder.invulnerableFrames <= 0) {
          d.tickCooldown = 20;
          owner.facing = intruder.x >= owner.x ? 1 : -1;
          owner.pintoDrillFrames = 24;
          intruder.beerDrillFrames = 24;
          this.applyScrewdriverDrillTick(owner, intruder);
        }
      } else if (d.kind === 'jamaican_singer') {
        // Caspi ("Hamakpitz"): 8-bit Jamaican singer plays music with floating pixel note particles!
        if (d.lifeFrames % 10 === 0) {
          this.particles.push({
            x: d.x + (Math.random() - 0.5) * 18,
            y: d.y - 44,
            vx: (Math.random() - 0.5) * 0.9,
            vy: -1.1 - Math.random() * 0.4,
            size: 4,
            color: d.lifeFrames % 30 === 0 ? '#ef4444' : d.lifeFrames % 20 === 0 ? '#facc15' : '#22c55e',
            life: 24,
            maxLife: 24,
            gravity: -0.02,
            shape: 'note',
            text: d.lifeFrames % 20 === 0 ? '♪' : '♫',
          });
        }
      } else if (d.kind === 'flag_house') {
        // Nuni ("The Right Winger"): persistent house next to the Israeli flag heals ONLY owner/teammates on a 6s (360f) cooldown!
        d.lifeFrames = Math.max(d.lifeFrames, 9999);
        if (d.tickCooldown > 0) d.tickCooldown--;
        if (d.tickCooldown <= 0 && !this.config.houseRules.oneHpSuddenDeath) {
          const healTarget = allies.find(
            (ally) =>
              ally.state !== 'KO' &&
              ally.health < ally.maxHealth &&
              Math.abs(ally.x - d.x) <= halfW + 10 &&
              ally.y >= d.y - 72
          );
          if (healTarget) {
            const healAmt = Math.min(22, healTarget.maxHealth - healTarget.health);
            healTarget.health += healAmt;
            d.tickCooldown = 360; // 6.0 second cooldown!
            this.sound.playPickup();
            this.floatingTexts.push({
              x: healTarget.x,
              y: healTarget.y - 64,
              vy: -0.75,
              text: `+${healAmt} HP!`,
              color: '#7bf1a8',
              life: 36,
              maxLife: 36,
            });
            this.particles.push(
              ...createBurstParticles(healTarget.x, healTarget.y - 32, '#7bf1a8', 14, 1.0, 3.2, -0.04, 'plus', '#60a5fa')
            );
          }
        }
      } else if (d.kind === 'battery_trap') {
        // Ambient sparking wire arcs
        if (d.lifeFrames % 7 === 0) {
          this.particles.push({
            x: d.x + (Math.random() - 0.5) * (d.width - 14),
            y: d.y - 6 - Math.random() * 8,
            vx: (Math.random() - 0.5) * 1.4,
            vy: -0.8 - Math.random() * 1.2,
            size: 2.5,
            color: d.lifeFrames % 14 === 0 ? '#fde047' : '#38bdf8',
            life: 10,
            maxLife: 10,
            gravity: 0.08,
            shape: 'spark',
          });
        }

        if (d.tickCooldown > 0) d.tickCooldown--;

        let zappedAny = false;
        for (const opp of enemies) {
          const oppOnTrap =
            opp.state !== 'KO' &&
            opp.invulnerableFrames <= 0 &&
            Math.abs(opp.x - d.x) <= halfW &&
            opp.y >= d.y - d.height;
          if (!oppOnTrap) continue;

          // 2.0s stun (120f) with per-target stun cooldown (180f) so trap never infinitely re-stun locks!
          if (opp.trapStunCooldownFrames <= 0) {
            opp.freezeFrames = Math.max(opp.freezeFrames, 120);
            opp.trapStunCooldownFrames = 180;
            opp.vx = 0;
            opp.setState('HITSTUN');
            this.sound.playSpecial('projectile');
            this.floatingTexts.push({
              x: opp.x,
              y: opp.y - 64,
              vy: -0.75,
              text: 'ZAPPED! 2s STUN',
              color: '#fde047',
              life: 38,
              maxLife: 38,
            });
          }
          // Low DoT while standing on the sparking wire
          if (d.tickCooldown <= 0) {
            zappedAny = true;
            const dotDmg = Math.max(2, Math.round(2 * owner.specialDamageMultiplier));
            opp.health = Math.max(0, opp.health - dotDmg);
            this.stats[this.teamIndexOf(owner)].damageDealt += dotDmg;
            opp.hitFlashFrames = 5;
            this.sound.playHit(false);
            this.floatingTexts.push({
              x: opp.x + (Math.random() - 0.5) * 12,
              y: opp.y - 52,
              vy: -0.65,
              text: `-${dotDmg} ZAP`,
              color: '#fde047',
              life: 20,
              maxLife: 20,
            });
            if (opp.health <= 0) {
              this.triggerKo(opp, (opp.x >= d.x ? 1 : -1) * 4.5, this.teamIndexOf(owner));
            }
          }
        }
        if (zappedAny) {
          d.tickCooldown = 25;
        }
      }
    }
  }

  private updateEffects(): void {
    if (this.rainFrames > 0) this.rainFrames--;
    if (this.flashbangFrames > 0) {
      this.flashbangFrames--;
      if (this.flashbangFrames === 0) this.flashbangOwnerIndex = null;
    }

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
    if (this.config.tutorialMode) return;

    const teamA = this.fighters.filter((f) => f.teamId === 'A');
    const teamB = this.fighters.filter((f) => f.teamId === 'B');

    const teamADead = teamA.every((f) => f.health <= 0 || f.state === 'KO');
    const teamBDead = teamB.every((f) => f.health <= 0 || f.state === 'KO');
    const timeUp = this.timerFrames <= 0;

    if (!teamADead && !teamBDead && !timeUp) return;

    // Close-health tie at 0 seconds extends cleanly into Sudden Death overtime!
    if (timeUp && !teamADead && !teamBDead) {
      const aPct = this.getTeamHealthPct('A');
      const bPct = this.getTeamHealthPct('B');
      if (Math.abs(aPct - bPct) < 0.08 && this.suddenDeathWallInset < SUDDEN_DEATH_MAX_INSET - 4) {
        this.timerFrames = 10 * FIXED_FPS;
        if (!this.suddenDeathActive) this.activateSuddenDeath();
        return;
      }
    }

    this.phase = 'ROUND_OVER';
    this.phaseFrames = 0;
    this.koSlowMoTick = 0;
    this.bananaRainFrames = 0;
    this.bananaRainOwnerIndex = null;
    this.bananaRainCooldown = 0;
    this.projectiles = this.projectiles.filter((pr) => pr.behavior !== 'banana_rain');

    let winner: 0 | 1 | null = null;
    if (teamADead && teamBDead) {
      this.roundEndReason = 'DRAW';
      winner = null;
    } else if (teamADead) {
      this.roundEndReason = 'KO';
      winner = 1;
    } else if (teamBDead) {
      this.roundEndReason = 'KO';
      winner = 0;
    } else {
      const aPct = this.getTeamHealthPct('A');
      const bPct = this.getTeamHealthPct('B');
      this.roundEndReason = 'TIME';
      if (Math.abs(aPct - bPct) < 0.001) {
        winner = null;
        this.roundEndReason = 'DRAW';
      } else {
        winner = aPct > bPct ? 0 : 1;
      }
    }

    this.lastRoundWinner = winner;
    if (winner !== null) {
      this.roundWins[winner]++;
      if (this.roundMaxDeficit[winner] >= 0.35) {
        this.stats[winner].comebackRoundWon = true;
      }
      const winPct = this.getTeamHealthPct(winner === 0 ? 'A' : 'B');
      if (!this.config.houseRules.oneHpSuddenDeath && winPct >= 0.85) {
        this.stats[winner].flawlessRoundWon = true;
      }
    }
  }
}
