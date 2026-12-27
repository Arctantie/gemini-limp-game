import type { FighterConfig } from '../engine/types';
import { ROSTER } from '../fighters/roster';
import {
  CAMPAIGN_BOSS_IDS,
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_TITLES,
  type CampaignPerkId,
  type CampaignTitleBadge,
} from './chapters';

const CAMPAIGN_STORAGE_KEY = 'aviv_showdown_campaign_v1';

export interface ActiveCampaignRun {
  fighterId: string;
  currentChapter: number; // 1..8
  /** Current carry-over HP ratio (0.35..1.0) between chapters */
  hpRatio: number;
  /** Starting meter for the next chapter (0 or 50 from Energy Drink) */
  nextStartMeter: number;
  /** Cumulative movement speed bonus (e.g. 0.1 per Fast Sneakers stack, capped at 0.35) */
  speedBonus: number;
  /** Perks picked during this run */
  pickedPerks: CampaignPerkId[];
}

export interface CampaignSaveData {
  /** Highest unlocked chapter number (1..8) */
  unlockedChapter: number;
  /** Best star rating (1..3) per chapter number */
  chapterStars: Record<number, number>;
  /** Fighter IDs unlocked for use in Campaign Mode */
  campaignUnlockedCharacters: string[];
  /** Unlocked Title Badge IDs */
  unlockedTitles: string[];
  /** Currently equipped Title Badge ID (or null) */
  activeTitle: string | null;
  /** Active in-progress run for Resume support */
  activeRun: ActiveCampaignRun | null;
}

function getDefaultStarterCharacterIds(): string[] {
  const bossSet = new Set(CAMPAIGN_BOSS_IDS);
  return ROSTER.map((f) => f.id).filter((id) => !bossSet.has(id));
}

function createDefaultSave(): CampaignSaveData {
  return {
    unlockedChapter: 1,
    chapterStars: {},
    campaignUnlockedCharacters: getDefaultStarterCharacterIds(),
    unlockedTitles: [],
    activeTitle: null,
    activeRun: null,
  };
}

export function loadCampaignSave(): CampaignSaveData {
  const defaults = createDefaultSave();
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CampaignSaveData>;
    const starterSet = new Set(defaults.campaignUnlockedCharacters);
    if (Array.isArray(parsed.campaignUnlockedCharacters)) {
      for (const id of parsed.campaignUnlockedCharacters) {
        if (typeof id === 'string') starterSet.add(id);
      }
    }
    const chapterStars: Record<number, number> = {};
    if (parsed.chapterStars && typeof parsed.chapterStars === 'object') {
      for (const [k, v] of Object.entries(parsed.chapterStars)) {
        const ch = Number(k);
        const st = Number(v);
        if (ch >= 1 && ch <= CAMPAIGN_CHAPTERS.length && st >= 1 && st <= 3) {
          chapterStars[ch] = Math.round(st);
        }
      }
    }
    const save: CampaignSaveData = {
      unlockedChapter: Math.max(
        1,
        Math.min(CAMPAIGN_CHAPTERS.length, Number(parsed.unlockedChapter) || 1)
      ),
      chapterStars,
      campaignUnlockedCharacters: Array.from(starterSet),
      unlockedTitles: Array.isArray(parsed.unlockedTitles)
        ? parsed.unlockedTitles.filter((t): t is string => typeof t === 'string')
        : [],
      activeTitle: typeof parsed.activeTitle === 'string' ? parsed.activeTitle : null,
      activeRun:
        parsed.activeRun &&
        typeof parsed.activeRun === 'object' &&
        typeof parsed.activeRun.fighterId === 'string'
          ? {
              fighterId: parsed.activeRun.fighterId,
              currentChapter: Math.max(
                1,
                Math.min(CAMPAIGN_CHAPTERS.length, Number(parsed.activeRun.currentChapter) || 1)
              ),
              hpRatio: Math.max(0.25, Math.min(1, Number(parsed.activeRun.hpRatio) || 1)),
              nextStartMeter: Math.max(0, Math.min(100, Number(parsed.activeRun.nextStartMeter) || 0)),
              speedBonus: Math.max(0, Math.min(0.4, Number(parsed.activeRun.speedBonus) || 0)),
              pickedPerks: Array.isArray(parsed.activeRun.pickedPerks)
                ? parsed.activeRun.pickedPerks
                : [],
            }
          : null,
    };
    reconcileTitleUnlocks(save);
    return save;
  } catch {
    return defaults;
  }
}

export function saveCampaignSave(data: CampaignSaveData): void {
  try {
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function getTotalCampaignStars(data: CampaignSaveData): number {
  let total = 0;
  for (const ch of CAMPAIGN_CHAPTERS) {
    total += data.chapterStars[ch.chapterNumber] ?? 0;
  }
  return total;
}

export function reconcileTitleUnlocks(data: CampaignSaveData): CampaignTitleBadge[] {
  const totalStars = getTotalCampaignStars(data);
  const newlyUnlocked: CampaignTitleBadge[] = [];
  for (const badge of CAMPAIGN_TITLES) {
    if (totalStars >= badge.minStars && !data.unlockedTitles.includes(badge.id)) {
      data.unlockedTitles.push(badge.id);
      newlyUnlocked.push(badge);
    }
  }
  // Auto-equip highest unlocked title if none equipped yet
  if (!data.activeTitle && data.unlockedTitles.length > 0) {
    data.activeTitle = data.unlockedTitles[data.unlockedTitles.length - 1];
  }
  return newlyUnlocked;
}

export function getActiveCampaignTitleBadge(data?: CampaignSaveData): CampaignTitleBadge | null {
  const save = data ?? loadCampaignSave();
  if (!save.activeTitle) return null;
  return CAMPAIGN_TITLES.find((t) => t.id === save.activeTitle) ?? null;
}

export function getActiveCampaignTitleText(data?: CampaignSaveData): string | undefined {
  return getActiveCampaignTitleBadge(data)?.name;
}

export function isFighterUnlockedInCampaign(
  fighter: FighterConfig,
  save: CampaignSaveData
): boolean {
  if (fighter.isCustom) return true;
  return save.campaignUnlockedCharacters.includes(fighter.id);
}

export interface ChapterClearOutcome {
  starsEarned: 1 | 2 | 3;
  isNewBestStars: boolean;
  unlockedOpponentId: string | null;
  newlyUnlockedTitles: CampaignTitleBadge[];
  completedCampaign: boolean;
}

export function recordChapterVictory(
  save: CampaignSaveData,
  chapterNumber: number,
  opponentId: string,
  starsEarned: 1 | 2 | 3,
  remainingHpRatio: number
): ChapterClearOutcome {
  const prevStars = save.chapterStars[chapterNumber] ?? 0;
  const isNewBestStars = starsEarned > prevStars;
  if (isNewBestStars) {
    save.chapterStars[chapterNumber] = starsEarned;
  }

  let unlockedOpponentId: string | null = null;
  if (!save.campaignUnlockedCharacters.includes(opponentId)) {
    save.campaignUnlockedCharacters.push(opponentId);
    unlockedOpponentId = opponentId;
  }

  if (chapterNumber < CAMPAIGN_CHAPTERS.length && save.unlockedChapter <= chapterNumber) {
    save.unlockedChapter = chapterNumber + 1;
  }

  const newlyUnlockedTitles = reconcileTitleUnlocks(save);
  const completedCampaign = chapterNumber >= CAMPAIGN_CHAPTERS.length;

  if (save.activeRun) {
    if (completedCampaign) {
      save.activeRun = null;
    } else {
      // Carry over remaining HP (floored at 45% so players aren't doomed before picking Snack Break)
      save.activeRun.hpRatio = Math.max(0.45, Math.min(1, remainingHpRatio));
      save.activeRun.nextStartMeter = 0;
      save.activeRun.currentChapter = chapterNumber + 1;
    }
  }

  saveCampaignSave(save);
  return {
    starsEarned,
    isNewBestStars,
    unlockedOpponentId,
    newlyUnlockedTitles,
    completedCampaign,
  };
}

export function applyRunPerk(save: CampaignSaveData, perkId: CampaignPerkId): void {
  if (!save.activeRun) return;
  save.activeRun.pickedPerks.push(perkId);
  if (perkId === 'SNACK_BREAK') {
    save.activeRun.hpRatio = Math.min(1, save.activeRun.hpRatio + 0.35);
  } else if (perkId === 'ENERGY_DRINK') {
    save.activeRun.nextStartMeter = 50;
  } else if (perkId === 'FAST_SNEAKERS') {
    save.activeRun.speedBonus = Math.min(0.4, Number((save.activeRun.speedBonus + 0.1).toFixed(2)));
  }
  saveCampaignSave(save);
}
