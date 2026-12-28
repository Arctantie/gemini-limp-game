import { SoundEngine } from '../audio/soundEngine';
import {
  CAMPAIGN_CHAPTERS,
  computeChapterStars,
  getCampaignChapter,
  type CampaignChapter,
} from '../campaign/chapters';
import {
  applyRunPerk,
  getActiveCampaignTitleText,
  loadCampaignSave,
  recordChapterVictory,
  saveCampaignSave,
  type CampaignSaveData,
  type ChapterClearOutcome,
} from '../campaign/campaignStore';
import { CPU_DIFFICULTY_PRESETS, DEFAULT_CPU_DIFFICULTY } from '../engine/ai';
import { FixedTimestepLoop } from '../engine/gameLoop';
import { MatchEngine } from '../engine/match';
import type {
  CpuDifficulty,
  FighterConfig,
  HouseRules,
  LoadedFighterSprites,
  MatchConfig,
  MatchMode,
  MatchSummary,
  SlotControl,
  StageId,
  InputState,
} from '../engine/types';
import {
  deleteCustomFighter,
  getFullRoster,
  saveCustomFighter,
} from '../fighters/customRoster';
import { InputManager } from '../input/inputManager';
import { PeerSession, type PeerConnectionState } from '../net/peerSession';
import type { GuestInputPacket, LobbyStatePacket, NetMessage } from '../net/protocol';
import {
  GuestMatchSyncer,
  HostSnapshotBuilder,
  HostSoundRecorder,
  RemoteInputAssembler,
} from '../net/sync';
import { renderLevelBadgeHtml } from '../progression/badges';
import {
  loadProgression,
  recordCompletedMatchXp,
  resolveFighterPortraitUrl,
  setSelectedAltSkin,
  type MatchXpOutcome,
  type ProgressionData,
} from '../progression/progressionStore';
import { ArenaRenderer } from '../rendering/arenaRenderer';
import {
  drawSpriteContain,
  loadFighterSprites,
  loadSpritesWithAltPortrait,
  preloadRosterSprites,
} from '../rendering/spriteLoader';
import { getStageConfig, STAGES } from '../stages/stages';
import {
  hasSeenTutorialPrompt,
  markTutorialPromptSeen,
  TutorialController,
} from '../tutorial/tutorialController';
import { renderCampaignHub, renderCampaignPerkScreen } from './campaignScreen';
import { renderCharacterSelect } from './characterSelect';
import { openControlsModal } from './controlsModal';
import { renderCpuDifficultySelect } from './cpuDifficultySelect';
import {
  initInstallPromptListeners,
  maybeShowInitialInstallReminder,
  maybeShowInstallReminderAfterTutorial,
  maybeShowPendingMatchInstallReminder,
  recordCompletedMatchForInstallReminder,
} from './installReminder';
import { openMessageCreatorAction } from './messageCreatorModal';
import { renderOnlineLobby } from './onlineLobby';
import { openProgressionModal } from './progressionModal';
import { openQuickAddModal } from './quickAddModal';
import { renderStageSelect } from './stageSelect';
import {
  getSavedTouchMoveMode,
  isTouchOrNarrowDevice,
  saveTouchMoveMode,
  TouchControls,
  type TouchMoveMode,
} from './touchControls';
import {
  openFirstTimeTutorialModal,
  renderTutorialExplainer,
  TutorialChecklistHud,
  type TutorialInputHintMode,
} from './tutorialOverlay';
import { renderXpFeedback } from './xpFeedback';

type AppScreen =
  | 'SELECT'
  | 'ONLINE_LOBBY'
  | 'STAGE_SELECT'
  | 'CPU_DIFFICULTY'
  | 'CAMPAIGN'
  | 'CAMPAIGN_PERK'
  | 'TUTORIAL_EXPLAINER'
  | 'MATCH';

const CPU_DIFFICULTY_STORAGE_KEY = 'aviv_showdown_cpu_difficulty';

function getSavedCpuDifficulty(): CpuDifficulty {
  try {
    const raw = window.localStorage.getItem(CPU_DIFFICULTY_STORAGE_KEY);
    if (raw === 'easy' || raw === 'medium' || raw === 'hard') {
      return raw;
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
  return DEFAULT_CPU_DIFFICULTY;
}

function saveCpuDifficulty(difficulty: CpuDifficulty): void {
  try {
    window.localStorage.setItem(CPU_DIFFICULTY_STORAGE_KEY, difficulty);
  } catch {
    // Ignore storage access errors
  }
}

export class AvivShowdownApp {
  private readonly root: HTMLElement;
  private readonly sound = new SoundEngine();
  private readonly input = new InputManager();

  private screen: AppScreen = 'SELECT';
  private roster: FighterConfig[] = getFullRoster();
  private sprites = new Map<string, LoadedFighterSprites>();

  private mode: MatchMode = 'CPU';
  private cpuDifficulty: CpuDifficulty = getSavedCpuDifficulty();
  private p1Id: string;
  private p2Id: string;
  private teamA2Id: string;
  private teamB2Id: string;
  private teamControls: [SlotControl, SlotControl, SlotControl, SlotControl] = [
    'HUMAN',
    'CPU',
    'CPU',
    'CPU',
  ];
  private activeSlot: 0 | 1 = 0;
  private activeTeamSlot: 0 | 1 | 2 | 3 = 0;
  private onlineFormat: '1v1' | '2v2' = '1v1';
  private stageId: StageId = 'orna_classroom';
  private houseRules: HouseRules = {
    lowGravity: false,
    hyperSpeed: false,
    infiniteMeter: false,
    oneHpSuddenDeath: false,
    stageHazardsOff: false,
  };

  // Account progression (Levels 1–50, XP, Battle Pass, alt skins, Win 3 challenges)
  private progression: ProgressionData = loadProgression();
  private pendingXpOutcome: MatchXpOutcome | null = null;
  private hasAwardedMatchXp = false;
  private progressionModalClose: (() => void) | null = null;

  // Campaign mode state
  private campaignSave: CampaignSaveData = loadCampaignSave();
  private campaignSelectedChapter: number = this.campaignSave.unlockedChapter;
  private campaignSelectedFighterId: string =
    this.campaignSave.campaignUnlockedCharacters[0] ?? 'haitin';
  private activeCampaignChapter: CampaignChapter | null = null;
  private pendingPerkState: {
    chapter: CampaignChapter;
    outcome: ChapterClearOutcome;
    remainingHpRatio: number;
  } | null = null;

  // Tutorial mode state
  private isTutorialMatch = false;
  private tutorialController: TutorialController | null = null;
  private tutorialHud: TutorialChecklistHud | null = null;
  private closeFirstTimeTutorialPrompt: (() => void) | null = null;

  // Persistent mobile movement style preference ("joystick" | "dpad")
  private touchMoveMode: TouchMoveMode = getSavedTouchMoveMode();

  // Online 1v1 PeerJS session & synced lobby/match state
  private peer: PeerSession | null = null;
  private peerState: PeerConnectionState = 'IDLE';
  private onlineJoinCodeDraft = '';
  private onlineStatusMsg = '';
  private onlineErrorMsg: string | null = null;
  private onlineP1Ready = false;
  /** Ready flags for guest slots 1..3 (index = slot - 1). */
  private guestReady: boolean[] = [false, false, false];
  /** Host: connected guest slots (1..3). */
  private connectedGuests = new Set<number>();
  private get onlineP2Ready(): boolean {
    return this.guestReady[0];
  }
  private set onlineP2Ready(v: boolean) {
    this.guestReady[0] = v;
  }
  private onlineP1Level = this.progression.level;
  private onlineP2Level = 1;
  private onlineMatchSeq = 0;
  private activeOnlineMatchSeq = -1;
  private guestRequestedRematch = false;

  // Match-scoped P2P sync helpers
  private hostSoundRecorder: HostSoundRecorder | null = null;
  private hostSnapshotBuilder = new HostSnapshotBuilder();
  private remoteInputs = new Map<number, RemoteInputAssembler>();
  private getRemoteInput(slot: number): RemoteInputAssembler {
    let r = this.remoteInputs.get(slot);
    if (!r) {
      r = new RemoteInputAssembler();
      this.remoteInputs.set(slot, r);
    }
    return r;
  }
  private guestSyncer = new GuestMatchSyncer();
  private guestMatchOverCallback: ((summary: MatchSummary) => void) | null = null;

  private match: MatchEngine | null = null;
  private loop: FixedTimestepLoop | null = null;
  private isPaused = false;
  private touchControls: TouchControls | null = null;
  private showTouchPadOverride: boolean | null = null;
  private portraitDismissed = false;
  private matchLaunchToken = 0;
  private cleanupStageSelect: (() => void) | null = null;
  private cleanupCpuDifficulty: (() => void) | null = null;
  private cleanupMatchKeys: (() => void) | null = null;
  private gamepadRafId: number | null = null;
  private gamepadToastEl: HTMLDivElement | null = null;
  private gamepadToastTimer: number | null = null;
  private pauseToggleFn: ((open: boolean) => void) | null = null;
  private controlsModalClose: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    initInstallPromptListeners();
    this.p1Id = this.roster[0]?.id ?? 'haitin';
    this.p2Id = this.roster[1]?.id ?? this.roster[0]?.id ?? 'nadav';
    this.teamA2Id = this.roster[2]?.id ?? this.roster[0]?.id ?? 'haitin';
    this.teamB2Id = this.roster[3]?.id ?? this.roster[1]?.id ?? this.roster[0]?.id ?? 'nadav';

    const unlockOnce = () => {
      this.sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    window.addEventListener('resize', this.handleViewportChange);
    window.addEventListener('orientationchange', this.handleViewportChange);

    this.input.gamepads.setConnectionListener((message) => {
      this.showGamepadToast(message);
      this.refreshControllerLegend();
    });
    this.startGamepadMenuPoller();

    this.renderCurrentScreen();
    void this.preloadAllSprites();

    const maybeOpenFirstTimeTutorialPrompt = () => {
      if (!hasSeenTutorialPrompt()) {
        this.closeFirstTimeTutorialPrompt = openFirstTimeTutorialModal(
          () => {
            this.closeFirstTimeTutorialPrompt = null;
            markTutorialPromptSeen();
            this.sound.unlock();
            this.sound.playMenuConfirm();
            this.openTutorialMode();
          },
          () => {
            this.closeFirstTimeTutorialPrompt = null;
            markTutorialPromptSeen();
            this.sound.unlock();
            this.sound.playMenuBlip();
          }
        );
      }
    };

    if (!maybeShowInitialInstallReminder(maybeOpenFirstTimeTutorialPrompt)) {
      maybeOpenFirstTimeTutorialPrompt();
    }
  }

  private get isOnlineConnected(): boolean {
    return (
      (this.mode === 'ONLINE_1V1' || this.mode === 'ONLINE_2V2') &&
      Boolean(this.peer?.isConnected && this.peer.role)
    );
  }

  private get isOnlineHost(): boolean {
    return this.isOnlineConnected && this.peer?.role === 'HOST';
  }

  private get isOnlineGuest(): boolean {
    return this.isOnlineConnected && this.peer?.role === 'GUEST';
  }

  private get isOnline2v2(): boolean {
    return this.onlineFormat === '2v2';
  }

  /** Maps a relay guest slot (1..3) to its fighter index [A1, A2, B1, B2]. */
  private fighterSlotForGuest(slot: number): number {
    if (!this.isOnline2v2) return 1;
    return slot === 1 ? 2 : slot === 2 ? 1 : 3;
  }

  /** Fighter index this client plays as online (host = 0). */
  private get myFighterSlot(): number {
    return this.isOnlineGuest ? this.fighterSlotForGuest(this.peer?.slot ?? 1) : 0;
  }

  private getFighterIdAt(i: number): string {
    return [this.p1Id, this.teamA2Id, this.p2Id, this.teamB2Id][i] ?? this.p1Id;
  }

  private setFighterIdAt(i: number, id: string): void {
    if (i === 0) this.p1Id = id;
    else if (i === 1) this.teamA2Id = id;
    else if (i === 2) this.p2Id = id;
    else this.teamB2Id = id;
  }

  private resetOnlineReady(): void {
    this.onlineP1Ready = false;
    this.guestReady = [false, false, false];
  }

  /** Host: every connected guest has readied up (needs at least one guest). */
  private allGuestsReady(): boolean {
    if (this.connectedGuests.size === 0) return false;
    for (const slot of this.connectedGuests) {
      if (!this.guestReady[slot - 1]) return false;
    }
    return true;
  }

  /** Per fighter slot [A1, A2, B1, B2]: is a human connected? */
  private onlineSlotHuman(): boolean[] {
    const out = [true, false, false, false];
    for (const g of this.connectedGuests) out[this.fighterSlotForGuest(g)] = true;
    return out;
  }

  private onlineSlotReady(): boolean[] {
    const out = [this.onlineP1Ready, false, false, false];
    for (const g of this.connectedGuests) {
      out[this.fighterSlotForGuest(g)] = Boolean(this.guestReady[g - 1]);
    }
    return out;
  }

  private async preloadAllSprites(): Promise<void> {
    this.sprites = await preloadRosterSprites(this.roster);
    await Promise.all(
      this.roster.map(async (fighter) => {
        const altUrl = resolveFighterPortraitUrl(fighter, this.progression);
        if (altUrl) {
          const updated = await loadSpritesWithAltPortrait(fighter, altUrl);
          this.sprites.set(fighter.id, updated);
        }
      })
    );
    if (this.screen === 'SELECT') {
      this.renderSelectScreen();
    } else if (this.screen === 'STAGE_SELECT') {
      this.renderStageSelectScreen();
    } else if (this.screen === 'CPU_DIFFICULTY') {
      this.renderCpuDifficultyScreen();
    } else if (this.screen === 'CAMPAIGN') {
      this.renderCampaignScreen();
    }
  }

  private handleViewportChange = (): void => {
    if (this.screen === 'MATCH') {
      this.syncTouchVisibility();
    }
  };

  private teardownStageSelect(): void {
    if (this.cleanupStageSelect) {
      this.cleanupStageSelect();
      this.cleanupStageSelect = null;
    }
  }

  private teardownCpuDifficulty(): void {
    if (this.cleanupCpuDifficulty) {
      this.cleanupCpuDifficulty();
      this.cleanupCpuDifficulty = null;
    }
  }

  private showGamepadToast(message: string): void {
    if (!this.gamepadToastEl) {
      const el = document.createElement('div');
      el.id = 'gamepad-toast';
      el.className = 'gamepad-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
      this.gamepadToastEl = el;
    }
    this.gamepadToastEl.textContent = `🎮 ${message}`;
    this.gamepadToastEl.classList.add('is-visible');
    if (this.gamepadToastTimer !== null) {
      window.clearTimeout(this.gamepadToastTimer);
    }
    this.gamepadToastTimer = window.setTimeout(() => {
      this.gamepadToastEl?.classList.remove('is-visible');
      this.gamepadToastTimer = null;
    }, 3000);
  }

  private refreshControllerLegend(): void {
    const legend = this.root.querySelector('#controls-legend');
    if (!legend) return;
    const [p1Pad, p2Pad] = this.input.gamepads.getConnectedSlots();
    const existing = legend.querySelector('#controller-legend-group');
    if (!p1Pad && !p2Pad) {
      existing?.remove();
      return;
    }
    const label = p1Pad && p2Pad ? '🎮 P1/P2 PAD' : '🎮 P1 PAD';
    const html = `
      <span class="legend-tag legend-pad">${label}</span>
      <span><kbd>L-Stick/D-Pad</kbd> Move</span>
      <span><kbd>A</kbd> Jump</span>
      <span><kbd>X</kbd> Light</span>
      <span><kbd>Y</kbd> Heavy</span>
      <span><kbd>B</kbd> Special</span>
      <span><kbd>LB/LT</kbd> Block</span>
      <span><kbd>RB</kbd> Grab</span>
      <span><kbd>RT</kbd> Dash</span>
      <span><kbd>Start</kbd> Pause</span>
    `;
    if (existing) {
      existing.innerHTML = html;
    } else {
      const div = document.createElement('div');
      div.id = 'controller-legend-group';
      div.className = 'legend-group controller-legend-group';
      div.innerHTML = html;
      legend.appendChild(div);
    }
  }

  private openControlsPage(): void {
    this.sound.unlock();
    this.sound.playMenuBlip();
    if (this.controlsModalClose) return;
    const modal = openControlsModal({
      gamepads: this.input.gamepads,
      onClose: () => {
        this.controlsModalClose = null;
        this.input.gamepads.syncMenuPrev();
        this.sound.playMenuBlip();
      },
    });
    this.controlsModalClose = modal.close;
    document.body.appendChild(modal.element);
  }

  private openProgressionPage(): void {
    this.sound.unlock();
    this.sound.playMenuBlip();
    if (this.progressionModalClose) return;
    this.progression = loadProgression();
    const modal = openProgressionModal({
      progression: this.progression,
      roster: this.roster,
      onChange: () => {
        this.sound.playMenuBlip();
        void this.preloadAllSprites();
      },
      onClose: () => {
        this.progressionModalClose = null;
        this.input.gamepads.syncMenuPrev();
        this.sound.playMenuBlip();
        if (this.screen === 'SELECT') {
          this.renderSelectScreen();
        }
      },
    });
    this.progressionModalClose = modal.close;
    document.body.appendChild(modal.element);
  }

  private startGamepadMenuPoller(): void {
    if (this.gamepadRafId !== null) return;
    const tick = () => {
      this.gamepadRafId = window.requestAnimationFrame(tick);
      if (this.controlsModalClose || this.progressionModalClose) {
        // Keep the live tester free to read every button (including Circle/B & Options)
        // without accidentally triggering menu navigation behind the modal.
        this.input.gamepads.syncMenuPrev();
        return;
      }
      const inActiveCombat =
        this.screen === 'MATCH' && !this.isPaused && this.match?.phase !== 'MATCH_OVER';
      if (inActiveCombat) {
        this.input.gamepads.syncMenuPrev();
        return;
      }

      const ev = this.input.gamepads.pollMenuEvent();
      if (!ev) return;

      this.sound.unlock();

      if (this.screen === 'MATCH') {
        if (this.isPaused) {
          if (ev.confirm || ev.back || ev.pause) {
            this.sound.playMenuBlip();
            this.pauseToggleFn?.(false);
          }
          return;
        }
        if (this.match?.phase === 'MATCH_OVER') {
          if (ev.confirm) {
            (this.root.querySelector('#rematch-btn') as HTMLButtonElement | null)?.click();
          } else if (ev.back) {
            (
              (this.root.querySelector('#victory-stage-btn') as HTMLButtonElement | null) ??
              (this.root.querySelector('#victory-disconnect-btn') as HTMLButtonElement | null)
            )?.click();
          }
        }
        return;
      }

      if (this.screen === 'ONLINE_LOBBY') {
        if (ev.back) {
          (
            (this.root.querySelector('#lobby-back-btn') as HTMLButtonElement | null) ??
            (this.root.querySelector('#online-return-menu-btn') as HTMLButtonElement | null)
          )?.click();
        }
        return;
      }

      if (this.screen === 'SELECT' && !this.isOnlineGuest) {
        const slot = this.isOnlineHost ? 0 : this.activeSlot;
        const currentId = slot === 0 ? this.p1Id : this.p2Id;
        const idx = Math.max(0, this.roster.findIndex((f) => f.id === currentId));
        const gridEl = this.root.querySelector('#roster-grid') as HTMLElement | null;
        let cols = 7;
        if (gridEl) {
          const styleCols = window.getComputedStyle(gridEl).gridTemplateColumns;
          const count = styleCols ? styleCols.split(' ').filter(Boolean).length : 0;
          if (count > 0) cols = count;
        }
        let nextIdx = idx;
        if (ev.right) nextIdx = (idx + 1) % this.roster.length;
        else if (ev.left) nextIdx = (idx - 1 + this.roster.length) % this.roster.length;
        else if (ev.down) nextIdx = (idx + cols) % this.roster.length;
        else if (ev.up) nextIdx = (idx - cols + this.roster.length) % this.roster.length;

        if (nextIdx !== idx && this.roster[nextIdx]) {
          const fighterId = this.roster[nextIdx].id;
          this.sound.playMenuBlip();
          if (slot === 0) {
            this.p1Id = fighterId;
            if (this.isOnlineHost) {
              this.onlineP1Ready = false;
              this.broadcastLobbyState();
            }
          } else {
            this.p2Id = fighterId;
          }
          this.renderSelectScreen();
          return;
        }
        if (ev.confirm) {
          if (this.isOnlineHost && (!this.onlineP1Ready || !this.allGuestsReady())) {
            (this.root.querySelector('#online-ready-btn') as HTMLButtonElement | null)?.click();
          } else {
            (this.root.querySelector('#next-stage-btn') as HTMLButtonElement | null)?.click();
          }
          return;
        }
        if (ev.back && !this.isOnlineConnected && this.activeSlot === 1) {
          this.sound.playMenuBlip();
          this.activeSlot = 0;
          this.renderSelectScreen();
        }
        return;
      }

      if (this.screen === 'STAGE_SELECT' && !this.isOnlineGuest) {
        const cols = 3;
        const idx = Math.max(0, STAGES.findIndex((s) => s.id === this.stageId));
        let nextStage = null;
        if (ev.right) nextStage = STAGES[(idx + 1) % STAGES.length];
        else if (ev.left) nextStage = STAGES[(idx - 1 + STAGES.length) % STAGES.length];
        else if (ev.down) nextStage = STAGES[(idx + cols) % STAGES.length];
        else if (ev.up) nextStage = STAGES[(idx - cols + STAGES.length) % STAGES.length];
        if (nextStage) {
          this.sound.playMenuBlip();
          this.stageId = nextStage.id;
          if (this.isOnlineHost) {
            this.broadcastLobbyState();
          }
          this.renderStageSelectScreen();
          return;
        }
        if (ev.confirm) {
          (this.root.querySelector('#stage-confirm-btn') as HTMLButtonElement | null)?.click();
          return;
        }
        if (ev.back) {
          (this.root.querySelector('#stage-back-btn') as HTMLButtonElement | null)?.click();
        }
        return;
      }

      if (this.screen === 'CPU_DIFFICULTY') {
        const tiers: readonly CpuDifficulty[] = ['easy', 'medium', 'hard'];
        const idx = Math.max(0, tiers.indexOf(this.cpuDifficulty));
        if (ev.right || ev.down) {
          this.sound.playMenuBlip();
          this.cpuDifficulty = tiers[(idx + 1) % tiers.length];
          saveCpuDifficulty(this.cpuDifficulty);
          this.renderCpuDifficultyScreen();
          return;
        }
        if (ev.left || ev.up) {
          this.sound.playMenuBlip();
          this.cpuDifficulty = tiers[(idx - 1 + tiers.length) % tiers.length];
          saveCpuDifficulty(this.cpuDifficulty);
          this.renderCpuDifficultyScreen();
          return;
        }
        if (ev.confirm) {
          this.sound.playMenuConfirm();
          saveCpuDifficulty(this.cpuDifficulty);
          this.screen = 'MATCH';
          this.portraitDismissed = false;
          this.renderCurrentScreen();
          return;
        }
        if (ev.back) {
          this.sound.playMenuBlip();
          this.screen = 'STAGE_SELECT';
          this.renderCurrentScreen();
        }
      }
    };
    this.gamepadRafId = window.requestAnimationFrame(tick);
  }

  private ensurePeerSession(): PeerSession {
    if (!this.peer) {
      this.peer = new PeerSession({
        onStateChange: (state, detail) => {
          this.peerState = state;
          if (state === 'ERROR') {
            this.onlineErrorMsg = detail ?? 'Connection failed.';
            this.onlineStatusMsg = '';
          } else {
            this.onlineStatusMsg = detail ?? '';
            if (state === 'WAITING' || state === 'CONNECTING' || state === 'CONNECTED') {
              this.onlineErrorMsg = null;
            }
          }

          if (state === 'CONNECTED') {
            this.sound.playMenuConfirm();
            this.mode = this.onlineFormat === '2v2' ? 'ONLINE_2V2' : 'ONLINE_1V1';
            this.resetOnlineReady();
            this.guestRequestedRematch = false;
            if (this.peer?.role === 'HOST') {
              this.onlineP1Level = this.progression.level;
            } else if (this.peer?.role === 'GUEST') {
              this.onlineP2Level = this.progression.level;
            }
            if (this.peer?.role) {
              this.peer.send({ type: 'HELLO', role: this.peer.role, level: this.progression.level });
            }
            this.screen = 'SELECT';
            this.renderCurrentScreen();
            if (this.peer?.role === 'HOST') {
              this.broadcastLobbyState();
            }
          } else if (this.screen === 'ONLINE_LOBBY') {
            this.renderOnlineLobbyScreen();
          }
        },
        onMessage: (msg, slot) => this.handleNetMessage(msg, slot),
        onPeerJoin: (slot) => {
          if (this.peer?.role !== 'HOST') return;
          this.connectedGuests.add(slot);
          this.guestReady[slot - 1] = false;
          if (this.screen === 'MATCH') {
            // Late joiner mid-match: seat them as a spectator until the next lobby.
            this.broadcastLobbyState();
            return;
          }
          this.broadcastLobbyState();
          if (this.screen === 'SELECT') this.renderSelectScreen();
        },
        onPeerLeave: (slot) => {
          this.connectedGuests.delete(slot);
          this.guestReady[slot - 1] = false;
          this.getRemoteInput(slot).reset();
          if (this.match && this.match.teamControls.length === 4) {
            const idx = this.fighterSlotForGuest(slot);
            this.match.teamControls[idx] = 'CPU';
          }
          this.sound.playMenuBlip();
          this.broadcastLobbyState();
          if (this.screen === 'SELECT') this.renderSelectScreen();
        },
        onDisconnect: (reason) => {
          this.connectedGuests.clear();
          this.stopMatch();
          this.resetOnlineReady();
          this.guestRequestedRematch = false;
          this.onlineErrorMsg = reason;
          this.onlineStatusMsg = '';
          this.screen = 'ONLINE_LOBBY';
          this.renderCurrentScreen();
        },
      });
    }
    return this.peer;
  }

  private disconnectOnlineAndReturnToMenu(): void {
    this.stopMatch();
    this.connectedGuests.clear();
    this.remoteInputs.clear();
    if (this.peer) {
      this.peer.disconnect(true, 'Opponent left the lobby.');
    }
    this.peerState = 'IDLE';
    this.onlineErrorMsg = null;
    this.onlineStatusMsg = '';
    this.resetOnlineReady();
    this.guestRequestedRematch = false;
    this.mode = 'CPU';
    this.screen = 'SELECT';
    this.renderCurrentScreen();
  }

  private broadcastLobbyState(): void {
    if (!this.isOnlineHost || !this.peer) return;
    const onlineScreen =
      this.screen === 'MATCH'
        ? 'MATCH'
        : this.screen === 'STAGE_SELECT'
          ? 'STAGE_SELECT'
          : 'SELECT';

    const packet: LobbyStatePacket = {
      type: 'LOBBY_STATE',
      screen: onlineScreen,
      p1Id: this.p1Id,
      p2Id: this.p2Id,
      p1Ready: this.onlineP1Ready,
      p2Ready: this.onlineP2Ready,
      guestReady: [...this.guestReady],
      guestSlots: [...this.connectedGuests],
      stageId: this.stageId,
      houseRules: { ...this.houseRules },
      matchSeq: this.onlineMatchSeq,
      rematchPending: this.guestRequestedRematch,
      onlineFormat: this.onlineFormat,
      teamA2Id: this.teamA2Id,
      teamB2Id: this.teamB2Id,
      p1Level: this.progression.level,
      p2Level: this.onlineP2Level,
    };
    this.peer.send(packet);
  }

  private handleNetMessage(msg: NetMessage, fromSlot?: number): void {
    if (msg.type === 'HELLO') {
      if (this.isOnlineHost) {
        if (typeof msg.level === 'number' && msg.level >= 1) {
          this.onlineP2Level = Math.min(50, Math.floor(msg.level));
        }
        this.broadcastLobbyState();
        if (this.screen === 'SELECT') {
          this.renderSelectScreen();
        }
      } else if (this.isOnlineGuest && typeof msg.level === 'number' && msg.level >= 1) {
        this.onlineP1Level = Math.min(50, Math.floor(msg.level));
        if (this.screen === 'SELECT') {
          this.renderSelectScreen();
        }
      }
      return;
    }

    if (msg.type === 'GUEST_PICK' && this.isOnlineHost) {
      const gSlot = fromSlot ?? 1;
      if (this.roster.some((f) => f.id === msg.fighterId)) {
        this.setFighterIdAt(this.fighterSlotForGuest(gSlot), msg.fighterId);
      }
      if (gSlot === 1 && typeof msg.level === 'number' && msg.level >= 1) {
        this.onlineP2Level = Math.min(50, Math.floor(msg.level));
      }
      this.guestReady[gSlot - 1] = msg.ready;
      this.sound.playMenuBlip();
      this.broadcastLobbyState();
      if (this.screen === 'SELECT') {
        this.renderSelectScreen();
      }
      return;
    }

    if (msg.type === 'LOBBY_STATE' && this.isOnlineGuest) {
      const prevScreen = this.screen;
      const prevSeq = this.activeOnlineMatchSeq;

      this.p1Id = this.roster.some((f) => f.id === msg.p1Id) ? msg.p1Id : this.roster[0].id;
      this.p2Id = this.roster.some((f) => f.id === msg.p2Id)
        ? msg.p2Id
        : (this.roster[1]?.id ?? this.roster[0].id);
      if (msg.teamA2Id && this.roster.some((f) => f.id === msg.teamA2Id)) {
        this.teamA2Id = msg.teamA2Id;
      }
      if (msg.teamB2Id && this.roster.some((f) => f.id === msg.teamB2Id)) {
        this.teamB2Id = msg.teamB2Id;
      }
      if (msg.onlineFormat) {
        this.onlineFormat = msg.onlineFormat;
        this.mode = msg.onlineFormat === '2v2' ? 'ONLINE_2V2' : 'ONLINE_1V1';
      }
      this.onlineP1Ready = msg.p1Ready;
      this.onlineP2Ready = msg.p2Ready;
      if (msg.guestReady) this.guestReady = [...msg.guestReady];
      this.connectedGuests = new Set(msg.guestSlots ?? [1]);
      if (typeof msg.p1Level === 'number' && msg.p1Level >= 1) {
        this.onlineP1Level = Math.min(50, Math.floor(msg.p1Level));
      }
      this.onlineP2Level = this.progression.level;
      this.stageId = msg.stageId;
      this.houseRules = { ...msg.houseRules };
      this.onlineMatchSeq = msg.matchSeq;
      this.guestRequestedRematch = Boolean(msg.rematchPending);

      if (msg.screen === 'MATCH') {
        if (prevScreen !== 'MATCH' || prevSeq !== msg.matchSeq) {
          this.activeOnlineMatchSeq = msg.matchSeq;
          this.screen = 'MATCH';
          this.portraitDismissed = false;
          this.stopMatch();
          void this.launchMatchScreen();
        }
      } else if (msg.screen === 'STAGE_SELECT') {
        this.screen = 'STAGE_SELECT';
        this.renderCurrentScreen();
      } else {
        this.screen = 'SELECT';
        this.renderCurrentScreen();
      }
      return;
    }

    if (msg.type === 'GUEST_INPUT' && this.isOnlineHost) {
      this.getRemoteInput(fromSlot ?? 1).receive(msg);
      return;
    }

    if (msg.type === 'ADVANCE_INTRO' && this.isOnlineHost) {
      if (this.match && this.match.phase === 'RIVAL_INTRO') {
        if (msg.skipAll) this.match.skipRivalIntro();
        else this.match.advanceRivalIntro();
      }
      return;
    }

    if (msg.type === 'REMATCH_REQ') {
      if (this.isOnlineHost && msg.from === 'GUEST') {
        this.guestRequestedRematch = true;
        this.sound.playMenuBlip();
        const rematchBtn = this.root.querySelector('#rematch-btn') as HTMLButtonElement | null;
        if (rematchBtn) {
          rematchBtn.textContent = 'REMATCH (P2 READY!)';
          rematchBtn.classList.add('is-pulsing');
        }
        this.broadcastLobbyState();
      }
      return;
    }

    if (msg.type === 'STATE_SNAP' && this.isOnlineGuest) {
      if (this.match && this.guestMatchOverCallback) {
        this.guestSyncer.applySnapshot(
          this.match,
          msg.snap,
          this.sound,
          this.guestMatchOverCallback
        );
      }
    }
  }

  private renderCurrentScreen(): void {
    this.teardownStageSelect();
    this.teardownCpuDifficulty();
    window.scrollTo(0, 0);
    if (this.screen === 'ONLINE_LOBBY') {
      this.stopMatch();
      this.renderOnlineLobbyScreen();
    } else if (this.screen === 'SELECT') {
      this.stopMatch();
      this.activeCampaignChapter = null;
      this.isTutorialMatch = false;
      this.renderSelectScreen();
      maybeShowPendingMatchInstallReminder();
    } else if (this.screen === 'STAGE_SELECT') {
      this.stopMatch();
      this.activeCampaignChapter = null;
      this.isTutorialMatch = false;
      this.renderStageSelectScreen();
    } else if (this.screen === 'CPU_DIFFICULTY') {
      this.stopMatch();
      this.renderCpuDifficultyScreen();
    } else if (this.screen === 'CAMPAIGN') {
      this.stopMatch();
      this.isTutorialMatch = false;
      this.renderCampaignScreen();
    } else if (this.screen === 'CAMPAIGN_PERK') {
      this.stopMatch();
      this.renderCampaignPerk();
    } else if (this.screen === 'TUTORIAL_EXPLAINER') {
      this.stopMatch();
      this.activeCampaignChapter = null;
      this.renderTutorialExplainerScreen();
    } else {
      void this.launchMatchScreen();
    }
  }

  private getDefaultTutorialHintMode(): TutorialInputHintMode {
    const [p1Pad] = this.input.gamepads.getConnectedSlots();
    if (p1Pad) return 'pad';
    if (isTouchOrNarrowDevice()) return 'touch';
    return 'kb';
  }

  private openTutorialMode(): void {
    this.closeFirstTimeTutorialPrompt?.();
    this.closeFirstTimeTutorialPrompt = null;
    this.activeCampaignChapter = null;
    this.isTutorialMatch = false;
    this.screen = 'TUTORIAL_EXPLAINER';
    this.renderCurrentScreen();
  }

  private launchTutorialDummyMatch(): void {
    this.activeCampaignChapter = null;
    this.isTutorialMatch = true;
    this.mode = 'CPU';
    this.stageId = 'nachson_class';
    this.p1Id = this.roster.find((f) => f.id === this.p1Id)?.id ?? this.roster[0].id;
    this.p2Id = this.roster.find((f) => f.id !== this.p1Id)?.id ?? this.roster[0].id;
    this.screen = 'MATCH';
    this.portraitDismissed = false;
    this.renderCurrentScreen();
  }

  private renderTutorialExplainerScreen(): void {
    this.input.setMatchActive(false);
    renderTutorialExplainer(
      this.root,
      this.getDefaultTutorialHintMode(),
      () => {
        this.sound.unlock();
        this.sound.playMenuConfirm();
        this.launchTutorialDummyMatch();
      },
      () => {
        this.sound.unlock();
        this.sound.playMenuBlip();
        this.isTutorialMatch = false;
        this.screen = 'SELECT';
        this.renderCurrentScreen();
      }
    );
  }

  private startCampaignChapter(chapterNumber: number, fighterId: string, useExistingRun: boolean): void {
    const chapter = getCampaignChapter(chapterNumber);
    this.campaignSelectedChapter = chapter.chapterNumber;
    this.campaignSelectedFighterId = fighterId;

    if (!useExistingRun || !this.campaignSave.activeRun || this.campaignSave.activeRun.fighterId !== fighterId) {
      this.campaignSave.activeRun = {
        fighterId,
        currentChapter: chapter.chapterNumber,
        hpRatio: 1,
        nextStartMeter: 0,
        speedBonus: 0,
        pickedPerks: [],
      };
      saveCampaignSave(this.campaignSave);
    } else {
      this.campaignSave.activeRun.currentChapter = chapter.chapterNumber;
      saveCampaignSave(this.campaignSave);
    }

    this.activeCampaignChapter = chapter;
    this.isTutorialMatch = false;
    this.mode = 'CPU';
    this.p1Id = fighterId;
    this.p2Id = chapter.opponentId;
    this.stageId = chapter.stageId;
    this.cpuDifficulty = chapter.difficulty;
    this.screen = 'MATCH';
    this.portraitDismissed = false;
    this.renderCurrentScreen();
  }

  private renderCampaignScreen(): void {
    this.input.setMatchActive(false);
    this.campaignSave = loadCampaignSave();
    if (this.campaignSelectedChapter > this.campaignSave.unlockedChapter) {
      this.campaignSelectedChapter = this.campaignSave.unlockedChapter;
    }
    renderCampaignHub(
      this.root,
      {
        roster: this.roster,
        sprites: this.sprites,
        save: this.campaignSave,
        selectedChapter: this.campaignSelectedChapter,
        selectedFighterId: this.campaignSelectedFighterId,
        muted: this.sound.isMuted(),
      },
      {
        onBack: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.activeCampaignChapter = null;
          this.screen = 'SELECT';
          this.renderCurrentScreen();
        },
        onSelectChapter: (chapterNumber) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.campaignSelectedChapter = chapterNumber;
          this.renderCampaignScreen();
        },
        onSelectFighter: (fighterId) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.campaignSelectedFighterId = fighterId;
          this.renderCampaignScreen();
        },
        onEquipTitle: (titleId) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.campaignSave.activeTitle = titleId;
          saveCampaignSave(this.campaignSave);
          this.renderCampaignScreen();
        },
        onStartChapter: (chapterNumber, fighterId) => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.startCampaignChapter(chapterNumber, fighterId, false);
        },
        onResumeRun: () => {
          const run = this.campaignSave.activeRun;
          if (!run) return;
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.startCampaignChapter(run.currentChapter, run.fighterId, true);
        },
        onResetRun: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.campaignSave.activeRun = null;
          saveCampaignSave(this.campaignSave);
          this.renderCampaignScreen();
        },
        onToggleMute: () => {
          this.sound.unlock();
          this.sound.toggleMute();
          this.renderCampaignScreen();
        },
        onOpenControls: () => this.openControlsPage(),
      }
    );
  }

  private renderCampaignPerk(): void {
    this.input.setMatchActive(false);
    const pending = this.pendingPerkState;
    if (!pending) {
      this.screen = 'CAMPAIGN';
      this.renderCurrentScreen();
      return;
    }
    const unlockedOpp = pending.outcome.unlockedOpponentId
      ? this.roster.find((f) => f.id === pending.outcome.unlockedOpponentId)?.name ?? null
      : null;
    const p1 = this.roster.find((f) => f.id === this.p1Id) ?? this.roster[0];

    renderCampaignPerkScreen(
      this.root,
      {
        chapter: pending.chapter,
        outcome: pending.outcome,
        unlockedOpponentName: unlockedOpp,
        playerName: p1.name,
        remainingHpRatio: this.campaignSave.activeRun?.hpRatio ?? pending.remainingHpRatio,
        speedBonus: this.campaignSave.activeRun?.speedBonus ?? 0,
        xpContainerHook: this.pendingXpOutcome
          ? (el) => {
              if (this.pendingXpOutcome) {
                renderXpFeedback(el, this.pendingXpOutcome);
              }
            }
          : undefined,
      },
      {
        onPickPerk: (perkId) => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          applyRunPerk(this.campaignSave, perkId);
          const nextNum = Math.min(CAMPAIGN_CHAPTERS.length, pending.chapter.chapterNumber + 1);
          const fid = this.campaignSave.activeRun?.fighterId ?? this.campaignSelectedFighterId;
          this.pendingPerkState = null;
          this.pendingXpOutcome = null;
          this.startCampaignChapter(nextNum, fid, true);
        },
        onFinishCampaign: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.pendingPerkState = null;
          this.pendingXpOutcome = null;
          this.activeCampaignChapter = null;
          this.screen = 'SELECT';
          this.renderCurrentScreen();
        },
        onReturnHub: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.pendingPerkState = null;
          this.pendingXpOutcome = null;
          this.activeCampaignChapter = null;
          this.screen = 'CAMPAIGN';
          this.renderCurrentScreen();
        },
      }
    );
  }

  private renderOnlineLobbyScreen(): void {
    this.teardownStageSelect();
    this.teardownCpuDifficulty();
    this.input.setMatchActive(false);
    renderOnlineLobby(
      this.root,
      {
        connectionState: this.peerState,
        roomCode: this.peer?.roomCode ?? '',
        joinCodeDraft: this.onlineJoinCodeDraft,
        statusMessage: this.onlineStatusMsg,
        errorMessage: this.onlineErrorMsg,
        muted: this.sound.isMuted(),
        localLevel: this.progression.level,
      },
      {
        onCreateRoom: () => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.onlineErrorMsg = null;
          const peer = this.ensurePeerSession();
          this.connectedGuests.clear();
          this.remoteInputs.clear();
          peer.setGuestCapacity(this.onlineFormat === '2v2' ? 3 : 1);
          peer.hostRoom();
          this.renderOnlineLobbyScreen();
        },
        onJoinCodeInput: (code) => {
          this.onlineJoinCodeDraft = code;
        },
        onJoinRoom: (code) => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.onlineJoinCodeDraft = code;
          this.onlineErrorMsg = null;
          const peer = this.ensurePeerSession();
          peer.joinRoom(code);
          this.renderOnlineLobbyScreen();
        },
        onCancelWait: () => {
          this.sound.playMenuBlip();
          this.peer?.disconnect(false);
          this.peerState = 'IDLE';
          this.onlineStatusMsg = '';
          this.onlineErrorMsg = null;
          this.renderOnlineLobbyScreen();
        },
        onReturnToMenu: () => {
          this.sound.playMenuBlip();
          this.disconnectOnlineAndReturnToMenu();
        },
        onToggleMute: () => {
          this.sound.unlock();
          this.sound.toggleMute();
          this.renderOnlineLobbyScreen();
        },
      }
    );
  }

  private renderSelectScreen(): void {
    this.teardownStageSelect();
    this.teardownCpuDifficulty();
    this.input.setMatchActive(false);
    const onlineMeta =
      this.isOnlineConnected && this.peer?.role
        ? {
            role: this.peer.role,
            roomCode: this.peer.roomCode,
            p1Ready: this.onlineP1Ready,
            p2Ready: this.onlineP2Ready,
            onlineFormat: this.onlineFormat,
            p1Level: this.peer.role === 'HOST' ? this.progression.level : this.onlineP1Level,
            p2Level: this.peer.role === 'GUEST' ? this.progression.level : this.onlineP2Level,
            ...(this.onlineFormat === '2v2'
              ? (() => {
                  const mine = this.myFighterSlot as 0 | 1 | 2 | 3;
                  const human = this.onlineSlotHuman();
                  return {
                    slotHuman: human,
                    slotReady: this.onlineSlotReady(),
                    slotOwned: this.isOnlineHost
                      ? human.map((h, i) => i === 0 || !h)
                      : human.map((_, i) => i === mine),
                    mySlot: mine,
                    allReady: this.onlineP1Ready && this.allGuestsReady(),
                  };
                })()
              : {}),
          }
        : undefined;

    renderCharacterSelect(
      this.root,
      {
        roster: this.roster,
        sprites: this.sprites,
        mode: this.mode,
        p1Id: this.p1Id,
        p2Id: this.p2Id,
        teamA2Id: this.teamA2Id,
        teamB2Id: this.teamB2Id,
        teamControls: [...this.teamControls] as [SlotControl, SlotControl, SlotControl, SlotControl],
        activeSlot: this.activeSlot,
        activeTeamSlot: this.activeTeamSlot,
        houseRules: { ...this.houseRules },
        muted: this.sound.isMuted(),
        touchMoveMode: this.touchMoveMode,
        activeTitle: getActiveCampaignTitleText(this.campaignSave),
        accountLevel: this.progression.level,
        selectedAltSkins: { ...this.progression.selectedAltSkins },
        online: onlineMeta,
      },
      {
        onSelectFighter: (slot, fighterId) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          if (this.isOnlineHost) {
            this.p1Id = fighterId;
            this.onlineP1Ready = false;
            this.broadcastLobbyState();
            this.renderSelectScreen();
            return;
          }
          if (this.isOnlineGuest) {
            this.p2Id = fighterId;
            this.onlineP2Ready = false;
            this.peer?.send({
              type: 'GUEST_PICK',
              fighterId,
              ready: false,
              level: this.progression.level,
            });
            this.renderSelectScreen();
            return;
          }

          if (slot === 0) {
            this.p1Id = fighterId;
            this.activeSlot = 1;
          } else {
            this.p2Id = fighterId;
          }
          this.renderSelectScreen();
        },
        onSwitchActiveSlot: (slot) => {
          if (this.isOnlineConnected) return;
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.activeSlot = slot;
          this.renderSelectScreen();
        },
        onSelectTeamFighter: (slot, fighterId) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          if (this.isOnlineHost) {
            this.setFighterIdAt(slot, fighterId);
            this.onlineP1Ready = false;
            this.broadcastLobbyState();
            this.renderSelectScreen();
            return;
          }
          if (this.isOnlineGuest) {
            const mine = this.myFighterSlot;
            this.setFighterIdAt(mine, fighterId);
            this.guestReady[(this.peer?.slot ?? 1) - 1] = false;
            this.peer?.send({ type: 'GUEST_PICK', fighterId, ready: false });
            this.renderSelectScreen();
            return;
          }
          if (slot === 0) {
            this.p1Id = fighterId;
            this.activeTeamSlot = 1;
          } else if (slot === 1) {
            this.teamA2Id = fighterId;
            this.activeTeamSlot = 2;
          } else if (slot === 2) {
            this.p2Id = fighterId;
            this.activeTeamSlot = 3;
          } else {
            this.teamB2Id = fighterId;
          }
          this.renderSelectScreen();
        },
        onSwitchTeamSlot: (slot) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.activeTeamSlot = slot;
          this.renderSelectScreen();
        },
        onToggleTeamSlotControl: (slot) => {
          if (this.isOnlineConnected) return;
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.teamControls[slot] = this.teamControls[slot] === 'CPU' ? 'HUMAN' : 'CPU';
          this.renderSelectScreen();
        },
        onToggleOnlineFormat: (format) => {
          if (!this.isOnlineHost) return;
          if (format === '1v1' && this.connectedGuests.size > 1) return;
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.onlineFormat = format;
          this.peer?.setGuestCapacity(format === '2v2' ? 3 : 1);
          this.mode = format === '2v2' ? 'ONLINE_2V2' : 'ONLINE_1V1';
          this.resetOnlineReady();
          this.broadcastLobbyState();
          this.renderSelectScreen();
        },
        onChangeMode: (mode) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          if (mode === 'ONLINE_1V1' || mode === 'ONLINE_2V2') {
            this.onlineFormat = mode === 'ONLINE_2V2' ? '2v2' : '1v1';
            this.mode = mode;
            this.onlineErrorMsg = null;
            this.screen = 'ONLINE_LOBBY';
            this.renderCurrentScreen();
            return;
          }
          this.mode = mode;
          if (mode === 'TEAM_2V2') {
            this.activeTeamSlot = 0;
          }
          this.renderSelectScreen();
        },
        onOpenCampaign: () => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.screen = 'CAMPAIGN';
          this.renderCurrentScreen();
        },
        onOpenProgression: () => {
          this.openProgressionPage();
        },
        onSelectAltSkin: (fighterId, skinId) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          setSelectedAltSkin(this.progression, fighterId, skinId);
          const fighter = this.roster.find((f) => f.id === fighterId);
          if (fighter) {
            const altUrl = resolveFighterPortraitUrl(fighter, this.progression);
            void loadSpritesWithAltPortrait(fighter, altUrl).then((loaded) => {
              this.sprites.set(fighter.id, loaded);
              if (this.screen === 'SELECT') {
                this.renderSelectScreen();
              }
            });
          } else {
            this.renderSelectScreen();
          }
        },
        onOpenTutorial: () => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.openTutorialMode();
        },
        onToggleHouseRule: (rule) => {
          if (this.isOnlineGuest) return;
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.houseRules[rule] = !this.houseRules[rule];
          if (this.isOnlineHost) {
            this.broadcastLobbyState();
          }
          this.renderSelectScreen();
        },
        onToggleMute: () => {
          this.sound.unlock();
          this.sound.toggleMute();
          this.renderSelectScreen();
        },
        onOpenControls: () => this.openControlsPage(),
        onMessageCreator: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          openMessageCreatorAction({
            onClose: () => this.sound.playMenuBlip(),
          });
        },
        onChangeTouchMoveMode: (mode) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.touchMoveMode = mode;
          saveTouchMoveMode(mode);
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
          if (this.teamA2Id === fighterId) this.teamA2Id = this.roster[2]?.id ?? this.roster[0].id;
          if (this.teamB2Id === fighterId) this.teamB2Id = this.roster[3]?.id ?? this.roster[1]?.id ?? this.roster[0].id;
          this.renderSelectScreen();
        },
        onRandomize: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          if (this.roster.length >= 2) {
            const pick = () => this.roster[Math.floor(Math.random() * this.roster.length)].id;
            const idx1 = Math.floor(Math.random() * this.roster.length);
            let idx2 = Math.floor(Math.random() * this.roster.length);
            if (idx2 === idx1) idx2 = (idx1 + 1) % this.roster.length;
            this.p1Id = this.roster[idx1].id;
            this.p2Id = this.roster[idx2].id;
            if (this.mode === 'TEAM_2V2') {
              this.teamA2Id = pick();
              this.teamB2Id = pick();
            }
          }
          this.renderSelectScreen();
        },
        onToggleOnlineReady: () => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          if (this.isOnlineHost) {
            this.onlineP1Ready = !this.onlineP1Ready;
            this.broadcastLobbyState();
            this.renderSelectScreen();
          } else if (this.isOnlineGuest) {
            const gi = (this.peer?.slot ?? 1) - 1;
            this.guestReady[gi] = !this.guestReady[gi];
            this.peer?.send({
              type: 'GUEST_PICK',
              fighterId: this.getFighterIdAt(this.myFighterSlot),
              ready: this.guestReady[gi],
              level: this.progression.level,
            });
            this.renderSelectScreen();
          }
        },
        onDisconnectOnline: () => {
          this.sound.playMenuBlip();
          this.disconnectOnlineAndReturnToMenu();
        },
        onProceedToStageSelect: () => {
          this.sound.unlock();
          if (this.isOnlineHost) {
            if (!this.onlineP1Ready || !this.allGuestsReady()) return;
            this.sound.playMenuConfirm();
            this.screen = 'STAGE_SELECT';
            this.broadcastLobbyState();
            this.renderCurrentScreen();
            return;
          }
          if (this.isOnlineGuest) return;
          this.sound.playMenuConfirm();
          this.screen = 'STAGE_SELECT';
          this.renderCurrentScreen();
        },
      }
    );
  }

  private renderStageSelectScreen(): void {
    this.teardownStageSelect();
    this.teardownCpuDifficulty();
    this.input.setMatchActive(false);
    const p1 = this.roster.find((f) => f.id === this.p1Id) ?? this.roster[0];
    const p2 = this.roster.find((f) => f.id === this.p2Id) ?? this.roster[1] ?? this.roster[0];
    const onlineMeta =
      this.isOnlineConnected && this.peer?.role
        ? { role: this.peer.role, roomCode: this.peer.roomCode }
        : undefined;
    const needsCpuDifficulty =
      !this.isOnlineConnected &&
      (this.mode === 'CPU' ||
        (this.mode === 'TEAM_2V2' && this.teamControls.some((c) => c === 'CPU')));

    this.cleanupStageSelect = renderStageSelect(
      this.root,
      {
        p1,
        p2,
        sprites: this.sprites,
        mode: this.mode,
        stageId: this.stageId,
        houseRules: { ...this.houseRules },
        muted: this.sound.isMuted(),
        online: onlineMeta,
      },
      {
        onSelectStage: (stageId) => {
          if (this.isOnlineGuest) return;
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.stageId = stageId;
          if (this.isOnlineHost) {
            this.broadcastLobbyState();
          }
          this.renderStageSelectScreen();
        },
        onRandomStage: () => {
          if (this.isOnlineGuest) return;
          this.sound.unlock();
          this.sound.playMenuConfirm();
          const randomStage = STAGES[Math.floor(Math.random() * STAGES.length)] ?? STAGES[0];
          this.stageId = randomStage.id;
          if (needsCpuDifficulty) {
            this.screen = 'CPU_DIFFICULTY';
            this.renderCurrentScreen();
            return;
          }
          this.screen = 'MATCH';
          this.portraitDismissed = false;
          if (this.isOnlineHost) {
            this.onlineMatchSeq++;
            this.activeOnlineMatchSeq = this.onlineMatchSeq;
            this.guestRequestedRematch = false;
            this.broadcastLobbyState();
          }
          this.renderCurrentScreen();
        },
        onConfirmStage: () => {
          if (this.isOnlineGuest) return;
          this.sound.unlock();
          this.sound.playMenuConfirm();
          if (needsCpuDifficulty) {
            this.screen = 'CPU_DIFFICULTY';
            this.renderCurrentScreen();
            return;
          }
          this.screen = 'MATCH';
          this.portraitDismissed = false;
          if (this.isOnlineHost) {
            this.onlineMatchSeq++;
            this.activeOnlineMatchSeq = this.onlineMatchSeq;
            this.guestRequestedRematch = false;
            this.broadcastLobbyState();
          }
          this.renderCurrentScreen();
        },
        onBack: () => {
          if (this.isOnlineGuest) return;
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.screen = 'SELECT';
          if (this.isOnlineHost) {
            this.resetOnlineReady();
            this.broadcastLobbyState();
          }
          this.renderCurrentScreen();
        },
        onToggleMute: () => {
          this.sound.unlock();
          this.sound.toggleMute();
          this.renderStageSelectScreen();
        },
        onOpenControls: () => this.openControlsPage(),
        onDisconnectOnline: () => {
          this.sound.playMenuBlip();
          this.disconnectOnlineAndReturnToMenu();
        },
      }
    );
  }

  private renderCpuDifficultyScreen(): void {
    this.teardownStageSelect();
    this.teardownCpuDifficulty();
    this.input.setMatchActive(false);
    const p1 = this.roster.find((f) => f.id === this.p1Id) ?? this.roster[0];
    const p2 = this.roster.find((f) => f.id === this.p2Id) ?? this.roster[1] ?? this.roster[0];

    this.cleanupCpuDifficulty = renderCpuDifficultySelect(
      this.root,
      {
        p1,
        p2,
        sprites: this.sprites,
        stageId: this.stageId,
        cpuDifficulty: this.cpuDifficulty,
        houseRules: { ...this.houseRules },
        muted: this.sound.isMuted(),
      },
      {
        onFocusDifficulty: (difficulty) => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.cpuDifficulty = difficulty;
          saveCpuDifficulty(difficulty);
          this.renderCpuDifficultyScreen();
        },
        onSelectDifficulty: (difficulty) => {
          this.sound.unlock();
          this.sound.playMenuConfirm();
          this.cpuDifficulty = difficulty;
          saveCpuDifficulty(difficulty);
          this.screen = 'MATCH';
          this.portraitDismissed = false;
          this.renderCurrentScreen();
        },
        onBack: () => {
          this.sound.unlock();
          this.sound.playMenuBlip();
          this.screen = 'STAGE_SELECT';
          this.renderCurrentScreen();
        },
        onToggleMute: () => {
          this.sound.unlock();
          this.sound.toggleMute();
          this.renderCpuDifficultyScreen();
        },
        onOpenControls: () => this.openControlsPage(),
      }
    );
  }

  private getActiveRuleBadges(): string[] {
    const badges: string[] = [];
    if (this.houseRules.lowGravity) badges.push('LOW GRAV');
    if (this.houseRules.hyperSpeed) badges.push('1.5X SPD');
    if (this.houseRules.infiniteMeter) badges.push('INF SP');
    if (this.houseRules.oneHpSuddenDeath) badges.push('1-HP');
    if (this.houseRules.stageHazardsOff) badges.push('NO HAZ');
    return badges;
  }

  /**
   * Ensures both selected fighters' PNG sprites are preloaded before rendering
   * the match canvas and starting the 60 FPS loop (Pre-Match Intro -> Match).
   */
  private async launchMatchScreen(): Promise<void> {
    const token = ++this.matchLaunchToken;
    const is2v2 = !this.isTutorialMatch && !this.activeCampaignChapter && (this.mode === 'TEAM_2V2' || this.mode === 'ONLINE_2V2');
    const p1Config = this.roster.find((f) => f.id === this.p1Id) ?? this.roster[0];
    const p2Config = this.roster.find((f) => f.id === this.p2Id) ?? this.roster[1] ?? this.roster[0];
    const teamA2Config = this.roster.find((f) => f.id === this.teamA2Id) ?? this.roster[2] ?? this.roster[0];
    const teamB2Config = this.roster.find((f) => f.id === this.teamB2Id) ?? this.roster[3] ?? this.roster[1] ?? this.roster[0];
    const stageConfig = getStageConfig(this.stageId);
    const ruleBadges = this.getActiveRuleBadges();
    const isOnline = this.isOnlineConnected;
    const isHost = this.isOnlineHost;
    const isGuest = this.isOnlineGuest;

    this.hasAwardedMatchXp = false;
    this.pendingXpOutcome = null;

    const p1AltUrl = resolveFighterPortraitUrl(p1Config, this.progression);
    const p2AltUrl = resolveFighterPortraitUrl(p2Config, this.progression);
    const a2AltUrl = is2v2 ? resolveFighterPortraitUrl(teamA2Config, this.progression) : null;
    const b2AltUrl = is2v2 ? resolveFighterPortraitUrl(teamB2Config, this.progression) : null;
    const [p1Sprites, p2Sprites, a2Sprites, b2Sprites] = await Promise.all([
      loadSpritesWithAltPortrait(p1Config, p1AltUrl),
      loadSpritesWithAltPortrait(p2Config, p2AltUrl),
      is2v2 ? loadSpritesWithAltPortrait(teamA2Config, a2AltUrl) : Promise.resolve(null),
      is2v2 ? loadSpritesWithAltPortrait(teamB2Config, b2AltUrl) : Promise.resolve(null),
    ]);
    this.sprites.set(p1Config.id, p1Sprites);
    this.sprites.set(p2Config.id, p2Sprites);
    if (a2Sprites) this.sprites.set(teamA2Config.id, a2Sprites);
    if (b2Sprites) this.sprites.set(teamB2Config.id, b2Sprites);
    const matchSprites: LoadedFighterSprites[] = is2v2
      ? [p1Sprites, a2Sprites ?? p1Sprites, p2Sprites, b2Sprites ?? p2Sprites]
      : [p1Sprites, p2Sprites];

    if (token !== this.matchLaunchToken || this.screen !== 'MATCH') {
      return;
    }

    this.isPaused = false;

    const campChapter = this.activeCampaignChapter;
    const activeRun = campChapter ? this.campaignSave.activeRun : null;
    const effectiveHouseRules: HouseRules = this.isTutorialMatch
      ? {
          lowGravity: false,
          hyperSpeed: false,
          infiniteMeter: false,
          oneHpSuddenDeath: false,
          stageHazardsOff: true,
        }
      : campChapter
        ? {
            lowGravity: Boolean(campChapter.houseRules.lowGravity),
            hyperSpeed: Boolean(campChapter.houseRules.hyperSpeed),
            infiniteMeter: Boolean(campChapter.houseRules.infiniteMeter),
            oneHpSuddenDeath: Boolean(campChapter.houseRules.oneHpSuddenDeath),
            stageHazardsOff: Boolean(campChapter.houseRules.stageHazardsOff),
          }
        : { ...this.houseRules };

    const p1Title = getActiveCampaignTitleText(this.campaignSave);
    const effectiveTeamControls: SlotControl[] | undefined = is2v2
      ? isOnline
        ? (this.onlineSlotHuman().map((h) => (h ? 'HUMAN' : 'CPU')) as SlotControl[])
        : [...this.teamControls]
      : undefined;
    const playerLevels: [number | null, number | null] = isOnline
      ? [
          isHost ? this.progression.level : this.onlineP1Level,
          isGuest ? this.progression.level : this.onlineP2Level,
        ]
      : [this.progression.level, null];

    const matchConfig: MatchConfig = {
      mode: isOnline ? (is2v2 ? 'ONLINE_2V2' : 'ONLINE_1V1') : this.mode,
      stageId: this.stageId,
      houseRules: effectiveHouseRules,
      cpuDifficulty: campChapter ? campChapter.difficulty : this.cpuDifficulty,
      tutorialMode: this.isTutorialMatch || undefined,
      teamControls: effectiveTeamControls,
      playerLevels,
      campaignModifiers: campChapter
        ? {
            chapterNumber: campChapter.chapterNumber,
            p1StartHpRatio: activeRun?.hpRatio ?? 1,
            p1StartMeter: activeRun?.nextStartMeter ?? 0,
            p1SpeedBonus: activeRun?.speedBonus ?? 0,
            p2HpMult: campChapter.bossHpMult,
            p2StartMeter: campChapter.bossStartMeter,
            p2MeterRateMult: campChapter.bossMeterRateMult,
            p1Title,
            customIntro: campChapter.preFightBanter,
          }
        : p1Title
          ? { p1Title }
          : undefined,
    };

    const modePillText = isOnline
      ? `ONLINE ${is2v2 ? '2V2' : '1V1'} • ${this.peer?.roomCode ?? ''} (${isHost ? 'P1' : `P${(this.peer?.slot ?? 1) + 1}`})`
      : is2v2
        ? '2V2 TEAM BRAWL'
        : this.mode === 'CPU'
          ? `1P VS ${CPU_DIFFICULTY_PRESETS[this.cpuDifficulty].hudTag}`
          : 'LOCAL 2P';

    this.root.innerHTML = `
      <section class="match-screen" id="match-screen">
        <header class="match-topbar">
          <div class="match-topbar-left">
            ${
              isOnline
                ? `<button type="button" id="online-leave-match-btn" class="arcade-btn arcade-btn-ghost compact-btn">◀ LEAVE</button>`
                : `
                  <button type="button" id="back-to-select-btn" class="arcade-btn arcade-btn-ghost compact-btn">◀ ROSTER</button>
                  <button type="button" id="back-to-stage-btn" class="arcade-btn arcade-btn-ghost compact-btn">STAGE</button>
                `
            }
            <span class="match-mode-pill">${modePillText}</span>
            <span class="match-stage-pill" id="match-stage-pill">${stageConfig.name}</span>
            ${ruleBadges.map((b) => `<span class="match-rule-pill">${b}</span>`).join('')}
          </div>
          <div class="match-topbar-title">AVIV SHOWDOWN</div>
          <div class="match-topbar-right">
            <button type="button" id="toggle-touch-btn" class="arcade-btn arcade-btn-ghost compact-btn">TOUCH PAD</button>
            <button type="button" id="match-pause-btn" class="arcade-btn arcade-btn-ghost compact-btn">${isOnline ? '⚙ PAD' : '❚❚ PAUSE'}</button>
            <button type="button" id="match-mute-btn" class="arcade-btn arcade-btn-ghost compact-btn">
              ${this.sound.isMuted() ? 'SFX: OFF' : 'SFX: ON'}
            </button>
          </div>
        </header>

        <div class="arena-viewport" id="arena-viewport">
          <div class="arena-frame">
            <canvas id="game-canvas" class="pixel-canvas arena-canvas"></canvas>

            <!-- In-Match Pause / Touch Controls Preferences Overlay -->
            <div class="pause-overlay is-hidden" id="pause-overlay" role="dialog" aria-label="Pause Menu">
              <div class="pause-card">
                <div class="victory-kicker">${isOnline ? 'CONTROLS & SETTINGS (MATCH LIVE)' : 'GAME PAUSED'}</div>
                <h2 class="pause-title">${isOnline ? 'MOBILE & AUDIO' : 'PAUSED'}</h2>

                <div class="pause-setting-row">
                  <span class="pause-setting-label">LEFT-HAND MOVE STYLE</span>
                  <div class="mode-toggle" role="group" aria-label="Movement Style">
                    <button type="button" id="pause-move-joystick-btn" class="mode-btn ${this.touchMoveMode === 'joystick' ? 'is-active' : ''}">JOYSTICK</button>
                    <button type="button" id="pause-move-dpad-btn" class="mode-btn ${this.touchMoveMode === 'dpad' ? 'is-active' : ''}">D-PAD</button>
                  </div>
                </div>
                <p class="pause-hint">Double-flick Joystick ↔ or double-tap D-Pad ◀/▶ to Dodge Dash.</p>

                <div class="pause-actions">
                  <button type="button" id="pause-resume-btn" class="arcade-btn arcade-btn-primary">RESUME</button>
                  <button type="button" id="pause-controls-btn" class="arcade-btn arcade-btn-secondary">🎮 CONTROLS</button>
                  ${
                    isOnline
                      ? `<button type="button" id="pause-disconnect-btn" class="arcade-btn arcade-btn-ghost">DISCONNECT</button>`
                      : `
                        <button type="button" id="pause-stage-btn" class="arcade-btn arcade-btn-secondary">CHANGE STAGE</button>
                        <button type="button" id="pause-roster-btn" class="arcade-btn arcade-btn-ghost">CHARACTER SELECT</button>
                      `
                  }
                </div>
              </div>
            </div>

            <!-- Post-Match Victory Overlay with Match Stats & Badges -->
            <div class="victory-overlay is-hidden" id="victory-overlay" role="dialog" aria-live="polite">
              <div class="victory-card">
                <div class="victory-kicker">MATCH COMPLETE • ${stageConfig.name}</div>
                <div class="victory-winner-row">
                  <canvas id="victory-portrait" width="96" height="96" class="pixel-canvas victory-portrait"></canvas>
                  <div>
                    <div id="victory-level-badge-slot"></div>
                    <h2 id="victory-headline" class="victory-headline">WINNER!</h2>
                    <p id="victory-sub" class="victory-sub">2 - 0</p>
                    <p id="victory-streak" class="victory-streak"></p>
                  </div>
                </div>
                <div id="victory-xp-slot" class="xp-feedback-slot"></div>
                <div class="victory-stats-grid" id="victory-stats-grid"></div>
                <div class="victory-actions">
                  <button type="button" id="rematch-btn" class="arcade-btn arcade-btn-primary">
                    ${isGuest ? 'REQUEST REMATCH' : 'REMATCH'}
                  </button>
                  ${
                    isGuest
                      ? `<button type="button" id="victory-disconnect-btn" class="arcade-btn arcade-btn-ghost">LEAVE ROOM</button>`
                      : `
                        <button type="button" id="victory-stage-btn" class="arcade-btn arcade-btn-secondary">CHANGE STAGE</button>
                        <button type="button" id="victory-select-btn" class="arcade-btn arcade-btn-ghost">CHANGE FIGHTERS</button>
                      `
                  }
                </div>
              </div>
            </div>
          </div>
        </div>

        <footer class="controls-legend" id="controls-legend">
          ${
            isOnline
              ? `
                <div class="legend-group">
                  <span class="legend-tag ${isHost ? 'legend-p1' : 'legend-p2'}">YOU (${isHost ? 'P1' : `P${(this.peer?.slot ?? 1) + 1}`})</span>
                  <span><kbd>WASD</kbd> / <kbd>↑←↓→</kbd> Move/Jump/Drop</span>
                  <span><kbd>2×↔</kbd> Dash</span>
                  <span><kbd>F</kbd>/<kbd>J</kbd> Combo</span>
                  <span><kbd>G</kbd>/<kbd>K</kbd> Kick</span>
                  <span><kbd>H</kbd>/<kbd>L</kbd> Block/Parry</span>
                  <span><kbd>Space</kbd>/<kbd>Enter</kbd> Special</span>
                </div>
              `
              : `
                <div class="legend-group">
                  <span class="legend-tag legend-p1">P1</span>
                  <span><kbd>WASD</kbd> Move/Jump/Drop</span>
                  <span><kbd>2×A/D</kbd> Dash</span>
                  <span><kbd>F</kbd> Combo</span>
                  <span><kbd>G</kbd> Kick</span>
                  <span><kbd>F+G</kbd> Throw</span>
                  <span><kbd>H</kbd> Block/Parry</span>
                  <span><kbd>Space</kbd> Special</span>
                </div>
                <div class="legend-group ${this.mode === 'CPU' ? 'is-dimmed' : ''}">
                  <span class="legend-tag legend-p2">${this.mode === 'CPU' ? 'CPU' : 'P2'}</span>
                  <span><kbd>↑←↓→</kbd> Move/Drop</span>
                  <span><kbd>2×←/→</kbd> Dash</span>
                  <span><kbd>J</kbd> Combo</span>
                  <span><kbd>K</kbd> Kick</span>
                  <span><kbd>J+K</kbd> Throw</span>
                  <span><kbd>L</kbd> Block/Parry</span>
                  <span><kbd>Enter</kbd> Special</span>
                </div>
              `
          }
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
    const pauseOverlay = this.root.querySelector('#pause-overlay') as HTMLDivElement;
    const victoryOverlay = this.root.querySelector('#victory-overlay') as HTMLDivElement;
    const victoryHeadline = this.root.querySelector('#victory-headline') as HTMLElement;
    const victorySub = this.root.querySelector('#victory-sub') as HTMLElement;
    const victoryStreak = this.root.querySelector('#victory-streak') as HTMLElement;
    const victoryStatsGrid = this.root.querySelector('#victory-stats-grid') as HTMLDivElement;
    const victoryPortrait = this.root.querySelector('#victory-portrait') as HTMLCanvasElement;
    const rotateOverlay = this.root.querySelector('#rotate-overlay') as HTMLDivElement;

    const setPauseOpen = (open: boolean) => {
      this.isPaused = open;
      pauseOverlay.classList.toggle('is-hidden', !open);
      if (open) {
        this.input.clearAll();
      }
    };
    this.pauseToggleFn = setPauseOpen;
    this.refreshControllerLegend();

    const preventZoom = (e: Event) => {
      if ((e.target as Element | null)?.closest('.match-topbar')) return;
      e.preventDefault();
    };
    matchScreen.addEventListener('dblclick', preventZoom, { passive: false });
    matchScreen.addEventListener('touchmove', preventZoom, { passive: false });
    matchScreen.addEventListener('gesturestart', preventZoom, { passive: false });
    matchScreen.addEventListener('gesturechange', preventZoom, { passive: false });
    matchScreen.addEventListener('gestureend', preventZoom, { passive: false });
    canvas.addEventListener('touchend', preventZoom, { passive: false });

    // Tapping/clicking the arena advances the active intro beat (P1 -> P2 -> Round 1)
    canvas.addEventListener('pointerdown', () => {
      this.sound.unlock();
      if (this.match && this.match.phase === 'RIVAL_INTRO') {
        if (isGuest) {
          this.peer?.send({ type: 'ADVANCE_INTRO' });
        } else {
          this.match.advanceRivalIntro();
        }
      }
    });

    const onMatchKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || !this.match) return;
      if (this.match.phase === 'RIVAL_INTRO') {
        if (e.code === 'Escape') {
          e.preventDefault();
          if (isGuest) this.peer?.send({ type: 'ADVANCE_INTRO', skipAll: true });
          else this.match.skipRivalIntro();
        } else if (
          this.match.rivalIntro &&
          this.match.rivalIntro.beatFrames > 10 &&
          !['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code)
        ) {
          const handledByInputManager = new Set([
            'KeyW', 'KeyF', 'KeyG', 'KeyH', 'KeyS', 'Space',
            'ArrowUp', 'ArrowDown', 'KeyJ', 'KeyK', 'KeyL', 'Enter', 'NumpadEnter',
          ]);
          if (!handledByInputManager.has(e.code)) {
            if (isGuest) this.peer?.send({ type: 'ADVANCE_INTRO' });
            else this.match.advanceRivalIntro();
          }
        }
        return;
      }

      if (e.code === 'Escape' && this.match.phase !== 'MATCH_OVER') {
        e.preventDefault();
        setPauseOpen(!this.isPaused);
      }
    };
    window.addEventListener('keydown', onMatchKeyDown);
    this.cleanupMatchKeys = () => window.removeEventListener('keydown', onMatchKeyDown);

    this.touchControls = new TouchControls(
      this.input,
      () => this.sound.unlock(),
      this.touchMoveMode
    );
    viewport.appendChild(this.touchControls.element);
    this.syncTouchVisibility();

    // Pause menu controls
    const syncPauseMoveButtons = () => {
      this.root
        .querySelector('#pause-move-joystick-btn')
        ?.classList.toggle('is-active', this.touchMoveMode === 'joystick');
      this.root
        .querySelector('#pause-move-dpad-btn')
        ?.classList.toggle('is-active', this.touchMoveMode === 'dpad');
    };

    this.root.querySelector('#match-pause-btn')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playMenuBlip();
      setPauseOpen(!this.isPaused);
    });
    this.root.querySelector('#pause-resume-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      setPauseOpen(false);
    });
    this.root.querySelector('#pause-controls-btn')?.addEventListener('click', () => {
      this.openControlsPage();
    });
    this.root.querySelector('#pause-move-joystick-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.touchMoveMode = 'joystick';
      saveTouchMoveMode('joystick');
      this.touchControls?.setMoveMode('joystick');
      syncPauseMoveButtons();
    });
    this.root.querySelector('#pause-move-dpad-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.touchMoveMode = 'dpad';
      saveTouchMoveMode('dpad');
      this.touchControls?.setMoveMode('dpad');
      syncPauseMoveButtons();
    });
    this.root.querySelector('#pause-stage-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'STAGE_SELECT';
      this.renderCurrentScreen();
    });
    this.root.querySelector('#pause-roster-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'SELECT';
      this.renderCurrentScreen();
    });
    this.root.querySelector('#pause-disconnect-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.disconnectOnlineAndReturnToMenu();
    });
    this.root.querySelector('#online-leave-match-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.disconnectOnlineAndReturnToMenu();
    });
    this.root.querySelector('#victory-disconnect-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.disconnectOnlineAndReturnToMenu();
    });

    this.root.querySelector('#back-to-select-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'SELECT';
      this.renderCurrentScreen();
    });

    this.root.querySelector('#back-to-stage-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'STAGE_SELECT';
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

    this.root.querySelector('#rematch-btn')?.addEventListener('click', (e) => {
      this.sound.playMenuConfirm();
      if (isGuest) {
        this.peer?.send({ type: 'REMATCH_REQ', from: 'GUEST' });
        const btn = e.currentTarget as HTMLButtonElement;
        btn.textContent = 'WAITING FOR HOST...';
        btn.disabled = true;
        return;
      }
      if (isHost) {
        this.onlineMatchSeq++;
        this.activeOnlineMatchSeq = this.onlineMatchSeq;
        this.guestRequestedRematch = false;
        this.broadcastLobbyState();
      }
      this.stopMatch();
      void this.launchMatchScreen();
    });

    this.root.querySelector('#victory-stage-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'STAGE_SELECT';
      if (isHost) {
        this.broadcastLobbyState();
      }
      this.renderCurrentScreen();
    });

    this.root.querySelector('#victory-select-btn')?.addEventListener('click', () => {
      this.sound.playMenuBlip();
      this.screen = 'SELECT';
      if (isHost) {
        this.resetOnlineReady();
        this.broadcastLobbyState();
      }
      this.renderCurrentScreen();
    });

    const showVictoryOverlay = (summary: MatchSummary) => {
      if (!this.match) return;
      const winnerIndex = summary.winnerIndex;
      const winner =
        winnerIndex !== null
          ? this.match.fighters[is2v2 ? (winnerIndex === 0 ? 0 : 2) : winnerIndex]
          : null;
      const winSprites = winnerIndex === 0 ? p1Sprites : p2Sprites;
      victoryHeadline.textContent =
        winnerIndex !== null
          ? is2v2
            ? `${winnerIndex === 0 ? 'TEAM A (BLUE)' : 'TEAM B (RED)'} WINS!`
            : `${winner?.config.name ?? 'WINNER'} WINS!`
          : 'DRAW MATCH!';
      victorySub.textContent = `FINAL SCORE: ${summary.roundWins[0]} - ${summary.roundWins[1]}`;

      const streakVal =
        winnerIndex === 0
          ? summary.winStreaks[0]
          : winnerIndex === 1
            ? summary.winStreaks[1]
            : 0;
      const totalMatchKOs = summary.stats[0].kos + summary.stats[1].kos;
      victoryStreak.textContent =
        streakVal > 0
          ? `WIN STREAK: ${streakVal} IN A ROW • MATCH KOs: ${totalMatchKOs}`
          : `MATCH KOs: ${totalMatchKOs}`;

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

      victoryStatsGrid.innerHTML = [0, 1]
        .map((idx) => {
          const st = summary.stats[idx as 0 | 1];
          const bgs = summary.badges[idx as 0 | 1];
          const slotLabel = is2v2
            ? idx === 0
              ? 'TEAM A'
              : 'TEAM B'
            : idx === 0
              ? 'P1'
              : this.mode === 'CPU'
                ? 'CPU'
                : 'P2';
          const displayName = is2v2
            ? idx === 0
              ? `${p1Config.name} & ${teamA2Config.name}`
              : `${p2Config.name} & ${teamB2Config.name}`
            : this.match!.fighters[idx as 0 | 1].config.name;
          const blockSec = (st.blockFrames / 60).toFixed(1);
          return `
            <div class="vstat-col ${idx === 0 ? 'vstat-p1' : 'vstat-p2'}">
              <div class="vstat-head">
                <span class="vstat-slot">${slotLabel}</span>
                <span class="vstat-name">${displayName}</span>
              </div>
              <div class="vstat-lines">
                <span>DMG: <strong>${Math.round(st.damageDealt)}</strong></span>
                <span>KOs: <strong>${st.kos}</strong></span>
                <span>PARRIES: <strong>${st.parries}</strong></span>
                <span>THROWS: <strong>${st.throwsLanded}</strong></span>
                <span>SPECIALS: <strong>${st.specialsUsed}</strong></span>
                <span>BLOCK: <strong>${blockSec}s</strong></span>
              </div>
              <div class="vstat-badges">
                ${bgs
                  .map(
                    (b) =>
                      `<span class="match-badge" style="border-color:${b.color};color:${b.color}" title="${b.description}">${b.label}</span>`
                  )
                  .join('')}
              </div>
            </div>
          `;
        })
        .join('');

      const awardXpOnce = (summaryObj: MatchSummary): MatchXpOutcome | null => {
        if (this.isTutorialMatch || this.hasAwardedMatchXp) return this.pendingXpOutcome;
        this.hasAwardedMatchXp = true;
        const localSlot: 0 | 1 = isGuest ? 1 : 0;
        const localFighter = this.match?.fighters[localSlot];
        const didWin = summaryObj.winnerIndex === localSlot;
        const isDraw = summaryObj.winnerIndex === null;
        const outcome = recordCompletedMatchXp(this.progression, {
          didWin,
          isDraw,
          mode: isOnline ? 'ONLINE_1V1' : this.mode,
          isCampaign: Boolean(campChapter),
          fighterId: localFighter?.config.id ?? (localSlot === 0 ? p1Config.id : p2Config.id),
        });
        this.pendingXpOutcome = outcome;
        if (isHost) {
          this.onlineP1Level = this.progression.level;
        } else if (isGuest) {
          this.onlineP2Level = this.progression.level;
        }
        return outcome;
      };

      const victoryBadgeSlot = this.root.querySelector('#victory-level-badge-slot') as HTMLElement | null;
      const victoryXpSlot = this.root.querySelector('#victory-xp-slot') as HTMLElement | null;
      const xpOutcome = awardXpOnce(summary);
      if (victoryBadgeSlot) {
        victoryBadgeSlot.innerHTML = renderLevelBadgeHtml(this.progression.level, {
          compact: true,
          showTierLabel: true,
        });
      }
      if (victoryXpSlot && xpOutcome) {
        renderXpFeedback(victoryXpSlot, xpOutcome);
      }

      victoryOverlay.classList.remove('is-hidden');
      if (recordCompletedMatchForInstallReminder()) {
        window.setTimeout(() => {
          maybeShowPendingMatchInstallReminder();
        }, 450);
      }
    };

    const renderer = new ArenaRenderer(canvas);
    this.hostSnapshotBuilder.reset();
    this.remoteInputs.forEach((r) => r.reset());
    this.guestSyncer.reset();
    this.guestMatchOverCallback = isGuest ? showVictoryOverlay : null;

    let pendingSummaryForNet: MatchSummary | undefined;
    this.hostSoundRecorder = isHost ? new HostSoundRecorder(this.sound) : null;
    const activeSoundHooks = this.hostSoundRecorder ? this.hostSoundRecorder.hooks : this.sound;

    this.match = new MatchEngine(p1Config, p2Config, matchConfig, activeSoundHooks, {
      onMatchOver: (summary: MatchSummary) => {
        if (isHost) {
          pendingSummaryForNet = summary;
        }
        if (campChapter && this.match && summary.winnerIndex === 0) {
          recordCompletedMatchForInstallReminder();
          if (!this.isTutorialMatch && !this.hasAwardedMatchXp) {
            this.hasAwardedMatchXp = true;
            this.pendingXpOutcome = recordCompletedMatchXp(this.progression, {
              didWin: true,
              isDraw: false,
              mode: 'CPU',
              isCampaign: true,
              fighterId: p1Config.id,
            });
          }
          const p1f = this.match.fighters[0];
          const hpRatio = p1f.health / Math.max(1, p1f.maxHealth);
          const stars = computeChapterStars(
            summary.roundWins[0],
            summary.roundWins[1],
            hpRatio
          );
          const outcome = recordChapterVictory(
            this.campaignSave,
            campChapter.chapterNumber,
            campChapter.opponentId,
            stars,
            hpRatio
          );
          this.pendingPerkState = {
            chapter: campChapter,
            outcome,
            remainingHpRatio: hpRatio,
          };
          window.setTimeout(() => {
            if (this.screen === 'MATCH' && this.activeCampaignChapter === campChapter) {
              this.screen = 'CAMPAIGN_PERK';
              this.renderCurrentScreen();
              maybeShowPendingMatchInstallReminder();
            }
          }, 1100);
          return;
        }
        showVictoryOverlay(summary);
      },
    }, is2v2 ? [teamA2Config, teamB2Config] : undefined);

    if (this.isTutorialMatch) {
      this.tutorialController = new TutorialController(
        () => {
          this.sound.playPickup();
          this.tutorialHud?.render();
        },
        () => {
          this.sound.playVictory();
          this.tutorialHud?.render();
          window.setTimeout(() => {
            maybeShowInstallReminderAfterTutorial();
          }, 500);
        }
      );
      this.tutorialHud = new TutorialChecklistHud(
        viewport,
        this.tutorialController,
        this.getDefaultTutorialHintMode(),
        () => {
          this.sound.playMenuBlip();
          this.isTutorialMatch = false;
          this.screen = 'SELECT';
          this.renderCurrentScreen();
          maybeShowInstallReminderAfterTutorial();
        }
      );
    }

    this.input.setMatchActive(true);
    const speedMultiplier = effectiveHouseRules.hyperSpeed ? 1.5 : 1.0;

    let netTick = 0;
    let guestInputSeq = 0;
    let lastGuestKey = '';
    let guestHeartbeatTicks = 0;

    this.loop = new FixedTimestepLoop(
      () => {
        if (!this.match) return;
        // Offline modes pause cleanly while the Pause menu is open
        if (this.isPaused && !isOnline) return;

        if (isGuest) {
          // === ONLINE GUEST (P2): Send input packets & interpolate 30 Hz Host snapshots ===
          const localIn = this.input.pollCombinedLocalInput();
          if (this.match.phase === 'RIVAL_INTRO' && localIn.anyPressed) {
            this.peer?.send({ type: 'ADVANCE_INTRO' });
          }

          const hasTap =
            localIn.jumpPressed ||
            localIn.dropPressed ||
            localIn.lightPressed ||
            localIn.heavyPressed ||
            localIn.blockPressed ||
            localIn.specialPressed ||
            localIn.throwPressed ||
            localIn.dashDir !== 0;

          const stateKey = `${+localIn.left}${+localIn.right}${+localIn.jump}${+localIn.light}${+localIn.heavy}${+localIn.block}${+localIn.special}`;
          guestHeartbeatTicks++;

          if (hasTap || stateKey !== lastGuestKey || guestHeartbeatTicks >= 4) {
            lastGuestKey = stateKey;
            guestHeartbeatTicks = 0;
            const pkt: GuestInputPacket = {
              type: 'GUEST_INPUT',
              seq: ++guestInputSeq,
              left: localIn.left,
              right: localIn.right,
              up: localIn.jump,
              down: localIn.dropPressed,
              light: localIn.light,
              heavy: localIn.heavy,
              block: localIn.block,
              special: localIn.special,
              dash: localIn.dashDir,
              grab: localIn.throwPressed,
              upTap: localIn.jumpPressed || undefined,
              downTap: localIn.dropPressed || undefined,
              lightTap: localIn.lightPressed || undefined,
              heavyTap: localIn.heavyPressed || undefined,
              blockTap: localIn.blockPressed || undefined,
              specialTap: localIn.specialPressed || undefined,
            };
            this.peer?.send(pkt);
          }

          this.guestSyncer.stepVisuals(this.match);
        } else if (isHost) {
          // === ONLINE HOST (P1): Authoritative 60 FPS sim + 30 Hz state snapshots ===
          const p1In = this.input.pollCombinedLocalInput();
          if (is2v2) {
            const teamIn: InputState[] = [p1In, p1In, p1In, p1In];
            const idleIn = this.getRemoteInput(0).consumeFrame();
            for (let f = 1; f < 4; f++) teamIn[f] = idleIn;
            for (const g of this.connectedGuests) {
              teamIn[this.fighterSlotForGuest(g)] = this.getRemoteInput(g).consumeFrame();
            }
            this.match.step(teamIn[0], teamIn[2], teamIn);
          } else {
            const p2In = this.getRemoteInput(1).consumeFrame();
            this.match.step(p1In, p2In);
          }
          netTick++;

          if (netTick % 2 === 0 || pendingSummaryForNet) {
            const sfx = this.hostSoundRecorder?.drain() ?? [];
            const snap = this.hostSnapshotBuilder.capture(
              this.match,
              sfx,
              pendingSummaryForNet
            );
            pendingSummaryForNet = undefined;
            this.peer?.send({ type: 'STATE_SNAP', snap });
          }
        } else if (this.isTutorialMatch && this.tutorialController) {
          // === INTERACTIVE TUTORIAL MODE ===
          const [p1In] = this.input.pollInputs();
          const dummyIn = this.tutorialController.computeDummyInput(this.match);
          this.match.step(p1In, dummyIn);
          this.tutorialController.observeTick(this.match);
        } else if (is2v2) {
          // === LOCAL 2V2 TEAM BRAWL ===
          const teamInputs = this.input.pollTeamInputs(this.teamControls);
          this.match.step(teamInputs[0], teamInputs[2], teamInputs);
        } else {
          // === LOCAL 1P VS CPU / LOCAL 2P ===
          const [p1In, p2In] = this.input.pollInputs();
          this.match.step(p1In, p2In);
        }

        if (this.input.consumeGamepadStartPressed()) {
          this.sound.unlock();
          if (this.match.phase === 'RIVAL_INTRO') {
            if (isGuest) {
              this.peer?.send({ type: 'ADVANCE_INTRO' });
            } else {
              this.match.advanceRivalIntro();
            }
          } else if (this.match.phase !== 'MATCH_OVER') {
            this.sound.playMenuBlip();
            setPauseOpen(!this.isPaused);
          }
        }

        if (this.touchControls) {
          const hideForIntro = this.match.phase === 'RIVAL_INTRO' || this.isPaused;
          this.touchControls.element.classList.toggle('is-intro-hidden', hideForIntro);
          const localFighterIdx = isGuest ? this.myFighterSlot : 0;
          const localFighter = this.match.fighters[localFighterIdx] ?? this.match.fighters[0];
          this.touchControls.setGrabAvailable(
            this.match.phase === 'FIGHTING' && localFighter.inThrowRange
          );
          this.touchControls.setGrabCooldown(localFighter.throwCooldownFrames / 180);
        }
      },
      () => {
        if (!this.match) return;
        const localViewerIndex: number | null = isGuest
          ? this.myFighterSlot
          : isHost
            ? 0
            : this.mode === 'CPU' || this.mode === 'TEAM_2V2'
              ? 0
              : null;
        renderer.render(this.match, matchSprites, localViewerIndex);
      },
      speedMultiplier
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
    this.isPaused = false;
    this.pauseToggleFn = null;
    this.guestMatchOverCallback = null;
    this.hostSoundRecorder = null;
    if (this.tutorialHud) {
      this.tutorialHud.destroy();
      this.tutorialHud = null;
    }
    this.tutorialController = null;
    if (this.cleanupMatchKeys) {
      this.cleanupMatchKeys();
      this.cleanupMatchKeys = null;
    }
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
