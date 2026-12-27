import type { FighterConfig, PixelatedAvatar } from '../engine/types';

/**
 * Curated 64-color retro 8-bit/16-bit Arcade palette.
 * Includes rich facial skin shades, lip/tongue pinks, glasses dark grays,
 * curly brown/black hair tones, and vibrant arcade colors so real friend
 * photos quantize cleanly while staying instantly recognizable.
 */
const ARCADE_8BIT_PALETTE: ReadonlyArray<[number, number, number]> = [
  // Neutrals, outlines & glasses frames
  [12, 12, 18],
  [28, 28, 36],
  [52, 54, 66],
  [84, 88, 104],
  [122, 126, 142],
  [166, 172, 188],
  [208, 212, 224],
  [242, 244, 248],
  // Skin tones (broad nuanced ramp for real portraits)
  [254, 234, 218],
  [248, 214, 190],
  [238, 190, 162],
  [224, 166, 136],
  [206, 142, 112],
  [184, 118, 88],
  [158, 96, 68],
  [130, 76, 52],
  [98, 56, 38],
  [68, 38, 26],
  // Rosy cheeks, lips & tongue tones
  [236, 152, 152],
  [216, 118, 122],
  [188, 86, 94],
  [152, 66, 76],
  [244, 184, 178],
  // Hair browns, curls & shadows
  [36, 22, 16],
  [58, 36, 24],
  [86, 54, 34],
  [118, 76, 48],
  [154, 102, 62],
  [196, 142, 82],
  [236, 198, 118],
  // Reds & pinks
  [128, 24, 34],
  [198, 38, 52],
  [236, 76, 76],
  [204, 62, 124],
  [246, 132, 178],
  // Oranges & yellows
  [176, 76, 22],
  [234, 118, 28],
  [252, 178, 38],
  [252, 226, 92],
  // Greens & olives (e.g. olive polo, background plants)
  [24, 86, 56],
  [42, 148, 92],
  [98, 202, 112],
  [176, 232, 142],
  [68, 66, 54],
  [104, 98, 80],
  [146, 138, 112],
  [192, 184, 154],
  // Teals, blues & cyans
  [24, 108, 120],
  [44, 174, 184],
  [20, 44, 98],
  [34, 84, 168],
  [58, 142, 224],
  [122, 202, 248],
  [0, 212, 232],
  // Warm indoor wall / wood / curtain tones
  [162, 158, 152],
  [206, 202, 194],
  [232, 226, 214],
  [128, 102, 78],
  [174, 142, 106],
  [92, 74, 64],
  // Purples / indigos
  [58, 34, 96],
  [104, 58, 158],
  [158, 102, 214],
  [76, 58, 72],
];

const PORTRAIT_PX = 40;
const HEAD_PX = 28;

const avatarCache = new Map<string, PixelatedAvatar>();

function cacheKey(fighter: FighterConfig): string {
  return `${fighter.id}|${fighter.photoUrl}|${fighter.palette.shirt}|${fighter.palette.accent}|${fighter.palette.skin ?? ''}|${fighter.palette.hair ?? ''}`;
}

function nearestPaletteColor(r: number, g: number, b: number): [number, number, number] {
  let best = ARCADE_8BIT_PALETTE[0];
  let bestDist = Infinity;

  for (let i = 0; i < ARCADE_8BIT_PALETTE.length; i++) {
    const c = ARCADE_8BIT_PALETTE[i];
    const dr = r - c[0];
    const dg = g - c[1];
    const db = b - c[2];
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

/**
 * Compute a centered square crop biased slightly upward for portrait photos
 * so the face/head stays nicely framed.
 */
function computeFaceCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  const sx = Math.floor((width - size) / 2);
  let sy = Math.floor((height - size) / 2);
  if (height > width) {
    sy = Math.floor((height - size) * 0.2);
  }
  return { sx, sy, size };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Quantize an offscreen canvas in-place into the 8-bit arcade palette with
 * subtle 2x2 Bayer dithering and crisp facial contrast preservation.
 */
function quantizeCanvasTo8Bit(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const bayer = [
    [-5, 5],
    [8, -2],
  ];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a < 128) {
        data[idx + 3] = 0;
        continue;
      }

      const dither = bayer[y & 1][x & 1];
      const r = clampByte((data[idx] - 128) * 1.1 + 128 + dither);
      const g = clampByte((data[idx + 1] - 128) * 1.1 + 128 + dither);
      const b = clampByte((data[idx + 2] - 128) * 1.1 + 128 + dither);

      const [qr, qg, qb] = nearestPaletteColor(r, g, b);
      data[idx] = qr;
      data[idx + 1] = qg;
      data[idx + 2] = qb;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Create a rounded/head-masked 28x28 sprite with a crisp 1px dark arcade outline
 * directly from the source image so glasses, hair, and expressions stay recognizable.
 */
function buildMaskedHeadFromImage(img: HTMLImageElement): HTMLCanvasElement {
  const head = document.createElement('canvas');
  head.width = HEAD_PX;
  head.height = HEAD_PX;
  const ctx = head.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const { sx, sy, size } = computeFaceCrop(img.naturalWidth || img.width, img.naturalHeight || img.height);
  // Draw slightly tighter inner face area inside 28x28 (leaving 1px border for outline)
  ctx.drawImage(img, sx, sy, size, size, 1, 1, HEAD_PX - 2, HEAD_PX - 2);
  quantizeCanvasTo8Bit(ctx, HEAD_PX, HEAD_PX);

  const imgData = ctx.getImageData(0, 0, HEAD_PX, HEAD_PX);
  const d = imgData.data;
  const cx = (HEAD_PX - 1) / 2;
  const cy = (HEAD_PX - 1) / 2;
  const rx = 12.1;
  const ry = 12.6;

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

  // Crisp 1px dark arcade outline
  for (let y = 0; y < HEAD_PX; y++) {
    for (let x = 0; x < HEAD_PX; x++) {
      if (inside[y * HEAD_PX + x]) continue;
      const touches =
        (x > 0 && inside[y * HEAD_PX + (x - 1)]) ||
        (x < HEAD_PX - 1 && inside[y * HEAD_PX + (x + 1)]) ||
        (y > 0 && inside[(y - 1) * HEAD_PX + x]) ||
        (y < HEAD_PX - 1 && inside[(y + 1) * HEAD_PX + x]);
      if (touches) {
        const idx = (y * HEAD_PX + x) * 4;
        d[idx] = 14;
        d[idx + 1] = 14;
        d[idx + 2] = 22;
        d[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return head;
}

/**
 * Pixelate an HTMLImageElement into both a 40x40 portrait and a 28x28 fighter head.
 */
function pixelateImageElement(img: HTMLImageElement): PixelatedAvatar {
  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = PORTRAIT_PX;
  portraitCanvas.height = PORTRAIT_PX;
  const pCtx = portraitCanvas.getContext('2d')!;
  pCtx.imageSmoothingEnabled = false;

  const { sx, sy, size } = computeFaceCrop(img.naturalWidth || img.width, img.naturalHeight || img.height);
  pCtx.drawImage(img, sx, sy, size, size, 0, 0, PORTRAIT_PX, PORTRAIT_PX);
  quantizeCanvasTo8Bit(pCtx, PORTRAIT_PX, PORTRAIT_PX);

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
 * Automatic procedural 8-bit pixel-art avatar fallback when a character photo
 * is not present yet in `public/characters/`.
 */
export function generateProceduralAvatar(fighter: FighterConfig): PixelatedAvatar {
  const hash = hashString(fighter.id);
  const skin = fighter.palette.skin ?? '#f1c29b';
  const skinShadow = darkenHex(skin, 0.82);
  const hair = fighter.palette.hair ?? '#2b1d14';
  const accent = fighter.palette.accent;
  const shirt = fighter.palette.shirt;
  const hairStyle = hash % 4;

  // Build crisp 20x20 sprite first then upscale nearest-neighbor onto 28x28 / 40x40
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
  } else if (hairStyle === 1) {
    px(4, 2, 12, 4, hair);
    px(3, 4, 3, 7, hair);
    px(14, 4, 3, 7, hair);
  } else {
    px(4, 2, 12, 4, hair);
    px(5, 1, 10, 2, hair);
    px(3, 4, 2, 4, hair);
    px(15, 4, 2, 4, hair);
  }

  // Calm focused eyes + brow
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
  pctx.fillRect(0, 0, PORTRAIT_PX, 16);
  pctx.fillStyle = darkenHex(accent, 0.55);
  pctx.fillRect(0, 30, PORTRAIT_PX, 10);

  // Subtle bookshelf hint in fallback portrait backdrop
  pctx.fillStyle = '#2e221b';
  pctx.fillRect(3, 6, 8, 22);
  pctx.fillRect(29, 6, 8, 22);
  pctx.fillStyle = accent;
  pctx.fillRect(4, 10, 6, 2);
  pctx.fillRect(30, 16, 6, 2);

  // Shoulders
  pctx.fillStyle = '#12121a';
  pctx.fillRect(5, 30, 30, 10);
  pctx.fillStyle = shirt;
  pctx.fillRect(6, 31, 28, 9);
  pctx.fillStyle = accent;
  pctx.fillRect(15, 31, 10, 3);

  pctx.drawImage(baseHead, 4, 4, 32, 32);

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
    const out = document.createElement('canvas');
    out.width = PORTRAIT_PX * 2;
    out.height = PORTRAIT_PX * 2;
    const octx = out.getContext('2d')!;
    octx.imageSmoothingEnabled = false;
    octx.drawImage(portraitCanvas, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
