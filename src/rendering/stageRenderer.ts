import { GROUND_Y, STAGE_HEIGHT, STAGE_LEFT, STAGE_RIGHT, STAGE_WIDTH } from '../engine/constants';
import type { MidRoundDrop, StageId } from '../engine/types';
import type { ActiveHazard } from '../stages/hazards';

/**
 * Renders one of the 3 themed 8-bit retro arenas:
 * 1. "Orna's Classroom" (Physics Classroom — connected lab tables, chalkboard, lab gear)
 * 2. "Steampunk's Lab"  (Robotics Lab — industrial workshop, metal lathe, CNC mill, pegboards)
 * 3. "Nachson Class"    (English Classroom & Computer Lab — posters, word wall, back-row PCs)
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
  }
}

/**
 * Renders a crisp 8-bit pixel-art thumbnail preview of a stage onto a small
 * Stage Picker canvas (e.g. 160x90).
 */
export function renderStageThumbnail(canvas: HTMLCanvasElement, stageId: StageId): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scaleX = canvas.width / STAGE_WIDTH;
  const scaleY = canvas.height / STAGE_HEIGHT;
  ctx.scale(scaleX, scaleY);
  renderStage(ctx, stageId, 42);
  ctx.restore();
}

/* ============================================================================
 * MAP 1: ORNA'S CLASSROOM (PHYSICS CLASSROOM — FIGHT ON CONNECTED LAB TABLES!)
 * ==========================================================================*/
function renderOrnaClassroom(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Classroom wall (calm deep teal-slate for crisp fighter readability)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, 206);
  wallGrad.addColorStop(0, '#172236');
  wallGrad.addColorStop(0.55, '#1f3047');
  wallGrad.addColorStop(1, '#1a273b');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, 206);

  // Subtle tile wainscoting on lower wall
  ctx.fillStyle = '#152031';
  ctx.fillRect(0, 166, STAGE_WIDTH, 40);
  ctx.fillStyle = '#2d4563';
  ctx.fillRect(0, 165, STAGE_WIDTH, 2);

  // Overhead fluorescent classroom tube fixtures with warm light cones
  const lights = [110, 240, 370];
  for (const lx of lights) {
    const cone = ctx.createRadialGradient(lx, 62, 6, lx, 118, 92);
    cone.addColorStop(0, 'rgba(220, 242, 255, 0.14)');
    cone.addColorStop(1, 'rgba(220, 242, 255, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(lx - 90, 50, 180, 140);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx - 26, 52, 52, 5);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(lx - 23, 55, 46, 2.5);
  }

  // 2. Large Green Physics Chalkboard (center wall)
  const bx = 96;
  const by = 64;
  const bw = 288;
  const bh = 96;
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
  ctx.fillRect(bx + 172, by + 22, 92, 40);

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
  ctx.fillText('T = 2pi*sqrt(L/g)', bx + 114, by + 18);

  // Sine wave oscillation graph (middle chalkboard)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + 112, by + 56);
  ctx.lineTo(bx + 200, by + 56);
  ctx.moveTo(bx + 118, by + 30);
  ctx.lineTo(bx + 118, by + 82);
  ctx.stroke();

  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= 76; i += 2) {
    const wy = by + 56 - Math.sin((i + frameTick * 0.4) * 0.14) * 14;
    if (i === 0) ctx.moveTo(bx + 120 + i, wy);
    else ctx.lineTo(bx + 120 + i, wy);
  }
  ctx.stroke();

  // Circuit diagram (right chalkboard)
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(bx + 216, by + 30, 56, 42);
  // Resistor zig-zag
  ctx.fillStyle = '#153b2e';
  ctx.fillRect(bx + 230, by + 26, 26, 8);
  ctx.beginPath();
  ctx.moveTo(bx + 228, by + 30);
  ctx.lineTo(bx + 233, by + 25);
  ctx.lineTo(bx + 239, by + 35);
  ctx.lineTo(bx + 245, by + 25);
  ctx.lineTo(bx + 251, by + 35);
  ctx.lineTo(bx + 256, by + 30);
  ctx.stroke();
  // Battery symbol
  ctx.fillStyle = '#153b2e';
  ctx.fillRect(bx + 212, by + 44, 8, 14);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(bx + 210, by + 47, 12, 2);
  ctx.fillRect(bx + 213, by + 53, 6, 2);

  // Chalk ledge + eraser + chalk sticks
  ctx.fillStyle = '#8c5a35';
  ctx.fillRect(bx - 5, by + bh + 4, bw + 10, 4);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(bx + 28, by + bh + 2, 10, 2);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(bx + 44, by + bh + 2, 8, 2);
  ctx.fillStyle = '#334155';
  ctx.fillRect(bx + 210, by + bh, 18, 4);
  ctx.restore();

  // 3. Left & Right Lab Equipment Shelves (beakers, oscilloscope, Newton's cradle, prism)
  drawPhysicsShelf(ctx, 12, 74, 72, frameTick);
  drawPhysicsShelf(ctx, 396, 74, 72, frameTick + 30);

  // Pendulum ceiling mount bracket (visual anchor for Swinging Pendulum hazard)
  ctx.fillStyle = '#334155';
  ctx.fillRect(STAGE_WIDTH / 2 - 14, 52, 28, 7);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(STAGE_WIDTH / 2 - 4, 58, 8, 5);

  // 4. FIGHT PLANE: Connected Physics Lab Tables / Benches spanning the entire arena!
  // Under-table shadows & classroom floor visible below the tables
  ctx.fillStyle = '#0e1524';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);

  // Floor tiles visible under the tables
  ctx.fillStyle = '#141e30';
  ctx.fillRect(0, GROUND_Y + 18, STAGE_WIDTH, STAGE_HEIGHT - (GROUND_Y + 18));
  ctx.fillStyle = '#1c2940';
  for (let x = 0; x < STAGE_WIDTH; x += 32) {
    ctx.fillRect(x, GROUND_Y + 18, 1, STAGE_HEIGHT - GROUND_Y);
  }

  // Lab stools tucked under the tables
  const stoolXs = [78, 198, 318, 424];
  for (const sx of stoolXs) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(sx - 11, GROUND_Y + 14, 22, 4);
    ctx.fillStyle = '#475569';
    ctx.fillRect(sx - 8, GROUND_Y + 18, 3, 24);
    ctx.fillRect(sx + 5, GROUND_Y + 18, 3, 24);
    ctx.fillRect(sx - 7, GROUND_Y + 29, 14, 2);
  }

  // Connected Lab Table Legs (3 wide benches pushed end-to-end)
  const legXs = [24, 152, 166, 314, 328, 452];
  for (const lx of legXs) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(lx - 4, GROUND_Y + 7, 8, STAGE_HEIGHT - GROUND_Y);
    ctx.fillStyle = '#475569';
    ctx.fillRect(lx - 3, GROUND_Y + 7, 2, STAGE_HEIGHT - GROUND_Y);
  }

  // Table underside metal apron & power outlet strip
  ctx.fillStyle = '#243045';
  ctx.fillRect(8, GROUND_Y + 4, STAGE_WIDTH - 16, 7);
  // Power socket boxes along bench apron
  for (const px of [90, 240, 390]) {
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
  ctx.fillRect(321, 204, 2, GROUND_Y - 204 + 6);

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
  // 1. Industrial workshop backdrop (warm dark charcoal + steel ribs)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, 202);
  wallGrad.addColorStop(0, '#14171f');
  wallGrad.addColorStop(0.5, '#1e222d');
  wallGrad.addColorStop(1, '#181b24');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, 202);

  // Overhead I-beam gantry rail (visual rail for Overhead Gantry Crane)
  ctx.fillStyle = '#2d3342';
  ctx.fillRect(0, 52, STAGE_WIDTH, 11);
  ctx.fillStyle = '#f59e0b';
  for (let x = 0; x < STAGE_WIDTH; x += 22) {
    ctx.fillRect(x, 52, 11, 3);
  }
  ctx.fillStyle = '#0f1117';
  ctx.fillRect(0, 62, STAGE_WIDTH, 2);

  // Industrial steel wall columns & rivets
  for (const cx of [118, 240, 362]) {
    ctx.fillStyle = '#252a38';
    ctx.fillRect(cx - 5, 64, 10, 138);
    ctx.fillStyle = '#384054';
    ctx.fillRect(cx - 4, 64, 2, 138);
  }

  // 2. Center Tool Pegboard + Robot Frame Silhouette + Coiled Cables
  // Pegboard
  ctx.fillStyle = '#2b241d';
  ctx.fillRect(142, 74, 196, 62);
  ctx.strokeStyle = '#5c4632';
  ctx.lineWidth = 2;
  ctx.strokeRect(142, 74, 196, 62);
  // Peg dots
  ctx.fillStyle = '#18130f';
  for (let py = 80; py <= 130; py += 8) {
    for (let px = 148; px <= 332; px += 10) {
      ctx.fillRect(px, py, 2, 2);
    }
  }
  // Hanging wrenches, calipers, gears, screwdrivers on pegboard
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(156, 84, 4, 28);
  ctx.fillRect(154, 82, 8, 5);
  ctx.fillRect(172, 86, 4, 24);
  ctx.fillRect(170, 84, 8, 4);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(190, 84, 5, 11);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(191.5, 95, 2, 18);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(204, 84, 5, 11);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(205.5, 95, 2, 16);

  // Spinning brass gear decoration on pegboard
  drawPixelGear(ctx, 294, 102, 14, frameTick * 0.03, '#b45309', '#fbbf24');
  drawPixelGear(ctx, 316, 116, 10, -frameTick * 0.045, '#78350f', '#f59e0b');

  // Robot chassis silhouette standing on center workbench
  ctx.fillStyle = '#141821';
  ctx.fillRect(224, 128, 32, 46);
  ctx.fillStyle = '#334155';
  ctx.fillRect(227, 130, 26, 20);
  ctx.fillRect(221, 152, 38, 26);
  // Glowing robotics status LED on robot frame
  ctx.fillStyle = frameTick % 40 < 20 ? '#38bdf8' : '#f59e0b';
  ctx.fillRect(233, 137, 5, 4);
  ctx.fillRect(242, 137, 5, 4);
  // Coiled overhead cables
  ctx.strokeStyle = '#0f131a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(122, 64);
  ctx.quadraticCurveTo(155, 92, 188, 64);
  ctx.moveTo(292, 64);
  ctx.quadraticCurveTo(325, 94, 358, 64);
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

  // 4. RIGHT HEAVY MACHINE: CNC Mill Enclosure
  ctx.fillStyle = '#242f42';
  ctx.fillRect(374, 98, 96, 104);
  ctx.fillStyle = '#364661';
  ctx.fillRect(374, 98, 96, 12);
  // CNC window with glowing internal spindle
  ctx.fillStyle = '#0b1322';
  ctx.fillRect(386, 118, 52, 46);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(386, 118, 52, 46);
  const spindleX = 408 + Math.sin(frameTick * 0.08) * 12;
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(spindleX - 3, 120, 6, 20);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(spindleX - 1, 140, 2, 7);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(394, 149, 36, 8);
  // Control panel keypad on right of CNC
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(444, 118, 20, 32);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(447, 121, 14, 10);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(447, 135, 5, 5);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(455, 135, 5, 5);

  // Drill press beside left column
  ctx.fillStyle = '#334155';
  ctx.fillRect(126, 128, 12, 74);
  ctx.fillStyle = '#475569';
  ctx.fillRect(118, 122, 26, 18);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(129, 140, 4, 18);

  // 5. FIGHT PLANE: Industrial Concrete & Steel-Plate Workshop Floor
  const floorGrad = ctx.createLinearGradient(0, 202, 0, GROUND_Y);
  floorGrad.addColorStop(0, '#363c4a');
  floorGrad.addColorStop(0.55, '#2b303c');
  floorGrad.addColorStop(1, '#212630');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 202, STAGE_WIDTH, GROUND_Y - 202);

  // Floor grates (visual home for Pneumatic Steam Vents)
  for (const gx of [160, 240, 320]) {
    ctx.fillStyle = '#12151c';
    ctx.fillRect(gx - 22, 214, 44, 12);
    ctx.fillStyle = '#475569';
    for (let sx = gx - 18; sx <= gx + 18; sx += 6) {
      ctx.fillRect(sx, 215, 3, 10);
    }
  }

  // Yellow-black industrial hazard curb along front fight line
  ctx.fillStyle = '#171a22';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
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
 * MAP 3: NACHSON CLASS (ENGLISH CLASSROOM & BACK-ROW COMPUTER LAB)
 * ==========================================================================*/
function renderNachsonClass(ctx: CanvasRenderingContext2D, frameTick: number): void {
  // 1. Bright classroom wall (muted warm navy-indigo tone so bright posters pop while fighters stay ultra legible)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, 202);
  wallGrad.addColorStop(0, '#1e2c45');
  wallGrad.addColorStop(0.6, '#273957');
  wallGrad.addColorStop(1, '#20304a');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, 202);

  // Decorative English classroom banner across top wall ("GRAMMAR • ESSAYS • READING")
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(104, 56, 272, 16);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(104, 56, 272, 2);
  ctx.fillRect(104, 70, 272, 2);
  ctx.font = 'bold 6px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.fillText('ENGLISH LAB • WORD WALL', STAGE_WIDTH / 2, 64);

  // Wall clock (top right)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(442, 74, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(442, 74, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(442, 74);
  ctx.lineTo(442, 67);
  ctx.moveTo(442, 74);
  ctx.lineTo(448, 76);
  ctx.stroke();

  // Left colorful English poster ("READ!")
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(16, 62, 66, 48);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 62, 66, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 7px "Press Start 2P", monospace';
  ctx.fillText('READ!', 49, 76);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(28, 86, 42, 4);
  ctx.fillStyle = '#bfdbfe';
  ctx.fillRect(32, 94, 34, 3);
  ctx.fillRect(30, 100, 38, 3);

  // Center Bulletin Board & Word Wall cards
  ctx.fillStyle = '#7c4d2b';
  ctx.fillRect(104, 78, 174, 54);
  ctx.fillStyle = '#a1673c';
  ctx.fillRect(108, 82, 166, 46);
  const wordCards: ReadonlyArray<[number, number, number, string]> = [
    [114, 88, 36, '#fef08a'],
    [156, 88, 42, '#bbf7d0'],
    [204, 88, 32, '#bfdbfe'],
    [242, 88, 26, '#fecaca'],
    [118, 106, 44, '#fbcfe8'],
    [168, 106, 38, '#fde68a'],
    [212, 106, 52, '#a7f3d0'],
  ];
  for (const [wx, wy, ww, col] of wordCards) {
    ctx.fillStyle = col;
    ctx.fillRect(wx, wy, ww, 13);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx + 4, wy + 5, ww - 8, 2);
    ctx.fillRect(wx + 4, wy + 9, Math.max(8, ww - 14), 1.5);
    // Red thumbtack
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(wx + ww / 2 - 1, wy + 1, 2, 2);
  }

  // Right Quote / Grammar Poster ("NOUN • VERB • ADJ")
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(290, 78, 118, 54);
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 2;
  ctx.strokeRect(290, 78, 118, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 5.5px "Press Start 2P", monospace';
  ctx.fillText('A B C D E F G', 349, 91);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('NOUN • VERB', 349, 106);
  ctx.fillStyle = '#fde047';
  ctx.fillText('"WRITE BIG!"', 349, 120);

  // 2. BACK ROW OF DESKTOP COMPUTERS lined up across the classroom!
  // Long computer lab desk counter
  ctx.fillStyle = '#475569';
  ctx.fillRect(10, 174, STAGE_WIDTH - 20, 6);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(10, 180, STAGE_WIDTH - 20, 22);

  const pcXs = [48, 116, 184, 252, 320, 388, 442];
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

  // Subtle tile checkerboard perspective lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -2; i <= 14; i++) {
    ctx.moveTo(i * 36, 202);
    ctx.lineTo((i - 6) * 44 + 240, GROUND_Y);
  }
  ctx.moveTo(0, 218);
  ctx.lineTo(STAGE_WIDTH, 218);
  ctx.stroke();

  // Crisp classroom trim line at GROUND_Y
  ctx.fillStyle = '#182133';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 2.5);
  ctx.fillStyle = '#166534';
  ctx.fillRect(0, GROUND_Y + 2.5, STAGE_WIDTH, 2);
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
      const pivotY = 62;
      if (h.phase === 'TELEGRAPH') {
        // Dotted arc warning path across upper/mid arena
        ctx.save();
        ctx.strokeStyle = flash ? '#fde047' : 'rgba(253, 224, 71, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 114, Math.PI * 0.5 - 0.92, Math.PI * 0.5 + 0.92);
        ctx.stroke();
        ctx.setLineDash([]);
        drawWarningTag(ctx, pivotX, 118, '! PENDULUM !', '#fde047', flash);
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
        for (let i = 0; i < 16; i++) {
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
        // Vertical pressurized steam column
        const grad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y - 128);
        grad.addColorStop(0, 'rgba(241, 245, 249, 0.85)');
        grad.addColorStop(0.65, 'rgba(203, 213, 225, 0.48)');
        grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(left, GROUND_Y - 128, h.width, 128);
        // Rising steam puffs
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 8; i++) {
          const py = GROUND_Y - ((frameTick * 5 + i * 18) % 120);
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
        ctx.moveTo(STAGE_LEFT, 166);
        ctx.lineTo(STAGE_RIGHT, 166);
        ctx.stroke();
        ctx.setLineDash([]);
        drawWarningTag(ctx, edgeX, 152, h.direction === 1 ? 'CRANE >>' : '<< CRANE', '#fbbf24', flash);
      } else {
        // Overhead trolley on I-beam + chain + steel robotic crate hook
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(h.x - 10, 56, 20, 8);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(h.x, 64);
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
  frameTick: number
): void {
  for (const d of drops) {
    const flash = frameTick % 10 < 5;
    if (d.phase === 'TELEGRAPH') {
      const progress = 1 - d.timerFrames / Math.max(1, d.maxTimerFrames);
      const r = 8 + progress * 10;
      ctx.fillStyle = flash ? 'rgba(255, 230, 128, 0.42)' : 'rgba(15, 23, 42, 0.52)';
      ctx.beginPath();
      ctx.ellipse(d.x, GROUND_Y, r, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      drawWarningTag(ctx, d.x, GROUND_Y - 18, 'DROP!', '#ffe680', flash);
    } else if (d.phase === 'FALLING' || d.phase === 'CRATE') {
      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(d.x, GROUND_Y, 13, 3.2, 0, 0, Math.PI * 2);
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
      // Glowing slippery banana/oil slick on arena floor
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.beginPath();
      ctx.ellipse(d.x, GROUND_Y - 1, 18, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pixel banana peel icon
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(d.x - 9, GROUND_Y - 9, 18, 8);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(d.x - 8, GROUND_Y - 8, 16, 6);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(d.x - 2, GROUND_Y - 10, 4, 3);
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

  ctx.save();
  // Left hazard zone fill
  if (leftEdge > 0) {
    const lGrad = ctx.createLinearGradient(0, 0, leftEdge, 0);
    lGrad.addColorStop(0, 'rgba(220, 38, 38, 0.72)');
    lGrad.addColorStop(1, 'rgba(239, 68, 68, 0.32)');
    ctx.fillStyle = lGrad;
    ctx.fillRect(0, 52, leftEdge, STAGE_HEIGHT - 52);

    // Glowing laser barrier line
    ctx.fillStyle = `rgba(255, 77, 90, ${pulse.toFixed(2)})`;
    ctx.fillRect(leftEdge - 4, 52, 5, STAGE_HEIGHT - 52);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(leftEdge - 2, 52, 2, STAGE_HEIGHT - 52);
  }

  // Right hazard zone fill
  if (rightEdge < STAGE_WIDTH) {
    const rw = STAGE_WIDTH - rightEdge;
    const rGrad = ctx.createLinearGradient(STAGE_WIDTH, 0, rightEdge, 0);
    rGrad.addColorStop(0, 'rgba(220, 38, 38, 0.72)');
    rGrad.addColorStop(1, 'rgba(239, 68, 68, 0.32)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(rightEdge, 52, rw, STAGE_HEIGHT - 52);

    ctx.fillStyle = `rgba(255, 77, 90, ${pulse.toFixed(2)})`;
    ctx.fillRect(rightEdge - 1, 52, 5, STAGE_HEIGHT - 52);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rightEdge, 52, 2, STAGE_HEIGHT - 52);
  }
  ctx.restore();
}
