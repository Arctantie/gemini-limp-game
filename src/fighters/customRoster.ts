import type { FighterConfig } from '../engine/types';
import { ROSTER } from './roster';

const STORAGE_KEY = 'aviv_showdown_custom_roster_v1';

export function loadCustomFighters(): FighterConfig[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is FighterConfig => Boolean(item && item.id && item.name && item.specialMove))
      .map((item) => ({ ...item, isCustom: true }));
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
