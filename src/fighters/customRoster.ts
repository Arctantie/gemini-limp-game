import type { FighterConfig } from '../engine/types';
import { ROSTER } from './roster';

const STORAGE_KEY = 'aviv_showdown_custom_roster_v1';

interface LegacyCustomFighter extends Partial<FighterConfig> {
  photoUrl?: string;
}

function normalizeCustomFighter(raw: LegacyCustomFighter): FighterConfig | null {
  if (!raw || !raw.id || !raw.name || !raw.specialMove || !raw.palette || !raw.stats) {
    return null;
  }
  return {
    id: raw.id,
    name: raw.name,
    tagline: raw.tagline ?? 'Custom Challenger',
    spriteUrl: raw.spriteUrl ?? raw.photoUrl ?? '',
    portraitUrl: raw.portraitUrl,
    spriteMode: raw.spriteMode === 'fullbody' ? 'fullbody' : 'head',
    facing: raw.facing === 'left' ? 'left' : 'right',
    spriteScale: typeof raw.spriteScale === 'number' ? raw.spriteScale : 1,
    spriteOffset: raw.spriteOffset ?? { x: 0, y: 0 },
    build: raw.build,
    palette: raw.palette,
    stats: raw.stats,
    specialMove: raw.specialMove,
    isCustom: true,
  };
}

export function loadCustomFighters(): FighterConfig[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeCustomFighter(item as LegacyCustomFighter))
      .filter((item): item is FighterConfig => item !== null);
  } catch {
    return [];
  }
}

export function saveCustomFighter(fighter: FighterConfig): FighterConfig[] {
  const existing = loadCustomFighters().filter((f) => f.id !== fighter.id);
  const updated = [...existing, { ...fighter, isCustom: true }];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota failures gracefully if storage is restricted
  }
  return updated;
}

export function deleteCustomFighter(id: string): FighterConfig[] {
  const updated = loadCustomFighters().filter((f) => f.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export function getFullRoster(): FighterConfig[] {
  return [...ROSTER, ...loadCustomFighters()];
}
