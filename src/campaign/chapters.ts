import type { CpuDifficulty, HouseRules, StageId } from '../engine/types';

export type CampaignPerkId = 'SNACK_BREAK' | 'ENERGY_DRINK' | 'FAST_SNEAKERS';

export interface CampaignPerk {
  id: CampaignPerkId;
  name: string;
  icon: string;
  description: string;
  badge: string;
}

export interface CampaignChapter {
  chapterNumber: number; // 1..8
  title: string;
  timeOfDay: 'MORNING' | 'MIDDAY' | 'AFTERNOON' | 'DUSK' | 'NIGHT';
  stageId: StageId;
  opponentId: string;
  difficulty: CpuDifficulty;
  houseRules: Partial<HouseRules>;
  twistLabel: string;
  bossHpMult?: number;
  bossStartMeter?: number;
  bossMeterRateMult?: number;
  /** Pre-fight 2-beat banter: [playerLine, opponentLine] */
  preFightBanter: [string, string];
  /** 1-line post-fight victory banter spoken after beating the chapter */
  postFightBanter: string;
}

export interface CampaignTitleBadge {
  id: string;
  name: string;
  minStars: number;
  description: string;
  color: string;
}

export const CAMPAIGN_CHAPTERS: ReadonlyArray<CampaignChapter> = [
  {
    chapterNumber: 1,
    title: 'CH 1 • FIRST PERIOD WARM-UP',
    timeOfDay: 'MORNING',
    stageId: 'nachson_class',
    opponentId: 'yanai',
    difficulty: 'easy',
    houseRules: { stageHazardsOff: true },
    twistLabel: 'Hazards Off • Fundamentals',
    preFightBanter: [
      'First period in Nachson Class—wake up, Yanai! Today is my Day-to-Night run.',
      'Five more minutes… fine, if you wake me up, I am roasting you to zero HP!',
    ],
    postFightBanter: 'Bell rang! Yanai goes back to sleep—onto the Cafeteria.',
  },
  {
    chapterNumber: 2,
    title: 'CH 2 • LUNCH RUSH',
    timeOfDay: 'MIDDAY',
    stageId: 'school_cafeteria',
    opponentId: 'alon_patt',
    difficulty: 'easy',
    houseRules: { stageHazardsOff: false },
    twistLabel: 'Spills & Flying Lunch Trays',
    preFightBanter: [
      'Watch the spilled drinks, Alon—I am not slipping on your Oreo mines!',
      'The Oreo Prince owns the Cafeteria! Watch every single step!',
    ],
    postFightBanter: 'Trays cleared and cookies crumbled—time for Physics class!',
  },
  {
    chapterNumber: 3,
    title: 'CH 3 • ZERO-G PHYSICS',
    timeOfDay: 'MIDDAY',
    stageId: 'orna_classroom',
    opponentId: 'yohan',
    difficulty: 'medium',
    houseRules: { lowGravity: true, stageHazardsOff: false },
    twistLabel: 'Low Gravity Twist',
    preFightBanter: [
      'Orna cranked gravity down to 50%—hope your FRC batteries stay grounded, Yohan!',
      'Float all you want! One touch on my live wire and you are stunned!',
    ],
    postFightBanter: 'Circuit breaker tripped! Gravity back to normal—heading outside.',
  },
  {
    chapterNumber: 4,
    title: 'CH 4 • BEHIND THE WALL',
    timeOfDay: 'AFTERNOON',
    stageId: 'smoking_area',
    opponentId: 'pinto',
    difficulty: 'medium',
    houseRules: { stageHazardsOff: false },
    twistLabel: 'Patrol Flashlight & Smoke Haze',
    preFightBanter: [
      'Dodge the teacher flashlight, Pinto—and keep that contractor tent away from me!',
      'This corner is my job site! Step in my tent and meet the screwdriver!',
    ],
    postFightBanter: 'Site inspected and cleared—next stop, the Robotics Lab!',
  },
  {
    chapterNumber: 5,
    title: 'CH 5 • WORKSHOP SHOWDOWN',
    timeOfDay: 'AFTERNOON',
    stageId: 'steampunk_lab',
    opponentId: 'tamir',
    difficulty: 'medium',
    houseRules: { stageHazardsOff: false },
    twistLabel: 'Fast Machinery Hazards',
    preFightBanter: [
      'Lathe sparks, steam vents, and a Russian plane? Bring everything you got, Tamir!',
      'Careful under the catwalk—Lian already has air superiority over the lab!',
    ],
    postFightBanter: 'Airstrike dodged! Sunset is hitting—the Auditorium awaits.',
  },
  {
    chapterNumber: 6,
    title: 'CH 6 • FIGHT CLUB FINALS',
    timeOfDay: 'DUSK',
    stageId: 'auditorium',
    opponentId: 'shahar',
    difficulty: 'hard',
    houseRules: { stageHazardsOff: false },
    twistLabel: 'Spotlight Boss • 1.15x HP',
    bossHpMult: 1.15,
    preFightBanter: [
      'Spotlights on in the Auditorium—ready to break the first rule of Fight Club, Shahar?',
      'Nobody leaves my stage standing! Freeze solid and take the L!',
    ],
    postFightBanter: 'Curtain call! Night has fallen—time to hit Abulafia.',
  },
  {
    chapterNumber: 7,
    title: 'CH 7 • MIDNIGHT BAKERY',
    timeOfDay: 'NIGHT',
    stageId: 'abulafia',
    opponentId: 'yoni',
    difficulty: 'hard',
    houseRules: { stageHazardsOff: false },
    twistLabel: 'Oven Heat & Delivery Scooters',
    preFightBanter: [
      'Late night outside Abulafia—put the M16 down and grab a pita, CEO!',
      'Tomer Tamir CEO works overtime! Dodge the scooters AND my bullets!',
    ],
    postFightBanter: 'Fresh out of the oven! One final showdown outside Tiv Taam.',
  },
  {
    chapterNumber: 8,
    title: 'CH 8 • PARKING LOT FINALE',
    timeOfDay: 'NIGHT',
    stageId: 'tiv_taam',
    opponentId: 'eitan',
    difficulty: 'hard',
    houseRules: { stageHazardsOff: false },
    twistLabel: 'Boss Finale • 1.2x HP & Cars',
    bossHpMult: 1.2,
    bossStartMeter: 35,
    bossMeterRateMult: 1.15,
    preFightBanter: [
      '2 AM outside Tiv Taam—this ends right here, Creator! No Gemini patches tonight!',
      'You made it through all of Aviv… now let us see if you survive my final build!',
    ],
    postFightBanter: 'YOU CONQUERED AVIV FROM DAWN TO MIDNIGHT! True Aviv Champion!',
  },
];

export const CAMPAIGN_BOSS_IDS: ReadonlyArray<string> = CAMPAIGN_CHAPTERS.map((c) => c.opponentId);

export const CAMPAIGN_PERKS: ReadonlyArray<CampaignPerk> = [
  {
    id: 'SNACK_BREAK',
    name: 'SNACK BREAK',
    icon: '🥐',
    badge: '+35% HP',
    description: 'Recover 35% HP heading into the next chapter.',
  },
  {
    id: 'ENERGY_DRINK',
    name: 'ENERGY DRINK',
    icon: '⚡',
    badge: '50% METER',
    description: 'Start the next chapter round with 50% Special Meter.',
  },
  {
    id: 'FAST_SNEAKERS',
    name: 'FAST SNEAKERS',
    icon: '👟',
    badge: '+10% SPD',
    description: '+10% movement speed stacked for the rest of this run.',
  },
];

export const CAMPAIGN_TITLES: ReadonlyArray<CampaignTitleBadge> = [
  {
    id: 'hallway_brawler',
    name: 'Hallway Brawler',
    minStars: 3,
    description: 'Earn 3 total stars in Campaign',
    color: '#94a3b8',
  },
  {
    id: 'cafeteria_legend',
    name: 'Cafeteria Regular',
    minStars: 8,
    description: 'Earn 8 total stars in Campaign',
    color: '#38bdf8',
  },
  {
    id: 'abulafia_regular',
    name: 'Abulafia Regular',
    minStars: 14,
    description: 'Earn 14 total stars in Campaign',
    color: '#fbbf24',
  },
  {
    id: 'parking_lot_survivor',
    name: 'Parking Lot Survivor',
    minStars: 19,
    description: 'Earn 19 total stars in Campaign',
    color: '#fb923c',
  },
  {
    id: 'aviv_champion',
    name: 'Aviv Champion',
    minStars: 22,
    description: 'Earn 22+ total stars in Campaign',
    color: '#facc15',
  },
];

export function getCampaignChapter(chapterNumber: number): CampaignChapter {
  return (
    CAMPAIGN_CHAPTERS.find((c) => c.chapterNumber === chapterNumber) ?? CAMPAIGN_CHAPTERS[0]
  );
}

/**
 * 1★: Clear the chapter
 * 2★: Clear without losing a round (2-0)
 * 3★: Clear with >= 50% HP remaining
 */
export function computeChapterStars(
  p1RoundWins: number,
  p2RoundWins: number,
  p1HpRatio: number
): 1 | 2 | 3 {
  if (p1HpRatio >= 0.5) return 3;
  if (p1RoundWins >= 2 && p2RoundWins === 0) return 2;
  return 1;
}
