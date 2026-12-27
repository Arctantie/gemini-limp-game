import type {
  FighterConfig,
  HouseRules,
  LoadedFighterSprites,
  MatchMode,
  StageId,
} from '../engine/types';
import { SPECIAL_MOVE_ARCHETYPES } from '../fighters/roster';
import { drawSpriteContain, getCachedFighterSprites } from '../rendering/spriteLoader';
import { renderStageThumbnail } from '../rendering/stageRenderer';
import { STAGES } from '../stages/stages';

export interface CharacterSelectState {
  roster: FighterConfig[];
  sprites: Map<string, LoadedFighterSprites>;
  mode: MatchMode;
  p1Id: string;
  p2Id: string;
  activeSlot: 0 | 1;
  stageId: StageId;
  houseRules: HouseRules;
  muted: boolean;
}

export interface CharacterSelectCallbacks {
  onSelectFighter: (slot: 0 | 1, fighterId: string) => void;
  onSwitchActiveSlot: (slot: 0 | 1) => void;
  onChangeMode: (mode: MatchMode) => void;
  onSelectStage: (stageId: StageId) => void;
  onToggleHouseRule: (rule: keyof HouseRules) => void;
  onToggleMute: () => void;
  onOpenQuickAdd: () => void;
  onDeleteCustom: (fighterId: string) => void;
  onRandomize: () => void;
  onStartMatch: () => void;
}

const HOUSE_RULE_ITEMS: ReadonlyArray<{
  key: keyof HouseRules;
  label: string;
  desc: string;
}> = [
  { key: 'lowGravity', label: 'LOW GRAVITY', desc: 'Floaty jumps & air combos' },
  { key: 'hyperSpeed', label: 'HYPER 1.5X', desc: '1.5x simulation speed' },
  { key: 'infiniteMeter', label: 'INF METER', desc: 'Special bar stays full' },
  { key: 'oneHpSuddenDeath', label: '1-HP DEATH', desc: 'Both spawn at 1 HP' },
  { key: 'stageHazardsOff', label: 'HAZARDS OFF', desc: 'Pure 1v1 competitive' },
];

function renderPortraitIntoCanvas(
  canvas: HTMLCanvasElement,
  fighter: FighterConfig,
  spriteMap: Map<string, LoadedFighterSprites>
): void {
  const sprites = spriteMap.get(fighter.id) ?? getCachedFighterSprites(fighter);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSpriteContain(
    ctx,
    sprites.portraitSource,
    sprites.portraitWidth,
    sprites.portraitHeight,
    2,
    2,
    canvas.width - 4,
    canvas.height - 4
  );
}

function buildStatBar(label: string, value: number): string {
  const pips = Array.from({ length: 10 }, (_, idx) =>
    `<span class="stat-pip ${idx < value ? 'is-filled' : ''}"></span>`
  ).join('');
  return `
    <div class="stat-row">
      <span class="stat-label">${label}</span>
      <div class="stat-pips" aria-label="${label} ${value} out of 10">${pips}</div>
      <span class="stat-num">${value}</span>
    </div>
  `;
}

export function renderCharacterSelect(
  container: HTMLElement,
  state: CharacterSelectState,
  cb: CharacterSelectCallbacks
): void {
  const p1 = state.roster.find((f) => f.id === state.p1Id) ?? state.roster[0];
  const p2 = state.roster.find((f) => f.id === state.p2Id) ?? state.roster[1] ?? state.roster[0];
  const activeRuleCount = Object.values(state.houseRules).filter(Boolean).length;

  container.innerHTML = `
    <section class="select-screen" id="character-select-screen">
      <header class="arcade-header">
        <div class="brand-lockup">
          <div class="brand-badge">8-BIT ARCADE</div>
          <h1 class="game-title">AVIV SHOWDOWN</h1>
        </div>

        <div class="header-controls">
          <div class="mode-toggle" role="group" aria-label="Match Mode">
            <button type="button" id="mode-cpu-btn" class="mode-btn ${state.mode === 'CPU' ? 'is-active' : ''}">1P VS CPU</button>
            <button type="button" id="mode-2p-btn" class="mode-btn ${state.mode === 'LOCAL_2P' ? 'is-active' : ''}">LOCAL 2P</button>
          </div>
          <button type="button" id="open-quick-add-btn" class="arcade-btn arcade-btn-secondary">+ ADD FIGHTER</button>
          <button type="button" id="select-mute-btn" class="arcade-btn arcade-btn-ghost" aria-label="Toggle Sound">
            ${state.muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
        </div>
      </header>

      <div class="select-stage">
        <!-- P1 SHOWCASE -->
        <article class="fighter-panel fighter-panel-p1 ${state.activeSlot === 0 ? 'is-focused' : ''}" id="p1-panel">
          <div class="panel-header">
            <span class="slot-tag slot-tag-p1">PLAYER 1</span>
            <span class="slot-hint">${state.activeSlot === 0 ? 'PICKING NOW' : 'CLICK TO PICK'}</span>
          </div>
          <div class="panel-hero">
            <div class="hero-portrait-frame hero-frame-p1">
              <canvas id="p1-portrait-canvas" width="96" height="96" class="pixel-canvas hero-portrait"></canvas>
            </div>
            <div class="hero-identity">
              <h2 class="fighter-name">${p1.name}</h2>
              <p class="fighter-tagline">${p1.tagline}</p>
              <div class="palette-dots">
                <span class="p-dot" style="background:${p1.palette.shirt}" title="Shirt"></span>
                <span class="p-dot" style="background:${p1.palette.outfit}" title="Pants"></span>
                <span class="p-dot" style="background:${p1.palette.shoes ?? p1.palette.accent}" title="Shoes"></span>
                <span class="p-dot" style="background:${p1.palette.accent}" title="Accent"></span>
              </div>
            </div>
          </div>
          <div class="panel-stats">
            ${buildStatBar('SPD', p1.stats.speed)}
            ${buildStatBar('PWR', p1.stats.power)}
            ${buildStatBar('HP', p1.stats.health)}
          </div>
          <div class="special-box">
            <div class="special-box-top">
              <span class="special-chip" style="background:${p1.specialMove.projectileColor};color:#0d1424">${SPECIAL_MOVE_ARCHETYPES[p1.specialMove.type].label}</span>
              <span class="special-dmg">${p1.specialMove.type === 'BANANA_BUFF' ? '5s BUFF' : `DMG ${p1.specialMove.damage}`}</span>
            </div>
            <div class="special-title">${p1.specialMove.name}</div>
            <p class="special-desc">${p1.specialMove.description}</p>
          </div>
        </article>

        <!-- CENTER ROSTER GRID & FIGHT CTA -->
        <div class="roster-center">
          <div class="slot-switcher">
            <button type="button" id="pick-p1-tab" class="slot-switch-btn ${state.activeSlot === 0 ? 'is-p1-active' : ''}">
              SELECT P1
            </button>
            <span class="vs-emblem">VS</span>
            <button type="button" id="pick-p2-tab" class="slot-switch-btn ${state.activeSlot === 1 ? 'is-p2-active' : ''}">
              SELECT ${state.mode === 'CPU' ? 'CPU' : 'P2'}
            </button>
          </div>

          <div class="roster-grid" id="roster-grid" role="list">
            ${state.roster
              .map((fighter) => {
                const isP1 = fighter.id === p1.id;
                const isP2 = fighter.id === p2.id;
                const badges = [
                  isP1 ? '<span class="card-badge badge-p1">P1</span>' : '',
                  isP2 ? `<span class="card-badge badge-p2">${state.mode === 'CPU' ? 'CPU' : 'P2'}</span>` : '',
                ].join('');
                const delBtn = fighter.isCustom
                  ? `<button type="button" class="card-delete-btn" data-delete-id="${fighter.id}" title="Remove custom fighter" aria-label="Remove ${fighter.name}">✕</button>`
                  : '';
                return `
                  <div class="roster-card-wrap" role="listitem">
                    <button
                      type="button"
                      class="roster-card ${isP1 ? 'is-p1' : ''} ${isP2 ? 'is-p2' : ''}"
                      data-fighter-id="${fighter.id}"
                      id="roster-card-${fighter.id}"
                    >
                      <div class="card-badges">${badges}</div>
                      <canvas class="pixel-canvas card-portrait" width="76" height="76" data-portrait-id="${fighter.id}"></canvas>
                      <div class="card-name">${fighter.name}</div>
                      <div class="card-special-type">${fighter.specialMove.name}</div>
                    </button>
                    ${delBtn}
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="select-actions">
            <button type="button" id="randomize-btn" class="arcade-btn arcade-btn-ghost">RANDOM</button>
            <button type="button" id="start-fight-btn" class="arcade-btn arcade-btn-primary start-fight-btn">
              START FIGHT!
            </button>
          </div>
        </div>

        <!-- P2 / CPU SHOWCASE -->
        <article class="fighter-panel fighter-panel-p2 ${state.activeSlot === 1 ? 'is-focused' : ''}" id="p2-panel">
          <div class="panel-header">
            <span class="slot-tag slot-tag-p2">${state.mode === 'CPU' ? 'CPU OPPONENT' : 'PLAYER 2'}</span>
            <span class="slot-hint">${state.activeSlot === 1 ? 'PICKING NOW' : 'CLICK TO PICK'}</span>
          </div>
          <div class="panel-hero">
            <div class="hero-portrait-frame hero-frame-p2">
              <canvas id="p2-portrait-canvas" width="96" height="96" class="pixel-canvas hero-portrait"></canvas>
            </div>
            <div class="hero-identity">
              <h2 class="fighter-name">${p2.name}</h2>
              <p class="fighter-tagline">${p2.tagline}</p>
              <div class="palette-dots">
                <span class="p-dot" style="background:${p2.palette.shirt}" title="Shirt"></span>
                <span class="p-dot" style="background:${p2.palette.outfit}" title="Pants"></span>
                <span class="p-dot" style="background:${p2.palette.shoes ?? p2.palette.accent}" title="Shoes"></span>
                <span class="p-dot" style="background:${p2.palette.accent}" title="Accent"></span>
              </div>
            </div>
          </div>
          <div class="panel-stats">
            ${buildStatBar('SPD', p2.stats.speed)}
            ${buildStatBar('PWR', p2.stats.power)}
            ${buildStatBar('HP', p2.stats.health)}
          </div>
          <div class="special-box">
            <div class="special-box-top">
              <span class="special-chip" style="background:${p2.specialMove.projectileColor};color:#0d1424">${SPECIAL_MOVE_ARCHETYPES[p2.specialMove.type].label}</span>
              <span class="special-dmg">${p2.specialMove.type === 'BANANA_BUFF' ? '5s BUFF' : `DMG ${p2.specialMove.damage}`}</span>
            </div>
            <div class="special-title">${p2.specialMove.name}</div>
            <p class="special-desc">${p2.specialMove.description}</p>
          </div>
        </article>
      </div>

      <!-- STAGE PICKER & HOUSE RULES BAR -->
      <section class="setup-bar" aria-label="Stage Picker and House Rules">
        <div class="stage-picker-block">
          <div class="setup-heading-row">
            <span class="setup-label">SELECT STAGE</span>
            <span class="setup-hint">${state.houseRules.stageHazardsOff ? 'HAZARDS DISABLED' : 'HAZARDS ACTIVE'}</span>
          </div>
          <div class="stage-picker-grid" id="stage-picker-grid">
            ${STAGES.map((stage) => {
              const selected = stage.id === state.stageId;
              return `
                <button
                  type="button"
                  id="stage-card-${stage.id}"
                  data-stage-id="${stage.id}"
                  class="stage-card ${selected ? 'is-selected' : ''}"
                  style="--stage-accent:${stage.accentColor}"
                >
                  <canvas class="pixel-canvas stage-thumb" width="160" height="90" data-stage-thumb="${stage.id}"></canvas>
                  <div class="stage-card-info">
                    <div class="stage-card-name">${stage.name}</div>
                    <div class="stage-card-sub">${stage.subtitle}</div>
                    <div class="stage-card-hazards">${stage.hazardSummary}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="house-rules-block" id="house-rules-bar">
          <div class="setup-heading-row">
            <span class="setup-label">HOUSE RULES</span>
            <span class="setup-hint">${activeRuleCount > 0 ? `${activeRuleCount} ACTIVE` : 'STANDARD RULES'}</span>
          </div>
          <div class="house-rules-grid">
            ${HOUSE_RULE_ITEMS.map((item) => {
              const on = state.houseRules[item.key];
              return `
                <button
                  type="button"
                  id="rule-toggle-${item.key}"
                  data-rule-key="${item.key}"
                  class="rule-chip ${on ? 'is-on' : ''}"
                  aria-pressed="${on}"
                  title="${item.desc}"
                >
                  <span class="rule-dot"></span>
                  <span class="rule-name">${item.label}</span>
                  <span class="rule-desc">${item.desc}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </section>

      <footer class="select-footer-legend">
        <span><strong>P1:</strong> WASD Move/Jump • Double-Tap A/D Dash • F Combo (x3) • G Kick • F+G Throw • H Block/Parry • Space Special</span>
        <span class="legend-sep">|</span>
        <span><strong>P2:</strong> Arrows Move/Jump • Double-Tap ←/→ Dash • J Combo • K Kick • J+K Throw • L Block/Parry • Enter Special</span>
      </footer>
    </section>
  `;

  const p1Canvas = container.querySelector('#p1-portrait-canvas') as HTMLCanvasElement;
  const p2Canvas = container.querySelector('#p2-portrait-canvas') as HTMLCanvasElement;
  renderPortraitIntoCanvas(p1Canvas, p1, state.sprites);
  renderPortraitIntoCanvas(p2Canvas, p2, state.sprites);

  container.querySelectorAll<HTMLCanvasElement>('canvas[data-portrait-id]').forEach((canvas) => {
    const id = canvas.dataset.portraitId;
    const fighter = state.roster.find((f) => f.id === id);
    if (fighter) {
      renderPortraitIntoCanvas(canvas, fighter, state.sprites);
    }
  });

  // Render crisp 8-bit canvas thumbnails for all 3 stages
  container.querySelectorAll<HTMLCanvasElement>('canvas[data-stage-thumb]').forEach((canvas) => {
    const stageId = canvas.dataset.stageThumb as StageId | undefined;
    if (stageId) {
      renderStageThumbnail(canvas, stageId);
    }
  });

  container.querySelector('#mode-cpu-btn')?.addEventListener('click', () => cb.onChangeMode('CPU'));
  container.querySelector('#mode-2p-btn')?.addEventListener('click', () => cb.onChangeMode('LOCAL_2P'));
  container.querySelector('#open-quick-add-btn')?.addEventListener('click', cb.onOpenQuickAdd);
  container.querySelector('#select-mute-btn')?.addEventListener('click', cb.onToggleMute);
  container.querySelector('#randomize-btn')?.addEventListener('click', cb.onRandomize);
  container.querySelector('#start-fight-btn')?.addEventListener('click', cb.onStartMatch);

  container.querySelector('#pick-p1-tab')?.addEventListener('click', () => cb.onSwitchActiveSlot(0));
  container.querySelector('#pick-p2-tab')?.addEventListener('click', () => cb.onSwitchActiveSlot(1));
  container.querySelector('#p1-panel')?.addEventListener('click', () => cb.onSwitchActiveSlot(0));
  container.querySelector('#p2-panel')?.addEventListener('click', () => cb.onSwitchActiveSlot(1));

  container.querySelectorAll<HTMLButtonElement>('button[data-fighter-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.fighterId;
      if (id) cb.onSelectFighter(state.activeSlot, id);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('button[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.deleteId;
      if (id) cb.onDeleteCustom(id);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('button[data-stage-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.dataset.stageId as StageId | undefined;
      if (sid) cb.onSelectStage(sid);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('button[data-rule-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.ruleKey as keyof HouseRules | undefined;
      if (key) cb.onToggleHouseRule(key);
    });
  });
}
