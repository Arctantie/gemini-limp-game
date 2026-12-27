import type { FighterConfig, PixelatedAvatar } from '../engine/types';

/**
 * High-clarity retro arcade avatar processor.
 * Renders 72x72 portraits (Character Select / HUD) and 56x56 oval-masked heads
 * with crisp arcade outlines and gentle 5-bit per-channel retro color posterization
 * (32 levels per channel, preserving natural facial features, glasses, smiles,
 * and skin tones while maintaining an authentic 16-bit/arcade crisp pixel vibe).
 */
const PORTRAIT_PX = 72;
const HEAD_PX = 56;

const avatarCache = new Map<string, PixelatedAvatar>();

function cacheKey(fighter: FighterConfig): string {
  return `${fighter.id}|${fighter.photoUrl}|${fighter.palette.shirt}|${fighter.palette.accent}|${fighter.palette.skin ?? ''}|${fighter.palette.hair ?? ''}`;
}

function computeFaceCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  const sx = Math.floor((width - size) / 2);
  let sy = Math.floor((height - size) / 2);
  if (height > width) {
    sy = Math.floor((height - size) * 0.18);
  }
  return { sx, sy, size };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Retro arcade color quantization (clean 16-bit SNES/Neo-Geo 5-bit color depth
 * with subtle contrast pop) so photos feel genuinely arcade-stylized WITHOUT
 * losing glasses frames, eyes, smiles, or facial likeness.
 */
function stylizeArcadePortrait(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // 2x2 subtle ordered dither matrix for crisp retro tonal transitions
  const bayer = [
    [-3, 3],
    [4, -2],
  ];

  // Quantize to ~20 steps per channel (step size 13) -> crisp arcade look, crystal-clear likeness
  const step = 13;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a < 128) {
        data[idx + 3] = 0;
        continue;
      }

      const d = bayer[y & 1][x & 1];
      // Slight contrast & vibrance lift for arcade pop
      const r0 = (data[idx] - 128) * 1.08 + 128 + d;
      const g0 = (data[idx + 1] - 128) * 1.08 + 128 + d;
      const b0 = (data[idx + 2] - 128) * 1.08 + 128 + d;

      data[idx] = clampByte(Math.round(r0 / step) * step);
      data[idx + 1] = clampByte(Math.round(g0 / step) * step);
      data[idx + 2] = clampByte(Math.round(b0 / step) * step);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Create a crisp 56x56 oval-masked head sprite with a 2px dark arcade outline
 * directly from the source image so every friend is immediately recognizable in combat.
 */
function buildMaskedHeadFromImage(img: HTMLImageElement): HTMLCanvasElement {
  const head = document.createElement('canvas');
  head.width = HEAD_PX;
  head.height = HEAD_PX;
  const ctx = head.getContext('2d')!;
  // Smooth high-quality downscale from original photo -> crisp stylized arcade pixels
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const { sx, sy, size } = computeFaceCrop(img.naturalWidth || img.width, img.naturalHeight || img.height);
  ctx.drawImage(img, sx, sy, size, size, 2, 2, HEAD_PX - 4, HEAD_PX - 4);
  stylizeArcadePortrait(ctx, HEAD_PX, HEAD_PX);

  const imgData = ctx.getImageData(0, 0, HEAD_PX, HEAD_PX);
  const d = imgData.data;
  const cx = (HEAD_PX - 1) / 2;
  const cy = (HEAD_PX - 1) / 2;
  const rx = HEAD_PX * 0.43;
  const ry = HEAD_PX * 0.455;

  const inside = new Uint8Array(HEAD_PX * HEAD_PX);
  for (let y = 0; y < HEAD_PX; y++) {
    for (let x = 0; x < HEAD_PX; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1.0) {
        inside[y * HEAD_PX + x] = 1;
      } else {
        const idx = (y * HEAD_PX + x) * 4;
        d[idx + 3] = 0;
      }
    }
  }

  // Crisp 2px dark arcade outline around the masked head
  for (let y = 0; y < HEAD_PX; y++) {
    for (let x = 0; x < HEAD_PX; x++) {
      if (inside[y * HEAD_PX + x]) continue;
      let near = false;
      for (let oy = -2; oy <= 2 && !near; oy++) {
        for (let ox = -2; ox <= 2 && !near; ox++) {
          if (ox * ox + oy * oy > 4) continue;
          const nx = x + ox;
          const ny = y + oy;
          if (nx >= 0 && nx < HEAD_PX && ny >= 0 && ny < HEAD_PX && inside[ny * HEAD_PX + nx]) {
            near = true;
          }
        }
      }
      if (near) {
        const idx = (y * HEAD_PX + x) * 4;
        d[idx] = 14;
        d[idx + 1] = 16;
        d[idx + 2] = 26;
        d[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return head;
}

function pixelateImageElement(img: HTMLImageElement): PixelatedAvatar {
  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = PORTRAIT_PX;
  portraitCanvas.height = PORTRAIT_PX;
  const pCtx = portraitCanvas.getContext('2d')!;
  pCtx.imageSmoothingEnabled = true;
  pCtx.imageSmoothingQuality = 'high';

  const { sx, sy, size } = computeFaceCrop(img.naturalWidth || img.width, img.naturalHeight || img.height);
  pCtx.drawImage(img, sx, sy, size, size, 0, 0, PORTRAIT_PX, PORTRAIT_PX);
  stylizeArcadePortrait(pCtx, PORTRAIT_PX, PORTRAIT_PX);

  const headCanvas = buildMaskedHeadFromImage(img);
  return { portraitCanvas, headCanvas, fromPhoto: true };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function darkenHex(hex: string, factor = 0.72): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1a1a24';
  const r = Math.floor(parseInt(clean.slice(0, 2), 16) * factor);
  const g = Math.floor(parseInt(clean.slice(2, 4), 16) * factor);
  const b = Math.floor(parseInt(clean.slice(4, 6), 16) * factor);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Automatic procedural pixel-art avatar fallback when a character photo
 * is not present yet in `public/characters/`.
 */
export function generateProceduralAvatar(fighter: FighterConfig): PixelatedAvatar {
  const hash = hashString(fighter.id);
  const skin = fighter.palette.skin ?? '#f1c29b';
  const skinShadow = darkenHex(skin, 0.82);
  const hair = fighter.palette.hair ?? '#2b1d14';
  const accent = fighter.palette.accent;
  const shirt = fighter.palette.shirt;
  const hairStyle = hash % 3;

  const baseHead = document.createElement('canvas');
  baseHead.width = 20;
  baseHead.height = 20;
  const hctx = baseHead.getContext('2d')!;
  hctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    hctx.fillStyle = color;
    hctx.fillRect(x, y, w, h);
  };

  px(4, 3, 12, 15, '#12121a');
  px(3, 5, 14, 11, '#12121a');
  px(5, 4, 10, 13, skin);
  px(4, 6, 12, 9, skin);
  px(3, 9, 1, 3, skinShadow);
  px(16, 9, 1, 3, skinShadow);
  px(5, 15, 10, 2, skinShadow);

  if (hairStyle === 0) {
    px(4, 2, 12, 4, hair);
    px(6, 1, 8, 2, hair);
    px(3, 4, 2, 5, hair);
    px(15, 4, 2, 4, hair);
  } else {
    px(4, 2, 12, 4, hair);
    px(5, 1, 10, 2, hair);
    px(3, 4, 2, 5, hair);
    px(15, 4, 2, 5, hair);
  }

  px(6, 8, 3, 1, hair);
  px(12, 8, 3, 1, hair);
  px(6, 9, 3, 2, '#f4f6fc');
  px(12, 9, 3, 2, '#f4f6fc');
  px(7, 9, 2, 2, '#141824');
  px(13, 9, 2, 2, '#141824');
  px(7, 9, 1, 1, '#ffffff');
  px(13, 9, 1, 1, '#ffffff');
  px(10, 11, 1, 2, skinShadow);
  px(8, 14, 5, 1, '#5e2c26');

  const headCanvas = document.createElement('canvas');
  headCanvas.width = HEAD_PX;
  headCanvas.height = HEAD_PX;
  const hc = headCanvas.getContext('2d')!;
  hc.imageSmoothingEnabled = false;
  hc.drawImage(baseHead, 0, 0, HEAD_PX, HEAD_PX);

  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = PORTRAIT_PX;
  portraitCanvas.height = PORTRAIT_PX;
  const pctx = portraitCanvas.getContext('2d')!;
  pctx.imageSmoothingEnabled = false;

  pctx.fillStyle = '#18243d';
  pctx.fillRect(0, 0, PORTRAIT_PX, PORTRAIT_PX);
  pctx.fillStyle = '#243658';
  pctx.fillRect(0, 0, PORTRAIT_PX, 28);
  pctx.fillStyle = darkenHex(accent, 0.55);
  pctx.fillRect(0, 54, PORTRAIT_PX, 18);

  pctx.fillStyle = '#12121a';
  pctx.fillRect(10, 54, 52, 18);
  pctx.fillStyle = shirt;
  pctx.fillRect(12, 56, 48, 16);
  pctx.fillStyle = accent;
  pctx.fillRect(28, 56, 16, 6);

  pctx.drawImage(baseHead, 8, 8, 56, 56);

  return { portraitCanvas, headCanvas, fromPhoto: false };
}

export async function loadPixelatedAvatar(fighter: FighterConfig): Promise<PixelatedAvatar> {
  const key = cacheKey(fighter);
  const cached = avatarCache.get(key);
  if (cached) return cached;

  if (!fighter.photoUrl || fighter.photoUrl.trim() === '') {
    const fallback = generateProceduralAvatar(fighter);
    avatarCache.set(key, fallback);
    return fallback;
  }

  return new Promise<PixelatedAvatar>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const result = pixelateImageElement(img);
        avatarCache.set(key, result);
        resolve(result);
      } catch {
        const fallback = generateProceduralAvatar(fighter);
        avatarCache.set(key, fallback);
        resolve(fallback);
      }
    };
    img.onerror = () => {
      const fallback = generateProceduralAvatar(fighter);
      avatarCache.set(key, fallback);
      resolve(fallback);
    };
    img.src = fighter.photoUrl;
  });
}

export function getCachedAvatar(fighter: FighterConfig): PixelatedAvatar {
  const key = cacheKey(fighter);
  const cached = avatarCache.get(key);
  if (cached) return cached;
  const fallback = generateProceduralAvatar(fighter);
  avatarCache.set(key, fallback);
  return fallback;
}

export async function preloadRosterAvatars(roster: FighterConfig[]): Promise<Map<string, PixelatedAvatar>> {
  const entries = await Promise.all(
    roster.map(async (fighter) => [fighter.id, await loadPixelatedAvatar(fighter)] as const)
  );
  return new Map(entries);
}

export async function processUploadedPhotoToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode uploaded image.'));
      el.src = objectUrl;
    });

    const { portraitCanvas } = pixelateImageElement(img);
    return portraitCanvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
