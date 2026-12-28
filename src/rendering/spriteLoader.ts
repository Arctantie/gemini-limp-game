import type { FighterConfig, LoadedFighterSprites } from '../engine/types';

const spriteCache = new Map<string, LoadedFighterSprites>();
const imagePromiseCache = new Map<string, Promise<HTMLImageElement | null>>();

/**
 * Safely resolves a sprite path relative to Vite's BASE_URL so assets in
 * `public/characters/` load cleanly both locally and on any deployed subpath.
 */
export function resolveSpriteAssetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }

  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = trimmed.replace(/^(\.\/|\/)+/, '');
  return `${normalizedBase}${normalizedPath}`;
}

function getInitials(name: string): string {
  const parts = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Generates an unmistakable palette-colored retro silhouette labeled with the
 * character's initials whenever a configured PNG fails to load or is missing.
 */
export function createMissingSpriteSilhouette(
  fighter: FighterConfig,
  kind: 'head' | 'fullbody' | 'portrait'
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const initials = getInitials(fighter.name);
  const { shirt, outfit, accent } = fighter.palette;

  if (kind === 'fullbody') {
    canvas.width = 64;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    // Retro fighter silhouette with crisp dark outline & transparent background
    const drawBlock = (x: number, y: number, w: number, h: number, fill: string) => {
      ctx.fillStyle = '#0c101b';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
    };

    // Head silhouette
    drawBlock(18, 8, 28, 26, accent);
    // Torso silhouette
    drawBlock(14, 38, 36, 28, shirt);
    // Arms
    drawBlock(6, 40, 8, 22, accent);
    drawBlock(50, 40, 8, 22, accent);
    // Legs
    drawBlock(16, 68, 13, 24, outfit);
    drawBlock(35, 68, 13, 24, outfit);

    // Bold initials label in center
    ctx.fillStyle = '#0c101b';
    ctx.fillRect(16, 13, 32, 16);
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(initials, 33, 22);
    return canvas;
  }

  // "head" or "portrait" silhouette (64x64 transparent pixel-art badge)
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Pixelated rounded-corner badge silhouette in fighter's palette
  ctx.fillStyle = '#0c101b';
  ctx.fillRect(8, 4, 48, 56);
  ctx.fillRect(4, 8, 56, 48);

  ctx.fillStyle = shirt;
  ctx.fillRect(10, 6, 44, 52);
  ctx.fillRect(6, 10, 52, 44);

  // Accent header stripe + dashed missing-sprite corners
  ctx.fillStyle = accent;
  ctx.fillRect(10, 6, 44, 10);
  ctx.fillRect(10, 48, 44, 10);

  // Dark inner plate for unmistakable initials readability
  ctx.fillStyle = '#0c101b';
  ctx.fillRect(12, 18, 40, 28);
  ctx.fillStyle = outfit;
  ctx.fillRect(14, 20, 36, 24);

  ctx.font = 'bold 14px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0c101b';
  ctx.fillText(initials, 33, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(initials, 32, 33);

  return canvas;
}

function loadRawImage(resolvedUrl: string): Promise<HTMLImageElement | null> {
  if (!resolvedUrl) return Promise.resolve(null);

  const existing = imagePromiseCache.get(resolvedUrl);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = resolvedUrl;
  });

  imagePromiseCache.set(resolvedUrl, promise);
  return promise;
}

function cacheKey(fighter: FighterConfig): string {
  return [
    fighter.id,
    fighter.spriteUrl,
    fighter.portraitUrl ?? '',
    fighter.spriteMode,
    fighter.palette.shirt,
    fighter.palette.outfit,
    fighter.palette.accent,
  ].join('|');
}

/**
 * Loads the fighter's raw transparent PNG sprite (and optional portrait PNG)
 * with zero runtime pixelation, cropping, or color quantization.
 * Logs a clear console warning on any missing or unreadable URL.
 */
export async function loadFighterSprites(fighter: FighterConfig): Promise<LoadedFighterSprites> {
  const key = cacheKey(fighter);
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const resolvedSpriteUrl = resolveSpriteAssetUrl(fighter.spriteUrl);
  const rawPortraitUrl = fighter.portraitUrl?.trim() ? fighter.portraitUrl : fighter.spriteUrl;
  const resolvedPortraitUrl = resolveSpriteAssetUrl(rawPortraitUrl);

  const spriteImg = await loadRawImage(resolvedSpriteUrl);
  const portraitImg =
    resolvedPortraitUrl === resolvedSpriteUrl
      ? spriteImg
      : await loadRawImage(resolvedPortraitUrl);

  if (!spriteImg) {
    const urlLabel = resolvedSpriteUrl || '(empty spriteUrl)';
    console.warn(
      `[Aviv Showdown] Missing sprite PNG for "${fighter.name}" (${fighter.id}): failed to load "${urlLabel}". Check public/characters/ and src/fighters/roster.ts.`
    );
  }

  if (!portraitImg && resolvedPortraitUrl !== resolvedSpriteUrl) {
    const urlLabel = resolvedPortraitUrl || '(empty portraitUrl)';
    console.warn(
      `[Aviv Showdown] Missing portrait PNG for "${fighter.name}" (${fighter.id}): failed to load "${urlLabel}". Check public/characters/ and src/fighters/roster.ts.`
    );
  }

  const spriteSource =
    spriteImg ?? createMissingSpriteSilhouette(fighter, fighter.spriteMode);
  const portraitSource =
    portraitImg ??
    (resolvedPortraitUrl === resolvedSpriteUrl && spriteSource instanceof HTMLCanvasElement
      ? spriteSource
      : createMissingSpriteSilhouette(fighter, 'portrait'));

  const result: LoadedFighterSprites = {
    spriteSource,
    portraitSource,
    spriteWidth:
      spriteSource instanceof HTMLImageElement ? spriteSource.naturalWidth : spriteSource.width,
    spriteHeight:
      spriteSource instanceof HTMLImageElement ? spriteSource.naturalHeight : spriteSource.height,
    portraitWidth:
      portraitSource instanceof HTMLImageElement
        ? portraitSource.naturalWidth
        : portraitSource.width,
    portraitHeight:
      portraitSource instanceof HTMLImageElement
        ? portraitSource.naturalHeight
        : portraitSource.height,
    spriteLoaded: spriteImg !== null,
    portraitLoaded: portraitImg !== null,
  };

  spriteCache.set(key, result);
  return result;
}

/**
 * Synchronous lookup for rendering (falls back to initials silhouette only while
 * preloading is still in flight).
 */
export function getCachedFighterSprites(fighter: FighterConfig): LoadedFighterSprites {
  const key = cacheKey(fighter);
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const spriteFallback = createMissingSpriteSilhouette(fighter, fighter.spriteMode);
  const portraitFallback = createMissingSpriteSilhouette(fighter, 'portrait');
  return {
    spriteSource: spriteFallback,
    portraitSource: portraitFallback,
    spriteWidth: spriteFallback.width,
    spriteHeight: spriteFallback.height,
    portraitWidth: portraitFallback.width,
    portraitHeight: portraitFallback.height,
    spriteLoaded: false,
    portraitLoaded: false,
  };
}

/**
 * Preloads all sprites for the provided fighter list in parallel.
 */
export async function preloadRosterSprites(
  roster: FighterConfig[]
): Promise<Map<string, LoadedFighterSprites>> {
  const entries = await Promise.all(
    roster.map(async (fighter) => [fighter.id, await loadFighterSprites(fighter)] as const)
  );
  return new Map(entries);
}

/**
 * Loads a fighter's sprites with an optional alternate portrait override.
 * Falls back safely to the fighter's default portrait if the alt PNG is missing.
 */
export async function loadSpritesWithAltPortrait(
  fighter: FighterConfig,
  altPortraitUrl: string | null | undefined
): Promise<LoadedFighterSprites> {
  const base = await loadFighterSprites(fighter);
  if (!altPortraitUrl?.trim()) return base;

  const resolvedAlt = resolveSpriteAssetUrl(altPortraitUrl);
  const altImg = await loadRawImage(resolvedAlt);
  if (!altImg) return base;

  const useForBodyHead = fighter.spriteMode === 'head';
  return {
    ...base,
    ...(useForBodyHead
      ? {
          spriteSource: altImg,
          spriteWidth: altImg.naturalWidth,
          spriteHeight: altImg.naturalHeight,
          spriteLoaded: true,
        }
      : {}),
    portraitSource: altImg,
    portraitWidth: altImg.naturalWidth,
    portraitHeight: altImg.naturalHeight,
    portraitLoaded: true,
  };
}

/**
 * Reads an uploaded transparent PNG sprite directly as a raw data URL without
 * running any photo cropping, downscaling, or color quantization.
 */
export function readSpriteFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read uploaded sprite file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read uploaded sprite file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Draws a transparent sprite onto a target box using crisp nearest-neighbor
 * scaling while preserving natural aspect ratio (contain fit).
 */
export function drawSpriteContain(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  if (srcW <= 0 || srcH <= 0 || dw <= 0 || dh <= 0) return;
  const scale = Math.min(dw / srcW, dh / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const ox = dx + (dw - drawW) / 2;
  const oy = dy + (dh - drawH) / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, ox, oy, drawW, drawH);
}
