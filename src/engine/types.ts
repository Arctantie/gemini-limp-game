export type SpecialMoveType =
  | 'PROJECTILE'
  | 'DASH_STRIKE'
  | 'AREA_SLAM'
  | 'UPPERCUT_LAUNCH'
  | 'BANANA_BUFF'
  | 'PHONE_VIDEO'
  | 'MEDICINE_DOT'
  | 'CARD_21_SILENCE'
  | 'VIBECODE_GLITCH'
  | 'EPILEPSY_FREEZE'
  | 'GORILLA_MODE'
  | 'GUITAR_NOTES'
  | 'BILBO_CHARGE'
  | 'LIAN_AIRSTRIKE'
  | 'OREO_BOOMERANG'
  | 'STINKY_RAIN'
  | 'CANADIAN_FLASHBANG'
  | 'FRC_AUTONOMOUS'
  | 'M16_BARRAGE'
  | 'BEER_SCREWDRIVER'
  | 'ROLLER_COASTER'
  | 'KIPA_BASH'
  | 'SKIP_CLASS'
  | 'HOMING_BOTTLE'
  | 'PROTEST_DRIVEBY'
  | 'MOTORCYCLE_BURNOUT'
  | 'CONTRACTOR_TENT'
  | 'FRC_BATTERY_TRAP'
  | 'OREO_MINES'
  | 'INSOMNIA_TRASH_TALK'
  | 'GLASSES_BLIND_THROW'
  | 'WOLT_ABULAFYA_DELIVERY'
  | 'GALACTUS_CHOMP'
  | 'FOOT_BITE_DEBILITATE'
  | 'PAPA_LOUIE_PIZZA'
  | 'AI_PROMPT_BURST'
  | 'PING_PONG_SWARM_60'
  | 'PARROT_EGG_FLOCK'
  | 'LATHE_SPEAR_THRUST'
  | 'JAMAICAN_DANCE_LOCK'
  | 'FLAG_TERRITORY_HOUSE'
  | 'SCAR_DOG_RIDE'
  | 'YOGA_DRAGON_BEAM'
  | 'CHISEL_MOG_BATTLE'
  | 'PODIUM_DEBATE';

export type EffectStyle =
  | 'fire'
  | 'electric'
  | 'earth'
  | 'starlight'
  | 'banana'
  | 'phone'
  | 'medicine'
  | 'card21'
  | 'gemini'
  | 'epilepsy'
  | 'gorilla'
  | 'guitar'
  | 'bilbo'
  | 'airstrike'
  | 'bomb'
  | 'oreo'
  | 'rain'
  | 'flashbang'
  | 'frc_bot'
  | 'bullet'
  | 'beer'
  | 'coaster'
  | 'kipa'
  | 'deadlock'
  | 'bottle'
  | 'protest_van'
  | 'protest_sign'
  | 'motorcycle'
  | 'tent'
  | 'battery_trap'
  | 'oreo_mine'
  | 'trash_talk'
  | 'glasses'
  | 'wolt_scooter'
  | 'pita'
  | 'galactus'
  | 'foot_bite'
  | 'pizza'
  | 'ai_prompt'
  | 'ping_pong'
  | 'parrot'
  | 'egg'
  | 'lathe'
  | 'jamaican'
  | 'flag_house'
  | 'scar_dog'
  | 'yoga_dragon'
  | 'chisel'
  | 'debate';

export interface FighterPalette {
  /** Primary torso / shirt hex color */
  shirt: string;
  /** Pants / shorts hex color */
  outfit: string;
  /** Shoes / sneakers hex color */
  shoes?: string;
  /** Gloves, aura, belt, and highlight hex color */
  accent: string;
  /** Optional skin tone hex color for arms & procedural fallback face */
  skin?: string;
  /** Optional hair hex color for procedural fallback face */
  hair?: string;
}

export type SpriteMode = 'head' | 'fullbody';
export type SpriteFacing = 'right' | 'left';

export interface SpriteOffset {
  x: number;
  y: number;
}

export interface FighterBuild {
  /** Body height multiplier (e.g. 0.94 to 1.10) */
  heightScale: number;
  /** Body width multiplier (e.g. 0.90 to 1.14) */
  widthScale: number;
}

export interface FighterStats {
  /** Movement speed & agility (1-10) */
  speed: number;
  /** Attack power & knockback multiplier (1-10) */
  power: number;
  /** Maximum health pool multiplier (1-10) */
  health: number;
}

export interface SpecialMoveConfig {
  /** Display name shown on character select and arcade callout banner */
  name: string;
  /** Reusable combat archetype handled by the modular special move engine */
  type: SpecialMoveType;
  /** Short flavor/mechanic summary */
  description: string;
  /** Base damage on clean hit (or total effect potency for buff/DoT specials) */
  damage: number;
  /** Minimum cooldown between uses in milliseconds */
  cooldownMs: number;
  /** Primary hex color for projectiles, trails, and particles */
  projectileColor: string;
  /** Visual particle / prop style preset */
  effectStyle: EffectStyle;
}

export interface FighterConfig {
  id: string;
  name: string;
  tagline: string;
  /** Path to custom transparent PNG sprite under public/characters/ (e.g. "characters/haitin.png") or data URL */
  spriteUrl: string;
  /** Optional separate portrait PNG for Character Select / HUD; defaults to spriteUrl */
  portraitUrl?: string;
  /** "head" composites the PNG head onto the animated 8-bit body; "fullbody" animates the full-body PNG directly */
  spriteMode: SpriteMode;
  /** Natural facing direction of the source PNG ("right" or "left") so mirroring stays accurate */
  facing: SpriteFacing;
  /** Optional render scale multiplier (default 1); decoupled from combat hitboxes/hurtboxes */
  spriteScale?: number;
  /** Optional render anchor offset in world units (default { x: 0, y: 0 }) */
  spriteOffset?: SpriteOffset;
  /** Optional body proportions so each friend has a distinct silhouette */
  build?: FighterBuild;
  palette: FighterPalette;
  stats: FighterStats;
  specialMove: SpecialMoveConfig;
  /** Default spoken intro line for pre-match dialogue (used when no specific rivalIntros override matches) */
  introLine?: string;
  /** Optional pool of default intro lines for variety */
  introLines?: string[];
  /** Optional 2-line rival banter keyed by opponent fighter id: [thisFighterLine, opponentReply] */
  rivalIntros?: Record<string, [string, string]>;
  /** Optional alternate skins (cosmetic portraits unlocked via Battle Pass) */
  altSkins?: Array<{ skinId: string; label: string; portrait: string }>;
  /** True for characters added at runtime via Quick Add modal (stored in localStorage) */
  isCustom?: boolean;
}

export type FighterState =
  | 'IDLE'
  | 'WALK'
  | 'JUMP'
  | 'LIGHT_ATTACK'
  | 'HEAVY_ATTACK'
  | 'COMBO_1'
  | 'COMBO_2'
  | 'COMBO_3'
  | 'AIR_ATTACK'
  | 'BLOCK'
  | 'PARRY_FLASH'
  | 'THROW'
  | 'THROWN'
  | 'DASH'
  | 'SPECIAL'
  | 'HITSTUN'
  | 'KO';

export type TeamId = 'A' | 'B';

export type SlotControl = 'HUMAN' | 'CPU';

export type MatchMode = 'CPU' | 'LOCAL_2P' | 'ONLINE_1V1' | 'TEAM_2V2' | 'ONLINE_2V2';

export type CpuDifficulty = 'easy' | 'medium' | 'hard';

export type StageId =
  | 'orna_classroom'
  | 'steampunk_lab'
  | 'nachson_class'
  | 'school_cafeteria'
  | 'auditorium'
  | 'smoking_area'
  | 'abulafia'
  | 'tiv_taam';

export interface HouseRules {
  lowGravity: boolean;
  hyperSpeed: boolean;
  infiniteMeter: boolean;
  oneHpSuddenDeath: boolean;
  stageHazardsOff: boolean;
}

export interface CampaignMatchModifiers {
  /** Carry-over starting HP ratio for P1 (e.g. 0.45..1.0) on Round 1 */
  p1StartHpRatio?: number;
  /** Bonus starting special meter for P1 (e.g. 50 from Energy Drink perk) */
  p1StartMeter?: number;
  /** Persistent run speed bonus for P1 (e.g. 0.1 from Fast Sneakers) */
  p1SpeedBonus?: number;
  /** Boss max HP multiplier for P2 (e.g. 1.15 or 1.20) */
  p2HpMult?: number;
  /** Starting special meter for P2 boss */
  p2StartMeter?: number;
  /** Extra special meter trickle rate for P2 boss */
  p2MeterRateMult?: number;
  /** Optional title badge displayed under P1 name in Pre-Match Intro */
  p1Title?: string;
  /** Optional title badge displayed under P2 name in Pre-Match Intro */
  p2Title?: string;
  /** Optional custom 2-beat intro banter override (used by Campaign chapters) */
  customIntro?: [string, string];
  /** Chapter number if this is a Campaign match */
  chapterNumber?: number;
}

export interface MatchConfig {
  mode: MatchMode;
  stageId: StageId;
  houseRules: HouseRules;
  cpuDifficulty?: CpuDifficulty;
  campaignModifiers?: CampaignMatchModifiers;
  /** Interactive Tutorial mode: disables round timeout/KO on dummy, skips rival intro */
  tutorialMode?: boolean;
  /** Per-slot control assignment for 2v2 mode: [TeamA-1, TeamA-2, TeamB-1, TeamB-2] */
  teamControls?: SlotControl[];
  /** Optional display-only account levels [P1, P2] shown in Pre-Match Intro badges */
  playerLevels?: [number | null, number | null];
}

export type MatchPhase =
  | 'RIVAL_INTRO'
  | 'ROUND_INTRO'
  | 'FIGHTING'
  | 'ROUND_OVER'
  | 'MATCH_OVER';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  light: boolean;
  heavy: boolean;
  block: boolean;
  special: boolean;
  /** Edge-triggered presses (true only on the frame the button was pressed) */
  jumpPressed: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  blockPressed: boolean;
  specialPressed: boolean;
  /** Directional dash trigger (-1 = dash left, 1 = dash right, 0 = none) */
  dashDir: -1 | 0 | 1;
  /** Close-range throw trigger (Light+Heavy simultaneously on PC, or Grab / double-Heavy on mobile) */
  throwPressed: boolean;
  /** True if any button was pressed this frame (used to skip Rival Intros) */
  anyPressed: boolean;
  /**
   * One-way platform drop-through trigger: fresh Down press on PC (`S` for P1 / `ArrowDown` for P2),
   * or a quick double-tap of the existing Block button on mobile. Only acts while standing on a platform.
   */
  dropPressed: boolean;
}

/** Visual theme of a one-way platform (rendered in `src/rendering/stageRenderer.ts`) */
export type PlatformStyle =
  | 'lab_shelf'
  | 'catwalk'
  | 'bakery_awning'
  | 'pita_counter'
  | 'lot_crate'
  | 'lot_gantry';

/**
 * Data-driven one-way platform. Fighters pass up through it while rising and land on it only when
 * descending from above its top surface. `x` is the left edge, `y` is the walkable top surface.
 */
export interface StagePlatform {
  id: string;
  x: number;
  y: number;
  width: number;
  style: PlatformStyle;
}

export interface LoadedFighterSprites {
  /** Direct transparent PNG image (or obvious initials silhouette fallback canvas if loading failed) */
  spriteSource: HTMLImageElement | HTMLCanvasElement;
  /** Direct portrait PNG image (or obvious initials silhouette fallback canvas if loading failed) */
  portraitSource: HTMLImageElement | HTMLCanvasElement;
  /** Natural pixel dimensions of the sprite source */
  spriteWidth: number;
  spriteHeight: number;
  /** Natural pixel dimensions of the portrait source */
  portraitWidth: number;
  portraitHeight: number;
  /** True when the sprite PNG loaded successfully; false when showing the missing-asset silhouette */
  spriteLoaded: boolean;
  /** True when the portrait PNG loaded successfully */
  portraitLoaded: boolean;
}

export type StatusEffectKind = 'POISON' | 'SILENCE' | 'GLITCH' | 'FREEZE' | 'GLASSES_MISS';

export type DropKind = 'HEAL' | 'FULL_METER' | 'SPEED_BOOST' | 'TRAP';

export interface ActiveDeployable {
  id: number;
  kind: 'tent' | 'battery_trap' | 'jamaican_singer' | 'flag_house';
  ownerIndex: number;
  teamId?: TeamId;
  x: number;
  y: number;
  width: number;
  height: number;
  lifeFrames: number;
  maxLifeFrames: number;
  /** Cooldown between heal or DoT ticks inside the deployable */
  tickCooldown: number;
  /** Whether Pinto is currently running the reused Toled screwdriver attack on an intruder */
  intruderActive?: boolean;
}

export interface MidRoundDrop {
  id: number;
  x: number;
  y: number;
  vy: number;
  kind: DropKind;
  phase: 'TELEGRAPH' | 'FALLING' | 'CRATE' | 'TRAP_ACTIVE';
  timerFrames: number;
  maxTimerFrames: number;
}

export interface Projectile {
  id: number;
  ownerIndex: number;
  teamId?: TeamId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  color: string;
  effectStyle: EffectStyle;
  lifeFrames: number;
  maxLifeFrames: number;
  facing: 1 | -1;
  isSpecial?: boolean;
  /** Optional specialized motion behavior for multi-pass/falling/flying/homing special entities */
  behavior?:
    | 'plane'
    | 'bomb'
    | 'boomerang'
    | 'frc_bot'
    | 'homing_bottle'
    | 'protest_van'
    | 'protest_sign'
    | 'oreo_mine'
    | 'glasses'
    | 'trash_talk'
    | 'wolt_scooter'
    | 'pita'
    | 'homing_pizza'
    | 'ping_pong'
    | 'parrot'
    | 'egg'
    | 'yoga_dragon'
    | 'chisel'
    | 'banana_rain';
  /** Remaining wall bounces for FRC autonomous robot sweeps */
  bouncesRemaining?: number;
  /** Temporary immunity frames between hits on multi-pass projectiles (Oreo / FRC robot) */
  hitCooldown?: number;
  /** Drop/spawn interval timer for Lian's Russian plane & Ziv Guy's protest van */
  dropCooldown?: number;
  /** Tracks whether Oreo boomerang has already reversed direction */
  turnaroundDone?: boolean;
  /** Optional text label rendered on protest signs & Yanai's trash-talk boxes */
  signLabel?: string;
  /** Optional per-frame gravity for arcing projectiles like protest signs / Oreo mines */
  gravity?: number;
  /** True once an Oreo mine has landed and armed on the floor */
  armed?: boolean;
  statusEffect?: {
    kind: StatusEffectKind;
    durationFrames: number;
    tickDamage?: number;
  };
}

export type ParticleShape = 'square' | 'spark' | 'star' | 'plus' | 'pill' | 'card' | 'code' | 'dust' | 'note';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape?: ParticleShape;
  text?: string;
}

export interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export interface SlashArc {
  x: number;
  y: number;
  facing: 1 | -1;
  radius: number;
  startAngle: number;
  endAngle: number;
  color: string;
  coreColor: string;
  thickness: number;
  life: number;
  maxLife: number;
}

export interface SuperFlash {
  x: number;
  y: number;
  color: string;
  secondaryColor: string;
  framesRemaining: number;
  totalFrames: number;
  style: EffectStyle;
}

export interface Shockwave {
  ownerIndex: number;
  teamId?: TeamId;
  x: number;
  y: number;
  vx: number;
  width: number;
  height: number;
  damage: number;
  color: string;
  life: number;
  maxLife: number;
  hitApplied: boolean;
  hitTargetIds?: number[];
  isSpecial?: boolean;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  color: string;
  alpha: number;
  state: FighterState;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface CalloutBanner {
  fighterName: string;
  moveName: string;
  color: string;
  playerIndex: number;
  teamId?: TeamId;
  framesRemaining: number;
  totalFrames: number;
}

export interface RivalIntroState {
  lines: [string, string];
  /** Active speaking beat: 0 = Player 1 / Team A speaks, 1 = Player 2 / Team B responds */
  speakerIndex: 0 | 1;
  /** Elapsed frames in the current speaking beat */
  beatFrames: number;
  /** Duration of each speaking beat in frames (~180 = 3.0s at 60 FPS) */
  beatDurationFrames: number;
  /** Number of characters revealed in the active speaker's line */
  revealedChars: number;
}

export interface PlayerMatchStats {
  damageDealt: number;
  parries: number;
  throwsLanded: number;
  specialsUsed: number;
  maxCombo: number;
  blockFrames: number;
  totalActiveFrames: number;
  lightAttacks: number;
  heavyAttacks: number;
  comebackRoundWon: boolean;
  flawlessRoundWon: boolean;
  kos: number;
}

export interface MatchBadge {
  label: string;
  color: string;
  description: string;
}

export interface MatchSummary {
  winnerIndex: 0 | 1 | null;
  roundWins: [number, number];
  stats: [PlayerMatchStats, PlayerMatchStats];
  badges: [MatchBadge[], MatchBadge[]];
  winStreaks: [number, number];
  is2v2?: boolean;
}
