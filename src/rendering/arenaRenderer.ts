import { STAGE_HEIGHT, STAGE_WIDTH } from '../engine/constants';
import type { MatchEngine } from '../engine/match';
import type { PixelatedAvatar } from '../engine/types';
import {
  renderFloatingTexts,
  renderParticles,
  renderProjectiles,
  renderShockwaves,
} from './effectsRenderer';
import { renderAfterimages, renderFighter } from './fighterRenderer';
import { renderHud } from './hudRenderer';
import { renderStage } from './stageRenderer';

export class ArenaRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private frameTick = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = STAGE_WIDTH;
    canvas.height = STAGE_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
  }

  public render(match: MatchEngine, avatars: [PixelatedAvatar, PixelatedAvatar]): void {
    this.frameTick++;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    ctx.save();
    // Apply arcade screen shake to the world (not the HUD)
    if (match.screenShake > 0.3) {
      const ox = Math.round((Math.random() - 0.5) * 2 * match.screenShake);
      const oy = Math.round((Math.random() - 0.5) * 2 * match.screenShake);
      ctx.translate(ox, oy);
    }

    renderStage(ctx, this.frameTick);
    renderAfterimages(ctx, match.afterimages);
    renderShockwaves(ctx, match.shockwaves);

    // Draw attacking fighter on top so punches/kicks overlap cleanly
    const [p1, p2] = match.fighters;
    const p1Attacking =
      p1.state === 'LIGHT_ATTACK' || p1.state === 'HEAVY_ATTACK' || p1.state === 'SPECIAL';
    if (p1Attacking) {
      renderFighter(ctx, p2, avatars[1]);
      renderFighter(ctx, p1, avatars[0]);
    } else {
      renderFighter(ctx, p1, avatars[0]);
      renderFighter(ctx, p2, avatars[1]);
    }

    renderProjectiles(ctx, match.projectiles, this.frameTick);
    renderParticles(ctx, match.particles);
    renderFloatingTexts(ctx, match.floatingTexts);
    ctx.restore();

    renderHud(ctx, match, avatars, this.frameTick);
  }
}
