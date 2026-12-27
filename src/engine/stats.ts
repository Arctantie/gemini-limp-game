import type { MatchBadge, PlayerMatchStats } from './types';

const STREAK_STORAGE_KEY = 'aviv_showdown_win_streaks_v1';

export function createEmptyPlayerStats(): PlayerMatchStats {
  return {
    damageDealt: 0,
    parries: 0,
    throwsLanded: 0,
    specialsUsed: 0,
    maxCombo: 0,
    blockFrames: 0,
    totalActiveFrames: 0,
    lightAttacks: 0,
    heavyAttacks: 0,
    comebackRoundWon: false,
    flawlessRoundWon: false,
    kos: 0,
  };
}

interface StoredStreaks {
  p1Streak: number;
  p2Streak: number;
  bestP1Streak: number;
  bestP2Streak: number;
  totalKOs: number;
}

function readStreaks(): StoredStreaks {
  try {
    const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
    if (!raw) {
      return { p1Streak: 0, p2Streak: 0, bestP1Streak: 0, bestP2Streak: 0, totalKOs: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<StoredStreaks>;
    return {
      p1Streak: parsed.p1Streak ?? 0,
      p2Streak: parsed.p2Streak ?? 0,
      bestP1Streak: parsed.bestP1Streak ?? 0,
      bestP2Streak: parsed.bestP2Streak ?? 0,
      totalKOs: parsed.totalKOs ?? 0,
    };
  } catch {
    return { p1Streak: 0, p2Streak: 0, bestP1Streak: 0, bestP2Streak: 0, totalKOs: 0 };
  }
}

export function recordMatchStreak(winnerIndex: 0 | 1 | null, kosThisMatch: number): [number, number] {
  const cur = readStreaks();
  if (winnerIndex === 0) {
    cur.p1Streak += 1;
    cur.p2Streak = 0;
    cur.bestP1Streak = Math.max(cur.bestP1Streak, cur.p1Streak);
  } else if (winnerIndex === 1) {
    cur.p2Streak += 1;
    cur.p1Streak = 0;
    cur.bestP2Streak = Math.max(cur.bestP2Streak, cur.p2Streak);
  }
  cur.totalKOs += kosThisMatch;

  try {
    window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(cur));
  } catch {
    // Ignore storage errors
  }

  return [cur.p1Streak, cur.p2Streak];
}

export function computePlayerBadges(
  stats: PlayerMatchStats,
  wonMatch: boolean
): MatchBadge[] {
  const badges: MatchBadge[] = [];

  if (stats.parries >= 2) {
    badges.push({
      label: 'PARRY MASTER',
      color: '#ffe680',
      description: `${stats.parries} perfect blocks`,
    });
  }

  if (stats.comebackRoundWon) {
    badges.push({
      label: 'COMEBACK KING',
      color: '#ff4d5a',
      description: 'Won a round after a huge HP deficit',
    });
  }

  if (stats.flawlessRoundWon) {
    badges.push({
      label: 'UNTOUCHABLE',
      color: '#2ec4b6',
      description: 'Dominated a round with 85%+ HP left',
    });
  }

  const blockRatio = stats.totalActiveFrames > 0 ? stats.blockFrames / stats.totalActiveFrames : 0;
  if (blockRatio >= 0.16) {
    badges.push({
      label: 'BLOCKER',
      color: '#67e8f9',
      description: 'Heavy shield defense',
    });
  }

  if (stats.throwsLanded >= 2) {
    badges.push({
      label: 'GUARD BREAKER',
      color: '#fb923c',
      description: `${stats.throwsLanded} throws landed`,
    });
  }

  if (stats.maxCombo >= 4) {
    badges.push({
      label: 'COMBO FIEND',
      color: '#c084fc',
      description: `Max ${stats.maxCombo}-hit combo`,
    });
  }

  const totalAttacks = stats.lightAttacks + stats.heavyAttacks + stats.specialsUsed;
  const heavySpam = totalAttacks >= 8 && stats.heavyAttacks / totalAttacks >= 0.65;
  const lightSpam = totalAttacks >= 12 && stats.lightAttacks / totalAttacks >= 0.82;
  if (stats.specialsUsed >= 4 || heavySpam || lightSpam) {
    badges.push({
      label: 'SPAMMER',
      color: '#f472b6',
      description: 'Relentless move repetition',
    });
  }

  if (badges.length === 0) {
    badges.push({
      label: wonMatch ? 'BRAWLER' : 'CONTENDER',
      color: wonMatch ? '#ffb703' : '#94a3b8',
      description: wonMatch ? 'Solid all-around victory' : 'Fought to the finish',
    });
  }

  return badges.slice(0, 3);
}
