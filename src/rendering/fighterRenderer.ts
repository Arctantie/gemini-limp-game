import { GROUND_Y, GUARD_MAX } from '../engine/constants';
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
    ctx.fillRect(-15, -72, 30, 30);
    ctx.fillRect(-10, -40, 20, 22);
    ctx.fillRect(-8, -18, 7, 18);
    ctx.fillRect(2, -18, 7, 18);
    ctx.restore();
  }
}

/**
 * Digitized Big-Head Arcade Fighter Renderer.
 *
 * - Renders each fighter's body using their distinct `palette` (shirt, pants,
 *   shoes, gloves/accent) and `build` (`heightScale` / `widthScale`) from roster.ts.
 * - Composites an oversized 34x34 world-unit (68x68 native px) digitized Big Head
 *   (~40% of total height) so every friend is immediately recognizable mid-fight.
 * - Visualizes Block Fatigue on the curved energy barrier and Guard Break dizzy stars.
 */
export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  avatar: PixelatedAvatar
): void {
  const { x, y, facing, state, stateFrame, animTick, config } = fighter;
  const { shirt, outfit, accent } = config.palette;
  const shoes = config.palette.shoes ?? accent;
  const shirtDark = darken(shirt, 0.74);
  const shirtLight = lighten(shirt, 1.15);
  const outfitDark = darken(outfit, 0.72);
  const skin = config.palette.skin ?? '#f1c29b';
  const outline = '#0e111b';

  const hScale = config.build?.heightScale ?? 1.0;
  const wScale = config.build?.widthScale ?? 1.0;

  const glitchJitterX =
    fighter.isGlitched && animTick % 3 === 0 ? (Math.random() - 0.5) * 6 : 0;

  const rx = x + glitchJitterX;
  const ry = y;

  // Ground shadow (widens slightly with character build)
  const heightAboveGround = Math.max(0, GROUND_Y - y);
  const shadowScale = Math.max(0.42, 1 - heightAboveGround / 145);
  const shadowW = 34 * wScale * shadowScale;
  ctx.fillStyle = 'rgba(6, 9, 18, 0.52)';
  ctx.beginPath();
  ctx.ellipse(rx, GROUND_Y, shadowW / 2, 3.4 * shadowScale, 0, 0, Math.PI * 2);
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
    const auraGrad = ctx.createRadialGradient(0, -38, 4, 0, -38, 38 + pulse);
    auraGrad.addColorStop(0, 'rgba(255, 230, 120, 0.48)');
    auraGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.26)');
    auraGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = auraGrad;
    ctx.fillRect(-38, -82, 76, 84);

    ctx.fillStyle = 'rgba(255, 214, 102, 0.55)';
    for (let i = -1; i <= 1; i++) {
      const fh = 18 + ((animTick * 2 + i * 11) % 16);
      ctx.fillRect(i * 12 - 2.5, -20 - fh, 5, fh);
    }
    ctx.restore();
  }

  // === EXTRAVAGANT BEHIND-BODY SPECIAL HOLOGRAMS ===
  if (state === 'SPECIAL') {
    renderBehindSpecialAura(ctx, config.specialMove.type, config.specialMove.projectileColor, stateFrame, animTick);
  }

  // === RGB GLITCH CHROMATIC SLICES ===
  if (fighter.isGlitched) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-18 - (animTick % 5), -68, 30, 10);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(-8 + (animTick % 6), -40, 28, 10);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-15 + ((animTick * 2) % 7) - 3, -20, 24, 7);
    ctx.restore();
  }

  if (fighter.invulnerableFrames > 0 && animTick % 2 === 0) {
    ctx.globalAlpha = 0.85;
  }

  // Compute distinct body dimensions from fighter's `build`
  const legH = Math.round(16 * hScale);
  const torsoH = Math.round(22 * hScale);
  const torsoW = Math.round(19 * wScale);
  const shoulderY = -(legH + torsoH); // roughly -36 to -42
  const headSize = 34; // Digitized Big-Head: 34x34 world units (68x68 native px!) ~40-44% of total height!

  // Animation offsets
  let bodyBob = 0;
  let bodyLeanX = 0;
  let leftLegX = -Math.round(torsoW * 0.42);
  let rightLegX = Math.round(torsoW * 0.1);
  let leftLegY = -legH;
  let rightLegY = -legH;
  let frontArmExtend = 0;
  let frontArmY = shoulderY + 5;
  let backArmX = -Math.round(torsoW * 0.58);
  let backArmY = shoulderY + 6;
  let kickExtend = 0;
  let isKoFallen = false;
  let headTiltAngle = 0;

  switch (state) {
    case 'IDLE': {
      bodyBob = Math.sin(animTick * 0.14) * 1.2;
      frontArmY = shoulderY + 5 + bodyBob;
      backArmY = shoulderY + 6 + bodyBob;
      break;
    }
    case 'WALK': {
      const stride = Math.sin(animTick * 0.34);
      bodyBob = Math.abs(stride) > 0.55 ? -1 : 0;
      leftLegX += stride * 5;
      rightLegX -= stride * 5;
      frontArmY = shoulderY + 5 - stride * 2;
      backArmY = shoulderY + 6 + stride * 2;
      break;
    }
    case 'JUMP': {
      bodyBob = -2.5;
      leftLegY = -legH - 3;
      rightLegY = -legH - 5;
      leftLegX -= 1;
      rightLegX += 1;
      frontArmY = shoulderY;
      backArmY = shoulderY;
      break;
    }
    case 'LIGHT_ATTACK': {
      const active = stateFrame >= 4 && stateFrame <= 9;
      bodyLeanX = active ? 3.5 : 1;
      frontArmExtend = active ? 17 : 5;
      frontArmY = shoulderY + 3;
      backArmX -= 1;
      break;
    }
    case 'HEAVY_ATTACK': {
      const windup = stateFrame < 8;
      const active = stateFrame >= 8 && stateFrame <= 15;
      bodyLeanX = windup ? -3 : active ? 4 : 1;
      if (active) {
        kickExtend = 20;
        frontArmY = shoulderY + 2;
        backArmX -= 2;
      }
      break;
    }
    case 'BLOCK': {
      bodyBob = 4.5;
      bodyLeanX = -2;
      leftLegX -= 1;
      rightLegX += 1;
      frontArmExtend = 3;
      frontArmY = shoulderY + 2;
      backArmX = 2;
      backArmY = shoulderY + 3;
      break;
    }
    case 'SPECIAL': {
      const spType = config.specialMove.type;
      if (spType === 'BANANA_BUFF') {
        headTiltAngle = stateFrame > 8 && stateFrame < 22 ? -0.16 : 0;
        frontArmY = shoulderY - 3;
        frontArmExtend = 4;
      } else if (spType === 'PHONE_VIDEO') {
        bodyLeanX = stateFrame >= 17 ? 4.5 : 0;
        frontArmExtend = stateFrame >= 17 ? 13 : 6;
        frontArmY = shoulderY + 1;
      } else if (spType === 'MEDICINE_DOT' || spType === 'CARD_21_SILENCE') {
        bodyLeanX = stateFrame >= 12 ? 3.5 : -2;
        frontArmExtend = stateFrame >= 12 ? 12 : 5;
        frontArmY = shoulderY + 2;
      } else if (spType === 'VIBECODE_GLITCH') {
        bodyLeanX = 2;
        frontArmExtend = 6;
        frontArmY = shoulderY + 6;
        backArmX = 2;
        backArmY = shoulderY + 6;
      } else if (spType === 'PROJECTILE') {
        bodyLeanX = stateFrame >= 7 ? 4 : -3;
        frontArmExtend = stateFrame >= 7 ? 14 : -2;
        frontArmY = shoulderY + 4;
      } else if (spType === 'DASH_STRIKE') {
        bodyLeanX = 6;
        frontArmExtend = 17;
        frontArmY = shoulderY + 4;
        leftLegX -= 4;
        rightLegX -= 2;
      } else if (spType === 'AREA_SLAM') {
        bodyBob = stateFrame < 14 ? -3 : 4;
        frontArmY = stateFrame < 14 ? shoulderY - 7 : shoulderY + 14;
        backArmY = stateFrame < 14 ? shoulderY - 7 : shoulderY + 14;
        frontArmExtend = stateFrame >= 14 ? 8 : 2;
      } else {
        bodyLeanX = 2;
        frontArmY = shoulderY - 10;
        frontArmExtend = 6;
        leftLegY = -legH - 2;
        rightLegY = -legH - 6;
      }
      break;
    }
    case 'HITSTUN': {
      bodyLeanX = -4;
      headTiltAngle = -0.18;
      frontArmY = shoulderY + 3;
      backArmX -= 2;
      break;
    }
    case 'KO': {
      if (fighter.isGrounded && stateFrame > 14) {
        isKoFallen = true;
      } else {
        bodyLeanX = -5;
        headTiltAngle = -0.35;
      }
      break;
    }
  }

  if (isKoFallen) {
    drawOutlinedRect(ctx, -28, -12, 36, 11, outfit, outline);
    drawOutlinedRect(ctx, -12, -13, 20, 12, shirt, outline);
    drawOutlinedRect(ctx, -30, -11, 8, 9, shoes, outline);
    ctx.save();
    ctx.translate(-22, -17);
    ctx.rotate(-Math.PI / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(avatar.headCanvas, -16, -16, 32, 32);
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const a = animTick * 0.18 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-22 + Math.cos(a) * 11, -33 + Math.sin(a) * 3.5, 3, 3);
    }
    ctx.restore();
    return;
  }

  const legW = Math.max(6, Math.round(7.5 * wScale));
  const shoeW = legW + 2.5;

  // === BACK ARM ===
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY, 7, 13, isFlashing ? '#ffffff' : shirtDark, outline);
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY + 9, 7, 6, isFlashing ? '#ffffff' : accent, outline);

  // === LEGS & DISTINCT SHOES ===
  drawOutlinedRect(ctx, leftLegX, leftLegY, legW, legH - 3, isFlashing ? '#ffffff' : outfitDark, outline);
  drawOutlinedRect(ctx, leftLegX - 1, leftLegY + legH - 5, shoeW, 5, isFlashing ? '#ffffff' : shoes, outline);
  if (!isFlashing) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(leftLegX - 1, leftLegY + legH - 1.5, shoeW, 1.5); // Crisp white sneaker sole
  }

  if (kickExtend > 0) {
    drawOutlinedRect(ctx, 2, -legH - 10, kickExtend + 6, 8, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, kickExtend + 3, -legH - 11, 9, 9, isFlashing ? '#ffffff' : shoes, outline);
    ctx.fillStyle = accent;
    ctx.fillRect(kickExtend + 12, -legH - 9, 7, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(kickExtend + 13, -legH - 7, 5, 2);
  } else {
    drawOutlinedRect(ctx, rightLegX, rightLegY, legW, legH - 3, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, rightLegX, rightLegY + legH - 5, shoeW, 5, isFlashing ? '#ffffff' : shoes, outline);
    if (!isFlashing) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(rightLegX, rightLegY + legH - 1.5, shoeW, 1.5);
    }
  }

  // === TORSO (Scaled by fighter build + distinct palette stripes & collar) ===
  const torsoX = -Math.round(torsoW / 2) + bodyLeanX;
  const torsoY = shoulderY + bodyBob;
  drawOutlinedRect(ctx, torsoX, torsoY, torsoW, torsoH, isFlashing ? '#ffffff' : shirt, outline);
  if (!isFlashing) {
    ctx.fillStyle = shirtDark;
    ctx.fillRect(torsoX + 1, torsoY + 1, Math.max(4, torsoW * 0.24), torsoH - 2);
    ctx.fillStyle = shirtLight;
    ctx.fillRect(torsoX + torsoW - 5, torsoY + 1, 4, torsoH - 6);
    // Signature belt / waist sash in fighter's accent color
    ctx.fillStyle = accent;
    ctx.fillRect(torsoX + 1, torsoY + torsoH - 4.5, torsoW - 2, 3.2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(torsoX + torsoW / 2 - 2, torsoY + torsoH - 4.5, 4, 3.2);
    // Subtle collar V-accent at top of shirt
    ctx.fillStyle = accent;
    ctx.fillRect(torsoX + torsoW / 2 - 3, torsoY + 1, 6, 2);
  }

  // === NECK ===
  ctx.fillStyle = outline;
  ctx.fillRect(torsoX + torsoW / 2 - 4, torsoY - 3, 8, 4);
  ctx.fillStyle = isFlashing ? '#ffffff' : skin;
  ctx.fillRect(torsoX + torsoW / 2 - 3, torsoY - 2, 6, 3);

  // === DIGITIZED BIG HEAD (34x34 world units = 68x68 native px, ~42% of fighter height!) ===
  const headCenterX = bodyLeanX + 0.5;
  const headCenterY = torsoY - headSize * 0.46;
  ctx.save();
  ctx.translate(headCenterX, headCenterY);
  if (headTiltAngle !== 0) {
    ctx.rotate(headTiltAngle);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(avatar.headCanvas, -headSize / 2, -headSize / 2, headSize, headSize);
  if (isFlashing) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-headSize / 2, -headSize / 2, headSize, headSize);
  }
  ctx.restore();

  // === FRONT ARM & FIGHTING GLOVE ===
  if (state === 'BLOCK') {
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY, 7, 15, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY - 2, 8, 8, isFlashing ? '#ffffff' : accent, outline);

    // Block Fatigue Visual Shield: shrinks, shifts color cyan -> amber -> crimson, and cracks when low!
    const guardPct = Math.max(0.08, fighter.guardMeter / GUARD_MAX);
    const shieldColor =
      guardPct > 0.55 ? '#80edff' : guardPct > 0.25 ? '#ffb703' : animTick % 6 < 3 ? '#ff4d5a' : '#ff9f1c';
    const arcSpan = 0.45 + guardPct * 0.65;
    const shieldRadius = 15 + guardPct * 6;

    ctx.save();
    ctx.strokeStyle = shieldColor;
    ctx.lineWidth = 2.2 + guardPct * 1.4;
    ctx.beginPath();
    ctx.arc(4, shoulderY + 6, shieldRadius, -arcSpan, arcSpan);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(4, shoulderY + 6, shieldRadius - 1.8, -arcSpan * 0.85, arcSpan * 0.85);
    ctx.stroke();

    // Jagged fracture cracks when guard is getting fatigued (< 45%)
    if (guardPct < 0.45) {
      ctx.strokeStyle = '#0e111b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(4 + shieldRadius - 2, shoulderY + 2);
      ctx.lineTo(4 + shieldRadius - 6, shoulderY + 6);
      ctx.lineTo(4 + shieldRadius - 1, shoulderY + 10);
      ctx.stroke();
    }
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

  const topOfHeadY = ry + headCenterY - headSize / 2;

  // === GUARD BREAK DIZZY STARS OVER HEAD ===
  if (fighter.isGuardBroken) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = animTick * 0.22 + (i * Math.PI * 2) / 3;
      const sx = rx + Math.cos(a) * 14;
      const sy = topOfHeadY - 4 + Math.sin(a) * 4;
      ctx.fillStyle = i % 2 === 0 ? '#ff4d5a' : '#80edff';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
    }
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4d5a';
    ctx.fillText('BROKEN!', rx, topOfHeadY - 11);
    ctx.restore();
  }

  // === UPRIGHT OVER-HEAD STATUS OVERLAYS ===
  if (fighter.isSilenced) {
    const bob = Math.sin(animTick * 0.18) * 2.5;
    const cx = rx;
    const cy = topOfHeadY - 13 + bob;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(rx, ry - 36, 22 + Math.sin(animTick * 0.2) * 2, 38, 0, 0, Math.PI * 2);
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
    ctx.save();
    ctx.fillStyle = animTick % 6 < 3 ? '#38bdf8' : '#f472b6';
    ctx.fillRect(rx - 14, topOfHeadY - 5, 28, 2);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(rx - 8 + ((animTick * 3) % 10), topOfHeadY - 2, 12, 2);
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('ERR_LAG', rx, topOfHeadY - 10);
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
    const pillarW = stateFrame >= 18 ? 48 : 24 + stateFrame;
    const grad = ctx.createLinearGradient(0, 0, 0, -150);
    grad.addColorStop(0, 'rgba(255, 183, 3, 0.65)');
    grad.addColorStop(0.5, 'rgba(255, 230, 128, 0.35)');
    grad.addColorStop(1, 'rgba(255, 230, 128, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-pillarW / 2, -150, pillarW, 150);
  } else if (type === 'MEDICINE_DOT') {
    ctx.translate(0, -38);
    ctx.rotate(animTick * 0.08);
    ctx.strokeStyle = '#2ec4b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(168, 255, 120, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(46, 196, 182, 0.35)';
    ctx.fillRect(-4, -24, 8, 48);
    ctx.fillRect(-24, -4, 48, 8);
  } else if (type === 'CARD_21_SILENCE') {
    ctx.translate(0, -38);
    ctx.rotate(animTick * 0.06);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 209, 102, 0.32)' : 'rgba(255, 133, 179, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-6, -48);
      ctx.lineTo(6, -48);
      ctx.closePath();
      ctx.fill();
    }
  } else if (type === 'VIBECODE_GLITCH') {
    ctx.translate(0, -40);
    const pulse = 1 + Math.sin(animTick * 0.25) * 0.1;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.quadraticCurveTo(6, -6, 46, 0);
    ctx.quadraticCurveTo(6, 6, 0, 46);
    ctx.quadraticCurveTo(-6, 6, -46, 0);
    ctx.quadraticCurveTo(-6, -6, 0, -46);
    ctx.fill();
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(0, -36, 32, 0, Math.PI * 2);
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
    const bitesTaken = stateFrame < 9 ? 0 : stateFrame < 15 ? 1 : 2;
    const h = 16 - bitesTaken * 4.5;
    const bx = 13;
    const by = -55 + bitesTaken * 3;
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
    const px = stateFrame >= 17 ? 18 : 13;
    const py = -47;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(px - 1, py - 1, 11, 17);
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(px, py, 9, 15);
    ctx.fillStyle = stateFrame >= 17 ? '#ff3b4e' : '#38bdf8';
    ctx.fillRect(px + 1.5, py + 2, 6, 11);

    if (stateFrame < 17) {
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
      const beamLen = 212;
      const pulse = Math.sin(animTick * 0.9) * 3;
      ctx.save();
      const beamGrad = ctx.createLinearGradient(px + 8, py + 7, px + 8 + beamLen, py + 7);
      beamGrad.addColorStop(0, 'rgba(255, 59, 78, 0.95)');
      beamGrad.addColorStop(0.7, 'rgba(255, 183, 3, 0.85)');
      beamGrad.addColorStop(1, 'rgba(255, 59, 78, 0.15)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(px + 8, py - 14 - pulse, beamLen, 44 + pulse * 2);

      ctx.fillStyle = 'rgba(255, 224, 102, 0.9)';
      ctx.fillRect(px + 8, py - 6 - pulse * 0.5, beamLen - 6, 28 + pulse);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 8, py + 1, beamLen - 14, 14);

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
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(12, -46, 13, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(13, -45, 11, 14);
    ctx.fillStyle = '#2ec4b6';
    ctx.fillRect(15, -42, 7, 2);
    ctx.fillRect(15, -38, 7, 2);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(15, -34, 5, 2);
  } else if (type === 'CARD_21_SILENCE' && stateFrame < 24) {
    const cx = 14;
    const cy = -52;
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
    const lx = 9;
    const ly = -41;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(lx - 1, ly + 8, 19, 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(lx, ly + 9, 17, 3);
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(lx + 9, ly - 7, 13, 17);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx + 10, ly - 6, 11, 15);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(lx + 14.5, ly - 4, 2, 11);
    ctx.fillRect(lx + 11, ly + 0.5, 9, 2.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx + 14.5, ly + 0.5, 2, 2.5);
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
