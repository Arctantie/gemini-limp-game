import type { FaceCrop, FighterConfig, PixelatedAvatar } from '../engine/types';

/**
 * Digitized Big-Head Arcade Avatar Processor (NBA Jam / Neo-Geo style).
 *
 * - Renders faces at crisp 64x64 retro resolution with subtle color posterization
 *   (preserving natural skin tones, glasses, hair curls, and facial contrast).
 * - Applies per-character `faceCrop: { x, y, zoom }` (defaulting to upper-center).
 * - Clips into an anatomical rounded head-and-jaw silhouette with a crisp dark
 *   outline so photo background clutter never shows as a floating square.
 * - Uses the exact same digitized face on both Character Select portraits and
 *   in-game fighter bodies.
 * - Logs an explicit console warning if a configured photo fails to load.
 */
const FACE_PX = 64;

const DEFAULT_FACE_CROP: FaceCrop = {
  x: 0.5,
  y: 0.44,
  zoom: 1.12,
};

const avatarCache = new Map<string, PixelatedAvatar>();

function cacheKey(fighter: FighterConfig): string {
  const fc = fighter.faceCrop ?? DEFAULT_FACE_CROP;
  return [
    fighter.id,
    fighter.photoUrl,
    fc.x.toFixed(3),
    fc.y.toFixed(3),
    fc.zoom.toFixed(3),
    fighter.palette.shirt,
    fighter.palette.accent,
    fighter.palette.skin ?? '',
    fighter.palette.hair ?? '',
  ].join('|');
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Computes a zoomed square crop centered at normalized `(faceCrop.x, faceCrop.y)`
 * safely clamped within the source image dimensions.
 */
function computeFaceCropRect(
  imgW: number,
  imgH: number,
  faceCrop?: FaceCrop
): { sx: number; sy: number; size: number } {
  const fc = faceCrop ?? DEFAULT_FACE_CROP;
  const zoom = Math.max(1.0, Math.min(3.0, fc.zoom || 1.0));
  const baseSquare = Math.min(imgW, imgH);
  const size = Math.max(16, Math.round(baseSquare / zoom));

  const centerX = imgW * Math.max(0, Math.min(1, fc.x));
  const centerY = imgH * Math.max(0, Math.min(1, fc.y));

  let sx = Math.round(centerX - size / 2);
  let sy = Math.round(centerY - size / 2);

  sx = Math.max(0, Math.min(imgW - size, sx));
  sy = Math.max(0, Math.min(imgH - size, sy));

  return { sx, sy, size };
}

/**
 * Subtle digitized-arcade posterization (~48-64 visible colors per portrait).
 * Preserves natural skin tones, glasses frames, eyes, and hair detail without
 * muddying facial features.
 */
function applyDigitizedPosterization(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Clean posterization step (17 -> 16 levels/channel, crisp retro tonal bands without noise)
  const step = 17;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) {
      data[i + 3] = 0;
      continue;
    }

    // Gentle arcade contrast & clarity lift around midpoint
    const r = (data[i] - 128) * 1.1 + 128;
    const g = (data[i + 1] - 128) * 1.1 + 128;
    const b = (data[i + 2] - 128) * 1.1 + 128;

    data[i] = clampByte(Math.round(r / step) * step);
    data[i + 1] = clampByte(Math.round(g / step) * step);
    data[i + 2] = clampByte(Math.round(b / step) * step);
    data[i + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Clips the 64x64 digitized face into a clean anatomical rounded head silhouette
 * (fuller dome for hair/temples, gently tapered jaw/chin) and draws a crisp 2px
 * dark arcade outline so background clutter from photos never shows.
 */
function clipAndOutlineHead(source: HTMLCanvasElement): HTMLCanvasElement {
  const head = document.createElement('canvas');
  head.width = FACE_PX;
  head.height = FACE_PX;
  const ctx = head.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, FACE_PX, FACE_PX);

  const imgData = ctx.getImageData(0, 0, FACE_PX, FACE_PX);
  const d = imgData.data;
  const cx = (FACE_PX - 1) / 2;
  const cy = (FACE_PX - 1) * 0.485;

  const inside = new Uint8Array(FACE_PX * FACE_PX);
  for (let y = 0; y < FACE_PX; y++) {
    // Normalized vertical coordinate (-1 at top, +1 at bottom)
    const ny = (y - cy) / (FACE_PX * 0.455);
    // Taper horizontal width slightly toward the jaw/chin so neck/background corners clip cleanly
    const jawTaper = ny > 0.15 ? 1 - Math.min(0.24, (ny - 0.15) * 0.27) : 1;
    const rx = FACE_PX * 0.415 * jawTaper;

    for (let x = 0; x < FACE_PX; x++) {
      const nx = (x - cx) / rx;
      if (nx * nx + ny * ny <= 1.0) {
        inside[y * FACE_PX + x] = 1;
      } else {
        d[(y * FACE_PX + x) * 4 + 3] = 0;
      }
    }
  }

  // Crisp 2px dark arcade outline around the head silhouette
  for (let y = 0; y < FACE_PX; y++) {
    for (let x = 0; x < FACE_PX; x++) {
      if (inside[y * FACE_PX + x]) continue;
      let near = false;
      for (let oy = -2; oy <= 2 && !near; oy++) {
        for (let ox = -2; ox <= 2 && !near; ox++) {
          if (ox * ox + oy * oy > 5) continue;
          const nx = x + ox;
          const ny = y + oy;
          if (nx >= 0 && nx < FACE_PX && ny >= 0 && ny < FACE_PX && inside[ny * FACE_PX + nx]) {
            near = true;
          }
        }
      }
      if (near) {
        const idx = (y * FACE_PX + x) * 4;
        d[idx] = 12;
        d[idx + 1] = 14;
        d[idx + 2] = 24;
        d[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return head;
}

/**
 * Builds the 64x64 Character Select & HUD portrait using the EXACT same clipped
 * digitized face composited over the fighter's unique retro arcade backdrop.
 */
function buildPortraitFromHead(headCanvas: HTMLCanvasElement, fighter: FighterConfig): HTMLCanvasElement {
  const portrait = document.createElement('canvas');
  portrait.width = FACE_PX;
  portrait.height = FACE_PX;
  const ctx = portrait.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Deep arcade frame background tinted with fighter's unique colors
  const bgGrad = ctx.createLinearGradient(0, 0, 0, FACE_PX);
  bgGrad.addColorStop(0, '#141e36');
  bgGrad.addColorStop(1, darkenHex(fighter.palette.accent, 0.42));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, FACE_PX, FACE_PX);

  // Subtle retro diagonal energy stripe behind head
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(24, 0);
  ctx.lineTo(10, FACE_PX);
  ctx.lineTo(-4, FACE_PX);
  ctx.closePath();
  ctx.fill();

  // Fighter's unique shirt shoulders peeking at bottom of portrait
  ctx.fillStyle = '#0e111b';
  ctx.fillRect(8, FACE_PX - 13, FACE_PX - 16, 13);
  ctx.fillStyle = fighter.palette.shirt;
  ctx.fillRect(10, FACE_PX - 11, FACE_PX - 20, 11);
  ctx.fillStyle = fighter.palette.accent;
  ctx.fillRect(24, FACE_PX - 11, 16, 4);

  // Composite the exact digitized Big Head centered in the portrait!
  ctx.drawImage(headCanvas, 2, 0, FACE_PX - 4, FACE_PX - 4);
  return portrait;
}

function digitizeImageElement(img: HTMLImageElement, fighter: FighterConfig): PixelatedAvatar {
  const rawFace = document.createElement('canvas');
  rawFace.width = FACE_PX;
  rawFace.height = FACE_PX;
  const rCtx = rawFace.getContext('2d')!;
  rCtx.imageSmoothingEnabled = true;
  rCtx.imageSmoothingQuality = 'high';

  const { sx, sy, size } = computeFaceCropRect(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    fighter.faceCrop
  );

  // Draw tightly into inner 60x60 so the 2px outline fits cleanly inside 64x64
  rCtx.drawImage(img, sx, sy, size, size, 2, 2, FACE_PX - 4, FACE_PX - 4);
  applyDigitizedPosterization(rCtx, FACE_PX, FACE_PX);

  const headCanvas = clipAndOutlineHead(rawFace);
  const portraitCanvas = buildPortraitFromHead(headCanvas, fighter);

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
 * Procedural pixel-art fallback used ONLY for Quick Add previews without an
 * uploaded photo, or if a configured photo file fails to load (with a console warning).
 */
export function generateProceduralAvatar(fighter: FighterConfig): PixelatedAvatar {
  const hash = hashString(fighter.id);
  const skin = fighter.palette.skin ?? '#f1c29b';
  const skinShadow = darkenHex(skin, 0.82);
  const hair = fighter.palette.hair ?? '#2b1d14';
  const hairStyle = hash % 2;

  const base = document.createElement('canvas');
  base.width = 20;
  base.height = 20;
  const hctx = base.getContext('2d')!;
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

  px(4, 2, 12, 4, hair);
  px(hairStyle === 0 ? 6 : 5, 1, hairStyle === 0 ? 8 : 10, 2, hair);
  px(3, 4, 2, 5, hair);
  px(15, 4, 2, 5, hair);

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
  headCanvas.width = FACE_PX;
  headCanvas.height = FACE_PX;
  const hc = headCanvas.getContext('2d')!;
  hc.imageSmoothingEnabled = false;
  hc.drawImage(base, 0, 0, FACE_PX, FACE_PX);

  const portraitCanvas = buildPortraitFromHead(headCanvas, fighter);
  return { portraitCanvas, headCanvas, fromPhoto: false };
}

/**
 * Loads and digitizes a fighter's photo. Never silently hides a broken photoUrl:
 * logs an explicit console.warn with the missing path if loading fails.
 */
export async function loadPixelatedAvatar(fighter: FighterConfig): Promise<PixelatedAvatar> {
  const key = cacheKey(fighter);
  const cached = avatarCache.get(key);
  if (cached) return cached;

  if (!fighter.photoUrl || fighter.photoUrl.trim() === '') {
    if (!fighter.isCustom) {
      console.warn(
        `[Aviv Showdown] Fighter "${fighter.name}" (${fighter.id}) has an empty photoUrl. Using procedural fallback.`
      );
    }
    const fallback = generateProceduralAvatar(fighter);
    avatarCache.set(key, fallback);
    return fallback;
  }

  return new Promise<PixelatedAvatar>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const result = digitizeImageElement(img, fighter);
        avatarCache.set(key, result);
        resolve(result);
      } catch (err) {
        console.warn(
          `[Aviv Showdown] Failed to process photo for "${fighter.name}" at "${fighter.photoUrl}":`,
          err
        );
        const fallback = generateProceduralAvatar(fighter);
        avatarCache.set(key, fallback);
        resolve(fallback);
      }
    };
    img.onerror = () => {
      console.warn(
        `[Aviv Showdown] Photo not found or failed to load for "${fighter.name}" at "${fighter.photoUrl}". Check public/characters/ and roster.ts.`
      );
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
  return generateProceduralAvatar(fighter);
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

    const rawFace = document.createElement('canvas');
    rawFace.width = FACE_PX;
    rawFace.height = FACE_PX;
    const rCtx = rawFace.getContext('2d')!;
    rCtx.imageSmoothingEnabled = true;
    rCtx.imageSmoothingQuality = 'high';
    const { sx, sy, size } = computeFaceCropRect(img.naturalWidth || img.width, img.naturalHeight || img.height);
    rCtx.drawImage(img, sx, sy, size, size, 0, 0, FACE_PX, FACE_PX);
    applyDigitizedPosterization(rCtx, FACE_PX, FACE_PX);
    return rawFace.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
