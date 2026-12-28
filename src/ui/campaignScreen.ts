import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_PERKS,
  CAMPAIGN_TITLES,
  getCampaignChapter,
  type CampaignChapter,
  type CampaignPerkId,
} from '../campaign/chapters';
import {
  getTotalCampaignStars,
  isFighterUnlockedInCampaign,
  type CampaignSaveData,
  type ChapterClearOutcome,
} from '../campaign/campaignStore';
import type { FighterConfig, LoadedFighterSprites, StageId } from '../engine/types';
import { drawSpriteContain, getCachedFighterSprites } from '../rendering/spriteLoader';
import { renderStageThumbnail } from '../rendering/stageRenderer';
import { getStageConfig } from '../stages/stages';

export interface CampaignHubState {
  roster: FighterConfig[];
  sprites: Map<string, LoadedFighterSprites>;
  save: CampaignSaveData;
  selectedChapter: number;
  selectedFighterId: string;
  muted: boolean;
}

export interface CampaignHubCallbacks {
  onBack: () => void;
  onSelectChapter: (chapterNumber: number) => void;
  onSelectFighter: (fighterId: string) => void;
  onEquipTitle: (titleId: string | null) => void;
  onStartChapter: (chapterNumber: number, fighterId: string) => void;
  onResumeRun: () => void;
  onResetRun: () => void;
  onToggleMute: () => void;
  onOpenControls: () => void;
}

function drawPortrait(
  canvas: HTMLCanvasElement,
  fighter: FighterConfig,
  sprites: Map<string, LoadedFighterSprites>
): void {
  const sp = sprites.get(fighter.id) ?? getCachedFighterSprites(fighter);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSpriteContain(
    ctx,
    sp.portraitSource,
    sp.portraitWidth,
    sp.portraitHeight,
    2,
    2,
    canvas.width - 4,
    canvas.height - 4
  );
}

function renderStarsHtml(earned: number): string {
  return [1, 2, 3]
    .map((n) => `<span class="camp-star ${n <= earned ? 'is-earned' : ''}">★</span>`)
    .join('');
}

export function renderCampaignHub(
  container: HTMLElement,
  state: CampaignHubState,
  cb: CampaignHubCallbacks
): void {
  const totalStars = getTotalCampaignStars(state.save);
  const maxStars = CAMPAIGN_CHAPTERS.length * 3;
  const activeChapter = getCampaignChapter(state.selectedChapter);
  const opponent = state.roster.find((f) => f.id === activeChapter.opponentId) ?? state.roster[0];
  const selectedFighter =
    state.roster.find((f) => f.id === state.selectedFighterId && isFighterUnlockedInCampaign(f, state.save)) ??
    state.roster.find((f) => isFighterUnlockedInCampaign(f, state.save)) ??
    state.roster[0];

  const activeRun = state.save.activeRun;
  const runFighter = activeRun ? state.roster.find((f) => f.id === activeRun.fighterId) : null;
  const runChapter = activeRun ? getCampaignChapter(activeRun.currentChapter) : null;

  container.innerHTML = `
    <section class="campaign-screen" id="campaign-screen">
      <header class="arcade-header campaign-header">
        <div class="stage-header-left">
          <button type="button" id="camp-back-btn" class="arcade-btn arcade-btn-ghost">◀ MENU</button>
          <div class="brand-lockup">
            <div class="brand-badge">8-CHAPTER STORY MODE • DAWN TO MIDNIGHT</div>
            <h1 class="game-title stage-screen-title">DAY-TO-NIGHT CAMPAIGN</h1>
          </div>
        </div>
        <div class="header-controls">
          <span class="camp-total-stars-pill" id="camp-total-stars">★ ${totalStars} / ${maxStars}</span>
          <button type="button" id="camp-controls-btn" class="arcade-btn arcade-btn-ghost">🎮 CONTROLS</button>
          <button type="button" id="camp-mute-btn" class="arcade-btn arcade-btn-ghost">
            ${state.muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
        </div>
      </header>

      ${
        activeRun && runFighter && runChapter
          ? `
            <div class="camp-resume-banner" id="camp-resume-banner">
              <div class="camp-resume-info">
                <span class="camp-resume-tag">ACTIVE RUN</span>
                <strong>${runFighter.name}</strong> • Chapter ${runChapter.chapterNumber}: ${getStageConfig(runChapter.stageId).name}
                <span class="camp-resume-meta">HP ${Math.round(activeRun.hpRatio * 100)}%${
                  activeRun.nextStartMeter > 0 ? ` • METER +${activeRun.nextStartMeter}%` : ''
                }${
                  activeRun.speedBonus > 0 ? ` • SPD +${Math.round(activeRun.speedBonus * 100)}%` : ''
                }</span>
              </div>
              <div class="camp-resume-actions">
                <button type="button" id="camp-resume-btn" class="arcade-btn arcade-btn-primary">▶ RESUME CH ${runChapter.chapterNumber}</button>
                <button type="button" id="camp-reset-run-btn" class="arcade-btn arcade-btn-ghost">RESET RUN</button>
              </div>
            </div>
          `
          : ''
      }

      <div class="camp-layout">
        <div class="camp-chapters-grid" id="camp-chapters-grid">
          ${CAMPAIGN_CHAPTERS.map((ch) => {
            const unlocked = ch.chapterNumber <= state.save.unlockedChapter;
            const selected = ch.chapterNumber === activeChapter.chapterNumber;
            const stars = state.save.chapterStars[ch.chapterNumber] ?? 0;
            const stage = getStageConfig(ch.stageId);
            const opp = state.roster.find((f) => f.id === ch.opponentId);
            return `
              <button
                type="button"
                id="camp-ch-${ch.chapterNumber}"
                data-chapter="${ch.chapterNumber}"
                class="camp-chapter-card ${selected ? 'is-selected' : ''} ${unlocked ? '' : 'is-locked'} tod-${ch.timeOfDay.toLowerCase()}"
                ${unlocked ? '' : 'disabled'}
              >
                <div class="camp-ch-thumb-wrap">
                  <canvas class="pixel-canvas camp-ch-thumb" width="220" height="104" data-camp-stage="${ch.stageId}"></canvas>
                  <span class="camp-tod-pill">${ch.timeOfDay}</span>
                  <span class="camp-diff-pill diff-${ch.difficulty}">${ch.difficulty.toUpperCase()}</span>
                  ${unlocked ? '' : '<div class="camp-lock-overlay">🔒 LOCKED</div>'}
                </div>
                <div class="camp-ch-body">
                  <div class="camp-ch-top">
                    <span class="camp-ch-num">CH ${ch.chapterNumber} • ${stage.name}</span>
                    <span class="camp-ch-stars">${renderStarsHtml(stars)}</span>
                  </div>
                  <div class="camp-ch-opp-row">
                    <canvas class="pixel-canvas camp-opp-mini" width="32" height="32" data-camp-opp="${ch.opponentId}"></canvas>
                    <div class="camp-ch-opp-meta">
                      <div class="camp-ch-opp-name">VS ${opp ? opp.name : ch.opponentId.toUpperCase()}</div>
                      <div class="camp-ch-twist">${ch.twistLabel}</div>
                    </div>
                  </div>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <aside class="camp-sidebar">
          <div class="camp-panel">
            <div class="camp-panel-title">CHOOSE YOUR FIGHTER <span class="camp-unlock-count">(${state.save.campaignUnlockedCharacters.length}/${state.roster.length} UNLOCKED)</span></div>
            <div class="camp-fighter-grid" id="camp-fighter-grid">
              ${state.roster
                .map((f) => {
                  const unlocked = isFighterUnlockedInCampaign(f, state.save);
                  const isSelected = f.id === selectedFighter.id;
                  const bossChapter = CAMPAIGN_CHAPTERS.find((c) => c.opponentId === f.id);
                  return `
                    <button
                      type="button"
                      data-camp-fighter="${f.id}"
                      class="camp-fighter-tile ${isSelected ? 'is-selected' : ''} ${unlocked ? '' : 'is-locked'}"
                      title="${unlocked ? `${f.name} — ${f.tagline}` : `Beat Chapter ${bossChapter?.chapterNumber ?? '?'} to unlock ${f.name} in Campaign`}"
                      ${unlocked ? '' : 'disabled'}
                    >
                      <canvas class="pixel-canvas camp-fighter-portrait" width="44" height="44" data-camp-fighter-canvas="${f.id}"></canvas>
                      <span class="camp-fighter-name">${unlocked ? f.name : `🔒 CH ${bossChapter?.chapterNumber ?? '?'}`}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div class="camp-panel">
            <div class="camp-panel-title">STAR TITLE BADGES</div>
            <div class="camp-titles-list" id="camp-titles-list">
              ${CAMPAIGN_TITLES.map((t) => {
                const unlocked = state.save.unlockedTitles.includes(t.id);
                const equipped = state.save.activeTitle === t.id;
                return `
                  <button
                    type="button"
                    data-title-id="${t.id}"
                    class="camp-title-chip ${equipped ? 'is-equipped' : ''} ${unlocked ? '' : 'is-locked'}"
                    ${unlocked ? '' : 'disabled'}
                    title="${t.description}"
                  >
                    <span>${unlocked ? '★' : '🔒'} ${t.name}</span>
                    <span class="camp-title-req">${equipped ? 'EQUIPPED' : `${t.minStars}★`}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="camp-launch-box">
            <div class="camp-launch-summary">
              <div class="camp-launch-ch">${activeChapter.title}</div>
              <div class="camp-launch-vs">${selectedFighter.name} VS ${opponent.name}</div>
              <div class="camp-launch-hint">1★ Clear • 2★ Win 2-0 • 3★ Finish ≥50% HP</div>
            </div>
            <button type="button" id="camp-start-btn" class="arcade-btn arcade-btn-primary start-fight-btn">
              FIGHT CHAPTER ${activeChapter.chapterNumber} ▶
            </button>
          </div>
        </aside>
      </div>
    </section>
  `;

  // Render pixel stage thumbnails & fighter portraits
  container.querySelectorAll<HTMLCanvasElement>('canvas[data-camp-stage]').forEach((c) => {
    const sid = c.dataset.campStage as StageId | undefined;
    if (sid) renderStageThumbnail(c, sid);
  });

  container.querySelectorAll<HTMLCanvasElement>('canvas[data-camp-opp]').forEach((c) => {
    const id = c.dataset.campOpp;
    const f = state.roster.find((r) => r.id === id);
    if (f) drawPortrait(c, f, state.sprites);
  });

  container.querySelectorAll<HTMLCanvasElement>('canvas[data-camp-fighter-canvas]').forEach((c) => {
    const id = c.dataset.campFighterCanvas;
    const f = state.roster.find((r) => r.id === id);
    if (f) drawPortrait(c, f, state.sprites);
  });

  container.querySelector('#camp-back-btn')?.addEventListener('click', cb.onBack);
  container.querySelector('#camp-controls-btn')?.addEventListener('click', cb.onOpenControls);
  container.querySelector('#camp-mute-btn')?.addEventListener('click', cb.onToggleMute);
  container.querySelector('#camp-resume-btn')?.addEventListener('click', cb.onResumeRun);
  container.querySelector('#camp-reset-run-btn')?.addEventListener('click', cb.onResetRun);
  container.querySelector('#camp-start-btn')?.addEventListener('click', () => {
    cb.onStartChapter(activeChapter.chapterNumber, selectedFighter.id);
  });

  container.querySelectorAll<HTMLButtonElement>('button[data-chapter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const num = Number(btn.dataset.chapter);
      if (num >= 1) cb.onSelectChapter(num);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('button[data-camp-fighter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.campFighter;
      if (id) cb.onSelectFighter(id);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('button[data-title-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.titleId;
      if (!tid) return;
      cb.onEquipTitle(state.save.activeTitle === tid ? null : tid);
    });
  });
}

export interface CampaignPerkScreenState {
  chapter: CampaignChapter;
  outcome: ChapterClearOutcome;
  unlockedOpponentName: string | null;
  playerName: string;
  remainingHpRatio: number;
  speedBonus: number;
  xpContainerHook?: (el: HTMLElement) => void;
}

export interface CampaignPerkCallbacks {
  onPickPerk: (perkId: CampaignPerkId) => void;
  onFinishCampaign: () => void;
  onReturnHub: () => void;
}

export function renderCampaignPerkScreen(
  container: HTMLElement,
  state: CampaignPerkScreenState,
  cb: CampaignPerkCallbacks
): void {
  const { chapter, outcome } = state;
  const nextChapter = !outcome.completedCampaign
    ? getCampaignChapter(chapter.chapterNumber + 1)
    : null;

  container.innerHTML = `
    <section class="campaign-perk-screen" id="campaign-perk-screen">
      <div class="camp-perk-card-shell">
        <div class="brand-badge">${
          outcome.completedCampaign ? 'CAMPAIGN COMPLETE • DAWN TO MIDNIGHT CONQUERED!' : `CHAPTER ${chapter.chapterNumber} CLEARED!`
        }</div>
        <h1 class="game-title camp-clear-title">${
          outcome.completedCampaign ? '🏆 AVIV CHAMPION!' : `VICTORY • ${chapter.title}`
        }</h1>

        <div class="camp-post-banter" id="camp-post-banter">
          "${chapter.postFightBanter}"
        </div>

        <div class="camp-stars-showcase" id="camp-stars-earned">
          ${renderStarsHtml(outcome.starsEarned)}
          <span class="camp-stars-label">${outcome.starsEarned} / 3 STARS ${
            outcome.starsEarned === 3
              ? '(≥50% HP MASTERY!)'
              : outcome.starsEarned === 2
                ? '(2–0 CLEAN SWEEP!)'
                : '(CHAPTER CLEARED)'
          }</span>
        </div>

        <div id="camp-xp-feedback-slot" class="xp-feedback-slot"></div>

        <div class="camp-unlock-notices">
          ${
            state.unlockedOpponentName
              ? `<div class="camp-unlock-pill">🔓 UNLOCKED FOR CAMPAIGN: <strong>${state.unlockedOpponentName}</strong></div>`
              : ''
          }
          ${outcome.newlyUnlockedTitles
            .map(
              (t) =>
                `<div class="camp-unlock-pill is-gold">★ NEW TITLE UNLOCKED: <strong>${t.name}</strong></div>`
            )
            .join('')}
        </div>

        ${
          outcome.completedCampaign
            ? `
              <div class="camp-finale-actions">
                <button type="button" id="camp-finish-hub-btn" class="arcade-btn arcade-btn-primary">CAMPAIGN HUB ▶</button>
                <button type="button" id="camp-finish-menu-btn" class="arcade-btn arcade-btn-ghost">MAIN MENU</button>
              </div>
            `
            : `
              <div class="camp-perk-header">
                <h2>PICK 1 OF 3 RUN PERKS</h2>
                <p>Current HP: <strong>${Math.round(state.remainingHpRatio * 100)}%</strong> • Next: <strong>Ch ${nextChapter?.chapterNumber} (${getStageConfig(nextChapter!.stageId).name})</strong></p>
              </div>
              <div class="camp-perk-grid" id="camp-perk-grid">
                ${CAMPAIGN_PERKS.map(
                  (perk) => `
                    <button type="button" id="perk-${perk.id}" data-perk-id="${perk.id}" class="camp-perk-choice">
                      <span class="camp-perk-icon">${perk.icon}</span>
                      <span class="camp-perk-badge">${perk.badge}</span>
                      <strong class="camp-perk-name">${perk.name}</strong>
                      <span class="camp-perk-desc">${perk.description}</span>
                    </button>
                  `
                ).join('')}
              </div>
              <div class="camp-perk-footer">
                <button type="button" id="camp-save-exit-btn" class="arcade-btn arcade-btn-ghost">SAVE & EXIT TO CAMPAIGN HUB</button>
              </div>
            `
        }
      </div>
    </section>
  `;

  container.querySelectorAll<HTMLButtonElement>('button[data-perk-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.perkId as CampaignPerkId | undefined;
      if (pid) cb.onPickPerk(pid);
    });
  });

  container.querySelector('#camp-finish-hub-btn')?.addEventListener('click', cb.onReturnHub);
  container.querySelector('#camp-finish-menu-btn')?.addEventListener('click', cb.onFinishCampaign);
  container.querySelector('#camp-save-exit-btn')?.addEventListener('click', cb.onReturnHub);

  const xpSlot = container.querySelector('#camp-xp-feedback-slot') as HTMLElement | null;
  if (xpSlot && state.xpContainerHook) {
    state.xpContainerHook(xpSlot);
  }
}
