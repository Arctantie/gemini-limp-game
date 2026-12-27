import { SoundEngine } from '../audio/soundEngine';
import { FixedTimestepLoop } from '../engine/gameLoop';
import { MatchEngine } from '../engine/match';
import type { FighterConfig, LoadedFighterSprites, MatchMode } from '../engine/types';
import {
  deleteCustomFighter,
  getFullRoster,
  saveCustomFighter,
} from '../fighters/customRoster';
import { InputManager } from '../input/inputManager';
import { ArenaRenderer } from '../rendering/arenaRenderer';
import {
  drawSpriteContain,
  loadFighterSprites,
  preloadRosterSprites,
} from '../rendering/spriteLoader';
import { renderCharacterSelect } from './characterSelect';
import { openQuickAddModal } from './quickAddModal';
import { isTouchOrNarrowDevice, TouchControls } from './touchControls';

type AppScreen = 'SELECT' | 'MATCH';

export class AvivShowdownApp {
  private readonly root: HTMLElement;
  private readonly sound = new SoundEngine();
  private readonly input = new InputManager();

  private screen: AppScreen = 'SELECT';
  private roster: FighterConfig[] = getFullRoster();
  private sprites = new Map<string, LoadedFighterSprites>();

  private mode: MatchMode = 'CPU';
  private p1Id: string;
  private p2Id: string;
  private activeSlot: 0 | 1 = 0;

  private match: MatchEngine | null = null;
  private loop: FixedTimestepLoop | null = null;
  private touchControls: TouchControls | null = null;
  private showTouchPadOverride: boolean | null = null;
  private portraitDismissed = false;
  private matchLaunchToken = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.p1Id = this.roster[0]?.id ?? 'haitin';
    this.p2Id = this.roster[1]?.id ?? this.roster[0]?.id ?? 'nadav';

    const unlockOnce = () => {
      this.sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    window.addEventListener('resize', this.handleViewportChange);
    window.addEventListener('orientationchange', this.handleViewportChange);

    this.renderCurrentScreen();
    void this.preloadAllSprites();
  }

  private async preloadAllSprites(): Promise<void> {
    this.sprites = await preloadRosterSprites(this.roster);
    if (this.screen === 'SELECT') {
      this.renderSelectScreen();
    }
  }

  private handleViewportChange = (): void => {
    if (this.screen === 'MATCH') {
      this.syncTouchVisibility();
    }
  };

  private renderCurrentScreen(): void {
    if (this.screen === 'SELECT') {
      this.stopMatch();
      this.renderSelectScreen();
    } else {
      void this.launchMatchScreen();
    }
  }

  private renderSelectScreen(): void {
    this.input.setMatchActive(false);
    renderCharacterSelect(
      this.root,
      {
        roster: this.roster,
        sprites: this.sprites,
        mode: this.mode,
        p1Id: this.p1Id,
        p2Id: this.p2Id,
        activeSlot: this.activeSlot,
        muted: this.sound.isMuted(),
      },
      {
        onSelectFighter: (slot, fighterId) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          if (slot === 0) {
            this.p1Id = fighterId;
            this.activeSlot = 1;
          } else {
            this.p2Id = fighterId;
          }
          this.renderSelectScreen();
        },
        onSwitchActiveSlot: (slot) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.activeSlot = slot;
          this.renderSelectScreen();
        },
        onChangeMode: (mode) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.mode = mode;
          this.renderSelectScreen();
        },
        onToggleMute: () => {
          this.sound.unlock();
          this.sound.toggleMute();
          this.renderSelectScreen();
        },
        onOpenQuickAdd: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          const modal = openQuickAddModal({
            onSave: async (newFighter) => {
              saveCustomFighter(newFighter);
              this.roster = getFullRoster();
              const loaded = await loadFighterSprites(newFighter);
              this.sprites.set(newFighter.id, loaded);
              this.p1Id = newFighter.id;
              this.sound.playMenuConfirm();
              this.renderSelectScreen();
            },
            onClose: () => {
              this.sound.playMenuBlip();
            },
          });
          document.body.appendChild(modal);
        },
        onDeleteCustom: (fighterId) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          deleteCustomFighter(fighterId);
          this.roster = getFullRoster();
          if (this.p1Id === fighterId) this.p1Id = this.roster[0].id;
          if (this.p2Id === fighterId) this.p2Id = this.roster[1]?.id ?? this.roster[0].id;
          this.renderSelectScreen();
        },
        onRandomize: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          if (this.roster.length >= 2) {
            const idx1 = Math.floor(Math.random() * this.roster.length);
            let idx2 = Math.floor(Math.random() * this.roster.length);
            if (idx2 === idx1) idx2 = (idx1 + 1) % this.roster.length;
            this.p1Id = this.roster[idx1].id;
            this.p2Id = this.roster[idx2].id;
          }
          this.renderSelectScreen();
        },
        onStartMatch: () => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.screen = 'MATCH';
          this.portraitDismissed = false;
          this.renderCurrentScreen();
        },
      }
    );
  }

  /**
   * Ensures both selected fighters' PNG sprites are preloaded before rendering
   * the match canvas and starting the 60 FPS loop.
   */
  private async launchMatchScreen(): Promise<void> {
    const token = ++this.matchLaunchToken;
    const p1Config = this.roster.find((f) => f.id === this.p1Id) ?? this.roster[0];
    const p2Config = this.roster.find((f) => f.id === this.p2Id) ?? this.roster[1] ?? this.roster[0];

    const [p1Sprites, p2Sprites] = await Promise.all([
      loadFighterSprites(p1Config),
      loadFighterSprites(p2Config),
    ]);
    this.sprites.set(p1Config.id, p1Sprites);
    this.sprites.set(p2Config.id, p2Sprites);

    if (token !== this.matchLaunchToken || this.screen !== 'MATCH') {
      return;
    }

    this.root.innerHTML = `
      <section class="match-screen" id="match-screen">
        <header class="match-topbar">
          <div class="match-topbar-left">
            <button type="button" id="back-to-select-btn" class="arcade-btn arcade-btn-ghost compact-btn">◀ ROSTER</button>
            <span class="match-mode-pill">${this.mode === 'CPU' ? '1P VS CPU' : 'LOCAL 2P'}</span>
          </div>
          <div class="match-topbar-title">AVIV SHOWDOWN</div>
          <div class="match-topbar-right">
            <button type="button" id="toggle-touch-btn" class="arcade-btn arcade-btn-ghost compact-btn">TOUCH PAD</button>
            <button type="button" id="match-mute-btn" class="arcade-btn arcade-btn-ghost compact-btn">
              ${this.sound.isMuted() ? 'SFX: OFF' : 'SFX: ON'}
            </button>
          </div>
        </header>

        <div class="arena-viewport" id="arena-viewport">
          <div class="arena-frame">
            <canvas id="game-canvas" class="pixel-canvas arena-canvas"></canvas>

            <!-- Post-Match Victory Overlay -->
            <div class="victory-overlay is-hidden" id="victory-overlay" role="dialog" aria-live="polite">
              <div class="victory-card">
                <div class="victory-kicker">MATCH COMPLETE</div>
                <div class="victory-winner-row">
                  <canvas id="victory-portrait" width="96" height="96" class="pixel-canvas victory-portrait"></canvas>
                  <div>
                    <h2 id="victory-headline" class="victory-headline">WINNER!</h2>
                    <p id="victory-sub" class="victory-sub">2 - 0</p>
                  </div>
                </div>
                <div class="victory-actions">
                  <button type="button" id="rematch-btn" class="arcade-btn arcade-btn-primary">REMATCH</button>
                  <button type="button" id="victory-select-btn" class="arcade-btn arcade-btn-secondary">CHARACTER SELECT</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <footer class="controls-legend" id="controls-legend">
          <div class="legend-group">
            <span class="legend-tag legend-p1">P1</span>
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move/Jump</span>
            <span><kbd>F</kbd> Punch</span>
            <span><kbd>G</kbd> Kick</span>
            <span><kbd>H</kbd> Block</span>
            <span><kbd>Space</kbd> Special</span>
          </div>
          <div class="legend-group ${this.mode === 'CPU' ? 'is-dimmed' : ''}">
            <span class="legend-tag legend-p2">${this.mode === 'CPU' ? 'CPU' : 'P2'}</span>
            <span><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> Move/Jump</span>
            <span><kbd>J</kbd> Punch</span>
            <span><kbd>K</kbd> Kick</span>
            <span><kbd>L</kbd> Block</span>
            <span><kbd>Enter</kbd> Special</span>
          </div>
        </footer>

        <!-- Mobile Portrait Orientation Guard -->
        <div class="rotate-overlay" id="rotate-overlay" aria-live="polite">
          <div class="rotate-card">
            <div class="rotate-icon" aria-hidden="true">📱↻</div>
            <h2>ROTATE TO LANDSCAPE</h2>
            <p>Turn your phone sideways for the full 16:9 arcade arena and multi-touch controls.</p>
            <button type="button" id="dismiss-rotate-btn" class="arcade-btn arcade-btn-ghost">PLAY IN PORTRAIT ANYWAY</button>
          </div>
        </div>
      </section>
    `;

    const matchScreen = this.root.querySelector('#match-screen') as HTMLElement;
    const canvas = this.root.querySelector('#game-canvas') as HTMLCanvasElement;
    const viewport = this.root.querySelector('#arena-viewport') as HTMLDivElement;
    const victoryOverlay = this.root.querySelector('#victory-overlay') as HTMLDivElement;
    const victoryHeadline = this.root.querySelector('#victory-headline') as HTMLElement;
    const victorySub = this.root.querySelector('#victory-sub') as HTMLElement;
    const victoryPortrait = this.root.querySelector('#victory-portrait') as HTMLCanvasElement;
    const rotateOverlay = this.root.querySelector('#rotate-overlay') as HTMLDivElement;

    const preventZoom = (e: Event) => e.preventDefault();
    matchScreen.addEventListener('dblclick', preventZoom, { passive: false });
    matchScreen.addEventListener('touchmove', preventZoom, { passive: false });
    matchScreen.addEventListener('gesturestart', preventZoom, { passive: false });
    matchScreen.addEventListener('gesturechange', preventZoom, { passive: false });
    matchScreen.addEventListener('gestureend', preventZoom, { passive: false });
    canvas.addEventListener('touchend', preventZoom, { passive: false });

    this.touchControls = new TouchControls(this.input, () => this.sound.unlock());
    viewport.appendChild(this.touchControls.element);
    this.syncTouchVisibility();

    this.root.querySelector('#back-to-select-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'SELECT';
      this.renderCurrentScreen();
    });

    this.root.querySelector('#match-mute-btn')?.addEventListener('click', (e) => {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      (e.currentTarget as HTMLButtonElement).textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    });

    this.root.querySelector('#toggle-touch-btn')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playMenuBlip();
      const currentlyVisible = this.shouldShowTouchControls();
      this.showTouchPadOverride = !currentlyVisible;
      this.syncTouchVisibility();
    });

    this.root.querySelector('#dismiss-rotate-btn')?.addEventListener('click', () => {
      this.portraitDismissed = true;
      rotateOverlay.classList.add('is-dismissed');
    });
    if (this.portraitDismissed) {
      rotateOverlay.classList.add('is-dismissed');
    }

    this.root.querySelector('#rematch-btn')?.addEventListener('click', () => {
      this.sound.playMenuConfirm();
      this.stopMatch();
      void this.launchMatchScreen();
    });

    this.root.querySelector('#victory-select-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'SELECT';
      this.renderCurrentScreen();
    });

    const renderer = new ArenaRenderer(canvas);
    this.match = new MatchEngine(p1Config, p2Config, this.mode, this.sound, {
      onMatchOver: (winnerIndex) => {
        const winner = winnerIndex !== null ? this.match!.fighters[winnerIndex] : null;
        const winSprites = winnerIndex === 0 ? p1Sprites : p2Sprites;
        victoryHeadline.textContent = winner ? `${winner.config.name} WINS!` : 'DRAW MATCH!';
        victorySub.textContent = `FINAL SCORE: ${this.match!.roundWins[0]} - ${this.match!.roundWins[1]}`;
        const vctx = victoryPortrait.getContext('2d');
        if (vctx) {
          vctx.imageSmoothingEnabled = false;
          vctx.clearRect(0, 0, victoryPortrait.width, victoryPortrait.height);
          drawSpriteContain(
            vctx,
            winSprites.portraitSource,
            winSprites.portraitWidth,
            winSprites.portraitHeight,
            4,
            4,
            victoryPortrait.width - 8,
            victoryPortrait.height - 8
          );
        }
        victoryOverlay.classList.remove('is-hidden');
      },
    });

    this.input.setMatchActive(true);
    this.loop = new FixedTimestepLoop(
      () => {
        if (!this.match) return;
        const [p1In, p2In] = this.input.pollInputs();
        this.match.step(p1In, p2In);
      },
      () => {
        if (!this.match) return;
        renderer.render(this.match, [p1Sprites, p2Sprites]);
      }
    );
    this.loop.start();
  }

  private shouldShowTouchControls(): boolean {
    if (this.showTouchPadOverride !== null) return this.showTouchPadOverride;
    return isTouchOrNarrowDevice();
  }

  private syncTouchVisibility(): void {
    const show = this.shouldShowTouchControls();
    if (this.touchControls) {
      this.touchControls.element.classList.toggle('is-visible', show);
    }
    const btn = this.root.querySelector('#toggle-touch-btn');
    if (btn) {
      btn.classList.toggle('is-active', show);
    }
  }

  private stopMatch(): void {
    this.matchLaunchToken++;
    if (this.loop) {
      this.loop.stop();
      this.loop = null;
    }
    if (this.touchControls) {
      this.touchControls.reset();
      this.touchControls = null;
    }
    this.match = null;
    this.input.setMatchActive(false);
  }
}
