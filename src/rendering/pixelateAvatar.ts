import type { FighterConfig, PixelatedAvatar } from '../engine/types';

/**
 * Curated 48-color NES / late-8-bit Arcade palette.
 * Includes rich skin tones, hair browns/blacks, denim blues, warm golds,
 * arcade reds, cyans, and crisp shadow tones so real photos quantize cleanly
 * without looking muddy or washed out.
 */
const ARCADE_8BIT_PALETTE: ReadonlyArray<[number, number, number]> = [
  // Neutrals & shadows
  [12, 12, 18],
  [36, 36, 48],
  [72, 74, 92],
  [120, 124, 142],
  [176, 182, 198],
  [238, 240, 246],
  // Skin tones (light to deep)
  [252, 224, 200],
  [244, 196, 160],
  [226, 166, 124],
  [196, 132, 92],
  [156, 96, 62],
  [112, 66, 42],
  [76, 44, 28],
  // Hair & warm browns
  [44, 26, 18],
  [92, 52, 28],
  [148, 86, 40],
  [208, 146, 68],
  [242, 202, 108],
  // Reds & pinks
  [128, 24, 34],
  [198, 38, 52],
  [236, 76, 76],
  [248, 138, 130],
  [204, 62, 124],
  [246, 132, 178],
  // Oranges & yellows
  [176, 76, 22],
  [234, 118, 28],
  [252, 178, 38],
  [252, 226, 92],
  // Greens & teals
  [24, 86, 56],
  [42, 148, 92],
  [98, 202, 112],
  [176, 232, 142],
  [24, 108, 120],
  [44, 174, 184],
  // Blues & cyans
  [20, 44, 98],
  [34, 84, 168],
  [58, 142, 224],
  [122, 202, 248],
  [0, 212, 232],
  // Purples / indigos (for clothing / shadows in photos)
  [58, 34, 96],
  [104, 58, 158],
  [158, 102, 214],
  // Olive / khaki / warm shadow accents
  [96, 98, 52],
  [148, 144, 84],
  [194, 184, 132],
  [64, 48, 62],
  [116, 82, 92],
  [178, 136, 134],
];

const PORTRAIT_PX = 24;
const HEAD_PX = 20;

const avatarCache = new Map<string, PixelatedAvatar>();

function cacheKey(fighter: FighterConfig): string {
  return `${fighter.id}|${fighter.photoUrl}|${fighter.palette.shirt}|${fighter.palette.accent}|${fighter.palette.skin ?? ''}|${fighter.palette.hair ?? ''}`;
}

function nearestPaletteColor(r: number, g: number, b: number): [number, number, number] {
  let best = ARCADE_8BIT_PALETTE[0];
  let bestDist = Infinity;

  for (let i = 0; i < ARCADE_8BIT_PALETTE.length; i++) {
    const c = ARCADE_8BIT_PALETTE[i];
    // Weighted Euclidean RGB distance approximating human perception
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
    // Portrait photo: bias toward upper-middle head region
    sy = Math.floor((height - size) * 0.22);
  }
  return { sx, sy, size };
}

/**
 * Quantize an offscreen canvas in-place into the 8-bit arcade palette with
 * subtle contrast boost so faces stay expressive at low resolution.
 */
function quantizeCanvasTo8Bit(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Mild 2x2 Bayer matrix for subtle 8-bit dithering without noise
  const bayer = [
    [-6, 6],
    [10, -2],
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
      // Slight contrast stretch around midpoint 128
      const r = clampByte((data[idx] - 128) * 1.12 + 128 + dither);
      const g = clampByte((data[idx + 1] - 128) * 1.12 + 128 + dither);
      const b = clampByte((data[idx + 2] - 128) * 1.12 + 128 + dither);

      const [qr, qg, qb] = nearestPaletteColor(r, g, b);
      data[idx] = qr;
      data[idx + 1] = qg;
      data[idx + 2] = qb;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Create a rounded/head-masked 20x20 sprite with a 1px dark arcade outline
 * from a square quantized source canvas so it composites cleanly onto the fighter body.
 */
function buildMaskedHeadFromPortrait(portraitCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const head = document.createElement('canvas');
  head.width = HEAD_PX;
  head.height = HEAD_PX;
  const ctx = head.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Downscale portrait onto 20x20 grid (inner 18x18 face area)
  ctx.drawImage(portraitCanvas, 0, 0, portraitCanvas.width, portraitCanvas.height, 1, 1, HEAD_PX - 2, HEAD_PX - 2);

  const img = ctx.getImageData(0, 0, HEAD_PX, HEAD_PX);
  const d = img.data;
  const cx = (HEAD_PX - 1) / 2;
  const cy = (HEAD_PX - 1) / 2;
  const rx = 8.4;
  const ry = 8.9;

  // Oval head mask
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

  // Draw crisp 1px dark arcade outline around masked pixels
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
        d[idx] = 16;
        d[idx + 1] = 16;
        d[idx + 2] = 24;
        d[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return head;
}

/**
 * Pixelate an HTMLImageElement into both a 24x24 portrait and a 20x20 fighter head.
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

  const headCanvas = buildMaskedHeadFromPortrait(portraitCanvas);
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
 * does not exist yet in `public/characters/`.
 */
export function generateProceduralAvatar(fighter: FighterConfig): PixelatedAvatar {
  const hash = hashString(fighter.id);
  const skin = fighter.palette.skin ?? '#f1c29b';
  const skinShadow = darkenHex(skin, 0.82);
  const hair = fighter.palette.hair ?? '#2b1d14';
  const accent = fighter.palette.accent;
  const shirt = fighter.palette.shirt;
  const hairStyle = hash % 4; // 0: spiky, 1: sleek bob/ponytail, 2: buzz+headband, 3: curly/wavy
  const accessory = (hash >> 2) % 4; // 0: headband, 1: arcade shades, 2: visor/band, 3: none

  // Build 20x20 fighter head directly on crisp pixel grid
  const headCanvas = document.createElement('canvas');
  headCanvas.width = HEAD_PX;
  headCanvas.height = HEAD_PX;
  const hctx = headCanvas.getContext('2d')!;
  hctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    hctx.fillStyle = color;
    hctx.fillRect(x, y, w, h);
  };

  // Base outline silhouette for face
  px(4, 3, 12, 15, '#12121a');
  px(3, 5, 14, 11, '#12121a');

  // Face fill + warm shadow
  px(5, 4, 10, 13, skin);
  px(4, 6, 12, 9, skin);
  // Ears
  px(3, 9, 1, 3, skinShadow);
  px(16, 9, 1, 3, skinShadow);
  // Jaw shadow
  px(5, 15, 10, 2, skinShadow);
  px(4, 13, 2, 2, skinShadow);

  // Hair variations
  if (hairStyle === 0) {
    // Spiky arcade hero hair
    px(4, 2, 12, 4, hair);
    px(6, 1, 3, 2, hair);
    px(10, 1, 3, 2, hair);
    px(3, 4, 2, 5, hair);
    px(15, 4, 2, 4, hair);
  } else if (hairStyle === 1) {
    // Swept side hair + longer sides
    px(4, 2, 12, 4, hair);
    px(3, 4, 3, 9, hair);
    px(14, 4, 3, 8, hair);
    px(5, 5, 6, 1, hair);
  } else if (hairStyle === 2) {
    // Short high-top fade
    px(5, 1, 10, 4, hair);
    px(4, 3, 12, 3, hair);
    px(4, 5, 2, 3, hair);
    px(14, 5, 2, 3, hair);
  } else {
    // Fluffy retro curls
    px(3, 2, 14, 4, hair);
    px(5, 1, 10, 2, hair);
    px(2, 5, 3, 6, hair);
    px(15, 5, 3, 6, hair);
  }

  // Headband / accessory
  if (accessory === 0) {
    px(4, 5, 12, 2, accent);
    px(2, 6, 2, 2, accent);
  } else if (accessory === 2) {
    px(4, 5, 12, 2, shirt);
    px(8, 5, 4, 2, accent);
  }

  // Eyes / Sunglasses (facing slightly right by default)
  if (accessory === 1) {
    // Cool pixel sunglasses
    px(5, 8, 5, 3, '#101420');
    px(11, 8, 5, 3, '#101420');
    px(10, 9, 1, 1, '#101420');
    px(6, 9, 2, 1, accent);
    px(12, 9, 2, 1, accent);
  } else {
    // Determined arcade eyes + brows
    px(6, 8, 3, 1, hair);
    px(12, 8, 3, 1, hair);
    px(6, 9, 3, 2, '#f4f6fc');
    px(12, 9, 3, 2, '#f4f6fc');
    px(7, 9, 2, 2, '#141824');
    px(13, 9, 2, 2, '#141824');
    // Tiny eye glint
    px(7, 9, 1, 1, '#ffffff');
    px(13, 9, 1, 1, '#ffffff');
  }

  // Nose & confident smirk
  px(10, 11, 1, 2, skinShadow);
  px(8, 14, 5, 1, '#5e2c26');
  px(12, 13, 2, 1, '#5e2c26');
  px(9, 14, 3, 1, '#ffffff');

  // Build 24x24 Character Select Portrait (with arcade backdrop + shoulders + head)
  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = PORTRAIT_PX;
  portraitCanvas.height = PORTRAIT_PX;
  const pctx = portraitCanvas.getContext('2d')!;
  pctx.imageSmoothingEnabled = false;

  // Stylized warm dusk backdrop inside portrait
  pctx.fillStyle = '#18243d';
  pctx.fillRect(0, 0, PORTRAIT_PX, PORTRAIT_PX);
  pctx.fillStyle = '#243658';
  pctx.fillRect(0, 0, PORTRAIT_PX, 10);
  pctx.fillStyle = darkenHex(accent, 0.55);
  pctx.fillRect(0, 18, PORTRAIT_PX, 6);

  // Diagonal highlight stripes
  pctx.fillStyle = 'rgba(255,255,255,0.08)';
  pctx.fillRect(2, 0, 3, PORTRAIT_PX);
  pctx.fillRect(19, 0, 2, PORTRAIT_PX);

  // Shoulders & collar
  pctx.fillStyle = '#12121a';
  pctx.fillRect(3, 18, 18, 6);
  pctx.fillStyle = shirt;
  pctx.fillRect(4, 19, 16, 5);
  pctx.fillStyle = accent;
  pctx.fillRect(9, 19, 6, 2);

  // Composite the 20x20 head onto the 24x24 portrait
  pctx.drawImage(headCanvas, 2, 2);

  return { portraitCanvas, headCanvas, fromPhoto: false };
}

/**
 * Load and pixelate a fighter's avatar. Uses cache and transparently falls back
 * to the procedural 8-bit avatar if the photo file is missing or cannot load.
 */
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

/**
 * Synchronously retrieve a cached avatar (or instant procedural fallback while loading).
 */
export function getCachedAvatar(fighter: FighterConfig): PixelatedAvatar {
  const key = cacheKey(fighter);
  const cached = avatarCache.get(key);
  if (cached) return cached;
  const fallback = generateProceduralAvatar(fighter);
  avatarCache.set(key, fallback);
  return fallback;
}

/**
 * Preload avatars for the entire roster in parallel.
 */
export async function preloadRosterAvatars(roster: FighterConfig[]): Promise<Map<string, PixelatedAvatar>> {
  const entries = await Promise.all(
    roster.map(async (fighter) => [fighter.id, await loadPixelatedAvatar(fighter)] as const)
  );
  return new Map(entries);
}

/**
 * Process a user-uploaded photo file from the Quick Add modal into a compact
 * quantized 8-bit data URL (48x48 PNG) suitable for previewing and localStorage.
 */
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
    // Upscale 2x with nearest-neighbor to 48x48 so data URL stays crisp and tiny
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
