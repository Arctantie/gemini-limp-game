import {
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  GROUND_Y,
  HUD_HEIGHT,
  STAGE_WIDTH,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WORLD_BOTTOM,
  WORLD_TOP,
} from '../engine/constants';
import type { Fighter } from '../engine/fighter';

/** Vertically centers camera focus inside the playable area beneath the top HUD bar */
const SCREEN_ANCHOR_Y = HUD_HEIGHT + (VIEW_HEIGHT - HUD_HEIGHT) / 2; // 161

/** Padding around active fighters' bounding box in world pixels */
const PAD_X = 76;
const PAD_TOP = 84;
const PAD_BOTTOM = 24;

/**
 * Smooth, bounded 2D arcade camera that tracks the bounding box of ALL active fighters
 * in `fighters` (works seamlessly for 1v1 today and future 2v2 / 4-fighter matches).
 *
 * - Zooms in comfortably when fighters are close so sprites stay large on mobile screens.
 * - Smoothly pans and zooms out as fighters spread across the wider arena or climb platforms.
 * - Strictly clamps viewport edges inside `[0, STAGE_WIDTH] x [WORLD_TOP, WORLD_BOTTOM]`
 *   so empty out-of-bounds void is never exposed.
 */
export class ArenaCamera {
  public x = STAGE_WIDTH / 2;
  public y = GROUND_Y - 56;
  public zoom = 1.05;

  private initialized = false;

  public reset(): void {
    this.initialized = false;
  }

  public update(fighters: readonly Fighter[], instant = false, viewWidth = VIEW_WIDTH): void {
    const { targetX, targetY, targetZoom } = this.computeTarget(fighters, viewWidth);

    if (!this.initialized || instant) {
      this.x = targetX;
      this.y = targetY;
      this.zoom = targetZoom;
      this.initialized = true;
      return;
    }

    // Smooth responsive lerp (slightly faster when zooming out so nobody ever leaves frame!)
    const zoomLerp = targetZoom < this.zoom ? 0.14 : 0.085;
    const posLerp = 0.14;
    this.zoom += (targetZoom - this.zoom) * zoomLerp;
    this.x += (targetX - this.x) * posLerp;
    this.y += (targetY - this.y) * posLerp;

    // Never zoom out wider than STAGE_WIDTH so out-of-bounds void is never exposed
    const minSafeZoom = Math.max(CAMERA_MIN_ZOOM, viewWidth / STAGE_WIDTH);
    if (this.zoom < minSafeZoom) this.zoom = minSafeZoom;

    // Re-clamp post-lerp so zooming/panning transitions can never peek outside stage bounds
    const clamped = this.clampCenter(this.x, this.y, this.zoom, viewWidth);
    this.x = clamped.x;
    this.y = clamped.y;
  }

  public applyTransform(
    ctx: CanvasRenderingContext2D,
    shakeX = 0,
    shakeY = 0,
    viewWidth = VIEW_WIDTH
  ): void {
    ctx.translate(viewWidth / 2 + shakeX, SCREEN_ANCHOR_Y + shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  private computeTarget(
    fighters: readonly Fighter[],
    viewWidth: number
  ): {
    targetX: number;
    targetY: number;
    targetZoom: number;
  } {
    const minSafeZoom = Math.max(CAMERA_MIN_ZOOM, viewWidth / STAGE_WIDTH);

    // Prefer active (non-KO) fighters, falling back to all fighters if everyone is KO
    let tracked = fighters.filter((f) => f.state !== 'KO');
    if (tracked.length === 0) tracked = [...fighters];
    if (tracked.length === 0) {
      return {
        targetX: STAGE_WIDTH / 2,
        targetY: GROUND_Y - 56,
        targetZoom: Math.max(1.0, minSafeZoom),
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const f of tracked) {
      if (f.x < minX) minX = f.x;
      if (f.x > maxX) maxX = f.x;
      if (f.y < minY) minY = f.y;
      if (f.y > maxY) maxY = f.y;
    }

    const boxMinX = minX - PAD_X;
    const boxMaxX = maxX + PAD_X;
    const boxMinY = minY - PAD_TOP;
    const boxMaxY = maxY + PAD_BOTTOM;

    const spanX = Math.max(160, boxMaxX - boxMinX);
    const spanY = Math.max(110, boxMaxY - boxMinY);

    const playableH = VIEW_HEIGHT - HUD_HEIGHT;
    const zoomX = viewWidth / spanX;
    const zoomY = playableH / spanY;
    const targetZoom = Math.max(minSafeZoom, Math.min(CAMERA_MAX_ZOOM, Math.min(zoomX, zoomY)));

    const rawX = (boxMinX + boxMaxX) / 2;
    const rawY = (boxMinY + boxMaxY) / 2;
    const clamped = this.clampCenter(rawX, rawY, targetZoom, viewWidth);

    return {
      targetX: clamped.x,
      targetY: clamped.y,
      targetZoom,
    };
  }

  private clampCenter(
    cx: number,
    cy: number,
    zoom: number,
    viewWidth: number
  ): { x: number; y: number } {
    const halfViewW = viewWidth / (2 * zoom);
    const minCamX = halfViewW;
    const maxCamX = STAGE_WIDTH - halfViewW;
    const x =
      minCamX >= maxCamX ? STAGE_WIDTH / 2 : Math.max(minCamX, Math.min(maxCamX, cx));

    const worldAboveAnchor = SCREEN_ANCHOR_Y / zoom;
    const worldBelowAnchor = (VIEW_HEIGHT - SCREEN_ANCHOR_Y) / zoom;
    const minCamY = WORLD_TOP + worldAboveAnchor;
    const maxCamY = WORLD_BOTTOM - worldBelowAnchor;
    const y =
      minCamY >= maxCamY
        ? (WORLD_TOP + WORLD_BOTTOM) / 2
        : Math.max(minCamY, Math.min(maxCamY, cy));

    return { x, y };
  }
}
