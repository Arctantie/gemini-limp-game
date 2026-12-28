import type {
  FighterConfig,
  HouseRules,
  LoadedFighterSprites,
  MatchMode,
  SlotControl,
} from '../engine/types';
import { SPECIAL_MOVE_ARCHETYPES } from '../fighters/roster';
import type { NetRole } from '../net/protocol';
import { renderLevelBadgeHtml } from '../progression/badges';
import { getUnlockedAltSkinsForFighter } from '../progression/battlePass';
import { drawSpriteContain, getCachedFighterSprites } from '../rendering/spriteLoader';
import type { TouchMoveMode } from './touchControls';

export interface OnlineSelectMeta {
  role: NetRole;
  roomCode: string;
  p1Ready: boolean;
  p2Ready: boolean;
  onlineFormat?: '1v1' | '2v2';
  p1Level?: number;
  p2Level?: number;
  /** Online 2v2 (up to 4 humans): per fighter slot [A1, A2, B1, B2]. */
  slotHuman?: boolean[];
  slotReady?: boolean[];
  /** Fighter slots this client may pick for. */
  slotOwned?: boolean[];
  /** The fighter slot this client plays as (host = 0). */
  mySlot?: 0 | 1 | 2 | 3;
  /** Every connected human has readied up (2v2). */
  allReady?: boolean;
}

export interface CharacterSelectState {
  roster: FighterConfig[];
  sprites: Map<string, LoadedFighterSprites>;
  mode: MatchMode;
  p1Id: string;
  p2Id: string;
  teamA2Id: string;
  teamB2Id: string;
  teamControls: [SlotControl, SlotControl, SlotControl, SlotControl];
  activeSlot: 0 | 1;
  activeTeamSlot: 0 | 1 | 2 | 3;
  houseRules: HouseRules;
  muted: boolean;
  touchMoveMode: TouchMoveMode;
  activeTitle?: string;
  accountLevel: number;
  selectedAltSkins: Record<string, string | null>;
  online?: OnlineSelectMeta;
}

export interface CharacterSelectCallbacks {
  onSelectFighter: (slot: 0 | 1, fighterId: string) => void;
  onSwitchActiveSlot: (slot: 0 | 1) => void;
  onSelectTeamFighter: (slot: 0 | 1 | 2 | 3, fighterId: string) => void;
  onSwitchTeamSlot: (slot: 0 | 1 | 2 | 3) => void;
  onToggleTeamSlotControl: (slot: 1 | 2 | 3) => void;
  onChangeMode: (mode: MatchMode) => void;
  onOpenCampaign: () => void;
  onOpenProgression: () => void;
  onSelectAltSkin: (fighterId: string, skinId: string | null) => void;
  onOpenTutorial: () => void;
  onToggleHouseRule: (rule: keyof HouseRules) => void;
  onToggleMute: () => void;
  onOpenControls: () => void;
  onMessageCreator: () => void;
  onChangeTouchMoveMode: (mode: TouchMoveMode) => void;
  onOpenQuickAdd: () => void;
  onDeleteCustom: (fighterId: string) => void;
  onRandomize: () => void;
  onProceedToStageSelect: () => void;
  onToggleOnlineReady?: () => void;
  onDisconnectOnline?: () => void;
  onToggleOnlineFormat?: (format: '1v1' | '2v2') => void;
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
  { key: 'stageHazardsOff', label: 'HAZARDS OFF', desc: 'Pure competitive arena' },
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

function formatSpecialBadge(fighter: FighterConfig): string {
  const sp = fighter.specialMove;
  if (sp.type === 'BANANA_BUFF') return '5s BUFF';
  if (sp.type === 'GORILLA_MODE') return '5.5s HULK';
  if (sp.type === 'EPILEPSY_FREEZE') return '2s FREEZE';
  if (sp.type === 'GUITAR_NOTES') return `3x ${sp.damage} DMG`;
  if (sp.type === 'LIAN_AIRSTRIKE') return `8x ${sp.damage} + AoE`;
  if (sp.type === 'OREO_BOOMERANG') return `2x ${sp.damage} DMG`;
  if (sp.type === 'STINKY_RAIN') return '3.5s FLEE';
  if (sp.type === 'CANADIAN_FLASHBANG') return '3.5s BLIND';
  if (sp.type === 'FRC_AUTONOMOUS') return `3x ${sp.damage} AUTO`;
  if (sp.type === 'M16_BARRAGE') return '2s M16 SPRAY';
  if (sp.type === 'BEER_SCREWDRIVER') return 'BEER + DRILL';
  if (sp.type === 'ROLLER_COASTER') return 'WALL CRASH';
  if (sp.type === 'KIPA_BASH') return '1s + 2s FLASH';
  if (sp.type === 'SKIP_CLASS') return '50/50 SKIP';
  if (sp.type === 'HOMING_BOTTLE') return `HOMING ${sp.damage}`;
  if (sp.type === 'PROTEST_DRIVEBY') return 'SIGN SWARM';
  if (sp.type === 'MOTORCYCLE_BURNOUT') return 'BURNOUT';
  if (sp.type === 'CONTRACTOR_TENT') return '5s TENT';
  if (sp.type === 'FRC_BATTERY_TRAP') return '2s ZAP TRAP';
  if (sp.type === 'OREO_MINES') return '4x MINES';
  if (sp.type === 'INSOMNIA_TRASH_TALK') return 'ZZZ + ROAST';
  if (sp.type === 'GLASSES_BLIND_THROW') return '10s 70% MISS';
  if (sp.type === 'WOLT_ABULAFYA_DELIVERY') return 'WOLT PITAS';
  if (sp.type === 'GALACTUS_CHOMP') return 'GIANT CHOMP';
  if (sp.type === 'FOOT_BITE_DEBILITATE') return 'SLOW+NO JUMP';
  if (sp.type === 'PAPA_LOUIE_PIZZA') return '8s PIZZA';
  if (sp.type === 'AI_PROMPT_BURST') return '7s AI BURST';
  if (sp.type === 'PING_PONG_SWARM_60') return '60x BALLS';
  if (sp.type === 'PARROT_EGG_FLOCK') return '3x PARROTS';
  if (sp.type === 'LATHE_SPEAR_THRUST') return 'INV+LONG ROD';
  if (sp.type === 'JAMAICAN_DANCE_LOCK') return '3.5s DANCE';
  if (sp.type === 'FLAG_TERRITORY_HOUSE') return 'FLAG + HEAL';
  if (sp.type === 'SCAR_DOG_RIDE') return '7s SCAR RIDE';
  if (sp.type === 'YOGA_DRAGON_BEAM') return 'DRAGON BEAM';
  if (sp.type === 'CHISEL_MOG_BATTLE') return 'MOG BATTLE';
  if (sp.type === 'PODIUM_DEBATE') return '5s DEBATE';
  return `DMG ${sp.damage}`;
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

function buildTeamSlotCard(
  slot: 0 | 1 | 2 | 3,
  fighter: FighterConfig,
  teamId: 'A' | 'B',
  control: SlotControl,
  isFocused: boolean,
  canToggleControl: boolean,
  onlineRole?: NetRole,
  onlineSlot?: { human: boolean; ready: boolean; mine: boolean }
): string {
  const onlineLabel = onlineSlot
    ? slot === 0
      ? onlineSlot.mine
        ? 'P1 • YOU (HOST)'
        : 'P1 • HOST'
      : onlineSlot.human
        ? `${onlineSlot.mine ? 'YOU' : 'PLAYER'}${slot === 2 ? ' • P2' : slot === 1 ? ' • P3' : ' • P4'}`
        : slot === 1
          ? 'CPU ALLY'
          : 'CPU FOE'
    : null;
  const label =
    onlineLabel ??
    (slot === 0
      ? onlineRole
        ? 'P1 • HOST'
        : 'P1 (YOU)'
      : slot === 1
        ? control === 'CPU'
          ? 'CPU ALLY'
          : 'P2 ALLY'
        : slot === 2
          ? onlineRole
            ? 'P2 • GUEST'
            : control === 'CPU'
              ? 'CPU FOE'
              : 'P3 FOE'
          : control === 'CPU'
            ? 'CPU FOE'
            : 'P4 FOE');

  return `
    <div class="team-slot-card ${teamId === 'A' ? 'is-team-a' : 'is-team-b'} ${isFocused ? 'is-focused' : ''}" data-team-slot="${slot}" id="team-slot-${slot}">
      <div class="team-slot-top">
        <span class="team-slot-badge ${teamId === 'A' ? 'badge-team-a' : 'badge-team-b'}">${label}</span>
        ${
          canToggleControl && slot !== 0
            ? `<button type="button" class="slot-ctrl-toggle ${control === 'HUMAN' ? 'is-human' : ''}" data-toggle-ctrl="${slot}" id="toggle-ctrl-${slot}" title="Switch between CPU and local Player">${control === 'CPU' ? 'CPU' : 'PLAYER'}</button>`
            : `<span class="slot-ctrl-fixed">${onlineSlot ? (onlineSlot.human ? (onlineSlot.ready ? 'READY ✓' : 'PLAYER') : 'CPU') : slot === 0 ? 'PLAYER' : onlineRole && slot === 2 ? 'GUEST' : 'CPU'}</span>`
        }
      </div>
      <div class="team-slot-body">
        <div class="team-slot-portrait-wrap ${teamId === 'A' ? 'frame-team-a' : 'frame-team-b'}">
          <canvas id="team-portrait-${slot}" width="64" height="64" class="pixel-canvas team-slot-portrait"></canvas>
        </div>
        <div class="team-slot-info">
          <div class="team-slot-name">${fighter.name}</div>
          <div class="team-slot-special">${fighter.specialMove.name}</div>
          <div class="team-slot-mini-stats">
            <span>SPD ${fighter.stats.speed}</span>
            <span>PWR ${fighter.stats.power}</span>
            <span>HP ${fighter.stats.health}</span>
          </div>
        </div>
      </div>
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
  const a2 = state.roster.find((f) => f.id === state.teamA2Id) ?? state.roster[2] ?? state.roster[0];
  const b2 = state.roster.find((f) => f.id === state.teamB2Id) ?? state.roster[3] ?? state.roster[1] ?? state.roster[0];
  const teamFighters: [FighterConfig, FighterConfig, FighterConfig, FighterConfig] = [p1, a2, p2, b2];

  const is2v2 = state.mode === 'TEAM_2V2' || state.mode === 'ONLINE_2V2';
  const activeRuleCount = Object.values(state.houseRules).filter(Boolean).length;
  const online = state.online;
  const isOnline = Boolean(online);
  const mySlot: 0 | 1 = online ? (online.role === 'HOST' ? 0 : 1) : state.activeSlot;
  const slotOwned = online?.slotOwned;
  const myTeamSlot: 0 | 1 | 2 | 3 = online
    ? slotOwned
      ? slotOwned[state.activeTeamSlot]
        ? state.activeTeamSlot
        : ((Math.max(0, slotOwned.indexOf(true)) as 0 | 1 | 2 | 3))
      : online.role === 'HOST'
        ? state.activeTeamSlot === 1
          ? 1
          : 0
        : 2
    : state.activeTeamSlot;
  const myReady = online
    ? online.slotReady && online.mySlot !== undefined
      ? Boolean(online.slotReady[online.mySlot])
      : online.role === 'HOST'
        ? online.p1Ready
        : online.p2Ready
    : false;
  const bothReady = online
    ? online.allReady !== undefined && is2v2
      ? online.allReady
      : online.p1Ready && online.p2Ready
    : true;
  const onlineSlotInfo = (slot: 0 | 1 | 2 | 3) =>
    online && online.slotHuman
      ? {
          human: Boolean(online.slotHuman[slot]),
          ready: Boolean(online.slotReady?.[slot]),
          mine: online.mySlot === slot,
        }
      : undefined;
  const teamAReady = Boolean(online?.slotReady && [0, 1].every((i) => !online.slotHuman?.[i] || online.slotReady?.[i]));
  const teamBReady = Boolean(online?.slotReady && [2, 3].every((i) => !online.slotHuman?.[i] || online.slotReady?.[i]));
  const hasCpuIn2v2 = state.teamControls.some((c) => c === 'CPU');

  const p1SlotHint = online
    ? online.p1Ready
      ? 'READY ✓'
      : online.role === 'HOST'
        ? 'YOUR PICK'
        : 'PICKING...'
    : state.activeSlot === 0
      ? 'PICKING NOW'
      : 'CLICK TO PICK';

  const p2SlotHint = online
    ? online.p2Ready
      ? 'READY ✓'
      : online.role === 'GUEST'
        ? 'YOUR PICK'
        : 'PICKING...'
    : state.activeSlot === 1
      ? 'PICKING NOW'
      : 'CLICK TO PICK';

  const stepLabel = online
    ? `ONLINE ${is2v2 ? '2V2' : '1V1'} • ROOM ${online.roomCode} • ${online.role === 'HOST' ? 'YOU ARE P1 (HOST)' : 'YOU ARE P2 (GUEST)'}`
    : is2v2
      ? `2V2 TEAM BRAWL • ${hasCpuIn2v2 ? 'STEP 1 OF 3' : 'STEP 1 OF 2'} • BUILD TEAMS`
      : state.mode === 'CPU'
        ? 'STEP 1 OF 3 • FIGHTER SELECT'
        : 'STEP 1 OF 2 • FIGHTER SELECT';

  const renderAltSkinToggle = (fighter: FighterConfig): string => {
    const unlocked = getUnlockedAltSkinsForFighter(fighter.id, state.accountLevel);
    if (unlocked.length === 0) return '';
    const activeSkinId = state.selectedAltSkins[fighter.id] ?? null;
    const isAltActive = Boolean(activeSkinId && unlocked.some((u) => u.reward.skinId === activeSkinId));
    const altOptions = [
      `<button type="button" class="alt-skin-pill ${!isAltActive ? 'is-active' : ''}" data-alt-fighter="${fighter.id}" data-alt-skin="">DEFAULT</button>`,
      ...unlocked.map(
        (u) =>
          `<button type="button" class="alt-skin-pill ${activeSkinId === u.reward.skinId ? 'is-active' : ''}" data-alt-fighter="${fighter.id}" data-alt-skin="${u.reward.skinId}">${u.reward.label.toUpperCase()}</button>`
      ),
    ];
    return `<div class="alt-skin-toggle" role="group" aria-label="${fighter.name} Skin">${altOptions.join('')}</div>`;
  };

  container.innerHTML = `
    <section class="select-screen ${is2v2 ? 'is-2v2-select' : ''}" id="character-select-screen">
      <header class="arcade-header">
        <div class="brand-lockup">
          <div class="brand-badge">${stepLabel}</div>
          <h1 class="game-title">AVIV SHOWDOWN</h1>
        </div>

        <div class="header-controls">
          ${renderLevelBadgeHtml(state.accountLevel, { compact: true, showTierLabel: true, id: 'header-level-badge' })}
          <button type="button" id="open-progression-btn" class="arcade-btn arcade-btn-pass">★ PASS / CHALLENGES</button>
          ${
            online
              ? `
                ${
                  online.role === 'HOST'
                    ? `
                      <div class="mode-toggle" role="group" aria-label="Online Format">
                        <button type="button" id="online-fmt-1v1-btn" class="mode-btn ${!is2v2 ? 'is-active' : ''}">1V1</button>
                        <button type="button" id="online-fmt-2v2-btn" class="mode-btn ${is2v2 ? 'is-active' : ''}">2V2</button>
                      </div>
                    `
                    : ''
                }
                <button type="button" id="online-disconnect-btn" class="arcade-btn arcade-btn-ghost">DISCONNECT</button>
              `
              : `
                <div class="mode-toggle" role="group" aria-label="Match Mode">
                  <button type="button" id="mode-cpu-btn" class="mode-btn ${state.mode === 'CPU' ? 'is-active' : ''}">1P VS CPU</button>
                  <button type="button" id="mode-2p-btn" class="mode-btn ${state.mode === 'LOCAL_2P' ? 'is-active' : ''}">LOCAL 2P</button>
                  <button type="button" id="mode-2v2-btn" class="mode-btn ${state.mode === 'TEAM_2V2' ? 'is-active' : ''}">2V2</button>
                  <button type="button" id="mode-online-btn" class="mode-btn ${state.mode === 'ONLINE_1V1' || state.mode === 'ONLINE_2V2' ? 'is-active' : ''}">ONLINE</button>
                </div>
                <button type="button" id="open-campaign-btn" class="arcade-btn arcade-btn-campaign">🏆 CAMPAIGN</button>
                <button type="button" id="open-tutorial-btn" class="arcade-btn arcade-btn-secondary">🎓 PLAY TUTORIAL</button>
                <button type="button" id="open-quick-add-btn" class="arcade-btn arcade-btn-secondary">+ ADD FIGHTER</button>
              `
          }

          <div class="mode-toggle touch-mode-toggle" role="group" aria-label="Mobile Movement Control Style" title="Mobile left-hand movement style">
            <button type="button" id="move-mode-joystick-btn" class="mode-btn ${state.touchMoveMode === 'joystick' ? 'is-active' : ''}">JOYSTICK</button>
            <button type="button" id="move-mode-dpad-btn" class="mode-btn ${state.touchMoveMode === 'dpad' ? 'is-active' : ''}">D-PAD</button>
          </div>

          <button type="button" id="open-controls-btn" class="arcade-btn arcade-btn-ghost" aria-label="View Controls">
            🎮 CONTROLS
          </button>

          <button type="button" id="message-creator-btn" class="arcade-btn arcade-btn-ghost" aria-label="Message the Creator">
            ✉ MESSAGE CREATOR
          </button>

          <button type="button" id="select-mute-btn" class="arcade-btn arcade-btn-ghost" aria-label="Toggle Sound">
            ${state.muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
        </div>
      </header>

      <div class="select-stage">
        ${
          is2v2
            ? `
              <!-- TEAM A (BLUE) PANEL -->
              <article class="fighter-panel team-panel team-panel-a ${myTeamSlot === 0 || myTeamSlot === 1 ? 'is-focused' : ''} ${(online?.slotHuman ? teamAReady : online?.p1Ready) ? 'is-ready' : ''}" id="team-a-panel">
                <div class="panel-header">
                  <span class="slot-tag slot-tag-team-a">TEAM A • BLUE</span>
                  ${online && online.p1Level ? renderLevelBadgeHtml(online.p1Level, { compact: true, id: 'online-p1-level-badge' }) : ''}
                  <span class="slot-hint">${online ? ((online.slotHuman ? teamAReady : online.p1Ready) ? 'READY ✓' : 'TEAM A') : 'CLICK SLOT TO PICK'}</span>
                </div>
                <div class="team-slots-stack">
                  ${buildTeamSlotCard(0, p1, 'A', 'HUMAN', myTeamSlot === 0, false, online?.role, onlineSlotInfo(0))}
                  ${buildTeamSlotCard(1, a2, 'A', online ? (online.slotHuman?.[1] ? 'HUMAN' : 'CPU') : state.teamControls[1], myTeamSlot === 1, !isOnline, online?.role, onlineSlotInfo(1))}
                </div>
              </article>
            `
            : `
              <!-- P1 SHOWCASE -->
              <article class="fighter-panel fighter-panel-p1 ${mySlot === 0 ? 'is-focused' : ''} ${online?.p1Ready ? 'is-ready' : ''}" id="p1-panel">
                <div class="panel-header">
                  <span class="slot-tag slot-tag-p1">${online ? 'P1 • HOST' : 'PLAYER 1'}</span>
                  ${online && online.p1Level ? renderLevelBadgeHtml(online.p1Level, { compact: true, id: 'online-p1-level-badge' }) : ''}
                  <span class="slot-hint ${online?.p1Ready ? 'is-ready-text' : ''}" id="p1-status-hint">${p1SlotHint}</span>
                </div>
                <div class="panel-hero">
                  <div class="hero-portrait-frame hero-frame-p1">
                    <canvas id="p1-portrait-canvas" width="96" height="96" class="pixel-canvas hero-portrait"></canvas>
                  </div>
                  <div class="hero-identity">
                    <h2 class="fighter-name">${p1.name}</h2>
                    <p class="fighter-tagline">${p1.tagline}</p>
                    ${
                      state.activeTitle && (!online || online.role === 'HOST')
                        ? `<div class="player-title-badge" id="p1-title-badge">★ ${state.activeTitle}</div>`
                        : ''
                    }
                    ${renderAltSkinToggle(p1)}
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
                    <span class="special-dmg">${formatSpecialBadge(p1)}</span>
                  </div>
                  <div class="special-title">${p1.specialMove.name}</div>
                  <p class="special-desc">${p1.specialMove.description}</p>
                </div>
              </article>
            `
        }

        <!-- CENTER ROSTER GRID & NEXT STEP CTA -->
        <div class="roster-center">
          ${
            is2v2
              ? `
                <div class="slot-switcher slot-switcher-2v2">
                  <button type="button" id="pick-team-0" data-pick-team-slot="0" class="slot-switch-btn ${myTeamSlot === 0 ? 'is-team-a-active' : ''}" ${online && !(online.slotOwned ? online.slotOwned[0] : online.role === 'HOST') ? 'disabled' : ''}>P1</button>
                  <button type="button" id="pick-team-1" data-pick-team-slot="1" class="slot-switch-btn ${myTeamSlot === 1 ? 'is-team-a-active' : ''}" ${online && !(online.slotOwned ? online.slotOwned[1] : online.role === 'HOST') ? 'disabled' : ''}>A2</button>
                  <span class="vs-emblem">2v2</span>
                  <button type="button" id="pick-team-2" data-pick-team-slot="2" class="slot-switch-btn ${myTeamSlot === 2 ? 'is-team-b-active' : ''}" ${online && !(online.slotOwned ? online.slotOwned[2] : online.role === 'GUEST') ? 'disabled' : ''}>B1</button>
                  <button type="button" id="pick-team-3" data-pick-team-slot="3" class="slot-switch-btn ${myTeamSlot === 3 ? 'is-team-b-active' : ''}" ${online && !(online.slotOwned ? online.slotOwned[3] : false) ? 'disabled' : ''}>B2</button>
                </div>
              `
              : `
                <div class="slot-switcher">
                  <button
                    type="button"
                    id="pick-p1-tab"
                    class="slot-switch-btn ${mySlot === 0 ? 'is-p1-active' : ''}"
                    ${isOnline ? 'disabled' : ''}
                  >
                    ${online ? (online.role === 'HOST' ? 'YOU (P1)' : 'HOST (P1)') : 'SELECT P1'}
                  </button>
                  <span class="vs-emblem">VS</span>
                  <button
                    type="button"
                    id="pick-p2-tab"
                    class="slot-switch-btn ${mySlot === 1 ? 'is-p2-active' : ''}"
                    ${isOnline ? 'disabled' : ''}
                  >
                    ${online ? (online.role === 'GUEST' ? 'YOU (P2)' : 'GUEST (P2)') : `SELECT ${state.mode === 'CPU' ? 'CPU' : 'P2'}`}
                  </button>
                </div>
              `
          }

          <div class="roster-grid" id="roster-grid" role="list">
            ${state.roster
              .map((fighter) => {
                if (is2v2) {
                  const isA1 = fighter.id === p1.id;
                  const isA2 = fighter.id === a2.id;
                  const isB1 = fighter.id === p2.id;
                  const isB2 = fighter.id === b2.id;
                  const badges = [
                    isA1 ? '<span class="card-badge badge-team-a">P1</span>' : '',
                    isA2 ? '<span class="card-badge badge-team-a">A2</span>' : '',
                    isB1 ? '<span class="card-badge badge-team-b">B1</span>' : '',
                    isB2 ? '<span class="card-badge badge-team-b">B2</span>' : '',
                  ].join('');
                  const delBtn =
                    fighter.isCustom && !isOnline
                      ? `<button type="button" class="card-delete-btn" data-delete-id="${fighter.id}" title="Remove custom fighter" aria-label="Remove ${fighter.name}">✕</button>`
                      : '';
                  return `
                    <div class="roster-card-wrap" role="listitem">
                      <button
                        type="button"
                        class="roster-card ${isA1 || isA2 ? 'is-team-a' : ''} ${isB1 || isB2 ? 'is-team-b' : ''}"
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
                }
                const isP1 = fighter.id === p1.id;
                const isP2 = fighter.id === p2.id;
                const badges = [
                  isP1 ? '<span class="card-badge badge-p1">P1</span>' : '',
                  isP2 ? `<span class="card-badge badge-p2">${state.mode === 'CPU' ? 'CPU' : 'P2'}</span>` : '',
                ].join('');
                const delBtn =
                  fighter.isCustom && !isOnline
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
            ${
              online
                ? online.role === 'HOST'
                  ? `
                    <button type="button" id="online-ready-btn" class="arcade-btn ${myReady ? 'arcade-btn-secondary' : 'arcade-btn-ghost'}">
                      ${myReady ? 'READY ✓' : 'READY UP'}
                    </button>
                    <button
                      type="button"
                      id="next-stage-btn"
                      class="arcade-btn arcade-btn-primary start-fight-btn"
                      ${bothReady ? '' : 'disabled'}
                    >
                      ${bothReady ? 'SELECT STAGE ▶' : myReady ? 'WAITING FOR PLAYERS...' : 'READY UP TO CONTINUE'}
                    </button>
                  `
                  : `
                    <button type="button" id="online-ready-btn" class="arcade-btn ${myReady ? 'arcade-btn-secondary' : 'arcade-btn-primary'} start-fight-btn" style="grid-column: 1 / -1;">
                      ${myReady ? 'READY ✓ — WAITING FOR HOST...' : 'LOCK IN & READY UP ✓'}
                    </button>
                  `
                : `
                  <button type="button" id="randomize-btn" class="arcade-btn arcade-btn-ghost">RANDOM</button>
                  <button type="button" id="next-stage-btn" class="arcade-btn arcade-btn-primary start-fight-btn">
                    SELECT STAGE ▶
                  </button>
                `
            }
          </div>
        </div>

        ${
          is2v2
            ? `
              <!-- TEAM B (RED) PANEL -->
              <article class="fighter-panel team-panel team-panel-b ${myTeamSlot === 2 || myTeamSlot === 3 ? 'is-focused' : ''} ${(online?.slotHuman ? teamBReady : online?.p2Ready) ? 'is-ready' : ''}" id="team-b-panel">
                <div class="panel-header">
                  <span class="slot-tag slot-tag-team-b">TEAM B • RED</span>
                  ${online && online.p2Level ? renderLevelBadgeHtml(online.p2Level, { compact: true, id: 'online-p2-level-badge' }) : ''}
                  <span class="slot-hint">${online ? ((online.slotHuman ? teamBReady : online.p2Ready) ? 'READY ✓' : 'TEAM B') : 'CLICK SLOT TO PICK'}</span>
                </div>
                <div class="team-slots-stack">
                  ${buildTeamSlotCard(2, p2, 'B', online ? (online.slotHuman ? (online.slotHuman[2] ? 'HUMAN' : 'CPU') : 'HUMAN') : state.teamControls[2], myTeamSlot === 2, !isOnline, online?.role, onlineSlotInfo(2))}
                  ${buildTeamSlotCard(3, b2, 'B', online ? (online.slotHuman?.[3] ? 'HUMAN' : 'CPU') : state.teamControls[3], myTeamSlot === 3, !isOnline, online?.role, onlineSlotInfo(3))}
                </div>
              </article>
            `
            : `
              <!-- P2 / CPU SHOWCASE -->
              <article class="fighter-panel fighter-panel-p2 ${mySlot === 1 ? 'is-focused' : ''} ${online?.p2Ready ? 'is-ready' : ''}" id="p2-panel">
                <div class="panel-header">
                  <span class="slot-tag slot-tag-p2">${
                    online ? 'P2 • GUEST' : state.mode === 'CPU' ? 'CPU OPPONENT' : 'PLAYER 2'
                  }</span>
                  ${online && online.p2Level ? renderLevelBadgeHtml(online.p2Level, { compact: true, id: 'online-p2-level-badge' }) : ''}
                  <span class="slot-hint ${online?.p2Ready ? 'is-ready-text' : ''}" id="p2-status-hint">${p2SlotHint}</span>
                </div>
                <div class="panel-hero">
                  <div class="hero-portrait-frame hero-frame-p2">
                    <canvas id="p2-portrait-canvas" width="96" height="96" class="pixel-canvas hero-portrait"></canvas>
                  </div>
                  <div class="hero-identity">
                    <h2 class="fighter-name">${p2.name}</h2>
                    <p class="fighter-tagline">${p2.tagline}</p>
                    ${renderAltSkinToggle(p2)}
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
                    <span class="special-dmg">${formatSpecialBadge(p2)}</span>
                  </div>
                  <div class="special-title">${p2.specialMove.name}</div>
                  <p class="special-desc">${p2.specialMove.description}</p>
                </div>
              </article>
            `
        }
      </div>

      <!-- HOUSE RULES BAR -->
      <section class="house-rules-block" id="house-rules-bar" aria-label="House Rules Modifiers">
        <div class="setup-heading-row">
          <div class="setup-heading-left">
            <span class="setup-label">HOUSE RULES ${online?.role === 'GUEST' ? '(HOST CONTROLS)' : ''}</span>
            <span class="setup-hint">${activeRuleCount > 0 ? `${activeRuleCount} ACTIVE` : 'STANDARD RULES'}</span>
          </div>
        </div>
        <div class="house-rules-grid house-rules-wide">
          ${HOUSE_RULE_ITEMS.map((item) => {
            const on = state.houseRules[item.key];
            const disabledAttr = online?.role === 'GUEST' ? 'disabled' : '';
            return `
              <button
                type="button"
                id="rule-toggle-${item.key}"
                data-rule-key="${item.key}"
                class="rule-chip ${on ? 'is-on' : ''}"
                aria-pressed="${on}"
                title="${item.desc}"
                ${disabledAttr}
              >
                <span class="rule-dot"></span>
                <span class="rule-name">${item.label}</span>
                <span class="rule-desc">${item.desc}</span>
              </button>
            `;
          }).join('')}
        </div>
      </section>

      <footer class="select-footer-legend">
        <span><strong>P1:</strong> WASD Move/Jump/Drop • 2×A/D Dash • F Combo • G Kick • F+G Throw • H Block/Parry • Space Special</span>
        <span class="legend-sep">|</span>
        <span><strong>MOBILE:</strong> ${state.touchMoveMode === 'joystick' ? 'Joystick (2× Flick ↔ = Dash)' : 'D-Pad (2× ◀/▶ = Dash)'} • Large Arc Attack Pad</span>
      </footer>
    </section>
  `;

  if (is2v2) {
    for (let s = 0; s < 4; s++) {
      const c = container.querySelector(`#team-portrait-${s}`) as HTMLCanvasElement | null;
      if (c) renderPortraitIntoCanvas(c, teamFighters[s], state.sprites);
    }
  } else {
    const p1Canvas = container.querySelector('#p1-portrait-canvas') as HTMLCanvasElement | null;
    const p2Canvas = container.querySelector('#p2-portrait-canvas') as HTMLCanvasElement | null;
    if (p1Canvas) renderPortraitIntoCanvas(p1Canvas, p1, state.sprites);
    if (p2Canvas) renderPortraitIntoCanvas(p2Canvas, p2, state.sprites);
  }

  container.querySelectorAll<HTMLCanvasElement>('canvas[data-portrait-id]').forEach((canvas) => {
    const id = canvas.dataset.portraitId;
    const fighter = state.roster.find((f) => f.id === id);
    if (fighter) {
      renderPortraitIntoCanvas(canvas, fighter, state.sprites);
    }
  });

  container.querySelector('#mode-cpu-btn')?.addEventListener('click', () => cb.onChangeMode('CPU'));
  container.querySelector('#mode-2p-btn')?.addEventListener('click', () => cb.onChangeMode('LOCAL_2P'));
  container.querySelector('#mode-2v2-btn')?.addEventListener('click', () => cb.onChangeMode('TEAM_2V2'));
  container.querySelector('#mode-online-btn')?.addEventListener('click', () => cb.onChangeMode('ONLINE_1V1'));
  container.querySelector('#online-fmt-1v1-btn')?.addEventListener('click', () => cb.onToggleOnlineFormat?.('1v1'));
  container.querySelector('#online-fmt-2v2-btn')?.addEventListener('click', () => cb.onToggleOnlineFormat?.('2v2'));
  container.querySelector('#open-progression-btn')?.addEventListener('click', cb.onOpenProgression);
  container.querySelector('#open-campaign-btn')?.addEventListener('click', cb.onOpenCampaign);
  container.querySelector('#open-tutorial-btn')?.addEventListener('click', cb.onOpenTutorial);

  container.querySelectorAll<HTMLButtonElement>('button[data-alt-fighter]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const fighterId = btn.dataset.altFighter;
      const skinId = btn.dataset.altSkin || null;
      if (fighterId) cb.onSelectAltSkin(fighterId, skinId);
    });
  });
  container.querySelector('#move-mode-joystick-btn')?.addEventListener('click', () => cb.onChangeTouchMoveMode('joystick'));
  container.querySelector('#move-mode-dpad-btn')?.addEventListener('click', () => cb.onChangeTouchMoveMode('dpad'));
  container.querySelector('#open-quick-add-btn')?.addEventListener('click', cb.onOpenQuickAdd);
  container.querySelector('#open-controls-btn')?.addEventListener('click', cb.onOpenControls);
  container.querySelector('#message-creator-btn')?.addEventListener('click', cb.onMessageCreator);
  container.querySelector('#select-mute-btn')?.addEventListener('click', cb.onToggleMute);
  container.querySelector('#randomize-btn')?.addEventListener('click', cb.onRandomize);
  container.querySelector('#next-stage-btn')?.addEventListener('click', cb.onProceedToStageSelect);
  container.querySelector('#online-ready-btn')?.addEventListener('click', () => cb.onToggleOnlineReady?.());
  container.querySelector('#online-disconnect-btn')?.addEventListener('click', () => cb.onDisconnectOnline?.());

  if (is2v2) {
    container.querySelectorAll<HTMLElement>('[data-team-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        const slot = Number(el.dataset.teamSlot) as 0 | 1 | 2 | 3;
        if (online) {
          if (online.slotOwned) {
            if (online.slotOwned[slot]) cb.onSwitchTeamSlot(slot);
            return;
          }
          if (online.role === 'HOST' && (slot === 0 || slot === 1)) cb.onSwitchTeamSlot(slot);
          if (online.role === 'GUEST' && slot === 2) cb.onSwitchTeamSlot(2);
          return;
        }
        cb.onSwitchTeamSlot(slot);
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-pick-team-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.pickTeamSlot) as 0 | 1 | 2 | 3;
        cb.onSwitchTeamSlot(slot);
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-toggle-ctrl]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const slot = Number(btn.dataset.toggleCtrl) as 1 | 2 | 3;
        cb.onToggleTeamSlotControl(slot);
      });
    });
  } else if (!isOnline) {
    container.querySelector('#pick-p1-tab')?.addEventListener('click', () => cb.onSwitchActiveSlot(0));
    container.querySelector('#pick-p2-tab')?.addEventListener('click', () => cb.onSwitchActiveSlot(1));
    container.querySelector('#p1-panel')?.addEventListener('click', () => cb.onSwitchActiveSlot(0));
    container.querySelector('#p2-panel')?.addEventListener('click', () => cb.onSwitchActiveSlot(1));
  }

  container.querySelectorAll<HTMLButtonElement>('button[data-fighter-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.fighterId;
      if (!id) return;
      if (is2v2) {
        cb.onSelectTeamFighter(myTeamSlot, id);
      } else {
        cb.onSelectFighter(mySlot, id);
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('button[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.deleteId;
      if (id) cb.onDeleteCustom(id);
    });
  });

  if (online?.role !== 'GUEST') {
    container.querySelectorAll<HTMLButtonElement>('button[data-rule-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.ruleKey as keyof HouseRules | undefined;
        if (key) cb.onToggleHouseRule(key);
      });
    });
  }
}
