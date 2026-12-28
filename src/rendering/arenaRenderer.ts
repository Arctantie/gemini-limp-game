import { STAGE_WIDTH, VIEW_HEIGHT, VIEW_WIDTH } from '../engine/constants';
import type { MatchEngine } from '../engine/match';
import type { LoadedFighterSprites } from '../engine/types';
import { ArenaCamera } from './camera';
import {
  renderDeployables,
  renderFlashbangOverlay,
  renderFloatingTexts,
  renderImpactRings,
  renderParticles,
  renderProjectiles,
  renderRainOverlay,
  renderShockwaves,
  renderSlashArcs,
  renderSuperFlash,
} from './effectsRenderer';
import { renderAfterimages, renderFighter } from './fighterRenderer';
import { renderHud } from './hudRenderer';
import {
  renderMidRoundDrops,
  renderStage,
  renderStageHazards,
  renderSuddenDeathWalls,
} from './stageRenderer';

/**
 * Renders at 2x HD Retro density (`logicalWidth * 2` x `540`) with strict uniform
 * scale (`scaleX === scaleY`). On 16:9 desktop this is 960x540 (480x270 logical);
 * on ultra-wide mobile landscape phones, logicalWidth expands smoothly up to
 * STAGE_WIDTH (640) so more of the arena background shows on the sides with ZERO
 * horizontal stretching of sprites, portraits, or HUD elements.
 */
const RENDER_SCALE = 2;

export class ArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly camera = new ArenaCamera();
  private lastMatchRef: MatchEngine | null = null;
  private lastRoundNumber = -1;
  private logicalWidth = VIEW_WIDTH;
  private frameTick = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    canvas.width = VIEW_WIDTH * RENDER_SCALE;
    canvas.height = VIEW_HEIGHT * RENDER_SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
  }

  private syncBackingResolution(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const aspect = rect.width / rect.height;
    const targetLogicalW = Math.max(
      VIEW_WIDTH,
      Math.min(STAGE_WIDTH, Math.round(VIEW_HEIGHT * aspect))
    );
    if (targetLogicalW !== this.logicalWidth) {
      this.logicalWidth = targetLogicalW;
      this.canvas.width = targetLogicalW * RENDER_SCALE;
      this.canvas.height = VIEW_HEIGHT * RENDER_SCALE;
    }
  }

  public render(
    match: MatchEngine,
    sprites: LoadedFighterSprites[],
    localViewerIndex: number | null = null
  ): void {
    this.frameTick++;
    this.syncBackingResolution();
    const ctx = this.ctx;
    const viewW = this.logicalWidth;

    // Snap camera immediately on a new match or fresh round so there's no swoop glitch
    const isFreshView =
      match !== this.lastMatchRef || match.roundNumber !== this.lastRoundNumber;
    if (isFreshView) {
      this.lastMatchRef = match;
      this.lastRoundNumber = match.roundNumber;
      this.camera.reset();
    }
    this.camera.update(match.fighters, isFreshView, viewW);

    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const platforms = match.stageConfig.platforms;

    let shakeX = 0;
    let shakeY = 0;
    if (match.screenShake > 0.3) {
      shakeX = Math.round((Math.random() - 0.5) * 2 * match.screenShake * 2) / 2;
      shakeY = Math.round((Math.random() - 0.5) * 2 * match.screenShake * 2) / 2;
    }

    // === WORLD SPACE (UNIFORM-SCALE BOUNDED FIGHTER-TRACKING CAMERA) ===
    ctx.save();
    this.camera.applyTransform(ctx, shakeX, shakeY, viewW);

    renderStage(ctx, match.config.stageId, this.frameTick);
    renderStageHazards(ctx, match.hazardManager.hazards, this.frameTick);
    renderMidRoundDrops(ctx, match.dropManager.drops, this.frameTick, platforms);

    if (match.superFlash) {
      renderSuperFlash(ctx, match.superFlash, this.frameTick);
    }

    renderAfterimages(ctx, match.afterimages);
    renderShockwaves(ctx, match.shockwaves);

    // Z-order sort: KO'd fighters in back, pinned next, idle/moving middle, attacking/special on top
    const drawOrder = match.fighters
      .map((f, idx) => ({ f, idx }))
      .sort((a, b) => {
        const rank = (fighter: typeof a.f): number => {
          if (fighter.state === 'KO') return 0;
          if (fighter.motoPinnedFrames > 0) return 1;
          if (
            fighter.state === 'LIGHT_ATTACK' ||
            fighter.state === 'COMBO_1' ||
            fighter.state === 'COMBO_2' ||
            fighter.state === 'COMBO_3' ||
            fighter.state === 'AIR_ATTACK' ||
            fighter.state === 'HEAVY_ATTACK' ||
            fighter.state === 'THROW' ||
            fighter.state === 'SPECIAL'
          ) {
            return 3;
          }
          return 2;
        };
        return rank(a.f) - rank(b.f);
      });

    for (const entry of drawOrder) {
      const sp = sprites[entry.idx] ?? sprites[0];
      if (sp) {
        renderFighter(ctx, entry.f, sp, platforms, match.is2v2);
      }
    }

    renderDeployables(ctx, match.deployables, this.frameTick);
    renderSlashArcs(ctx, match.slashes);
    renderImpactRings(ctx, match.rings);
    renderProjectiles(ctx, match.projectiles, this.frameTick);
    renderParticles(ctx, match.particles);
    renderRainOverlay(ctx, match.rainFrames, this.frameTick);
    renderSuddenDeathWalls(ctx, match.suddenDeathWallInset, this.frameTick);
    renderFloatingTexts(ctx, match.floatingTexts);
    ctx.restore();

    // === SCREEN SPACE (CENTERED 480x270 HUD WITH UNIFORM ASPECT RATIO) ===
    const hudOffsetX = Math.round((viewW - VIEW_WIDTH) / 2);
    const flashbangOwnerTeam =
      match.flashbangOwnerIndex !== null
        ? match.fighters[match.flashbangOwnerIndex]?.teamId
        : undefined;
    const viewerTeam =
      localViewerIndex !== null ? match.fighters[localViewerIndex]?.teamId : undefined;
    const hideFlashbangForCaster =
      localViewerIndex !== null &&
      (match.flashbangOwnerIndex === localViewerIndex ||
        (flashbangOwnerTeam !== undefined && flashbangOwnerTeam === viewerTeam));

    if (!hideFlashbangForCaster && match.flashbangFrames > 0) {
      ctx.save();
      // Cover full expanded viewport width during flashbang
      ctx.scale(viewW / VIEW_WIDTH, 1);
      renderFlashbangOverlay(ctx, match.flashbangFrames, match.flashbangSource);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(hudOffsetX, 0);
    renderHud(ctx, match, sprites, this.frameTick);
    ctx.restore();
  }
}
