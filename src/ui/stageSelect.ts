import type {
  FighterConfig,
  HouseRules,
  LoadedFighterSprites,
  MatchMode,
  StageId,
} from '../engine/types';
import type { NetRole } from '../net/protocol';
import { drawSpriteContain, getCachedFighterSprites } from '../rendering/spriteLoader';
import { renderStageThumbnail } from '../rendering/stageRenderer';
import { STAGES } from '../stages/stages';

export interface StageSelectState {
  p1: FighterConfig;
  p2: FighterConfig;
  sprites: Map<string, LoadedFighterSprites>;
  mode: MatchMode;
  stageId: StageId;
  houseRules: HouseRules;
  muted: boolean;
  online?: {
    role: NetRole;
    roomCode: string;
  };
}

export interface StageSelectCallbacks {
  onSelectStage: (stageId: StageId) => void;
  onRandomStage: () => void;
  onConfirmStage: () => void;
  onBack: () => void;
  onToggleMute: () => void;
  onOpenControls: () => void;
  onDisconnectOnline?: () => void;
}

function renderMiniPortrait(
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

function getRuleTags(rules: HouseRules): string[] {
  const tags: string[] = [];
  if (rules.lowGravity) tags.push('LOW GRAVITY');
  if (rules.hyperSpeed) tags.push('HYPER 1.5X');
  if (rules.infiniteMeter) tags.push('INF METER');
  if (rules.oneHpSuddenDeath) tags.push('1-HP DEATH');
  if (rules.stageHazardsOff) tags.push('HAZARDS OFF');
  return tags;
}

/**
 * Renders the dedicated Stage Select screen right after Character Select.
 * In Online 1v1, the Host picks and launches the Stage while the Guest sees live stage previews.
 * Returns a cleanup callback that detaches keyboard navigation listeners.
 */
export function renderStageSelect(
  container: HTMLElement,
  state: StageSelectState,
  cb: StageSelectCallbacks
): () => void {
  const activeStage = STAGES.find((s) => s.id === state.stageId) ?? STAGES[0];
  const ruleTags = getRuleTags(state.houseRules);
  const isGuest = state.online?.role === 'GUEST';

  container.innerHTML = `
    <section class="stage-select-screen" id="stage-select-screen">
      <header class="arcade-header stage-select-header">
        <div class="stage-header-left">
          ${
            isGuest
              ? `<button type="button" id="stage-disconnect-btn" class="arcade-btn arcade-btn-ghost">DISCONNECT</button>`
              : `<button type="button" id="stage-back-btn" class="arcade-btn arcade-btn-ghost">◀ BACK</button>`
          }
          <div class="brand-lockup">
            <div class="brand-badge">${
              state.online
                ? `ONLINE ROOM ${state.online.roomCode} • ${isGuest ? 'WAITING FOR HOST' : 'HOST ARENA PICK'}`
                : state.mode === 'CPU'
                  ? 'STEP 2 OF 3 • ARENA PICK'
                  : 'STEP 2 OF 2 • ARENA PICK'
            }</div>
            <h1 class="game-title stage-screen-title">${isGuest ? 'HOST PICKING STAGE...' : 'SELECT STAGE'}</h1>
          </div>
        </div>

        <div class="stage-matchup-strip" aria-label="Locked Matchup">
          <div class="stage-fighter-chip chip-p1">
            <canvas id="stage-p1-portrait" width="44" height="44" class="pixel-canvas stage-mini-portrait"></canvas>
            <span>${state.p1.name}</span>
          </div>
          <span class="vs-emblem">VS</span>
          <div class="stage-fighter-chip chip-p2">
            <canvas id="stage-p2-portrait" width="44" height="44" class="pixel-canvas stage-mini-portrait"></canvas>
            <span>${state.p2.name}</span>
          </div>
        </div>

        <div class="header-controls">
          <span class="match-mode-pill">${
            state.mode === 'ONLINE_1V1' || state.mode === 'ONLINE_2V2'
              ? `ONLINE ${state.mode === 'ONLINE_2V2' ? '2V2' : '1V1'} • ${state.online?.roomCode ?? ''}`
              : state.mode === 'TEAM_2V2'
                ? '2V2 TEAM'
                : state.mode === 'CPU'
                  ? '1P VS CPU'
                  : 'LOCAL 2P'
          }</span>
          <button type="button" id="stage-controls-btn" class="arcade-btn arcade-btn-ghost" aria-label="View Controls">
            🎮 CONTROLS
          </button>
          <button type="button" id="stage-mute-btn" class="arcade-btn arcade-btn-ghost">
            ${state.muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
        </div>
      </header>

      ${
        ruleTags.length > 0
          ? `<div class="stage-rules-strip" aria-label="Active House Rules">
              <span class="stage-rules-label">HOUSE RULES:</span>
              ${ruleTags.map((t) => `<span class="match-rule-pill">${t}</span>`).join('')}
            </div>`
          : ''
      }

      <div class="stage-showcase-grid" id="stage-picker-grid" role="listbox" aria-label="Choose Battle Stage">
        ${STAGES.map((stage) => {
          const selected = stage.id === activeStage.id;
          return `
            <button
              type="button"
              id="stage-card-${stage.id}"
              data-stage-id="${stage.id}"
              role="option"
              aria-selected="${selected}"
              class="stage-select-card ${selected ? 'is-selected' : ''}"
              style="--stage-accent:${stage.accentColor}"
              ${isGuest ? 'disabled' : ''}
            >
              <div class="stage-preview-wrap">
                <canvas
                  class="pixel-canvas stage-large-preview"
                  width="320"
                  height="180"
                  data-stage-thumb="${stage.id}"
                ></canvas>
                ${selected ? `<span class="stage-selected-pill">${isGuest ? 'HOST PICK' : 'SELECTED'}</span>` : ''}
              </div>
              <div class="stage-select-meta">
                <div class="stage-select-name">${stage.name}</div>
                <div class="stage-select-sub">${stage.subtitle}</div>
                <div class="stage-select-hazards">
                  ${
                    state.houseRules.stageHazardsOff
                      ? 'Hazards Off (Clean 1v1)'
                      : stage.hazardSummary
                  }
                </div>
              </div>
            </button>
          `;
        }).join('')}
      </div>

      <footer class="stage-select-footer">
        ${
          isGuest
            ? `
              <div class="room-status-pill is-pulsing" id="guest-stage-wait-status" style="margin:0 auto;">
                WAITING FOR HOST TO START MATCH ON ${activeStage.name}...
              </div>
            `
            : `
              <div class="stage-nav-hint">
                <span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> / <kbd>WASD</kbd> Pick Arena</span>
                <span><kbd>Enter</kbd> / <kbd>Space</kbd> ${state.mode === 'CPU' ? 'Choose Difficulty' : 'Start Fight'}</span>
                <span><kbd>Esc</kbd> Back</span>
              </div>
              <div class="stage-footer-actions">
                <button type="button" id="stage-back-footer-btn" class="arcade-btn arcade-btn-ghost">◀ CHANGE FIGHTERS</button>
                <button type="button" id="stage-random-btn" class="arcade-btn arcade-btn-secondary">🎲 RANDOM MAP</button>
                <button type="button" id="stage-confirm-btn" class="arcade-btn arcade-btn-primary start-fight-btn">
                  ${state.mode === 'CPU' ? 'NEXT: CPU DIFFICULTY ▶' : `START FIGHT ON ${activeStage.name} ▶`}
                </button>
              </div>
            `
        }
      </footer>
    </section>
  `;

  const p1Canvas = container.querySelector('#stage-p1-portrait') as HTMLCanvasElement | null;
  const p2Canvas = container.querySelector('#stage-p2-portrait') as HTMLCanvasElement | null;
  if (p1Canvas) renderMiniPortrait(p1Canvas, state.p1, state.sprites);
  if (p2Canvas) renderMiniPortrait(p2Canvas, state.p2, state.sprites);

  container.querySelectorAll<HTMLCanvasElement>('canvas[data-stage-thumb]').forEach((canvas) => {
    const sid = canvas.dataset.stageThumb as StageId | undefined;
    if (sid) {
      renderStageThumbnail(canvas, sid);
    }
  });

  container.querySelector('#stage-controls-btn')?.addEventListener('click', cb.onOpenControls);
  container.querySelector('#stage-mute-btn')?.addEventListener('click', cb.onToggleMute);
  container.querySelector('#stage-disconnect-btn')?.addEventListener('click', () => cb.onDisconnectOnline?.());

  if (isGuest) {
    return () => {};
  }

  container.querySelector('#stage-back-btn')?.addEventListener('click', cb.onBack);
  container.querySelector('#stage-back-footer-btn')?.addEventListener('click', cb.onBack);
  container.querySelector('#stage-random-btn')?.addEventListener('click', cb.onRandomStage);
  container.querySelector('#stage-confirm-btn')?.addEventListener('click', cb.onConfirmStage);

  container.querySelectorAll<HTMLButtonElement>('button[data-stage-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.dataset.stageId as StageId | undefined;
      if (!sid) return;
      if (sid === state.stageId) {
        cb.onConfirmStage();
      } else {
        cb.onSelectStage(sid);
      }
    });
  });

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const cols = 3;
    const idx = Math.max(0, STAGES.findIndex((s) => s.id === state.stageId));
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      const next = STAGES[(idx + 1) % STAGES.length];
      if (next) cb.onSelectStage(next.id);
    } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      const prev = STAGES[(idx - 1 + STAGES.length) % STAGES.length];
      if (prev) cb.onSelectStage(prev.id);
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      const down = STAGES[(idx + cols) % STAGES.length];
      if (down) cb.onSelectStage(down.id);
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      const up = STAGES[(idx - cols + STAGES.length) % STAGES.length];
      if (up) cb.onSelectStage(up.id);
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      e.preventDefault();
      cb.onConfirmStage();
    } else if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      cb.onBack();
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => {
    window.removeEventListener('keydown', handleKeyDown);
  };
}
