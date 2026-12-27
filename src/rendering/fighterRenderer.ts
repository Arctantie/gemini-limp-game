import { GROUND_Y } from '../engine/constants';
import type { Fighter } from '../engine/fighter';
import type { Afterimage, PixelatedAvatar } from '../engine/types';

function darken(hex: string, factor = 0.72): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1a1a24';
  const r = Math.floor(parseInt(clean.slice(0, 2), 16) * factor);
  const g = Math.floor(parseInt(clean.slice(2, 4), 16) * factor);
  const b = Math.floor(parseInt(clean.slice(4, 6), 16) * factor);
  return `rgb(${r}, ${g}, ${b})`;
}

function lighten(hex: string, factor = 1.2): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = Math.min(255, Math.floor(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.min(255, Math.floor(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.min(255, Math.floor(parseInt(clean.slice(4, 6), 16) * factor));
  return `rgb(${r}, ${g}, ${b})`;
}

export function renderAfterimages(ctx: CanvasRenderingContext2D, afterimages: Afterimage[]): void {
  for (const ghost of afterimages) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ghost.alpha * 0.5);
    ctx.translate(ghost.x, ghost.y);
    ctx.scale(ghost.facing, 1);
    ctx.fillStyle = ghost.color;
    ctx.fillRect(-12, -62, 24, 24);
    ctx.fillRect(-9, -36, 18, 20);
    ctx.fillRect(-8, -16, 7, 16);
    ctx.fillRect(2, -16, 7, 16);
    ctx.restore();
  }
}

/**
 * Renders an upgraded HD-retro fighter body with a crisp 28x28 world-unit
 * (56x56 native pixel!) recognizable friend face, layered clothing highlights,
 * extravagant special props, and dramatic active status effects.
 */
export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  avatar: PixelatedAvatar
): void {
  const { x, y, facing, state, stateFrame, animTick, config } = fighter;
  const { shirt, outfit, accent } = config.palette;
  const shirtDark = darken(shirt, 0.74);
  const shirtLight = lighten(shirt, 1.15);
  const outfitDark = darken(outfit, 0.72);
  const skin = config.palette.skin ?? '#f1c29b';
  const outline = '#0e111b';

  const glitchJitterX =
    fighter.isGlitched && animTick % 3 === 0 ? (Math.random() - 0.5) * 6 : 0;

  const rx = x + glitchJitterX;
  const ry = y;

  // Ground shadow
  const heightAboveGround = Math.max(0, GROUND_Y - y);
  const shadowScale = Math.max(0.42, 1 - heightAboveGround / 145);
  const shadowW = 32 * shadowScale;
  ctx.fillStyle = 'rgba(6, 9, 18, 0.52)';
  ctx.beginPath();
  ctx.ellipse(rx, GROUND_Y, shadowW / 2, 3.2 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Player glow bar under feet
  ctx.fillStyle = fighter.playerIndex === 0 ? '#ff4d5a' : '#00d9ff';
  ctx.fillRect(rx - 7, GROUND_Y + 2, 14, 2);

  ctx.save();
  ctx.translate(rx, ry);
  ctx.scale(facing, 1);

  const isFlashing = fighter.hitFlashFrames > 0 && fighter.hitFlashFrames % 2 === 0;

  // === EXTRAVAGANT ACTIVE BANANA POWER-UP FLAME AURA ===
  if (fighter.hasBananaBuff) {
    ctx.save();
    const pulse = Math.sin(animTick * 0.45) * 4;
    const auraGrad = ctx.createRadialGradient(0, -32, 4, 0, -32, 32 + pulse);
    auraGrad.addColorStop(0, 'rgba(255, 230, 120, 0.45)');
    auraGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.25)');
    auraGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = auraGrad;
    ctx.fillRect(-34, -70, 68, 72);

    // Rising golden flame tongues
    ctx.fillStyle = 'rgba(255, 214, 102, 0.55)';
    for (let i = -1; i <= 1; i++) {
      const fh = 16 + ((animTick * 2 + i * 11) % 14);
      ctx.fillRect(i * 11 - 2.5, -18 - fh, 5, fh);
    }
    ctx.restore();
  }

  // === EXTRAVAGANT BEHIND-BODY SPECIAL HOLOGRAMS ===
  if (state === 'SPECIAL') {
    renderBehindSpecialAura(ctx, config.specialMove.type, config.specialMove.projectileColor, stateFrame, animTick);
  }

  // === RGB GLITCH CHROMATIC SLICES (EITAN'S VIBECODE) ===
  if (fighter.isGlitched) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-16 - (animTick % 5), -60, 26, 9);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(-6 + (animTick % 6), -36, 26, 9);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-14 + ((animTick * 2) % 7) - 3, -18, 22, 6);
    ctx.restore();
  }

  if (fighter.invulnerableFrames > 0 && animTick % 2 === 0) {
    ctx.globalAlpha = 0.85;
  }

  // Animation offsets (head is crisp 28x28 world units = 56x56 native px!)
  let bodyBob = 0;
  let bodyLeanX = 0;
  let headX = -14;
  let headY = -63;
  let leftLegX = -8;
  let rightLegX = 2;
  let leftLegY = -16;
  let rightLegY = -16;
  let frontArmExtend = 0;
  let frontArmY = -31;
  let backArmX = -11;
  let backArmY = -30;
  let kickExtend = 0;
  let isKoFallen = false;
  let headTiltAngle = 0;

  switch (state) {
    case 'IDLE': {
      bodyBob = Math.sin(animTick * 0.14) * 1.1;
      headY = -63 + bodyBob;
      frontArmY = -31 + bodyBob;
      backArmY = -30 + bodyBob;
      break;
    }
    case 'WALK': {
      const stride = Math.sin(animTick * 0.34);
      bodyBob = Math.abs(stride) > 0.55 ? -1 : 0;
      leftLegX = -7 + stride * 5;
      rightLegX = 2 - stride * 5;
      headY = -63 + bodyBob;
      frontArmY = -31 - stride * 2;
      backArmY = -30 + stride * 2;
      break;
    }
    case 'JUMP': {
      bodyBob = -2;
      leftLegY = -19;
      rightLegY = -21;
      leftLegX = -9;
      rightLegX = 3;
      headY = -65;
      frontArmY = -36;
      backArmY = -36;
      break;
    }
    case 'LIGHT_ATTACK': {
      const active = stateFrame >= 4 && stateFrame <= 9;
      bodyLeanX = active ? 3.5 : 1;
      headX = -14 + bodyLeanX;
      headY = -62;
      frontArmExtend = active ? 16 : 5;
      frontArmY = -34;
      backArmX = -12;
      break;
    }
    case 'HEAVY_ATTACK': {
      const windup = stateFrame < 8;
      const active = stateFrame >= 8 && stateFrame <= 15;
      bodyLeanX = windup ? -3 : active ? 4 : 1;
      headX = -14 + bodyLeanX;
      headY = -62;
      if (active) {
        kickExtend = 19;
        frontArmY = -35;
        backArmX = -13;
      }
      break;
    }
    case 'BLOCK': {
      bodyBob = 4;
      bodyLeanX = -2;
      headX = -15;
      headY = -58;
      leftLegX = -9;
      rightLegX = 3;
      frontArmExtend = 3;
      frontArmY = -36;
      backArmX = 2;
      backArmY = -35;
      break;
    }
    case 'SPECIAL': {
      const spType = config.specialMove.type;
      if (spType === 'BANANA_BUFF') {
        headTiltAngle = stateFrame > 8 && stateFrame < 22 ? -0.16 : 0;
        frontArmY = -41;
        frontArmExtend = 4;
      } else if (spType === 'PHONE_VIDEO') {
        bodyLeanX = stateFrame >= 17 ? 4.5 : 0;
        headX = -14 + bodyLeanX;
        frontArmExtend = stateFrame >= 17 ? 13 : 6;
        frontArmY = -36;
      } else if (spType === 'MEDICINE_DOT' || spType === 'CARD_21_SILENCE') {
        bodyLeanX = stateFrame >= 12 ? 3.5 : -2;
        headX = -14 + bodyLeanX;
        frontArmExtend = stateFrame >= 12 ? 12 : 5;
        frontArmY = -35;
      } else if (spType === 'VIBECODE_GLITCH') {
        bodyLeanX = 2;
        headX = -12;
        headY = -61;
        frontArmExtend = 6;
        frontArmY = -31;
        backArmX = 2;
        backArmY = -31;
      } else if (spType === 'PROJECTILE') {
        bodyLeanX = stateFrame >= 7 ? 4 : -3;
        headX = -14 + bodyLeanX;
        frontArmExtend = stateFrame >= 7 ? 14 : -2;
        frontArmY = -33;
      } else if (spType === 'DASH_STRIKE') {
        bodyLeanX = 6;
        headX = -9;
        headY = -59;
        frontArmExtend = 17;
        frontArmY = -33;
        leftLegX = -12;
        rightLegX = 0;
      } else if (spType === 'AREA_SLAM') {
        bodyBob = stateFrame < 14 ? -3 : 4;
        headY = -63 + bodyBob;
        frontArmY = stateFrame < 14 ? -44 : -22;
        backArmY = stateFrame < 14 ? -44 : -22;
        frontArmExtend = stateFrame >= 14 ? 8 : 2;
      } else {
        bodyLeanX = 2;
        headX = -12;
        headY = -65;
        frontArmY = -48;
        frontArmExtend = 6;
        leftLegY = -18;
        rightLegY = -22;
      }
      break;
    }
    case 'HITSTUN': {
      bodyLeanX = -4;
      headX = -18;
      headY = -61;
      headTiltAngle = -0.18;
      frontArmY = -34;
      backArmX = -13;
      break;
    }
    case 'KO': {
      if (fighter.isGrounded && stateFrame > 14) {
        isKoFallen = true;
      } else {
        bodyLeanX = -5;
        headX = -19;
        headY = -60;
        headTiltAngle = -0.35;
      }
      break;
    }
  }

  if (isKoFallen) {
    drawOutlinedRect(ctx, -26, -12, 34, 11, outfit, outline);
    drawOutlinedRect(ctx, -12, -13, 18, 12, shirt, outline);
    drawOutlinedRect(ctx, -28, -11, 7, 9, accent, outline);
    ctx.save();
    ctx.translate(-22, -14);
    ctx.rotate(-Math.PI / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(avatar.headCanvas, -14, -14, 28, 28);
    ctx.restore();
    // Orbiting dizzy stars
    for (let i = 0; i < 3; i++) {
      const a = animTick * 0.18 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-22 + Math.cos(a) * 10, -27 + Math.sin(a) * 3.5, 3, 3);
    }
    ctx.restore();
    return;
  }

  // === BACK ARM ===
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY, 7, 13, isFlashing ? '#ffffff' : shirtDark, outline);
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY + 9, 7, 6, isFlashing ? '#ffffff' : accent, outline);

  // === LEGS & SNEAKERS/BOOTS ===
  drawOutlinedRect(ctx, leftLegX, leftLegY, 7, 13, isFlashing ? '#ffffff' : outfitDark, outline);
  drawOutlinedRect(ctx, leftLegX - 1, leftLegY + 11, 9, 5, isFlashing ? '#ffffff' : accent, outline);

  if (kickExtend > 0) {
    drawOutlinedRect(ctx, 2, -26, kickExtend + 6, 8, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, kickExtend + 3, -27, 8, 9, isFlashing ? '#ffffff' : accent, outline);
    ctx.fillStyle = accent;
    ctx.fillRect(kickExtend + 11, -25, 7, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(kickExtend + 12, -23, 5, 2);
  } else {
    drawOutlinedRect(ctx, rightLegX, rightLegY, 7, 13, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, rightLegX, rightLegY + 11, 9, 5, isFlashing ? '#ffffff' : accent, outline);
  }

  // === TORSO (Layered shading + recognizable shirt details) ===
  const torsoX = -9 + bodyLeanX;
  const torsoY = -36 + bodyBob;
  drawOutlinedRect(ctx, torsoX, torsoY, 18, 21, isFlashing ? '#ffffff' : shirt, outline);
  if (!isFlashing) {
    ctx.fillStyle = shirtDark;
    ctx.fillRect(torsoX + 1, torsoY + 1, 4.5, 19);
    ctx.fillStyle = shirtLight;
    ctx.fillRect(torsoX + 12, torsoY + 1, 4, 15);
    // Belt / waist detail
    ctx.fillStyle = accent;
    ctx.fillRect(torsoX + 1, torsoY + 16, 16, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(torsoX + 7, torsoY + 16, 4, 3);
  }

  // === NECK ===
  ctx.fillStyle = outline;
  ctx.fillRect(torsoX + 5, torsoY - 3, 8, 4);
  ctx.fillStyle = isFlashing ? '#ffffff' : skin;
  ctx.fillRect(torsoX + 6, torsoY - 2, 6, 3);

  // === HIGH-CLARITY RECOGNIZABLE FRIEND FACE (56x56 native px in 28x28 world space!) ===
  ctx.save();
  ctx.translate(headX + 14, headY + 14);
  if (headTiltAngle !== 0) {
    ctx.rotate(headTiltAngle);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(avatar.headCanvas, -14, -14, 28, 28);
  if (isFlashing) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(-14, -14, 28, 28);
  }
  ctx.restore();

  // === FRONT ARM & FIGHTING GLOVE ===
  if (state === 'BLOCK') {
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY, 7, 15, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY - 2, 8, 8, isFlashing ? '#ffffff' : accent, outline);
    // Glowing curved energy guard barrier
    ctx.save();
    ctx.strokeStyle = '#80edff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(4, -30, 18, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(4, -30, 16.5, -0.8, 0.8);
    ctx.stroke();
    ctx.restore();
  } else if (state === 'SPECIAL' && config.specialMove.type === 'UPPERCUT_LAUNCH') {
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY, 7, 17, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY - 6, 9, 9, isFlashing ? '#ffffff' : accent, outline);
    ctx.fillStyle = config.specialMove.projectileColor;
    ctx.fillRect(2 + bodyLeanX, frontArmY - 12, 13, 6);
  } else if (frontArmExtend > 5) {
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY, frontArmExtend + 4, 7, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, frontArmExtend + 3 + bodyLeanX, frontArmY - 1, 9, 9, isFlashing ? '#ffffff' : accent, outline);
  } else {
    drawOutlinedRect(ctx, 3 + bodyLeanX, frontArmY, 7, 11, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY + 5, 8, 7, isFlashing ? '#ffffff' : accent, outline);
  }

  // === EXTRAVAGANT SPECIAL MOVE PROPS ===
  if (state === 'SPECIAL') {
    renderSpecialProp(ctx, config.specialMove.type, stateFrame, animTick);
  }

  ctx.restore();

  // === UPRIGHT OVER-HEAD STATUS OVERLAYS ===
  if (fighter.isSilenced) {
    // Shimmering golden lock halo + floating "21" Card!
    const bob = Math.sin(animTick * 0.18) * 2.5;
    const cx = rx;
    const cy = ry - 78 + bob;

    ctx.save();
    // Pulsing golden silence barrier ring around victim
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(rx, ry - 30, 20 + Math.sin(animTick * 0.2) * 2, 32, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0e111b';
    ctx.fillRect(cx - 9, cy - 11, 18, 21);
    ctx.fillStyle = '#fffdf0';
    ctx.fillRect(cx - 8, cy - 10, 16, 19);
    ctx.fillStyle = '#f5b700';
    ctx.fillRect(cx - 8, cy - 10, 16, 2.5);
    ctx.fillRect(cx - 8, cy + 6.5, 16, 2.5);
    ctx.font = 'bold 7.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d62828';
    ctx.fillText('21', cx + 0.5, cy + 0.5);
    ctx.restore();
  } else if (fighter.isGlitched) {
    // Flickering cyan/magenta glitch bars & ERR tag
    ctx.save();
    ctx.fillStyle = animTick % 6 < 3 ? '#38bdf8' : '#f472b6';
    ctx.fillRect(rx - 14, ry - 72, 28, 2);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(rx - 8 + ((animTick * 3) % 10), ry - 69, 12, 2);
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('ERR_LAG', rx, ry - 76);
    ctx.restore();
  }
}

function renderBehindSpecialAura(
  ctx: CanvasRenderingContext2D,
  type: string,
  color: string,
  stateFrame: number,
  animTick: number
): void {
  ctx.save();
  if (type === 'BANANA_BUFF') {
    // Rising golden Captain light pillar!
    const pillarW = stateFrame >= 18 ? 46 : 24 + stateFrame;
    const grad = ctx.createLinearGradient(0, 0, 0, -140);
    grad.addColorStop(0, 'rgba(255, 183, 3, 0.65)');
    grad.addColorStop(0.5, 'rgba(255, 230, 128, 0.35)');
    grad.addColorStop(1, 'rgba(255, 230, 128, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-pillarW / 2, -140, pillarW, 140);
  } else if (type === 'MEDICINE_DOT') {
    // Rotating glowing Teal Rx Medical Halo Circle behind Dr. Milstein!
    ctx.translate(0, -34);
    ctx.rotate(animTick * 0.08);
    ctx.strokeStyle = '#2ec4b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(168, 255, 120, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
    // Medical cross spokes
    ctx.fillStyle = 'rgba(46, 196, 182, 0.35)';
    ctx.fillRect(-4, -22, 8, 44);
    ctx.fillRect(-22, -4, 44, 8);
  } else if (type === 'CARD_21_SILENCE') {
    // Radiant golden Rizz Sunburst Spotlight behind Filus!
    ctx.translate(0, -34);
    ctx.rotate(animTick * 0.06);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 209, 102, 0.32)' : 'rgba(255, 133, 179, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-6, -46);
      ctx.lineTo(6, -46);
      ctx.closePath();
      ctx.fill();
    }
  } else if (type === 'VIBECODE_GLITCH') {
    // Giant Holographic 4-point Gemini Star rotating behind Eitan!
    ctx.translate(0, -36);
    const pulse = 1 + Math.sin(animTick * 0.25) * 0.1;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.quadraticCurveTo(6, -6, 44, 0);
    ctx.quadraticCurveTo(6, 6, 0, 44);
    ctx.quadraticCurveTo(-6, 6, -44, 0);
    ctx.quadraticCurveTo(-6, -6, 0, -44);
    ctx.fill();
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(0, -32, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderSpecialProp(
  ctx: CanvasRenderingContext2D,
  type: string,
  stateFrame: number,
  animTick: number
): void {
  if (type === 'BANANA_BUFF' && stateFrame < 22) {
    // Oversized peeled brown banana shrinking across 3 chomps + golden glow!
    const bitesTaken = stateFrame < 9 ? 0 : stateFrame < 15 ? 1 : 2;
    const h = 16 - bitesTaken * 4.5;
    const bx = 11;
    const by = -52 + bitesTaken * 3;
    ctx.fillStyle = 'rgba(255, 214, 102, 0.45)';
    ctx.fillRect(bx - 3, by - 3, 13, h + 6);
    ctx.fillStyle = '#12121a';
    ctx.fillRect(bx - 1, by - 1, 9, h + 2);
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(bx, by, 7, h);
    ctx.fillStyle = '#b07b42';
    ctx.fillRect(bx + 1, by + 1, 3.5, Math.max(2, h - 2));
    ctx.fillStyle = '#4a2c12';
    ctx.fillRect(bx + 4, by + 2.5, 2, 2.5);
    if (h > 7) ctx.fillRect(bx + 1.5, by + 7, 2.5, 2);
  } else if (type === 'PHONE_VIDEO') {
    const px = stateFrame >= 17 ? 17 : 12;
    const py = -45;
    // Smartphone body
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(px - 1, py - 1, 11, 17);
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(px, py, 9, 15);
    ctx.fillStyle = stateFrame >= 17 ? '#ff3b4e' : '#38bdf8';
    ctx.fillRect(px + 1.5, py + 2, 6, 11);

    if (stateFrame < 17) {
      // Camera viewfinder corners + pulsing REC dot
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 4, py - 4, 17, 23);
      if (animTick % 6 < 3) {
        ctx.fillStyle = '#ff1e38';
        ctx.fillRect(px + 2.5, py + 3.5, 3.5, 3.5);
      }
      ctx.font = 'bold 5.5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff3b4e';
      ctx.fillText('●REC', px + 4.5, py - 8);
    } else if (stateFrame <= 27) {
      // EXTRAVAGANT FULL-POWER VIRAL VIDEO MEGA-BEAM!
      const beamLen = 212;
      const pulse = Math.sin(animTick * 0.9) * 3;
      ctx.save();
      // Outer crimson aura beam
      const beamGrad = ctx.createLinearGradient(px + 8, py + 7, px + 8 + beamLen, py + 7);
      beamGrad.addColorStop(0, 'rgba(255, 59, 78, 0.95)');
      beamGrad.addColorStop(0.7, 'rgba(255, 183, 3, 0.85)');
      beamGrad.addColorStop(1, 'rgba(255, 59, 78, 0.15)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(px + 8, py - 14 - pulse, beamLen, 44 + pulse * 2);

      // Middle golden energy band
      ctx.fillStyle = 'rgba(255, 224, 102, 0.9)';
      ctx.fillRect(px + 8, py - 6 - pulse * 0.5, beamLen - 6, 28 + pulse);

      // Blazing white laser core
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 8, py + 1, beamLen - 14, 14);

      // Animated energy chevrons racing down the video beam
      ctx.strokeStyle = '#ff1e38';
      ctx.lineWidth = 2.5;
      for (let bx = px + 22; bx < px + beamLen - 18; bx += 32) {
        const shift = (animTick * 6) % 32;
        const cx = bx + shift;
        ctx.beginPath();
        ctx.moveTo(cx - 6, py - 8);
        ctx.lineTo(cx + 4, py + 8);
        ctx.lineTo(cx - 6, py + 24);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else if (type === 'MEDICINE_DOT' && stateFrame < 22) {
    // Glowing Rx Clipboard + Capsule
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(10, -44, 13, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(11, -43, 11, 14);
    ctx.fillStyle = '#2ec4b6';
    ctx.fillRect(13, -40, 7, 2);
    ctx.fillRect(13, -36, 7, 2);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(13, -32, 5, 2);
  } else if (type === 'CARD_21_SILENCE' && stateFrame < 24) {
    // Oversized gleaming gold-bordered "21" Card with glow!
    const cx = 13;
    const cy = -50;
    ctx.fillStyle = 'rgba(255, 209, 102, 0.5)';
    ctx.fillRect(cx - 3, cy - 3, 22, 29);
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(cx - 1, cy - 1, 18, 25);
    ctx.fillStyle = '#fffdf0';
    ctx.fillRect(cx, cy, 16, 23);
    ctx.fillStyle = '#f5b700';
    ctx.fillRect(cx, cy, 16, 2.5);
    ctx.fillRect(cx, cy + 20.5, 16, 2.5);
    ctx.font = 'bold 8px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d62828';
    ctx.fillText('21', cx + 8.5, cy + 12);
  } else if (type === 'VIBECODE_GLITCH') {
    // Sleek open laptop with glowing blue/purple Gemini star + code streams!
    const lx = 8;
    const ly = -39;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(lx - 1, ly + 8, 19, 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(lx, ly + 9, 17, 3);
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(lx + 9, ly - 7, 13, 17);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx + 10, ly - 6, 11, 15);
    // Glowing Gemini 4-point star on laptop display
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(lx + 14.5, ly - 4, 2, 11);
    ctx.fillRect(lx + 11, ly + 0.5, 9, 2.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx + 14.5, ly + 0.5, 2, 2.5);
    // Screen glow light beam onto Eitan
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.moveTo(lx + 10, ly - 5);
    ctx.lineTo(lx - 8, ly - 18);
    ctx.lineTo(lx - 8, ly + 6);
    ctx.lineTo(lx + 10, ly + 8);
    ctx.closePath();
    ctx.fill();
  }
}

function drawOutlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline: string
): void {
  ctx.fillStyle = outline;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}
