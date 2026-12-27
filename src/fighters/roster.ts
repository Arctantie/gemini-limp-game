import type { FighterConfig, SpecialMoveType } from '../engine/types';

/**
 * ============================================================================
 * AVIV SHOWDOWN — FRIEND ROSTER CONFIGURATION
 * ============================================================================
 * Customize every friend's photo, faceCrop framing, distinct body build,
 * unique outfit palette (shirt/pants/shoes/accent), stats, and special move
 * strictly in this file — zero hardcoded fighter logic in the engine.
 * ============================================================================
 */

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
    defaultDescription: 'Records a quick clip and blasts the enemy with massive viral damage.',
    defaultDamage: 34,
    defaultCooldownMs: 12000,
  },
  MEDICINE_DOT: {
    label: 'Rx Poison DoT',
    defaultDescription: 'Prescribes potent medicine dealing steady damage over 4.5 seconds.',
    defaultDamage: 32,
    defaultCooldownMs: 12000,
  },
  CARD_21_SILENCE: {
    label: 'Card 21 Silence',
    defaultDescription: 'Flashes the 21 card so the enemy cannot attack for 4.5 seconds.',
    defaultDamage: 8,
    defaultCooldownMs: 12000,
  },
  VIBECODE_GLITCH: {
    label: 'Gemini Glitch',
    defaultDescription: 'Vibecodes on Gemini, glitching the enemy with lag stutters + damage.',
    defaultDamage: 30,
    defaultCooldownMs: 12000,
  },
  PROJECTILE: {
    label: 'Energy Projectile',
    defaultDescription: 'Fires a high-impact 8-bit energy blast across the arena.',
    defaultDamage: 24,
    defaultCooldownMs: 10000,
  },
  DASH_STRIKE: {
    label: 'Blitz Dash Strike',
    defaultDescription: 'Rockets forward in a blazing multi-hit rush.',
    defaultDamage: 26,
    defaultCooldownMs: 10000,
  },
  AREA_SLAM: {
    label: 'Earthquake Slam',
    defaultDescription: 'Leaps and crashes down, sending dual shockwaves.',
    defaultDamage: 28,
    defaultCooldownMs: 11000,
  },
  UPPERCUT_LAUNCH: {
    label: 'Rising Uppercut',
    defaultDescription: 'Invulnerable rising launcher that blasts foes skyward.',
    defaultDamage: 27,
    defaultCooldownMs: 11000,
  },
};

export const ROSTER: FighterConfig[] = [
  {
    id: 'haitin',
    name: 'HAITIN',
    tagline: 'The Captain',
    photoUrl: './characters/haitin.png',
    faceCrop: { x: 0.51, y: 0.50, zoom: 1.08 },
    build: { heightScale: 1.08, widthScale: 1.14 },
    palette: {
      shirt: '#f2ece1', // Cream Carhartt pocket tee
      outfit: '#1d3557', // Deep navy denim jeans
      shoes: '#c98a2c', // Tan/gold Captain boots
      accent: '#ffb703', // Bright golden captain gloves & aura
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
      damage: 25,
      cooldownMs: 12000,
      projectileColor: '#c98a2c',
      effectStyle: 'banana',
    },
  },
  {
    id: 'nadav',
    name: 'NADAV',
    tagline: 'The Leftist',
    photoUrl: './characters/nadav.png',
    faceCrop: { x: 0.50, y: 0.49, zoom: 1.10 },
    build: { heightScale: 0.95, widthScale: 0.93 },
    palette: {
      shirt: '#171a22', // Jet black tee from photo
      outfit: '#374151', // Charcoal joggers
      shoes: '#e63946', // Bold crimson high-tops
      accent: '#ff3b4e', // Crimson gloves & viral aura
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
      description: 'Pulls out his phone, films a quick clip, and shows it to the enemy for massive damage.',
      damage: 34,
      cooldownMs: 12000,
      projectileColor: '#ff3b4e',
      effectStyle: 'phone',
    },
  },
  {
    id: 'milstein',
    name: 'DR. MILSTEIN',
    tagline: 'The Doctor',
    photoUrl: './characters/milstein.png',
    faceCrop: { x: 0.49, y: 0.48, zoom: 1.08 },
    build: { heightScale: 1.02, widthScale: 1.01 },
    palette: {
      shirt: '#6b624f', // Olive-brown polo from photo
      outfit: '#157a77', // Surgical teal doctor scrubs
      shoes: '#f1f5f9', // Clean white doctor sneakers
      accent: '#2ec4b6', // Medical teal gloves & Rx aura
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
      description: 'Prescribes potent medicine to the enemy, dealing steady damage over 4.5 seconds.',
      damage: 32,
      cooldownMs: 12000,
      projectileColor: '#2ec4b6',
      effectStyle: 'medicine',
    },
  },
  {
    id: 'filus',
    name: 'FILUS',
    tagline: 'The Rizz Master',
    photoUrl: './characters/filus.png',
    faceCrop: { x: 0.50, y: 0.50, zoom: 1.06 },
    build: { heightScale: 1.05, widthScale: 0.90 },
    palette: {
      shirt: '#141720', // Fitted black tee from photo
      outfit: '#294885', // Royal blue tailored jeans
      shoes: '#f5b700', // Gold rizz sneakers
      accent: '#ffd166', // Gold card gloves & sparkle aura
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
      description: 'Pulls out a glowing 21 card—the enemy cannot attack him for 4.5 seconds.',
      damage: 8,
      cooldownMs: 12000,
      projectileColor: '#ffd166',
      effectStyle: 'card21',
    },
  },
  {
    id: 'eitan',
    name: 'EITAN',
    tagline: 'The Creator',
    photoUrl: './characters/eitan.png',
    faceCrop: { x: 0.50, y: 0.50, zoom: 1.12 },
    build: { heightScale: 0.98, widthScale: 1.04 },
    palette: {
      shirt: '#485266', // Charcoal slate tee from photo
      outfit: '#1e2436', // Dark tech-cargo pants
      shoes: '#38bdf8', // Electric Gemini cyan sneakers
      accent: '#38bdf8', // Gemini cyan gloves & code aura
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
      description: 'Pulls out a laptop with Gemini and vibecodes, causing the enemy to glitch & lag for 4s.',
      damage: 30,
      cooldownMs: 12000,
      projectileColor: '#38bdf8',
      effectStyle: 'gemini',
    },
  },
];
