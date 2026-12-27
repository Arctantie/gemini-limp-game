export type SpecialMoveType =
  | 'PROJECTILE'
  | 'DASH_STRIKE'
  | 'AREA_SLAM'
  | 'UPPERCUT_LAUNCH'
  | 'BANANA_BUFF'
  | 'PHONE_VIDEO'
  | 'MEDICINE_DOT'
  | 'CARD_21_SILENCE'
  | 'VIBECODE_GLITCH';

export type EffectStyle =
  | 'fire'
  | 'electric'
  | 'earth'
  | 'starlight'
  | 'banana'
  | 'phone'
  | 'medicine'
  | 'card21'
  | 'gemini';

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

export interface FaceCrop {
  /** Normalized horizontal center of the face (0 = left, 0.5 = center, 1 = right) */
  x: number;
  /** Normalized vertical center of the face (0 = top, 0.42 = upper-center, 1 = bottom) */
  y: number;
  /** Zoom multiplier into the face region (1.0 = full square, >1.0 = tighter crop) */
  zoom: number;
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
  /** Path to image under public/characters/ or a base64 data URL (fallback logs warning if missing) */
  photoUrl: string;
  /** Optional face framing crop for centering and zooming onto the friend's face */
  faceCrop?: FaceCrop;
  /** Optional body proportions so each friend has a distinct silhouette */
  build?: FighterBuild;
  palette: FighterPalette;
  stats: FighterStats;
  specialMove: SpecialMoveConfig;
  /** True for characters added at runtime via Quick Add modal (stored in localStorage) */
  isCustom?: boolean;
}

export type FighterState =
  | 'IDLE'
  | 'WALK'
  | 'JUMP'
  | 'LIGHT_ATTACK'
  | 'HEAVY_ATTACK'
  | 'BLOCK'
  | 'SPECIAL'
  | 'HITSTUN'
  | 'KO';

export type MatchMode = 'CPU' | 'LOCAL_2P';

export type MatchPhase =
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
  specialPressed: boolean;
}

export interface PixelatedAvatar {
  /** 72x72 crisp retro portrait for Character Select & HUD */
  portraitCanvas: HTMLCanvasElement;
  /** 56x56 masked & outlined head sprite for the animated fighter body */
  headCanvas: HTMLCanvasElement;
  /** True when loaded from an actual photo; false when using procedural fallback */
  fromPhoto: boolean;
}

export type StatusEffectKind = 'POISON' | 'SILENCE' | 'GLITCH';

export interface Projectile {
  id: number;
  ownerIndex: 0 | 1;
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
  statusEffect?: {
    kind: StatusEffectKind;
    durationFrames: number;
    tickDamage?: number;
  };
}

export type ParticleShape = 'square' | 'spark' | 'star' | 'plus' | 'pill' | 'card' | 'code' | 'dust';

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
  ownerIndex: 0 | 1;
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
  playerIndex: 0 | 1;
  framesRemaining: number;
  totalFrames: number;
}
