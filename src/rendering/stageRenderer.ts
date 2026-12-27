import { GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH } from '../engine/constants';

/**
 * Renders the pixel-art Tel Aviv Sunset Boardwalk fighting stage
 * at exact 480x270 8-bit logical resolution.
 */
export function renderStage(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Banded 8-bit sunset sky
  const skyBands: ReadonlyArray<[number, number, string]> = [
    [0, 32, '#101935'],
    [32, 26, '#1b284d'],
    [58, 22, '#2d3b66'],
    [80, 18, '#5a3e63'],
    [98, 16, '#9e4756'],
    [114, 16, '#d96b43'],
    [130, 18, '#f29e4c'],
    [148, 18, '#f7c96b'],
  ];

  for (const [y, h, color] of skyBands) {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, STAGE_WIDTH, h);
  }

  // Subtle pixel stars in upper sky
  ctx.fillStyle = '#ffeeb5';
  const stars = [
    [34, 14],
    [92, 22],
    [148, 12],
    [214, 18],
    [276, 10],
    [342, 24],
    [408, 15],
    [452, 26],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [sx, sy] = stars[i];
    if (((frameTick >> 4) + i) % 3 !== 0) {
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  // 2. Retro pixel sun setting over the Mediterranean with scanline slices
  const sunCx = 240;
  const sunCy = 152;
  const sunR = 30;
  for (let dy = -sunR; dy <= sunR; dy += 2) {
    const y = sunCy + dy;
    if (y > 164) continue;
    // Retro scanline gaps near bottom of sun
    if (dy > 10 && dy % 4 === 0) continue;
    const halfW = Math.floor(Math.sqrt(sunR * sunR - dy * dy));
    ctx.fillStyle = dy < -4 ? '#fff1a8' : dy < 10 ? '#ffd166' : '#ff9f43';
    ctx.fillRect(sunCx - halfW, y, halfW * 2, 2);
  }

  // 3. Drifting 8-bit clouds
  const cloudOffset = Math.floor(frameTick * 0.12) % (STAGE_WIDTH + 90);
  drawPixelCloud(ctx, (cloudOffset + 30) % (STAGE_WIDTH + 80) - 40, 56, '#f7b277', '#d97654');
  drawPixelCloud(ctx, (cloudOffset * 0.65 + 260) % (STAGE_WIDTH + 80) - 40, 74, '#f4a261', '#c7624e');

  // 4. Distant Tel Aviv seaside skyline silhouette
  drawSkyline(ctx, frameTick);

  // 5. Mediterranean Sea with animated shimmering waves
  ctx.fillStyle = '#183d66';
  ctx.fillRect(0, 164, STAGE_WIDTH, 26);
  ctx.fillStyle = '#205282';
  ctx.fillRect(0, 168, STAGE_WIDTH, 10);

  // Sun reflection shimmer on the water
  for (let row = 0; row < 6; row++) {
    const wy = 166 + row * 4;
    const wobble = Math.round(Math.sin(frameTick * 0.08 + row * 1.3) * 4);
    const width = Math.max(12, 46 - row * 5);
    ctx.fillStyle = row % 2 === 0 ? '#ffd166' : '#f4a261';
    ctx.fillRect(sunCx - Math.floor(width / 2) + wobble, wy, width, 2);
  }

  // Sea foam / wave ticks
  ctx.fillStyle = '#6ec6e6';
  for (let i = 0; i < 12; i++) {
    const wx = ((i * 44 + Math.floor(frameTick * 0.35)) % (STAGE_WIDTH + 20)) - 10;
    const wy = 172 + (i % 3) * 6;
    ctx.fillRect(wx, wy, 10, 1);
  }

  // 6. Boardwalk promenade railing & warm arcade streetlamps
  ctx.fillStyle = '#141e33';
  ctx.fillRect(0, 190, STAGE_WIDTH, 12);
  ctx.fillStyle = '#273859';
  ctx.fillRect(0, 190, STAGE_WIDTH, 2);
  ctx.fillRect(0, 196, STAGE_WIDTH, 2);
  for (let x = 12; x < STAGE_WIDTH; x += 28) {
    ctx.fillStyle = '#1c2a44';
    ctx.fillRect(x, 190, 4, 14);
  }

  // Warm boardwalk lamps
  const lampXs = [78, 240, 402];
  for (const lx of lampXs) {
    ctx.fillStyle = '#151c2e';
    ctx.fillRect(lx - 1, 148, 3, 54);
    ctx.fillRect(lx - 5, 148, 11, 2);
    // Glow halo
    ctx.fillStyle = 'rgba(255, 214, 102, 0.22)';
    ctx.fillRect(lx - 8, 142, 17, 15);
    ctx.fillStyle = '#ffe599';
    ctx.fillRect(lx - 3, 145, 7, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx - 1, 146, 3, 3);
  }

  // 7. Silhouetted palm trees framing the arena edges
  drawPalmTree(ctx, 24, 198, 1, frameTick);
  drawPalmTree(ctx, STAGE_WIDTH - 24, 198, -1, frameTick + 25);

  // 8. Boardwalk Stone / Timber Fighting Floor
  // Top deck strip (back sidewalk)
  ctx.fillStyle = '#3c455c';
  ctx.fillRect(0, 202, STAGE_WIDTH, 30);
  ctx.fillStyle = '#4e5975';
  ctx.fillRect(0, 202, STAGE_WIDTH, 3);
  ctx.fillStyle = '#2e3548';
  ctx.fillRect(0, 229, STAGE_WIDTH, 3);

  // Perspective tile dividers on the fighting deck
  ctx.fillStyle = '#2b3245';
  for (let i = -2; i <= 14; i++) {
    const topX = i * 36;
    const botX = (i - 6) * 44 + 240;
    drawPixelLine(ctx, topX, 204, botX, 231);
  }

  // Fighting arena boundary floor strip (GROUND_Y = 232 to STAGE_HEIGHT = 270)
  ctx.fillStyle = '#23293a';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);

  // Warm amber curb highlight at feet line
  ctx.fillStyle = '#e09f3e';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2);
  ctx.fillStyle = '#9e5a23';
  ctx.fillRect(0, GROUND_Y + 2, STAGE_WIDTH, 2);

  // Lower stone brick masonry pattern
  ctx.fillStyle = '#1b202e';
  for (let row = 0; row < 3; row++) {
    const by = GROUND_Y + 6 + row * 11;
    ctx.fillRect(0, by, STAGE_WIDTH, 1);
    const shift = (row % 2) * 18;
    for (let bx = shift; bx < STAGE_WIDTH; bx += 36) {
      ctx.fillRect(bx, by, 1, 11);
    }
  }
}

function drawPixelCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  topColor: string,
  bottomColor: string
): void {
  const rx = Math.floor(x);
  ctx.fillStyle = topColor;
  ctx.fillRect(rx + 8, y, 22, 6);
  ctx.fillRect(rx + 2, y + 4, 36, 6);
  ctx.fillStyle = bottomColor;
  ctx.fillRect(rx, y + 8, 40, 4);
}

function drawSkyline(ctx: CanvasRenderingContext2D, frameTick: number): void {
  const buildings: ReadonlyArray<[number, number, number]> = [
    [16, 134, 24],
    [42, 122, 20],
    [66, 140, 26],
    [98, 128, 18],
    [122, 114, 22], // Tall tower
    [148, 136, 20],
    [314, 132, 22],
    [340, 112, 24], // Azrieli-inspired tall tower
    [368, 124, 20],
    [394, 138, 28],
    [426, 126, 22],
    [452, 136, 20],
  ];

  for (let b = 0; b < buildings.length; b++) {
    const [bx, topY, w] = buildings[b];
    const h = 164 - topY;
    ctx.fillStyle = '#1c2440';
    ctx.fillRect(bx, topY, w, h);
    ctx.fillStyle = '#283354';
    ctx.fillRect(bx, topY, 3, h);

    // Tiny lit pixel windows
    for (let wy = topY + 5; wy < 160; wy += 7) {
      for (let wx = bx + 5; wx < bx + w - 4; wx += 6) {
        const hash = (wx * 13 + wy * 7 + b * 19) % 11;
        if (hash < 4) {
          ctx.fillStyle = hash === 0 && (frameTick >> 5) % 2 === 0 ? '#fff3b0' : '#f4a261';
          ctx.fillRect(wx, wy, 2, 3);
        }
      }
    }
  }
}

function drawPalmTree(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  leanDir: 1 | -1,
  frameTick: number
): void {
  const sway = Math.round(Math.sin(frameTick * 0.04) * 1.5);
  ctx.fillStyle = '#111827';

  // Curved trunk
  for (let i = 0; i < 9; i++) {
    const tx = baseX + Math.round(leanDir * i * 1.1) + Math.round((sway * i) / 9);
    const ty = baseY - i * 8;
    ctx.fillRect(tx - 3, ty - 8, 6 - Math.floor(i / 4), 9);
  }

  const topX = baseX + Math.round(leanDir * 9) + sway;
  const topY = baseY - 70;

  // Pixel palm fronds
  const fronds: ReadonlyArray<[number, number, number, number]> = [
    [-22, -4, 22, 4],
    [-16, -12, 18, 4],
    [0, -14, 20, 4],
    [4, -6, 22, 4],
    [-18, 4, 16, 4],
    [6, 4, 16, 4],
  ];
  for (const [fx, fy, fw, fh] of fronds) {
    ctx.fillRect(topX + fx, topY + fy, fw, fh);
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (steps === 0) return;
  for (let i = 0; i <= steps; i += 2) {
    const px = Math.round(x0 + ((x1 - x0) * i) / steps);
    const py = Math.round(y0 + ((y1 - y0) * i) / steps);
    ctx.fillRect(px, py, 1, 2);
  }
}
