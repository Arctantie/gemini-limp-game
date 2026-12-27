import { ROUNDS_TO_WIN, SPECIAL_METER_COST, SPECIAL_METER_MAX, STAGE_WIDTH } from '../engine/constants';
import type { Fighter } from '../engine/fighter';
import type { MatchEngine } from '../engine/match';
import type { PixelatedAvatar } from '../engine/types';

/**
 * Renders the crisp 8-bit arcade HUD directly on the 480x270 canvas:
 * portraits, health bars with trailing damage, special meters, round pips,
 * 99s timer, combo counters, special callout banner, and round announcements.
 */
export function renderHud(
  ctx: CanvasRenderingContext2D,
  match: MatchEngine,
  avatars: [PixelatedAvatar, PixelatedAvatar],
  frameTick: number
): void {
  const [p1, p2] = match.fighters;

  // Top translucent dark header strip for high HUD contrast
  ctx.fillStyle = 'rgba(10, 14, 28, 0.72)';
  ctx.fillRect(0, 0, STAGE_WIDTH, 48);
  ctx.fillStyle = '#253252';
  ctx.fillRect(0, 48, STAGE_WIDTH, 1);

  // === P1 HUD (LEFT) ===
  drawPlayerHud(ctx, p1, avatars[0], match.roundWins[0], false, frameTick);

  // === P2 HUD (RIGHT) ===
  drawPlayerHud(ctx, p2, avatars[1], match.roundWins[1], true, frameTick);

  // === CENTER TIMER BOX ===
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

  // Round label beneath timer
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`RND ${match.roundNumber}`, STAGE_WIDTH / 2, 41);

  // === COMBO COUNTERS ===
  if (p1.comboCount >= 2) {
    drawComboBadge(ctx, 18, 60, p1.comboCount, '#ffb703', 'left');
  }
  if (p2.comboCount >= 2) {
    drawComboBadge(ctx, STAGE_WIDTH - 18, 60, p2.comboCount, '#00e5ff', 'right');
  }

  // === SPECIAL MOVE ARCADE CALLOUT BANNER ===
  if (match.callout) {
    const c = match.callout;
    const progress = 1 - c.framesRemaining / c.totalFrames;
    const slideOffset = progress < 0.14 ? (1 - progress / 0.14) * 60 : 0;
    const bannerY = 58;
    const bannerW = 248;
    const bannerX = Math.floor(STAGE_WIDTH / 2 - bannerW / 2 + (c.playerIndex === 0 ? -slideOffset : slideOffset));

    ctx.fillStyle = 'rgba(10, 14, 28, 0.92)';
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

  // === CENTER ROUND / FIGHT / KO ANNOUNCEMENTS ===
  if (match.phase === 'ROUND_INTRO') {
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

function drawPlayerHud(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  avatar: PixelatedAvatar,
  roundWins: number,
  isRight: boolean,
  frameTick: number
): void {
  const portraitSize = 28;
  const barW = 166;
  const barH = 11;
  const meterH = 6;

  const portraitX = isRight ? STAGE_WIDTH - 8 - portraitSize : 8;
  const portraitY = 8;
  const barX = isRight ? portraitX - 6 - barW : portraitX + portraitSize + 6;
  const barY = 17;

  // Portrait frame
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(portraitX - 2, portraitY - 2, portraitSize + 4, portraitSize + 4);
  ctx.fillStyle = isRight ? '#00d9ff' : '#ff4d5a';
  ctx.fillRect(portraitX - 1, portraitY - 1, portraitSize + 2, portraitSize + 2);
  ctx.drawImage(avatar.portraitCanvas, portraitX, portraitY, portraitSize, portraitSize);

  // Fighter name + P1/P2/CPU tag
  ctx.font = 'bold 7px "Press Start 2P", monospace';
  ctx.textAlign = isRight ? 'right' : 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0c1020';
  const nameX = isRight ? barX + barW : barX;
  ctx.fillText(fighter.config.name, nameX + 1, 7);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(fighter.config.name, nameX, 6);

  // Round win pips (next to name, toward center)
  for (let i = 0; i < ROUNDS_TO_WIN; i++) {
    const won = i < roundWins;
    const pipX = isRight ? barX + i * 11 : barX + barW - 8 - i * 11;
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(pipX - 1, 6, 9, 8);
    ctx.fillStyle = won ? '#ffb703' : '#2c3a57';
    ctx.fillRect(pipX, 7, 7, 6);
    if (won) {
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(pipX + 1, 8, 2, 2);
    }
  }

  // Health Bar background
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
  ctx.fillStyle = '#252b3d';
  ctx.fillRect(barX, barY, barW, barH);

  const hpPct = Math.max(0, Math.min(1, fighter.health / fighter.maxHealth));
  const trailPct = Math.max(0, Math.min(1, fighter.displayHealth / fighter.maxHealth));
  const hpFillW = Math.round(barW * hpPct);
  const trailW = Math.round(barW * trailPct);

  // Red trailing damage bar
  ctx.fillStyle = '#d62828';
  if (isRight) {
    ctx.fillRect(barX, barY, trailW, barH);
  } else {
    ctx.fillRect(barX + barW - trailW, barY, trailW, barH);
  }

  // Active health fill
  const hpColor = hpPct > 0.5 ? '#2ec4b6' : hpPct > 0.25 ? '#ffb703' : '#ff4d5a';
  ctx.fillStyle = hpColor;
  if (isRight) {
    ctx.fillRect(barX, barY, hpFillW, barH);
  } else {
    ctx.fillRect(barX + barW - hpFillW, barY, hpFillW, barH);
  }

  // Health bar top highlight shine
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  if (isRight) {
    ctx.fillRect(barX, barY, hpFillW, 2);
  } else {
    ctx.fillRect(barX + barW - hpFillW, barY, hpFillW, 2);
  }

  // Special Meter bar beneath health
  const meterY = barY + barH + 4;
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(barX - 1, meterY - 1, barW + 2, meterH + 2);
  ctx.fillStyle = '#1b2438';
  ctx.fillRect(barX, meterY, barW, meterH);

  const meterPct = Math.max(0, Math.min(1, fighter.specialMeter / SPECIAL_METER_MAX));
  const meterW = Math.round(barW * meterPct);
  const ready = fighter.specialMeter >= SPECIAL_METER_COST && fighter.specialCooldownMs <= 0;

  ctx.fillStyle = ready
    ? frameTick % 16 < 8
      ? fighter.config.specialMove.projectileColor
      : '#fff3b0'
    : '#577399';
  if (isRight) {
    ctx.fillRect(barX, meterY, meterW, meterH);
  } else {
    ctx.fillRect(barX + barW - meterW, meterY, meterW, meterH);
  }

  // Cost threshold tick mark at 40%
  const costTickX = isRight
    ? barX + Math.round(barW * (SPECIAL_METER_COST / SPECIAL_METER_MAX))
    : barX + barW - Math.round(barW * (SPECIAL_METER_COST / SPECIAL_METER_MAX));
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(costTickX, meterY, 1, meterH);

  // Tiny "SPECIAL READY" / cooldown micro-label
  ctx.font = '5px "Press Start 2P", monospace';
  ctx.textAlign = isRight ? 'right' : 'left';
  ctx.textBaseline = 'top';
  if (ready) {
    ctx.fillStyle = '#ffe680';
    ctx.fillText(`SP READY: ${fighter.config.specialMove.name}`, nameX, meterY + 8);
  } else if (fighter.specialCooldownMs > 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`COOLDOWN ${(fighter.specialCooldownMs / 1000).toFixed(1)}s`, nameX, meterY + 8);
  } else {
    ctx.fillStyle = '#7c8ea8';
    ctx.fillText(`SP ${Math.floor(fighter.specialMeter)}%`, nameX, meterY + 8);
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
