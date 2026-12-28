export type BadgeTierId =
  | 'rookie'
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'emerald'
  | 'ruby'
  | 'neon'
  | 'mythic'
  | 'legend';

export interface LevelBadgeDef {
  id: BadgeTierId;
  minLevel: number;
  label: string;
  shortLabel: string;
  icon: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  textColor: string;
}

/**
 * Distinct retro Level Badges evolving at milestone tiers across Account Levels 1–50.
 * Purely cosmetic — never locks playable characters.
 */
export const LEVEL_BADGE_TIERS: ReadonlyArray<LevelBadgeDef> = [
  {
    id: 'rookie',
    minLevel: 1,
    label: 'ROOKIE',
    shortLabel: 'RK',
    icon: '◆',
    primaryColor: '#64748b',
    secondaryColor: '#334155',
    glowColor: 'rgba(148, 163, 184, 0.3)',
    textColor: '#f8fafc',
  },
  {
    id: 'bronze',
    minLevel: 5,
    label: 'BRONZE',
    shortLabel: 'BR',
    icon: '▲',
    primaryColor: '#cd7f32',
    secondaryColor: '#7c4316',
    glowColor: 'rgba(205, 127, 50, 0.45)',
    textColor: '#fff7ed',
  },
  {
    id: 'silver',
    minLevel: 10,
    label: 'SILVER',
    shortLabel: 'SV',
    icon: '◈',
    primaryColor: '#cbd5e1',
    secondaryColor: '#475569',
    glowColor: 'rgba(226, 232, 240, 0.5)',
    textColor: '#0f172a',
  },
  {
    id: 'gold',
    minLevel: 15,
    label: 'GOLD',
    shortLabel: 'GD',
    icon: '★',
    primaryColor: '#ffb703',
    secondaryColor: '#b45309',
    glowColor: 'rgba(255, 183, 3, 0.55)',
    textColor: '#1e1b0a',
  },
  {
    id: 'platinum',
    minLevel: 20,
    label: 'PLATINUM',
    shortLabel: 'PT',
    icon: '❖',
    primaryColor: '#7dd3fc',
    secondaryColor: '#0369a1',
    glowColor: 'rgba(125, 211, 252, 0.55)',
    textColor: '#082f49',
  },
  {
    id: 'emerald',
    minLevel: 25,
    label: 'EMERALD',
    shortLabel: 'EM',
    icon: '⬢',
    primaryColor: '#34d399',
    secondaryColor: '#047857',
    glowColor: 'rgba(52, 211, 153, 0.55)',
    textColor: '#022c22',
  },
  {
    id: 'ruby',
    minLevel: 30,
    label: 'RUBY',
    shortLabel: 'RB',
    icon: '♦',
    primaryColor: '#fb7185',
    secondaryColor: '#be123c',
    glowColor: 'rgba(251, 113, 133, 0.6)',
    textColor: '#fff1f2',
  },
  {
    id: 'neon',
    minLevel: 35,
    label: 'NEON',
    shortLabel: 'NN',
    icon: '⚡',
    primaryColor: '#00f5ff',
    secondaryColor: '#7c3aed',
    glowColor: 'rgba(0, 245, 255, 0.7)',
    textColor: '#0b1021',
  },
  {
    id: 'mythic',
    minLevel: 40,
    label: 'MYTHIC',
    shortLabel: 'MY',
    icon: '✹',
    primaryColor: '#f472b6',
    secondaryColor: '#6d28d9',
    glowColor: 'rgba(244, 114, 182, 0.7)',
    textColor: '#fdf2f8',
  },
  {
    id: 'legend',
    minLevel: 50,
    label: 'LEGEND',
    shortLabel: 'LG',
    icon: '♛',
    primaryColor: '#fde047',
    secondaryColor: '#ea580c',
    glowColor: 'rgba(253, 224, 71, 0.85)',
    textColor: '#1f1002',
  },
];

export function getLevelBadge(level: number): LevelBadgeDef {
  const clamped = Math.max(1, Math.min(50, Math.floor(Number(level) || 1)));
  let best = LEVEL_BADGE_TIERS[0];
  for (const tier of LEVEL_BADGE_TIERS) {
    if (clamped >= tier.minLevel) {
      best = tier;
    }
  }
  return best;
}

export function isBadgeMilestoneLevel(level: number): LevelBadgeDef | null {
  return LEVEL_BADGE_TIERS.find((t) => t.minLevel === level && level > 1) ?? null;
}

/**
 * Compact HTML Level Badge + Level Number pill for headers, lobbies, and post-match UI.
 */
export function renderLevelBadgeHtml(
  level: number,
  options?: { compact?: boolean; showTierLabel?: boolean; id?: string; extraClass?: string }
): string {
  const clamped = Math.max(1, Math.min(50, Math.floor(Number(level) || 1)));
  const badge = getLevelBadge(clamped);
  const compactClass = options?.compact ? 'is-compact' : '';
  const extraClass = options?.extraClass ? ` ${options.extraClass}` : '';
  const idAttr = options?.id ? ` id="${options.id}"` : '';
  const tierText = options?.showTierLabel
    ? `<span class="lvl-badge-tier">${badge.label}</span>`
    : '';
  return `
    <span${idAttr}
      class="lvl-badge lvl-badge-${badge.id} ${compactClass}${extraClass}"
      title="Level ${clamped} • ${badge.label}"
      style="--badge-a:${badge.primaryColor};--badge-b:${badge.secondaryColor};--badge-glow:${badge.glowColor};--badge-ink:${badge.textColor}"
    >
      <span class="lvl-badge-icon" aria-hidden="true">${badge.icon}</span>
      <span class="lvl-badge-num">LV ${clamped}</span>
      ${tierText}
    </span>
  `;
}

/**
 * Crisp retro canvas badge renderer for Pre-Match Intros.
 */
export function drawCanvasLevelBadge(
  ctx: CanvasRenderingContext2D,
  level: number,
  x: number,
  y: number
): number {
  const clamped = Math.max(1, Math.min(50, Math.floor(Number(level) || 1)));
  const badge = getLevelBadge(clamped);
  const label = `${badge.icon} LV ${clamped}`;

  ctx.save();
  ctx.font = 'bold 5.5px "Press Start 2P", monospace';
  const w = Math.ceil(ctx.measureText(label).width + 10);
  const h = 13;

  ctx.fillStyle = '#070b15';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = badge.primaryColor;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = badge.secondaryColor;
  ctx.fillRect(x, y + h - 3, w, 3);
  ctx.fillStyle = badge.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + (h - 2) / 2 + 0.5);
  ctx.restore();

  return w;
}
