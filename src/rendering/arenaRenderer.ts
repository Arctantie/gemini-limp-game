import { STAGE_HEIGHT, STAGE_WIDTH } from '../engine/constants';
import type { MatchEngine } from '../engine/match';
import type { PixelatedAvatar } from '../engine/types';
import {
  renderFloatingTexts,
  renderImpactRings,
  renderParticles,
  renderProjectiles,
  renderShockwaves,
  renderSlashArcs,
  renderSuperFlash,
} from './effectsRenderer';
import { renderAfterimages, renderFighter } from './fighterRenderer';
import { renderHud } from './hudRenderer';
import { renderStage } from './stageRenderer';

/**
 * Renders at 2x HD Retro resolution (960x540) mapped cleanly onto the 480x270
 * simulation coordinate system so friend faces (56x56 native px heads, 64x64
 * HUD portraits), attack arcs, particles, and stage details look razor-sharp.
 */
const RENDER_SCALE = 2;

export class ArenaRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private frameTick = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = STAGE_WIDTH * RENDER_SCALE;
    canvas.height = STAGE_HEIGHT * RENDER_SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
  }

  public render(match: MatchEngine, avatars: [PixelatedAvatar, PixelatedAvatar]): void {
    this.frameTick++;
    const ctx = this.ctx;

    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;

    ctx.save();
    if (match.screenShake > 0.3) {
      const ox = Math.round((Math.random() - 0.5) * 2 * match.screenShake * 2) / 2;
      const oy = Math.round((Math.random() - 0.5) * 2 * match.screenShake * 2) / 2;
      ctx.translate(ox, oy);
    }

    renderStage(ctx, this.frameTick);

    // Dramatic darkened Super Combo Flash & converging speed lines behind fighters!
    if (match.superFlash) {
      renderSuperFlash(ctx, match.superFlash, this.frameTick);
    }

    renderAfterimages(ctx, match.afterimages);
    renderShockwaves(ctx, match.shockwaves);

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

    renderSlashArcs(ctx, match.slashes);
    renderImpactRings(ctx, match.rings);
    renderProjectiles(ctx, match.projectiles, this.frameTick);
    renderParticles(ctx, match.particles);
    renderFloatingTexts(ctx, match.floatingTexts);
    ctx.restore();

    renderHud(ctx, match, avatars, this.frameTick);
  }
}
