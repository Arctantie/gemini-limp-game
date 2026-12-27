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

    // Outer pixel energy aura
    ctx.fillStyle = p.color;
    ctx.fillRect(px - 10 - pulse, py - 6 - pulse, 20 + pulse * 2, 12 + pulse * 2);

    // Trailing pixel comet tail
    const tailX = p.facing === 1 ? px - 18 : px + 8;
    ctx.fillRect(tailX, py - 4, 10, 8);
    ctx.fillRect(tailX - p.facing * 6, py - 2, 6, 4);

    // Bright white hot inner pixel core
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
    // Jagged 8-bit ground shockwave crest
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
