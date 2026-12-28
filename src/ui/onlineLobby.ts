import type { PeerConnectionState } from '../net/peerSession';
import { sanitizeRoomCode } from '../net/protocol';
import { renderLevelBadgeHtml } from '../progression/badges';

export interface OnlineLobbyViewState {
  connectionState: PeerConnectionState;
  roomCode: string;
  joinCodeDraft: string;
  statusMessage: string;
  errorMessage: string | null;
  muted: boolean;
  localLevel: number;
}

export interface OnlineLobbyCallbacks {
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onJoinCodeInput: (code: string) => void;
  onCancelWait: () => void;
  onReturnToMenu: () => void;
  onToggleMute: () => void;
}

export function renderOnlineLobby(
  container: HTMLElement,
  state: OnlineLobbyViewState,
  cb: OnlineLobbyCallbacks
): void {
  const isHosting =
    state.connectionState === 'CREATING' || state.connectionState === 'WAITING';
  const isJoining = state.connectionState === 'CONNECTING';

  container.innerHTML = `
    <section class="online-lobby-screen" id="online-lobby-screen">
      <header class="arcade-header">
        <div class="brand-lockup">
          <div class="brand-badge">ONLINE 1V1 • WORKS ON MOBILE 4G/5G &amp; WI-FI</div>
          <h1 class="game-title">ONLINE 1V1 LOBBY</h1>
        </div>
        <div class="header-controls">
          ${renderLevelBadgeHtml(state.localLevel, { compact: true, showTierLabel: true, id: 'online-lobby-level-badge' })}
          <button type="button" id="lobby-back-btn" class="arcade-btn arcade-btn-ghost">◀ RETURN TO MENU</button>
          <button type="button" id="lobby-mute-btn" class="arcade-btn arcade-btn-ghost">
            ${state.muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
        </div>
      </header>

      ${
        state.errorMessage
          ? `
            <div class="online-alert online-alert-error" id="online-error-banner" role="alert">
              <div class="online-alert-title">CONNECTION NOTICE</div>
              <p class="online-alert-text">${state.errorMessage}</p>
              <button type="button" id="lobby-error-menu-btn" class="arcade-btn arcade-btn-ghost compact-btn">RETURN TO MENU</button>
            </div>
          `
          : ''
      }

      <div class="online-cards-grid">
        <!-- CREATE ROOM (HOST — P1) -->
        <article class="online-card online-card-host">
          <div class="online-card-badge badge-host">PLAYER 1 • HOST</div>
          <h2 class="online-card-title">CREATE ROOM</h2>
          <p class="online-card-desc">
            Start a private lobby (1v1, or 2v2 with up to 4 players), share the 5-character code with friends, and pick the stage &amp; house rules.
          </p>

          ${
            isHosting && state.roomCode
              ? `
                <div class="room-code-box" id="host-room-code-box">
                  <span class="room-code-label">ROOM CODE</span>
                  <div class="room-code-value" id="host-room-code">${state.roomCode}</div>
                  <div class="room-code-actions">
                    <button type="button" id="copy-room-code-btn" class="arcade-btn arcade-btn-secondary">COPY CODE</button>
                    <button type="button" id="cancel-host-btn" class="arcade-btn arcade-btn-ghost">CANCEL</button>
                  </div>
                  <div class="room-status-pill is-pulsing" id="host-wait-status">
                    ${state.statusMessage || 'Waiting for opponent...'}
                  </div>
                </div>
              `
              : `
                <button
                  type="button"
                  id="create-room-btn"
                  class="arcade-btn arcade-btn-primary online-cta-btn"
                  ${isJoining ? 'disabled' : ''}
                >
                  CREATE ROOM
                </button>
              `
          }
        </article>

        <!-- JOIN ROOM (GUEST — P2) -->
        <article class="online-card online-card-guest">
          <div class="online-card-badge badge-guest">GUEST • P2–P4</div>
          <h2 class="online-card-title">JOIN ROOM</h2>
          <p class="online-card-desc">
            Enter your friend's 5-character room code to connect directly over WebRTC DataChannels.
          </p>

          <form class="join-room-form" id="join-room-form">
            <label for="join-code-input" class="room-code-label">ENTER 5-CHAR CODE</label>
            <input
              type="text"
              id="join-code-input"
              class="room-code-input"
              maxlength="5"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              placeholder="A7K4M"
              value="${state.joinCodeDraft}"
              ${isJoining ? 'disabled' : ''}
            />
            <button
              type="submit"
              id="connect-room-btn"
              class="arcade-btn arcade-btn-secondary online-cta-btn"
              ${isJoining || isHosting ? 'disabled' : ''}
            >
              ${isJoining ? 'CONNECTING...' : 'CONNECT'}
            </button>
          </form>

          ${
            isJoining
              ? `<div class="room-status-pill is-pulsing" id="guest-connect-status">${state.statusMessage || 'Connecting...'}</div>`
              : ''
          }
        </article>
      </div>

      <footer class="online-lobby-note">
        Low-latency WebSocket room relay over HTTPS/WSS (with automatic PeerJS WebRTC fallback) — works seamlessly across mobile 4G/5G and Wi-Fi.
      </footer>
    </section>
  `;

  container.querySelector('#lobby-back-btn')?.addEventListener('click', cb.onReturnToMenu);
  container.querySelector('#lobby-error-menu-btn')?.addEventListener('click', cb.onReturnToMenu);
  container.querySelector('#lobby-mute-btn')?.addEventListener('click', cb.onToggleMute);
  container.querySelector('#create-room-btn')?.addEventListener('click', cb.onCreateRoom);
  container.querySelector('#cancel-host-btn')?.addEventListener('click', cb.onCancelWait);

  const copyBtn = container.querySelector('#copy-room-code-btn') as HTMLButtonElement | null;
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode);
      copyBtn.textContent = 'COPIED!';
      window.setTimeout(() => {
        copyBtn.textContent = 'COPY CODE';
      }, 1600);
    } catch {
      copyBtn.textContent = state.roomCode;
    }
  });

  const codeInput = container.querySelector('#join-code-input') as HTMLInputElement | null;
  codeInput?.addEventListener('input', () => {
    const clean = sanitizeRoomCode(codeInput.value);
    if (codeInput.value !== clean) {
      codeInput.value = clean;
    }
    cb.onJoinCodeInput(clean);
  });

  const joinForm = container.querySelector('#join-room-form') as HTMLFormElement | null;
  joinForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const clean = sanitizeRoomCode(codeInput?.value ?? state.joinCodeDraft);
    cb.onJoinRoom(clean);
  });
}
