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

export function renderAfterimages(ctx: CanvasRenderingContext2D, afterimages: Afterimage[]): void {
  for (const ghost of afterimages) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ghost.alpha * 0.55);
    ctx.translate(Math.round(ghost.x), Math.round(ghost.y));
    ctx.scale(ghost.facing, 1);
    ctx.fillStyle = ghost.color;
    ctx.fillRect(-10, -56, 20, 20);
    ctx.fillRect(-9, -35, 18, 19);
    ctx.fillRect(-8, -16, 7, 16);
    ctx.fillRect(2, -16, 7, 16);
    ctx.restore();
  }
}

/**
 * Renders an animated 8-bit pixel-art fighter body across all 9 FSM states,
 * dynamically compositing the fighter's crisp pixelated friend face, custom
 * special move props (brown banana, phone video beam, Rx clipboard, 21 card,
 * Gemini laptop), and active status effect overlays.
 */
export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  avatar: PixelatedAvatar
): void {
  const { x, y, facing, state, stateFrame, animTick, config } = fighter;
  const { shirt, outfit, accent } = config.palette;
  const shirtDark = darken(shirt, 0.76);
  const outfitDark = darken(outfit, 0.72);
  const skin = config.palette.skin ?? '#f1c29b';
  const outline = '#10121c';

  // Apply chaotic horizontal pixel jitter while under Gemini Vibecode Glitch!
  const glitchJitterX =
    fighter.isGlitched && animTick % 3 === 0 ? Math.round((Math.random() - 0.5) * 6) : 0;

  const rx = Math.round(x) + glitchJitterX;
  const ry = Math.round(y);

  // Ground shadow
  const heightAboveGround = Math.max(0, GROUND_Y - y);
  const shadowScale = Math.max(0.45, 1 - heightAboveGround / 140);
  const shadowW = Math.round(30 * shadowScale);
  ctx.fillStyle = 'rgba(8, 10, 20, 0.48)';
  ctx.fillRect(rx - Math.floor(shadowW / 2), GROUND_Y - 2, shadowW, 5);

  // Player indicator pip on boardwalk floor
  ctx.fillStyle = fighter.playerIndex === 0 ? '#ff4d5a' : '#00d9ff';
  ctx.fillRect(rx - 6, GROUND_Y + 2, 12, 2);

  ctx.save();
  ctx.translate(rx, ry);
  ctx.scale(facing, 1);

  const isFlashing = fighter.hitFlashFrames > 0 && fighter.hitFlashFrames % 2 === 0;

  // Active Banana Power-Up golden-brown aura around fighter
  if (fighter.hasBananaBuff) {
    ctx.fillStyle = animTick % 8 < 4 ? '#ffb703' : '#d99b26';
    ctx.globalAlpha = 0.25 + Math.sin(animTick * 0.4) * 0.1;
    ctx.fillRect(-17, -62, 34, 62);
    ctx.globalAlpha = 1;
  }

  // Special move activation aura
  if (state === 'SPECIAL') {
    ctx.fillStyle = config.specialMove.projectileColor;
    ctx.globalAlpha = 0.24 + Math.sin(animTick * 0.6) * 0.1;
    ctx.fillRect(-17, -62, 34, 62);
    ctx.globalAlpha = 1;
  }

  // RGB Glitch ghost echoes when glitched by Eitan's Gemini Vibecode
  if (fighter.isGlitched) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-13 - (animTick % 4), -54, 22, 12);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(-7 + (animTick % 5), -34, 22, 10);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-11 + ((animTick * 2) % 6) - 3, -18, 18, 8);
    ctx.restore();
  }

  if (fighter.invulnerableFrames > 0 && animTick % 2 === 0) {
    ctx.globalAlpha = 0.82;
  }

  // Animation offsets
  let bodyBob = 0;
  let bodyLeanX = 0;
  let headX = -12;
  let headY = -60;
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
      headY = -60 + bodyBob;
      frontArmY = -31 + bodyBob;
      backArmY = -30 + bodyBob;
      break;
    }
    case 'WALK': {
      const stride = Math.sin(animTick * 0.34);
      bodyBob = Math.abs(stride) > 0.55 ? -1 : 0;
      leftLegX = -7 + Math.round(stride * 5);
      rightLegX = 2 - Math.round(stride * 5);
      headY = -60 + bodyBob;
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
      headY = -62;
      frontArmY = -36;
      backArmY = -36;
      break;
    }
    case 'LIGHT_ATTACK': {
      const active = stateFrame >= 4 && stateFrame <= 9;
      bodyLeanX = active ? 3 : 1;
      headX = -12 + bodyLeanX;
      headY = -59;
      frontArmExtend = active ? 16 : 5;
      frontArmY = -34;
      backArmX = -12;
      break;
    }
    case 'HEAVY_ATTACK': {
      const windup = stateFrame < 8;
      const active = stateFrame >= 8 && stateFrame <= 15;
      bodyLeanX = windup ? -3 : active ? 4 : 1;
      headX = -12 + bodyLeanX;
      headY = -59;
      if (active) {
        kickExtend = 18;
        frontArmY = -35;
        backArmX = -13;
      }
      break;
    }
    case 'BLOCK': {
      bodyBob = 4;
      bodyLeanX = -2;
      headX = -13;
      headY = -55;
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
        headTiltAngle = stateFrame > 8 && stateFrame < 22 ? -0.14 : 0;
        frontArmY = -40;
        frontArmExtend = 4;
      } else if (spType === 'PHONE_VIDEO') {
        bodyLeanX = stateFrame >= 17 ? 4 : 0;
        headX = -12 + bodyLeanX;
        frontArmExtend = stateFrame >= 17 ? 12 : 6;
        frontArmY = -36;
      } else if (spType === 'MEDICINE_DOT' || spType === 'CARD_21_SILENCE') {
        bodyLeanX = stateFrame >= 12 ? 3 : -2;
        headX = -12 + bodyLeanX;
        frontArmExtend = stateFrame >= 12 ? 12 : 5;
        frontArmY = -35;
      } else if (spType === 'VIBECODE_GLITCH') {
        bodyLeanX = 2;
        headX = -10;
        headY = -58;
        frontArmExtend = 6;
        frontArmY = -31;
        backArmX = 2;
        backArmY = -31;
      } else if (spType === 'PROJECTILE') {
        bodyLeanX = stateFrame >= 7 ? 4 : -3;
        headX = -12 + bodyLeanX;
        frontArmExtend = stateFrame >= 7 ? 14 : -2;
        frontArmY = -33;
      } else if (spType === 'DASH_STRIKE') {
        bodyLeanX = 6;
        headX = -7;
        headY = -56;
        frontArmExtend = 17;
        frontArmY = -33;
        leftLegX = -12;
        rightLegX = 0;
      } else if (spType === 'AREA_SLAM') {
        bodyBob = stateFrame < 14 ? -3 : 4;
        headY = -60 + bodyBob;
        frontArmY = stateFrame < 14 ? -44 : -22;
        backArmY = stateFrame < 14 ? -44 : -22;
        frontArmExtend = stateFrame >= 14 ? 8 : 2;
      } else {
        bodyLeanX = 2;
        headX = -10;
        headY = -62;
        frontArmY = -48;
        frontArmExtend = 6;
        leftLegY = -18;
        rightLegY = -22;
      }
      break;
    }
    case 'HITSTUN': {
      bodyLeanX = -4;
      headX = -16;
      headY = -58;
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
        headX = -17;
        headY = -57;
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
    ctx.translate(-22, -13);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(avatar.headCanvas, -12, -12, 24, 24);
    ctx.restore();
    const starX = -22 + Math.round(Math.cos(animTick * 0.2) * 8);
    const starY = -24 + Math.round(Math.sin(animTick * 0.2) * 3);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(starX, starY, 3, 3);
    ctx.restore();
    return;
  }

  // === BACK ARM ===
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY, 7, 13, isFlashing ? '#ffffff' : shirtDark, outline);
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY + 9, 7, 6, isFlashing ? '#ffffff' : accent, outline);

  // === LEGS & BOOTS ===
  drawOutlinedRect(ctx, leftLegX, leftLegY, 7, 13, isFlashing ? '#ffffff' : outfitDark, outline);
  drawOutlinedRect(ctx, leftLegX - 1, leftLegY + 11, 9, 5, isFlashing ? '#ffffff' : accent, outline);

  if (kickExtend > 0) {
    drawOutlinedRect(ctx, 2, -26, kickExtend + 6, 8, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, kickExtend + 3, -27, 8, 9, isFlashing ? '#ffffff' : accent, outline);
    ctx.fillStyle = accent;
    ctx.fillRect(kickExtend + 11, -25, 6, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(kickExtend + 12, -23, 4, 2);
  } else {
    drawOutlinedRect(ctx, rightLegX, rightLegY, 7, 13, isFlashing ? '#ffffff' : outfit, outline);
    drawOutlinedRect(ctx, rightLegX, rightLegY + 11, 9, 5, isFlashing ? '#ffffff' : accent, outline);
  }

  // === TORSO ===
  const torsoX = -9 + bodyLeanX;
  const torsoY = -36 + bodyBob;
  drawOutlinedRect(ctx, torsoX, torsoY, 18, 21, isFlashing ? '#ffffff' : shirt, outline);
  if (!isFlashing) {
    ctx.fillStyle = shirtDark;
    ctx.fillRect(torsoX + 1, torsoY + 1, 4, 19);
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

  // === PIXELATED FRIEND HEAD (rendered at 24x24 for instant recognizability!) ===
  ctx.save();
  ctx.translate(headX + 12, headY + 12);
  if (headTiltAngle !== 0) {
    ctx.rotate(headTiltAngle);
  }
  ctx.drawImage(avatar.headCanvas, -12, -12, 24, 24);
  if (isFlashing) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(-12, -12, 24, 24);
  }
  ctx.restore();

  // === FRONT ARM & FIGHTING GLOVE ===
  if (state === 'BLOCK') {
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY, 7, 15, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY - 2, 8, 8, isFlashing ? '#ffffff' : accent, outline);
    ctx.fillStyle = 'rgba(128, 237, 255, 0.55)';
    ctx.fillRect(14, -46, 3, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(15, -44, 1, 28);
  } else if (state === 'SPECIAL' && config.specialMove.type === 'UPPERCUT_LAUNCH') {
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY, 7, 17, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY - 6, 9, 9, isFlashing ? '#ffffff' : accent, outline);
    ctx.fillStyle = config.specialMove.projectileColor;
    ctx.fillRect(2 + bodyLeanX, frontArmY - 12, 13, 6);
  } else if (frontArmExtend > 5) {
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY, frontArmExtend + 4, 7, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, frontArmExtend + 3 + bodyLeanX, frontArmY - 1, 9, 9, isFlashing ? '#ffffff' : accent, outline);
    if (state !== 'SPECIAL') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(frontArmExtend + 13 + bodyLeanX, frontArmY + 1, 5, 2);
      ctx.fillStyle = accent;
      ctx.fillRect(frontArmExtend + 12 + bodyLeanX, frontArmY + 4, 4, 2);
    }
  } else {
    drawOutlinedRect(ctx, 3 + bodyLeanX, frontArmY, 7, 11, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY + 5, 8, 7, isFlashing ? '#ffffff' : accent, outline);
  }

  // === BESPOKE 8-BIT SPECIAL MOVE PROPS ===
  if (state === 'SPECIAL') {
    renderSpecialProp(ctx, config.specialMove.type, stateFrame, animTick);
  }

  // === ACTIVE STATUS INDICATOR OVER HEAD (drawn upright, unflipped) ===
  ctx.restore();

  if (fighter.isSilenced) {
    // Spinning glowing "21" Card + red lock above silenced enemy's head!
    const bob = Math.round(Math.sin(animTick * 0.18) * 2);
    const cx = rx;
    const cy = ry - 74 + bob;
    ctx.fillStyle = '#10121c';
    ctx.fillRect(cx - 8, cy - 9, 16, 18);
    ctx.fillStyle = '#fffdf0';
    ctx.fillRect(cx - 7, cy - 8, 14, 16);
    ctx.fillStyle = '#f5b700';
    ctx.fillRect(cx - 7, cy - 8, 14, 2);
    ctx.fillRect(cx - 7, cy + 6, 14, 2);
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d62828';
    ctx.fillText('21', cx + 1, cy + 1);
  } else if (fighter.isGlitched) {
    // Glitchy "ERR" static bars above victim's head
    ctx.fillStyle = animTick % 6 < 3 ? '#38bdf8' : '#f472b6';
    ctx.fillRect(rx - 12, ry - 68, 24, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rx - 6 + ((animTick * 3) % 8), ry - 66, 8, 2);
  }
}

function renderSpecialProp(
  ctx: CanvasRenderingContext2D,
  type: string,
  stateFrame: number,
  animTick: number
): void {
  if (type === 'BANANA_BUFF' && stateFrame < 22) {
    // Peeled brown curved 8-bit banana shrinking as Haitin eats it!
    const bitesTaken = stateFrame < 10 ? 0 : stateFrame < 16 ? 1 : 2;
    const h = 14 - bitesTaken * 4;
    const bx = 9;
    const by = -49 + bitesTaken * 3;
    ctx.fillStyle = '#12121a';
    ctx.fillRect(bx - 1, by - 1, 8, h + 2);
    // Mushy peeled brown banana flesh (no peel!)
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(bx, by, 6, h);
    ctx.fillStyle = '#a8743c';
    ctx.fillRect(bx + 1, by + 1, 3, Math.max(2, h - 2));
    // Dark brown bruised spots
    ctx.fillStyle = '#4a2c12';
    ctx.fillRect(bx + 3, by + 2, 2, 2);
    if (h > 6) ctx.fillRect(bx + 1, by + 6, 2, 2);
  } else if (type === 'PHONE_VIDEO') {
    // Smartphone held in Nadav's hand
    const px = stateFrame >= 17 ? 17 : 12;
    const py = -44;
    ctx.fillStyle = '#10121c';
    ctx.fillRect(px - 1, py - 1, 10, 16);
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(px, py, 8, 14);
    ctx.fillStyle = stateFrame >= 17 ? '#ff3b4e' : '#38bdf8';
    ctx.fillRect(px + 1, py + 2, 6, 10);
    // Blinking REC dot while recording (frames 1..16)
    if (stateFrame < 17) {
      if (animTick % 6 < 3) {
        ctx.fillStyle = '#ff1e38';
        ctx.fillRect(px + 2, py + 3, 3, 3);
      }
      ctx.font = '5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff3b4e';
      ctx.fillText('REC', px + 4, py - 6);
    } else if (stateFrame <= 27) {
      // Blazing viral video projection beam shooting out of the phone screen!
      const beamLen = 205;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = '#ff3b4e';
      ctx.fillRect(px + 8, py - 10, beamLen, 36);
      ctx.fillStyle = '#ffb703';
      ctx.fillRect(px + 8, py - 4, beamLen, 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 8, py + 2, beamLen, 12);
      // Scanline viral play triangles inside the beam
      ctx.fillStyle = '#d62828';
      for (let bx = px + 24; bx < px + beamLen - 16; bx += 36) {
        const shift = (animTick * 4) % 36;
        ctx.fillRect(bx + shift - 12, py + 4, 8, 8);
      }
      ctx.restore();
    }
  } else if (type === 'MEDICINE_DOT' && stateFrame < 22) {
    // 8-bit prescription pad + glowing Rx pill
    ctx.fillStyle = '#10121c';
    ctx.fillRect(10, -42, 12, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(11, -41, 10, 12);
    ctx.fillStyle = '#2ec4b6';
    ctx.fillRect(13, -39, 6, 2);
    ctx.fillRect(13, -35, 6, 2);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(13, -32, 4, 2);
  } else if (type === 'CARD_21_SILENCE' && stateFrame < 24) {
    // Giant gleaming white & gold "21" Card held up by Filus!
    const cx = 13;
    const cy = -47;
    ctx.fillStyle = '#10121c';
    ctx.fillRect(cx - 1, cy - 1, 16, 22);
    ctx.fillStyle = '#fffdf0';
    ctx.fillRect(cx, cy, 14, 20);
    ctx.fillStyle = '#f5b700';
    ctx.fillRect(cx, cy, 14, 2);
    ctx.fillRect(cx, cy + 18, 14, 2);
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#10121c';
    ctx.fillText('21', cx + 7, cy + 11);
  } else if (type === 'VIBECODE_GLITCH') {
    // Open 8-bit laptop with glowing Gemini 4-point star on the screen!
    const lx = 8;
    const ly = -38;
    // Laptop base keyboard
    ctx.fillStyle = '#10121c';
    ctx.fillRect(lx - 1, ly + 8, 18, 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(lx, ly + 9, 16, 3);
    // Upright glowing laptop lid/screen
    ctx.fillStyle = '#10121c';
    ctx.fillRect(lx + 9, ly - 5, 11, 15);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx + 10, ly - 4, 9, 13);
    // Gemini 4-point star glowing on laptop screen!
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(lx + 14, ly - 2, 2, 9);
    ctx.fillRect(lx + 11, ly + 1, 8, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx + 14, ly + 1, 2, 3);
    // Rapid vibecoding code lines floating up
    if (animTick % 4 < 2) {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(lx + 4, ly - 9, 6, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(lx + 12, ly - 12, 8, 2);
    }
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
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
}
