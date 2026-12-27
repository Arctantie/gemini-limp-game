import { STAGE_HEIGHT, STAGE_WIDTH } from '../engine/constants';
import type {
  FloatingText,
  ImpactRing,
  Particle,
  Projectile,
  Shockwave,
  SlashArc,
  SuperFlash,
} from '../engine/types';

/**
 * Renders dramatic arcade Super Combo Flash backdrop with darkened vignette
 * and converging radial speedlines centered on the activating fighter.
 */
export function renderSuperFlash(
  ctx: CanvasRenderingContext2D,
  flash: SuperFlash,
  frameTick: number
): void {
  const progress = 1 - flash.framesRemaining / flash.totalFrames;
  const intensity = progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.2) / 0.8);

  ctx.save();
  // Dramatic backdrop dim
  ctx.fillStyle = `rgba(6, 10, 24, ${(0.58 * intensity).toFixed(2)})`;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  // Converging radial anime/arcade speedlines
  ctx.translate(flash.x, flash.y);
  const rayCount = 24;
  for (let i = 0; i < rayCount; i++) {
    const angle = (Math.PI * 2 * i) / rayCount + frameTick * 0.04;
    const innerR = 26 + ((frameTick * 3 + i * 17) % 34);
    const outerR = 320;
    ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? flash.color : flash.secondaryColor;
    ctx.globalAlpha = (i % 3 === 0 ? 0.55 : 0.38) * intensity;
    ctx.lineWidth = i % 3 === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * innerR, Math.sin(angle) * innerR);
    ctx.lineTo(Math.cos(angle) * outerR, Math.sin(angle) * outerR);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderSlashArcs(ctx: CanvasRenderingContext2D, slashes: SlashArc[]): void {
  for (const s of slashes) {
    const alpha = Math.max(0, s.life / s.maxLife);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(s.facing, 1);
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.thickness * (0.6 + alpha * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, s.startAngle, s.endAngle);
    ctx.stroke();

    ctx.strokeStyle = s.coreColor;
    ctx.lineWidth = Math.max(1.2, s.thickness * 0.4 * alpha);
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, s.startAngle + 0.15, s.endAngle - 0.15);
    ctx.stroke();
    ctx.restore();
  }
}

export function renderImpactRings(ctx: CanvasRenderingContext2D, rings: ImpactRing[]): void {
  for (const r of rings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = Math.max(1, r.lineWidth * alpha);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function renderProjectiles(
  ctx: CanvasRenderingContext2D,
  projectiles: Projectile[],
  frameTick: number
): void {
  for (const p of projectiles) {
    const px = p.x;
    const py = p.y;
    const pulse = (frameTick >> 2) % 2 === 0 ? 1.5 : 0;

    if (p.effectStyle === 'medicine') {
      // Oversized glowing Red & White Rx Mega-Capsule with orbiting toxic halo!
      ctx.save();
      const glow = ctx.createRadialGradient(px, py, 2, px, py, 22);
      glow.addColorStop(0, 'rgba(46, 196, 182, 0.65)');
      glow.addColorStop(1, 'rgba(46, 196, 182, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 22, py - 22, 44, 44);

      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.24 * p.facing);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-12, -7, 24, 14);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-11, -6, 11, 12);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, -6, 11, 12);
      ctx.fillStyle = '#2ec4b6';
      ctx.fillRect(-1, -6, 2, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-9, -4, 7, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'card21') {
      // Dazzling golden flying "21" Card with radial rizz glow!
      ctx.save();
      const glow = ctx.createRadialGradient(px, py, 3, px, py, 26);
      glow.addColorStop(0, 'rgba(255, 209, 102, 0.85)');
      glow.addColorStop(0.55, 'rgba(255, 133, 179, 0.35)');
      glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 26, py - 26, 52, 52);

      ctx.translate(px, py);
      ctx.rotate(Math.sin(frameTick * 0.3) * 0.22);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-10, -13, 20, 26);
      ctx.fillStyle = '#fffdf0';
      ctx.fillRect(-9, -12, 18, 24);
      ctx.fillStyle = '#f5b700';
      ctx.fillRect(-9, -12, 18, 2.5);
      ctx.fillRect(-9, 9.5, 18, 2.5);
      ctx.font = 'bold 8.5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#d62828';
      ctx.fillText('21', 0.5, 0.5);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'gemini') {
      // Blazing rotating Gemini 4-point Star + Glitch Code Packet!
      ctx.save();
      const glow = ctx.createRadialGradient(px, py, 2, px, py, 28);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.85)');
      glow.addColorStop(0.55, 'rgba(192, 132, 252, 0.4)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 28, py - 28, 56, 56);

      // Glitch scanline tail
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(px - p.facing * 18 - 4, py - 7, 14, 3);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(px - p.facing * 14 - 4, py + 5, 16, 3);

      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.14);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -15 - pulse);
      ctx.quadraticCurveTo(3, -3, 15 + pulse, 0);
      ctx.quadraticCurveTo(3, 3, 0, 15 + pulse);
      ctx.quadraticCurveTo(-3, 3, -15 - pulse, 0);
      ctx.quadraticCurveTo(-3, -3, 0, -15 - pulse);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    // Classic glowing energy fireball comet
    ctx.save();
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 20);
    glow.addColorStop(0, p.color);
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 20, py - 20, 40, 40);
    ctx.fillStyle = p.color;
    ctx.fillRect(px - 10 - pulse, py - 6 - pulse, 20 + pulse * 2, 12 + pulse * 2);
    const tailX = p.facing === 1 ? px - 18 : px + 8;
    ctx.fillRect(tailX, py - 4, 10, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 6, py - 3, 12, 6);
    ctx.restore();
  }
}

export function renderShockwaves(ctx: CanvasRenderingContext2D, shockwaves: Shockwave[]): void {
  for (const s of shockwaves) {
    const sx = s.x;
    const sy = s.y;
    const alpha = Math.max(0.25, s.life / s.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#0e111b';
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
    const alpha = Math.max(0.12, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    const shape = pt.shape ?? 'square';

    if (shape === 'spark') {
      // Directional velocity-aligned spark streak!
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.2, pt.size * 0.55);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 2.2, pt.y - pt.vy * 2.2);
      ctx.stroke();
    } else if (shape === 'star') {
      // 4-point arcade sparkle star
      const sz = pt.size * 1.4;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - sz, pt.y - 0.8, sz * 2, 1.6);
      ctx.fillRect(pt.x - 0.8, pt.y - sz, 1.6, sz * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
    } else if (shape === 'plus') {
      // Crisp heal / Rx cross particle
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 3, pt.y - 1, 6, 2);
      ctx.fillRect(pt.x - 1, pt.y - 3, 2, 6);
    } else if (shape === 'pill') {
      // Mini spinning capsule particle
      ctx.fillStyle = '#e63946';
      ctx.fillRect(pt.x - 3, pt.y - 1.5, 3, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pt.x, pt.y - 1.5, 3, 3);
    } else if (shape === 'card') {
      // Mini glittering 21 card shard
      ctx.fillStyle = '#fffdf0';
      ctx.fillRect(pt.x - 2.5, pt.y - 3.5, 5, 7);
      ctx.fillStyle = '#f5b700';
      ctx.fillRect(pt.x - 2.5, pt.y - 3.5, 5, 1.2);
      ctx.fillRect(pt.x - 2.5, pt.y + 2.3, 5, 1.2);
    } else if (shape === 'code') {
      ctx.font = 'bold 5.5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pt.color;
      ctx.fillText(pt.text ?? '1', pt.x, pt.y);
    } else if (shape === 'dust') {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha * 0.55;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }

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
    ctx.fillStyle = '#0a0d18';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}
