import type { FighterConfig, MatchMode } from '../engine/types';
import { findAltSkinReward } from './battlePass';
import { findChallengeForFighter, WIN_CHALLENGE_TARGET } from './challenges';

export const PROGRESSION_STORAGE_KEY = 'aviv_showdown_progression_v1';
export const MIN_ACCOUNT_LEVEL = 1;
export const MAX_ACCOUNT_LEVEL = 50;

export const MATCH_XP_WIN = 100;
export const MATCH_XP_LOSS = 25;
export const MATCH_XP_DRAW = 40;
export const MATCH_XP_ONLINE_BONUS = 25;
export const MATCH_XP_CAMPAIGN_BONUS = 35;

export interface ProgressionData {
  totalXp: number;
  level: number;
  claimedPassTiers: number[];
  selectedAltSkins: Record<string, string | null>;
  characterWins: Record<string, number>;
  completedChallenges: string[];
}

export interface XpBreakdownLine {
  label: string;
  amount: number;
  kind: 'match' | 'bonus' | 'challenge';
}

export interface MatchXpOutcome {
  previousXp: number;
  newXp: number;
  xpEarned: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  isMaxLevel: boolean;
  breakdown: XpBreakdownLine[];
  completedChallengeLabel: string | null;
  characterWinsAfter: number | null;
}

/**
 * XP required to advance from `level` to `level + 1`.
 * Levels 1–4 are fast (just a few matches), ramping smoothly up to Level 50.
 */
export function getXpForNextLevel(level: number): number {
  const clamped = Math.max(MIN_ACCOUNT_LEVEL, Math.min(MAX_ACCOUNT_LEVEL, Math.floor(level)));
  if (clamped >= MAX_ACCOUNT_LEVEL) return 0;
  if (clamped === 1) return 80;
  if (clamped === 2) return 110;
  if (clamped === 3) return 150;
  if (clamped === 4) return 190;
  if (clamped === 5) return 240;
  return Math.round(240 + (clamped - 5) * 32 + Math.pow(clamped - 5, 1.35) * 6);
}

/**
 * Cumulative total XP required to reach `level`.
 */
export function getTotalXpForLevel(level: number): number {
  const clamped = Math.max(MIN_ACCOUNT_LEVEL, Math.min(MAX_ACCOUNT_LEVEL, Math.floor(level)));
  let total = 0;
  for (let lv = 1; lv < clamped; lv++) {
    total += getXpForNextLevel(lv);
  }
  return total;
}

export function computeLevelFromTotalXp(totalXp: number): number {
  const safeXp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = MIN_ACCOUNT_LEVEL;
  let remaining = safeXp;
  while (level < MAX_ACCOUNT_LEVEL) {
    const need = getXpForNextLevel(level);
    if (remaining < need) break;
    remaining -= need;
    level++;
  }
  return Math.max(MIN_ACCOUNT_LEVEL, Math.min(MAX_ACCOUNT_LEVEL, level));
}

export interface LevelProgressInfo {
  level: number;
  isMaxLevel: boolean;
  xpInLevel: number;
  xpNeeded: number;
  progressRatio: number; // 0..1
}

export function getLevelProgressInfo(totalXp: number): LevelProgressInfo {
  const safeXp = Math.max(0, Math.floor(Number(totalXp) || 0));
  const level = computeLevelFromTotalXp(safeXp);
  if (level >= MAX_ACCOUNT_LEVEL) {
    return {
      level: MAX_ACCOUNT_LEVEL,
      isMaxLevel: true,
      xpInLevel: 0,
      xpNeeded: 0,
      progressRatio: 1,
    };
  }
  const floorXp = getTotalXpForLevel(level);
  const xpNeeded = getXpForNextLevel(level);
  const xpInLevel = Math.max(0, Math.min(xpNeeded, safeXp - floorXp));
  return {
    level,
    isMaxLevel: false,
    xpInLevel,
    xpNeeded,
    progressRatio: xpNeeded > 0 ? xpInLevel / xpNeeded : 1,
  };
}

function createDefaultProgression(): ProgressionData {
  return {
    totalXp: 0,
    level: MIN_ACCOUNT_LEVEL,
    claimedPassTiers: [1],
    selectedAltSkins: {},
    characterWins: {},
    completedChallenges: [],
  };
}

function syncUnlockedTiers(data: ProgressionData): void {
  const set = new Set<number>(
    data.claimedPassTiers.filter((t) => Number.isFinite(t) && t >= 1 && t <= MAX_ACCOUNT_LEVEL)
  );
  for (let t = 1; t <= data.level; t++) {
    set.add(t);
  }
  data.claimedPassTiers = Array.from(set).sort((a, b) => a - b);
}

export function loadProgression(): ProgressionData {
  const defaults = createDefaultProgression();
  try {
    const raw = window.localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ProgressionData>;
    const totalXp = Math.max(0, Math.floor(Number(parsed.totalXp) || 0));
    const level = computeLevelFromTotalXp(totalXp);

    const selectedAltSkins: Record<string, string | null> = {};
    if (parsed.selectedAltSkins && typeof parsed.selectedAltSkins === 'object') {
      for (const [k, v] of Object.entries(parsed.selectedAltSkins)) {
        if (typeof k === 'string' && (typeof v === 'string' || v === null)) {
          selectedAltSkins[k] = v;
        }
      }
    }

    const characterWins: Record<string, number> = {};
    if (parsed.characterWins && typeof parsed.characterWins === 'object') {
      for (const [k, v] of Object.entries(parsed.characterWins)) {
        const n = Math.floor(Number(v) || 0);
        if (typeof k === 'string' && n > 0) {
          characterWins[k] = n;
        }
      }
    }

    const completedChallenges = Array.isArray(parsed.completedChallenges)
      ? Array.from(new Set(parsed.completedChallenges.filter((c): c is string => typeof c === 'string')))
      : [];

    const claimedPassTiers = Array.isArray(parsed.claimedPassTiers)
      ? parsed.claimedPassTiers.map((t) => Math.floor(Number(t) || 0))
      : [];

    const data: ProgressionData = {
      totalXp,
      level,
      claimedPassTiers,
      selectedAltSkins,
      characterWins,
      completedChallenges,
    };
    syncUnlockedTiers(data);
    return data;
  } catch {
    return defaults;
  }
}

export function saveProgression(data: ProgressionData): void {
  data.level = computeLevelFromTotalXp(data.totalXp);
  syncUnlockedTiers(data);
  try {
    window.localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

export function getSelectedAltSkinId(
  data: ProgressionData,
  fighterId: string
): string | null {
  const skinId = data.selectedAltSkins[fighterId] ?? null;
  if (!skinId) return null;
  const entry = findAltSkinReward(fighterId, skinId);
  if (!entry || data.level < entry.tier) return null;
  return skinId;
}

export function setSelectedAltSkin(
  data: ProgressionData,
  fighterId: string,
  skinId: string | null
): void {
  if (skinId === null) {
    data.selectedAltSkins[fighterId] = null;
  } else {
    const entry = findAltSkinReward(fighterId, skinId);
    if (!entry || data.level < entry.tier) return;
    data.selectedAltSkins[fighterId] = skinId;
  }
  saveProgression(data);
}

/**
 * Returns the active portrait URL for a fighter, respecting any unlocked alt skin
 * selected by the player (and falling back safely to default portrait/spriteUrl).
 */
export function resolveFighterPortraitUrl(
  fighter: FighterConfig,
  data?: ProgressionData
): string | null {
  const prog = data ?? loadProgression();
  const skinId = getSelectedAltSkinId(prog, fighter.id);
  if (!skinId) return null;
  const passEntry = findAltSkinReward(fighter.id, skinId);
  if (passEntry) return passEntry.reward.portrait;
  const fighterAlt = fighter.altSkins?.find((s) => s.skinId === skinId);
  return fighterAlt?.portrait ?? null;
}

export interface RecordMatchXpParams {
  didWin: boolean;
  isDraw: boolean;
  mode: MatchMode;
  isCampaign: boolean;
  fighterId: string;
}

/**
 * Awards XP at the end of a completed match, increments per-character wins,
 * auto-completes the Win 3 challenge (+250 XP) on the 3rd win, and persists to localStorage.
 */
export function recordCompletedMatchXp(
  data: ProgressionData,
  params: RecordMatchXpParams
): MatchXpOutcome {
  const previousXp = Math.max(0, Math.floor(data.totalXp));
  const previousLevel = computeLevelFromTotalXp(previousXp);
  const breakdown: XpBreakdownLine[] = [];

  if (params.isDraw) {
    breakdown.push({ label: 'MATCH DRAW', amount: MATCH_XP_DRAW, kind: 'match' });
  } else if (params.didWin) {
    breakdown.push({ label: 'MATCH WIN', amount: MATCH_XP_WIN, kind: 'match' });
  } else {
    breakdown.push({ label: 'MATCH PLAYED', amount: MATCH_XP_LOSS, kind: 'match' });
  }

  if (params.mode === 'ONLINE_1V1') {
    breakdown.push({ label: 'ONLINE BONUS', amount: MATCH_XP_ONLINE_BONUS, kind: 'bonus' });
  } else if (params.isCampaign && params.didWin) {
    breakdown.push({ label: 'CAMPAIGN BONUS', amount: MATCH_XP_CAMPAIGN_BONUS, kind: 'bonus' });
  }

  let completedChallengeLabel: string | null = null;
  let characterWinsAfter: number | null = null;

  if (params.didWin && params.fighterId) {
    const prevWins = data.characterWins[params.fighterId] ?? 0;
    const nextWins = prevWins + 1;
    data.characterWins[params.fighterId] = nextWins;
    characterWinsAfter = nextWins;

    const challenge = findChallengeForFighter(params.fighterId);
    if (
      challenge &&
      nextWins >= WIN_CHALLENGE_TARGET &&
      !data.completedChallenges.includes(challenge.id)
    ) {
      data.completedChallenges.push(challenge.id);
      completedChallengeLabel = challenge.label;
      breakdown.push({
        label: `CHALLENGE: ${challenge.label}`,
        amount: challenge.xpReward,
        kind: 'challenge',
      });
    }
  }

  const xpEarned = breakdown.reduce((sum, item) => sum + item.amount, 0);
  data.totalXp = previousXp + xpEarned;
  data.level = computeLevelFromTotalXp(data.totalXp);
  syncUnlockedTiers(data);
  saveProgression(data);

  return {
    previousXp,
    newXp: data.totalXp,
    xpEarned,
    previousLevel,
    newLevel: data.level,
    leveledUp: data.level > previousLevel,
    isMaxLevel: data.level >= MAX_ACCOUNT_LEVEL,
    breakdown,
    completedChallengeLabel,
    characterWinsAfter,
  };
}
