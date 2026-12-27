import type { GamepadManager } from '../input/gamepad';

export interface ControlsModalOptions {
  gamepads: GamepadManager;
  onClose?: () => void;
}

/**
 * Opens a retro arcade Controls modal showing all PC Keyboard (P1 & P2),
 * PS5 DualSense / Gamepad, and Mobile Touch controls, plus a live Gamepad Tester
 * to verify controller detection and button mappings in real time.
 */
export function openControlsModal(opts: ControlsModalOptions): { element: HTMLDivElement; close: () => void } {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop controls-modal-backdrop';
  backdrop.id = 'controls-modal';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Controls Guide');

  backdrop.innerHTML = `
    <div class="modal-card controls-modal-card">
      <div class="modal-header">
        <h2>CONTROLS &amp; CONTROLLER TESTER</h2>
        <button type="button" id="controls-modal-close-btn" class="icon-btn" aria-label="Close Controls">✕</button>
      </div>

      <div class="modal-body controls-modal-body">
        <!-- LIVE CONTROLLER STATUS & TESTER -->
        <section class="controls-tester-box" id="controls-tester-box" aria-live="polite">
          <div class="controls-tester-header">
            <span class="controls-section-badge badge-pad">LIVE CONTROLLER TESTER</span>
            <span class="controls-pad-status" id="ctrl-pad-status">Checking controllers...</span>
          </div>
          <div class="controls-pad-meta" id="ctrl-pad-meta">
            Press any button on your DualSense / controller to wake it in Chrome.
          </div>
          <div class="controls-live-pills" id="ctrl-live-pills">
            <span class="live-pill" data-act="left">◀ LEFT</span>
            <span class="live-pill" data-act="right">▶ RIGHT</span>
            <span class="live-pill" data-act="up">▲ UP</span>
            <span class="live-pill" data-act="down">▼ DOWN</span>
            <span class="live-pill" data-act="a">× JUMP</span>
            <span class="live-pill" data-act="x">□ LIGHT</span>
            <span class="live-pill" data-act="y">△ HEAVY</span>
            <span class="live-pill" data-act="b">○ SPECIAL</span>
            <span class="live-pill" data-act="lb">L1 BLOCK</span>
            <span class="live-pill" data-act="lt">L2 BLOCK</span>
            <span class="live-pill" data-act="rb">R1 GRAB</span>
            <span class="live-pill" data-act="rt">R2 DASH</span>
            <span class="live-pill" data-act="start">OPTIONS</span>
          </div>
          <div class="controls-raw-readout" id="ctrl-raw-readout">
            Buttons: none • Axes: —
          </div>
        </section>

        <!-- ALL CONTROLS GRID -->
        <div class="controls-sheets-grid">
          <!-- PS5 DUALSENSE / CONTROLLER -->
          <section class="controls-sheet">
            <h3 class="controls-sheet-title title-pad">🎮 PS5 DUALSENSE / CONTROLLER</h3>
            <table class="controls-table">
              <tbody>
                <tr><td>Move</td><td><kbd>Left Stick</kbd> / <kbd>D-Pad</kbd></td></tr>
                <tr><td>Jump</td><td><kbd>↑</kbd> or <kbd>Cross ×</kbd></td></tr>
                <tr><td>Drop Platform</td><td><kbd>↓</kbd></td></tr>
                <tr><td>Light / Combo</td><td><kbd>Square □</kbd> (3-hit)</td></tr>
                <tr><td>Heavy Attack</td><td><kbd>Triangle △</kbd></td></tr>
                <tr><td>Special Move</td><td><kbd>Circle ○</kbd></td></tr>
                <tr><td>Block / Parry</td><td><kbd>L1</kbd> / <kbd>L2</kbd> / <kbd>↓</kbd></td></tr>
                <tr><td>Grab / Throw</td><td><kbd>R1</kbd></td></tr>
                <tr><td>Dodge Dash</td><td><kbd>R2</kbd> or <kbd>2× ←/→</kbd></td></tr>
                <tr><td>Pause / Skip</td><td><kbd>Options</kbd></td></tr>
                <tr><td>Menus</td><td><kbd>D-Pad</kbd> Move • <kbd>×</kbd> OK • <kbd>○</kbd> Back</td></tr>
              </tbody>
            </table>
            <p class="controls-tip">
              Windows 10 Chrome: USB and Bluetooth raw DualSense layouts are both auto-detected. If Steam or DS4Windows is open, close it if inputs double or conflict.
            </p>
          </section>

          <!-- PC KEYBOARD -->
          <section class="controls-sheet">
            <h3 class="controls-sheet-title title-kb">⌨ PC KEYBOARD</h3>
            <table class="controls-table controls-table-kb">
              <thead>
                <tr><th>Action</th><th>P1</th><th>P2</th></tr>
              </thead>
              <tbody>
                <tr><td>Move / Jump / Drop</td><td><kbd>W A S D</kbd></td><td><kbd>↑ ← ↓ →</kbd></td></tr>
                <tr><td>Dodge Dash</td><td><kbd>2× A/D</kbd></td><td><kbd>2× ←/→</kbd></td></tr>
                <tr><td>Light / 3-Hit Combo</td><td><kbd>F</kbd></td><td><kbd>J</kbd></td></tr>
                <tr><td>Heavy / Air Attack</td><td><kbd>G</kbd></td><td><kbd>K</kbd></td></tr>
                <tr><td>Guard-Break Throw</td><td><kbd>F + G</kbd></td><td><kbd>J + K</kbd></td></tr>
                <tr><td>Block / Parry</td><td><kbd>H</kbd> / <kbd>S</kbd></td><td><kbd>L</kbd> / <kbd>↓</kbd></td></tr>
                <tr><td>Special Move</td><td><kbd>Space</kbd></td><td><kbd>Enter</kbd></td></tr>
                <tr><td>Pause / Skip Intro</td><td colspan="2"><kbd>Esc</kbd> (or tap/click canvas)</td></tr>
              </tbody>
            </table>
            <p class="controls-tip">
              Specials bypass normal blocking — time your Block press to <strong>PARRY</strong> them!
            </p>
          </section>

          <!-- MOBILE TOUCH -->
          <section class="controls-sheet controls-sheet-wide">
            <h3 class="controls-sheet-title title-touch">📱 MOBILE TOUCH CONTROLS</h3>
            <div class="controls-mobile-grid">
              <div><strong>Move:</strong> Switch between <kbd>JOYSTICK</kbd> and <kbd>D-PAD</kbd> in the header or Pause menu.</div>
              <div><strong>Dash:</strong> Double-flick Joystick <kbd>↔</kbd> or double-tap D-Pad <kbd>◀/▶</kbd>.</div>
              <div><strong>Drop Platform:</strong> Pull/tap <kbd>▼</kbd> Down (or double-tap <kbd>BLOCK</kbd>).</div>
              <div><strong>Grab / Throw:</strong> Always-visible <kbd>GRAB</kbd> button (or double-tap <kbd>HEAVY</kbd>).</div>
            </div>
          </section>
        </div>
      </div>

      <div class="modal-footer controls-modal-footer">
        <button type="button" id="controls-modal-done-btn" class="arcade-btn arcade-btn-primary">CLOSE</button>
      </div>
    </div>
  `;

  const statusEl = backdrop.querySelector('#ctrl-pad-status') as HTMLElement;
  const metaEl = backdrop.querySelector('#ctrl-pad-meta') as HTMLElement;
  const rawEl = backdrop.querySelector('#ctrl-raw-readout') as HTMLElement;
  const pills = Array.from(backdrop.querySelectorAll<HTMLElement>('.live-pill[data-act]'));

  let rafId: number | null = null;
  let closed = false;

  const updateTester = () => {
    if (closed) return;
    rafId = window.requestAnimationFrame(updateTester);
    const pads = opts.gamepads.getDebugInfo();
    if (pads.length === 0) {
      statusEl.textContent = 'NO CONTROLLER DETECTED';
      statusEl.classList.remove('is-connected');
      metaEl.textContent =
        'Plug in DualSense via USB or Bluetooth, click inside the game, and press any button once. If Chrome still shows 0 pads on Windows 10, close Steam / DS4Windows or try a data-capable USB-C cable (charge-only cables will not send input).';
      rawEl.textContent = 'Buttons: none • Axes: —';
      for (const pill of pills) pill.classList.remove('is-on');
      return;
    }

    const p = pads[0];
    const layoutText = p.layout === 'dualsense-raw' ? 'DUALSENSE RAW (WIN/BT)' : 'STANDARD';
    statusEl.textContent =
      pads.length > 1 ? `CONNECTED (${pads.length} PADS)` : `CONNECTED (SLOT #${p.index})`;
    statusEl.classList.add('is-connected');
    metaEl.textContent = pads
      .map(
        (gp) =>
          `[#${gp.index}] ${gp.id} • mapping: ${gp.mapping} • profile: ${
            gp.layout === 'dualsense-raw' ? 'DUALSENSE RAW' : 'STANDARD'
          }`
      )
      .join(' | ');
    rawEl.textContent = `Active [#${p.index}] ${layoutText} • Buttons: ${
      p.pressedButtons.length ? p.pressedButtons.join(', ') : 'none'
    } • Axes: [${p.axes.join(', ')}]`;

    const m = p.mapped;
    for (const pill of pills) {
      const act = pill.dataset.act as keyof typeof m | undefined;
      pill.classList.toggle('is-on', Boolean(act && m[act]));
    }
  };

  const close = () => {
    if (closed) return;
    closed = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    opts.onClose?.();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  backdrop.querySelector('#controls-modal-close-btn')?.addEventListener('click', close);
  backdrop.querySelector('#controls-modal-done-btn')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  window.addEventListener('keydown', onKeyDown, true);

  rafId = window.requestAnimationFrame(updateTester);
  return { element: backdrop, close };
}
