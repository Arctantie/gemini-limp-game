import type { FighterConfig, SpecialMoveType } from '../engine/types';

/**
 * ============================================================================
 * AVIV SHOWDOWN — FRIEND ROSTER & SPRITE CONFIGURATION
 * ============================================================================
 * Drop custom transparent 8-bit pixel-art PNG sprites into `public/characters/`
 * and configure each character strictly in this file:
 *
 *   spriteUrl    : Relative path under public/ (e.g. "characters/haitin.png").
 *                  Resolved automatically using Vite's `import.meta.env.BASE_URL`.
 *   portraitUrl  : Optional separate portrait PNG for Character Select & HUD.
 *                  Omit to reuse `spriteUrl` automatically.
 *   spriteMode   : "head" (default — renders PNG head onto the animated 8-bit
 *                  palette-colored body) or "fullbody" (renders a single
 *                  full-body PNG with procedural arcade bounce/lunge/KO motion).
 *   facing       : "right" | "left" — which way the source PNG naturally faces
 *                  so the renderer mirrors accurately with ctx.scale(-1, 1).
 *   spriteScale  : Optional visual scale multiplier (default 1). Hitboxes and
 *                  hurtboxes stay fixed for fair gameplay.
 *   spriteOffset : Optional `{ x, y }` anchor tweak in logical world units.
 *   rivalIntros  : Optional map of opponent `id` -> `[fighterLine, opponentReply]`.
 * ============================================================================
 */

export const GENERIC_RIVAL_INTROS: ReadonlyArray<[string, string]> = [
  ['"Hope you stretched. This round is mine!"', '"Save the talk—let the fists decide."'],
  ['"Ready to lose in front of the whole squad?"', '"Not a chance. Step up!"'],
  ['"No mercy—even among friends!"', '"Wouldn\'t have it any other way."'],
  ['"Watch out for my special meter."', '"I\'ll just parry it. Bring it!"'],
];

export const SPECIAL_MOVE_ARCHETYPES: Record<
  SpecialMoveType,
  { label: string; defaultDescription: string; defaultDamage: number; defaultCooldownMs: number }
> = {
  BANANA_BUFF: {
    label: 'Power-Up Buff',
    defaultDescription: 'Eats a peeled brown banana for 5s of health regen + bonus damage.',
    defaultDamage: 0,
    defaultCooldownMs: 12000,
  },
  PHONE_VIDEO: {
    label: 'Viral Phone Blast',
    defaultDescription: 'Records a quick clip and blasts the enemy with massive viral damage (Parry only!).',
    defaultDamage: 30,
    defaultCooldownMs: 12000,
  },
  MEDICINE_DOT: {
    label: 'Rx Poison DoT',
    defaultDescription: 'Prescribes potent medicine dealing steady damage over 4.5 seconds (Parry only!).',
    defaultDamage: 26,
    defaultCooldownMs: 12000,
  },
  CARD_21_SILENCE: {
    label: 'Card 21 Silence',
    defaultDescription: 'Flashes the 21 card so the enemy cannot attack for 4.5 seconds (Parry only!).',
    defaultDamage: 8,
    defaultCooldownMs: 12000,
  },
  VIBECODE_GLITCH: {
    label: 'Gemini Glitch',
    defaultDescription: 'Vibecodes on Gemini, glitching the enemy with lag stutters + damage (Parry only!).',
    defaultDamage: 26,
    defaultCooldownMs: 12000,
  },
  EPILEPSY_FREEZE: {
    label: '4s Freeze Pulse',
    defaultDescription: 'Triggers an epilepsy episode that freezes the enemy completely for 4 seconds (Parry only!).',
    defaultDamage: 6,
    defaultCooldownMs: 13000,
  },
  GORILLA_MODE: {
    label: 'Hulk Ape Form',
    defaultDescription: 'Transforms into a hulking Gorilla for 5.5s: 1.5x damage & attacks pierce shields!',
    defaultDamage: 0,
    defaultCooldownMs: 13000,
  },
  GUITAR_NOTES: {
    label: '3x Wide Notes',
    defaultDescription: 'Pulls out his guitar and strums 3 wide soundwave notes dealing medium damage each (Parry only!).',
    defaultDamage: 11,
    defaultCooldownMs: 12000,
  },
  BILBO_CHARGE: {
    label: 'Fat Dog Rush',
    defaultDescription: 'Summons his fat dog Bilbo to stampede across the floor for massive damage—jump to survive!',
    defaultDamage: 34,
    defaultCooldownMs: 12500,
  },
  PROJECTILE: {
    label: 'Energy Projectile',
    defaultDescription: 'Fires an unblockable high-impact 8-bit energy blast across the arena.',
    defaultDamage: 24,
    defaultCooldownMs: 10000,
  },
  DASH_STRIKE: {
    label: 'Blitz Dash Strike',
    defaultDescription: 'Rockets forward in a blazing multi-hit rush (Parry only!).',
    defaultDamage: 25,
    defaultCooldownMs: 10000,
  },
  AREA_SLAM: {
    label: 'Earthquake Slam',
    defaultDescription: 'Leaps and crashes down, sending dual shockwaves (Parry only!).',
    defaultDamage: 26,
    defaultCooldownMs: 11000,
  },
  UPPERCUT_LAUNCH: {
    label: 'Rising Uppercut',
    defaultDescription: 'Invulnerable rising launcher that blasts foes skyward (Parry only!).',
    defaultDamage: 26,
    defaultCooldownMs: 11000,
  },
};

export const ROSTER: FighterConfig[] = [
  {
    id: 'haitin',
    name: 'HAITIN',
    tagline: 'The Captain',
    spriteUrl: 'characters/haitin.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 1.08, widthScale: 1.14 },
    palette: {
      shirt: '#f2ece1',
      outfit: '#1d3557',
      shoes: '#c98a2c',
      accent: '#ffb703',
      skin: '#e8baa0',
      hair: '#3f2c20',
    },
    stats: {
      speed: 7,
      power: 7,
      health: 8,
    },
    specialMove: {
      name: 'BROWN BANANA',
      type: 'BANANA_BUFF',
      description: 'Pulls out a peeled brown banana and eats it for 5s of health regen + extra damage.',
      damage: 24,
      cooldownMs: 12000,
      projectileColor: '#c98a2c',
      effectStyle: 'banana',
    },
    introLine: 'All aboard! The Captain is about to serve a brown banana beatdown.',
    introLines: [
      'All aboard! The Captain is about to serve a brown banana beatdown.',
      'Hope you brought snacks—once I peel this banana, it is game over!',
    ],
    rivalIntros: {
      nadav: ['Put the phone away, Nadav—the Captain is talking.', 'Smile for the clip, Haitin! This is going viral.'],
      milstein: ['Doc, tell me—is a brown banana medically approved?', 'Absolutely not. I am writing you a prescription.'],
      filus: ['Rizz will not save you from Captain power.', 'Just wait till you see Card 21, Cap.'],
      eitan: ['Did you buff yourself in the code, Eitan?', 'Strictly balanced. Now hold still while I vibecode.'],
    },
  },
  {
    id: 'nadav',
    name: 'NADAV',
    tagline: 'The Leftist',
    spriteUrl: 'characters/nadav.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 0.95, widthScale: 0.93 },
    palette: {
      shirt: '#171a22',
      outfit: '#374151',
      shoes: '#e63946',
      accent: '#ff3b4e',
      skin: '#f0c0ac',
      hair: '#32221a',
    },
    stats: {
      speed: 8,
      power: 8,
      health: 6,
    },
    specialMove: {
      name: 'VIRAL VIDEO',
      type: 'PHONE_VIDEO',
      description: 'Films a quick clip and blasts the enemy with massive viral damage (Parry only!).',
      damage: 30,
      cooldownMs: 12000,
      projectileColor: '#ff3b4e',
      effectStyle: 'phone',
    },
    introLine: 'Camera is rolling! Say cheese before this clip goes viral.',
    introLines: [
      'Camera is rolling! Say cheese before this clip goes viral.',
      'Ready to get ratioed in 4K? Let us make this quick!',
    ],
    rivalIntros: {
      haitin: ['Let us get this Captain takedown in 4K!', 'One brown banana and your phone is toast.'],
      milstein: ['Any medical cure for getting ratioed, Doc?', 'Yes—a heavy dose of Rx Overdose.'],
      filus: ['Your rizz is about to get exposed on camera!', 'Flash all the clips you want, Card 21 wins.'],
      eitan: ['Hope your server can handle this viral blast.', 'I will patch you out in real time.'],
    },
  },
  {
    id: 'milstein',
    name: 'DR. MILSTEIN',
    tagline: 'The Doctor',
    spriteUrl: 'characters/milstein.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 1.02, widthScale: 1.01 },
    palette: {
      shirt: '#6b624f',
      outfit: '#157a77',
      shoes: '#f1f5f9',
      accent: '#2ec4b6',
      skin: '#e8b39c',
      hair: '#2f2018',
    },
    stats: {
      speed: 6,
      power: 7,
      health: 8,
    },
    specialMove: {
      name: 'RX PRESCRIPTION',
      type: 'MEDICINE_DOT',
      description: 'Prescribes potent medicine dealing steady damage over 4.5s (Parry only!).',
      damage: 26,
      cooldownMs: 12000,
      projectileColor: '#2ec4b6',
      effectStyle: 'medicine',
    },
    introLine: 'The Doctor is in. Time for your daily prescription of pain!',
    introLines: [
      'The Doctor is in. Time for your daily prescription of pain!',
      'Diagnosis: severe lack of parries. Take two of these!',
    ],
    rivalIntros: {
      filus: ['Diagnosis: terminal overconfidence.', 'Only side effect is your attacks getting locked.'],
      eitan: ['Too much screen time, Eitan. Take two of these.', 'Cannot—Gemini is mid-compile right now!'],
      haitin: ['You are seriously eating a peel-less brown banana?', 'Peak nutrition, Doc. Watch and learn!'],
    },
  },
  {
    id: 'filus',
    name: 'FILUS',
    tagline: 'The Rizz Master',
    spriteUrl: 'characters/filus.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 1.05, widthScale: 0.90 },
    palette: {
      shirt: '#141720',
      outfit: '#294885',
      shoes: '#f5b700',
      accent: '#ffd166',
      skin: '#e8b698',
      hair: '#241b16',
    },
    stats: {
      speed: 8,
      power: 6,
      health: 7,
    },
    specialMove: {
      name: 'CARD 21',
      type: 'CARD_21_SILENCE',
      description: 'Flashes a glowing 21 card—locks enemy attacks for 4.5s (Parry only!).',
      damage: 8,
      cooldownMs: 12000,
      projectileColor: '#ffd166',
      effectStyle: 'card21',
    },
    introLine: 'Unmatched rizz, Card 21 in pocket—you cannot even touch me.',
    introLines: [
      'Unmatched rizz, Card 21 in pocket—you cannot even touch me.',
      'Check the card: 21 means you do not even get to swing!',
    ],
    rivalIntros: {
      eitan: ['Can Gemini generate rizz like this?', 'Let us see your rizz survive 999ms ping.'],
      nadav: ['Careful who you film—Card 21 is loaded.', 'Parry timing ready. Bring it!'],
    },
  },
  {
    id: 'eitan',
    name: 'EITAN',
    tagline: 'The Creator',
    spriteUrl: 'characters/eitan.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 0.98, widthScale: 1.04 },
    palette: {
      shirt: '#485266',
      outfit: '#1e2436',
      shoes: '#38bdf8',
      accent: '#38bdf8',
      skin: '#f0cdb8',
      hair: '#3a291f',
    },
    stats: {
      speed: 7,
      power: 7,
      health: 7,
    },
    specialMove: {
      name: 'GEMINI VIBECODE',
      type: 'VIBECODE_GLITCH',
      description: 'Vibecodes on Gemini, glitching & lagging the enemy for 4s (Parry only!).',
      damage: 26,
      cooldownMs: 12000,
      projectileColor: '#38bdf8',
      effectStyle: 'gemini',
    },
    introLine: 'Laptop open, Gemini warmed up—time to vibecode your defeat.',
    introLines: [
      'Laptop open, Gemini warmed up—time to vibecode your defeat.',
      'I coded every pixel of this arena. Hope you enjoy lag spikes!',
    ],
    rivalIntros: {
      haitin: ['I built this arena, Captain—I know every pixel.', 'Then you should have nerfed the brown banana!'],
      filus: ['Watch what happens when I vibecode your hitbox.', 'Card 21 says you cannot even type.'],
      shahar: ['Rule one of Fight Club: do not break my server!', 'Rule one is actually: freeze and take the L.'],
    },
  },
  {
    id: 'shahar',
    name: 'SHAHAR MIZRAHI',
    tagline: 'The Fight Club Leader',
    spriteUrl: 'characters/shahar.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 1.03, widthScale: 1.08 },
    palette: {
      shirt: '#b91c1c',
      outfit: '#1e293b',
      shoes: '#f8fafc',
      accent: '#e879f9',
      skin: '#e0a985',
      hair: '#1f1612',
    },
    stats: {
      speed: 7,
      power: 8,
      health: 7,
    },
    specialMove: {
      name: 'EPILEPSY ATTACK',
      type: 'EPILEPSY_FREEZE',
      description: 'Triggers an epilepsy episode that freezes the enemy completely for 4 seconds (Parry only!).',
      damage: 6,
      cooldownMs: 13000,
      projectileColor: '#e879f9',
      effectStyle: 'epilepsy',
    },
    introLine: 'First rule of Fight Club: nobody moves when I drop the freeze.',
    introLines: [
      'First rule of Fight Club: nobody moves when I drop the freeze.',
      'Step into my ring and watch your whole screen lock up for four seconds!',
    ],
    rivalIntros: {
      shaked: ['Even an Ape cannot smash when he is frozen solid!', 'Gorilla Mode laughs at your Fight Club rules!'],
      mantsour: ['No dogs allowed in Fight Club, Mantsour!', 'Tell that to Bilbo—he does not read rules!'],
      eilam: ['Put the guitar down, Eilam. This is Fight Club.', 'Wait till you hear this riff at max volume!'],
    },
  },
  {
    id: 'shaked',
    name: 'SHAKED',
    tagline: 'The Ape',
    spriteUrl: 'characters/shaked.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 1.05, widthScale: 1.08 },
    palette: {
      shirt: '#14171f',
      outfit: '#262b38',
      shoes: '#e2e8f0',
      accent: '#22c55e',
      skin: '#e0ad8c',
      hair: '#1c1512',
    },
    stats: {
      speed: 7,
      power: 8,
      health: 7,
    },
    specialMove: {
      name: 'GORILLA MODE',
      type: 'GORILLA_MODE',
      description: 'Transforms into a hulking Gorilla for 5.5s—attacks pierce shields and deal 1.5x damage!',
      damage: 0,
      cooldownMs: 13000,
      projectileColor: '#22c55e',
      effectStyle: 'gorilla',
    },
    introLine: 'Blocking will not save you once the Ape goes full Gorilla Mode!',
    introLines: [
      'Blocking will not save you once the Ape goes full Gorilla Mode!',
      'Hold your shield up—I love smashing right through it at 1.5x power!',
    ],
    rivalIntros: {
      haitin: ['Hand over that brown banana, Captain—apes eat first!', 'Touch my banana and feel the Captain combo!'],
      shahar: ['Your Fight Club is about to become a jungle!', 'Try going Gorilla when you are frozen for 4 seconds!'],
      mantsour: ['Gorilla versus Bilbo—heavyweight championship!', 'My money is on Bilbo every single time!'],
    },
  },
  {
    id: 'eilam',
    name: 'EILAM',
    tagline: 'The Guitarist',
    spriteUrl: 'characters/eilam.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 1.02, widthScale: 0.96 },
    palette: {
      shirt: '#3f4552',
      outfit: '#1e293b',
      shoes: '#cbd5e1',
      accent: '#fb923c',
      skin: '#e6b79c',
      hair: '#3d2a1e',
    },
    stats: {
      speed: 8,
      power: 7,
      health: 7,
    },
    specialMove: {
      name: 'GUITAR RIFF',
      type: 'GUITAR_NOTES',
      description: 'Pulls out his guitar and strums 3 wide soundwave note projectiles dealing medium damage each.',
      damage: 11,
      cooldownMs: 12000,
      projectileColor: '#fb923c',
      effectStyle: 'guitar',
    },
    introLine: 'Amp is cranked to eleven—hope you can dodge three power chords!',
    introLines: [
      'Amp is cranked to eleven—hope you can dodge three power chords!',
      'Time for a live concert. Spoiler: every note hits like a truck.',
    ],
    rivalIntros: {
      nadav: ['Film this guitar solo in 4K, Nadav!', 'Sure—right after my Viral Blast hits!'],
      mantsour: ['Even Bilbo is gonna vibe to this solo!', 'Bilbo only vibes with running straight through you!'],
    },
  },
  {
    id: 'mantsour',
    name: 'MANTSOUR',
    tagline: 'Mantsy Buns',
    spriteUrl: 'characters/mantsour.png',
    spriteMode: 'head',
    facing: 'right',
    spriteScale: 1,
    spriteOffset: { x: 0, y: 0 },
    build: { heightScale: 1.0, widthScale: 0.98 },
    palette: {
      shirt: '#1e293b',
      outfit: '#334155',
      shoes: '#f8fafc',
      accent: '#22d3ee',
      skin: '#ecc0a8',
      hair: '#3a2c22',
    },
    stats: {
      speed: 7,
      power: 7,
      health: 8,
    },
    specialMove: {
      name: 'BILBO!',
      type: 'BILBO_CHARGE',
      description: 'Summons his fat dog Bilbo to stampede across the floor for huge damage—jump to avoid him!',
      damage: 34,
      cooldownMs: 12500,
      projectileColor: '#fbbf24',
      effectStyle: 'bilbo',
    },
    introLine: 'Mantsy Buns is here—and trust me, you better jump when Bilbo runs!',
    introLines: [
      'Mantsy Buns is here—and trust me, you better jump when Bilbo runs!',
      'Stay off the ground when I whistle. Bilbo stops for nobody!',
    ],
    rivalIntros: {
      milstein: ['Doc, Bilbo is NOT fat—he is just big-boned!', 'Medically speaking, that dog hits like a freight train.'],
      shaked: ['Think Gorilla Mode is heavy? Wait till Bilbo charges!', 'Nothing stops the Ape—not even a chonky pup!'],
    },
  },
];

function pickCharacterIntroLine(fighter: FighterConfig, fallback: string): string {
  if (fighter.introLines && fighter.introLines.length > 0) {
    return fighter.introLines[Math.floor(Math.random() * fighter.introLines.length)];
  }
  if (fighter.introLine && fighter.introLine.trim().length > 0) {
    return fighter.introLine.trim();
  }
  return fallback;
}

export function resolveRivalIntro(p1: FighterConfig, p2: FighterConfig): [string, string] {
  if (p1.rivalIntros && p1.rivalIntros[p2.id]) {
    return p1.rivalIntros[p2.id];
  }
  if (p2.rivalIntros && p2.rivalIntros[p1.id]) {
    const [p2Line, p1Reply] = p2.rivalIntros[p1.id];
    return [p1Reply, p2Line];
  }
  const fallbackPair = GENERIC_RIVAL_INTROS[Math.floor(Math.random() * GENERIC_RIVAL_INTROS.length)];
  return [
    pickCharacterIntroLine(p1, fallbackPair[0]),
    pickCharacterIntroLine(p2, fallbackPair[1]),
  ];
}
