import {
  FIXED_FPS,
  GUARD_MAX,
  ROUNDS_TO_WIN,
  SPECIAL_METER_COST,
  SPECIAL_METER_MAX,
  STAGE_WIDTH,
} from '../engine/constants';
import type { Fighter } from '../engine/fighter';
import type { MatchEngine } from '../engine/match';
import type { LoadedFighterSprites } from '../engine/types';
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
  sprites: [LoadedFighterSprites, LoadedFighterSprites],
  frameTick: number
): void {
  const [p1, p2] = match.fighters;

  ctx.fillStyle = 'rgba(10, 14, 28, 0.78)';
  ctx.fillRect(0, 0, STAGE_WIDTH, 52);
  ctx.fillStyle = '#253252';
  ctx.fillRect(0, 52, STAGE_WIDTH, 1);

  drawPlayerHud(ctx, p1, sprites[0], match.roundWins[0], false, frameTick);
  drawPlayerHud(ctx, p2, sprites[1], match.roundWins[1], true, frameTick);

  // Center timer box
  const timerBoxW = 42;
  const timerBoxX = Math.floor(STAGE_WIDTH / 2 - timerBoxW / 2);
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(timerBoxX, 6, timerBoxW, 28);
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = 2;
  ctx.strokeRect(timerBoxX + 1, 7, timerBoxW - 2, 26);

  const timeStr = String(Math.max(0, Math.min(99, match.timerSeconds))).padStart(2, '0');
  ctx.font = 'bold 14px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#12121a';
  ctx.fillText(timeStr, STAGE_WIDTH / 2 + 1, 22);
  ctx.fillStyle = match.timerSeconds <= 15 && frameTick % 16 < 8 ? '#ff4d5a' : '#ffe680';
  ctx.fillText(timeStr, STAGE_WIDTH / 2, 21);

  ctx.font = '6px "Press Start 2P", monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`RND ${match.roundNumber}`, STAGE_WIDTH / 2, 44);

  // Active status/buff chips beneath top bar
  drawStatusPills(ctx, p1, 10, 56, false);
  drawStatusPills(ctx, p2, STAGE_WIDTH - 10, 56, true);

  // Combo counters
  if (p1.comboCount >= 2) {
    drawComboBadge(ctx, 14, 72, p1.comboCount, '#ffb703', 'left');
  }
  if (p2.comboCount >= 2) {
    drawComboBadge(ctx, STAGE_WIDTH - 14, 72, p2.comboCount, '#00e5ff', 'right');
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
    const bannerX = Math.floor(STAGE_WIDTH / 2 - bannerW / 2 + (c.playerIndex === 0 ? -slideOffset : slideOffset));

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
    const sub = isFight ? 'SHOWDOWN TIME' : 'GET READY!';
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
        ? `${match.fighters[match.lastRoundWinner].config.name} TAKES THE ROUND`
        : 'ROUND DRAW';
    drawCenterAnnouncement(ctx, headline, sub, '#ff4d5a');
  }
}

function drawRivalIntroBox(
  ctx: CanvasRenderingContext2D,
  match: MatchEngine,
  sprites: [LoadedFighterSprites, LoadedFighterSprites],
  frameTick: number
): void {
  const intro = match.rivalIntro;
  if (!intro) return;

  const [p1, p2] = match.fighters;
  const boxX = 18;
  const boxY = 58;
  const boxW = STAGE_WIDTH - 36;
  const boxH = 88;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 28, 0.95)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

  // Mini portraits on left & right of dialogue box
  const pSize = 30;
  ctx.fillStyle = '#ff4d5a';
  ctx.fillRect(boxX + 7, boxY + 10, pSize + 2, pSize + 2);
  ctx.fillStyle = '#131d33';
  ctx.fillRect(boxX + 8, boxY + 11, pSize, pSize);
  drawSpriteContain(
    ctx,
    sprites[0].portraitSource,
    sprites[0].portraitWidth,
    sprites[0].portraitHeight,
    boxX + 9,
    boxY + 12,
    pSize - 2,
    pSize - 2
  );

  ctx.fillStyle = '#00d9ff';
  ctx.fillRect(boxX + boxW - pSize - 9, boxY + 34, pSize + 2, pSize + 2);
  ctx.fillStyle = '#131d33';
  ctx.fillRect(boxX + boxW - pSize - 8, boxY + 35, pSize, pSize);
  drawSpriteContain(
    ctx,
    sprites[1].portraitSource,
    sprites[1].portraitWidth,
    sprites[1].portraitHeight,
    boxX + boxW - pSize - 7,
    boxY + 36,
    pSize - 2,
    pSize - 2
  );

  // Two cleanly wrapped banter lines (never truncated mid-joke!)
  const maxTextW = boxW - 94;
  ctx.textBaseline = 'top';
  ctx.font = 'bold 5px "Press Start 2P", monospace';

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff8a92';
  ctx.fillText(`${p1.config.name}:`, boxX + 44, boxY + 9);
  ctx.fillStyle = '#f8fafc';
  const p1Wrapped = wrapCanvasText(ctx, intro.lines[0], maxTextW, 2);
  p1Wrapped.forEach((line, idx) => {
    ctx.fillText(line, boxX + 44, boxY + 18 + idx * 8);
  });

  ctx.textAlign = 'right';
  ctx.fillStyle = '#67e8f9';
  ctx.fillText(`:${p2.config.name}`, boxX + boxW - 44, boxY + 38);
  ctx.fillStyle = '#fde68a';
  const p2Wrapped = wrapCanvasText(ctx, intro.lines[1], maxTextW, 2);
  p2Wrapped.forEach((line, idx) => {
    ctx.fillText(line, boxX + boxW - 44, boxY + 47 + idx * 8);
  });

  // Skip prompt at bottom center
  ctx.textAlign = 'center';
  ctx.font = '5px "Press Start 2P", monospace';
  ctx.fillStyle = frameTick % 24 < 12 ? '#cbd5e1' : '#64748b';
  ctx.fillText('PRESS ANY BUTTON OR TAP TO SKIP >>', STAGE_WIDTH / 2, boxY + boxH - 10);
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
      label: `BANANA ${(fighter.bananaBuffFrames / FIXED_FPS).toFixed(1)}s`,
      bg: '#8b5a2b',
      fg: '#ffe680',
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
  frameTick: number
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

  // Fighter name
  ctx.font = 'bold 7px "Press Start 2P", monospace';
  ctx.textAlign = isRight ? 'right' : 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0c1020';
  const nameX = isRight ? barX + barW : barX;
  ctx.fillText(fighter.config.name, nameX + 1, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(fighter.config.name, nameX, 5);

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
