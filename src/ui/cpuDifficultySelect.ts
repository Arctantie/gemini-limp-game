import { CPU_DIFFICULTY_PRESETS } from '../engine/ai';
import type { CpuDifficulty, FighterConfig, HouseRules, LoadedFighterSprites, StageId } from '../engine/types';
import { drawSpriteContain, getCachedFighterSprites } from '../rendering/spriteLoader';
import { renderStageThumbnail } from '../rendering/stageRenderer';
import { getStageConfig } from '../stages/stages';

export interface CpuDifficultySelectState {
  p1: FighterConfig;
  p2: FighterConfig;
  sprites: Map<string, LoadedFighterSprites>;
  stageId: StageId;
  cpuDifficulty: CpuDifficulty;
  houseRules: HouseRules;
  muted: boolean;
}

export interface CpuDifficultySelectCallbacks {
  onFocusDifficulty: (difficulty: CpuDifficulty) => void;
  onSelectDifficulty: (difficulty: CpuDifficulty) => void;
  onBack: () => void;
  onToggleMute: () => void;
  onOpenControls: () => void;
}

const TIERS: readonly CpuDifficulty[] = ['easy', 'medium', 'hard'];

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

/**
 * Dedicated CPU Difficulty Select screen shown ONLY in 1P vs. CPU mode
 * right after Stage Select and immediately before the Pre-Match Intro Dialogue.
 * Selecting a tier saves the preference and launches the match immediately.
 */
export function renderCpuDifficultySelect(
  container: HTMLElement,
  state: CpuDifficultySelectState,
  cb: CpuDifficultySelectCallbacks
): () => void {
  const stage = getStageConfig(state.stageId);

  container.innerHTML = `
    <section class="stage-select-screen cpu-diff-screen" id="cpu-difficulty-screen">
      <header class="arcade-header stage-select-header">
        <div class="stage-header-left">
          <button type="button" id="cpu-diff-back-btn" class="arcade-btn arcade-btn-ghost">◀ BACK</button>
          <div class="brand-lockup">
            <div class="brand-badge">STEP 3 OF 3 • 1P VS CPU</div>
            <h1 class="game-title stage-screen-title">SELECT CPU DIFFICULTY</h1>
          </div>
        </div>

        <div class="stage-matchup-strip" aria-label="Locked Matchup">
          <div class="stage-fighter-chip chip-p1">
            <canvas id="diff-p1-portrait" width="44" height="44" class="pixel-canvas stage-mini-portrait"></canvas>
            <span>${state.p1.name}</span>
          </div>
          <span class="vs-emblem">VS</span>
          <div class="stage-fighter-chip chip-p2">
            <canvas id="diff-p2-portrait" width="44" height="44" class="pixel-canvas stage-mini-portrait"></canvas>
            <span>${state.p2.name}</span>
          </div>
        </div>

        <div class="header-controls">
          <span class="match-stage-pill">${stage.name}</span>
          <button type="button" id="cpu-diff-controls-btn" class="arcade-btn arcade-btn-ghost" aria-label="View Controls">
            🎮 CONTROLS
          </button>
          <button type="button" id="cpu-diff-mute-btn" class="arcade-btn arcade-btn-ghost">
            ${state.muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
        </div>
      </header>

      <div class="cpu-diff-stage-preview-row">
        <canvas id="diff-stage-thumb" width="320" height="180" class="pixel-canvas cpu-diff-mini-stage"></canvas>
        <div class="cpu-diff-stage-info">
          <div class="cpu-diff-stage-kicker">SELECTED ARENA</div>
          <div class="cpu-diff-stage-name">${stage.name}</div>
          <div class="cpu-diff-stage-sub">${stage.subtitle}</div>
        </div>
      </div>

      <div class="cpu-tier-grid" id="cpu-difficulty-selector" role="listbox" aria-label="CPU Difficulty">
        ${TIERS.map((tier) => {
          const preset = CPU_DIFFICULTY_PRESETS[tier];
          const isSelected = state.cpuDifficulty === tier;
          const accent = tier === 'easy' ? '#4ade80' : tier === 'medium' ? '#ffb703' : '#ff4d5a';
          const badge = tier === 'easy' ? 'CASUAL' : tier === 'medium' ? 'RECOMMENDED' : 'CHALLENGE';
          const bars = tier === 'easy' ? 1 : tier === 'medium' ? 2 : 3;
          return `
            <button
              type="button"
              id="cpu-diff-${tier}-btn"
              data-cpu-diff="${tier}"
              role="option"
              aria-selected="${isSelected}"
              class="cpu-tier-card cpu-tier-${tier} ${isSelected ? 'is-selected' : ''}"
              style="--tier-accent:${accent}"
            >
              <div class="cpu-tier-top">
                <span class="cpu-tier-badge">${badge}</span>
                <span class="cpu-tier-pips" aria-hidden="true">
                  ${[1, 2, 3].map((n) => `<span class="cpu-pip ${n <= bars ? 'is-filled' : ''}"></span>`).join('')}
                </span>
              </div>
              <div class="cpu-tier-name">${preset.label}</div>
              <p class="cpu-tier-desc">${preset.description}</p>
              <div class="cpu-tier-cta">${isSelected ? 'LAST USED • START ▶' : 'SELECT & FIGHT ▶'}</div>
            </button>
          `;
        }).join('')}
      </div>

      <footer class="stage-select-footer">
        <div class="stage-nav-hint">
          <span><kbd>←</kbd><kbd>→</kbd> / <kbd>D-Pad</kbd> Choose Tier</span>
          <span><kbd>Enter</kbd> / <kbd>A</kbd> Start Fight</span>
          <span><kbd>Esc</kbd> / <kbd>B</kbd> Back to Stage</span>
        </div>
        <div class="stage-footer-actions">
          <button type="button" id="cpu-diff-back-footer-btn" class="arcade-btn arcade-btn-ghost">◀ CHANGE STAGE</button>
        </div>
      </footer>
    </section>
  `;

  const p1Canvas = container.querySelector('#diff-p1-portrait') as HTMLCanvasElement | null;
  const p2Canvas = container.querySelector('#diff-p2-portrait') as HTMLCanvasElement | null;
  const stCanvas = container.querySelector('#diff-stage-thumb') as HTMLCanvasElement | null;
  if (p1Canvas) renderMiniPortrait(p1Canvas, state.p1, state.sprites);
  if (p2Canvas) renderMiniPortrait(p2Canvas, state.p2, state.sprites);
  if (stCanvas) renderStageThumbnail(stCanvas, state.stageId);

  container.querySelector('#cpu-diff-back-btn')?.addEventListener('click', cb.onBack);
  container.querySelector('#cpu-diff-back-footer-btn')?.addEventListener('click', cb.onBack);
  container.querySelector('#cpu-diff-controls-btn')?.addEventListener('click', cb.onOpenControls);
  container.querySelector('#cpu-diff-mute-btn')?.addEventListener('click', cb.onToggleMute);

  container.querySelectorAll<HTMLButtonElement>('button[data-cpu-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const diff = btn.dataset.cpuDiff as CpuDifficulty | undefined;
      if (diff) cb.onSelectDifficulty(diff);
    });
  });

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      const idx = TIERS.indexOf(state.cpuDifficulty);
      const next = TIERS[(idx + 1) % TIERS.length];
      cb.onFocusDifficulty(next);
    } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      const idx = TIERS.indexOf(state.cpuDifficulty);
      const prev = TIERS[(idx - 1 + TIERS.length) % TIERS.length];
      cb.onFocusDifficulty(prev);
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      e.preventDefault();
      cb.onSelectDifficulty(state.cpuDifficulty);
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
