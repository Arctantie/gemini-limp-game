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

/**
 * Renders translucent dash/uppercut afterimage silhouettes.
 */
export function renderAfterimages(ctx: CanvasRenderingContext2D, afterimages: Afterimage[]): void {
  for (const ghost of afterimages) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ghost.alpha * 0.55);
    ctx.translate(Math.round(ghost.x), Math.round(ghost.y));
    ctx.scale(ghost.facing, 1);
    ctx.fillStyle = ghost.color;
    // Retro fighter silhouette
    ctx.fillRect(-8, -50, 16, 16);
    ctx.fillRect(-9, -34, 18, 18);
    ctx.fillRect(-8, -16, 7, 16);
    ctx.fillRect(2, -16, 7, 16);
    ctx.restore();
  }
}

/**
 * Renders an animated 8-bit pixel-art fighter body across all 9 FSM states,
 * dynamically compositing the fighter's pixelated photo/procedural face
 * and flipping cleanly with facing direction.
 */
export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  avatar: PixelatedAvatar
): void {
  const { x, y, facing, state, stateFrame, animTick, config } = fighter;
  const { shirt, outfit, accent } = config.palette;
  const shirtDark = darken(shirt, 0.72);
  const outfitDark = darken(outfit, 0.72);
  const skin = config.palette.skin ?? '#f1c29b';
  const outline = '#10121c';

  const rx = Math.round(x);
  const ry = Math.round(y);

  // Ground shadow (scales down when airborne)
  const heightAboveGround = Math.max(0, GROUND_Y - y);
  const shadowScale = Math.max(0.45, 1 - heightAboveGround / 140);
  const shadowW = Math.round(30 * shadowScale);
  ctx.fillStyle = 'rgba(8, 10, 20, 0.48)';
  ctx.fillRect(rx - Math.floor(shadowW / 2), GROUND_Y - 2, shadowW, 5);

  // Subtle player floor indicator pip (P1 crimson / P2 cyan)
  ctx.fillStyle = fighter.playerIndex === 0 ? '#ff4d5a' : '#00d9ff';
  ctx.fillRect(rx - 6, GROUND_Y + 2, 12, 2);

  ctx.save();
  ctx.translate(rx, ry);
  ctx.scale(facing, 1);

  // Flash bright white during hit flash frames
  const isFlashing = fighter.hitFlashFrames > 0 && fighter.hitFlashFrames % 2 === 0;

  // Special move golden/colored pixel aura
  if (state === 'SPECIAL') {
    ctx.fillStyle = config.specialMove.projectileColor;
    ctx.globalAlpha = 0.28 + Math.sin(animTick * 0.6) * 0.12;
    ctx.fillRect(-16, -58, 32, 58);
    ctx.globalAlpha = 1;
  }

  // Invulnerability shimmer (e.g. during UPPERCUT_LAUNCH startup)
  if (fighter.invulnerableFrames > 0 && animTick % 2 === 0) {
    ctx.globalAlpha = 0.82;
  }

  // Compute animation offsets for each FSM state
  let bodyBob = 0;
  let bodyLeanX = 0;
  let headX = -10;
  let headY = -56;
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
      bodyBob = Math.floor(animTick / 16) % 2 === 0 ? 0 : 1;
      headY = -56 + bodyBob;
      frontArmY = -31 + bodyBob;
      backArmY = -30 + bodyBob;
      break;
    }
    case 'WALK': {
      const stride = Math.sin(animTick * 0.34);
      bodyBob = Math.abs(stride) > 0.55 ? -1 : 0;
      leftLegX = -7 + Math.round(stride * 5);
      rightLegX = 2 - Math.round(stride * 5);
      headY = -56 + bodyBob;
      frontArmY = -31 + Math.round(-stride * 2);
      backArmY = -30 + Math.round(stride * 2);
      break;
    }
    case 'JUMP': {
      bodyBob = -2;
      leftLegY = -19;
      rightLegY = -21;
      leftLegX = -9;
      rightLegX = 3;
      headY = -58;
      frontArmY = -36;
      backArmY = -36;
      break;
    }
    case 'LIGHT_ATTACK': {
      const active = stateFrame >= 4 && stateFrame <= 9;
      bodyLeanX = active ? 3 : 1;
      headX = -10 + bodyLeanX;
      headY = -55;
      frontArmExtend = active ? 16 : 5;
      frontArmY = -34;
      backArmX = -12;
      break;
    }
    case 'HEAVY_ATTACK': {
      const windup = stateFrame < 8;
      const active = stateFrame >= 8 && stateFrame <= 15;
      bodyLeanX = windup ? -3 : active ? 4 : 1;
      headX = -10 + bodyLeanX;
      headY = -55;
      if (active) {
        // High roundhouse power kick!
        kickExtend = 18;
        frontArmY = -35;
        backArmX = -13;
      } else {
        frontArmY = -31;
      }
      break;
    }
    case 'BLOCK': {
      bodyBob = 4;
      bodyLeanX = -2;
      headX = -11;
      headY = -51;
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
      if (spType === 'PROJECTILE') {
        bodyLeanX = stateFrame >= 7 ? 4 : -3;
        headX = -10 + bodyLeanX;
        headY = -55;
        frontArmExtend = stateFrame >= 7 ? 14 : -2;
        frontArmY = -33;
        backArmX = stateFrame >= 7 ? 5 : -12;
        backArmY = -32;
      } else if (spType === 'DASH_STRIKE') {
        bodyLeanX = 6;
        headX = -5;
        headY = -52;
        frontArmExtend = 17;
        frontArmY = -33;
        leftLegX = -12;
        rightLegX = 0;
      } else if (spType === 'AREA_SLAM') {
        bodyBob = stateFrame < 14 ? -3 : 4;
        headY = -56 + bodyBob;
        frontArmY = stateFrame < 14 ? -44 : -22;
        backArmY = stateFrame < 14 ? -44 : -22;
        frontArmExtend = stateFrame >= 14 ? 8 : 2;
      } else {
        // UPPERCUT_LAUNCH
        bodyLeanX = 2;
        headX = -8;
        headY = -58;
        frontArmY = -48;
        frontArmExtend = 6;
        leftLegY = -18;
        rightLegY = -22;
      }
      break;
    }
    case 'HITSTUN': {
      bodyLeanX = -4;
      headX = -14;
      headY = -54;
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
        headX = -15;
        headY = -53;
        headTiltAngle = -0.35;
      }
      break;
    }
  }

  if (isKoFallen) {
    // Fallen KO pose lying horizontally on the boardwalk
    drawOutlinedRect(ctx, -26, -12, 34, 11, outfit, outline);
    drawOutlinedRect(ctx, -12, -13, 18, 12, shirt, outline);
    drawOutlinedRect(ctx, -28, -11, 7, 9, accent, outline); // Boots
    ctx.save();
    ctx.translate(-22, -12);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(avatar.headCanvas, -10, -10, 20, 20);
    ctx.restore();
    // Classic 8-bit dizzy stars circling head
    const starX = -22 + Math.round(Math.cos(animTick * 0.2) * 8);
    const starY = -22 + Math.round(Math.sin(animTick * 0.2) * 3);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(starX, starY, 3, 3);
    ctx.fillRect(-44 - starX, starY + 2, 2, 2);
    ctx.restore();
    return;
  }

  // === BACK ARM ===
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY, 7, 13, isFlashing ? '#ffffff' : shirtDark, outline);
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY + 9, 7, 6, isFlashing ? '#ffffff' : accent, outline);

  // === LEGS & BOOTS ===
  // Back leg
  drawOutlinedRect(ctx, leftLegX, leftLegY, 7, 13, isFlashing ? '#ffffff' : outfitDark, outline);
  drawOutlinedRect(ctx, leftLegX - 1, leftLegY + 11, 9, 5, isFlashing ? '#ffffff' : accent, outline);

  // Front leg (or extended kick during HEAVY_ATTACK!)
  if (kickExtend > 0) {
    // Extended power kick
    drawOutlinedRect(ctx, 2, -26, kickExtend + 6, 8, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, kickExtend + 3, -27, 8, 9, isFlashing ? '#ffffff' : accent, outline);
    // Impact motion smear
    ctx.fillStyle = accent;
    ctx.fillRect(kickExtend + 11, -25, 6, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(kickExtend + 12, -23, 4, 2);
  } else {
    drawOutlinedRect(ctx, rightLegX, rightLegY, 7, 13, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, rightLegX, rightLegY + 11, 9, 5, isFlashing ? '#ffffff' : accent, outline);
  }

  // === TORSO (8-bit fighter gi / jersey) ===
  const torsoX = -9 + bodyLeanX;
  const torsoY = -36 + bodyBob;
  drawOutlinedRect(ctx, torsoX, torsoY, 18, 21, isFlashing ? '#ffffff' : shirt, outline);
  if (!isFlashing) {
    // Shading & arcade stripe detail
    ctx.fillStyle = shirtDark;
    ctx.fillRect(torsoX + 1, torsoY + 1, 4, 19);
    // Belt / waist sash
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

  // === PIXELATED FRIEND HEAD ===
  ctx.save();
  ctx.translate(headX + 10, headY + 10);
  if (headTiltAngle !== 0) {
    ctx.rotate(headTiltAngle);
  }
  ctx.drawImage(avatar.headCanvas, -10, -10, 20, 20);
  if (isFlashing) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(-10, -10, 20, 20);
  }
  ctx.restore();

  // === FRONT ARM & FIGHTING GLOVE ===
  if (state === 'BLOCK') {
    // Raised defensive guard arms + glowing 8-bit shield bar
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY, 7, 15, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY - 2, 8, 8, isFlashing ? '#ffffff' : accent, outline);
    ctx.fillStyle = 'rgba(128, 237, 255, 0.55)';
    ctx.fillRect(14, -46, 3, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(15, -44, 1, 28);
  } else if (state === 'SPECIAL' && config.specialMove.type === 'UPPERCUT_LAUNCH') {
    // Skyward rising uppercut fist!
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY, 7, 17, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY - 6, 9, 9, isFlashing ? '#ffffff' : accent, outline);
    ctx.fillStyle = config.specialMove.projectileColor;
    ctx.fillRect(2 + bodyLeanX, frontArmY - 12, 13, 6);
  } else if (frontArmExtend > 5) {
    // Extended punch / dash / blast arm
    drawOutlinedRect(
      ctx,
      4 + bodyLeanX,
      frontArmY,
      frontArmExtend + 4,
      7,
      isFlashing ? '#ffffff' : skin,
      outline
    );
    drawOutlinedRect(
      ctx,
      frontArmExtend + 3 + bodyLeanX,
      frontArmY - 1,
      9,
      9,
      isFlashing ? '#ffffff' : accent,
      outline
    );
    // Crisp punch motion lines
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(frontArmExtend + 13 + bodyLeanX, frontArmY + 1, 5, 2);
    ctx.fillStyle = accent;
    ctx.fillRect(frontArmExtend + 12 + bodyLeanX, frontArmY + 4, 4, 2);
  } else {
    // Guard stance arm
    drawOutlinedRect(ctx, 3 + bodyLeanX, frontArmY, 7, 11, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY + 5, 8, 7, isFlashing ? '#ffffff' : accent, outline);
  }

  ctx.restore();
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
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
}
