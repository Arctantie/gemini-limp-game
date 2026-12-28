import {
  AIR_FRICTION,
  DROP_THROUGH_FRAMES,
  FIGHTER_HEIGHT,
  FIGHTER_WIDTH,
  FIXED_DT_MS,
  GRAVITY,
  GROUND_FRICTION,
  GROUND_Y,
  GUARD_MAX,
  JUMP_VELOCITY,
  LOW_FRICTION_SURFACE,
  PARRY_WINDOW_FRAMES,
  SPAWN_OFFSET_X,
  SPECIAL_METER_MAX,
  SPECIAL_METER_START,
  STAGE_LEFT,
  STAGE_RIGHT,
  STAGE_WIDTH,
} from './constants';
import { findLandingPlatform, isOverPlatform } from './platforms';
import type { FighterConfig, FighterState, Rect, StagePlatform, TeamId } from './types';

export interface ActiveHitbox {
  rect: Rect;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstunFrames: number;
  hitstopFrames: number;
  screenShake: number;
  isHeavy: boolean;
  isSpecial: boolean;
  color: string;
}

export class Fighter {
  public readonly playerIndex: number;
  public readonly teamId: TeamId;
  public readonly spawnX: number;
  public readonly spawnFacing: 1 | -1;
  public readonly config: FighterConfig;

  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1;

  public state: FighterState = 'IDLE';
  public stateFrame = 0;
  public animTick = 0;

  public maxHealth: number;
  public health: number;
  public displayHealth: number;

  public specialMeter: number = SPECIAL_METER_START;
  public specialCooldownMs = 0;

  // === BLOCK FATIGUE, PARRY & DASH ===
  public guardMeter: number = GUARD_MAX;
  public guardRegenDelay = 0;
  public guardBrokenFrames = 0;
  /** Frames continuously holding BLOCK since press (<= PARRY_WINDOW_FRAMES triggers Perfect Parry!) */
  public blockHoldFrames = 0;
  /** True only for a fresh Block button press; consumed on parry or release so holding Block never auto-parries repeat hits. */
  public parryReadyFromFreshPress = false;
  public parryFlashFrames = 0;
  public dashCooldownFrames = 0;
  public dashDir: 1 | -1 = 1;
  /** Queued next combo hit when Light is tapped during COMBO_1 / COMBO_2 cancel window */
  public comboBuffered = false;
  /** Updated each frame so mobile UI can show contextual Grab button when close */
  public inThrowRange = false;

  public hitstunFrames = 0;
  public hitFlashFrames = 0;
  public invulnerableFrames = 0;

  // === STATUS EFFECTS & BUFFS ===
  /** Banana power-up remaining frames (5s = 300 frames: regen + 1.38x damage) */
  public bananaBuffFrames = 0;
  /** Rx Medicine DoT remaining frames (4.5s = 270 frames) */
  public poisonFrames = 0;
  public poisonTickDamage = 3;
  /** Card 21 Silence remaining frames (4.5s = 270 frames: cannot attack or use specials) */
  public silenceFrames = 0;
  /** Gemini Vibecode Glitch remaining frames (4.0s = 240 frames: lag rubber-band + dmg) */
  public glitchFrames = 0;
  public glitchAnchorX = 0;
  public glitchTickDamage = 3;
  /** Mid-Round Drop Speed Boost remaining frames (6.0s = 360 frames) */
  public speedBoostFrames = 0;
  /** Epilepsy Attack Freeze remaining frames (4.0s = 240 frames: completely frozen!) */
  public freezeFrames = 0;
  /** Shaked's Gorilla Mode remaining frames (5.5s = 330 frames: 1.5x dmg + pierces shields!) */
  public gorillaModeFrames = 0;
  /** Evyatar's Stinky Rain hypnosis: enemy involuntarily turns around and runs away! */
  public fleeFrames = 0;
  /** Evyatar's own smelly aura timer during rain */
  public stinkFrames = 0;
  /** Wajchberg's / Micha's Flashbang blind timer on opponent */
  public blindFrames = 0;
  /** Wajchberg's blinding pure-white glow timer */
  public whiteGlowFrames = 0;
  /** Micha's delayed flashbang countdown (triggers 2s flashbang right after 1s kipa stun ends!) */
  public pendingFlashbangFrames = 0;
  /** Asaf's permanent 1.4x damage buff from University branch of Skip Class (persists all round!) */
  public universityBuff = false;
  /** Asaf's active 50/50 Skip Class branch */
  public skipClassBranch: 'NONE' | 'DEADLOCK' | 'UNIVERSITY' = 'NONE';
  /** Toled's Beer & Screwdriver sequence phase (caster side) */
  public beerSeqPhase: 'NONE' | 'LURE' | 'DRINK' | 'DRILL' = 'NONE';
  public beerSeqTimer = 0;
  /** Opponent hypnotized to walk toward Toled for a beer */
  public beerLureFrames = 0;
  /** Opponent drinking a beer with Toled (1.0s = 60 frames) */
  public beerDrinkFrames = 0;
  /** Opponent getting drilled by Toled's screwdriver (2.0s = 120 frames) */
  public beerDrillFrames = 0;
  /** Matan's active roller coaster cart charge & captured rider flags */
  public coasterActive = false;
  public coasterRidingWithEnemy = false;
  /** Opponent trapped riding inside Matan's roller coaster cart until wall impact */
  public coasterTrappedFrames = 0;
  /** Mild haze/slow timer when lingering in The Smoking Area's drifting smoke cloud */
  public smokeHazeFrames = 0;
  /** Shahar Shoam's 10s (600f) vision debuff: 70% chance every attack misses! */
  public glassesMissFrames = 0;
  /** Per-target stun immunity cooldown so Yohan's FRC battery trap cannot infinitely re-stun */
  public trapStunCooldownFrames = 0;
  /** True strictly during wind-up i-frames of Sagi, Pinto, and Yanai specials for subtle outline flash */
  public specialInvulnActive = false;
  /** Pinto's active reused Toled screwdriver counter-attack frames when enemy intrudes inside tent */
  public pintoDrillFrames = 0;
  /** True while Sagi is actively executing the motorcycle burnout against a close enemy */
  public motoBurnoutActive = false;
  /** Opponent pinned horizontally flat beneath Sagi's rear motorcycle tire during burnout */
  public motoPinnedFrames = 0;
  /** Run-only movement speed bonus from Campaign Fast Sneakers perk (+0.10 per stack) */
  public campaignSpeedBonus = 0;
  /** 3-second cooldown frames remaining after any grab/throw attempt (hit or whiff) */
  public throwCooldownFrames = 0;

  // === NEW ROSTER SPECIAL STATES ===
  /** Peleg (Galactus): remaining frames scaled up as a giant */
  public galactusScaleFrames = 0;
  /** Peleg (Galactus): remaining frames actively chewing a caught opponent */
  public galactusChewFrames = 0;
  /** Opponent trapped/hidden inside Peleg's Galactus Chomp state */
  public eatenByGalactusFrames = 0;
  /** Amit Haimi: remaining frames holding & biting the opponent's feet */
  public footBiteActiveFrames = 0;
  /** Opponent lifted by Amit Haimi during Foot Bite */
  public footBiteLiftedFrames = 0;
  /** Opponent debuffed by Amit Haimi's Foot Bite (~3.5s slow + no jump) */
  public footDebuffFrames = 0;
  /** Amitai: remaining frames until delayed AI Prompt Burst detonates on this fighter (~7s) */
  public aiPromptFrames = 0;
  /** Amitai: stored damage for the pending AI Prompt Burst */
  public aiPromptDamage = 0;
  /** Amitai: caster playerIndex for stats/KO credit (-1 when none) */
  public aiPromptCasterIndex = -1;
  /** Single-target lock/cutscene pairing indices (-1 when unlocked) for 4-fighter safety */
  public lockedTargetIndex = -1;
  public lockedByIndex = -1;
  /** Scope: remaining frames working on the 8-bit lathe (invincible wind-up) */
  public latheWindupFrames = 0;
  /** Scope: remaining frames thrusting the very long machined metal rod */
  public latheThrustFrames = 0;
  /** Caspi: undodgeable 3.5s dance-lock debuff (can move freely, cannot attack/grab/special) */
  public danceLockFrames = 0;
  /** Oliver: 7.0s riding his small blonde pixel dog "Scar" with free movement + ramming attacks */
  public scarRideFrames = 0;
  /** Oliver: per-target hit cooldown frames between Scar ram hits */
  public scarRamCooldownFrames = 0;
  /** Wexler: 3.0s Mog Battle lock-in frames on both fighters when chisel lands */
  public mogBattleFrames = 0;
  /** Wexler: true on the fighter performing the mog (caster) */
  public mogBattleWinner = false;
  /** Stoller: 5.0s Podium Debate lock-in frames on both fighters */
  public debateFrames = 0;
  /** Stoller: true on Stoller (winner of the debate) */
  public debateWinner = false;

  /** Prevents the same attack swing from landing more than once */
  public attackHasConnected = false;
  /** Tracks whether a special move's one-shot trigger already fired */
  public specialActionTriggered = false;

  public comboCount = 0;
  public comboResetTimer = 0;

  // === ONE-WAY PLATFORM STATE ===
  private grounded = true;
  private onPlatform = false;
  /** Remaining frames where one-way platforms are ignored after pressing Down to drop through (~200ms) */
  public dropThroughFrames = 0;

  constructor(playerIndex: number, config: FighterConfig, teamId?: TeamId, spawnX?: number) {
    this.playerIndex = playerIndex;
    this.teamId = teamId ?? (playerIndex === 0 ? 'A' : 'B');
    this.config = config;
    this.spawnFacing = this.teamId === 'A' ? 1 : -1;
    this.spawnX =
      spawnX ??
      (this.teamId === 'A'
        ? STAGE_WIDTH / 2 - SPAWN_OFFSET_X
        : STAGE_WIDTH / 2 + SPAWN_OFFSET_X);
    // Rebalanced ~1.85x base HP for 25-45s back-and-forth rounds while preserving stat spread
    this.maxHealth = Math.round(145 + config.stats.health * 10);
    this.health = this.maxHealth;
    this.displayHealth = this.maxHealth;
    this.x = this.spawnX;
    this.y = GROUND_Y;
    this.facing = this.spawnFacing;
  }

  public resetForRound(oneHpSuddenDeath = false, infiniteMeter = false): void {
    this.maxHealth = oneHpSuddenDeath ? 1 : Math.round(145 + this.config.stats.health * 10);
    this.x = this.spawnX;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.grounded = true;
    this.onPlatform = false;
    this.dropThroughFrames = 0;
    this.facing = this.spawnFacing;
    this.state = 'IDLE';
    this.stateFrame = 0;
    this.health = this.maxHealth;
    this.displayHealth = this.maxHealth;
    this.specialMeter = infiniteMeter ? SPECIAL_METER_MAX : SPECIAL_METER_START;
    this.specialCooldownMs = 0;
    this.guardMeter = GUARD_MAX;
    this.guardRegenDelay = 0;
    this.guardBrokenFrames = 0;
    this.blockHoldFrames = 0;
    this.parryReadyFromFreshPress = false;
    this.parryFlashFrames = 0;
    this.dashCooldownFrames = 0;
    this.throwCooldownFrames = 0;
    this.comboBuffered = false;
    this.inThrowRange = false;
    this.hitstunFrames = 0;
    this.hitFlashFrames = 0;
    this.invulnerableFrames = 0;
    this.bananaBuffFrames = 0;
    this.poisonFrames = 0;
    this.silenceFrames = 0;
    this.glitchFrames = 0;
    this.speedBoostFrames = 0;
    this.freezeFrames = 0;
    this.gorillaModeFrames = 0;
    this.fleeFrames = 0;
    this.stinkFrames = 0;
    this.blindFrames = 0;
    this.whiteGlowFrames = 0;
    this.pendingFlashbangFrames = 0;
    this.universityBuff = false;
    this.skipClassBranch = 'NONE';
    this.beerSeqPhase = 'NONE';
    this.beerSeqTimer = 0;
    this.beerLureFrames = 0;
    this.beerDrinkFrames = 0;
    this.beerDrillFrames = 0;
    this.coasterActive = false;
    this.coasterRidingWithEnemy = false;
    this.coasterTrappedFrames = 0;
    this.smokeHazeFrames = 0;
    this.glassesMissFrames = 0;
    this.trapStunCooldownFrames = 0;
    this.specialInvulnActive = false;
    this.pintoDrillFrames = 0;
    this.motoBurnoutActive = false;
    this.motoPinnedFrames = 0;
    this.galactusScaleFrames = 0;
    this.galactusChewFrames = 0;
    this.eatenByGalactusFrames = 0;
    this.footBiteActiveFrames = 0;
    this.footBiteLiftedFrames = 0;
    this.footDebuffFrames = 0;
    this.aiPromptFrames = 0;
    this.aiPromptDamage = 0;
    this.aiPromptCasterIndex = -1;
    this.lockedTargetIndex = -1;
    this.lockedByIndex = -1;
    this.latheWindupFrames = 0;
    this.latheThrustFrames = 0;
    this.danceLockFrames = 0;
    this.scarRideFrames = 0;
    this.scarRamCooldownFrames = 0;
    this.mogBattleFrames = 0;
    this.mogBattleWinner = false;
    this.debateFrames = 0;
    this.debateWinner = false;
    this.glitchAnchorX = this.x;
    this.attackHasConnected = false;
    this.specialActionTriggered = false;
    this.comboCount = 0;
    this.comboResetTimer = 0;
  }

  public get isGrounded(): boolean {
    return this.grounded;
  }

  public get isOnPlatform(): boolean {
    return this.grounded && this.onPlatform;
  }

  public applyNetGrounding(grounded: boolean, onPlatform: boolean): void {
    this.grounded = grounded;
    this.onPlatform = onPlatform;
  }

  public get canBlock(): boolean {
    return this.guardBrokenFrames <= 0 && this.guardMeter > 0;
  }

  public get canStartBlock(): boolean {
    return this.guardBrokenFrames <= 0 && this.guardMeter >= 10;
  }

  public get isInParryWindow(): boolean {
    return (
      this.state === 'BLOCK' &&
      this.parryReadyFromFreshPress &&
      this.blockHoldFrames <= PARRY_WINDOW_FRAMES
    );
  }

  public get isGuardBroken(): boolean {
    return this.guardBrokenFrames > 0;
  }

  public get isSilenced(): boolean {
    return this.silenceFrames > 0;
  }

  public get isGlitched(): boolean {
    return this.glitchFrames > 0;
  }

  public get isFrozen(): boolean {
    return this.freezeFrames > 0;
  }

  public get isFleeing(): boolean {
    return this.fleeFrames > 0;
  }

  public get isStinky(): boolean {
    return this.stinkFrames > 0;
  }

  public get isBlinded(): boolean {
    return this.blindFrames > 0;
  }

  public get hasWhiteGlow(): boolean {
    return this.whiteGlowFrames > 0;
  }

  public get hasBananaBuff(): boolean {
    return this.bananaBuffFrames > 0;
  }

  public get hasGorillaMode(): boolean {
    return this.gorillaModeFrames > 0;
  }

  public get hasSpeedBoost(): boolean {
    return this.speedBoostFrames > 0;
  }

  public get isBeerLocked(): boolean {
    return this.beerLureFrames > 0 || this.beerDrinkFrames > 0 || this.beerDrillFrames > 0;
  }

  public get isCoasterTrapped(): boolean {
    return this.coasterTrappedFrames > 0;
  }

  public get isEatenByGalactus(): boolean {
    return this.eatenByGalactusFrames > 0;
  }

  public get isFootBiteLifted(): boolean {
    return this.footBiteLiftedFrames > 0;
  }

  public get hasFootDebuff(): boolean {
    return this.footDebuffFrames > 0;
  }

  public get isDanceLocked(): boolean {
    return this.danceLockFrames > 0;
  }

  public get isRidingScar(): boolean {
    return this.scarRideFrames > 0;
  }

  public get isInMogBattle(): boolean {
    return this.mogBattleFrames > 0;
  }

  public get isInDebate(): boolean {
    return this.debateFrames > 0;
  }

  public get moveSpeed(): number {
    let speed = 1.55 + this.config.stats.speed * 0.19;
    if (this.speedBoostFrames > 0) speed *= 1.38;
    if (this.scarRideFrames > 0) speed *= 1.28;
    if (this.gorillaModeFrames > 0) speed *= 1.12;
    if (this.glitchFrames > 0) speed *= 0.58;
    if (this.smokeHazeFrames > 0) speed *= 0.74;
    if (this.footDebuffFrames > 0) speed *= 0.48;
    if (this.campaignSpeedBonus > 0) speed *= 1 + this.campaignSpeedBonus;
    return speed;
  }

  public get powerMultiplier(): number {
    let mult = 0.72 + this.config.stats.power * 0.052;
    if (this.bananaBuffFrames > 0) mult *= 1.6;
    if (this.gorillaModeFrames > 0) mult *= 1.5;
    if (this.universityBuff) mult *= 1.4;
    return mult;
  }

  /** Multiplier applied specifically to special move abilities (Asaf's permanent 1.4x University buff!) */
  public get specialDamageMultiplier(): number {
    return this.universityBuff ? 1.4 : 1.0;
  }

  public canUseSpecial(meterCost: number): boolean {
    return (
      !this.isSilenced &&
      !this.isDanceLocked &&
      !this.isFrozen &&
      !this.isFleeing &&
      !this.isBeerLocked &&
      !this.isCoasterTrapped &&
      !this.isEatenByGalactus &&
      !this.isFootBiteLifted &&
      !this.isInMogBattle &&
      !this.isInDebate &&
      this.specialMeter >= meterCost &&
      this.specialCooldownMs <= 0 &&
      (this.state === 'IDLE' || this.state === 'WALK' || this.state === 'JUMP')
    );
  }

  public canDash(): boolean {
    return (
      !this.isFrozen &&
      !this.isFleeing &&
      !this.isBeerLocked &&
      !this.isCoasterTrapped &&
      !this.isEatenByGalactus &&
      !this.isFootBiteLifted &&
      !this.isInMogBattle &&
      !this.isInDebate &&
      this.dashCooldownFrames <= 0 &&
      (this.state === 'IDLE' || this.state === 'WALK' || this.state === 'JUMP' || this.state === 'BLOCK')
    );
  }

  public setState(next: FighterState): void {
    const prev = this.state;
    this.state = next;
    this.stateFrame = 0;
    if (prev === 'SPECIAL' && next !== 'SPECIAL') {
      this.coasterActive = false;
      this.coasterRidingWithEnemy = false;
      this.beerSeqPhase = 'NONE';
      this.beerSeqTimer = 0;
      this.skipClassBranch = 'NONE';
      this.galactusScaleFrames = 0;
      this.galactusChewFrames = 0;
      this.footBiteActiveFrames = 0;
      this.latheWindupFrames = 0;
      this.latheThrustFrames = 0;
    }
    if (
      next === 'LIGHT_ATTACK' ||
      next === 'HEAVY_ATTACK' ||
      next === 'COMBO_1' ||
      next === 'COMBO_2' ||
      next === 'COMBO_3' ||
      next === 'AIR_ATTACK' ||
      next === 'THROW' ||
      next === 'SPECIAL'
    ) {
      this.attackHasConnected = false;
      this.specialActionTriggered = false;
      this.comboBuffered = false;
    }
    if (next === 'BLOCK') {
      this.blockHoldFrames = 0;
    }
    if (next !== 'SPECIAL') {
      this.specialInvulnActive = false;
      this.motoBurnoutActive = false;
    }
  }

  public gainMeter(amount: number): void {
    this.specialMeter = Math.min(SPECIAL_METER_MAX, this.specialMeter + amount);
  }

  public getHurtbox(): Rect {
    const crouchAdjust = this.state === 'BLOCK' ? 7 : 0;
    const h = FIGHTER_HEIGHT - crouchAdjust;
    return {
      x: this.x - FIGHTER_WIDTH / 2,
      y: this.y - h,
      w: FIGHTER_WIDTH,
      h,
    };
  }

  public getActiveMeleeHitbox(): ActiveHitbox | null {
    if (this.attackHasConnected) return null;

    // 3-Hit Light Auto-Combo (rebalanced for longer, rewarding exchanges)
    if ((this.state === 'COMBO_1' || this.state === 'LIGHT_ATTACK') && this.stateFrame >= 4 && this.stateFrame <= 8) {
      const w = 24;
      const h = 16;
      const hx = this.facing === 1 ? this.x + 6 : this.x - 6 - w;
      return {
        rect: { x: hx, y: this.y - 42, w, h },
        damage: Math.max(4, Math.round(6 * this.powerMultiplier)),
        knockbackX: 2.0,
        knockbackY: 0,
        hitstunFrames: 14,
        hitstopFrames: 3,
        screenShake: this.hasBananaBuff ? 3 : 1.5,
        isHeavy: false,
        isSpecial: false,
        color: this.hasBananaBuff ? '#ffb703' : '#fff3b0',
      };
    }

    if (this.state === 'COMBO_2' && this.stateFrame >= 4 && this.stateFrame <= 9) {
      const w = 27;
      const h = 18;
      const hx = this.facing === 1 ? this.x + 6 : this.x - 6 - w;
      return {
        rect: { x: hx, y: this.y - 40, w, h },
        damage: Math.max(5, Math.round(7.5 * this.powerMultiplier)),
        knockbackX: 2.5,
        knockbackY: -0.8,
        hitstunFrames: 15,
        hitstopFrames: 4,
        screenShake: this.hasBananaBuff ? 4 : 2.5,
        isHeavy: false,
        isSpecial: false,
        color: this.hasBananaBuff ? '#ffb703' : '#ffe680',
      };
    }

    if (this.state === 'COMBO_3' && this.stateFrame >= 6 && this.stateFrame <= 12) {
      const w = 34;
      const h = 22;
      const hx = this.facing === 1 ? this.x + 6 : this.x - 6 - w;
      return {
        rect: { x: hx, y: this.y - 42, w, h },
        damage: Math.max(8, Math.round(11.5 * this.powerMultiplier)),
        knockbackX: 6.4,
        knockbackY: -3.5,
        hitstunFrames: 22,
        hitstopFrames: 6,
        screenShake: 5.5,
        isHeavy: true,
        isSpecial: false,
        color: this.config.palette.accent,
      };
    }

    if (this.state === 'AIR_ATTACK' && this.stateFrame >= 4 && this.stateFrame <= 13) {
      const w = 32;
      const h = 28;
      const hx = this.facing === 1 ? this.x + 2 : this.x - 2 - w;
      return {
        rect: { x: hx, y: this.y - 24, w, h },
        damage: Math.max(6, Math.round(9.5 * this.powerMultiplier)),
        knockbackX: 4.0,
        knockbackY: -2.0,
        hitstunFrames: 17,
        hitstopFrames: 4,
        screenShake: 3.5,
        isHeavy: false,
        isSpecial: false,
        color: this.config.palette.accent,
      };
    }

    if (this.state === 'HEAVY_ATTACK' && this.stateFrame >= 8 && this.stateFrame <= 14) {
      const w = 32;
      const h = 22;
      const hx = this.facing === 1 ? this.x + 6 : this.x - 6 - w;
      return {
        rect: { x: hx, y: this.y - 38, w, h },
        damage: Math.max(9, Math.round(13.5 * this.powerMultiplier)),
        knockbackX: this.hasBananaBuff ? 6.6 : 5.6,
        knockbackY: -3.0,
        hitstunFrames: 20,
        hitstopFrames: this.hasBananaBuff ? 7 : 5,
        screenShake: this.hasBananaBuff ? 6.5 : 4.5,
        isHeavy: true,
        isSpecial: false,
        color: this.hasBananaBuff ? '#ffb703' : this.config.palette.accent,
      };
    }

    if (this.state === 'SPECIAL') {
      const sp = this.config.specialMove;
      const scaledDmg = Math.max(
        10,
        Math.round(sp.damage * (0.78 + this.config.stats.power * 0.032) * this.specialDamageMultiplier)
      );

      if (sp.type === 'KIPA_BASH' && this.stateFrame >= 8 && this.stateFrame <= 24) {
        const w = 36;
        const h = 42;
        const hx = this.facing === 1 ? this.x + 2 : this.x - 2 - w;
        return {
          rect: { x: hx, y: this.y - 46, w, h },
          damage: Math.max(12, Math.round(sp.damage * this.specialDamageMultiplier)),
          knockbackX: 3.2,
          knockbackY: -1.4,
          hitstunFrames: 60, // 1.0s stun before the 2.0s flashbang fires!
          hitstopFrames: 8,
          screenShake: 7,
          isHeavy: true,
          isSpecial: true,
          color: '#38bdf8',
        };
      }

      if (sp.type === 'VIBECODE_GLITCH' && this.stateFrame >= 16 && this.stateFrame <= 148) {
        // Eitan fires a thin, far-reaching horizontal laser beam across the arena (~2.2s active duration)!
        const w = 640;
        const h = 14;
        const hx = this.facing === 1 ? this.x + 14 : this.x - 14 - w;
        return {
          rect: { x: hx, y: this.y - 40, w, h },
          damage: Math.max(
            14,
            Math.round(sp.damage * 0.72 * this.specialDamageMultiplier)
          ),
          knockbackX: 4.8,
          knockbackY: -2.0,
          hitstunFrames: 24,
          hitstopFrames: 8,
          screenShake: 8,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }

      if (sp.type === 'DASH_STRIKE' && this.stateFrame >= 6 && this.stateFrame <= 18) {
        const w = 34;
        const h = 38;
        const hx = this.facing === 1 ? this.x - 2 : this.x + 2 - w;
        return {
          rect: { x: hx, y: this.y - 46, w, h },
          damage: scaledDmg,
          knockbackX: 6.8,
          knockbackY: -3.8,
          hitstunFrames: 24,
          hitstopFrames: 7,
          screenShake: 6,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }

      if (sp.type === 'UPPERCUT_LAUNCH' && this.stateFrame >= 5 && this.stateFrame <= 16) {
        const w = 28;
        const h = 46;
        const hx = this.facing === 1 ? this.x + 2 : this.x - 2 - w;
        return {
          rect: { x: hx, y: this.y - 58, w, h },
          damage: scaledDmg,
          knockbackX: 4.4,
          knockbackY: -7.5,
          hitstunFrames: 26,
          hitstopFrames: 8,
          screenShake: 7,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }

      if (sp.type === 'AREA_SLAM' && this.stateFrame >= 16 && this.stateFrame <= 24 && this.isGrounded) {
        return {
          rect: { x: this.x - 38, y: this.y - 26, w: 76, h: 26 },
          damage: scaledDmg,
          knockbackX: 6.2,
          knockbackY: -5.2,
          hitstunFrames: 25,
          hitstopFrames: 7,
          screenShake: 8,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }

      if (sp.type === 'LATHE_SPEAR_THRUST' && this.stateFrame >= 153 && this.stateFrame <= 167) {
        // Scope thrusts a very long, sharp machined metal rod horizontally across huge range!
        const w = 285;
        const h = 18;
        const hx = this.facing === 1 ? this.x + 8 : this.x - 8 - w;
        return {
          rect: { x: hx, y: this.y - 40, w, h },
          damage: Math.max(18, Math.round(sp.damage * this.specialDamageMultiplier)),
          knockbackX: 8.4,
          knockbackY: -3.2,
          hitstunFrames: 26,
          hitstopFrames: 8,
          screenShake: 9,
          isHeavy: true,
          isSpecial: true,
          color: sp.projectileColor,
        };
      }
    }

    return null;
  }

  public tickTimersAndPhysics(
    gravityMultiplier = 1.0,
    isLowFriction = false,
    minX = STAGE_LEFT,
    maxX = STAGE_RIGHT,
    infiniteMeter = false,
    platforms: readonly StagePlatform[] = []
  ): void {
    this.animTick++;
    this.stateFrame++;

    if (this.specialCooldownMs > 0) {
      this.specialCooldownMs = Math.max(0, this.specialCooldownMs - FIXED_DT_MS);
    }
    if (this.hitFlashFrames > 0) this.hitFlashFrames--;
    if (this.invulnerableFrames > 0) this.invulnerableFrames--;
    if (this.parryFlashFrames > 0) this.parryFlashFrames--;
    if (this.dashCooldownFrames > 0) this.dashCooldownFrames--;
    if (this.throwCooldownFrames > 0) this.throwCooldownFrames--;
    if (this.speedBoostFrames > 0) this.speedBoostFrames--;
    if (this.dropThroughFrames > 0) this.dropThroughFrames--;
    if (this.glassesMissFrames > 0) this.glassesMissFrames--;
    if (this.trapStunCooldownFrames > 0) this.trapStunCooldownFrames--;
    if (this.pintoDrillFrames > 0) this.pintoDrillFrames--;
    if (this.beerDrillFrames > 0) this.beerDrillFrames--;
    if (this.beerDrinkFrames > 0) this.beerDrinkFrames--;
    if (this.beerLureFrames > 0) this.beerLureFrames--;
    if (this.motoPinnedFrames > 0) this.motoPinnedFrames--;
    if (this.galactusScaleFrames > 0) this.galactusScaleFrames--;
    if (this.footDebuffFrames > 0) this.footDebuffFrames--;
    if (this.footBiteLiftedFrames > 0) this.footBiteLiftedFrames--;
    if (this.latheThrustFrames > 0) this.latheThrustFrames--;
    if (this.danceLockFrames > 0) this.danceLockFrames--;
    if (this.scarRideFrames > 0) this.scarRideFrames--;
    if (this.scarRamCooldownFrames > 0) this.scarRamCooldownFrames--;

    if (this.state === 'BLOCK') {
      this.blockHoldFrames++;
    }

    if (this.comboResetTimer > 0) {
      this.comboResetTimer--;
      if (this.comboResetTimer === 0) this.comboCount = 0;
    }

    // Smooth trailing health bar decay
    if (this.displayHealth > this.health) {
      this.displayHealth = Math.max(this.health, this.displayHealth - 1.1);
    } else {
      this.displayHealth = this.health;
    }

    if (infiniteMeter) {
      this.specialMeter = SPECIAL_METER_MAX;
    } else if (this.state !== 'KO' && this.state !== 'SPECIAL') {
      // Proportional slow trickle so specials remain rare across longer rounds
      this.gainMeter(0.022);
    }

    // Apply horizontal velocity & stage bounds first so platform edge tests use current x
    const prevY = this.y;
    this.x += this.vx;
    if (this.x < minX) {
      this.x = minX;
      if (this.vx < 0) this.vx = 0;
    } else if (this.x > maxX) {
      this.x = maxX;
      if (this.vx > 0) this.vx = 0;
    }

    // Apply vertical velocity
    this.y += this.vy;

    // One-way platform & ground collision:
    // 1. Rising (vy < 0) always passes cleanly upward through one-way platforms.
    // 2. Descending (vy >= 0) lands on a platform ONLY if feet crossed from above its top surface
    //    (prevY <= plat.y && y >= plat.y) and drop-through is not active.
    if (this.vy < 0) {
      this.grounded = false;
      this.onPlatform = false;
    } else {
      let landedPlatform: StagePlatform | null = null;
      if (this.dropThroughFrames <= 0 && platforms.length > 0) {
        if (this.onPlatform && this.vy === 0) {
          // Stay supported while still horizontally over the platform we're standing on
          for (const p of platforms) {
            if (Math.abs(p.y - prevY) < 1 && isOverPlatform(p, this.x)) {
              landedPlatform = p;
              break;
            }
          }
        } else {
          landedPlatform = findLandingPlatform(platforms, this.x, prevY, this.y);
        }
      }

      if (landedPlatform) {
        this.y = landedPlatform.y;
        this.vy = 0;
        this.grounded = true;
        this.onPlatform = true;
      } else if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.grounded = true;
        this.onPlatform = false;
      } else {
        this.grounded = false;
        this.onPlatform = false;
      }
    }

    if (!this.grounded) {
      this.vy += GRAVITY * gravityMultiplier;
      this.vx *= AIR_FRICTION;
    } else if (this.state !== 'WALK' && this.state !== 'SPECIAL' && this.state !== 'DASH') {
      const friction = isLowFriction && !this.onPlatform ? LOW_FRICTION_SURFACE : GROUND_FRICTION;
      this.vx *= friction;
      if (Math.abs(this.vx) < 0.08) this.vx = 0;
    }
  }

  public startJump(): void {
    if (!this.grounded) return;
    this.vy = JUMP_VELOCITY;
    this.grounded = false;
    this.onPlatform = false;
    this.setState('JUMP');
  }

  public startDropThrough(): void {
    if (!this.isOnPlatform) return;
    this.dropThroughFrames = DROP_THROUGH_FRAMES;
    this.grounded = false;
    this.onPlatform = false;
    this.y += 2;
    this.vy = Math.max(this.vy, 1.5);
    this.setState('JUMP');
  }
}
