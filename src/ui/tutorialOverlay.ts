import {
  TUTORIAL_EXPLAINER_CARDS,
  type TutorialController,
} from '../tutorial/tutorialController';

export type TutorialInputHintMode = 'kb' | 'pad' | 'touch';

/**
 * First-time launch prompt asking if the player wants to play the Interactive Tutorial.
 */
export function openFirstTimeTutorialModal(
  onPlayTutorial: () => void,
  onSkip: () => void
): () => void {
  const existing = document.getElementById('first-time-tutorial-modal');
  existing?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'first-time-tutorial-modal';
  overlay.className = 'modal-backdrop';
  overlay.innerHTML = `
    <div class="modal-card tutorial-prompt-card" role="dialog" aria-modal="true" aria-labelledby="tut-prompt-title">
      <div class="brand-badge">WELCOME TO AVIV SHOWDOWN</div>
      <h2 id="tut-prompt-title" class="tutorial-prompt-title">NEW CHALLENGER!</h2>
      <p class="tutorial-prompt-copy">
        Want a quick 60-second interactive Tutorial covering <strong>Dash</strong>, <strong>Combos</strong>, <strong>Shield vs. Throw</strong>, and <strong>Special Moves</strong>?
      </p>
      <div class="tutorial-prompt-actions">
        <button type="button" id="tut-prompt-play-btn" class="arcade-btn arcade-btn-primary">▶ PLAY TUTORIAL</button>
        <button type="button" id="tut-prompt-skip-btn" class="arcade-btn arcade-btn-ghost">SKIP FOR NOW</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const cleanup = () => {
    overlay.remove();
  };

  overlay.querySelector('#tut-prompt-play-btn')?.addEventListener('click', () => {
    cleanup();
    onPlayTutorial();
  });
  overlay.querySelector('#tut-prompt-skip-btn')?.addEventListener('click', () => {
    cleanup();
    onSkip();
  });

  return cleanup;
}

/**
 * Renders the 4 concise, input-aware 8-bit visual explainer cards before the dummy fight.
 */
export function renderTutorialExplainer(
  container: HTMLElement,
  defaultMode: TutorialInputHintMode,
  onStartPractice: () => void,
  onExit: () => void
): void {
  let activeMode: TutorialInputHintMode = defaultMode;
  let cardIndex = 0;

  const render = () => {
    const card = TUTORIAL_EXPLAINER_CARDS[cardIndex] ?? TUTORIAL_EXPLAINER_CARDS[0];
    const isLast = cardIndex >= TUTORIAL_EXPLAINER_CARDS.length - 1;
    const controlText =
      activeMode === 'touch'
        ? card.touchControl
        : activeMode === 'pad'
          ? card.padControl
          : card.kbControl;

    container.innerHTML = `
      <section class="tutorial-explainer-screen" id="tutorial-explainer-screen">
        <div class="tutorial-explainer-shell" style="--tut-accent:${card.accent}">
          <header class="tutorial-explainer-header">
            <div>
              <div class="brand-badge">INTERACTIVE TUTORIAL • CARD ${cardIndex + 1} OF ${TUTORIAL_EXPLAINER_CARDS.length}</div>
              <h1 class="game-title stage-screen-title">HOW TO FIGHT</h1>
            </div>
            <button type="button" id="tut-exit-explainer-btn" class="arcade-btn arcade-btn-ghost">EXIT</button>
          </header>

          <div class="tut-mode-tabs" role="tablist" aria-label="Input Controls Display">
            <button type="button" data-tut-mode="kb" class="mode-tab ${activeMode === 'kb' ? 'is-active' : ''}">⌨️ KEYBOARD</button>
            <button type="button" data-tut-mode="pad" class="mode-tab ${activeMode === 'pad' ? 'is-active' : ''}">🎮 CONTROLLER</button>
            <button type="button" data-tut-mode="touch" class="mode-tab ${activeMode === 'touch' ? 'is-active' : ''}">📱 MOBILE</button>
          </div>

          <div class="tut-card-hero" id="tut-card-hero">
            <div class="tut-card-icon">${card.icon}</div>
            <h2 class="tut-card-title">${card.title}</h2>
            <p class="tut-card-summary">${card.summary}</p>
            <div class="tut-control-pill">${controlText}</div>
          </div>

          <div class="tut-card-dots">
            ${TUTORIAL_EXPLAINER_CARDS.map(
              (c, i) =>
                `<button type="button" data-tut-dot="${i}" class="tut-dot ${i === cardIndex ? 'is-active' : ''}" aria-label="${c.title}"></button>`
            ).join('')}
          </div>

          <footer class="tut-explainer-footer">
            <button type="button" id="tut-prev-card-btn" class="arcade-btn arcade-btn-ghost" ${cardIndex === 0 ? 'disabled' : ''}>◀ PREV</button>
            <button type="button" id="tut-skip-to-dummy-btn" class="arcade-btn arcade-btn-ghost">SKIP TO DUMMY</button>
            ${
              isLast
                ? `<button type="button" id="tut-start-practice-btn" class="arcade-btn arcade-btn-primary">START DUMMY PRACTICE ▶</button>`
                : `<button type="button" id="tut-next-card-btn" class="arcade-btn arcade-btn-primary">NEXT ▶</button>`
            }
          </footer>
        </div>
      </section>
    `;

    container.querySelector('#tut-exit-explainer-btn')?.addEventListener('click', onExit);
    container.querySelector('#tut-skip-to-dummy-btn')?.addEventListener('click', onStartPractice);
    container.querySelector('#tut-start-practice-btn')?.addEventListener('click', onStartPractice);
    container.querySelector('#tut-prev-card-btn')?.addEventListener('click', () => {
      if (cardIndex > 0) {
        cardIndex--;
        render();
      }
    });
    container.querySelector('#tut-next-card-btn')?.addEventListener('click', () => {
      if (cardIndex < TUTORIAL_EXPLAINER_CARDS.length - 1) {
        cardIndex++;
        render();
      }
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-tut-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.tutMode as TutorialInputHintMode | undefined;
        if (m) {
          activeMode = m;
          render();
        }
      });
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-tut-dot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.tutDot);
        if (!Number.isNaN(idx)) {
          cardIndex = idx;
          render();
        }
      });
    });
  };

  render();
}

/**
 * Compact live interactive checklist overlay mounted inside the Match arena during Tutorial Mode.
 */
export class TutorialChecklistHud {
  private readonly el: HTMLDivElement;
  private readonly controller: TutorialController;
  private readonly hintMode: TutorialInputHintMode;
  private readonly onExit: () => void;

  constructor(
    parent: HTMLElement,
    controller: TutorialController,
    hintMode: TutorialInputHintMode,
    onExit: () => void
  ) {
    this.controller = controller;
    this.hintMode = hintMode;
    this.onExit = onExit;

    this.el = document.createElement('div');
    this.el.id = 'tutorial-checklist-hud';
    this.el.className = 'tutorial-checklist-hud';
    parent.appendChild(this.el);
    this.render();
  }

  public render(): void {
    const active = this.controller.activeStep;
    const isComplete = this.controller.isComplete;
    const activeHint = active
      ? this.hintMode === 'touch'
        ? active.hintTouch
        : this.hintMode === 'pad'
          ? active.hintPad
          : active.hintKb
      : 'All moves mastered! Practice freely or exit to Main Menu.';

    this.el.innerHTML = `
      <div class="tut-hud-header">
        <span class="tut-hud-badge">${isComplete ? '✅ TUTORIAL COMPLETE!' : '🎓 TRAINING CHECKLIST'}</span>
        <button type="button" id="tut-hud-exit-btn" class="arcade-btn arcade-btn-ghost tut-hud-exit">EXIT TUTORIAL</button>
      </div>
      <div class="tut-hud-active-hint" id="tut-hud-active-hint">${activeHint}</div>
      <ul class="tut-hud-list" id="tut-hud-list">
        ${this.controller.items
          .map((item) => {
            const isCurrent = active?.id === item.id;
            return `
              <li class="tut-hud-item ${item.done ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}" data-tut-step="${item.id}">
                <span class="tut-check">${item.done ? '☑' : '☐'}</span>
                <span>${item.label}</span>
              </li>
            `;
          })
          .join('')}
      </ul>
      ${
        isComplete
          ? `<div class="tut-complete-bar"><button type="button" id="tut-hud-finish-btn" class="arcade-btn arcade-btn-primary">DONE — BACK TO MENU ▶</button></div>`
          : ''
      }
    `;

    this.el.querySelector('#tut-hud-exit-btn')?.addEventListener('click', this.onExit);
    this.el.querySelector('#tut-hud-finish-btn')?.addEventListener('click', this.onExit);
  }

  public destroy(): void {
    this.el.remove();
  }
}
