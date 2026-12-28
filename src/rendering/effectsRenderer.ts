import {
  GROUND_Y,
  HUD_HEIGHT,
  STAGE_WIDTH,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WORLD_BOTTOM,
  WORLD_TOP,
} from '../engine/constants';
import type {
  FloatingText,
  ImpactRing,
  Particle,
  Projectile,
  Shockwave,
  SlashArc,
  SuperFlash,
} from '../engine/types';
import { drawPeeledBrownBanana } from './fighterRenderer';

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
  // Dramatic backdrop dim across the entire expanded world
  ctx.fillStyle = `rgba(6, 10, 24, ${(0.58 * intensity).toFixed(2)})`;
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, WORLD_BOTTOM - WORLD_TOP);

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

    if (p.effectStyle === 'epilepsy') {
      // Chaotic hypnotic neon-electric freeze pulse (comfortable pulse rate, unmistakable visual!)
      ctx.save();
      const glow = ctx.createRadialGradient(px, py, 3, px, py, 30);
      glow.addColorStop(0, 'rgba(232, 121, 249, 0.88)');
      glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.45)');
      glow.addColorStop(1, 'rgba(232, 121, 249, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 30, py - 30, 60, 60);

      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.16 * p.facing);
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14 + pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.stroke();

      // Electric bolt zigzag core
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-3, -10);
      ctx.lineTo(5, -2);
      ctx.lineTo(0, -1);
      ctx.lineTo(4, 10);
      ctx.lineTo(-5, 2);
      ctx.lineTo(0, 1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'guitar') {
      // Wide glowing electric-rock Musical Note + Soundwave Arcs!
      ctx.save();
      const glow = ctx.createRadialGradient(px, py, 4, px, py, 30);
      glow.addColorStop(0, p.color);
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 30, py - 30, 60, 60);

      ctx.translate(px, py);
      // Leading soundwave arcs
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.facing * 4, 0, 15 + pulse, p.facing === 1 ? -0.9 : Math.PI - 0.9, p.facing === 1 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.facing * 2, 0, 11, p.facing === 1 ? -0.8 : Math.PI - 0.8, p.facing === 1 ? 0.8 : Math.PI + 0.8);
      ctx.stroke();

      // Bold 8-bit beamed double musical note (♫)
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-10, -13, 20, 6);
      ctx.fillRect(-9, -11, 4, 18);
      ctx.fillRect(5, -11, 4, 16);
      ctx.fillStyle = p.color;
      ctx.fillRect(-9, -12, 18, 4);
      ctx.fillRect(-8, -10, 2.5, 16);
      ctx.fillRect(6, -10, 2.5, 14);
      // Note heads
      ctx.fillStyle = '#0e111b';
      ctx.beginPath();
      ctx.ellipse(-10, 6, 5.5, 4, -0.25, 0, Math.PI * 2);
      ctx.ellipse(4, 4, 5.5, 4, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-10, 6, 4, 2.6, -0.25, 0, Math.PI * 2);
      ctx.ellipse(4, 4, 4, 2.6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'bilbo') {
      // BILBO!! Mantsour's adorable, chonky fat pixel-art dog stampeding across the floor!
      ctx.save();
      const bounce = Math.abs(Math.sin(frameTick * 0.48)) * 3.5;
      const legSwing = Math.sin(frameTick * 0.55) * 4.5;
      ctx.translate(px, py - bounce);
      ctx.scale(p.facing, 1);

      // Floor shadow under chonky Bilbo
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 14 + bounce, 24, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Speedlines behind Bilbo
      ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.fillRect(-34, -4, 12, 2.5);
      ctx.fillRect(-30, 3, 10, 2);

      // Wagging stubby tail
      const wag = Math.sin(frameTick * 0.7) * 3;
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-25, -8 + wag, 8, 5);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-24, -7 + wag, 6, 3);

      // Stubby running paws
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-15 - legSwing, 7, 7, 8);
      ctx.fillRect(-5 + legSwing, 7, 7, 8);
      ctx.fillRect(6 - legSwing, 7, 7, 8);
      ctx.fillRect(14 + legSwing, 7, 7, 8);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-14 - legSwing, 8, 5, 6);
      ctx.fillRect(-4 + legSwing, 8, 5, 6);
      ctx.fillRect(7 - legSwing, 8, 5, 6);
      ctx.fillRect(15 + legSwing, 8, 5, 6);

      // Extra-CHONKY round fat dog torso!
      ctx.fillStyle = '#0e111b';
      ctx.beginPath();
      ctx.ellipse(-2, -1, 22, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(-2, -1, 20.5, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cream chubby belly patch
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(-1, 5, 15, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute brown saddle spot on back
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-10, -11, 13, 6);

      // Cyan collar (matching Mantsour's shirt!)
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(12, -9, 4, 15);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(14, 3, 3.5, 3.5);

      // Dog head + floppy ear + snout + happy panting tongue!
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(13, -15, 15, 15);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(14, -14, 13, 13);
      // Floppy dark ear
      ctx.fillStyle = '#78350f';
      ctx.fillRect(13, -12, 5, 8);
      // Snout & black nose
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(23, -8, 7, 6);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(27, -9, 3.5, 3);
      // Eye
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(21, -12, 2.5, 2.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(21, -12, 1, 1);
      // Panting pink tongue
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(25, -2, 3.5, 4 + (frameTick % 6 < 3 ? 1 : 0));

      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'banana') {
      // HAITIN'S BANANA RAIN — reuses the exact peeled brown cracked banana graphic!
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(p.facing, 1);
      ctx.rotate(frameTick * 0.14 + (p.id % 7) * 0.9);
      ctx.fillStyle = 'rgba(255, 198, 70, 0.28)';
      ctx.beginPath();
      ctx.ellipse(2, -4, 10, 14, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(-2, 4);
      drawPeeledBrownBanana(ctx, 20, 0);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'airstrike') {
      // LIAN'S RUSSIAN PLANE sweeping across the top of the battlefield!
      ctx.save();
      const bob = Math.sin(frameTick * 0.25) * 2;
      ctx.translate(px, py + bob);
      ctx.scale(p.facing, 1);

      // Exhaust contrail
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.fillRect(-46, -2, 22, 4);
      ctx.fillRect(-58, -1, 14, 2);

      // Tail fin with Russian white-blue-red tricolor stripe
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-25, -14, 12, 13);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-24, -13, 10, 3.5);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(-24, -9.5, 10, 3.5);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-24, -6, 10, 3.5);

      // Olive-slate bomber fuselage
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-24, -6, 48, 13);
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(-23, -5, 46, 11);
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(-21, -4, 42, 4);

      // Canopy cockpit with Lian waving inside!
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(2, -10, 12, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(4, -9, 4, 2);
      ctx.fillStyle = '#f5d0be';
      ctx.fillRect(7, -8, 4, 4);

      // Red Star emblem on side of fuselage
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-8, -3, 6, 6);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-6, -1, 2, 2);

      // Wing & bomb bay
      ctx.fillStyle = '#374151';
      ctx.fillRect(-10, 5, 22, 4);

      // Red nose cone + spinning propeller blur
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(21, -4, 5, 9);
      ctx.fillStyle = frameTick % 2 === 0 ? '#e2e8f0' : '#94a3b8';
      ctx.fillRect(26, -11, 2.5, 22);

      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'bomb') {
      // Falling pixel bomb dropped from Lian's plane!
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-6, -8, 12, 16);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-5, -6, 10, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-4, 4, 8, 4);
      ctx.fillRect(-6, -9, 12, 3);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-2, -3, 4, 4);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'oreo') {
      // EYAL'S GIANT SPINNING OREO BOOMERANG!
      ctx.save();
      const glow = ctx.createRadialGradient(px, py, 3, px, py, 24);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 24, py - 24, 48, 48);

      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.34 * p.facing);

      // Outer dark chocolate wafer cookie
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();

      // Bright white Oreo cream ring peeking around edge
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.stroke();

      // Inner dark chocolate wafer face + embossed pixel dots
      ctx.fillStyle = '#1e1b24';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#475569';
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        ctx.fillRect(Math.cos(a) * 6.5 - 1, Math.sin(a) * 6.5 - 1, 2, 2);
      }
      // White Oreo center badge
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-5, -2, 10, 4);
      ctx.fillStyle = '#090b10';
      ctx.fillRect(-3.5, -1, 7, 2);

      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'frc_bot') {
      // AMIR'S FRC AUTONOMOUS SWERVE-DRIVE ROBOT!
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(p.facing, 1);

      // Floor shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.fillRect(-20, 11, 40, 3.5);

      // Aluminum superstructure mast & green Limelight vision camera
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-8, -16, 4, 16);
      ctx.fillRect(4, -14, 4, 14);
      ctx.fillRect(-9, -17, 18, 4);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(4, -16, 6, 3);
      // Flashing orange FRC Robot Signal Light (RSL!)
      ctx.fillStyle = frameTick % 8 < 4 ? '#f97316' : '#fde047';
      ctx.fillRect(-10, -21, 5, 5);

      // Spinning front intake roller
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(14, -6, 8, 12);
      ctx.fillStyle = frameTick % 4 < 2 ? '#38bdf8' : '#facc15';
      ctx.fillRect(15, -5, 6, 10);

      // Red/Blue FRC Bumpers wrapping chassis + team text
      const bumperColor = p.ownerIndex === 0 ? '#dc2626' : '#2563eb';
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-20, -2, 38, 13);
      ctx.fillStyle = bumperColor;
      ctx.fillRect(-19, -1, 36, 11);
      ctx.save();
      ctx.scale(p.facing, 1);
      ctx.font = 'bold 5.5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('FRC', p.facing === 1 ? -1 : 1, 5);
      ctx.restore();

      // Swerve drive wheels spinning beneath bumpers
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-15, 10, 8, 4);
      ctx.fillRect(5, 10, 8, 4);
      ctx.fillStyle = frameTick % 4 < 2 ? '#94a3b8' : '#38bdf8';
      ctx.fillRect(-13, 11, 4, 2);
      ctx.fillRect(7, 11, 4, 2);

      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'bullet') {
      // YONI'S M16 HIGH-VELOCITY TRACER BULLET!
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(p.facing, 1);
      // Glowing tracer streak behind bullet
      ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.fillRect(-16, -1.5, 14, 3);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-5, -3, 12, 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-4, -2, 7, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(2, -2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4, -1, 2, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'bottle') {
      // YAHEL'S 18+ HOMING GREEN GLASS BEER BOTTLE!
      ctx.save();
      const glow = ctx.createRadialGradient(px, py, 2, px, py, 22);
      glow.addColorStop(0, 'rgba(16, 185, 129, 0.72)');
      glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 22, py - 22, 44, 44);

      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.34 * p.facing);

      // Bottle outline + green glass body + long neck + gold cap
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-6, -4, 12, 14);
      ctx.fillRect(-3, -12, 6, 9);
      ctx.fillStyle = '#059669';
      ctx.fillRect(-5, -3, 10, 12);
      ctx.fillRect(-2, -11, 4, 9);
      // Glass highlight
      ctx.fillStyle = '#6ee7b7';
      ctx.fillRect(-4, -2, 2, 9);
      // Gold cap & white/amber "18+" label
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-2.5, -13, 5, 2.5);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-4.5, 0, 9, 6);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-3, 2, 6, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'oreo_mine') {
      // ALON PATT'S ARMED PIXEL OREO FLOOR MINE!
      const blink = p.armed && Math.floor(frameTick / 8) % 2 === 0;
      ctx.save();
      ctx.translate(px, py);
      if (blink) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-9, -6, 18, 12);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-8, -5, 16, 4);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-8, -1, 16, 2.5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-8, 1.5, 16, 3.5);
      // Armed gleam dot
      ctx.fillStyle = blink ? '#ef4444' : '#38bdf8';
      ctx.fillRect(-1.5, -4, 3, 2.5);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'trash_talk') {
      // YANAI'S FLYING PIXEL TRASH-TALK TEXT BOX!
      const label = p.signLabel ?? 'SKILL ISSUE';
      const w = Math.max(40, label.length * 4.8 + 10);
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-w / 2 - 1, -9, w + 2, 18);
      ctx.fillStyle = '#fdf4ff';
      ctx.fillRect(-w / 2, -8, w, 16);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-w / 2, -8, w, 16);
      ctx.font = 'bold 4.8px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#4c1d95';
      ctx.fillText(label, 0, 0);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'glasses') {
      // SHAHAR SHOAM'S THROWN PIXEL GLASSES!
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.25 * p.facing);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-12, -5, 10, 9);
      ctx.fillRect(2, -5, 10, 9);
      ctx.fillRect(-2, -2, 4, 2.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-10, -3.5, 6, 6);
      ctx.fillRect(4, -3.5, 6, 6);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(-9, -3, 2, 3);
      ctx.fillRect(5, -3, 2, 3);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'protest_van') {
      // ZIV GUY'S PROTEST SQUAD DRIVE-BY VAN!
      ctx.save();
      const bounce = Math.abs(Math.sin(frameTick * 0.5)) * 1.5;
      ctx.translate(px, py - bounce);
      ctx.scale(p.facing, 1);

      // Exhaust puff
      ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
      ctx.fillRect(-38, 6, 10, 5);

      // Roof megaphone & protest flag
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-6, -21, 14, 7);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-5, -20, 12, 5);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(-22, -24, 12, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-22, -21, 12, 2);

      // Van chassis
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-28, -14, 56, 26);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-27, -13, 54, 24);
      // White stripe + protest banner text
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-27, 0, 54, 7);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-27, 7, 54, 3);

      // Windows with friends leaning out waving!
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(-22, -10, 14, 9);
      ctx.fillRect(-4, -10, 14, 9);
      ctx.fillRect(14, -10, 10, 9);
      // Little silhouettes of protest friends inside windows
      ctx.fillStyle = '#f1c29b';
      ctx.fillRect(-17, -7, 5, 5);
      ctx.fillRect(1, -7, 5, 5);
      ctx.fillRect(17, -7, 5, 5);

      // Spinning wheels
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-20, 10, 10, 6);
      ctx.fillRect(10, 10, 10, 6);
      ctx.fillStyle = frameTick % 4 < 2 ? '#94a3b8' : '#e2e8f0';
      ctx.fillRect(-17, 12, 4, 2);
      ctx.fillRect(13, 12, 4, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'wolt_scooter') {
      // DOLLY'S BRIGHT CYAN WOLT DELIVERY SCOOTER WITH INSULATED DELIVERY BOX!
      ctx.save();
      const bounce = Math.abs(Math.sin(frameTick * 0.6)) * 1.4;
      ctx.translate(px, py - bounce);
      ctx.scale(p.facing, 1);

      // Insulated bright cyan Wolt delivery box mounted on the back
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-26, -24, 19, 17);
      ctx.fillStyle = '#00c2e8';
      ctx.fillRect(-25, -23, 17, 15);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-22, -18, 11, 2);
      ctx.fillRect(-20, -14, 7, 2);

      // Rider torso & helmet
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-6, -25, 11, 16);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-5, -17, 9, 8);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-5, -24, 9, 7);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(1, -22, 3, 3);

      // Scooter body & handlebars
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-18, -8, 36, 15);
      ctx.fillStyle = '#00c2e8';
      ctx.fillRect(-17, -7, 34, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(10, -18, 4, 12);
      // Bright headlight
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(17, -6, 5, 5);

      // Spinning wheels
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-16, 5, 10, 8);
      ctx.fillRect(8, 5, 10, 8);
      ctx.fillStyle = frameTick % 4 < 2 ? '#e2e8f0' : '#38bdf8';
      ctx.fillRect(-13, 8, 4, 2);
      ctx.fillRect(11, 8, 4, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'pita') {
      // Warm toasted pixel pita projectile spinning in an arc!
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((frameTick * 0.28) * p.facing);
      ctx.fillStyle = '#0e111b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5c26b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Toasted pixel char & sesame specks
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-5, -2, 3, 2);
      ctx.fillRect(2, 1, 3, 2);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-1, -3, 2, 2);
      ctx.fillRect(3, -2, 2, 1.5);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'pizza') {
      // TOMER LEVI ("Daddy"): Spinning 8-bit Papa Louie flying pizza!
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.24 * p.facing);
      // Outer dark pixel outline + golden crust
      ctx.fillStyle = '#0e111b';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      // Melted mozzarella cheese
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      // Slice cut lines
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.stroke();
      // Pepperoni slices + basil specks
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-6, -6, 3.5, 3.5);
      ctx.fillRect(3, -5, 3.5, 3.5);
      ctx.fillRect(-5, 3, 3.5, 3.5);
      ctx.fillRect(2.5, 2.5, 3.5, 3.5);
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(-1, -7, 2, 2);
      ctx.fillRect(5, 0, 2, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'ping_pong') {
      // BARDUGO ("Bardugo 60"): Ultra-lightweight tiny fast ricocheting 8-bit ping-pong ball!
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(px - 4, py - 4, 8, 8);
      ctx.fillStyle = p.color;
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px - 2, py - 2, 2, 2);
      continue;
    }

    if (p.effectStyle === 'parrot') {
      // TUBI ("Tubi 60"): Colorful flapping 8-bit pixel parrot cruising the upper arena!
      const wingUp = Math.floor((frameTick + p.id * 3) / 5) % 2 === 0;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(p.facing, 1);
      // Tail feathers
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-13, 1, 6, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-12, -1, 5, 2);
      // Body outline + torso
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-8, -6, 16, 11);
      ctx.fillStyle = p.color;
      ctx.fillRect(-7, -5, 14, 9);
      // Flapping wing
      ctx.fillStyle = '#fde047';
      if (wingUp) {
        ctx.fillRect(-4, -11, 8, 6);
      } else {
        ctx.fillRect(-4, 2, 8, 5);
      }
      // Eye + hooked yellow/orange beak
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(3, -4, 3, 3);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(4.5, -3.5, 1.5, 1.5);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(7, -3, 4, 4);
      ctx.fillRect(9, 0, 2, 2);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'egg') {
      // TUBI ("Tubi 60"): Falling 8-bit egg projectile!
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(px - 5, py - 6, 10, 12);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(px - 4, py - 5, 8, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px - 2, py - 4, 2, 4);
      continue;
    }

    if (p.effectStyle === 'yoga_dragon') {
      // VIENTE ("The Bullet"): Crisp 8-bit flying jade & gold dragon!
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(p.facing, 1);
      // Undulating dragon body segments
      for (let seg = 4; seg >= 0; seg--) {
        const sx = -seg * 11;
        const sy = Math.sin(frameTick * 0.32 - seg * 0.9) * 4;
        const r = 10 - seg * 1.1;
        ctx.fillStyle = '#0e111b';
        ctx.fillRect(sx - r, sy - r * 0.75, r * 2, r * 1.5);
        ctx.fillStyle = seg % 2 === 0 ? '#14b8a6' : '#0f766e';
        ctx.fillRect(sx - r + 1.5, sy - r * 0.75 + 1.5, r * 2 - 3, r * 1.5 - 3);
        // Gold dorsal ridge
        ctx.fillStyle = '#facc15';
        ctx.fillRect(sx - 3, sy - r * 0.75 - 2, 6, 3);
      }
      // Flapping dragon wing
      const wingY = Math.sin(frameTick * 0.45) * 6;
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-16, -18 + wingY, 16, 10);
      ctx.fillStyle = '#2dd4bf';
      ctx.fillRect(-14, -16 + wingY, 12, 7);
      // Dragon head, snout, horn & glowing eye
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(6, -11, 24, 18);
      ctx.fillStyle = '#14b8a6';
      ctx.fillRect(8, -9, 20, 14);
      // Golden horns + glowing amber eye + fiery fang
      ctx.fillStyle = '#facc15';
      ctx.fillRect(6, -15, 5, 5);
      ctx.fillRect(13, -14, 4, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(19, -6, 4, 4);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(28, -4, 6, 6);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'chisel') {
      // WEXLER ("Mogger"): Small, thin, fast-moving gleaming pixel chisel!
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      // Dark outline
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-9, -4, 18, 8);
      // Wooden/teal handle + thin silver blade + bright cyan edge
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(-8, -3, 6, 6);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-2, -2, 8, 4);
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(6, -2.5, 3, 5);
      ctx.restore();
      continue;
    }

    if (p.effectStyle === 'protest_sign') {
      // SPINNING 8-BIT PROTEST SIGN PLACARD ON WOODEN STICK!
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(frameTick * 0.24 * p.facing);
      // Wooden handle stick
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-2, 4, 4, 10);
      // Cardboard sign border & face
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(-12, -11, 24, 16);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-11, -10, 22, 14);
      ctx.fillStyle = p.color;
      ctx.fillRect(-11, -10, 22, 3);
      ctx.fillRect(-11, 1, 22, 3);
      // Bold protest text on sign
      ctx.font = 'bold 4.5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0f172a';
      ctx.fillText((p.signLabel ?? 'NO!').slice(0, 4), 0, -2.5);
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
    } else if (shape === 'note') {
      // Floating 8-bit musical note particle
      ctx.font = 'bold 7px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pt.color;
      ctx.fillText(pt.text ?? '♪', pt.x, pt.y);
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

/**
 * Renders Evyatar's map-wide rainstorm with gloomy sky clouds, diagonal pixel raindrops,
 * and ground splashes across the entire battlefield.
 */
export function renderRainOverlay(
  ctx: CanvasRenderingContext2D,
  rainFrames: number,
  frameTick: number
): void {
  if (rainFrames <= 0) return;
  const alpha = Math.min(1, rainFrames / 30);
  ctx.save();
  ctx.globalAlpha = alpha;

  // Subtle cool stormy tint across full expanded world
  ctx.fillStyle = 'rgba(15, 34, 62, 0.24)';
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, WORLD_BOTTOM - WORLD_TOP);

  // Dark stormy clouds along upper arena
  ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
  for (let cx = -10; cx < STAGE_WIDTH + 40; cx += 56) {
    const shift = ((frameTick * 0.45 + cx) % (STAGE_WIDTH + 60)) - 30;
    ctx.fillRect(shift, 44, 48, 12);
    ctx.fillRect(shift + 8, 54, 34, 6);
  }

  // Diagonal falling 8-bit raindrops across the entire expanded arena
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const rainHeight = GROUND_Y - WORLD_TOP;
  for (let i = 0; i < 58; i++) {
    const rx = ((i * 37 + frameTick * 5) % (STAGE_WIDTH + 40)) - 20;
    const ry = WORLD_TOP + ((i * 53 + frameTick * 11) % rainHeight);
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 4, ry + 11);
  }
  ctx.stroke();

  // Floor splash pips
  ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
  for (let i = 0; i < 16; i++) {
    const sx = (i * 43 + frameTick * 7) % STAGE_WIDTH;
    ctx.fillRect(sx, GROUND_Y - 2, 3, 2);
  }
  ctx.restore();
}

/**
 * Renders Wajchberg's Canadian Flashbang (3.5s) and Micha's Kipa Flashbang (2.0s)
 * blinding pure-whiteout in screen space (smooth fade-out, zero strobing).
 */
export function renderFlashbangOverlay(
  ctx: CanvasRenderingContext2D,
  flashbangFrames: number,
  source: 'canadian' | 'kipa' = 'canadian'
): void {
  if (flashbangFrames <= 0) return;
  const fadeWindow = source === 'kipa' ? 55 : 115;
  const alpha =
    flashbangFrames > fadeWindow ? 0.97 : Math.max(0, (flashbangFrames / fadeWindow) * 0.97);
  ctx.save();
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
  ctx.fillRect(0, HUD_HEIGHT, VIEW_WIDTH, VIEW_HEIGHT - HUD_HEIGHT);

  if (alpha > 0.25) {
    ctx.globalAlpha = Math.min(0.65, alpha * 0.55);
    const cx = VIEW_WIDTH / 2;
    const cy = 148;

    if (source === 'kipa') {
      // Stylized Kipa shield emblem for Micha's flashbang!
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 24, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 26, Math.PI, 0);
      ctx.stroke();

      ctx.font = 'bold 10px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0369a1';
      ctx.fillText('KIPA FLASHBANG!', cx, cy + 32);
    } else {
      ctx.fillStyle = '#dc2626';
      // Stylized pixel Canadian maple leaf
      ctx.fillRect(cx - 3, cy + 12, 6, 14);
      ctx.fillRect(cx - 16, cy - 2, 32, 14);
      ctx.fillRect(cx - 22, cy - 6, 12, 10);
      ctx.fillRect(cx + 10, cy - 6, 12, 10);
      ctx.fillRect(cx - 8, cy - 18, 16, 18);
      ctx.fillRect(cx - 3, cy - 24, 6, 8);

      ctx.font = 'bold 10px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#991b1b';
      ctx.fillText('CANADIAN FLASHBANG!', cx, cy + 40);
    }
  }
  ctx.restore();
}

/**
 * Renders owner-tracked floor deployables:
 *  - Pinto's 5s Contractor Tent (orange/yellow striped tarp + timer bar + heal aura)
 *  - Yohan's Dual FRC Batteries connected by an animated sparking 12V wire
 */
export function renderDeployables(
  ctx: CanvasRenderingContext2D,
  deployables: readonly import('../engine/types').ActiveDeployable[],
  frameTick: number
): void {
  for (const d of deployables) {
    ctx.save();
    const frac = Math.max(0, Math.min(1, d.lifeFrames / Math.max(1, d.maxLifeFrames)));

    if (d.kind === 'tent') {
      const hw = d.width / 2;
      // Soft green healing interior glow
      ctx.fillStyle = d.intruderActive ? 'rgba(249, 115, 22, 0.24)' : 'rgba(74, 222, 128, 0.16)';
      ctx.fillRect(d.x - hw + 4, d.y - d.height + 16, d.width - 8, d.height - 16);

      // Steel support poles
      ctx.fillStyle = '#334155';
      ctx.fillRect(d.x - hw, d.y - d.height + 16, 4, d.height - 16);
      ctx.fillRect(d.x + hw - 4, d.y - d.height + 16, 4, d.height - 16);

      // Triangular orange & yellow contractor tent roof
      ctx.beginPath();
      ctx.moveTo(d.x - hw - 4, d.y - d.height + 18);
      ctx.lineTo(d.x, d.y - d.height - 6);
      ctx.lineTo(d.x + hw + 4, d.y - d.height + 18);
      ctx.closePath();
      ctx.fillStyle = '#ea580c';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Safety yellow stripe across roof
      ctx.fillStyle = '#facc15';
      ctx.fillRect(d.x - hw + 4, d.y - d.height + 12, d.width - 8, 5);

      // Remaining duration bar
      const bw = 64;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(d.x - bw / 2 - 1, d.y - d.height - 15, bw + 2, 6);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(d.x - bw / 2, d.y - d.height - 14, bw * frac, 4);
    } else if (d.kind === 'battery_trap') {
      const hw = d.width / 2;
      const lx = d.x - hw + 8;
      const rx = d.x + hw - 8;

      // Animated sparking wire connecting the two FRC batteries
      ctx.strokeStyle = frameTick % 6 < 3 ? '#fde047' : '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(lx + 6, d.y - 12);
      for (let s = 1; s < 6; s++) {
        const tx = lx + 6 + ((rx - lx - 12) * s) / 6;
        const jitter = ((frameTick * 3 + s * 7) % 9) - 4;
        ctx.lineTo(tx, d.y - 10 + jitter);
      }
      ctx.lineTo(rx - 6, d.y - 12);
      ctx.stroke();

      // Two chunky 12V FRC batteries (left & right anchors)
      for (const bx of [lx, rx]) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 10, d.y - 22, 20, 22);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(bx - 8, d.y - 20, 16, 18);
        // Red/yellow FRC terminal tabs
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(bx - 6, d.y - 25, 5, 4);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(bx + 1, d.y - 25, 5, 4);
        ctx.font = 'bold 4px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.fillText('12V', bx, d.y - 9);
      }

      // Remaining duration bar
      const bw = 48;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(d.x - bw / 2, d.y - 31, bw, 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(d.x - bw / 2 + 1, d.y - 30, (bw - 2) * frac, 2);
    } else if (d.kind === 'jamaican_singer') {
      // CASPI ("Hamakpitz"): 8-bit Jamaican singer prop/NPC grooving with mic & boombox!
      const bob = Math.sin(frameTick * 0.28) * 2.5;
      // Little boombox speaker beside singer
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(d.x - 22, d.y - 16, 14, 16);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(d.x - 20, d.y - 14, 10, 12);
      ctx.fillStyle = frameTick % 10 < 5 ? '#facc15' : '#22c55e';
      ctx.fillRect(d.x - 18, d.y - 11, 6, 6);

      // Legs & Rasta-colored shirt
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(d.x - 5, d.y - 14, 4, 14);
      ctx.fillRect(d.x + 2, d.y - 14, 4, 14);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(d.x - 8, d.y - 30 + bob, 17, 17);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(d.x - 7, d.y - 29 + bob, 15, 5);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(d.x - 7, d.y - 24 + bob, 15, 5);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(d.x - 7, d.y - 19 + bob, 15, 5);

      // Head, dreadlocks, shades & Rasta tam hat
      ctx.fillStyle = '#78350f';
      ctx.fillRect(d.x - 6, d.y - 42 + bob, 13, 12);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(d.x - 9, d.y - 40 + bob, 3, 12);
      ctx.fillRect(d.x + 7, d.y - 40 + bob, 3, 12);
      ctx.fillRect(d.x - 4, d.y - 38 + bob, 9, 3); // shades
      // Rasta tam hat
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(d.x - 8, d.y - 48 + bob, 17, 3);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(d.x - 8, d.y - 45 + bob, 17, 2);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(d.x - 8, d.y - 43 + bob, 17, 2);
      // Microphone in hand
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(d.x + 10, d.y - 32 + bob, 3, 8);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(d.x + 9, d.y - 36 + bob, 5, 5);
    } else if (d.kind === 'flag_house') {
      // NUNI ("The Right Winger"): Planted Israeli flag + persistent 8-bit healing house + 6s cooldown indicator!
      const hw = d.width / 2;

      // Subtle blue/white territory zone highlight on arena floor
      ctx.fillStyle = 'rgba(59, 130, 246, 0.16)';
      ctx.fillRect(d.x - hw, d.y - 6, d.width, 6);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(d.x - hw, d.y - 2, d.width, 2);

      // Small 8-bit house (right side of zone)
      const hx = d.x + 12;
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(hx - 20, d.y - 34, 40, 34);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(hx - 18, d.y - 32, 36, 32);
      // Pitched roof
      ctx.fillStyle = '#0e111b';
      ctx.beginPath();
      ctx.moveTo(hx - 25, d.y - 32);
      ctx.lineTo(hx, d.y - 52);
      ctx.lineTo(hx + 25, d.y - 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(hx - 22, d.y - 33);
      ctx.lineTo(hx, d.y - 49);
      ctx.lineTo(hx + 22, d.y - 33);
      ctx.closePath();
      ctx.fill();
      // Door & glowing window
      ctx.fillStyle = '#78350f';
      ctx.fillRect(hx - 5, d.y - 18, 10, 18);
      ctx.fillStyle = d.tickCooldown <= 0 ? '#4ade80' : '#38bdf8';
      ctx.fillRect(hx - 14, d.y - 26, 7, 7);
      ctx.fillRect(hx + 7, d.y - 26, 7, 7);

      // Planted Israeli flag (left side of zone)
      const fx = d.x - 24;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(fx - 1.5, d.y - 56, 3, 56);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(fx - 2.5, d.y - 59, 5, 3);
      // Waving white flag with 2 blue stripes & blue Star of David
      const wave = Math.sin(frameTick * 0.16) * 1.5;
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(fx + 1, d.y - 56 + wave, 26, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx + 2, d.y - 55 + wave, 24, 16);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(fx + 2, d.y - 53 + wave, 24, 2.5);
      ctx.fillRect(fx + 2, d.y - 43.5 + wave, 24, 2.5);
      // Crisp pixel Star of David in center
      ctx.fillRect(fx + 12, d.y - 49 + wave, 4, 4);
      ctx.fillRect(fx + 13, d.y - 50 + wave, 2, 6);
      ctx.fillRect(fx + 11, d.y - 48 + wave, 6, 2);

      // Compact heal cooldown indicator above the house!
      const ready = d.tickCooldown <= 0;
      const cdFrac = ready ? 1 : Math.max(0, 1 - d.tickCooldown / 360);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(hx - 24, d.y - 66, 48, 12);
      ctx.fillStyle = ready ? '#15803d' : '#1e293b';
      ctx.fillRect(hx - 23, d.y - 65, 46, 10);
      if (!ready) {
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(hx - 22, d.y - 57, Math.round(44 * cdFrac), 2);
      }
      ctx.font = 'bold 4px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ready ? '#bbf7d0' : '#93c5fd';
      ctx.fillText(ready ? 'HEAL OK' : `${(d.tickCooldown / 60).toFixed(1)}s`, hx, d.y - 60);
    }

    ctx.restore();
  }
}
