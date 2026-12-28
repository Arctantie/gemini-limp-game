import type {
  CalloutBanner,
  FighterState,
  FloatingText,
  HouseRules,
  ImpactRing,
  MatchPhase,
  MatchSummary,
  MidRoundDrop,
  Particle,
  Projectile,
  RivalIntroState,
  Shockwave,
  SlashArc,
  StageId,
  SuperFlash,
} from '../engine/types';
import type { ActiveHazard } from '../stages/hazards';

export type NetRole = 'HOST' | 'GUEST';
export type OnlineScreen = 'SELECT' | 'STAGE_SELECT' | 'MATCH';

/** Unambiguous 5-character room code alphabet (omits 0/O and 1/I). */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const PEER_ID_PREFIX = 'aviv-showdown-';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function toPeerId(code: string): string {
  return `${PEER_ID_PREFIX}${sanitizeRoomCode(code)}`;
}

/** One-shot audio events forwarded from Host -> Guest inside state snapshots. */
export type NetSfxEvent =
  | 'light'
  | 'heavy'
  | 'hit'
  | 'hitHeavy'
  | 'block'
  | 'parry'
  | 'dash'
  | 'throw'
  | 'pickup'
  | 'suddenDeath'
  | 'hazardWarn'
  | 'hazardHit'
  | 'jump'
  | 'roundStart'
  | 'fight'
  | 'ko'
  | 'victory'
  | 'dialogue0'
  | 'dialogue1'
  | 'sp_special'
  | 'sp_slam'
  | 'sp_dash'
  | 'sp_projectile'
  | 'sp_uppercut';

/** Compact fighter snapshot broadcast at ~30 Hz from Host to Guest. */
export interface FighterSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fac: 1 | -1;
  st: FighterState;
  sf: number;
  at: number;
  hp: number;
  mhp: number;
  dhp: number;
  sp: number;
  scd: number;
  gm: number;
  gbf: number;
  bhf: number;
  pff: number;
  dcf: number;
  dd: 1 | -1;
  itr: boolean;
  hsf: number;
  hff: number;
  inv: number;
  bbf: number;
  pf: number;
  slf: number;
  glf: number;
  sbf: number;
  frf: number;
  gmf: number;
  flf: number;
  stf: number;
  blf: number;
  wgf: number;
  pfb: number;
  uni: boolean;
  scb: 'NONE' | 'DEADLOCK' | 'UNIVERSITY';
  bsp: 'NONE' | 'LURE' | 'DRINK' | 'DRILL';
  blure: number;
  bdrk: number;
  bdrl: number;
  cst: boolean;
  cstr: boolean;
  cstt: number;
  smk?: number;
  glmf?: number;
  sinv?: boolean;
  pdrl?: number;
  mburn?: boolean;
  mpin?: number;
  tcd?: number;
  gsc?: number;
  gch?: number;
  eat?: number;
  fba?: number;
  fbl?: number;
  fdb?: number;
  aip?: number;
  lwu?: number;
  lth?: number;
  dnl?: number;
  scr?: number;
  mog?: number;
  mogw?: boolean;
  deb?: number;
  debw?: boolean;
  cc: number;
  gnd: boolean;
  op: boolean;
}

/** Compact authoritative match state snapshot sent ~25-30 Hz by Host. */
export interface MatchStateSnapshot {
  t: number;
  ph: MatchPhase;
  pf: number;
  rn: number;
  rw: [number, number];
  tm: number;
  sd: boolean;
  wi: number;
  sh: number;
  rf: number;
  fb: number;
  fbs: 'canadian' | 'kipa';
  fbo?: number | null;
  lw: 0 | 1 | null;
  mw: 0 | 1 | null;
  rer: 'KO' | 'TIME' | 'DRAW';
  ri: RivalIntroState | null;
  co: CalloutBanner | null;
  sf: SuperFlash | null;
  f: FighterSnapshot[];
  pr: Projectile[];
  dp?: import('../engine/types').ActiveDeployable[];
  sw: Shockwave[];
  hz: ActiveHazard[];
  dr: MidRoundDrop[];
  sfx: NetSfxEvent[];
  rings: ImpactRing[];
  slashes: SlashArc[];
  texts: FloatingText[];
  bursts: Particle[];
  summary?: MatchSummary;
}

/** Lightweight Guest -> Host input packet (sent on change + periodic heartbeat). */
export interface GuestInputPacket {
  type: 'GUEST_INPUT';
  seq: number;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  light: boolean;
  heavy: boolean;
  block: boolean;
  special: boolean;
  dash: -1 | 0 | 1;
  grab: boolean;
  /** Latched edge triggers since last packet so fast taps are never lost over WebRTC jitter */
  upTap?: boolean;
  downTap?: boolean;
  lightTap?: boolean;
  heavyTap?: boolean;
  blockTap?: boolean;
  specialTap?: boolean;
}

export interface LobbyStatePacket {
  type: 'LOBBY_STATE';
  screen: OnlineScreen;
  p1Id: string;
  p2Id: string;
  p1Ready: boolean;
  p2Ready: boolean;
  stageId: StageId;
  houseRules: HouseRules;
  matchSeq: number;
  rematchPending?: boolean;
  onlineFormat?: '1v1' | '2v2';
  /** Ready flags for guest slots 1..3 (index = slot - 1). */
  guestReady?: boolean[];
  /** Currently connected guest slots (1..3). */
  guestSlots?: number[];
  teamA2Id?: string;
  teamB2Id?: string;
  /** Optional display-only Account Levels synced for lobby/intro badges */
  p1Level?: number;
  p2Level?: number;
}

export type NetMessage =
  | { type: 'HELLO'; role: NetRole; level?: number }
  | LobbyStatePacket
  | { type: 'GUEST_PICK'; fighterId: string; ready: boolean; level?: number }
  | GuestInputPacket
  | { type: 'STATE_SNAP'; snap: MatchStateSnapshot }
  | { type: 'ADVANCE_INTRO'; skipAll?: boolean }
  | { type: 'REMATCH_REQ'; from: NetRole }
  | { type: 'LEAVE'; reason?: string };
