import type { FloatingText, Particle, Projectile, Shockwave } from '../engine/types';

export function renderProjectiles(
  ctx: CanvasRenderingContext2D,
  projectiles: Projectile[],
  frameTick: number
): void {
  for (const p of projectiles) {
    const px = Math.round(p.x);
    const py = Math.round(p.y);
    const pulse = (frameTick >> 2) % 2 === 0 ? 1 : 0;

    if (p.effectStyle === 'medicine') {
      // Oversized spinning 8-bit Red & White Rx Medicine Capsule!
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((frameTick * 0.22) * p.facing);
      ctx.fillStyle = '#10121c';
      ctx.fillRect(-11, -6, 22, 12);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-10, -5, 10, 10);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, -5, 10, 10);
      ctx.fillStyle = '#2ec4b6';
      ctx.fillRect(-1, -5, 2, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, -3, 6, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'card21') {
      // Glowing flying "21" Playing Card!
      ctx.save();
      ctx.fillStyle = '#ffd166';
      ctx.globalAlpha = 0.35;
      ctx.fillRect(px - 12 - pulse, py - 14 - pulse, 24 + pulse * 2, 28 + pulse * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#10121c';
      ctx.fillRect(px - 9, py - 12, 18, 24);
      ctx.fillStyle = '#fffdf0';
      ctx.fillRect(px - 8, py - 11, 16, 22);
      ctx.fillStyle = '#f5b700';
      ctx.fillRect(px - 8, py - 11, 16, 2);
      ctx.fillRect(px - 8, py + 9, 16, 2);
      ctx.font = 'bold 8px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#d62828';
      ctx.fillText('21', px + 1, py + 1);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'gemini') {
      // Blazing Gemini 4-point star + glitching code packet!
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.35;
      ctx.fillRect(px - 14, py - 11, 28, 22);
      ctx.globalAlpha = 1;
      // Glitch bars trailing behind
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(px - p.facing * 14 - 4, py - 6, 10, 3);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(px - p.facing * 10 - 4, py + 4, 12, 3);
      // 4-point Gemini star core
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px - 2, py - 10 - pulse, 4, 20 + pulse * 2);
      ctx.fillRect(px - 10 - pulse, py - 2, 20 + pulse * 2, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.restore();
      continue;
    }

    // Classic 8-bit energy fireball comet
    ctx.fillStyle = p.color;
    ctx.fillRect(px - 10 - pulse, py - 6 - pulse, 20 + pulse * 2, 12 + pulse * 2);
    const tailX = p.facing === 1 ? px - 18 : px + 8;
    ctx.fillRect(tailX, py - 4, 10, 8);
    ctx.fillRect(tailX - p.facing * 6, py - 2, 6, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 6, py - 3, 12, 6);
    ctx.fillRect(px + p.facing * 4, py - 2, 4, 4);
  }
}

export function renderShockwaves(ctx: CanvasRenderingContext2D, shockwaves: Shockwave[]): void {
  for (const s of shockwaves) {
    const sx = Math.round(s.x);
    const sy = Math.round(s.y);
    const alpha = Math.max(0.25, s.life / s.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#12121a';
    ctx.fillRect(sx - 10, sy - 16, 20, 16);
    ctx.fillStyle = s.color;
    ctx.fillRect(sx - 9, sy - 14, 18, 14);
    ctx.fillRect(sx - 5, sy - 18, 10, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - 4, sy - 12, 8, 8);
    ctx.restore();
  }
}

export function renderParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const pt of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    ctx.restore();
  }
}

export function renderFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
  ctx.save();
  ctx.font = 'bold 8px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const ft of texts) {
    const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
    ctx.globalAlpha = alpha;
    const tx = Math.round(ft.x);
    const ty = Math.round(ft.y);
    ctx.fillStyle = '#0d101c';
    ctx.fillText(ft.text, tx + 1, ty + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, tx, ty);
  }
  ctx.restore();
}
