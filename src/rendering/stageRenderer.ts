import { GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH } from '../engine/constants';

/**
 * Renders the upgraded HD-retro Tel Aviv Sunset Boardwalk fighting stage
 * with warm atmospheric lighting, glowing sunset reflections, detailed skyline,
 * swaying palm trees, and crisp boardwalk depth.
 */
export function renderStage(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Rich multi-stop retro sunset sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 166);
  skyGrad.addColorStop(0.0, '#0c142c');
  skyGrad.addColorStop(0.24, '#1b274f');
  skyGrad.addColorStop(0.48, '#4d3664');
  skyGrad.addColorStop(0.68, '#b54c5a');
  skyGrad.addColorStop(0.84, '#ec7c45');
  skyGrad.addColorStop(1.0, '#fbd074');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, 166);

  // Subtle retro dithered sky horizon glow
  const sunHalo = ctx.createRadialGradient(240, 152, 14, 240, 152, 130);
  sunHalo.addColorStop(0, 'rgba(255, 240, 165, 0.55)');
  sunHalo.addColorStop(0.45, 'rgba(255, 168, 76, 0.22)');
  sunHalo.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = sunHalo;
  ctx.fillRect(0, 20, STAGE_WIDTH, 150);

  // Twinkling stars in upper twilight sky
  const stars: ReadonlyArray<[number, number, number]> = [
    [34, 14, 1.5],
    [76, 30, 1],
    [118, 18, 1.5],
    [164, 12, 1],
    [214, 20, 1.5],
    [276, 11, 1.5],
    [328, 25, 1],
    [372, 15, 1.5],
    [418, 22, 1],
    [454, 16, 1.5],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [sx, sy, sz] = stars[i];
    const alpha = 0.45 + 0.55 * Math.abs(Math.sin(frameTick * 0.04 + i * 1.7));
    ctx.fillStyle = `rgba(255, 243, 196, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, sz, sz);
  }

  // 2. Retro sunset sun with glowing rings and scanline cutouts
  const sunCx = 240;
  const sunCy = 152;
  const sunR = 32;
  for (let dy = -sunR; dy <= sunR; dy += 1.5) {
    const y = sunCy + dy;
    if (y > 164) continue;
    if (dy > 10 && Math.floor(dy) % 4 === 0) continue;
    const halfW = Math.sqrt(Math.max(0, sunR * sunR - dy * dy));
    ctx.fillStyle = dy < -6 ? '#fff6c2' : dy < 8 ? '#ffd466' : '#ff9944';
    ctx.fillRect(sunCx - halfW, y, halfW * 2, 1.6);
  }

  // 3. Drifting sunset clouds with lit golden underbellies
  const cloudOffset = (frameTick * 0.1) % (STAGE_WIDTH + 110);
  drawPixelCloud(ctx, ((cloudOffset + 20) % (STAGE_WIDTH + 90)) - 45, 58, '#f7b277', '#c95c54', 1.0);
  drawPixelCloud(ctx, ((cloudOffset * 0.65 + 260) % (STAGE_WIDTH + 90)) - 45, 76, '#f4a261', '#b44d4e', 0.85);
  drawPixelCloud(ctx, ((cloudOffset * 0.4 + 130) % (STAGE_WIDTH + 90)) - 45, 48, '#e89874', '#8e435c', 0.7);

  // 4. Tel Aviv seaside skyline silhouette with warm lit windows & rooftop beacons
  drawSkyline(ctx, frameTick);

  // 5. Mediterranean Sea with layered waves & shimmering sunset path
  const seaGrad = ctx.createLinearGradient(0, 164, 0, 192);
  seaGrad.addColorStop(0, '#1f4e7a');
  seaGrad.addColorStop(0.5, '#16395c');
  seaGrad.addColorStop(1, '#102844');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 164, STAGE_WIDTH, 28);

  // Sun reflection shimmer path across the sea
  for (let row = 0; row < 8; row++) {
    const wy = 165.5 + row * 3;
    const wobble = Math.sin(frameTick * 0.08 + row * 1.1) * 4;
    const width = Math.max(10, 52 - row * 4.5);
    ctx.fillStyle = row % 2 === 0 ? '#ffe07d' : '#f4a261';
    ctx.fillRect(sunCx - width / 2 + wobble, wy, width, 1.6);
  }

  // Animated sparkling wave crests
  ctx.fillStyle = 'rgba(130, 214, 240, 0.65)';
  for (let i = 0; i < 16; i++) {
    const wx = ((i * 34 + frameTick * (0.28 + (i % 3) * 0.08)) % (STAGE_WIDTH + 24)) - 12;
    const wy = 169 + (i % 4) * 5;
    ctx.fillRect(wx, wy, 10 - (i % 3) * 2, 1);
  }

  // 6. Boardwalk balustrade & glowing retro streetlamps
  ctx.fillStyle = '#121b2e';
  ctx.fillRect(0, 190, STAGE_WIDTH, 13);
  ctx.fillStyle = '#2d4066';
  ctx.fillRect(0, 190, STAGE_WIDTH, 2);
  ctx.fillRect(0, 196, STAGE_WIDTH, 1.5);
  for (let x = 10; x < STAGE_WIDTH; x += 24) {
    ctx.fillStyle = '#1c2b47';
    ctx.fillRect(x, 190, 3.5, 13);
    ctx.fillStyle = '#334a73';
    ctx.fillRect(x, 190, 1, 13);
  }

  const lampXs = [78, 240, 402];
  for (const lx of lampXs) {
    // Soft radial lamp glow
    const lampGlow = ctx.createRadialGradient(lx, 148, 2, lx, 148, 28);
    lampGlow.addColorStop(0, 'rgba(255, 224, 128, 0.5)');
    lampGlow.addColorStop(0.5, 'rgba(255, 184, 77, 0.16)');
    lampGlow.addColorStop(1, 'rgba(255, 184, 77, 0)');
    ctx.fillStyle = lampGlow;
    ctx.fillRect(lx - 28, 120, 56, 56);

    ctx.fillStyle = '#141c2e';
    ctx.fillRect(lx - 1.5, 148, 3, 55);
    ctx.fillRect(lx - 5.5, 148, 11, 2);
    ctx.fillStyle = '#ffe599';
    ctx.fillRect(lx - 3, 144.5, 6, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx - 1.5, 145.5, 3, 3);
  }

  // 7. Swaying silhouetted palm trees framing the arena
  drawPalmTree(ctx, 22, 200, 1, frameTick);
  drawPalmTree(ctx, STAGE_WIDTH - 22, 200, -1, frameTick + 25);

  // 8. Detailed Boardwalk Fighting Floor with perspective stone slabs
  const deckGrad = ctx.createLinearGradient(0, 202, 0, GROUND_Y);
  deckGrad.addColorStop(0, '#46516d');
  deckGrad.addColorStop(0.5, '#374059');
  deckGrad.addColorStop(1, '#2b3247');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, 202, STAGE_WIDTH, GROUND_Y - 202);

  // Top stone trim
  ctx.fillStyle = '#5e6b8c';
  ctx.fillRect(0, 202, STAGE_WIDTH, 2);
  ctx.fillStyle = '#252b3d';
  ctx.fillRect(0, 214, STAGE_WIDTH, 1);

  // Perspective tiles
  ctx.strokeStyle = 'rgba(20, 26, 42, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -2; i <= 14; i++) {
    const topX = i * 36;
    const botX = (i - 6) * 44 + 240;
    ctx.moveTo(topX, 203);
    ctx.lineTo(botX, GROUND_Y);
  }
  ctx.stroke();

  // Warm sunset floor reflection streak down center
  ctx.fillStyle = 'rgba(255, 204, 102, 0.08)';
  ctx.fillRect(190, 204, 100, GROUND_Y - 204);

  // Front fighting curb & lower stone masonry wall
  ctx.fillStyle = '#1f2536';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
  ctx.fillStyle = '#f2b138';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2);
  ctx.fillStyle = '#a65c20';
  ctx.fillRect(0, GROUND_Y + 2, STAGE_WIDTH, 2);

  ctx.fillStyle = '#171c29';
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
  bottomColor: string,
  scale: number
): void {
  const rx = Math.round(x);
  ctx.fillStyle = topColor;
  ctx.fillRect(rx + 8 * scale, y, 22 * scale, 5 * scale);
  ctx.fillRect(rx + 2 * scale, y + 3.5 * scale, 36 * scale, 5 * scale);
  ctx.fillStyle = bottomColor;
  ctx.fillRect(rx, y + 7 * scale, 40 * scale, 3.5 * scale);
}

function drawSkyline(ctx: CanvasRenderingContext2D, frameTick: number): void {
  const buildings: ReadonlyArray<[number, number, number]> = [
    [12, 134, 24],
    [38, 120, 22],
    [62, 138, 26],
    [94, 126, 20],
    [118, 110, 24],
    [144, 134, 22],
    [312, 130, 22],
    [338, 108, 24],
    [366, 122, 22],
    [392, 136, 28],
    [424, 124, 22],
    [450, 134, 22],
  ];

  for (let b = 0; b < buildings.length; b++) {
    const [bx, topY, w] = buildings[b];
    const h = 164 - topY;
    ctx.fillStyle = '#19213c';
    ctx.fillRect(bx, topY, w, h);
    ctx.fillStyle = '#29355c';
    ctx.fillRect(bx, topY, 2.5, h);
    // Warm sunset rim highlight on inner side facing the sun
    ctx.fillStyle = 'rgba(255, 178, 96, 0.25)';
    if (bx < 240) {
      ctx.fillRect(bx + w - 1.5, topY, 1.5, h);
    } else {
      ctx.fillRect(bx, topY, 1.5, h);
    }

    for (let wy = topY + 5; wy < 160; wy += 6.5) {
      for (let wx = bx + 4.5; wx < bx + w - 4; wx += 5.5) {
        const hash = (Math.floor(wx) * 13 + Math.floor(wy) * 7 + b * 19) % 11;
        if (hash < 4) {
          ctx.fillStyle = hash === 0 && (frameTick >> 5) % 2 === 0 ? '#fff3b0' : '#f4a261';
          ctx.fillRect(wx, wy, 2, 2.8);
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
  const sway = Math.sin(frameTick * 0.04) * 1.8;
  ctx.fillStyle = '#101726';

  for (let i = 0; i < 10; i++) {
    const tx = baseX + leanDir * i * 1.0 + (sway * i) / 10;
    const ty = baseY - i * 7.5;
    ctx.fillRect(tx - 3, ty - 8, 6 - i * 0.2, 8.5);
  }

  const topX = baseX + leanDir * 9 + sway;
  const topY = baseY - 72;

  const fronds: ReadonlyArray<[number, number, number, number]> = [
    [-24, -4, 24, 3.5],
    [-18, -12, 20, 3.5],
    [-2, -16, 20, 3.5],
    [4, -8, 24, 3.5],
    [-20, 4, 18, 3.5],
    [6, 4, 18, 3.5],
  ];
  for (const [fx, fy, fw, fh] of fronds) {
    ctx.fillRect(topX + fx, topY + fy, fw, fh);
  }
}
