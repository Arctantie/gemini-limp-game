import { CPU_DIFFICULTY_PRESETS } from '../engine/ai';
import {
  FIXED_FPS,
  GUARD_MAX,
  ROUNDS_TO_WIN,
  SPECIAL_METER_COST,
  SPECIAL_METER_MAX,
  VIEW_WIDTH as STAGE_WIDTH,
} from '../engine/constants';
import type { Fighter } from '../engine/fighter';
import type { MatchEngine } from '../engine/match';
import type { LoadedFighterSprites } from '../engine/types';
import { drawCanvasLevelBadge } from '../progression/badges';
import { drawSpriteContain } from './spriteLoader';

/**
 * Renders the crisp arcade HUD directly on the canvas:
 * transparent pixel-art portraits, health bars with trailing damage, full-bar
 * super meters, Block Fatigue guard bars, active status/buff pills, round pips,
 * 99s timer, combo counters, special callout banner, and round announcements.
 */
export function renderHud(
  ctx: CanvasRenderingContext2D,
  match: MatchEngine,
  sprites: LoadedFighterSprites[],
  frameTick: number
): void {
  const is2v2 = match.is2v2 && match.fighters.length >= 4;

  ctx.fillStyle = 'rgba(10, 14, 28, 0.80)';
  ctx.fillRect(0, 0, STAGE_WIDTH, 52);
  ctx.fillStyle = '#253252';
  ctx.fillRect(0, 52, STAGE_WIDTH, 1);

  if (is2v2) {
    drawTeam2v2Hud(ctx, match, sprites, frameTick);
  } else {
    const [p1, p2] = match.fighters;
    const cpuTag =
      match.mode === 'CPU' ? CPU_DIFFICULTY_PRESETS[match.ai.getDifficulty()].hudTag : undefined;

    drawPlayerHud(ctx, p1, sprites[0], match.roundWins[0], false, frameTick);
    drawPlayerHud(ctx, p2, sprites[1], match.roundWins[1], true, frameTick, cpuTag);
  }

  // Center timer box
  const timerBoxW = 42;
  const timerBoxX = Math.floor(STAGE_WIDTH / 2 - timerBoxW / 2);
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(timerBoxX, 4, timerBoxW, 26);
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = 2;
  ctx.strokeRect(timerBoxX + 1, 5, timerBoxW - 2, 24);

  const timeStr = String(Math.max(0, Math.min(99, match.timerSeconds))).padStart(2, '0');
  ctx.font = 'bold 14px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#12121a';
  ctx.fillText(timeStr, STAGE_WIDTH / 2 + 1, 19);
  ctx.fillStyle = match.timerSeconds <= 15 && frameTick % 16 < 8 ? '#ff4d5a' : '#ffe680';
  ctx.fillText(timeStr, STAGE_WIDTH / 2, 18);

  if (is2v2) {
    // Compact Team A (Blue) & Team B (Red) round win pips right beneath timer
    for (let r = 0; r < ROUNDS_TO_WIN; r++) {
      const ax = STAGE_WIDTH / 2 - 18 + r * 7;
      ctx.fillStyle = r < match.roundWins[0] ? '#38bdf8' : '#1e293b';
      ctx.fillRect(ax, 33, 5, 5);
      const bx = STAGE_WIDTH / 2 + 6 + r * 7;
      ctx.fillStyle = r < match.roundWins[1] ? '#ff4d5a' : '#1e293b';
      ctx.fillRect(bx, 33, 5, 5);
    }
    ctx.font = '5.5px "Press Start 2P", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`RND ${match.roundNumber}`, STAGE_WIDTH / 2, 46);
  } else {
    ctx.font = '6px "Press Start 2P", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`RND ${match.roundNumber}`, STAGE_WIDTH / 2, 44);
  }

  // Active status/buff chips beneath top bar
  if (is2v2) {
    const leadA = match.fighters[0].state !== 'KO' ? match.fighters[0] : match.fighters[1];
    const leadB = match.fighters[2].state !== 'KO' ? match.fighters[2] : match.fighters[3];
    drawStatusPills(ctx, leadA, 10, 56, false);
    drawStatusPills(ctx, leadB, STAGE_WIDTH - 10, 56, true);
    const maxComboA = Math.max(match.fighters[0].comboCount, match.fighters[1].comboCount);
    const maxComboB = Math.max(match.fighters[2].comboCount, match.fighters[3].comboCount);
    if (maxComboA >= 2) drawComboBadge(ctx, 14, 72, maxComboA, '#38bdf8', 'left');
    if (maxComboB >= 2) drawComboBadge(ctx, STAGE_WIDTH - 14, 72, maxComboB, '#ff4d5a', 'right');
  } else {
    const [p1, p2] = match.fighters;
    drawStatusPills(ctx, p1, 10, 56, false);
    drawStatusPills(ctx, p2, STAGE_WIDTH - 10, 56, true);
    if (p1.comboCount >= 2) {
      drawComboBadge(ctx, 14, 72, p1.comboCount, '#ffb703', 'left');
    }
    if (p2.comboCount >= 2) {
      drawComboBadge(ctx, STAGE_WIDTH - 14, 72, p2.comboCount, '#00e5ff', 'right');
    }
  }

  // Sudden Death Warning Banner (top-center below timer!)
  if (match.suddenDeathActive && match.phase === 'FIGHTING') {
    const flash = frameTick % 12 < 6;
    const bw = 204;
    const bx = Math.floor(STAGE_WIDTH / 2 - bw / 2);
    const by = 54;
    ctx.fillStyle = flash ? 'rgba(185, 28, 28, 0.94)' : 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(bx, by, bw, 13);
    ctx.strokeStyle = flash ? '#fde047' : '#ff4d5a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, 13);
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = flash ? '#ffffff' : '#ff4d5a';
    ctx.fillText('SUDDEN DEATH • NO BLOCK!', STAGE_WIDTH / 2, by + 7);
  }

  // Special Move Arcade Callout Banner
  if (match.callout) {
    const c = match.callout;
    const progress = 1 - c.framesRemaining / c.totalFrames;
    const slideOffset = progress < 0.14 ? (1 - progress / 0.14) * 60 : 0;
    const bannerY = match.suddenDeathActive ? 72 : 66;
    const bannerW = 264;
    const isLeftSide = c.teamId ? c.teamId === 'A' : c.playerIndex === 0;
    const bannerX = Math.floor(STAGE_WIDTH / 2 - bannerW / 2 + (isLeftSide ? -slideOffset : slideOffset));

    ctx.fillStyle = 'rgba(10, 14, 28, 0.94)';
    ctx.fillRect(bannerX, bannerY, bannerW, 26);
    ctx.fillStyle = c.color;
    ctx.fillRect(bannerX, bannerY, bannerW, 2);
    ctx.fillRect(bannerX, bannerY + 24, bannerW, 2);
    ctx.fillRect(bannerX, bannerY, 4, 26);
    ctx.fillRect(bannerX + bannerW - 4, bannerY, 4, 26);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '6px "Press Start 2P", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${c.fighterName} SPECIAL!`, bannerX + bannerW / 2, bannerY + 8);

    ctx.font = 'bold 9px "Press Start 2P", monospace';
    ctx.fillStyle = '#0d101c';
    ctx.fillText(`* ${c.moveName} *`, bannerX + bannerW / 2 + 1, bannerY + 19);
    ctx.fillStyle = c.color;
    ctx.fillText(`* ${c.moveName} *`, bannerX + bannerW / 2, bannerY + 18);
  }

  // Pre-Match Rival Intro Dialogue Box (1-2 line retro banter, skippable)
  if (match.phase === 'RIVAL_INTRO' && match.rivalIntro) {
    drawRivalIntroBox(ctx, match, sprites, frameTick);
  } else if (match.phase === 'ROUND_INTRO') {
    const isFight = match.phaseFrames >= 60;
    const title = isFight ? 'FIGHT!' : `ROUND ${match.roundNumber}`;
    const sub = isFight ? (is2v2 ? '2V2 TEAM BRAWL!' : 'SHOWDOWN TIME') : 'GET READY!';
    drawCenterAnnouncement(ctx, title, sub, isFight ? '#ffb703' : '#ffffff');
  } else if (match.phase === 'ROUND_OVER') {
    const headline =
      match.roundEndReason === 'KO'
        ? 'K.O.!'
        : match.roundEndReason === 'TIME'
          ? 'TIME OVER!'
          : 'DOUBLE K.O.!';
    const sub =
      match.lastRoundWinner !== null
        ? is2v2
          ? `${match.lastRoundWinner === 0 ? 'TEAM A (BLUE)' : 'TEAM B (RED)'} TAKES THE ROUND`
          : `${match.fighters[match.lastRoundWinner].config.name} TAKES THE ROUND`
        : 'ROUND DRAW';
    drawCenterAnnouncement(
      ctx,
      headline,
      sub,
      is2v2 ? (match.lastRoundWinner === 0 ? '#38bdf8' : '#ff4d5a') : '#ff4d5a'
    );
  }
}

function drawTeam2v2Hud(
  ctx: CanvasRenderingContext2D,
  match: MatchEngine,
  sprites: LoadedFighterSprites[],
  frameTick: number
): void {
  // Team A (Blue) stacked on Top-Left, Team B (Red) stacked on Top-Right
  const drawCompactRow = (
    fighter: Fighter,
    sp: LoadedFighterSprites,
    rowIndex: 0 | 1,
    isRight: boolean,
    slotTag: string
  ) => {
    const rowY = rowIndex === 0 ? 3 : 27;
    const portraitSize = 20;
    const barW = 178;
    const hpH = 7;
    const spH = 3;
    const isKo = fighter.state === 'KO';
    const teamColor = isRight ? '#ff4d5a' : '#38bdf8';

    const portraitX = isRight ? STAGE_WIDTH - 6 - portraitSize : 6;
    const barX = isRight ? portraitX - 5 - barW : portraitX + portraitSize + 5;

    ctx.save();
    if (isKo) ctx.globalAlpha = 0.52;

    // Small face-only portrait icon with team color border
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(portraitX - 1, rowY - 1, portraitSize + 2, portraitSize + 2);
    ctx.strokeStyle = isKo ? '#475569' : teamColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(portraitX - 0.5, rowY - 0.5, portraitSize + 1, portraitSize + 1);
    ctx.imageSmoothingEnabled = false;
    drawSpriteContain(
      ctx,
      sp.portraitSource,
      sp.portraitWidth,
      sp.portraitHeight,
      portraitX + 1,
      rowY + 1,
      portraitSize - 2,
      portraitSize - 2
    );

    if (isKo) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(portraitX, rowY, portraitSize, portraitSize);
      ctx.font = 'bold 5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff4d5a';
      ctx.fillText('KO', portraitX + portraitSize / 2, rowY + portraitSize / 2 + 0.5);
    }

    // Name + slot tag (top 6px of row)
    ctx.font = 'bold 5.2px "Press Start 2P", monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = isRight ? 'right' : 'left';
    const labelX = isRight ? barX + barW : barX;
    ctx.fillStyle = '#f8fafc';
    const shortName = fighter.config.name.slice(0, 11);
    ctx.fillText(`${shortName}`, labelX, rowY);

    ctx.font = '4.8px "Press Start 2P", monospace';
    ctx.textAlign = isRight ? 'left' : 'right';
    ctx.fillStyle = teamColor;
    ctx.fillText(slotTag, isRight ? barX : barX + barW, rowY);

    // HP bar
    const hpY = rowY + 7;
    const hpRatio = Math.max(0, Math.min(1, fighter.health / Math.max(1, fighter.maxHealth)));
    const dispRatio = Math.max(hpRatio, Math.min(1, fighter.displayHealth / Math.max(1, fighter.maxHealth)));

    ctx.fillStyle = '#0c1020';
    ctx.fillRect(barX - 1, hpY - 1, barW + 2, hpH + 2);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(barX, hpY, barW, hpH);

    // Trailing damage bar
    const dispW = Math.round(barW * dispRatio);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(isRight ? barX + (barW - dispW) : barX, hpY, dispW, hpH);

    // Active HP fill
    const fillW = Math.round(barW * hpRatio);
    ctx.fillStyle = hpRatio > 0.45 ? (isRight ? '#ef4444' : '#38bdf8') : hpRatio > 0.2 ? '#facc15' : '#ff2e4c';
    ctx.fillRect(isRight ? barX + (barW - fillW) : barX, hpY, fillW, hpH);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(isRight ? barX + (barW - fillW) : barX, hpY, fillW, 2);

    // Special meter bar
    const spY = hpY + hpH + 2;
    const spRatio = Math.max(0, Math.min(1, fighter.specialMeter / SPECIAL_METER_MAX));
    const spReady = fighter.specialMeter >= SPECIAL_METER_COST && fighter.specialCooldownMs <= 0 && !isKo;
    const spW = Math.round(barW * spRatio);

    ctx.fillStyle = '#0c1020';
    ctx.fillRect(barX - 1, spY - 1, barW + 2, spH + 2);
    ctx.fillStyle = '#131c33';
    ctx.fillRect(barX, spY, barW, spH);
    ctx.fillStyle = spReady && frameTick % 12 < 6 ? '#ffffff' : spReady ? '#ffd166' : '#818cf8';
    ctx.fillRect(isRight ? barX + (barW - spW) : barX, spY, spW, spH);

    ctx.restore();
  };

  const slotTagFor = (idx: number): string => {
    const ctrl = match.teamControls[idx] ?? 'CPU';
    if (idx === 0) return 'P1';
    if (match.mode === 'ONLINE_2V2' && idx === 2) return 'P2';
    return ctrl === 'CPU' ? 'CPU' : `P${idx + 1}`;
  };

  drawCompactRow(match.fighters[0], sprites[0], 0, false, slotTagFor(0));
  drawCompactRow(match.fighters[1], sprites[1], 1, false, slotTagFor(1));
  drawCompactRow(match.fighters[2], sprites[2], 0, true, slotTagFor(2));
  drawCompactRow(match.fighters[3], sprites[3], 1, true, slotTagFor(3));
}

function drawRivalIntroBox(
  ctx: CanvasRenderingContext2D,
  match: MatchEngine,
  sprites: LoadedFighterSprites[],
  frameTick: number
): void {
  const intro = match.rivalIntro;
  if (!intro) return;

  const p1 = match.fighters[0];
  const p2 = match.is2v2 && match.fighters.length >= 4 ? match.fighters[2] : match.fighters[1];
  const p1Sprite = sprites[0];
  const p2Sprite = match.is2v2 && sprites.length >= 4 ? sprites[2] : sprites[1];
  const isP1Turn = intro.speakerIndex === 0;
  const activeFighter = isP1Turn ? p1 : p2;
  const activeAccent = isP1Turn ? (match.is2v2 ? '#38bdf8' : '#ff4d5a') : (match.is2v2 ? '#ff4d5a' : '#00d9ff');
  const fullLine = intro.lines[intro.speakerIndex];
  const isTyping = intro.revealedChars < fullLine.length;

  // Smooth ease-out slide-in over the first 12 frames of each speaker's beat
  const slideT = Math.min(1, intro.beatFrames / 12);
  const easeOut = 1 - Math.pow(1 - slideT, 3);
  const talkBounce = isTyping ? Math.abs(Math.sin(frameTick * 0.45)) * 3.5 : Math.sin(frameTick * 0.14) * 1;

  ctx.save();

  // 1. Subtle dark backdrop dim over the arena so portraits & large text pop cleanly on all 3 stages
  ctx.fillStyle = 'rgba(6, 10, 22, 0.74)';
  ctx.fillRect(0, 52, STAGE_WIDTH, 218);

  // Subtle retro spotlight behind the active speaker
  const spotX = isP1Turn ? 78 : STAGE_WIDTH - 78;
  const spotGrad = ctx.createRadialGradient(spotX, 114, 8, spotX, 114, 118);
  spotGrad.addColorStop(0, isP1Turn ? 'rgba(255, 77, 90, 0.34)' : 'rgba(0, 217, 255, 0.34)');
  spotGrad.addColorStop(1, 'rgba(6, 10, 22, 0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 52, STAGE_WIDTH, 130);

  // 2. Large Pixel-Art Portraits (active fighter slides forward brightly lit; inactive dims)
  const drawSpeakerPortrait = (idx: 0 | 1) => {
    const active = intro.speakerIndex === idx;
    const size = active ? 94 : 72;
    const slideOffset = active ? (1 - easeOut) * (idx === 0 ? -34 : 34) : 0;
    const x =
      idx === 0
        ? (active ? 18 : 24) + slideOffset
        : STAGE_WIDTH - size - (active ? 18 : 24) + slideOffset;
    const y = (active ? 64 - talkBounce : 86);
    const frameColor = idx === 0 ? '#ff4d5a' : '#00d9ff';
    const sp = idx === 0 ? p1Sprite : p2Sprite;

    ctx.save();
    if (!active) {
      ctx.globalAlpha = 0.36;
    }

    // Outer drop shadow & bold retro portrait border
    ctx.fillStyle = '#070b15';
    ctx.fillRect(x - 4, y - 4, size + 8, size + 8);
    ctx.fillStyle = active ? '#ffe680' : '#334155';
    ctx.fillRect(x - 3, y - 3, size + 6, size + 6);
    ctx.fillStyle = active ? frameColor : '#1e293b';
    ctx.fillRect(x - 1.5, y - 1.5, size + 3, size + 3);
    ctx.fillStyle = '#0e172a';
    ctx.fillRect(x, y, size, size);

    ctx.imageSmoothingEnabled = false;
    drawSpriteContain(
      ctx,
      sp.portraitSource,
      sp.portraitWidth,
      sp.portraitHeight,
      x + 3,
      y + 3,
      size - 6,
      size - 6
    );

    if (!active) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.45)';
      ctx.fillRect(x, y, size, size);
    }
    ctx.restore();
  };

  // Draw inactive portrait behind, active portrait on top
  if (isP1Turn) {
    drawSpeakerPortrait(1);
    drawSpeakerPortrait(0);
  } else {
    drawSpeakerPortrait(0);
    drawSpeakerPortrait(1);
  }

  // Center VS & beat indicator between portraits
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 14px "Press Start 2P", monospace';
  ctx.fillStyle = '#070b15';
  ctx.fillText('VS', STAGE_WIDTH / 2 + 2, 104);
  ctx.fillStyle = '#ffb703';
  ctx.fillText('VS', STAGE_WIDTH / 2, 102);

  // Beat pills (1/2, 2/2)
  const dotY = 122;
  ctx.fillStyle = isP1Turn ? '#ff4d5a' : '#334155';
  ctx.fillRect(STAGE_WIDTH / 2 - 15, dotY, 12, 4);
  ctx.fillStyle = !isP1Turn ? '#00d9ff' : '#334155';
  ctx.fillRect(STAGE_WIDTH / 2 + 3, dotY, 12, 4);

  // 3. Large Full-Width Arcade Speech Banner (easily readable on both desktop & small phones!)
  const boxX = 12;
  const boxY = 168;
  const boxW = STAGE_WIDTH - 24;
  const boxH = 92;

  // Speech pointer triangle pointing toward the active speaker
  const pointerX = isP1Turn ? 64 : STAGE_WIDTH - 64;
  ctx.fillStyle = activeAccent;
  ctx.beginPath();
  ctx.moveTo(pointerX - 10, boxY);
  ctx.lineTo(pointerX + 10, boxY);
  ctx.lineTo(pointerX, boxY - 10);
  ctx.closePath();
  ctx.fill();

  // Main speech banner body
  ctx.fillStyle = 'rgba(8, 12, 26, 0.96)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = activeAccent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(boxX + 4, boxY + 4, boxW - 8, boxH - 8);

  // Bold Nameplate Tab seated along top edge of banner
  const slotTag = isP1Turn ? 'P1' : match.mode === 'CPU' ? 'CPU' : 'P2';
  const nameplateText = `${slotTag} • ${activeFighter.config.name}  —  ${activeFighter.config.tagline.toUpperCase()}`;
  ctx.font = 'bold 7.5px "Press Start 2P", monospace';
  const plateW = Math.min(boxW - 16, ctx.measureText(nameplateText).width + 20);
  const plateH = 17;
  const plateX = isP1Turn ? boxX + 8 : boxX + boxW - plateW - 8;
  const plateY = boxY - 9;

  ctx.fillStyle = '#070b15';
  ctx.fillRect(plateX - 1, plateY - 1, plateW + 2, plateH + 2);
  ctx.fillStyle = activeAccent;
  ctx.fillRect(plateX, plateY, plateW, plateH);
  ctx.fillStyle = '#0b1120';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameplateText, plateX + plateW / 2, plateY + plateH / 2 + 0.5);

  // Optional Account Level Badge & Star-Unlocked Campaign Title Badge beside nameplate
  const playerLevel = isP1Turn
    ? match.config.playerLevels?.[0] ?? null
    : match.config.playerLevels?.[1] ?? null;
  let nextBadgeX = isP1Turn ? plateX + plateW + 6 : plateX - 6;

  if (playerLevel !== null && playerLevel >= 1) {
    const estW = Math.ceil(ctx.measureText(`★ LV ${playerLevel}`).width + 10);
    const bx = isP1Turn
      ? Math.min(boxX + boxW - estW - 8, nextBadgeX)
      : Math.max(boxX + 8, nextBadgeX - estW);
    const drawnW = drawCanvasLevelBadge(ctx, playerLevel, bx, boxY - 7);
    nextBadgeX = isP1Turn ? bx + drawnW + 5 : bx - 5;
  }

  const titleBadge = isP1Turn
    ? match.config.campaignModifiers?.p1Title
    : match.config.campaignModifiers?.p2Title;
  if (titleBadge) {
    const badgeLabel = `★ ${titleBadge.toUpperCase()}`;
    ctx.font = 'bold 5.5px "Press Start 2P", monospace';
    const bw = ctx.measureText(badgeLabel).width + 12;
    const bh = 13;
    const bx = isP1Turn
      ? Math.min(boxX + boxW - bw - 8, nextBadgeX)
      : Math.max(boxX + 8, nextBadgeX - bw);
    const by = boxY - 7;
    if (bx >= boxX + 4 && bx + bw <= boxX + boxW - 4) {
      ctx.fillStyle = '#070b15';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#0b1120';
      ctx.fillText(badgeLabel, bx + bw / 2, by + bh / 2 + 0.5);
    }
  }

  // 4. Large, High-Contrast Pre-Wrapped Typewriter Dialogue Text
  ctx.font = 'bold 9.5px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const maxTextW = boxW - 28;
  const wrappedFullLines = wrapCanvasText(ctx, `"${fullLine}"`, maxTextW, 3);

  // Slice pre-wrapped lines up to revealedChars (+2 for opening/closing quotes) so words never jump while typing!
  let charsRemaining = intro.revealedChars + 1 + (isTyping ? 0 : 1);
  const textStartX = boxX + 14;
  const textStartY = boxY + 17;
  const lineHeight = 16;

  for (let i = 0; i < wrappedFullLines.length; i++) {
    if (charsRemaining <= 0) break;
    const line = wrappedFullLines[i];
    const shown = line.slice(0, charsRemaining);
    charsRemaining -= line.length + 1;

    // Subtle pixel drop shadow for ultra readability
    ctx.fillStyle = '#050811';
    ctx.fillText(shown, textStartX + 1, textStartY + i * lineHeight + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(shown, textStartX, textStartY + i * lineHeight);

    // Blinking arcade text cursor at end of active line while typing
    if (isTyping && charsRemaining <= 0 && frameTick % 10 < 6) {
      const cw = ctx.measureText(shown).width;
      ctx.fillStyle = '#ffe680';
      ctx.fillRect(textStartX + cw + 2, textStartY + i * lineHeight, 6, 10);
    }
  }

  // 5. Footer Strip inside Speech Banner: Beat Timer Bar + Skip Hint
  const footerY = boxY + boxH - 14;
  const progressPct = Math.max(0, Math.min(1, intro.beatFrames / Math.max(1, intro.beatDurationFrames)));
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(boxX + 14, footerY + 2, 74, 5);
  ctx.fillStyle = activeAccent;
  ctx.fillRect(boxX + 14, footerY + 2, Math.round(74 * progressPct), 5);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 6px "Press Start 2P", monospace';
  ctx.fillStyle = frameTick % 24 < 14 ? '#ffe680' : '#94a3b8';
  ctx.fillText('TAP / PRESS ANY KEY TO SKIP >>', boxX + boxW - 14, footerY + 4.5);

  ctx.restore();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current || lines.length >= maxLines - 1) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function drawStatusPills(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  anchorX: number,
  y: number,
  isRight: boolean
): void {
  const pills: Array<{ label: string; bg: string; fg: string }> = [];
  if (fighter.guardBrokenFrames > 0) {
    pills.push({
      label: `GUARD BREAK ${(fighter.guardBrokenFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#991b1b',
      fg: '#fecaca',
    });
  }
  if (fighter.speedBoostFrames > 0) {
    pills.push({
      label: `SPEED ${(fighter.speedBoostFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#0369a1',
      fg: '#bae6fd',
    });
  }
  if (fighter.bananaBuffFrames > 0) {
    pills.push({
      label: `PEARL BUFF ${(fighter.bananaBuffFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#8b5a2b',
      fg: '#ffe680',
    });
  }
  if (fighter.gorillaModeFrames > 0) {
    pills.push({
      label: `GORILLA ${(fighter.gorillaModeFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#14532d',
      fg: '#4ade80',
    });
  }
  if (fighter.freezeFrames > 0) {
    pills.push({
      label: `FROZEN ${(fighter.freezeFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#701a75',
      fg: '#f5d0fe',
    });
  }
  if (fighter.fleeFrames > 0) {
    pills.push({
      label: `RUN AWAY ${(fighter.fleeFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#3f6212',
      fg: '#d9f99d',
    });
  }
  if (fighter.blindFrames > 0) {
    pills.push({
      label: `BLINDED ${(fighter.blindFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#e2e8f0',
      fg: '#0f172a',
    });
  }
  if (fighter.stinkFrames > 0) {
    pills.push({
      label: `STINKY ${(fighter.stinkFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#365314',
      fg: '#bef264',
    });
  }
  if (fighter.poisonFrames > 0) {
    pills.push({
      label: `RX DOT ${(fighter.poisonFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#115e59',
      fg: '#99f6e4',
    });
  }
  if (fighter.silenceFrames > 0) {
    pills.push({
      label: `21 NO ATK ${(fighter.silenceFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#854d0e',
      fg: '#fef08a',
    });
  }
  if (fighter.universityBuff) {
    pills.push({
      label: 'UNI 1.4X DMG',
      bg: '#6b21a8',
      fg: '#fde047',
    });
  }
  if (fighter.pendingFlashbangFrames > 0) {
    pills.push({
      label: `KIPA STUN ${(fighter.pendingFlashbangFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#0369a1',
      fg: '#e0f2fe',
    });
  }
  if (fighter.glassesMissFrames > 0) {
    pills.push({
      label: `70% MISS ${(fighter.glassesMissFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#0c4a6e',
      fg: '#7dd3fc',
    });
  }
  if (fighter.beerLureFrames > 0) {
    pills.push({
      label: 'BEER LURE',
      bg: '#92400e',
      fg: '#fef3c7',
    });
  }
  if (fighter.beerDrinkFrames > 0) {
    pills.push({
      label: `DRINKING ${(fighter.beerDrinkFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#b45309',
      fg: '#fde047',
    });
  }
  if (fighter.beerDrillFrames > 0) {
    pills.push({
      label: `DRILLED ${(fighter.beerDrillFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#9a3412',
      fg: '#fed7aa',
    });
  }
  if (fighter.coasterTrappedFrames > 0) {
    pills.push({
      label: 'IN COASTER!',
      bg: '#9f1239',
      fg: '#ffe4e6',
    });
  }
  if (fighter.eatenByGalactusFrames > 0) {
    pills.push({
      label: 'EATEN!',
      bg: '#6b21a8',
      fg: '#fde047',
    });
  }
  if (fighter.footDebuffFrames > 0) {
    pills.push({
      label: `SLOW/NO JUMP ${(fighter.footDebuffFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#b45309',
      fg: '#fef3c7',
    });
  }
  if (fighter.aiPromptFrames > 0) {
    pills.push({
      label: `AI BURST ${(fighter.aiPromptFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#0e7490',
      fg: '#a5f3fc',
    });
  }
  if (fighter.danceLockFrames > 0) {
    pills.push({
      label: `DANCE ${(fighter.danceLockFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#15803d',
      fg: '#fde047',
    });
  }
  if (fighter.scarRideFrames > 0) {
    pills.push({
      label: `SCAR ${(fighter.scarRideFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#b45309',
      fg: '#fef3c7',
    });
  }
  if (fighter.mogBattleFrames > 0) {
    pills.push({
      label: 'MOG BATTLE!',
      bg: '#0e7490',
      fg: '#ecfeff',
    });
  }
  if (fighter.debateFrames > 0) {
    pills.push({
      label: `DEBATE ${(fighter.debateFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#9a3412',
      fg: '#fde047',
    });
  }
  if (fighter.smokeHazeFrames > 0) {
    pills.push({
      label: 'HAZE SLOW',
      bg: '#475569',
      fg: '#e2e8f0',
    });
  }
  if (fighter.glitchFrames > 0) {
    pills.push({
      label: `GLITCH ${(fighter.glitchFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#0c4a6e',
      fg: '#7dd3fc',
    });
  }

  if (pills.length === 0) return;

  ctx.save();
  ctx.font = 'bold 5px "Press Start 2P", monospace';
  ctx.textBaseline = 'middle';
  let curX = anchorX;

  for (const pill of pills) {
    const w = pill.label.length * 5.2 + 8;
    const x = isRight ? curX - w : curX;
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(x - 1, y - 1, w + 2, 12);
    ctx.fillStyle = pill.bg;
    ctx.fillRect(x, y, w, 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = pill.fg;
    ctx.fillText(pill.label, x + w / 2, y + 5.5);
    curX = isRight ? x - 4 : x + w + 4;
  }
  ctx.restore();
}

function drawPlayerHud(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  sprites: LoadedFighterSprites,
  roundWins: number,
  isRight: boolean,
  frameTick: number,
  cpuTag?: string
): void {
  const portraitSize = 36;
  const barW = 158;
  const barH = 10;
  const meterH = 5;
  const guardH = 4;

  const portraitX = isRight ? STAGE_WIDTH - 6 - portraitSize : 6;
  const portraitY = 7;
  const barX = isRight ? portraitX - 6 - barW : portraitX + portraitSize + 6;
  const barY = 16;

  // Portrait frame (dark arcade backdrop preserving PNG transparency + aspect ratio)
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(portraitX - 2, portraitY - 2, portraitSize + 4, portraitSize + 4);
  ctx.fillStyle = isRight ? '#00d9ff' : '#ff4d5a';
  ctx.fillRect(portraitX - 1, portraitY - 1, portraitSize + 2, portraitSize + 2);
  ctx.fillStyle = '#131d33';
  ctx.fillRect(portraitX, portraitY, portraitSize, portraitSize);
  drawSpriteContain(
    ctx,
    sprites.portraitSource,
    sprites.portraitWidth,
    sprites.portraitHeight,
    portraitX + 1,
    portraitY + 1,
    portraitSize - 2,
    portraitSize - 2
  );

  // Fighter name + optional subtle CPU difficulty tag
  ctx.font = 'bold 7px "Press Start 2P", monospace';
  ctx.textAlign = isRight ? 'right' : 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0c1020';
  const nameX = isRight ? barX + barW : barX;
  ctx.fillText(fighter.config.name, nameX + 1, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(fighter.config.name, nameX, 5);

  if (cpuTag && isRight) {
    const nameWidth = ctx.measureText(fighter.config.name).width;
    ctx.font = 'bold 5px "Press Start 2P", monospace';
    const tagX = nameX - nameWidth - 5;
    const tagColor =
      cpuTag.includes('HARD') ? '#ff6b6b' : cpuTag.includes('EASY') ? '#7bf1a8' : '#ffd166';
    ctx.fillStyle = '#0c1020';
    ctx.fillText(cpuTag, tagX + 1, 7);
    ctx.fillStyle = tagColor;
    ctx.fillText(cpuTag, tagX, 6);
  }

  // Round win pips
  for (let i = 0; i < ROUNDS_TO_WIN; i++) {
    const won = i < roundWins;
    const pipX = isRight ? barX + i * 11 : barX + barW - 8 - i * 11;
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(pipX - 1, 5, 9, 8);
    ctx.fillStyle = won ? '#ffb703' : '#2c3a57';
    ctx.fillRect(pipX, 6, 7, 6);
    if (won) {
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(pipX + 1, 7, 2, 2);
    }
  }

  // Health Bar
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
  ctx.fillStyle = '#252b3d';
  ctx.fillRect(barX, barY, barW, barH);

  const hpPct = Math.max(0, Math.min(1, fighter.health / fighter.maxHealth));
  const trailPct = Math.max(0, Math.min(1, fighter.displayHealth / fighter.maxHealth));
  const hpFillW = Math.round(barW * hpPct);
  const trailW = Math.round(barW * trailPct);

  ctx.fillStyle = '#d62828';
  if (isRight) {
    ctx.fillRect(barX, barY, trailW, barH);
  } else {
    ctx.fillRect(barX + barW - trailW, barY, trailW, barH);
  }

  const hpColor = hpPct > 0.5 ? '#2ec4b6' : hpPct > 0.25 ? '#ffb703' : '#ff4d5a';
  ctx.fillStyle = hpColor;
  if (isRight) {
    ctx.fillRect(barX, barY, hpFillW, barH);
  } else {
    ctx.fillRect(barX + barW - hpFillW, barY, hpFillW, barH);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  if (isRight) {
    ctx.fillRect(barX, barY, hpFillW, 2);
  } else {
    ctx.fillRect(barX + barW - hpFillW, barY, hpFillW, 2);
  }

  // Block Fatigue / Guard Shield Meter right below Health
  const guardY = barY + barH + 2.5;
  const guardBarW = Math.round(barW * 0.44);
  const guardX = isRight ? barX + barW - guardBarW : barX;
  const guardPct = Math.max(0, Math.min(1, fighter.guardMeter / GUARD_MAX));
  const guardFillW = Math.round(guardBarW * guardPct);

  ctx.fillStyle = '#0c1020';
  ctx.fillRect(guardX - 1, guardY - 1, guardBarW + 2, guardH + 2);
  ctx.fillStyle = '#1b2438';
  ctx.fillRect(guardX, guardY, guardBarW, guardH);

  const guardColor = fighter.isGuardBroken
    ? frameTick % 8 < 4
      ? '#ff4d5a'
      : '#7f1d1d'
    : guardPct > 0.55
      ? '#67e8f9'
      : guardPct > 0.25
        ? '#fbbf24'
        : '#ff4d5a';
  ctx.fillStyle = guardColor;
  if (isRight) {
    ctx.fillRect(guardX, guardY, fighter.isGuardBroken ? guardBarW : guardFillW, guardH);
  } else {
    ctx.fillRect(
      guardX + guardBarW - (fighter.isGuardBroken ? guardBarW : guardFillW),
      guardY,
      fighter.isGuardBroken ? guardBarW : guardFillW,
      guardH
    );
  }

  // Super / Special Meter alongside Guard Bar
  const superBarW = barW - guardBarW - 4;
  const superX = isRight ? barX : guardX + guardBarW + 4;
  const meterY = guardY;

  ctx.fillStyle = '#0c1020';
  ctx.fillRect(superX - 1, meterY - 1, superBarW + 2, meterH + 1);
  ctx.fillStyle = '#1b2438';
  ctx.fillRect(superX, meterY, superBarW, meterH - 1);

  const meterPct = Math.max(0, Math.min(1, fighter.specialMeter / SPECIAL_METER_MAX));
  const meterW = Math.round(superBarW * meterPct);
  const ready = fighter.specialMeter >= SPECIAL_METER_COST && fighter.specialCooldownMs <= 0 && !fighter.isSilenced;

  ctx.fillStyle = ready
    ? frameTick % 14 < 7
      ? fighter.config.specialMove.projectileColor
      : '#fff3b0'
    : '#577399';
  if (isRight) {
    ctx.fillRect(superX, meterY, meterW, meterH - 1);
  } else {
    ctx.fillRect(superX + superBarW - meterW, meterY, meterW, meterH - 1);
  }

  // Micro labels under Guard & Super bars
  ctx.font = '5px "Press Start 2P", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = isRight ? 'right' : 'left';
  if (fighter.isGuardBroken) {
    ctx.fillStyle = '#ff4d5a';
    ctx.fillText('SHIELD BROKEN!', nameX, guardY + 7);
  } else if (ready) {
    ctx.fillStyle = '#ffe680';
    ctx.fillText(`★ SUPER: ${fighter.config.specialMove.name}`, nameX, guardY + 7);
  } else if (fighter.specialCooldownMs > 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`GRD ${Math.round(fighter.guardMeter)}% • CD ${(fighter.specialCooldownMs / 1000).toFixed(0)}s`, nameX, guardY + 7);
  } else {
    ctx.fillStyle = '#7c8ea8';
    ctx.fillText(`GRD ${Math.round(fighter.guardMeter)}% • SP ${Math.floor(fighter.specialMeter)}%`, nameX, guardY + 7);
  }
}

function drawComboBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hits: number,
  color: string,
  align: 'left' | 'right'
): void {
  ctx.save();
  ctx.font = 'bold 8px "Press Start 2P", monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const label = `${hits} HIT COMBO!`;
  ctx.fillStyle = '#0c1020';
  ctx.fillText(label, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
  ctx.restore();
}

function drawCenterAnnouncement(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  color: string
): void {
  const cy = 128;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 28, 0.84)';
  ctx.fillRect(0, cy - 26, STAGE_WIDTH, 52);
  ctx.fillStyle = color;
  ctx.fillRect(0, cy - 26, STAGE_WIDTH, 2);
  ctx.fillRect(0, cy + 24, STAGE_WIDTH, 2);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px "Press Start 2P", monospace';
  ctx.fillStyle = '#0a0d18';
  ctx.fillText(title, STAGE_WIDTH / 2 + 2, cy - 4);
  ctx.fillStyle = color;
  ctx.fillText(title, STAGE_WIDTH / 2, cy - 6);

  ctx.font = '7px "Press Start 2P", monospace';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(subtitle, STAGE_WIDTH / 2, cy + 14);
  ctx.restore();
}
