import { getLevelBadge, isBadgeMilestoneLevel, type BadgeTierId } from './badges';

export interface AltSkinReward {
  type: 'altSkin';
  fighterId: string;
  skinId: string;
  label: string;
  portrait: string;
}

export interface BadgeReward {
  type: 'badge';
  badgeId: BadgeTierId;
  label: string;
  icon: string;
  color: string;
}

export interface PlaceholderReward {
  type: 'placeholder';
  label: string;
}

export type BattlePassReward = AltSkinReward | BadgeReward | PlaceholderReward;

export interface BattlePassTier {
  tier: number;
  reward: BattlePassReward;
}

/**
 * ============================================================================
 * AVIV SHOWDOWN — DATA-DRIVEN BATTLE PASS (TIERS 1–50)
 * ============================================================================
 * Tied directly to Account Level: reaching Level Y unlocks Tier Y.
 * No playable characters are locked behind Battle Pass tiers.
 *
 * TO ADD AN ALTERNATE SKIN TO ANY TIER:
 *   1. Drop the tightly cropped face-only PNG into `public/characters/alts/<fighterId>_<skinId>.png`.
 *   2. Add/replace the tier entry in `BATTLE_PASS_TIER_OVERRIDES` below, e.g.:
 *      { tier: 12, reward: { type: 'altSkin', fighterId: 'peleg', skinId: 'peleg_alt1', label: 'Alt Skin', portrait: '/characters/alts/peleg_alt1.png' } }
 * ============================================================================
 */
const BATTLE_PASS_TIER_OVERRIDES: ReadonlyArray<BattlePassTier> = [
  { tier: 1, reward: { type: 'altSkin', fighterId: 'filus', skinId: 'filus_alt1', label: 'Alt Skin', portrait: '/characters/alts/filus_alt1.png' } },
  { tier: 2, reward: { type: 'altSkin', fighterId: 'nadav', skinId: 'nadav_alt1', label: 'Alt Skin', portrait: '/characters/alts/nadav_alt1.png' } },
  { tier: 3, reward: { type: 'altSkin', fighterId: 'shahar', skinId: 'shahar_alt1', label: 'Alt Skin', portrait: '/characters/alts/shahar_alt1.png' } },
  { tier: 4, reward: { type: 'altSkin', fighterId: 'shaked', skinId: 'shaked_alt1', label: 'Alt Skin', portrait: '/characters/alts/shaked_alt1.png' } },
  { tier: 5, reward: { type: 'altSkin', fighterId: 'haitin', skinId: 'haitin_alt1', label: 'Alt Skin', portrait: '/characters/alts/haitin_alt1.png' } },
];

export const MAX_BATTLE_PASS_TIER = 50;

function buildBattlePassTiers(): BattlePassTier[] {
  const overrideMap = new Map<number, BattlePassReward>();
  for (const entry of BATTLE_PASS_TIER_OVERRIDES) {
    if (entry.tier >= 1 && entry.tier <= MAX_BATTLE_PASS_TIER) {
      overrideMap.set(entry.tier, entry.reward);
    }
  }

  const tiers: BattlePassTier[] = [];
  for (let tier = 1; tier <= MAX_BATTLE_PASS_TIER; tier++) {
    const override = overrideMap.get(tier);
    if (override) {
      tiers.push({ tier, reward: override });
      continue;
    }

    if (tier === 1) {
      const rookie = getLevelBadge(1);
      tiers.push({
        tier: 1,
        reward: {
          type: 'badge',
          badgeId: rookie.id,
          label: `${rookie.label} BADGE`,
          icon: rookie.icon,
          color: rookie.primaryColor,
        },
      });
      continue;
    }

    const milestone = isBadgeMilestoneLevel(tier);
    if (milestone) {
      tiers.push({
        tier,
        reward: {
          type: 'badge',
          badgeId: milestone.id,
          label: `${milestone.label} BADGE`,
          icon: milestone.icon,
          color: milestone.primaryColor,
        },
      });
      continue;
    }

    tiers.push({
      tier,
      reward: {
        type: 'placeholder',
        label: tier % 3 === 0 ? 'ALT SKIN SLOT' : 'COMING SOON',
      },
    });
  }

  return tiers;
}

export const BATTLE_PASS_TIERS: ReadonlyArray<BattlePassTier> = buildBattlePassTiers();

export function getAltSkinRewards(): Array<{ tier: number; reward: AltSkinReward }> {
  const list: Array<{ tier: number; reward: AltSkinReward }> = [];
  for (const entry of BATTLE_PASS_TIERS) {
    if (entry.reward.type === 'altSkin') {
      list.push({ tier: entry.tier, reward: entry.reward });
    }
  }
  return list;
}

export function getAltSkinsForFighter(
  fighterId: string
): Array<{ tier: number; reward: AltSkinReward }> {
  return getAltSkinRewards().filter((e) => e.reward.fighterId === fighterId);
}

export function getUnlockedAltSkinsForFighter(
  fighterId: string,
  accountLevel: number
): Array<{ tier: number; reward: AltSkinReward }> {
  return getAltSkinsForFighter(fighterId).filter((e) => accountLevel >= e.tier);
}

export function findAltSkinReward(
  fighterId: string,
  skinId: string | null | undefined
): { tier: number; reward: AltSkinReward } | null {
  if (!skinId) return null;
  return (
    getAltSkinRewards().find(
      (e) => e.reward.fighterId === fighterId && e.reward.skinId === skinId
    ) ?? null
  );
}
