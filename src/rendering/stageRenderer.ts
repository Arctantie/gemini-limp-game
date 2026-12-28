import {
  GROUND_Y,
  STAGE_HEIGHT,
  STAGE_LEFT,
  STAGE_RIGHT,
  STAGE_WIDTH,
  WORLD_BOTTOM,
  WORLD_TOP,
} from '../engine/constants';
import { getSurfaceYBelow } from '../engine/platforms';
import type { MidRoundDrop, StageId, StagePlatform } from '../engine/types';
import type { ActiveHazard } from '../stages/hazards';
import { getStageConfig } from '../stages/stages';

/**
 * Renders one of the 3 themed 8-bit retro arenas across the expanded world bounds
 * (`0..STAGE_WIDTH`, `WORLD_TOP..WORLD_BOTTOM`) plus its data-driven one-way platforms:
 * 1. "Orna's Classroom" (Physics Classroom — connected lab tables, chalkboard, lab shelves)
 * 2. "Steampunk's Lab"  (Robotics Lab — industrial workshop, lathe, CNC mill, center catwalk)
 * 3. "Nachson Class"    (English Classroom & Computer Lab — posters, back-row PCs, flat floor)
 *
 * Strictly keeps the fighting plane crisp and high-contrast so fighters stand out clearly.
 */
export function renderStage(ctx: CanvasRenderingContext2D, stageId: StageId, frameTick: number): void {
  ctx.imageSmoothingEnabled = false;
  switch (stageId) {
    case 'orna_classroom':
      renderOrnaClassroom(ctx, frameTick);
      break;
    case 'steampunk_lab':
      renderSteampunkLab(ctx, frameTick);
      break;
    case 'nachson_class':
      renderNachsonClass(ctx, frameTick);
      break;
    case 'school_cafeteria':
      renderSchoolCafeteria(ctx, frameTick);
      break;
    case 'auditorium':
      renderAuditorium(ctx, frameTick);
      break;
    case 'smoking_area':
      renderSmokingArea(ctx, frameTick);
      break;
    case 'abulafia':
      renderAbulafia(ctx, frameTick);
      break;
    case 'tiv_taam':
      renderTivTaam(ctx, frameTick);
      break;
  }

  const stage = getStageConfig(stageId);
  if (stage.platforms.length > 0) {
    renderStagePlatforms(ctx, stage.platforms, frameTick);
  }
}

/**
 * Renders a crisp 8-bit pixel-art thumbnail preview of a stage (including its platforms)
 * onto a Stage Picker canvas (e.g. 320x180).
 */
export function renderStageThumbnail(canvas: HTMLCanvasElement, stageId: StageId): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Uniformly fit the full 624px stage width into the 16:9 thumbnail showing ceiling to table skirt
  const scale = canvas.width / STAGE_WIDTH;
  const viewHWorld = canvas.height / scale; // ~351px world height
  const topY = Math.max(WORLD_TOP, STAGE_HEIGHT - viewHWorld + 14);
  ctx.scale(scale, scale);
  ctx.translate(0, -topY);
  renderStage(ctx, stageId, 42);
  ctx.restore();
}

/* ============================================================================
 * MAP 1: ORNA'S CLASSROOM (PHYSICS CLASSROOM — FIGHT ON CONNECTED LAB TABLES!)
 * ==========================================================================*/
function renderOrnaClassroom(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Classroom wall + upper ceiling acoustic panels (covers full camera headroom)
  const wallGrad = ctx.createLinearGradient(0, WORLD_TOP, 0, 206);
  wallGrad.addColorStop(0, '#0f1829');
  wallGrad.addColorStop(0.28, '#172236');
  wallGrad.addColorStop(0.68, '#1f3047');
  wallGrad.addColorStop(1, '#1a273b');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 206 - WORLD_TOP);

  // Upper ceiling acoustic grid strip (visible when camera zooms out)
  ctx.fillStyle = '#121c2e';
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 52 - WORLD_TOP);
  ctx.fillStyle = '#223450';
  ctx.fillRect(0, 48, STAGE_WIDTH, 3);
  for (let gx = 0; gx < STAGE_WIDTH; gx += 48) {
    ctx.fillRect(gx, WORLD_TOP, 1, 48 - WORLD_TOP);
  }

  // Subtle tile wainscoting on lower wall
  ctx.fillStyle = '#152031';
  ctx.fillRect(0, 166, STAGE_WIDTH, 40);
  ctx.fillStyle = '#2d4563';
  ctx.fillRect(0, 165, STAGE_WIDTH, 2);

  // Overhead fluorescent classroom tube fixtures with warm light cones across wider ceiling
  const lights = [104, 242, 382, 520];
  for (const lx of lights) {
    const cone = ctx.createRadialGradient(lx, 56, 6, lx, 118, 96);
    cone.addColorStop(0, 'rgba(220, 242, 255, 0.14)');
    cone.addColorStop(1, 'rgba(220, 242, 255, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(lx - 92, 46, 184, 144);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx - 26, 48, 52, 5);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(lx - 23, 51, 46, 2.5);
  }

  // 2. Large Green Physics Chalkboard (centered in the wider 624px classroom)
  const bw = 296;
  const bh = 96;
  const bx = Math.floor(STAGE_WIDTH / 2 - bw / 2); // 164..460
  const by = 64;
  // Wooden frame
  ctx.fillStyle = '#5c3a21';
  ctx.fillRect(bx - 5, by - 5, bw + 10, bh + 10);
  ctx.fillStyle = '#7c502f';
  ctx.fillRect(bx - 4, by - 4, bw + 8, 2);
  // Slate green surface
  ctx.fillStyle = '#153b2e';
  ctx.fillRect(bx, by, bw, bh);
  // Subtle chalk dust smudge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fillRect(bx + 18, by + 16, 86, 44);
  ctx.fillRect(bx + 178, by + 22, 92, 40);

  // Chalk physics formulas, sine wave graph, circuit diagram & pendulum sketch
  ctx.save();
  ctx.fillStyle = 'rgba(232, 248, 240, 0.85)';
  ctx.font = 'bold 6px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('F = m*a', bx + 12, by + 18);
  ctx.fillText('V = I*R', bx + 12, by + 32);
  ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
  ctx.fillText('E = mc^2', bx + 12, by + 46);
  ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.fillText('T = 2pi*sqrt(L/g)', bx + 116, by + 18);

  // Sine wave oscillation graph (middle chalkboard)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + 114, by + 56);
  ctx.lineTo(bx + 204, by + 56);
  ctx.moveTo(bx + 120, by + 30);
  ctx.lineTo(bx + 120, by + 82);
  ctx.stroke();

  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= 78; i += 2) {
    const wy = by + 56 - Math.sin((i + frameTick * 0.4) * 0.14) * 14;
    if (i === 0) ctx.moveTo(bx + 122 + i, wy);
    else ctx.lineTo(bx + 122 + i, wy);
  }
  ctx.stroke();

  // Circuit diagram (right chalkboard)
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(bx + 220, by + 30, 58, 42);
  // Resistor zig-zag
  ctx.fillStyle = '#153b2e';
  ctx.fillRect(bx + 234, by + 26, 26, 8);
  ctx.beginPath();
  ctx.moveTo(bx + 232, by + 30);
  ctx.lineTo(bx + 237, by + 25);
  ctx.lineTo(bx + 243, by + 35);
  ctx.lineTo(bx + 249, by + 25);
  ctx.lineTo(bx + 255, by + 35);
  ctx.lineTo(bx + 260, by + 30);
  ctx.stroke();
  // Battery symbol
  ctx.fillStyle = '#153b2e';
  ctx.fillRect(bx + 216, by + 44, 8, 14);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(bx + 214, by + 47, 12, 2);
  ctx.fillRect(bx + 217, by + 53, 6, 2);

  // Chalk ledge + eraser + chalk sticks
  ctx.fillStyle = '#8c5a35';
  ctx.fillRect(bx - 5, by + bh + 4, bw + 10, 4);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(bx + 28, by + bh + 2, 10, 2);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(bx + 44, by + bh + 2, 8, 2);
  ctx.fillStyle = '#334155';
  ctx.fillRect(bx + 214, by + bh, 18, 4);
  ctx.restore();

  // 3. Left & Right Lab Equipment Cabinets framing the wider classroom
  drawPhysicsShelf(ctx, 12, 70, 68, frameTick);
  drawPhysicsShelf(ctx, STAGE_WIDTH - 80, 70, 68, frameTick + 30);

  // Small periodic-table / optics wall posters above the side shelf platforms
  ctx.fillStyle = '#132238';
  ctx.fillRect(92, 76, 56, 40);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(92, 76, 56, 40);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillRect(98, 84, 44, 3);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(98, 92, 30, 3);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(98, 100, 38, 3);
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(98, 107, 24, 3);

  ctx.fillStyle = '#132238';
  ctx.fillRect(STAGE_WIDTH - 148, 76, 56, 40);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(STAGE_WIDTH - 148, 76, 56, 40);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(STAGE_WIDTH - 142, 84, 44, 3);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(STAGE_WIDTH - 142, 92, 34, 3);
  ctx.fillStyle = '#a7f3d0';
  ctx.fillRect(STAGE_WIDTH - 142, 100, 40, 3);
  ctx.fillStyle = '#f87171';
  ctx.fillRect(STAGE_WIDTH - 142, 107, 28, 3);

  // Pendulum ceiling mount bracket (visual anchor for Swinging Pendulum hazard)
  ctx.fillStyle = '#334155';
  ctx.fillRect(STAGE_WIDTH / 2 - 16, 46, 32, 7);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(STAGE_WIDTH / 2 - 4, 52, 8, 5);

  // 4. FIGHT PLANE: Connected Physics Lab Tables / Benches spanning the entire expanded arena!
  const underH = WORLD_BOTTOM - GROUND_Y;
  ctx.fillStyle = '#0e1524';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, underH);

  // Floor tiles visible under the tables
  ctx.fillStyle = '#141e30';
  ctx.fillRect(0, GROUND_Y + 18, STAGE_WIDTH, underH - 18);
  ctx.fillStyle = '#1c2940';
  for (let x = 0; x < STAGE_WIDTH; x += 32) {
    ctx.fillRect(x, GROUND_Y + 18, 1, underH);
  }

  // Lab stools tucked under the tables
  const stoolXs = [78, 198, 312, 426, 546];
  for (const sx of stoolXs) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(sx - 11, GROUND_Y + 14, 22, 4);
    ctx.fillStyle = '#475569';
    ctx.fillRect(sx - 8, GROUND_Y + 18, 3, 28);
    ctx.fillRect(sx + 5, GROUND_Y + 18, 3, 28);
    ctx.fillRect(sx - 7, GROUND_Y + 29, 14, 2);
  }

  // Connected Lab Table Legs (4 wide benches pushed end-to-end across 624px)
  const legXs = [24, 152, 166, 304, 318, 458, 472, 600];
  for (const lx of legXs) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(lx - 4, GROUND_Y + 7, 8, underH);
    ctx.fillStyle = '#475569';
    ctx.fillRect(lx - 3, GROUND_Y + 7, 2, underH);
  }

  // Table underside metal apron & power outlet strip
  ctx.fillStyle = '#243045';
  ctx.fillRect(8, GROUND_Y + 4, STAGE_WIDTH - 16, 7);
  for (const px of [92, 236, 388, 532]) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - 10, GROUND_Y + 5, 20, 5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(px - 7, GROUND_Y + 7, 3, 2);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(px + 4, GROUND_Y + 7, 3, 2);
  }

  // High-contrast Tabletop Surface (perspective top slab leading to GROUND_Y)
  const topGrad = ctx.createLinearGradient(0, 204, 0, GROUND_Y);
  topGrad.addColorStop(0, '#3e4c63');
  topGrad.addColorStop(0.55, '#334155');
  topGrad.addColorStop(1, '#263244');
  ctx.fillStyle = topGrad;
  ctx.fillRect(4, 204, STAGE_WIDTH - 8, GROUND_Y - 204);

  // Crisp bright lab-bench edge trim so feet & shadows read unmistakably
  ctx.fillStyle = '#64748b';
  ctx.fillRect(4, 204, STAGE_WIDTH - 8, 2);
  // Bench seams showing connected physics tables
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(159, 204, 2, GROUND_Y - 204 + 6);
  ctx.fillRect(311, 204, 2, GROUND_Y - 204 + 6);
  ctx.fillRect(465, 204, 2, GROUND_Y - 204 + 6);

  // Front thick bench lip
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(4, GROUND_Y, STAGE_WIDTH - 8, 2);
  ctx.fillStyle = '#475569';
  ctx.fillRect(4, GROUND_Y + 2, STAGE_WIDTH - 8, 3);
}

function drawPhysicsShelf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  tick: number
): void {
  // Back cabinet panel
  ctx.fillStyle = '#121d2e';
  ctx.fillRect(x, y, w, 90);
  ctx.strokeStyle = '#334966';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, 90);

  // Two shelves
  ctx.fillStyle = '#475569';
  ctx.fillRect(x + 2, y + 32, w - 4, 3);
  ctx.fillRect(x + 2, y + 64, w - 4, 3);

  // Top shelf: glowing flasks & prism
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(x + 10, y + 18, 9, 14);
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(x + 12, y + 12, 5, 6);

  ctx.fillStyle = '#2ec4b6';
  ctx.fillRect(x + 26, y + 20, 10, 12);
  ctx.fillStyle = '#a7f3d0';
  ctx.fillRect(x + 28, y + 14, 6, 6);

  // Mini oscilloscope with animated trace
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x + 42, y + 14, 22, 18);
  ctx.fillStyle = '#052e16';
  ctx.fillRect(x + 45, y + 17, 16, 11);
  ctx.fillStyle = '#4ade80';
  const dotY = y + 22 + Math.round(Math.sin(tick * 0.18) * 3);
  ctx.fillRect(x + 47, dotY, 12, 1.5);

  // Middle shelf: weight set + physics binders
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x + 8, y + 48, 7, 16);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x + 17, y + 45, 7, 19);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(x + 26, y + 50, 7, 14);

  // Horseshoe magnet
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x + 46, y + 48, 14, 15);
  ctx.fillStyle = '#121d2e';
  ctx.fillRect(x + 50, y + 52, 6, 12);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(x + 46, y + 60, 4, 3);
  ctx.fillRect(x + 56, y + 60, 4, 3);

  // Bottom shelf: coiled wire spool
  ctx.fillStyle = '#b45309';
  ctx.fillRect(x + 14, y + 73, 18, 12);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(x + 17, y + 75, 12, 8);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(x + 42, y + 71, 18, 14);
}

/* ============================================================================
 * MAP 2: STEAMPUNK'S LAB (ROBOTICS LAB — LATHE, CNC MILL, PEGBOARDS, CRANE)
 * ==========================================================================*/
function renderSteampunkLab(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Industrial workshop backdrop + upper steel ceiling rafters (covers full camera headroom)
  const wallGrad = ctx.createLinearGradient(0, WORLD_TOP, 0, 202);
  wallGrad.addColorStop(0, '#0d1017');
  wallGrad.addColorStop(0.28, '#14171f');
  wallGrad.addColorStop(0.65, '#1e222d');
  wallGrad.addColorStop(1, '#181b24');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 202 - WORLD_TOP);

  // Overhead industrial roof trusses & skylight grilles in headroom above I-beam
  ctx.fillStyle = '#191d28';
  for (let rx = 32; rx < STAGE_WIDTH; rx += 96) {
    ctx.fillRect(rx, WORLD_TOP, 6, 52 - WORLD_TOP);
    ctx.fillStyle = '#232938';
    ctx.fillRect(rx + 6, WORLD_TOP + 12, 42, 4);
    ctx.fillStyle = '#191d28';
  }

  // Overhead I-beam gantry rail (visual rail for Overhead Gantry Crane & Catwalk suspension!)
  ctx.fillStyle = '#2d3342';
  ctx.fillRect(0, 48, STAGE_WIDTH, 11);
  ctx.fillStyle = '#f59e0b';
  for (let x = 0; x < STAGE_WIDTH; x += 22) {
    ctx.fillRect(x, 48, 11, 3);
  }
  ctx.fillStyle = '#0f1117';
  ctx.fillRect(0, 58, STAGE_WIDTH, 2);

  // Industrial steel wall columns & rivets across wider workshop
  for (const cx of [124, 246, 378, 500]) {
    ctx.fillStyle = '#252a38';
    ctx.fillRect(cx - 5, 60, 10, 142);
    ctx.fillStyle = '#384054';
    ctx.fillRect(cx - 4, 60, 2, 142);
  }

  // 2. Center Tool Pegboard + Robot Frame Silhouette + Coiled Cables (centered at x=312)
  const pegX = 204;
  const pegW = 216;
  ctx.fillStyle = '#2b241d';
  ctx.fillRect(pegX, 70, pegW, 62);
  ctx.strokeStyle = '#5c4632';
  ctx.lineWidth = 2;
  ctx.strokeRect(pegX, 70, pegW, 62);
  // Peg dots
  ctx.fillStyle = '#18130f';
  for (let py = 76; py <= 126; py += 8) {
    for (let px = pegX + 6; px <= pegX + pegW - 6; px += 10) {
      ctx.fillRect(px, py, 2, 2);
    }
  }
  // Hanging wrenches, calipers, gears, screwdrivers on pegboard
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(pegX + 14, 80, 4, 28);
  ctx.fillRect(pegX + 12, 78, 8, 5);
  ctx.fillRect(pegX + 30, 82, 4, 24);
  ctx.fillRect(pegX + 28, 80, 8, 4);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(pegX + 48, 80, 5, 11);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(pegX + 49.5, 91, 2, 18);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(pegX + 62, 80, 5, 11);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(pegX + 63.5, 91, 2, 16);

  // Spinning brass gear decoration on pegboard
  drawPixelGear(ctx, pegX + 168, 98, 14, frameTick * 0.03, '#b45309', '#fbbf24');
  drawPixelGear(ctx, pegX + 190, 112, 10, -frameTick * 0.045, '#78350f', '#f59e0b');

  // Robot chassis silhouette standing on center workbench (x = 312)
  const rcx = STAGE_WIDTH / 2;
  ctx.fillStyle = '#141821';
  ctx.fillRect(rcx - 16, 124, 32, 46);
  ctx.fillStyle = '#334155';
  ctx.fillRect(rcx - 13, 126, 26, 20);
  ctx.fillRect(rcx - 19, 148, 38, 26);
  // Glowing robotics status LED on robot frame
  ctx.fillStyle = frameTick % 40 < 20 ? '#38bdf8' : '#f59e0b';
  ctx.fillRect(rcx - 7, 133, 5, 4);
  ctx.fillRect(rcx + 2, 133, 5, 4);

  // Coiled overhead cables
  ctx.strokeStyle = '#0f131a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 60);
  ctx.quadraticCurveTo(166, 90, 204, 60);
  ctx.moveTo(420, 60);
  ctx.quadraticCurveTo(458, 90, 496, 60);
  ctx.stroke();

  // 3. LEFT HEAVY MACHINE: Metal Lathe
  ctx.fillStyle = '#293548';
  ctx.fillRect(10, 124, 96, 78);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(10, 164, 96, 38);
  // Headstock & spinning chuck
  ctx.fillStyle = '#3b4c66';
  ctx.fillRect(14, 128, 30, 34);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(44, 137, 12, 16);
  // Rotating lathe spindle rod
  ctx.fillStyle = frameTick % 6 < 3 ? '#e2e8f0' : '#94a3b8';
  ctx.fillRect(56, 142, 36, 6);
  // Tailstock & handwheel
  ctx.fillStyle = '#475569';
  ctx.fillRect(88, 134, 14, 26);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(20, 134, 8, 8);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(32, 136, 4, 4);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(32, 143, 4, 4);

  // Drill press beside left column
  ctx.fillStyle = '#334155';
  ctx.fillRect(138, 128, 12, 74);
  ctx.fillStyle = '#475569';
  ctx.fillRect(130, 122, 26, 18);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(141, 140, 4, 18);

  // Steel parts storage rack beside right column
  ctx.fillStyle = '#1e2636';
  ctx.fillRect(442, 114, 44, 88);
  ctx.fillStyle = '#475569';
  ctx.fillRect(442, 114, 4, 88);
  ctx.fillRect(482, 114, 4, 88);
  for (const sy of [136, 162, 186]) {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(444, sy, 40, 3);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(450, sy - 11, 12, 11);
    ctx.fillStyle = '#334155';
    ctx.fillRect(466, sy - 13, 12, 13);
  }

  // 4. RIGHT HEAVY MACHINE: CNC Mill Enclosure (flush to expanded right wall)
  const cncX = STAGE_WIDTH - 106; // 518
  ctx.fillStyle = '#242f42';
  ctx.fillRect(cncX, 98, 96, 104);
  ctx.fillStyle = '#364661';
  ctx.fillRect(cncX, 98, 96, 12);
  // CNC window with glowing internal spindle
  ctx.fillStyle = '#0b1322';
  ctx.fillRect(cncX + 12, 118, 52, 46);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cncX + 12, 118, 52, 46);
  const spindleX = cncX + 34 + Math.sin(frameTick * 0.08) * 12;
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(spindleX - 3, 120, 6, 20);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(spindleX - 1, 140, 2, 7);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(cncX + 20, 149, 36, 8);
  // Control panel keypad on right of CNC
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(cncX + 70, 118, 20, 32);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(cncX + 73, 121, 14, 10);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(cncX + 73, 135, 5, 5);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(cncX + 81, 135, 5, 5);

  // 5. FIGHT PLANE: Industrial Concrete & Steel-Plate Workshop Floor
  const floorGrad = ctx.createLinearGradient(0, 202, 0, GROUND_Y);
  floorGrad.addColorStop(0, '#363c4a');
  floorGrad.addColorStop(0.55, '#2b303c');
  floorGrad.addColorStop(1, '#212630');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 202, STAGE_WIDTH, GROUND_Y - 202);

  // Floor grates aligned exactly with Pneumatic Steam Vents (172, 312, 452)
  const centerX = STAGE_WIDTH / 2;
  for (const gx of [centerX - 140, centerX, centerX + 140]) {
    ctx.fillStyle = '#12151c';
    ctx.fillRect(gx - 24, 214, 48, 12);
    ctx.fillStyle = '#475569';
    for (let sx = gx - 20; sx <= gx + 20; sx += 6) {
      ctx.fillRect(sx, 215, 3, 10);
    }
  }

  // Yellow-black industrial hazard curb along front fight line (extending to WORLD_BOTTOM)
  ctx.fillStyle = '#171a22';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, WORLD_BOTTOM - GROUND_Y);
  for (let x = 0; x < STAGE_WIDTH; x += 24) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x, GROUND_Y, 12, 4);
    ctx.fillStyle = '#14171f';
    ctx.fillRect(x + 12, GROUND_Y, 12, 4);
  }
  ctx.fillStyle = '#2d3445';
  ctx.fillRect(0, GROUND_Y + 4, STAGE_WIDTH, 2);
}

function drawPixelGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  angle: number,
  dark: string,
  light: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = dark;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2.5, -r - 2.5, 5, 5);
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18130f';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.5, r * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ============================================================================
 * MAP 3: NACHSON CLASS (ENGLISH CLASSROOM & BACK-ROW COMPUTER LAB — FLAT ARENA)
 * ==========================================================================*/
function renderNachsonClass(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Bright classroom wall + upper ceiling strip (covers full camera headroom)
  const wallGrad = ctx.createLinearGradient(0, WORLD_TOP, 0, 202);
  wallGrad.addColorStop(0, '#131d30');
  wallGrad.addColorStop(0.28, '#1e2c45');
  wallGrad.addColorStop(0.68, '#273957');
  wallGrad.addColorStop(1, '#20304a');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 202 - WORLD_TOP);

  // Ceiling molding + overhead classroom lights
  ctx.fillStyle = '#162238';
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 48 - WORLD_TOP);
  ctx.fillStyle = '#334a6e';
  ctx.fillRect(0, 47, STAGE_WIDTH, 2);
  for (const lx of [110, 312, 514]) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx - 24, 44, 48, 4);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(lx - 20, 46, 40, 2);
  }

  // Decorative English classroom banner centered across top wall
  const bannerW = 296;
  const bannerX = Math.floor(STAGE_WIDTH / 2 - bannerW / 2);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bannerX, 54, bannerW, 16);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(bannerX, 54, bannerW, 2);
  ctx.fillRect(bannerX, 68, bannerW, 2);
  ctx.font = 'bold 6px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.fillText('ENGLISH LAB • WORD WALL', STAGE_WIDTH / 2, 62);

  // Wall clock (top right)
  const clockX = STAGE_WIDTH - 36;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(clockX, 74, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(clockX, 74, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(clockX, 74);
  ctx.lineTo(clockX, 67);
  ctx.moveTo(clockX, 74);
  ctx.lineTo(clockX + 6, 76);
  ctx.stroke();

  // Left colorful English poster ("READ!")
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(18, 62, 68, 50);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 62, 68, 50);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 7px "Press Start 2P", monospace';
  ctx.fillText('READ!', 52, 76);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(30, 86, 44, 4);
  ctx.fillStyle = '#bfdbfe';
  ctx.fillRect(34, 94, 36, 3);
  ctx.fillRect(32, 100, 40, 3);

  // Center-Left Bulletin Board & Word Wall cards
  ctx.fillStyle = '#7c4d2b';
  ctx.fillRect(108, 78, 196, 54);
  ctx.fillStyle = '#a1673c';
  ctx.fillRect(112, 82, 188, 46);
  const wordCards: ReadonlyArray<[number, number, number, string]> = [
    [118, 88, 38, '#fef08a'],
    [162, 88, 44, '#bbf7d0'],
    [212, 88, 36, '#bfdbfe'],
    [254, 88, 38, '#fecaca'],
    [122, 106, 48, '#fbcfe8'],
    [176, 106, 46, '#fde68a'],
    [228, 106, 62, '#a7f3d0'],
  ];
  for (const [wx, wy, ww, col] of wordCards) {
    ctx.fillStyle = col;
    ctx.fillRect(wx, wy, ww, 13);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx + 4, wy + 5, ww - 8, 2);
    ctx.fillRect(wx + 4, wy + 9, Math.max(8, ww - 14), 1.5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(wx + ww / 2 - 1, wy + 1, 2, 2);
  }

  // Center-Right Quote / Grammar Poster ("NOUN • VERB • ADJ")
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(322, 78, 124, 54);
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 2;
  ctx.strokeRect(322, 78, 124, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 5.5px "Press Start 2P", monospace';
  ctx.fillText('A B C D E F G', 384, 91);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('NOUN • VERB', 384, 106);
  ctx.fillStyle = '#fde047';
  ctx.fillText('"WRITE BIG!"', 384, 120);

  // Far-Right Essay / Literature Poster ("ESSAYS!")
  ctx.fillStyle = '#7c3aed';
  ctx.fillRect(464, 78, 96, 54);
  ctx.strokeStyle = '#ddd6fe';
  ctx.lineWidth = 2;
  ctx.strokeRect(464, 78, 96, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 5.5px "Press Start 2P", monospace';
  ctx.fillText('ESSAYS!', 512, 92);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(478, 102, 68, 3);
  ctx.fillStyle = '#c4b5fd';
  ctx.fillRect(484, 110, 56, 3);
  ctx.fillRect(480, 117, 64, 3);

  // 2. BACK ROW OF DESKTOP COMPUTERS lined up across the expanded 624px classroom!
  ctx.fillStyle = '#475569';
  ctx.fillRect(10, 174, STAGE_WIDTH - 20, 6);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(10, 180, STAGE_WIDTH - 20, 22);

  const pcXs = [44, 110, 176, 242, 308, 374, 440, 506, 572];
  for (let i = 0; i < pcXs.length; i++) {
    const px = pcXs[i];
    // Monitor bezel
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - 19, 142, 38, 26);
    // Screen glow
    const flicker = (frameTick + i * 17) % 90 < 4;
    ctx.fillStyle = flicker ? '#7dd3fc' : i % 2 === 0 ? '#0ea5e9' : '#10b981';
    ctx.fillRect(px - 16, 145, 32, 20);
    // Pixel code / essay lines on screen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(px - 13, 148, 22, 2);
    ctx.fillRect(px - 13, 153, 16, 2);
    ctx.fillRect(px - 13, 158, 24, 2);
    // Monitor stand + keyboard
    ctx.fillStyle = '#334155';
    ctx.fillRect(px - 4, 168, 8, 6);
    ctx.fillRect(px - 12, 173, 24, 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px - 14, 175, 28, 2.5);
    // PC tower beneath desk
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px + 12, 182, 10, 18);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(px + 15, 185, 3, 2);
  }

  // 3. FIGHT PLANE: Crisp Classroom Linoleum Tile Floor (high contrast with fighters)
  const floorGrad = ctx.createLinearGradient(0, 202, 0, GROUND_Y);
  floorGrad.addColorStop(0, '#3e4c66');
  floorGrad.addColorStop(0.5, '#334057');
  floorGrad.addColorStop(1, '#283347');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 202, STAGE_WIDTH, GROUND_Y - 202);

  // Subtle tile checkerboard perspective lines across expanded 624px floor
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -3; i <= 18; i++) {
    ctx.moveTo(i * 36, 202);
    ctx.lineTo((i - 8) * 44 + STAGE_WIDTH / 2, GROUND_Y);
  }
  ctx.moveTo(0, 218);
  ctx.lineTo(STAGE_WIDTH, 218);
  ctx.stroke();

  // Crisp classroom trim line at GROUND_Y (extending to WORLD_BOTTOM)
  ctx.fillStyle = '#182133';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, WORLD_BOTTOM - GROUND_Y);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2.5);
  ctx.fillStyle = '#166534';
  ctx.fillRect(0, GROUND_Y + 2.5, STAGE_WIDTH, 2);
}

/* ============================================================================
 * MAP 4: THE SCHOOL CAFETERIA (GREEN TABLES/CHAIRS, SERVING COUNTER & MENU)
 * ==========================================================================*/
function renderSchoolCafeteria(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Bright tiled cafeteria wall + ceiling grid
  const wallGrad = ctx.createLinearGradient(0, WORLD_TOP, 0, 202);
  wallGrad.addColorStop(0, '#162632');
  wallGrad.addColorStop(0.28, '#233c46');
  wallGrad.addColorStop(0.7, '#2d4f54');
  wallGrad.addColorStop(1, '#26444a');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 202 - WORLD_TOP);

  // Bright ceiling panels & pendant lamps
  ctx.fillStyle = '#13212c';
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 48 - WORLD_TOP);
  ctx.fillStyle = '#3b646b';
  ctx.fillRect(0, 47, STAGE_WIDTH, 2);
  for (const lx of [96, 240, 384, 528]) {
    const glow = ctx.createRadialGradient(lx, 56, 4, lx, 112, 86);
    glow.addColorStop(0, 'rgba(254, 249, 195, 0.16)');
    glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 82, 46, 164, 130);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx - 22, 47, 44, 5);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(lx - 18, 50, 36, 2.5);
  }

  // Subtle tile wall grid
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 1;
  for (let wx = 0; wx < STAGE_WIDTH; wx += 32) {
    ctx.beginPath();
    ctx.moveTo(wx, 49);
    ctx.lineTo(wx, 152);
    ctx.stroke();
  }

  // 2. Back wall Menu Board (left-center) & Serving Counter (center)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(42, 62, 168, 56);
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 62, 168, 56);
  ctx.font = 'bold 6.5px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fde047';
  ctx.fillText('TODAY MENU', 54, 70);
  ctx.font = '5.5px "Press Start 2P", monospace';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('SCHNITZEL..18', 54, 84);
  ctx.fillText('PASTA......14', 54, 95);
  ctx.fillText('TOASTIE....12', 54, 106);

  // Wall School Bell (top-right — pulses subtly for Cafeteria Bell Rush!)
  const bellX = STAGE_WIDTH - 48;
  const bellY = 74;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(bellX, bellY, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.arc(bellX, bellY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(bellX - 4, bellY - 6, 4, 4);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bellX - 2, bellY - 2, 4, 4);

  // Serving Counter in the back with glass sneeze guard & warm trays
  const cntX = 236;
  const cntW = 290;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(cntX - 2, 108, cntW + 4, 52);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(cntX, 110, cntW, 48);
  // Stainless steel serving ledge + food pans
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(cntX - 4, 118, cntW + 8, 6);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(cntX - 2, 116, cntW + 4, 3);
  // Glass sneeze guard
  ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
  ctx.fillRect(cntX + 10, 92, cntW - 20, 24);
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cntX + 10, 92, cntW - 20, 24);
  // Colorful trays/dishes behind counter
  const dishColors = ['#ef4444', '#f59e0b', '#22c55e', '#facc15', '#fb923c', '#38bdf8'];
  for (let i = 0; i < 6; i++) {
    const dx = cntX + 20 + i * 44;
    ctx.fillStyle = '#475569';
    ctx.fillRect(dx, 109, 32, 7);
    ctx.fillStyle = dishColors[i];
    ctx.fillRect(dx + 3, 106, 26, 4);
  }
  // Cafeteria front panel accent stripe
  ctx.fillStyle = '#15803d';
  ctx.fillRect(cntX, 130, cntW, 24);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(cntX, 128, cntW, 3);
  ctx.font = 'bold 6px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef9c3';
  ctx.fillText('CAFETERIA COUNTER', cntX + cntW / 2, 140);

  // 3. Signature rows of FIXED GREEN CAFETERIA TABLES with ATTACHED FIXED GREEN CHAIRS!
  const tableXs = [36, 178, 320, 462];
  for (const tx of tableXs) {
    // Back fixed green chairs (4 stools attached to rear rail)
    for (let s = 0; s < 4; s++) {
      const sx = tx + 10 + s * 28;
      // Chair stem connecting to table frame
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx + 6, 176, 4, 18);
      // Fixed green molded backrest & seat
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx, 160, 16, 12);
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(sx + 1, 161, 14, 10);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(sx + 2, 162, 12, 2);
    }

    // Steel central legs anchored to cafeteria floor
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(tx + 18, 178, 8, 24);
    ctx.fillRect(tx + 96, 178, 8, 24);

    // Fixed green tabletop
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(tx - 1, 170, 124, 9);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(tx, 171, 122, 6);
    ctx.fillStyle = '#86efac';
    ctx.fillRect(tx + 1, 171, 120, 2);

    // Front attached green bench/chairs welded onto bottom rail
    ctx.fillStyle = '#334155';
    ctx.fillRect(tx + 14, 192, 94, 3);
    for (let s = 0; s < 4; s++) {
      const sx = tx + 10 + s * 28;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx, 181, 16, 10);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(sx + 1, 182, 14, 8);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(sx + 2, 182, 12, 2);
    }
  }

  // Slight animated steam wisps above the serving counter
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  for (let i = 0; i < 4; i++) {
    const wx = cntX + 55 + i * 62;
    const wy = 98 - ((frameTick * 0.4 + i * 9) % 18);
    ctx.fillRect(wx + Math.sin(frameTick * 0.08 + i) * 3, wy, 4, 6);
  }

  // 4. FIGHT PLANE: Bright high-contrast checkerboard cafeteria tiled floor
  const floorTop = 202;
  const floorH = GROUND_Y - floorTop;
  const tileW = 24;
  for (let x = 0; x < STAGE_WIDTH; x += tileW) {
    const even = Math.floor(x / tileW) % 2 === 0;
    ctx.fillStyle = even ? '#3b525a' : '#2e414a';
    ctx.fillRect(x, floorTop, tileW, floorH / 2);
    ctx.fillStyle = even ? '#273840' : '#324852';
    ctx.fillRect(x, floorTop + floorH / 2, tileW, floorH / 2);
  }
  // High-contrast crisp trim line at GROUND_Y
  ctx.fillStyle = '#142026';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, WORLD_BOTTOM - GROUND_Y);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2.5);
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, GROUND_Y + 2.5, STAGE_WIDTH, 2);
}

/* ============================================================================
 * MAP 5: THE AUDITORIUM (WOODEN STAGE, CURTAINS, SPOTLIGHTS & PODIUM)
 * ==========================================================================*/
function renderAuditorium(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Deep dark theater back wall & ceiling rigging space
  const bgGrad = ctx.createLinearGradient(0, WORLD_TOP, 0, 200);
  bgGrad.addColorStop(0, '#090910');
  bgGrad.addColorStop(0.4, '#14111d');
  bgGrad.addColorStop(1, '#1e1624');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 200 - WORLD_TOP);

  // Subtle back curtain vertical pleats
  for (let cx = 64; cx < STAGE_WIDTH - 64; cx += 24) {
    ctx.fillStyle = cx % 48 === 0 ? 'rgba(63, 21, 35, 0.35)' : 'rgba(20, 9, 15, 0.35)';
    ctx.fillRect(cx, 48, 24, 152);
  }

  // 2. Overhead Lighting Truss Rig & Sweeping Stage Spotlights!
  ctx.fillStyle = '#1f2430';
  ctx.fillRect(0, 44, STAGE_WIDTH, 8);
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 46, STAGE_WIDTH, 2);
  for (let tx = 16; tx < STAGE_WIDTH; tx += 24) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, 44);
    ctx.lineTo(tx + 12, 52);
    ctx.lineTo(tx + 24, 44);
    ctx.stroke();
  }

  const spots = [
    { x: 152, color: 'rgba(254, 240, 138, 0.14)', sway: 10 },
    { x: 312, color: 'rgba(255, 255, 255, 0.16)', sway: 6 },
    { x: 472, color: 'rgba(244, 114, 182, 0.13)', sway: -10 },
  ];
  for (let i = 0; i < spots.length; i++) {
    const sp = spots[i];
    const targetX = sp.x + Math.sin(frameTick * 0.025 + i * 1.9) * sp.sway;
    ctx.save();
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.moveTo(sp.x - 8, 56);
    ctx.lineTo(sp.x + 8, 56);
    ctx.lineTo(targetX + 54, GROUND_Y);
    ctx.lineTo(targetX - 54, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Spotlight lamp housing hanging from rig
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(sp.x - 9, 49, 18, 10);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(sp.x - 6, 56, 12, 3);
  }

  // 3. Simple Auditorium Podium in center-back (anchor for Mic Feedback hazard!)
  const px = STAGE_WIDTH / 2;
  ctx.fillStyle = '#0f1117';
  ctx.fillRect(px - 18, 158, 36, 42);
  ctx.fillStyle = '#5c3318';
  ctx.fillRect(px - 16, 160, 32, 38);
  ctx.fillStyle = '#8b5128';
  ctx.fillRect(px - 20, 156, 40, 7);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(px - 8, 170, 16, 10);
  // Gooseneck microphone
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(px + 2, 156);
  ctx.lineTo(px + 2, 146);
  ctx.lineTo(px - 3, 144);
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(px - 6, 142, 5, 4);

  // 4. Heavy Crimson Side Curtains framing left & right stage wings
  const drawCurtain = (x: number, w: number, fromLeft: boolean) => {
    ctx.fillStyle = '#4c0519';
    ctx.fillRect(x, WORLD_TOP, w, 200 - WORLD_TOP);
    for (let i = 0; i < w; i += 10) {
      ctx.fillStyle = i % 20 === 0 ? '#881337' : '#be123c';
      ctx.fillRect(x + i, WORLD_TOP, 6, 200 - WORLD_TOP);
    }
    // Gold tie-back tassel band
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x, 148, w, 6);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(fromLeft ? x + w - 8 : x + 2, 154, 6, 12);
  };
  drawCurtain(0, 56, true);
  drawCurtain(STAGE_WIDTH - 56, 56, false);

  // Upper horizontal crimson valance drape
  ctx.fillStyle = '#881337';
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 42 - WORLD_TOP);
  for (let vx = 0; vx < STAGE_WIDTH; vx += 32) {
    ctx.fillStyle = '#9f1239';
    ctx.fillRect(vx, 34, 28, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(vx, 45, 28, 2);
  }

  // 5. FIGHT PLANE: Classic Warm Wooden Auditorium Stage Planks
  const stageGrad = ctx.createLinearGradient(0, 198, 0, GROUND_Y);
  stageGrad.addColorStop(0, '#6b3f20');
  stageGrad.addColorStop(0.5, '#59331a');
  stageGrad.addColorStop(1, '#442612');
  ctx.fillStyle = stageGrad;
  ctx.fillRect(0, 198, STAGE_WIDTH, GROUND_Y - 198);

  // Plank grain lines
  ctx.strokeStyle = 'rgba(20, 10, 4, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 209);
  ctx.lineTo(STAGE_WIDTH, 209);
  ctx.moveTo(0, 220);
  ctx.lineTo(STAGE_WIDTH, 220);
  for (let i = 0; i < STAGE_WIDTH; i += 44) {
    ctx.moveTo(i, 198);
    ctx.lineTo(i - 10, GROUND_Y);
  }
  ctx.stroke();

  // Golden footlights curb along front stage edge
  ctx.fillStyle = '#180d12';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, WORLD_BOTTOM - GROUND_Y);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 3);
  for (let fx = 36; fx < STAGE_WIDTH - 20; fx += 72) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(fx, GROUND_Y + 1, 10, 3);
  }

  // 6. Dimly lit rows of red theater seats visible beyond the front stage edge!
  const rowY1 = GROUND_Y + 12;
  const rowY2 = GROUND_Y + 26;
  for (let sx = 18; sx < STAGE_WIDTH - 12; sx += 26) {
    ctx.fillStyle = '#3b0a18';
    ctx.fillRect(sx, rowY1, 18, 12);
    ctx.fillStyle = '#5c1125';
    ctx.fillRect(sx + 2, rowY1 + 2, 14, 7);
    ctx.fillStyle = '#290710';
    ctx.fillRect(sx + 10, rowY2, 18, 12);
    ctx.fillStyle = '#470c1c';
    ctx.fillRect(sx + 12, rowY2 + 2, 14, 7);
  }
}

/* ============================================================================
 * MAP 6: THE SMOKING AREA (YELLOWISH BRICK WALL, CANOPY BENCH & PAVEMENT)
 * ==========================================================================*/
function renderSmokingArea(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Outdoor late-afternoon sky behind wall & fence
  const skyGrad = ctx.createLinearGradient(0, WORLD_TOP, 0, 88);
  skyGrad.addColorStop(0, '#1e293b');
  skyGrad.addColorStop(0.55, '#334155');
  skyGrad.addColorStop(1, '#475569');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, WORLD_TOP, STAGE_WIDTH, 88 - WORLD_TOP);

  // Faint outdoor cloud bands
  ctx.fillStyle = 'rgba(203, 213, 225, 0.14)';
  const cShift = (frameTick * 0.18) % STAGE_WIDTH;
  ctx.fillRect((cShift + 80) % STAGE_WIDTH, 24, 90, 10);
  ctx.fillRect((cShift + 340) % STAGE_WIDTH, 38, 110, 12);

  // Chain-link fence railing mounted on top of the brick wall
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 62, STAGE_WIDTH, 2);
  ctx.fillRect(0, 84, STAGE_WIDTH, 2);
  for (let fx = 0; fx < STAGE_WIDTH; fx += 14) {
    ctx.beginPath();
    ctx.moveTo(fx, 62);
    ctx.lineTo(fx + 14, 86);
    ctx.moveTo(fx + 14, 62);
    ctx.lineTo(fx, 86);
    ctx.stroke();
  }
  for (let px = 40; px < STAGE_WIDTH; px += 108) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(px, 58, 5, 30);
  }

  // 2. Signature YELLOWISH BRICK WALL with subtle crisp pixel brickwork!
  const wallTop = 86;
  const wallBottom = 202;
  ctx.fillStyle = '#8a7a42';
  ctx.fillRect(0, wallTop, STAGE_WIDTH, wallBottom - wallTop);
  // Concrete coping cap along top of brick wall
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, wallTop - 4, STAGE_WIDTH, 5);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, wallTop + 1, STAGE_WIDTH, 2);

  const brickH = 12;
  const brickW = 28;
  for (let by = wallTop + 3; by < wallBottom; by += brickH) {
    const rowIdx = Math.floor((by - wallTop) / brickH);
    const offset = rowIdx % 2 === 0 ? 0 : Math.floor(brickW / 2);
    for (let bx = -offset; bx < STAGE_WIDTH; bx += brickW) {
      const shade = ((rowIdx * 7 + Math.floor(bx / brickW) * 13) & 3);
      ctx.fillStyle =
        shade === 0 ? '#b69f54' : shade === 1 ? '#a89149' : shade === 2 ? '#c2ac62' : '#9c8640';
      ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);
      ctx.fillStyle = 'rgba(255, 248, 210, 0.14)';
      ctx.fillRect(bx + 1, by + 1, brickW - 2, 2);
    }
  }

  // Dark subtle ambient shading band near ground for fighter pop
  const shadeGrad = ctx.createLinearGradient(0, 150, 0, wallBottom);
  shadeGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  shadeGrad.addColorStop(1, 'rgba(15, 23, 42, 0.42)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 150, STAGE_WIDTH, wallBottom - 150);

  // 3. Simple Angled Bench Roof/Canopy & Wooden Bench (center outdoor corner)
  const bx = 200;
  const bw = 224;
  // Steel canopy support posts
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bx + 10, 108, 7, 94);
  ctx.fillRect(bx + bw - 17, 108, 7, 94);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(bx + 12, 108, 2, 94);
  ctx.fillRect(bx + bw - 15, 108, 2, 94);

  // Simple angled corrugated canopy roof
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(bx - 16, 118);
  ctx.lineTo(bx + bw + 16, 118);
  ctx.lineTo(bx + bw + 2, 96);
  ctx.lineTo(bx - 2, 96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(bx - 12, 115);
  ctx.lineTo(bx + bw + 12, 115);
  ctx.lineTo(bx + bw, 98);
  ctx.lineTo(bx, 98);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#eab308';
  ctx.fillRect(bx - 12, 114, bw + 24, 3);

  // Bench under the canopy
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bx + 26, 166, bw - 52, 12);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(bx + 28, 168, bw - 56, 4);
  ctx.fillRect(bx + 28, 173, bw - 56, 4);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(bx + 26, 182, bw - 52, 6);
  ctx.fillStyle = '#334155';
  ctx.fillRect(bx + 36, 188, 6, 14);
  ctx.fillRect(bx + bw - 42, 188, 6, 14);

  // 4. Metal Trash Bin & Asphalt Ashtray Post (right side detail)
  const binX = 486;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(binX, 164, 28, 38);
  ctx.fillStyle = '#475569';
  ctx.fillRect(binX + 2, 166, 24, 34);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(binX + 4, 168, 4, 30);
  ctx.fillRect(binX + 12, 168, 4, 30);
  ctx.fillRect(binX + 20, 168, 4, 30);
  ctx.fillStyle = '#334155';
  ctx.fillRect(binX - 2, 160, 32, 5);

  // Small warning / corner sign on left brick wall
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(92, 124, 52, 32);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(94, 126, 48, 28);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CHILL', 118, 136);
  ctx.fillText('ZONE', 118, 146);

  // 5. FIGHT PLANE: High-contrast outdoor concrete pavement floor
  const floorGrad = ctx.createLinearGradient(0, 202, 0, GROUND_Y);
  floorGrad.addColorStop(0, '#474f59');
  floorGrad.addColorStop(0.55, '#3a424c');
  floorGrad.addColorStop(1, '#2f353d');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 202, STAGE_WIDTH, GROUND_Y - 202);

  // Concrete expansion joints
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let gx = 48; gx < STAGE_WIDTH; gx += 68) {
    ctx.moveTo(gx, 202);
    ctx.lineTo(gx - 18, GROUND_Y);
  }
  ctx.stroke();

  // Pavement curb at GROUND_Y
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, WORLD_BOTTOM - GROUND_Y);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2.5);
  ctx.fillStyle = '#854d0e';
  ctx.fillRect(0, GROUND_Y + 2.5, STAGE_WIDTH, 2);
}

/**
 * Stage 7: "Abulafia" — Nighttime street sidewalk outside the famous Kfar Saba bakery hangout.
 * Warmly lit storefront, glowing pastry display windows, bakery signage, streetlights,
 * hangout bench, and parked moped under a dark starry night sky.
 */
function renderAbulafia(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Dark night sky with stars
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 120);
  skyGrad.addColorStop(0, '#070b18');
  skyGrad.addColorStop(1, '#172038');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, 120);

  for (let i = 0; i < 24; i++) {
    const sx = (i * 53 + 17) % STAGE_WIDTH;
    const sy = 14 + ((i * 29) % 58);
    const twinkle = (frameTick + i * 11) % 60 < 12;
    ctx.fillStyle = twinkle ? '#fef08a' : 'rgba(226, 232, 240, 0.72)';
    ctx.fillRect(sx, sy, twinkle ? 2 : 1.5, twinkle ? 2 : 1.5);
  }
  // Moon
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(540, 34, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0c1326';
  ctx.beginPath();
  ctx.arc(545, 31, 11, 0, Math.PI * 2);
  ctx.fill();

  // 2. Warm stone storefront facade
  ctx.fillStyle = '#3b2b20';
  ctx.fillRect(42, 74, STAGE_WIDTH - 84, 130);
  ctx.fillStyle = '#4e3828';
  ctx.fillRect(42, 74, STAGE_WIDTH - 84, 14);
  // Subtle brick lines
  ctx.fillStyle = 'rgba(20, 12, 8, 0.25)';
  for (let by = 92; by < 200; by += 12) {
    ctx.fillRect(42, by, STAGE_WIDTH - 84, 1);
  }

  // Awning stripes (warm terracotta & cream)
  for (let ax = 54; ax < STAGE_WIDTH - 54; ax += 24) {
    ctx.fillStyle = ((ax - 54) / 24) % 2 === 0 ? '#b91c1c' : '#fef3c7';
    ctx.fillRect(ax, 108, 24, 18);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(ax, 122, 24, 4);
  }

  // Glowing "ABULAFIA" bakery sign above awning
  ctx.fillStyle = '#1c110a';
  ctx.fillRect(202, 78, 220, 26);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.strokeRect(204, 80, 216, 22);
  ctx.font = 'bold 11px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('ABULAFIA', 312, 91);

  // Glowing bakery display windows with pixel pastries/pitas
  const winXs = [78, 396];
  for (const wx of winXs) {
    const wGrad = ctx.createLinearGradient(wx, 130, wx, 186);
    wGrad.addColorStop(0, '#fef08a');
    wGrad.addColorStop(0.5, '#f59e0b');
    wGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = wGrad;
    ctx.fillRect(wx, 130, 148, 56);
    ctx.strokeStyle = '#1c110a';
    ctx.lineWidth = 3;
    ctx.strokeRect(wx, 130, 148, 56);
    // Display shelves stacked with breads/pastries
    ctx.fillStyle = '#78350f';
    ctx.fillRect(wx + 4, 154, 140, 3);
    ctx.fillRect(wx + 4, 172, 140, 3);
    for (let px = wx + 12; px < wx + 136; px += 18) {
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px, 146, 12, 8);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(px + 2, 147, 8, 3);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(px + 2, 165, 11, 7);
    }
  }

  // Central warmly glowing entrance doors
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(274, 130, 76, 74);
  ctx.fillStyle = '#7c2d12';
  ctx.fillRect(270, 126, 84, 5);
  ctx.fillRect(270, 126, 5, 78);
  ctx.fillRect(349, 126, 5, 78);
  ctx.fillRect(310, 130, 4, 74);

  // Soft warm streetlamps casting light pools
  for (const lx of [28, 596]) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(lx - 3, 52, 6, 154);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(lx - 8, 48, 16, 7);
    const pool = ctx.createRadialGradient(lx, 56, 4, lx, 150, 96);
    pool.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
    pool.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(lx - 96, 48, 192, 180);
  }

  // Hangout wooden bench (left) & parked moped (right)
  ctx.fillStyle = '#78350f';
  ctx.fillRect(108, 182, 58, 7);
  ctx.fillRect(114, 189, 5, 15);
  ctx.fillRect(155, 189, 5, 15);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(468, 188, 14, 14);
  ctx.fillRect(496, 188, 14, 14);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(470, 178, 36, 12);
  ctx.fillRect(498, 166, 6, 14);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(504, 168, 4, 5);

  // 3. FIGHT PLANE: Warmly lit sidewalk pavement
  const floorGrad = ctx.createLinearGradient(0, 202, 0, GROUND_Y);
  floorGrad.addColorStop(0, '#574b42');
  floorGrad.addColorStop(1, '#362e29');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 202, STAGE_WIDTH, GROUND_Y - 202);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
  ctx.fillRect(250, 202, 124, GROUND_Y - 202);

  // Sidewalk curb
  ctx.fillStyle = '#1c1816';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, WORLD_BOTTOM - GROUND_Y);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2.5);
}

/**
 * Stage 8: "Outside Tiv Taam" — Late-night 24/7 supermarket parking lot in Ra'anana.
 * Bright fluorescent storefront, glowing "TIV TAAM 24/7" sign, sliding glass doors,
 * parking space lines, streetlamps, parked cars, and shopping-cart corral.
 */
function renderTivTaam(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Late-night sky with subtle stars
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 108);
  skyGrad.addColorStop(0, '#040712');
  skyGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, 108);

  for (let i = 0; i < 20; i++) {
    const sx = (i * 61 + 23) % STAGE_WIDTH;
    const sy = 10 + ((i * 23) % 48);
    ctx.fillStyle = (frameTick + i * 7) % 50 < 8 ? '#7dd3fc' : 'rgba(226, 232, 240, 0.65)';
    ctx.fillRect(sx, sy, 1.5, 1.5);
  }

  // 2. Supermarket facade (cool bright white/slate)
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(36, 72, STAGE_WIDTH - 72, 118);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(36, 72, STAGE_WIDTH - 72, 32);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(36, 100, STAGE_WIDTH - 72, 4);

  // Glowing "TIV TAAM 24/7" sign
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(156, 76, 312, 22);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(158, 78, 308, 18);
  ctx.font = 'bold 9.5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('TIV TAAM 24/7', 312, 87);

  // Bright fluorescent glass storefront windows & automatic sliding doors
  for (const wx of [58, 392]) {
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(wx, 116, 174, 62);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
    ctx.fillRect(wx, 116, 174, 24);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(wx, 116, 174, 62);
    for (let mx = wx + 44; mx < wx + 170; mx += 44) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(mx, 116, 2.5, 62);
    }
  }
  // Sliding glass entrance doors
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(262, 118, 100, 72);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.strokeRect(262, 118, 100, 72);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(310, 118, 3, 72);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(294, 108, 36, 9);
  ctx.font = 'bold 5px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('OPEN', 312, 113);

  // Parked cars in background (left & right edges)
  const cars = [
    { x: 64, color: '#dc2626' },
    { x: 500, color: '#64748b' },
  ];
  for (const car of cars) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(car.x, 168, 58, 22);
    ctx.fillStyle = car.color;
    ctx.fillRect(car.x + 2, 170, 54, 14);
    ctx.fillRect(car.x + 12, 160, 34, 11);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(car.x + 15, 162, 28, 7);
    ctx.fillStyle = '#111827';
    ctx.fillRect(car.x + 6, 184, 10, 8);
    ctx.fillRect(car.x + 42, 184, 10, 8);
  }

  // Shopping-cart corral
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(184, 170, 54, 20);
  for (let cx = 190; cx < 230; cx += 14) {
    ctx.strokeRect(cx, 174, 12, 12);
  }

  // Bright parking lot streetlamps
  for (const lx of [152, 312, 472]) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(lx - 2, 36, 4, 154);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(lx - 9, 34, 18, 5);
    const glow = ctx.createRadialGradient(lx, 42, 4, lx, 148, 86);
    glow.addColorStop(0, 'rgba(224, 242, 254, 0.25)');
    glow.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 86, 36, 172, 190);
  }

  // 3. FIGHT PLANE: Dark asphalt parking lot with yellow/white parking space lines
  const lotGrad = ctx.createLinearGradient(0, 190, 0, GROUND_Y);
  lotGrad.addColorStop(0, '#1e2430');
  lotGrad.addColorStop(1, '#2b3242');
  ctx.fillStyle = lotGrad;
  ctx.fillRect(0, 190, STAGE_WIDTH, GROUND_Y - 190);

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let px = 62; px < STAGE_WIDTH; px += 92) {
    ctx.moveTo(px, 190);
    ctx.lineTo(px - 26, GROUND_Y);
  }
  ctx.stroke();

  // Curb edge at GROUND_Y
  ctx.fillStyle = '#0f141e';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, WORLD_BOTTOM - GROUND_Y);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2.5);
}

/* ============================================================================
 * DATA-DRIVEN ONE-WAY PLATFORMS RENDERER (LAB SHELVES & INDUSTRIAL CATWALK)
 * ==========================================================================*/
export function renderStagePlatforms(
  ctx: CanvasRenderingContext2D,
  platforms: readonly StagePlatform[],
  frameTick: number
): void {
  for (const plat of platforms) {
    const x = Math.round(plat.x);
    const y = Math.round(plat.y);
    const w = Math.round(plat.width);

    if (plat.style === 'lab_shelf') {
      // Wall-mounted Physics Lab Shelf (Orna's Classroom)
      // Heavy steel wall-mount L-brackets beneath shelf
      const bracketXs = [x + 12, x + w - 18];
      for (const bx of bracketXs) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 1, y + 6, 8, 13);
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx, y + 7, 6, 11);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(bx + 1, y + 8, 2, 7);
        // Diagonal brace strut
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx + 5, y + 8, 3, 5);
      }

      // Drop shadow cast on classroom wall behind shelf
      ctx.fillStyle = 'rgba(6, 10, 22, 0.45)';
      ctx.fillRect(x + 2, y + 8, w - 4, 4);

      // Dark pixel outline + slate bench body
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 1, y - 1, w + 2, 9);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y + 2, w, 5);
      // Crisp bright walkable top edge (high-contrast landing cue!)
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(x, y, w, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 2, y + 2, w - 4, 1.5);
      // Rivet bolts + glowing lab LED indicator on front rail
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x + 4, y + 4, 2, 2);
      ctx.fillRect(x + w - 6, y + 4, 2, 2);
      ctx.fillStyle = frameTick % 60 < 30 ? '#38bdf8' : '#7dd3fc';
      ctx.fillRect(Math.round(x + w / 2 - 4), y + 4, 8, 2);
    } else if (plat.style === 'catwalk') {
      // Suspended Industrial Metal Catwalk (Steampunk's Lab)
      // Vertical steel suspension chains anchoring up to overhead gantry I-beam (y = 58)
      const chainXs = [x + 12, x + w - 12];
      for (const cx of chainXs) {
        ctx.fillStyle = '#0f1117';
        ctx.fillRect(cx - 2, 58, 4, y - 58);
        ctx.fillStyle = '#64748b';
        for (let cy = 60; cy < y; cy += 6) {
          ctx.fillRect(cx - 1, cy, 2, 4);
        }
        // Shackle bracket where chain bolts onto catwalk
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 3, y - 4, 6, 4);
      }

      // Shadow underside + dark I-beam girder frame
      ctx.fillStyle = '#0f1117';
      ctx.fillRect(x - 1, y - 1, w + 2, 11);
      ctx.fillStyle = '#252b38';
      ctx.fillRect(x, y + 3, w, 6);

      // Industrial open steel grating cells along girder face
      ctx.fillStyle = '#12161f';
      for (let gx = x + 6; gx < x + w - 8; gx += 12) {
        ctx.fillRect(gx, y + 4, 8, 4);
      }

      // Crisp metallic grated walking deck on top (high-contrast landing cue!)
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x, y, w, 2);
      // Yellow-black caution stripes tucked cleanly just below the top lip
      for (let sx = x; sx < x + w; sx += 12) {
        const sw = Math.min(6, x + w - sx);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(sx, y + 2, sw, 2);
        if (sx + 6 < x + w) {
          ctx.fillStyle = '#14171f';
          ctx.fillRect(sx + 6, y + 2, Math.min(6, x + w - (sx + 6)), 2);
        }
      }
      // Subtle rivets at beam ends
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x + 2, y + 5, 2, 2);
      ctx.fillRect(x + w - 4, y + 5, 2, 2);
    } else if (plat.style === 'bakery_awning') {
      // Striped Abulafia Bakery Awning Ledge (warm amber/cream/brick-red against night sky)
      // Subtle warm glow cast downward toward the bakery street
      const glowPulse = 0.14 + Math.sin(frameTick * 0.08) * 0.03;
      ctx.fillStyle = `rgba(251, 146, 60, ${glowPulse.toFixed(3)})`;
      ctx.fillRect(x + 4, y + 10, w - 8, 12);

      // Wrought-iron scroll mounting brackets under awning
      for (const bx of [x + 14, x + w - 20]) {
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(bx - 1, y + 9, 7, 11);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(bx, y + 10, 5, 8);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(bx + 1, y + 11, 2, 5);
      }

      // Dark pixel outline + striped awning body
      ctx.fillStyle = '#1c1008';
      ctx.fillRect(x - 1, y - 1, w + 2, 12);
      const stripeW = 12;
      for (let sx = x; sx < x + w; sx += stripeW) {
        const sw = Math.min(stripeW, x + w - sx);
        const isCream = Math.floor((sx - x) / stripeW) % 2 === 0;
        ctx.fillStyle = isCream ? '#fef3c7' : '#b45309';
        ctx.fillRect(sx, y + 2, sw, 6);
        // Scalloped hanging awning trim
        ctx.fillStyle = isCream ? '#fde68a' : '#92400e';
        ctx.fillRect(sx + 1, y + 8, Math.max(2, sw - 2), 3);
      }

      // Crisp cream/amber top landing lip (high-contrast readability against night)
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(x, y, w, 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x, y + 2, w, 1);

      // Warm fairy-light bulbs glowing along awning edge
      for (let lx = x + 10; lx < x + w - 8; lx += 22) {
        const warm = (frameTick + lx) % 48 < 24;
        ctx.fillStyle = warm ? '#fef08a' : '#fb923c';
        ctx.fillRect(lx, y + 9, 2, 2);
      }
    } else if (plat.style === 'pita_counter') {
      // Stainless-Steel Abulafia Pita Prep Counter (lower right shelf)
      // Shadow underside + brick-warm under-glow
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.fillRect(x + 6, y + 10, w - 12, 9);

      // Twin support struts hinting at counter mount
      for (const sx of [x + 16, x + w - 22]) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(sx - 1, y + 8, 8, 10);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(sx, y + 9, 6, 8);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(sx + 1, y + 9, 2, 6);
      }

      // Counter frame outline + brushed stainless body
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 1, y - 1, w + 2, 11);
      ctx.fillStyle = '#475569';
      ctx.fillRect(x, y + 2, w, 7);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x + 2, y + 3, w - 4, 2);

      // Warm glowing amber bakery heat-lamp strip underneath front lip
      ctx.fillStyle = frameTick % 40 < 20 ? '#fbbf24' : '#f59e0b';
      ctx.fillRect(x + 6, y + 7, w - 12, 1.5);

      // Crisp cream/white marble prep top edge (unmistakable walkable surface)
      ctx.fillStyle = '#fefce8';
      ctx.fillRect(x, y, w, 2);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(x + 3, y + 5, 3, 2);
      ctx.fillRect(x + w - 6, y + 5, 3, 2);
    } else if (plat.style === 'lot_crate') {
      // Tiv Taam Stacked Parking-Lot Delivery Crates (low flanking ledges)
      // Dark outline + deep asphalt-blue crate deck
      ctx.fillStyle = '#020617';
      ctx.fillRect(x - 1, y - 1, w + 2, 12);
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(x, y + 3, w, 7);

      // Slatted plastic delivery-crate grid across face
      for (let gx = x + 4; gx < x + w - 6; gx += 11) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(gx, y + 5, 7, 4);
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(gx + 1, y + 5, 5, 1.5);
      }

      // High-contrast yellow/black parking-bumper curb edge just under top deck
      for (let sx = x; sx < x + w; sx += 12) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(sx, y + 2, Math.min(6, x + w - sx), 2);
        if (sx + 6 < x + w) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(sx + 6, y + 2, Math.min(6, x + w - (sx + 6)), 2);
        }
      }

      // Cool bright cyan-white walkable top surface (pops against dark asphalt night)
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x, y, w, 2);
    } else if (plat.style === 'lot_gantry') {
      // Tiv Taam Elevated 24/7 Supermarket Neon Overhang / Sign Gantry (center high ledge)
      // Subtle downward neon wash so mid-screen ground stays super readable
      const neonPulse = 0.12 + Math.sin(frameTick * 0.1) * 0.04;
      ctx.fillStyle = `rgba(56, 189, 248, ${neonPulse.toFixed(3)})`;
      ctx.fillRect(x + 6, y + 10, w - 12, 14);

      // Thin steel side brackets anchoring to storefront fascia
      for (const sx of [x + 14, x + w - 18]) {
        ctx.fillStyle = '#020617';
        ctx.fillRect(sx - 1, y + 9, 6, 10);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(sx, y + 10, 4, 8);
      }

      // Dark housing + cool navy gantry body
      ctx.fillStyle = '#020617';
      ctx.fillRect(x - 1, y - 1, w + 2, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x, y + 2, w, 8);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(x + 2, y + 3, w - 4, 5);

      // Lit neon tube bar running along gantry face
      ctx.fillStyle = frameTick % 50 < 25 ? '#38bdf8' : '#7dd3fc';
      ctx.fillRect(x + 8, y + 5, w - 16, 2);
      // Small crimson "24/7" beacon accent lights at outer ends
      ctx.fillStyle = frameTick % 36 < 18 ? '#f43f5e' : '#fb7185';
      ctx.fillRect(x + 3, y + 4, 3, 4);
      ctx.fillRect(x + w - 6, y + 4, 3, 4);

      // Crisp bright white-cyan landing edge
      ctx.fillStyle = '#f0f9ff';
      ctx.fillRect(x, y, w, 2);
    }
  }
}

/* ============================================================================
 * STAGE HAZARDS RENDERER (ALL 9 TELEGRAPHED & ACTIVE HAZARDS)
 * ==========================================================================*/
export function renderStageHazards(
  ctx: CanvasRenderingContext2D,
  hazards: ActiveHazard[],
  frameTick: number
): void {
  for (const h of hazards) {
    const flash = frameTick % 8 < 4;

    if (h.kind === 'PENDULUM') {
      const pivotX = STAGE_WIDTH / 2;
      const pivotY = 54;
      if (h.phase === 'TELEGRAPH') {
        // Dotted arc warning path across upper/mid arena
        ctx.save();
        ctx.strokeStyle = flash ? '#fde047' : 'rgba(253, 224, 71, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 124, Math.PI * 0.5 - 0.96, Math.PI * 0.5 + 0.96);
        ctx.stroke();
        ctx.setLineDash([]);
        drawWarningTag(ctx, pivotX, 114, '! PENDULUM !', '#fde047', flash);
        ctx.restore();
      } else {
        // Steel cable + heavy brass pendulum bob
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pivotX, pivotY);
        ctx.lineTo(h.x, h.y);
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(h.x, h.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(h.x, h.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(h.x - 5, h.y - 6, 4, 4);
        ctx.restore();
      }
    } else if (h.kind === 'CIRCUIT_SPARK') {
      const left = h.x - h.width / 2;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(250, 204, 21, 0.35)' : 'rgba(56, 189, 248, 0.2)';
        ctx.fillRect(left, GROUND_Y - 6, h.width, 8);
        ctx.strokeStyle = flash ? '#facc15' : '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(left, GROUND_Y - 10, h.width, 12);
        drawWarningTag(ctx, h.x, GROUND_Y - 24, '! VOLT !', '#facc15', flash);
      } else {
        // Electric tabletop arc!
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.fillRect(left, GROUND_Y - 26, h.width, 26);
        ctx.strokeStyle = flash ? '#ffffff' : '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let sx = left; sx <= left + h.width; sx += 8) {
          const sy = GROUND_Y - 4 - ((Math.floor(sx + frameTick * 5) * 13) % 20);
          if (sx === left) ctx.moveTo(sx, GROUND_Y - 2);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    } else if (h.kind === 'AIR_TRACK') {
      const left = h.x - h.width / 2;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(125, 211, 252, 0.32)' : 'rgba(125, 211, 252, 0.14)';
        ctx.fillRect(left, GROUND_Y - 4, h.width, 5);
        drawWarningTag(ctx, h.x, GROUND_Y - 18, 'AIR-TRACK', '#7dd3fc', flash);
      } else {
        // Glowing frictionless cyan air-track pad
        ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
        ctx.fillRect(left, GROUND_Y - 5, h.width, 6);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(left, GROUND_Y - 4, h.width, 2);
        // Animated air jets rising slightly
        ctx.fillStyle = 'rgba(224, 242, 254, 0.75)';
        for (let ax = left + 8; ax < left + h.width - 6; ax += 14) {
          const jetH = 3 + ((frameTick + Math.floor(ax)) % 5);
          ctx.fillRect(ax, GROUND_Y - 4 - jetH, 2, jetH);
        }
      }
    } else if (h.kind === 'LATHE_SPRAY') {
      const startX = h.direction === 1 ? STAGE_LEFT : STAGE_RIGHT - h.width;
      const edgeX = h.direction === 1 ? STAGE_LEFT + 6 : STAGE_RIGHT - 6;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(249, 115, 22, 0.34)' : 'rgba(249, 115, 22, 0.14)';
        ctx.fillRect(startX, GROUND_Y - 40, h.width, 24);
        drawWarningTag(ctx, edgeX + h.direction * 34, GROUND_Y - 52, '! SPARKS !', '#fb923c', flash);
      } else {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.28)';
        ctx.fillRect(startX, GROUND_Y - 40, h.width, 24);
        for (let i = 0; i < 18; i++) {
          const p = ((frameTick * 6 + i * 19) % h.width);
          const sx = h.direction === 1 ? startX + p : startX + h.width - p;
          const sy = GROUND_Y - 36 + Math.sin(i * 2.1 + frameTick * 0.4) * 9;
          ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#f97316';
          ctx.fillRect(sx, sy, 5, 2);
        }
      }
    } else if (h.kind === 'STEAM_VENT') {
      const left = h.x - h.width / 2;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(226, 232, 240, 0.4)' : 'rgba(245, 158, 11, 0.25)';
        ctx.fillRect(left, GROUND_Y - 12, h.width, 12);
        drawWarningTag(ctx, h.x, GROUND_Y - 26, '! STEAM !', '#e2e8f0', flash);
      } else {
        // Vertical pressurized steam column (launches cleanly through the industrial catwalk!)
        const grad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y - 134);
        grad.addColorStop(0, 'rgba(241, 245, 249, 0.85)');
        grad.addColorStop(0.65, 'rgba(203, 213, 225, 0.48)');
        grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(left, GROUND_Y - 134, h.width, 134);
        // Rising steam puffs
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 8; i++) {
          const py = GROUND_Y - ((frameTick * 5 + i * 18) % 126);
          const px = left + 4 + ((i * 11) % Math.max(8, h.width - 12));
          ctx.fillRect(px, py, 6, 4);
        }
      }
    } else if (h.kind === 'GANTRY_CRANE') {
      if (h.phase === 'TELEGRAPH') {
        const edgeX = h.direction === 1 ? STAGE_LEFT + 34 : STAGE_RIGHT - 34;
        ctx.strokeStyle = flash ? '#fbbf24' : 'rgba(251, 191, 36, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(STAGE_LEFT, 148);
        ctx.lineTo(STAGE_RIGHT, 148);
        ctx.stroke();
        ctx.setLineDash([]);
        drawWarningTag(ctx, edgeX, 134, h.direction === 1 ? 'CRANE >>' : '<< CRANE', '#fbbf24', flash);
      } else {
        // Overhead trolley on I-beam + chain + steel robotic crate hook
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(h.x - 10, 50, 20, 8);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(h.x, 58);
        ctx.lineTo(h.x, h.y - 12);
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(h.x - 15, h.y - 13, 30, 24);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(h.x - 13, h.y - 11, 26, 20);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(h.x - 9, h.y - 7, 18, 12);
        // Subtle shadow on floor
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(h.x - 14, GROUND_Y - 2, 28, 3);
      }
    } else if (h.kind === 'COMPUTER_SURGE') {
      const left = h.x - h.width / 2;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(56, 189, 248, 0.35)' : 'rgba(168, 85, 247, 0.2)';
        ctx.fillRect(left, GROUND_Y - 76, h.width, 76);
        ctx.strokeStyle = flash ? '#38bdf8' : '#c084fc';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(left, GROUND_Y - 76, h.width, 76);
        drawWarningTag(ctx, h.x, GROUND_Y - 86, '! PC SURGE !', '#38bdf8', flash);
      } else {
        // Electric glitch surge pillar from back-row computer monitor
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.fillRect(left, GROUND_Y - 76, h.width, 76);
        for (let r = 0; r < 6; r++) {
          const gy = GROUND_Y - 72 + r * 12;
          const shift = ((frameTick * 3 + r * 7) % 10) - 5;
          ctx.fillStyle = r % 2 === 0 ? '#38bdf8' : '#f472b6';
          ctx.fillRect(left + 4 + shift, gy, h.width - 8, 4);
        }
      }
    } else if (h.kind === 'ROLLING_CHAIR') {
      if (h.phase === 'TELEGRAPH') {
        const edgeX = h.direction === 1 ? STAGE_LEFT + 34 : STAGE_RIGHT - 34;
        drawWarningTag(ctx, edgeX, GROUND_Y - 28, h.direction === 1 ? 'CHAIR >>' : '<< CHAIR', '#4ade80', flash);
      } else {
        // Rolling classroom office chair zipping horizontally
        const cx = h.x;
        const cy = GROUND_Y;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 12, cy - 4, 24, 3);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx - 2, cy - 14, 4, 11);
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(cx - 13, cy - 18, 26, 6);
        // Backrest on trailing side
        const backX = h.direction === 1 ? cx - 13 : cx + 7;
        ctx.fillRect(backX, cy - 32, 6, 16);
        // Wheels
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(cx - 11, cy - 3, 4, 3);
        ctx.fillRect(cx + 7, cy - 3, 4, 3);
      }
    } else if (h.kind === 'TEXTBOOK_DROP') {
      if (h.phase === 'TELEGRAPH') {
        // Expanding floor target shadow before textbook stack falls
        const r = 10 + h.progress * 14;
        ctx.fillStyle = flash ? 'rgba(250, 204, 21, 0.45)' : 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.ellipse(h.x, GROUND_Y, r, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        drawWarningTag(ctx, h.x, GROUND_Y - 22, '! POP QUIZ !', '#fde047', flash);
      } else {
        // Tumbling pixel stack of textbooks & quiz papers
        const bx = h.x;
        const by = h.y;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 15, by - 25, 30, 25);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(bx - 14, by - 24, 28, 7);
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(bx - 13, by - 16, 26, 7);
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(bx - 14, by - 8, 28, 7);
        // White pages
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(bx - 11, by - 22, 22, 2);
        ctx.fillRect(bx - 10, by - 14, 20, 2);
        ctx.fillRect(bx - 11, by - 6, 22, 2);
      }
    } else if (h.kind === 'SPILLED_DRINK') {
      const left = h.x - h.width / 2;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(56, 189, 248, 0.32)' : 'rgba(250, 204, 21, 0.2)';
        ctx.fillRect(left, GROUND_Y - 5, h.width, 6);
        drawWarningTag(ctx, h.x, GROUND_Y - 19, '! SPILL !', '#38bdf8', flash);
      } else {
        // Glossy bright spilled soda/juice puddle
        ctx.fillStyle = 'rgba(249, 115, 22, 0.48)';
        ctx.beginPath();
        ctx.ellipse(h.x, GROUND_Y - 2, h.width / 2, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
        ctx.fillRect(left + 14, GROUND_Y - 4, h.width - 28, 2);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(h.x - 16, GROUND_Y - 7, 6, 3);
      }
    } else if (h.kind === 'LUNCH_TRAY') {
      if (h.phase === 'TELEGRAPH') {
        const edgeX = h.direction === 1 ? STAGE_LEFT + 34 : STAGE_RIGHT - 34;
        ctx.strokeStyle = flash ? '#4ade80' : 'rgba(74, 222, 128, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(STAGE_LEFT, GROUND_Y - 38);
        ctx.lineTo(STAGE_RIGHT, GROUND_Y - 38);
        ctx.stroke();
        ctx.setLineDash([]);
        drawWarningTag(ctx, edgeX, GROUND_Y - 52, h.direction === 1 ? 'TRAY >>' : '<< TRAY', '#4ade80', flash);
      } else {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-17, -6, 34, 10);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(-16, -5, 32, 8);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-12, -4, 10, 5);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(1, -4, 9, 5);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(11, -3, 4, 4);
        ctx.restore();
      }
    } else if (h.kind === 'FOOD_CART') {
      if (h.phase === 'TELEGRAPH') {
        const edgeX = h.direction === 1 ? STAGE_LEFT + 44 : STAGE_RIGHT - 44;
        drawWarningTag(ctx, edgeX, GROUND_Y - 34, h.direction === 1 ? 'BELL! CART >>' : '<< BELL! CART', '#fde047', flash);
      } else {
        const cx = h.x;
        const cy = GROUND_Y;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 21, cy - 34, 42, 28);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 20, cy - 33, 40, 26);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx - 18, cy - 21, 36, 4);
        // Trays/bowls stacked on food cart
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(cx - 14, cy - 30, 12, 7);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(cx + 2, cy - 30, 12, 7);
        // Push handle & wheels
        ctx.fillStyle = '#475569';
        ctx.fillRect(h.direction === 1 ? cx - 23 : cx + 20, cy - 40, 3, 14);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 17, cy - 6, 8, 6);
        ctx.fillRect(cx + 9, cy - 6, 8, 6);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 15, cy - 4, 4, 2);
        ctx.fillRect(cx + 11, cy - 4, 4, 2);
      }
    } else if (h.kind === 'MIC_FEEDBACK') {
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? '#f43f5e' : '#fef08a';
        ctx.beginPath();
        ctx.arc(h.x, 144, flash ? 10 : 7, 0, Math.PI * 2);
        ctx.fill();
        drawWarningTag(ctx, h.x, 124, '! MIC RING !', '#f43f5e', flash);
      } else {
        const r = h.width / 2;
        ctx.save();
        ctx.strokeStyle = flash ? '#ffffff' : '#f43f5e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 8, r, Math.min(34, 16 + r * 0.14), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 8, Math.max(4, r - 6), Math.min(28, 12 + r * 0.12), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (h.kind === 'SPOTLIGHT_FLARE') {
      const left = h.x - h.width / 2;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(254, 240, 138, 0.25)' : 'rgba(254, 240, 138, 0.12)';
        ctx.fillRect(left, 56, h.width, GROUND_Y - 56);
        ctx.strokeStyle = flash ? '#fef08a' : '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(left, 56, h.width, GROUND_Y - 56);
        drawWarningTag(ctx, h.x, GROUND_Y - 82, '! SPOTLIGHT !', '#fef08a', flash);
      } else {
        const grad = ctx.createLinearGradient(0, 56, 0, GROUND_Y);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
        grad.addColorStop(0.55, 'rgba(254, 240, 138, 0.56)');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0.42)');
        ctx.fillStyle = grad;
        ctx.fillRect(left, 56, h.width, GROUND_Y - 56);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(left + h.width * 0.3, 56, h.width * 0.4, GROUND_Y - 56);
      }
    } else if (h.kind === 'SANDBAG_DROP') {
      if (h.phase === 'TELEGRAPH') {
        const r = 10 + h.progress * 14;
        ctx.fillStyle = flash ? 'rgba(245, 158, 11, 0.45)' : 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.ellipse(h.x, GROUND_Y, r, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        drawWarningTag(ctx, h.x, GROUND_Y - 22, '! SANDBAG !', '#f59e0b', flash);
      } else {
        const bx = h.x;
        const by = h.y;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 15, by - 28, 30, 28);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(bx - 13, by - 26, 26, 24);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(bx - 11, by - 24, 22, 18);
        // Sandbag tie strap
        ctx.fillStyle = '#eab308';
        ctx.fillRect(bx - 13, by - 16, 26, 3);
      }
    } else if (h.kind === 'PATROL_FLASHLIGHT') {
      if (h.phase === 'TELEGRAPH') {
        const edgeX = h.direction === 1 ? STAGE_LEFT + 44 : STAGE_RIGHT - 44;
        drawWarningTag(ctx, edgeX, GROUND_Y - 56, h.direction === 1 ? '! TEACHER >>' : '<< TEACHER !', '#fde047', flash);
      } else {
        // Sweeping golden flashlight beam at standing head/torso height (duck/block to stay under it!)
        ctx.save();
        const beamGrad = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, 34);
        beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        beamGrad.addColorStop(0.55, 'rgba(254, 240, 138, 0.52)');
        beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 20, 0, Math.PI * 2);
        ctx.stroke();
        drawWarningTag(ctx, h.x, h.y - 32, 'DUCK!', '#fde047', flash);
        ctx.restore();
      }
    } else if (h.kind === 'SMOKE_CLOUD') {
      if (h.phase === 'TELEGRAPH') {
        const edgeX = h.direction === 1 ? STAGE_LEFT + 42 : STAGE_RIGHT - 42;
        drawWarningTag(ctx, edgeX, GROUND_Y - 46, 'SMOKE HAZE', '#cbd5e1', flash);
      } else {
        ctx.save();
        ctx.fillStyle = 'rgba(203, 213, 225, 0.42)';
        const puffs = [
          [-32, -18, 26],
          [-10, -34, 30],
          [16, -24, 28],
          [34, -14, 22],
          [0, -14, 32],
        ];
        for (const [ox, oy, r] of puffs) {
          const wob = Math.sin(frameTick * 0.08 + ox) * 3;
          ctx.beginPath();
          ctx.arc(h.x + ox, h.y + oy + wob, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (h.kind === 'OUTDOOR_GUST') {
      if (h.phase === 'TELEGRAPH') {
        drawWarningTag(
          ctx,
          STAGE_WIDTH / 2,
          96,
          h.direction === 1 ? 'WIND GUST >>' : '<< WIND GUST',
          '#cbd5e1',
          flash
        );
      } else {
        ctx.save();
        // Horizontal wind streaks & drifting yellow/brown pixel leaves
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.48)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 10; i++) {
          const wy = 98 + i * 13;
          const wx = ((frameTick * 7 * h.direction + i * 71) % STAGE_WIDTH + STAGE_WIDTH) % STAGE_WIDTH;
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + h.direction * 34, wy);
          ctx.stroke();
        }
        for (let i = 0; i < 8; i++) {
          const lx = ((frameTick * 4 * h.direction + i * 83) % STAGE_WIDTH + STAGE_WIDTH) % STAGE_WIDTH;
          const ly = 112 + i * 14 + Math.sin(frameTick * 0.18 + i) * 6;
          ctx.fillStyle = i % 2 === 0 ? '#eab308' : '#a16207';
          ctx.fillRect(lx, ly, 4, 3);
        }
        ctx.restore();
      }
    } else if (h.kind === 'OVEN_HEAT') {
      const sx = h.direction === 1 ? STAGE_LEFT : STAGE_RIGHT - h.width;
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(251, 146, 60, 0.34)' : 'rgba(251, 146, 60, 0.15)';
        ctx.fillRect(sx, GROUND_Y - 46, h.width, 42);
        drawWarningTag(ctx, sx + h.width / 2, GROUND_Y - 56, 'OVEN HEAT!', '#fb923c', flash);
      } else {
        const g = ctx.createLinearGradient(h.direction === 1 ? sx : sx + h.width, 0, h.direction === 1 ? sx + h.width : sx, 0);
        g.addColorStop(0, 'rgba(249, 115, 22, 0.72)');
        g.addColorStop(1, 'rgba(254, 240, 138, 0.1)');
        ctx.fillStyle = g;
        ctx.fillRect(sx, GROUND_Y - 46, h.width, 42);
      }
    } else if (h.kind === 'DELIVERY_SCOOTER') {
      if (h.phase === 'TELEGRAPH') {
        drawWarningTag(
          ctx,
          h.direction === 1 ? STAGE_LEFT + 34 : STAGE_RIGHT - 34,
          GROUND_Y - 28,
          h.direction === 1 ? 'SCOOTER >>' : '<< SCOOTER',
          '#f59e0b',
          flash
        );
      } else {
        ctx.save();
        ctx.translate(h.x, GROUND_Y);
        ctx.scale(h.direction, 1);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-18, -10, 12, 10);
        ctx.fillRect(10, -10, 12, 10);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-18, -22, 36, 13);
        ctx.fillRect(10, -34, 6, 14);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-20, -32, 16, 12); // delivery box
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(16, -26, 14, 7); // headlight glow
        ctx.restore();
      }
    } else if (h.kind === 'PASTRY_DROP') {
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(253, 186, 116, 0.5)' : 'rgba(253, 186, 116, 0.25)';
        ctx.fillRect(h.x - 18, GROUND_Y - 5, 36, 5);
        drawWarningTag(ctx, h.x, GROUND_Y - 18, 'HOT PITA!', '#fdba74', flash);
      } else {
        ctx.fillStyle = '#9a3412';
        ctx.fillRect(h.x - 16, h.y - 20, 32, 18);
        ctx.fillStyle = '#fed7aa';
        ctx.fillRect(h.x - 12, h.y - 16, 24, 10);
      }
    } else if (h.kind === 'SPEEDING_CAR') {
      if (h.phase === 'TELEGRAPH') {
        // Flashing headlight beams across parking lot!
        const beamX = h.direction === 1 ? STAGE_LEFT : STAGE_RIGHT - 180;
        ctx.fillStyle = flash ? 'rgba(254, 240, 138, 0.35)' : 'rgba(254, 240, 138, 0.14)';
        ctx.fillRect(beamX, GROUND_Y - 32, 180, 32);
        drawWarningTag(
          ctx,
          h.direction === 1 ? STAGE_LEFT + 44 : STAGE_RIGHT - 44,
          GROUND_Y - 40,
          h.direction === 1 ? 'CAR!! >>' : '<< CAR!!',
          '#ef4444',
          flash
        );
      } else {
        ctx.save();
        ctx.translate(h.x, GROUND_Y);
        ctx.scale(h.direction, 1);
        // Bright headlight cone
        ctx.fillStyle = 'rgba(254, 240, 138, 0.4)';
        ctx.beginPath();
        ctx.moveTo(40, -16);
        ctx.lineTo(106, -34);
        ctx.lineTo(106, 0);
        ctx.closePath();
        ctx.fill();
        // Car chassis
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-42, -24, 84, 20);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-40, -22, 80, 16);
        ctx.fillRect(-22, -34, 44, 13);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(-18, -31, 36, 8);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(36, -18, 6, 7);
        ctx.fillStyle = '#111827';
        ctx.fillRect(-28, -9, 13, 9);
        ctx.fillRect(16, -9, 13, 9);
        ctx.restore();
      }
    } else if (h.kind === 'SHOPPING_CART') {
      if (h.phase === 'TELEGRAPH') {
        drawWarningTag(
          ctx,
          h.direction === 1 ? STAGE_LEFT + 34 : STAGE_RIGHT - 34,
          GROUND_Y - 26,
          h.direction === 1 ? 'CART >>' : '<< CART',
          '#38bdf8',
          flash
        );
      } else {
        ctx.save();
        ctx.translate(h.x, GROUND_Y);
        ctx.scale(h.direction, 1);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.strokeRect(-16, -26, 28, 16);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-20, -28, 5, 4);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-14, -7, 6, 7);
        ctx.fillRect(6, -7, 6, 7);
        ctx.restore();
      }
    } else if (h.kind === 'LAMP_BUZZ') {
      if (h.phase === 'TELEGRAPH') {
        ctx.fillStyle = flash ? 'rgba(253, 224, 71, 0.34)' : 'rgba(253, 224, 71, 0.14)';
        ctx.fillRect(h.x - h.width / 2, GROUND_Y - 125, h.width, 125);
        drawWarningTag(ctx, h.x, GROUND_Y - 134, 'LAMP BUZZ!', '#fde047', flash);
      } else {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
        ctx.fillRect(h.x - h.width / 2, GROUND_Y - 125, h.width, 125);
        ctx.fillStyle = '#38bdf8';
        for (let zy = GROUND_Y - 110; zy < GROUND_Y - 10; zy += 22) {
          ctx.fillRect(h.x - 16 + ((frameTick * 7 + zy) % 30), zy, 6, 2.5);
        }
      }
    }
  }
}

function drawWarningTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  bright: boolean
): void {
  const clampedX = Math.max(46, Math.min(STAGE_WIDTH - 46, x));
  ctx.save();
  ctx.font = 'bold 5.5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = text.length * 5.6 + 10;
  ctx.fillStyle = 'rgba(10, 14, 28, 0.88)';
  ctx.fillRect(clampedX - w / 2, y - 7, w, 14);
  ctx.strokeStyle = bright ? color : '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(clampedX - w / 2, y - 7, w, 14);
  ctx.fillStyle = bright ? color : '#ffffff';
  ctx.fillText(text, clampedX, y + 0.5);
  ctx.restore();
}

/* ============================================================================
 * MID-ROUND DROPS RENDERER (TELEGRAPH SHADOW, SUPPLY CRATES, SLIP TRAPS)
 * ==========================================================================*/
export function renderMidRoundDrops(
  ctx: CanvasRenderingContext2D,
  drops: MidRoundDrop[],
  frameTick: number,
  platforms: readonly StagePlatform[] = []
): void {
  for (const d of drops) {
    const flash = frameTick % 10 < 5;
    if (d.phase === 'TELEGRAPH') {
      const surfaceY = getSurfaceYBelow(platforms, d.x, 54);
      const progress = 1 - d.timerFrames / Math.max(1, d.maxTimerFrames);
      const r = 8 + progress * 10;
      ctx.fillStyle = flash ? 'rgba(255, 230, 128, 0.42)' : 'rgba(15, 23, 42, 0.52)';
      ctx.beginPath();
      ctx.ellipse(d.x, surfaceY, r, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      drawWarningTag(ctx, d.x, surfaceY - 18, 'DROP!', '#ffe680', flash);
    } else if (d.phase === 'FALLING' || d.phase === 'CRATE') {
      const surfaceY = d.phase === 'CRATE' ? d.y : getSurfaceYBelow(platforms, d.x, d.y);
      // Shadow directly on platform or main floor below crate
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(d.x, surfaceY, 13, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      const bob = d.phase === 'CRATE' ? Math.sin(frameTick * 0.16) * 1.5 : 0;
      const cy = d.y - 22 + bob;

      // Pixel supply crate colored subtly by pickup type
      const accent =
        d.kind === 'HEAL'
          ? '#4ade80'
          : d.kind === 'FULL_METER'
            ? '#fbbf24'
            : d.kind === 'SPEED_BOOST'
              ? '#38bdf8'
              : '#facc15';
      const icon =
        d.kind === 'HEAL'
          ? '+'
          : d.kind === 'FULL_METER'
            ? '★'
            : d.kind === 'SPEED_BOOST'
              ? '»'
              : '!';

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(d.x - 12, cy - 1, 24, 24);
      ctx.fillStyle = '#784a24';
      ctx.fillRect(d.x - 11, cy, 22, 22);
      ctx.fillStyle = '#9c6334';
      ctx.fillRect(d.x - 9, cy + 2, 18, 18);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(d.x - 10, cy + 1, 20, 20);

      ctx.font = 'bold 9px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accent;
      ctx.fillText(icon, d.x, cy + 12);
    } else if (d.phase === 'TRAP_ACTIVE') {
      // Glowing slippery banana/oil slick on platform or arena floor
      const ty = d.y;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.beginPath();
      ctx.ellipse(d.x, ty - 1, 18, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pixel banana peel icon
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(d.x - 9, ty - 9, 18, 8);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(d.x - 8, ty - 8, 16, 6);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(d.x - 2, ty - 10, 4, 3);
    }
  }
}

/* ============================================================================
 * SUDDEN DEATH CLOSING HAZARD WALLS
 * ==========================================================================*/
export function renderSuddenDeathWalls(
  ctx: CanvasRenderingContext2D,
  inset: number,
  frameTick: number
): void {
  if (inset <= 0.5) return;
  const leftEdge = STAGE_LEFT + inset - 14;
  const rightEdge = STAGE_RIGHT - inset + 14;
  const pulse = 0.72 + Math.sin(frameTick * 0.35) * 0.25;
  const wallTop = WORLD_TOP;
  const wallHeight = WORLD_BOTTOM - WORLD_TOP;

  ctx.save();
  // Left hazard zone fill
  if (leftEdge > 0) {
    const lGrad = ctx.createLinearGradient(0, 0, leftEdge, 0);
    lGrad.addColorStop(0, 'rgba(220, 38, 38, 0.72)');
    lGrad.addColorStop(1, 'rgba(239, 68, 68, 0.32)');
    ctx.fillStyle = lGrad;
    ctx.fillRect(0, wallTop, leftEdge, wallHeight);

    // Glowing laser barrier line
    ctx.fillStyle = `rgba(255, 77, 90, ${pulse.toFixed(2)})`;
    ctx.fillRect(leftEdge - 4, wallTop, 5, wallHeight);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(leftEdge - 2, wallTop, 2, wallHeight);
  }

  // Right hazard zone fill
  if (rightEdge < STAGE_WIDTH) {
    const rw = STAGE_WIDTH - rightEdge;
    const rGrad = ctx.createLinearGradient(STAGE_WIDTH, 0, rightEdge, 0);
    rGrad.addColorStop(0, 'rgba(220, 38, 38, 0.72)');
    rGrad.addColorStop(1, 'rgba(239, 68, 68, 0.32)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(rightEdge, wallTop, rw, wallHeight);

    ctx.fillStyle = `rgba(255, 77, 90, ${pulse.toFixed(2)})`;
    ctx.fillRect(rightEdge - 1, wallTop, 5, wallHeight);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rightEdge, wallTop, 2, wallHeight);
  }
  ctx.restore();
}
