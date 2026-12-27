import type { FighterConfig, SpecialMoveType } from '../engine/types';

/**
 * ============================================================================
 * AVIV SHOWDOWN — FRIEND ROSTER CONFIGURATION
 * ============================================================================
 * Add or customize friends right here! No engine code edits required.
 *
 * How to add a friend:
 * 1. Drop their photo into `public/characters/` (e.g., `public/characters/dan.jpg`).
 * 2. Add a new object to the `ROSTER` array below with:
 *    - `id`: unique lowercase slug
 *    - `name`: display name (up to ~12 chars looks best on arcade HUD)
 *    - `tagline`: short fighter nickname
 *    - `photoUrl`: `./characters/<filename>` (auto-falls back to 8-bit pixel art if missing)
 *    - `palette`: `{ shirt, outfit, accent, skin?, hair? }` hex colors
 *    - `stats`: `{ speed, power, health }` each 1-10 (keep sum near ~21 for fair balance)
 *    - `specialMove`: choose one of the 4 modular archetypes:
 *        - 'PROJECTILE'       (launches an 8-bit energy blast across the stage)
 *        - 'DASH_STRIKE'      (blazing horizontal rush with afterimages)
 *        - 'AREA_SLAM'        (leaping ground pound with dual shockwaves)
 *        - 'UPPERCUT_LAUNCH'  (invulnerable rising dragon-punch launcher)
 * ============================================================================
 */

export const SPECIAL_MOVE_ARCHETYPES: Record<
  SpecialMoveType,
  { label: string; defaultDescription: string; defaultDamage: number; defaultCooldownMs: number }
> = {
  PROJECTILE: {
    label: 'Energy Projectile',
    defaultDescription: 'Fires a fast 8-bit energy blast across the arena.',
    defaultDamage: 16,
    defaultCooldownMs: 2600,
  },
  DASH_STRIKE: {
    label: 'Blitz Dash Strike',
    defaultDescription: 'Rockets forward in a blazing multi-hit rush.',
    defaultDamage: 18,
    defaultCooldownMs: 3000,
  },
  AREA_SLAM: {
    label: 'Earthquake Slam',
    defaultDescription: 'Leaps and crashes down, sending dual shockwaves.',
    defaultDamage: 20,
    defaultCooldownMs: 3400,
  },
  UPPERCUT_LAUNCH: {
    label: 'Rising Uppercut',
    defaultDescription: 'Invulnerable rising launcher that blasts foes skyward.',
    defaultDamage: 19,
    defaultCooldownMs: 3100,
  },
};

export const ROSTER: FighterConfig[] = [
  {
    id: 'aviv',
    name: 'AVIV',
    tagline: 'King of the Boardwalk',
    photoUrl: './characters/aviv.png',
    palette: {
      shirt: '#e63946',
      outfit: '#1d3557',
      accent: '#ffb703',
      skin: '#f1c29b',
      hair: '#2b1d14',
    },
    stats: {
      speed: 7,
      power: 7,
      health: 7,
    },
    specialMove: {
      name: 'SUNBURST UPPER',
      type: 'UPPERCUT_LAUNCH',
      description: 'Invulnerable golden uppercut that launches opponents skyward.',
      damage: 19,
      cooldownMs: 3000,
      projectileColor: '#ffb703',
      effectStyle: 'fire',
    },
  },
  {
    id: 'noa',
    name: 'NOA',
    tagline: 'Midnight Sprinter',
    photoUrl: './characters/noa.png',
    palette: {
      shirt: '#00b4d8',
      outfit: '#1b263b',
      accent: '#90e0ef',
      skin: '#f4cbb2',
      hair: '#3a2218',
    },
    stats: {
      speed: 9,
      power: 6,
      health: 6,
    },
    specialMove: {
      name: 'BLITZ PHANTOM',
      type: 'DASH_STRIKE',
      description: 'Blazing cyan dash attack leaving electric pixel afterimages.',
      damage: 17,
      cooldownMs: 2800,
      projectileColor: '#00e5ff',
      effectStyle: 'electric',
    },
  },
  {
    id: 'omer',
    name: 'OMER',
    tagline: 'Iron Titan',
    photoUrl: './characters/omer.png',
    palette: {
      shirt: '#2a9d8f',
      outfit: '#264653',
      accent: '#f4a261',
      skin: '#e0ac84',
      hair: '#1a1a1d',
    },
    stats: {
      speed: 5,
      power: 9,
      health: 8,
    },
    specialMove: {
      name: 'QUAKE DROP',
      type: 'AREA_SLAM',
      description: 'Heavy leaping smash that erupts into dual ground shockwaves.',
      damage: 21,
      cooldownMs: 3400,
      projectileColor: '#ff7b00',
      effectStyle: 'earth',
    },
  },
  {
    id: 'maya',
    name: 'MAYA',
    tagline: 'Arcade Tactician',
    photoUrl: './characters/maya.png',
    palette: {
      shirt: '#f77f00',
      outfit: '#2b2d42',
      accent: '#fcbf49',
      skin: '#f3c6a5',
      hair: '#4a2511',
    },
    stats: {
      speed: 8,
      power: 7,
      health: 6,
    },
    specialMove: {
      name: 'STARLIGHT WAVE',
      type: 'PROJECTILE',
      description: 'Launches a blazing 8-bit comet fireball across the arena.',
      damage: 16,
      cooldownMs: 2500,
      projectileColor: '#ffd166',
      effectStyle: 'starlight',
    },
  },
];
