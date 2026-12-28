import { ROSTER } from '../fighters/roster';

export const WIN_CHALLENGE_TARGET = 3;
export const WIN_CHALLENGE_XP_REWARD = 250;

export interface CharacterWinChallenge {
  id: string;
  fighterId: string;
  fighterName: string;
  targetWins: number;
  xpReward: number;
  label: string;
}

export function getWinChallengeId(fighterId: string): string {
  return `win3_${fighterId}`;
}

/**
 * Auto-generates "Win 3 matches with <Fighter Name>" challenges from src/fighters/roster.ts
 * so existing fighters and any future additions automatically get a challenge.
 */
export function getCharacterWinChallenges(): CharacterWinChallenge[] {
  return ROSTER.map((fighter) => ({
    id: getWinChallengeId(fighter.id),
    fighterId: fighter.id,
    fighterName: fighter.name,
    targetWins: WIN_CHALLENGE_TARGET,
    xpReward: WIN_CHALLENGE_XP_REWARD,
    label: `WIN ${WIN_CHALLENGE_TARGET} WITH ${fighter.name}`,
  }));
}

export function findChallengeForFighter(fighterId: string): CharacterWinChallenge | null {
  const fighter = ROSTER.find((f) => f.id === fighterId);
  if (!fighter) return null;
  return {
    id: getWinChallengeId(fighter.id),
    fighterId: fighter.id,
    fighterName: fighter.name,
    targetWins: WIN_CHALLENGE_TARGET,
    xpReward: WIN_CHALLENGE_XP_REWARD,
    label: `WIN ${WIN_CHALLENGE_TARGET} WITH ${fighter.name}`,
  };
}
