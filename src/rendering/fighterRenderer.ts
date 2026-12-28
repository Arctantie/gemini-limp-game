import { GUARD_MAX } from '../engine/constants';
import type { Fighter } from '../engine/fighter';
import { getSurfaceYBelow } from '../engine/platforms';
import type { Afterimage, LoadedFighterSprites, StagePlatform } from '../engine/types';

let flashScratchCanvas: HTMLCanvasElement | null = null;

function getWhiteTintedSprite(
  source: HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number
): HTMLCanvasElement {
  if (!flashScratchCanvas) {
    flashScratchCanvas = document.createElement('canvas');
  }
  const w = Math.max(1, Math.min(256, srcW));
  const h = Math.max(1, Math.min(256, srcH));
  if (flashScratchCanvas.width !== w || flashScratchCanvas.height !== h) {
    flashScratchCanvas.width = w;
    flashScratchCanvas.height = h;
  }
  const sctx = flashScratchCanvas.getContext('2d')!;
  sctx.clearRect(0, 0, w, h);
  sctx.globalCompositeOperation = 'source-over';
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(source, 0, 0, w, h);
  // Tint only opaque sprite pixels white, keeping PNG transparency 100% intact
  sctx.globalCompositeOperation = 'source-atop';
  sctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  sctx.fillRect(0, 0, w, h);
  sctx.globalCompositeOperation = 'source-over';
  return flashScratchCanvas;
}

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
 * Direct Transparent PNG Sprite Fighter Renderer supporting both:
 * - `spriteMode: "head"`     — renders the crisp transparent head PNG onto the animated 8-bit body
 * - `spriteMode: "fullbody"` — renders a single transparent full-body PNG with procedural arcade motion
 *
 * Respects `config.facing` ("right" | "left"), `spriteScale`, and `spriteOffset`
 * while keeping combat hitboxes/hurtboxes completely decoupled from raw PNG dimensions.
 */
export function drawPeeledBrownBanana(
  ctx: CanvasRenderingContext2D,
  bananaLen = 22,
  bitesTaken = 0
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Dark pixel outline
  ctx.strokeStyle = '#1b1008';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(9, 6 - bananaLen * 0.5, 2, 6 - bananaLen);
  ctx.stroke();

  // Base bruised brown flesh
  ctx.strokeStyle = '#7c4a1d';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(9, 6 - bananaLen * 0.5, 2, 6 - bananaLen);
  ctx.stroke();

  // Warm lighter brown ridge highlight
  ctx.strokeStyle = '#a96e35';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-1, 5);
  ctx.quadraticCurveTo(6.5, 5 - bananaLen * 0.5, 1, 5 - bananaLen + 1);
  ctx.stroke();

  // Jagged dark cracks / split lines across the brown banana
  ctx.strokeStyle = '#2d1607';
  ctx.lineWidth = 1.4;
  if (bananaLen >= 9) {
    ctx.beginPath();
    ctx.moveTo(2, 1);
    ctx.lineTo(6.5, -1);
    ctx.lineTo(4, -3);
    ctx.stroke();
  }
  if (bananaLen >= 15) {
    ctx.beginPath();
    ctx.moveTo(1.5, -5);
    ctx.lineTo(7, -7);
    ctx.lineTo(5, -9.5);
    ctx.stroke();
  }
  if (bananaLen >= 21) {
    ctx.beginPath();
    ctx.moveTo(1, -12);
    ctx.lineTo(5.5, -13.5);
    ctx.stroke();
  }

  // Bite-mark top edge (pale mashed banana cross-section when chomped)
  if (bitesTaken > 0) {
    ctx.fillStyle = '#d6b482';
    ctx.beginPath();
    ctx.ellipse(2, 6 - bananaLen, 4, 2.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b210e';
    ctx.fillRect(0, 5 - bananaLen, 1.5, 1.5);
    ctx.fillRect(2.5, 5 - bananaLen, 1.5, 1.5);
  }
}

export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  sprites: LoadedFighterSprites,
  platforms: readonly StagePlatform[] = [],
  showTeamRing = false
): void {
  // Victim hidden completely inside Peleg's Galactus Chomp state!
  if (fighter.isEatenByGalactus) {
    return;
  }

  const { x, y, facing, state, stateFrame, animTick, config } = fighter;
  const { accent } = config.palette;
  const hScale = config.build?.heightScale ?? 1.0;
  const wScale = config.build?.widthScale ?? 1.0;

  const glitchJitterX =
    (fighter.isGlitched && animTick % 3 === 0) || (fighter.isFrozen && animTick % 4 === 0)
      ? (Math.random() - 0.5) * 5
      : 0;

  const rx = x + glitchJitterX;
  const ry = y;

  // Dynamic shadow projected onto the highest walkable surface (platform top or main floor) below feet
  const surfaceY = getSurfaceYBelow(platforms, rx, ry);
  const heightAboveSurface = Math.max(0, surfaceY - ry);
  const shadowScale = Math.max(0.42, 1 - heightAboveSurface / 145);
  const gorillaShadowBoost = fighter.hasGorillaMode ? 1.38 : fighter.galactusScaleFrames > 0 ? 1.85 : 1;
  const shadowW = 34 * wScale * gorillaShadowBoost * shadowScale;
  ctx.fillStyle = 'rgba(6, 9, 18, 0.52)';
  ctx.beginPath();
  ctx.ellipse(rx, surfaceY, shadowW / 2, 3.4 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (showTeamRing) {
    const isTeamA = fighter.teamId === 'A';
    const ringStroke = isTeamA ? '#38bdf8' : '#ff4d5a';
    const ringFill = isTeamA ? 'rgba(37, 99, 235, 0.24)' : 'rgba(220, 38, 38, 0.24)';
    if (state !== 'KO') {
      ctx.save();
      ctx.fillStyle = ringFill;
      ctx.strokeStyle = ringStroke;
      ctx.lineWidth = fighter.playerIndex === 0 ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.ellipse(rx, surfaceY, shadowW / 2 + 4, 4.8 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = ringStroke;
    ctx.fillRect(rx - 8, surfaceY + 3, 16, 2);
  } else {
    // Player indicator pip on floor or platform lip
    ctx.fillStyle = fighter.playerIndex === 0 ? '#ff4d5a' : '#00d9ff';
    ctx.fillRect(rx - 7, surfaceY + 2, 14, 2);
  }

  ctx.save();
  if (showTeamRing && state === 'KO') {
    ctx.globalAlpha = 0.38;
  }
  ctx.translate(rx, ry);
  ctx.scale(facing, 1);

  if (fighter.galactusScaleFrames > 0) {
    // Peleg ("Galactus"): scales up into a giant with chunky chew bounce while chewing!
    const chewBounceY = fighter.galactusChewFrames > 0 ? Math.abs(Math.sin(animTick * 0.45)) * 4 : 0;
    const gScale = 1.82;
    ctx.translate(0, -chewBounceY);
    ctx.scale(gScale, gScale);
  }

  if (fighter.isFootBiteLifted) {
    // Victim held upside-down briefly while Amit Haimi bites their feet!
    ctx.translate(0, -28);
    ctx.rotate(Math.PI * 0.85);
    ctx.translate(0, 28);
  }

  if (fighter.isDanceLocked) {
    // Caspi ("Hamakpitz"): groovy rhythmic dancing sway & bounce!
    const sway = Math.sin(animTick * 0.35) * 3.5;
    const bounce = Math.abs(Math.sin(animTick * 0.35)) * 4;
    ctx.translate(sway, -bounce);
    ctx.rotate(Math.sin(animTick * 0.35) * 0.08);
  }

  if (fighter.isRidingScar) {
    // Oliver ("Hamecarfer"): riding his small blonde pixel dog "Scar"!
    const gallop = Math.abs(fighter.vx) > 0.3 ? Math.sin(animTick * 0.55) * 2.5 : Math.sin(animTick * 0.16) * 0.8;
    ctx.save();
    // Small blonde pixel dog ("Scar") right under Oliver's feet
    const legSwing = Math.abs(fighter.vx) > 0.3 ? Math.sin(animTick * 0.6) * 4 : 0;
    // Wagging tail
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-19, -15 + gallop * 0.4, 5, 3);
    // Blonde dog body
    drawOutlinedRect(ctx, -15, -15 + gallop * 0.4, 28, 10, '#f6c453', '#0e111b');
    // Blonde dog head, floppy ear, cute snout & dark nose
    drawOutlinedRect(ctx, 11, -21 + gallop * 0.4, 12, 11, '#fde68a', '#0e111b');
    ctx.fillStyle = '#d97706';
    ctx.fillRect(12, -19 + gallop * 0.4, 4, 6); // floppy ear
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(19, -18 + gallop * 0.4, 2, 2); // eye
    ctx.fillRect(22, -15 + gallop * 0.4, 3, 2.5); // nose
    // Animated running paws
    drawOutlinedRect(ctx, -12 + legSwing, -5, 4, 5, '#eab308', '#0e111b');
    drawOutlinedRect(ctx, 8 - legSwing, -5, 4, 5, '#eab308', '#0e111b');
    ctx.restore();
    // Lift Oliver neatly onto Scar's back
    ctx.translate(0, -13 + gallop * 0.5);
  }

  if (fighter.isInMogBattle) {
    // Wexler ("Mogger"): dramatic vertical spotlight beam & glowing jawline sparkles!
    ctx.save();
    const beamGrad = ctx.createLinearGradient(0, -140, 0, 0);
    beamGrad.addColorStop(0, fighter.mogBattleWinner ? 'rgba(103, 232, 249, 0.38)' : 'rgba(248, 250, 252, 0.18)');
    beamGrad.addColorStop(1, 'rgba(103, 232, 249, 0.04)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(-26, -140, 52, 140);
    if (fighter.mogBattleWinner) {
      // Sparkling chiseled jawline glint!
      const gl = (animTick % 12) < 6 ? 1 : 0.45;
      ctx.fillStyle = `rgba(255, 255, 255, ${gl})`;
      ctx.fillRect(10, -52, 6, 2);
      ctx.fillRect(12, -54, 2, 6);
    }
    ctx.restore();
  }

  if (fighter.motoPinnedFrames > 0) {
    // Lying flat horizontally on the floor with head anchored directly under Sagi's rear tire!
    const jitterY = animTick % 2 === 0 ? 1.2 : -0.8;
    ctx.translate(-46, -9 + jitterY);
    ctx.rotate(Math.PI / 2);
  }

  const isFlashing =
    (fighter.hitFlashFrames > 0 && fighter.hitFlashFrames % 2 === 0) ||
    (state === 'PARRY_FLASH' && stateFrame < 6);

  // === SPEED BOOST AURA ===
  if (fighter.hasSpeedBoost) {
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    for (let i = 0; i < 3; i++) {
      const sy = -14 - i * 18 + ((animTick * 2 + i * 7) % 6);
      ctx.fillRect(-26 - (animTick % 5), sy, 18, 2.5);
    }
    ctx.restore();
  }

  // === PARRY FLASH BRIGHT WHITE/YELLOW HALO ===
  if (state === 'PARRY_FLASH' || fighter.parryFlashFrames > 0) {
    ctx.save();
    const pr = 26 + stateFrame * 2.4;
    ctx.strokeStyle = stateFrame % 2 === 0 ? '#ffffff' : '#ffe680';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(4, -36, pr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 245, 157, 0.28)';
    ctx.beginPath();
    ctx.arc(4, -36, pr * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // === WIND-UP INVINCIBILITY FLASH / OUTLINE (Sagi, Pinto, Yanai specials) ===
  if (fighter.specialInvulnActive) {
    ctx.save();
    const blink = animTick % 6 < 3;
    ctx.strokeStyle = blink ? '#ffffff' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -34, 24, 38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = blink ? 'rgba(255, 255, 255, 0.2)' : 'rgba(56, 189, 248, 0.14)';
    ctx.fill();
    ctx.restore();
  }

  // === ACTIVE BANANA POWER-UP FLAME AURA ===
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

  // === SHAKED'S HULK GORILLA MODE RAGE AURA ===
  if (fighter.hasGorillaMode) {
    ctx.save();
    const pulse = Math.sin(animTick * 0.35) * 5;
    const auraGrad = ctx.createRadialGradient(0, -44, 6, 0, -44, 48 + pulse);
    auraGrad.addColorStop(0, 'rgba(74, 222, 128, 0.52)');
    auraGrad.addColorStop(0.55, 'rgba(34, 197, 94, 0.28)');
    auraGrad.addColorStop(1, 'rgba(34, 197, 94, 0)');
    ctx.fillStyle = auraGrad;
    ctx.fillRect(-52, -98, 104, 100);

    // Rising emerald Hulk power flames
    ctx.fillStyle = 'rgba(74, 222, 128, 0.48)';
    for (let i = -2; i <= 2; i++) {
      const fh = 22 + ((animTick * 2 + Math.abs(i) * 9) % 18);
      ctx.fillRect(i * 10 - 2.5, -18 - fh, 5, fh);
    }
    ctx.restore();
  }

  // === WAJCHBERG'S BLINDING PURE-WHITE CANADIAN GLOW ===
  if (fighter.hasWhiteGlow) {
    ctx.save();
    const glow = ctx.createRadialGradient(0, -38, 6, 0, -38, 54);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    glow.addColorStop(0.55, 'rgba(255, 255, 255, 0.55)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-56, -94, 112, 108);
    ctx.restore();
  }

  // === EVYATAR'S STINKY RAIN GREEN SMELL WAVES ===
  if (fighter.isStinky) {
    ctx.save();
    ctx.strokeStyle = 'rgba(132, 204, 22, 0.85)';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      const bx = i * 11;
      ctx.beginPath();
      for (let sy = 0; sy < 34; sy += 6) {
        const wx = bx + Math.sin(animTick * 0.22 + sy * 0.35 + i) * 3.5;
        const wy = -26 - sy - ((animTick * 0.6) % 10);
        if (sy === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // === ASAF'S PERMANENT UNIVERSITY 1.4X DAMAGE BUFF AURA ===
  if (fighter.universityBuff) {
    ctx.save();
    const uniGrad = ctx.createRadialGradient(0, -34, 4, 0, -34, 30);
    uniGrad.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
    uniGrad.addColorStop(0.6, 'rgba(168, 85, 247, 0.22)');
    uniGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = uniGrad;
    ctx.fillRect(-32, -68, 64, 68);
    ctx.restore();
  }

  // === BEHIND-BODY SPECIAL HOLOGRAMS ===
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

  // Branch cleanly between "fullbody" PNG mode and "head" PNG + 8-bit body mode
  const topOfHeadLocalY =
    config.spriteMode === 'fullbody'
      ? renderFullBodyMode(ctx, fighter, sprites, isFlashing || fighter.hasWhiteGlow, hScale, accent)
      : renderHeadBodyMode(ctx, fighter, sprites, isFlashing || fighter.hasWhiteGlow, hScale, wScale);

  // === OPPONENT DRINKING BEER MUG (DURING TOLED'S SPECIAL) ===
  if (fighter.beerDrinkFrames > 0) {
    const sip = Math.sin(animTick * 0.45) * 2.5;
    drawPixelBeerMug(ctx, 13, -44 + sip);
  }

  // === EXTRAVAGANT SPECIAL MOVE PROPS ===
  if (state === 'SPECIAL') {
    renderSpecialProp(ctx, fighter, stateFrame, animTick);
  }

  // === STOLLER'S 8-BIT DEBATE PODIUM IN FRONT OF EACH FIGHTER ===
  if (fighter.isInDebate) {
    ctx.save();
    // Wooden lectern body & slanted top
    drawOutlinedRect(ctx, 10, -34, 18, 34, '#78350f', '#0e111b');
    drawOutlinedRect(ctx, 7, -38, 24, 5, '#92400e', '#0e111b');
    // Campaign seal emblem on front of podium
    ctx.fillStyle = fighter.debateWinner ? '#facc15' : '#94a3b8';
    ctx.fillRect(15, -26, 8, 8);
    ctx.fillStyle = fighter.debateWinner ? '#dc2626' : '#334155';
    ctx.fillRect(17, -24, 4, 4);
    // Gooseneck microphone
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(13, -45, 2, 7);
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(11, -47, 5, 3);
    ctx.restore();
  }

  ctx.restore();

  const topOfHeadY = ry + topOfHeadLocalY;

  // === CASPI DANCE LOCK INDICATOR (MOVE ONLY, NO ATTACKS) ===
  if (fighter.isDanceLocked) {
    ctx.save();
    const dy = topOfHeadY - 16;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(rx - 32, dy - 7, 64, 12);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(rx - 31, dy - 6, 62, 10);
    ctx.font = 'bold 4.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.fillText('♪ DANCING ♪', rx, dy - 0.5);
    ctx.restore();
  }

  // === WEXLER MOG BATTLE & STOLLER DEBATE OVERHEAD LABELS ===
  if (fighter.isInMogBattle) {
    ctx.save();
    ctx.font = 'bold 5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText(fighter.mogBattleWinner ? 'MOGGING!' : 'MOGGED!', rx + 1, topOfHeadY - 11);
    ctx.fillStyle = fighter.mogBattleWinner ? '#67e8f9' : '#fca5a5';
    ctx.fillText(fighter.mogBattleWinner ? 'MOGGING!' : 'MOGGED!', rx, topOfHeadY - 12);
    ctx.restore();
  } else if (fighter.isInDebate) {
    ctx.save();
    ctx.font = 'bold 5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText(fighter.debateWinner ? 'VOTER LEAD' : 'DEBATING...', rx + 1, topOfHeadY - 11);
    ctx.fillStyle = fighter.debateWinner ? '#fde047' : '#cbd5e1';
    ctx.fillText(fighter.debateWinner ? 'VOTER LEAD' : 'DEBATING...', rx, topOfHeadY - 12);
    ctx.restore();
  }

  // === AMIT HAIMI FOOT BITE DEBUFF INDICATOR (SLOW + NO JUMP) ===
  if (fighter.hasFootDebuff) {
    ctx.save();
    const by = topOfHeadY - 16;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(rx - 30, by - 7, 60, 12);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(rx - 29, by - 6, 58, 10);
    // Tiny pixel crossed-out boot icon on left
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(rx - 26, by - 4, 4, 5);
    ctx.fillRect(rx - 26, by - 1, 7, 2.5);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx - 27, by - 5);
    ctx.lineTo(rx - 18, by + 2);
    ctx.stroke();
    ctx.font = 'bold 4.5px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('NO JUMP', rx - 15, by - 0.5);
    ctx.restore();
  }

  // === AMITAI DELAYED AI PROMPT BURST TIMER ("GENERATING AI...") ===
  if (fighter.aiPromptFrames > 0) {
    ctx.save();
    const ay = topOfHeadY - (fighter.hasFootDebuff ? 32 : 18);
    const total = 420;
    const progress = Math.max(0, Math.min(1, 1 - fighter.aiPromptFrames / total));
    const secs = (fighter.aiPromptFrames / 60).toFixed(1);
    const blink = fighter.aiPromptFrames < 90 && animTick % 6 < 3;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(rx - 38, ay - 9, 76, 15);
    ctx.fillStyle = blink ? '#701a75' : '#083344';
    ctx.fillRect(rx - 37, ay - 8, 74, 13);
    // Progress fill bar along bottom
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(rx - 35, ay + 1, 70, 3);
    ctx.fillStyle = blink ? '#f0abfc' : '#22d3ee';
    ctx.fillRect(rx - 35, ay + 1, Math.round(70 * progress), 3);
    ctx.font = 'bold 4px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = blink ? '#fde047' : '#a5f3fc';
    ctx.fillText(`AI GEN ${secs}s`, rx, ay - 3);
    ctx.restore();
  }

  // === TOLED BEER LURE / DRINK / DRILL & MATAN COASTER BADGES ===
  if (fighter.beerLureFrames > 0) {
    ctx.save();
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText('BEER?!', rx + 1, topOfHeadY - 11);
    ctx.fillStyle = '#fde047';
    ctx.fillText('BEER?!', rx, topOfHeadY - 12);
    ctx.restore();
  } else if (fighter.beerDrinkFrames > 0) {
    ctx.save();
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText('CHUGGING!', rx + 1, topOfHeadY - 11);
    ctx.fillStyle = '#fde047';
    ctx.fillText('CHUGGING!', rx, topOfHeadY - 12);
    ctx.restore();
  } else if (fighter.beerDrillFrames > 0) {
    ctx.save();
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText('DRILLED!', rx + 1, topOfHeadY - 11);
    ctx.fillStyle = '#fb923c';
    ctx.fillText('DRILLED!', rx, topOfHeadY - 12);
    ctx.restore();
  } else if (fighter.isCoasterTrapped) {
    ctx.save();
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText('WOOAAH!', rx + 1, topOfHeadY - 11);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('WOOAAH!', rx, topOfHeadY - 12);
    ctx.restore();
  } else if (fighter.isFleeing) {
    ctx.save();
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx, topOfHeadY - 6, 7 + Math.sin(animTick * 0.25) * 1.5, animTick * 0.2, animTick * 0.2 + Math.PI * 1.5);
    ctx.stroke();
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText('EW! RUN!', rx + 1, topOfHeadY - 15);
    ctx.fillStyle = '#bef264';
    ctx.fillText('EW! RUN!', rx, topOfHeadY - 16);
    ctx.restore();
  } else if (fighter.isBlinded) {
    ctx.save();
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText('BLINDED!', rx + 1, topOfHeadY - 11);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('BLINDED!', rx, topOfHeadY - 12);
    ctx.restore();
  }

  // === FROZEN (EPILEPSY ATTACK) ELECTRIC STATIC RING & OVERHEAD BADGE ===
  if (fighter.isFrozen) {
    ctx.save();
    ctx.strokeStyle = animTick % 12 < 6 ? '#e879f9' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(rx, ry - 34, 24 + Math.sin(animTick * 0.22) * 2.5, 40, 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const a = animTick * 0.16 + (i * Math.PI * 2) / 3;
      const sx = rx + Math.cos(a) * 16;
      const sy = topOfHeadY - 4 + Math.sin(a) * 4.5;
      ctx.fillStyle = i % 2 === 0 ? '#e879f9' : '#38bdf8';
      ctx.fillRect(sx - 2.5, sy - 2.5, 5, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
    }
    ctx.font = 'bold 6px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e111b';
    ctx.fillText('FROZEN!', rx + 1, topOfHeadY - 12);
    ctx.fillStyle = '#f5d0fe';
    ctx.fillText('FROZEN!', rx, topOfHeadY - 13);
    ctx.restore();
  }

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

/**
 * Renders a single transparent full-body PNG sprite with procedural arcade
 * animation (idle bob, walk bounce, jump stretch, punch/kick lunges & smears,
 * guard brace + fatigue shield, hitstun tilt + white tint, and KO drop).
 */
function renderFullBodyMode(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  sprites: LoadedFighterSprites,
  isFlashing: boolean,
  hScale: number,
  accent: string
): number {
  const { state, stateFrame, animTick, config } = fighter;
  const spriteScale = config.spriteScale ?? 1;
  const offsetX = config.spriteOffset?.x ?? 0;
  const offsetY = config.spriteOffset?.y ?? 0;
  // Mirror source sprite locally if the PNG naturally faces left
  const spriteMirror = config.facing === 'left' ? -1 : 1;

  // Target visual height stays consistent regardless of raw PNG dimensions (decoupled from hitboxes!)
  const aspect = sprites.spriteWidth / Math.max(1, sprites.spriteHeight);
  const drawH = 68 * hScale * spriteScale;
  const drawW = Math.min(82 * spriteScale, drawH * aspect);

  let tx = offsetX;
  let ty = offsetY;
  let rot = 0;
  let sx = 1;
  let sy = 1;
  let showLightSmear = false;
  let showHeavySmear = false;
  let isKoFallen = false;

  switch (state) {
    case 'IDLE': {
      const breath = Math.sin(animTick * 0.14);
      sy = 1 + breath * 0.025;
      sx = 1 - breath * 0.015;
      break;
    }
    case 'WALK': {
      const stride = Math.sin(animTick * 0.36);
      ty -= Math.abs(stride) * 4.5;
      rot = 0.08 + stride * 0.05;
      break;
    }
    case 'JUMP': {
      if (fighter.vy < -1.5) {
        sx = 0.92;
        sy = 1.1;
      } else {
        sx = 1.05;
        sy = 0.94;
      }
      rot = fighter.vx * 0.025;
      break;
    }
    case 'LIGHT_ATTACK':
    case 'COMBO_1': {
      const active = stateFrame >= 4 && stateFrame <= 9;
      tx += active ? 11 : 4;
      rot = active ? 0.15 : 0.05;
      sx = active ? 1.08 : 1;
      sy = active ? 0.96 : 1;
      showLightSmear = active;
      break;
    }
    case 'COMBO_2': {
      const active = stateFrame >= 4 && stateFrame <= 10;
      tx += active ? 14 : 5;
      ty += active ? -2 : 0;
      rot = active ? 0.2 : 0.06;
      sx = active ? 1.1 : 1;
      sy = active ? 0.95 : 1;
      showLightSmear = active;
      break;
    }
    case 'COMBO_3': {
      const windup = stateFrame < 6;
      const active = stateFrame >= 6 && stateFrame <= 13;
      tx += windup ? -5 : active ? 19 : 6;
      ty += active ? -4 : 0;
      rot = windup ? -0.14 : active ? 0.28 : 0.08;
      sx = active ? 1.16 : 1;
      sy = active ? 0.9 : 1;
      showHeavySmear = active;
      break;
    }
    case 'AIR_ATTACK': {
      const active = stateFrame >= 4 && stateFrame <= 12;
      tx += active ? 9 : 2;
      ty += active ? 3 : 0;
      rot = active ? 0.34 : 0.14;
      sx = active ? 1.12 : 1;
      sy = active ? 0.92 : 1;
      showLightSmear = active;
      break;
    }
    case 'HEAVY_ATTACK': {
      const windup = stateFrame < 8;
      const active = stateFrame >= 8 && stateFrame <= 15;
      tx += windup ? -6 : active ? 17 : 5;
      ty += active ? -3 : 0;
      rot = windup ? -0.15 : active ? 0.24 : 0.06;
      sx = active ? 1.14 : windup ? 0.94 : 1;
      sy = active ? 0.92 : 1;
      showHeavySmear = active;
      break;
    }
    case 'BLOCK': {
      tx -= 3;
      sy = 0.9;
      sx = 1.06;
      rot = -0.05;
      break;
    }
    case 'PARRY_FLASH': {
      tx += 5;
      sx = 1.1;
      sy = 1.04;
      rot = 0.12;
      break;
    }
    case 'THROW': {
      const active = stateFrame >= 3 && stateFrame <= 12;
      tx += active ? 14 : 4;
      rot = active ? 0.26 : 0.05;
      sx = active ? 1.12 : 1;
      break;
    }
    case 'THROWN': {
      tx -= 6;
      rot = -0.35 - stateFrame * 0.22;
      break;
    }
    case 'DASH': {
      tx += fighter.dashDir * fighter.facing * 8;
      rot = fighter.dashDir * fighter.facing * 0.28;
      sx = 1.18;
      sy = 0.88;
      break;
    }
    case 'SPECIAL': {
      const pulse = 1 + Math.sin(animTick * 0.4) * 0.04;
      sx = 1.04 * pulse;
      sy = 1.04 * pulse;
      tx += stateFrame >= 10 ? 5 : -2;
      break;
    }
    case 'HITSTUN': {
      tx -= 6;
      rot = -0.24;
      sx = 0.94;
      sy = 1.04;
      break;
    }
    case 'KO': {
      if (fighter.isGrounded && stateFrame > 14) {
        isKoFallen = true;
      } else {
        tx -= 8;
        rot = -0.45 - Math.min(0.6, stateFrame * 0.04);
      }
      break;
    }
  }

  const drawSrc = isFlashing
    ? getWhiteTintedSprite(sprites.spriteSource, sprites.spriteWidth, sprites.spriteHeight)
    : sprites.spriteSource;

  if (isKoFallen) {
    ctx.save();
    ctx.translate(-8 + offsetX, -10 + offsetY);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(spriteMirror, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(drawSrc, -drawW / 2, -drawH * 0.55, drawW, drawH);
    ctx.restore();

    for (let i = 0; i < 3; i++) {
      const a = animTick * 0.18 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-20 + Math.cos(a) * 11, -28 + Math.sin(a) * 3.5, 3, 3);
    }
    return -32;
  }

  // Draw bottom-anchored full-body PNG with crisp nearest-neighbor scaling
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(rot);
  ctx.scale(sx * spriteMirror, sy);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(drawSrc, -drawW / 2, -drawH, drawW, drawH);
  ctx.restore();

  // Crisp arcade hit-effect smears for Light & Heavy attacks in fullbody mode
  if (showLightSmear) {
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(drawW * 0.35 + 4, -drawH * 0.62, 16, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(drawW * 0.35 + 8, -drawH * 0.62 + 1, 14, 2);
  }
  if (showHeavySmear) {
    ctx.fillStyle = accent;
    ctx.fillRect(drawW * 0.35 + 4, -drawH * 0.52, 24, 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(drawW * 0.35 + 9, -drawH * 0.52 + 2, 20, 3);
  }

  // Block Fatigue shield arc in front of fullbody sprite
  if (state === 'BLOCK') {
    renderBlockShield(ctx, fighter, -drawH * 0.5, animTick);
  }

  return -drawH * sy + ty;
}

/**
 * Renders the animated 8-bit palette-colored fighter body with the custom
 * transparent pixel-art head PNG composited cleanly on top (`spriteMode: "head"`).
 */
function renderHeadBodyMode(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  sprites: LoadedFighterSprites,
  isFlashing: boolean,
  hScale: number,
  wScale: number
): number {
  const { state, stateFrame, animTick, config } = fighter;
  const isGorilla = fighter.hasGorillaMode;
  const effH = isGorilla ? hScale * 1.24 : hScale;
  const effW = isGorilla ? wScale * 1.54 : wScale;
  const shirt = isGorilla ? '#272a30' : config.palette.shirt;
  const outfit = isGorilla ? '#181a1f' : config.palette.outfit;
  const accent = isGorilla ? '#22c55e' : config.palette.accent;
  const shoes = isGorilla ? '#111318' : config.palette.shoes ?? accent;
  const shirtDark = isGorilla ? '#14161a' : darken(shirt, 0.74);
  const shirtLight = isGorilla ? '#64748b' : lighten(shirt, 1.15);
  const outfitDark = darken(outfit, 0.72);
  const skin = isGorilla ? '#2c3038' : config.palette.skin ?? '#f1c29b';
  const outline = '#0e111b';

  const spriteScale = (config.spriteScale ?? 1) * (isGorilla ? 1.12 : 1);
  const offsetX = config.spriteOffset?.x ?? 0;
  const offsetY = config.spriteOffset?.y ?? 0;
  const spriteMirror = config.facing === 'left' ? -1 : 1;

  const legH = Math.round(16 * effH);
  const torsoH = Math.round(22 * effH);
  const torsoW = Math.round(19 * effW);
  const shoulderY = -(legH + torsoH);

  // Preserve natural aspect ratio of the transparent head PNG
  const aspect = sprites.spriteWidth / Math.max(1, sprites.spriteHeight);
  const headH = 34 * spriteScale;
  const headW = Math.min(44 * spriteScale, headH * aspect);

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
    case 'LIGHT_ATTACK':
    case 'COMBO_1': {
      const active = stateFrame >= 4 && stateFrame <= 9;
      bodyLeanX = active ? 3.5 : 1;
      frontArmExtend = active ? 17 : 5;
      frontArmY = shoulderY + 3;
      backArmX -= 1;
      break;
    }
    case 'COMBO_2': {
      const active = stateFrame >= 4 && stateFrame <= 10;
      bodyLeanX = active ? 5 : 2;
      bodyBob = active ? -1 : 0;
      frontArmExtend = active ? 20 : 6;
      frontArmY = shoulderY + 1;
      backArmX -= 2;
      break;
    }
    case 'COMBO_3': {
      const windup = stateFrame < 6;
      const active = stateFrame >= 6 && stateFrame <= 13;
      bodyLeanX = windup ? -3 : active ? 6 : 2;
      if (active) {
        kickExtend = 22;
        frontArmExtend = 12;
        frontArmY = shoulderY - 2;
        backArmX -= 3;
      }
      break;
    }
    case 'AIR_ATTACK': {
      const active = stateFrame >= 4 && stateFrame <= 12;
      bodyBob = -2;
      bodyLeanX = active ? 4 : 1;
      leftLegY = -legH - 4;
      rightLegY = -legH - 2;
      if (active) {
        kickExtend = 18;
        frontArmExtend = 11;
        frontArmY = shoulderY + 2;
      }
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
    case 'PARRY_FLASH': {
      bodyBob = -1;
      bodyLeanX = 3;
      frontArmExtend = 12;
      frontArmY = shoulderY + 1;
      backArmX = 0;
      backArmY = shoulderY + 2;
      break;
    }
    case 'THROW': {
      const active = stateFrame >= 3 && stateFrame <= 12;
      bodyLeanX = active ? 5.5 : 1;
      frontArmExtend = active ? 18 : 6;
      frontArmY = shoulderY + 2;
      backArmX = active ? 6 : 0;
      backArmY = shoulderY + 4;
      break;
    }
    case 'THROWN': {
      bodyLeanX = -5;
      bodyBob = -3;
      headTiltAngle = -0.35 - stateFrame * 0.12;
      leftLegY = -legH - 5;
      rightLegY = -legH - 7;
      frontArmY = shoulderY - 6;
      backArmY = shoulderY - 5;
      break;
    }
    case 'DASH': {
      const forward = fighter.dashDir * fighter.facing;
      bodyBob = 4;
      bodyLeanX = forward * 6;
      headTiltAngle = forward * 0.14;
      leftLegX -= forward * 4;
      rightLegX += forward * 3;
      frontArmY = shoulderY + 5;
      backArmY = shoulderY + 5;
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

  const headDrawSource = isFlashing
    ? getWhiteTintedSprite(sprites.spriteSource, sprites.spriteWidth, sprites.spriteHeight)
    : sprites.spriteSource;

  if (isKoFallen) {
    drawOutlinedRect(ctx, -28, -12, 36, 11, outfit, outline);
    drawOutlinedRect(ctx, -12, -13, 20, 12, shirt, outline);
    drawOutlinedRect(ctx, -30, -11, 8, 9, shoes, outline);
    ctx.save();
    ctx.translate(-22, -17);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(spriteMirror, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(headDrawSource, -headW / 2, -headH / 2, headW, headH);
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const a = animTick * 0.18 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-22 + Math.cos(a) * 11, -33 + Math.sin(a) * 3.5, 3, 3);
    }
    return -35;
  }

  const legW = Math.max(6, Math.round(7.5 * wScale));
  const shoeW = legW + 2.5;

  // === BACK ARM ===
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY, 7, 13, isFlashing ? '#ffffff' : shirtDark, outline);
  drawOutlinedRect(ctx, backArmX + bodyLeanX, backArmY + 9, 7, 6, isFlashing ? '#ffffff' : accent, outline);

  // === LEGS & SHOES ===
  drawOutlinedRect(ctx, leftLegX, leftLegY, legW, legH - 3, isFlashing ? '#ffffff' : outfitDark, outline);
  drawOutlinedRect(ctx, leftLegX - 1, leftLegY + legH - 5, shoeW, 5, isFlashing ? '#ffffff' : shoes, outline);
  if (!isFlashing) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(leftLegX - 1, leftLegY + legH - 1.5, shoeW, 1.5);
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

  // === TORSO ===
  const torsoX = -Math.round(torsoW / 2) + bodyLeanX;
  const torsoY = shoulderY + bodyBob;
  drawOutlinedRect(ctx, torsoX, torsoY, torsoW, torsoH, isFlashing ? '#ffffff' : shirt, outline);
  if (!isFlashing) {
    ctx.fillStyle = shirtDark;
    ctx.fillRect(torsoX + 1, torsoY + 1, Math.max(4, torsoW * 0.24), torsoH - 2);
    ctx.fillStyle = shirtLight;
    ctx.fillRect(torsoX + torsoW - 5, torsoY + 1, 4, torsoH - 6);
    ctx.fillStyle = accent;
    ctx.fillRect(torsoX + 1, torsoY + torsoH - 4.5, torsoW - 2, 3.2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(torsoX + torsoW / 2 - 2, torsoY + torsoH - 4.5, 4, 3.2);
    ctx.fillStyle = accent;
    ctx.fillRect(torsoX + torsoW / 2 - 3, torsoY + 1, 6, 2);
  }

  // === NECK ===
  ctx.fillStyle = outline;
  ctx.fillRect(torsoX + torsoW / 2 - 4, torsoY - 3, 8, 4);
  ctx.fillStyle = isFlashing ? '#ffffff' : skin;
  ctx.fillRect(torsoX + torsoW / 2 - 3, torsoY - 2, 6, 3);

  // === CUSTOM TRANSPARENT PIXEL-ART HEAD PNG (zero runtime cropping/quantization!) ===
  const headCenterX = bodyLeanX + 0.5 + offsetX;
  const headCenterY = torsoY - headH * 0.46 + offsetY;
  ctx.save();
  ctx.translate(headCenterX, headCenterY);
  if (headTiltAngle !== 0) {
    ctx.rotate(headTiltAngle);
  }
  ctx.scale(spriteMirror, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(headDrawSource, -headW / 2, -headH / 2, headW, headH);
  ctx.restore();

  // === FRONT ARM & FIGHTING GLOVE ===
  if (state === 'BLOCK') {
    drawOutlinedRect(ctx, 4 + bodyLeanX, frontArmY, 7, 15, isFlashing ? '#ffffff' : skin, outline);
    drawOutlinedRect(ctx, 5 + bodyLeanX, frontArmY - 2, 8, 8, isFlashing ? '#ffffff' : accent, outline);
    renderBlockShield(ctx, fighter, shoulderY + 6, animTick);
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

  return headCenterY - headH / 2;
}

function renderBlockShield(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  centerY: number,
  animTick: number
): void {
  const guardPct = Math.max(0.08, fighter.guardMeter / GUARD_MAX);
  const shieldColor =
    guardPct > 0.55 ? '#80edff' : guardPct > 0.25 ? '#ffb703' : animTick % 6 < 3 ? '#ff4d5a' : '#ff9f1c';
  const arcSpan = 0.45 + guardPct * 0.65;
  const shieldRadius = 15 + guardPct * 6;

  ctx.save();
  ctx.strokeStyle = shieldColor;
  ctx.lineWidth = 2.2 + guardPct * 1.4;
  ctx.beginPath();
  ctx.arc(4, centerY, shieldRadius, -arcSpan, arcSpan);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(4, centerY, shieldRadius - 1.8, -arcSpan * 0.85, arcSpan * 0.85);
  ctx.stroke();

  if (guardPct < 0.45) {
    ctx.strokeStyle = '#0e111b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4 + shieldRadius - 2, centerY - 4);
    ctx.lineTo(4 + shieldRadius - 6, centerY);
    ctx.lineTo(4 + shieldRadius - 1, centerY + 4);
    ctx.stroke();
  }
  ctx.restore();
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

function drawPixelBeerMug(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  // Glass mug outline + golden beer + foamy white head + handle
  ctx.fillStyle = '#0e111b';
  ctx.fillRect(x - 1, y - 1, 12, 15);
  ctx.fillRect(x + 10, y + 2, 4, 8);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x, y + 3, 10, 10);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(x + 1, y + 4, 4, 8);
  // Foamy white beer top
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 1, y - 2, 12, 5);
  ctx.fillRect(x + 1, y - 4, 7, 3);
  // Handle cutout
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x + 11, y + 4, 2, 4);
  ctx.restore();
}

function renderSpecialProp(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  stateFrame: number,
  animTick: number
): void {
  const type = fighter.config.specialMove.type;
  if (type === 'BANANA_BUFF' && stateFrame < 26) {
    // 3 dramatic chomps bringing the peeled brown, cracked banana right to his mouth!
    const bitesTaken = stateFrame < 9 ? 0 : stateFrame < 17 ? 1 : 2;
    const chompBob = Math.sin(stateFrame * 0.95) * 2.5;
    const handX = 11 - (bitesTaken === 1 ? 2 : bitesTaken === 2 ? 3.5 : 0);
    const handY = -50 + chompBob - (stateFrame % 8 < 4 ? 2 : 0);

    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(-0.35 + chompBob * 0.03);

    // Subtle golden aura behind the banana
    ctx.fillStyle = 'rgba(255, 198, 70, 0.36)';
    ctx.beginPath();
    ctx.ellipse(2, -6, 11, 15, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Curved peeled brown banana (shortens with each bite taken!)
    const bananaLen = bitesTaken === 0 ? 22 : bitesTaken === 1 ? 15 : 9;
    drawPeeledBrownBanana(ctx, bananaLen, bitesTaken);

    // Hand gripping the bottom of the banana
    ctx.fillStyle = fighter.config.palette.skin ?? '#e8baa0';
    ctx.strokeStyle = '#0e111b';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-3.5, 3, 8, 6.5);
    ctx.strokeRect(-3.5, 3, 8, 6.5);
    ctx.restore();

    // Flying brown banana crumbs on each chomp
    if ((stateFrame >= 8 && stateFrame <= 12) || (stateFrame >= 16 && stateFrame <= 20) || (stateFrame >= 22 && stateFrame <= 25)) {
      ctx.fillStyle = '#8b5a2b';
      const p = stateFrame % 5;
      ctx.fillRect(8 + p * 2.2, -55 + p * 2, 2.5, 2.5);
      ctx.fillRect(14 + p * 1.5, -60 - p * 1.4, 2, 2);
      ctx.fillStyle = '#d6b482';
      ctx.fillRect(10 - p * 1.6, -52 + p * 1.8, 2, 2);
    }

    // Comic CHOMP! / MUNCH! / PEARL BUFF! pop text right above Haitin
    ctx.save();
    ctx.font = 'bold 6.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const label = bitesTaken === 0 ? 'CHOMP!' : bitesTaken === 1 ? 'MUNCH!' : 'PEARL BUFF!';
    ctx.fillStyle = '#0e111b';
    ctx.fillText(label, 6, -77);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(label, 5, -78);
    ctx.restore();
  } else if (type === 'PHONE_VIDEO') {
    const px = stateFrame >= 14 ? 17 : 13;
    const py = -47;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(px - 1, py - 1, 11, 17);
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(px, py, 9, 15);
    ctx.fillStyle = stateFrame >= 14 ? '#fef08a' : '#38bdf8';
    ctx.fillRect(px + 1.5, py + 2, 6, 11);

    if (stateFrame < 14) {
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
    } else if (stateFrame <= 24) {
      // Bright 8-bit 180-degree semi-circle phone flash burst facing forward!
      const t = (stateFrame - 14) / 10;
      const alpha = Math.max(0, 1 - t * 0.65);
      const radius = 38 + Math.min(1, t * 2.2) * 58;
      const ox = px + 6;
      const oy = py + 8;
      ctx.save();
      ctx.globalAlpha = alpha;
      const flashGrad = ctx.createRadialGradient(ox, oy, 4, ox, oy, radius);
      flashGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      flashGrad.addColorStop(0.45, 'rgba(254, 240, 138, 0.88)');
      flashGrad.addColorStop(0.8, 'rgba(255, 59, 78, 0.45)');
      flashGrad.addColorStop(1, 'rgba(255, 59, 78, 0)');
      ctx.fillStyle = flashGrad;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, radius, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fill();

      // Crisp 8-bit outer flash arc border & light fan rays
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ox, oy, radius * 0.92, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      for (let ray = -3; ray <= 3; ray++) {
        const ang = (ray * Math.PI) / 8;
        ctx.beginPath();
        ctx.moveTo(ox + Math.cos(ang) * 10, oy + Math.sin(ang) * 10);
        ctx.lineTo(ox + Math.cos(ang) * (radius * 0.95), oy + Math.sin(ang) * (radius * 0.95));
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

    if (stateFrame < 16) {
      // Brief charge glint before firing the thin laser beam
      const chargeR = Math.max(2, 11 - stateFrame * 0.55);
      ctx.strokeStyle = animTick % 4 < 2 ? '#7dd3fc' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx + 18, ly + 2, chargeR, 0, Math.PI * 2);
      ctx.stroke();
    } else if (stateFrame <= 154) {
      // Thin, far-reaching horizontal pixel laser beam spanning the arena (~2.2s active + 6f fade-out)!
      const fade = stateFrame > 148 ? Math.max(0, 1 - (stateFrame - 148) / 6) : 1;
      const beamLen = 640;
      const pulse = Math.sin(animTick * 1.1) * 1.2;
      ctx.save();
      ctx.globalAlpha = fade;
      // Outer cyan/purple pixel glow
      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.fillRect(lx + 18, ly - 5 - pulse, beamLen, 14 + pulse * 2);
      // Mid electric beam
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(lx + 18, ly - 2.5, beamLen, 9);
      // Blazing thin white core
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx + 18, ly, beamLen, 4);
      // Origin muzzle flash
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(lx + 15, ly - 6, 7, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx + 16, ly - 3, 5, 10);
      ctx.restore();
    }
  } else if (type === 'GUITAR_NOTES') {
    // Eilam's detailed 8-bit Rock Guitar held diagonally with glowing strummed strings!
    ctx.save();
    const strumKick = (stateFrame === 9 || stateFrame === 17 || stateFrame === 25) ? -0.14 : 0;
    ctx.translate(4, -30);
    ctx.rotate(-0.42 + strumKick);

    // Guitar wooden/sunburst body
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(-13, -8, 17, 15);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-12, -7, 15, 13);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(-10, -5, 11, 9);
    // Soundhole / pickguard
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-6, -3, 5, 5);
    // Fretboard neck & headstock
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(3, -3.5, 22, 6);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(4, -2.5, 20, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(22, -4, 6, 7);
    // Glowing strummed strings
    ctx.fillStyle = animTick % 4 < 2 ? '#fde047' : '#ffffff';
    ctx.fillRect(-8, -1.5, 30, 1);
    ctx.fillRect(-8, 0.5, 30, 1);
    ctx.restore();
  } else if (type === 'EPILEPSY_FREEZE' && stateFrame < 22) {
    // Shahar Mizrahi conjuring the neon-electric Freeze Pulse orb
    ctx.save();
    const r = 6 + Math.min(10, stateFrame * 0.8);
    ctx.strokeStyle = animTick % 6 < 3 ? '#e879f9' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(18, -34, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(15, -37, 6, 6);
    ctx.restore();
  } else if (type === 'GORILLA_MODE') {
    // Shaked Hulk-Gorilla transformation emerald energy pillar
    const pillarW = stateFrame >= 18 ? 58 : 26 + stateFrame * 1.4;
    const grad = ctx.createLinearGradient(0, 0, 0, -155);
    grad.addColorStop(0, 'rgba(34, 197, 94, 0.72)');
    grad.addColorStop(0.55, 'rgba(250, 204, 21, 0.35)');
    grad.addColorStop(1, 'rgba(34, 197, 94, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-pillarW / 2, -155, pillarW, 155);
  } else if (type === 'BILBO_CHARGE' && stateFrame < 20) {
    // Mantsour's golden whistle sound-rings calling Bilbo!
    ctx.save();
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(11, -46, 7, 4);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    const wR = 6 + (stateFrame % 10) * 2.2;
    ctx.beginPath();
    ctx.arc(19, -44, wR, -0.7, 0.7);
    ctx.stroke();
    ctx.restore();
  } else if (type === 'LIAN_AIRSTRIKE' && stateFrame <= 150) {
    // Tamir holding phone to ear calling Lian (~2.5s invincible wind-up) with floating hearts & retro callout!
    ctx.save();
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(10, -54, 8, 13);
    ctx.fillStyle = animTick % 12 < 6 ? '#38bdf8' : '#ff85b3';
    ctx.fillRect(11, -53, 6, 11);
    // Floating pixel hearts rising around phone
    const heartY1 = -66 - ((stateFrame * 0.7) % 16);
    const heartY2 = -60 - (((stateFrame + 8) * 0.7) % 16);
    ctx.fillStyle = '#ff4d8d';
    ctx.fillRect(15, heartY1, 4, 4);
    ctx.fillRect(19, heartY1, 4, 4);
    ctx.fillRect(16, heartY1 + 3, 6, 3);
    ctx.fillRect(18, heartY1 + 5, 2, 2);
    ctx.fillStyle = '#ff99c8';
    ctx.fillRect(-20, heartY2, 4, 4);
    ctx.fillRect(-16, heartY2, 4, 4);
    ctx.fillRect(-19, heartY2 + 3, 6, 3);
    // Compact retro "CALLING LIAN..." tag above Tamir
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(-34, -84, 68, 11);
    ctx.strokeStyle = '#ff4d8d';
    ctx.lineWidth = 1;
    ctx.strokeRect(-34, -84, 68, 11);
    ctx.font = 'bold 4.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffb3d1';
    ctx.fillText('CALLING LIAN', 0, -78.5);
    ctx.restore();
  } else if (type === 'WOLT_ABULAFYA_DELIVERY' && stateFrame < 22) {
    // Dolly flashing his cyan Wolt phone order!
    ctx.save();
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(11, -49, 10, 15);
    ctx.fillStyle = '#00c2e8';
    ctx.fillRect(12, -48, 8, 13);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, -44, 4, 5);
    ctx.restore();
  } else if (type === 'OREO_BOOMERANG' && stateFrame < 12) {
    // Eyal holding the oversized Oreo right before hurling it
    ctx.save();
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.arc(16, -38, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(16, -38, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (type === 'STINKY_RAIN') {
    // Evyatar conjuring a dark raincloud & wavy green stink fumes
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.fillRect(-18, -88, 36, 10);
    ctx.fillRect(-12, -94, 24, 7);
    ctx.fillStyle = '#38bdf8';
    for (let i = -12; i <= 12; i += 6) {
      ctx.fillRect(i, -76 + ((animTick * 2 + Math.abs(i)) % 12), 2, 5);
    }
    ctx.restore();
  } else if (type === 'CANADIAN_FLASHBANG') {
    // Wajchberg radiating blinding pure white Canadian radiance!
    ctx.save();
    const pillarW = stateFrame >= 16 ? 70 : 28 + stateFrame * 2.4;
    const grad = ctx.createLinearGradient(0, 0, 0, -165);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-pillarW / 2, -165, pillarW, 165);
    ctx.restore();
  } else if (type === 'FRC_AUTONOMOUS') {
    // Amir typing rapidly on his FRC Driver Station laptop!
    const lx = 9;
    const ly = -41;
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(lx - 1, ly + 8, 19, 5);
    ctx.fillStyle = '#475569';
    ctx.fillRect(lx, ly + 9, 17, 3);
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(lx + 9, ly - 7, 13, 17);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx + 10, ly - 6, 11, 15);
    // FRC telemetry bars on screen
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(lx + 11, ly - 4, 8, 2);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(lx + 11, ly, 6, 2);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(lx + 11, ly + 4, 9, 2);
  } else if (type === 'M16_BARRAGE') {
    // YONI'S M16 ASSAULT RIFLE (assembling frames 1..17, then nonstop muzzle-flashing fire for 3.0s!)
    ctx.save();
    const assembling = stateFrame < 18;
    const kick = !assembling && (stateFrame - 18) % 10 < 3 ? -3.5 : 0;
    const rx = 4 + kick;
    const ry = -37;
    if (assembling) {
      // Snapping receiver & barrel parts together rapidly!
      const gap = Math.max(0, 10 - stateFrame * 0.6);
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(rx - 4 - gap, ry - 1, 14, 7);
      ctx.fillRect(rx + 10 + gap, ry, 14, 5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(rx - 3 - gap, ry, 12, 5);
      ctx.fillRect(rx + 11 + gap, ry + 1, 12, 3);
    } else {
      // Full 8-bit M16 Assault Rifle: stock, carry handle, curved mag, handguard & long barrel
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(rx - 8, ry - 1, 34, 7); // main body
      ctx.fillRect(rx + 2, ry - 5, 10, 5); // M16 carry handle
      ctx.fillRect(rx + 8, ry + 5, 5, 8); // curved magazine
      ctx.fillRect(rx + 22, ry + 1, 10, 3); // barrel
      ctx.fillStyle = '#334155';
      ctx.fillRect(rx - 7, ry, 32, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(rx + 3, ry - 4, 8, 3);
      ctx.fillRect(rx + 9, ry + 5, 3, 7);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(rx + 22, ry + 1.5, 9, 2);
      // Blazing muzzle flash on every shot!
      if ((stateFrame - 18) % 10 < 3) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(rx + 31, ry - 4, 9, 12);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(rx + 32, ry - 2, 7, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(rx + 32, ry, 4, 4);
      }
    }
    ctx.restore();
  } else if (type === 'BEER_SCREWDRIVER') {
    // TOLED: foamy beer mug during LURE/DRINK -> spinning yellow/black power screwdriver during DRILL!
    if (fighter.beerSeqPhase === 'DRILL') {
      ctx.save();
      const vib = animTick % 2 === 0 ? 1.2 : -1.2;
      const dx = 10 + vib;
      const dy = -38;
      // Power screwdriver body (DeWalt-style yellow & black!)
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(dx - 2, dy - 3, 14, 9);
      ctx.fillRect(dx, dy + 5, 6, 8);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(dx - 1, dy - 2, 12, 7);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(dx + 1, dy + 5, 4, 7);
      // Spinning steel screwdriver bit drilling into opponent!
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(dx + 11, dy + 0.5, 13, 3);
      ctx.fillStyle = animTick % 4 < 2 ? '#ffffff' : '#fde047';
      ctx.fillRect(dx + 22, dy - 2, 5, 8);
      ctx.restore();
    } else {
      const toastBob = Math.sin(animTick * 0.4) * 2.5;
      drawPixelBeerMug(ctx, 13, -46 + toastBob);
    }
  } else if (type === 'ROLLER_COASTER') {
    // MATAN'S 8-BIT RED & GOLD ROLLER COASTER CART (expands to 2-seater when enemy is caught!)
    ctx.save();
    const cartW = fighter.coasterRidingWithEnemy ? 58 : 42;
    const startX = -19;
    const bounce = Math.sin(animTick * 0.7) * 1.2;

    // Steel coaster rail underneath wheels
    ctx.fillStyle = '#64748b';
    ctx.fillRect(startX - 8, -2, cartW + 16, 3);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(startX - 6, -2, cartW + 12, 1);

    // Cart body wrapping around Matan's lower half
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(startX - 1, -26 + bounce, cartW + 2, 22);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(startX, -25 + bounce, cartW, 20);
    // Racing gold & white stripe
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(startX, -15 + bounce, cartW, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(startX + 2, -23 + bounce, cartW - 4, 2);
    // Front aerodynamic nose bumper
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(startX + cartW, -20 + bounce, 7, 15);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(startX + cartW, -19 + bounce, 6, 13);
    // Safety lap bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(startX + 6, -29 + bounce, cartW - 10, 3);

    // Spinning steel coaster wheels
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(startX + 4, -6, 8, 6);
    ctx.fillRect(startX + cartW - 12, -6, 8, 6);
    ctx.fillStyle = animTick % 4 < 2 ? '#fbbf24' : '#e2e8f0';
    ctx.fillRect(startX + 6, -4, 4, 2);
    ctx.fillRect(startX + cartW - 10, -4, 4, 2);
    ctx.restore();
  } else if (type === 'KIPA_BASH') {
    // MICHA'S ENLARGED GLOWING KIPA ENERGY SHIELD!
    ctx.save();
    const sx = 17;
    const sy = -30;
    const pulse = Math.sin(animTick * 0.5) * 2;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 26);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.8)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 26, sy - 26, 52, 52);

    // Giant curved black Kipa dome oriented forward as a glowing shield!
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(sx - 6, sy, 18 + pulse * 0.4, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx - 6, sy, 19 + pulse * 0.4, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    // Bright white/blue decorative kipa rim pattern
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx - 6, sy, 14, -Math.PI / 2 + 0.2, Math.PI / 2 - 0.2);
    ctx.stroke();
    ctx.restore();
  } else if (type === 'SKIP_CLASS') {
    // ASAF'S 50/50 SKIP CLASS: Deadlock gaming laptop OR University notebook + scribbling pencil!
    if (fighter.skipClassBranch === 'DEADLOCK') {
      if (stateFrame < 120) {
        // Purple/cyan gaming laptop playing Deadlock!
        const lx = 9;
        const ly = -41;
        ctx.fillStyle = '#0e111b';
        ctx.fillRect(lx - 1, ly + 8, 19, 5);
        ctx.fillStyle = '#334155';
        ctx.fillRect(lx, ly + 9, 17, 3);
        ctx.fillStyle = '#0e111b';
        ctx.fillRect(lx + 9, ly - 7, 13, 17);
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(lx + 10, ly - 6, 11, 15);
        ctx.fillStyle = animTick % 6 < 3 ? '#a855f7' : '#38bdf8';
        ctx.fillRect(lx + 12, ly - 3, 7, 9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(lx + 14, ly, 3, 3);
      } else {
        // Deadlock glowing purple punch fist flare!
        ctx.fillStyle = 'rgba(168, 85, 247, 0.72)';
        ctx.beginPath();
        ctx.arc(20, -34, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(20, -34, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // University branch: white notebook paper + scribbling yellow pencil!
      const px = 11;
      const py = -44;
      const scribble = Math.sin(animTick * 0.7) * 3;
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(px - 1, py - 1, 15, 19);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(px, py, 13, 17);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px + 2, py + 3, 9, 1.5);
      ctx.fillRect(px + 2, py + 7, 8, 1.5);
      ctx.fillRect(px + 2, py + 11, 9, 1.5);
      // Scribbling yellow pencil
      ctx.fillStyle = '#0e111b';
      ctx.fillRect(px + 5 + scribble, py + 2, 4, 10);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px + 6 + scribble, py + 3, 2, 7);
    }
  } else if (type === 'HOMING_BOTTLE' && stateFrame < 14) {
    // YAHEL HOLDING HIS 18+ GREEN GLASS BEER BOTTLE RIGHT BEFORE THROWING!
    ctx.save();
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(12, -46, 10, 14);
    ctx.fillRect(14.5, -53, 5, 8);
    ctx.fillStyle = '#059669';
    ctx.fillRect(13, -45, 8, 12);
    ctx.fillRect(15.5, -52, 3, 8);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(15, -54, 4, 2);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(13.5, -42, 7, 5);
    ctx.restore();
  } else if (type === 'PROTEST_DRIVEBY' && stateFrame < 24) {
    // ZIV GUY SHOUTING INTO A PROTEST MEGAPHONE TO CALL HIS SQUAD!
    ctx.save();
    ctx.fillStyle = '#0e111b';
    ctx.fillRect(11, -46, 8, 7);
    ctx.fillRect(18, -50, 8, 15);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(12, -45, 6, 5);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(19, -49, 6, 13);
    // Soundwave arcs blasting from megaphone
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.8;
    const waveR = 6 + (stateFrame % 10) * 2.2;
    ctx.beginPath();
    ctx.arc(26, -42.5, waveR, -0.75, 0.75);
    ctx.stroke();
    ctx.restore();
  } else if (type === 'MOTORCYCLE_BURNOUT') {
    // SAGI'S 8-BIT MOTORCYCLE!
    ctx.save();
    const vib = stateFrame > 26 && fighter.motoBurnoutActive ? (animTick % 2 === 0 ? 1.2 : -1.2) : 0;
    ctx.translate(0, vib);
    // Chunky rear & front tires
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-24, -15, 16, 15);
    ctx.fillRect(10, -15, 16, 15);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-20, -11, 8, 7);
    ctx.fillRect(14, -11, 8, 7);
    if (fighter.motoBurnoutActive) {
      // Blazing spinning rear tire treads & hot friction glow directly on enemy's head!
      ctx.fillStyle = animTick % 2 === 0 ? '#f59e0b' : '#fde047';
      ctx.fillRect(-24 + (animTick % 3) * 4, -3, 6, 3);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
      ctx.fillRect(-25, -4, 18, 4);
    }
    // Chassis & amber/red racing fairing
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-14, -22, 30, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-12, -20, 26, 8);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(4, -26, 12, 8);
    // Handlebars & headlight
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(10, -34, 4, 10);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(16, -24, 5, 5);
    ctx.restore();
  } else if (type === 'INSOMNIA_TRASH_TALK' && stateFrame <= 28) {
    // YANAI'S SLEEPING "Zzz" BUBBLE DURING INVINCIBLE WIND-UP
    ctx.save();
    const bob = Math.sin(animTick * 0.25) * 3;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(8, -68 + bob, 26, 15);
    ctx.fillStyle = '#f3e8ff';
    ctx.fillRect(9, -67 + bob, 24, 13);
    ctx.font = 'bold 6px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#6b21a8';
    ctx.fillText('Zzz', 21, -60.5 + bob);
    ctx.restore();
  } else if (type === 'PAPA_LOUIE_PIZZA' && stateFrame < 20) {
    // TOMER LEVI: Retro phone held up while calling Papa Louie
    ctx.save();
    drawOutlinedRect(ctx, 10, -48, 8, 13, '#1e293b', '#0e111b');
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(11.5, -46, 5, 6);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(12.5, -39, 3, 2);
    ctx.restore();
  } else if (type === 'AI_PROMPT_BURST' && stateFrame < 18) {
    // AMITAI: Smartphone snapping a photo forward + camera flash burst at f=12
    ctx.save();
    drawOutlinedRect(ctx, 13, -44, 10, 14, '#0f172a', '#0e111b');
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(14.5, -42, 7, 9);
    if (stateFrame >= 11 && stateFrame <= 14) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(23, -38);
      ctx.lineTo(86, -64);
      ctx.lineTo(86, -12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (type === 'PING_PONG_SWARM_60' && stateFrame <= 22) {
    // BARDUGO: Crisp 8-bit red/wood ping-pong paddle swinging rapidly!
    ctx.save();
    const swingAngle = stateFrame < 10 ? -0.9 : Math.sin((stateFrame - 10) * 0.9) * 0.85;
    ctx.translate(12, -34);
    ctx.rotate(swingAngle);
    // Wooden handle
    drawOutlinedRect(ctx, -2, 4, 4, 10, '#b45309', '#0e111b');
    // Red rubber paddle head
    ctx.fillStyle = '#0e111b';
    ctx.beginPath();
    ctx.arc(0, -4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -4, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(-4, -8, 3, 2);
    ctx.restore();
  } else if (type === 'LATHE_SPEAR_THRUST') {
    if (fighter.latheWindupFrames > 0) {
      // SCOPE: Detailed 8-bit industrial lathe machine spinning a steel rod during invincible wind-up!
      ctx.save();
      // Heavy cast-iron lathe legs & bed
      drawOutlinedRect(ctx, 12, -16, 42, 6, '#475569', '#0e111b');
      drawOutlinedRect(ctx, 14, -10, 6, 10, '#334155', '#0e111b');
      drawOutlinedRect(ctx, 46, -10, 6, 10, '#334155', '#0e111b');
      // Headstock & motor housing
      drawOutlinedRect(ctx, 12, -30, 12, 14, '#1e293b', '#0e111b');
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(14, -27, 3, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(18, -27, 3, 3);
      // Spinning chuck & steel rod workpiece
      const spinShift = animTick % 2 === 0 ? 0 : 1;
      drawOutlinedRect(ctx, 24, -27, 5, 8, '#94a3b8', '#0e111b');
      drawOutlinedRect(ctx, 29, -25 + spinShift * 0.4, 18, 4, '#e2e8f0', '#0e111b');
      // Tailstock
      drawOutlinedRect(ctx, 47, -28, 7, 12, '#64748b', '#0e111b');
      // Glowing machining sparks at the cutting tool
      if (animTick % 3 === 0) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(36, -29, 3, 3);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(39, -32, 2, 2);
        ctx.fillRect(33, -31, 2, 2);
      }
      ctx.restore();
    } else if (fighter.latheThrustFrames > 0) {
      // SCOPE: Very long (~285px), sharp machined metal rod thrusting horizontally!
      ctx.save();
      const extend = Math.min(1, (26 - fighter.latheThrustFrames + 4) / 6);
      const rodLen = Math.round(285 * extend);
      // Machined silver shaft
      drawOutlinedRect(ctx, 8, -35, rodLen - 16, 7, '#cbd5e1', '#0e111b');
      // Top specular steel highlight
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, -34, Math.max(0, rodLen - 20), 2);
      // Sharp tapered spear tip
      ctx.fillStyle = '#0e111b';
      ctx.beginPath();
      ctx.moveTo(8 + rodLen - 16, -37);
      ctx.lineTo(8 + rodLen + 2, -31.5);
      ctx.lineTo(8 + rodLen - 16, -26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(8 + rodLen - 15, -35.5);
      ctx.lineTo(8 + rodLen - 1, -31.5);
      ctx.lineTo(8 + rodLen - 15, -27.5);
      ctx.closePath();
      ctx.fill();
      // Crisp thrust speed streaks
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.fillRect(24, -40, Math.round(rodLen * 0.65), 2);
      ctx.fillRect(36, -24, Math.round(rodLen * 0.55), 2);
      ctx.restore();
    }
  } else if (type === 'YOGA_DRAGON_BEAM' && stateFrame < 22) {
    // VIENTE ("The Bullet"): Serene glowing lotus yoga aura during dragon wind-up!
    ctx.save();
    const r = 18 + Math.sin(animTick * 0.35) * 4;
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -34, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -34, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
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
