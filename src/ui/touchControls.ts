import type { InputManager, VirtualAction } from '../input/inputManager';

export type TouchMoveMode = 'joystick' | 'dpad';

const TOUCH_MOVE_MODE_KEY = 'aviv_showdown_touch_move_mode';
const DOUBLE_FLICK_WINDOW_MS = 460;
const JOYSTICK_DEADZONE = 0.22;
const JOYSTICK_JUMP_THRESHOLD = -0.46;
const JOYSTICK_DOWN_THRESHOLD = 0.52;
const JOYSTICK_FLICK_THRESHOLD = 0.36;
const JOYSTICK_FLICK_RESET = 0.30;

export function getSavedTouchMoveMode(): TouchMoveMode {
  try {
    const raw = window.localStorage.getItem(TOUCH_MOVE_MODE_KEY);
    if (raw === 'dpad' || raw === 'joystick') return raw;
  } catch {
    // Ignore storage restriction
  }
  return 'joystick';
}

export function saveTouchMoveMode(mode: TouchMoveMode): void {
  try {
    window.localStorage.setItem(TOUCH_MOVE_MODE_KEY, mode);
  } catch {
    // Ignore storage restriction
  }
}

/**
 * Upgraded Multi-Touch Virtual Arcade Controls built with independent Pointer Events:
 * - Left cluster switches cleanly between:
 *   1. Virtual Joystick (smooth thumbstick with tuned deadzone, Up=Jump, Down=Drop, double-flick=Dash)
 *   2. 4-Way D-Pad (Up/Left/Right/Down, double-tap Left/Right=Dash)
 * - Right cluster features large ergonomic arc action buttons (64-72px thumb hit targets):
 *   Special, Kick, Block/Parry, Punch, plus a contextual Grab pill when in throw range.
 * - Strictly enforces `touch-action: none` and prevents double-tap/pinch zoom or scrolling.
 */
export class TouchControls {
  public readonly element: HTMLDivElement;
  private readonly input: InputManager;
  private readonly grabButton: HTMLButtonElement;
  private readonly joystickZone: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;
  private readonly dpadZone: HTMLDivElement;
  private readonly onFirstInteraction: () => void;

  private moveMode: TouchMoveMode;
  private readonly pointerToAction = new Map<number, { action: VirtualAction; btn: HTMLButtonElement }>();
  private readonly actionPointerCounts: Record<VirtualAction, number> = {
    left: 0,
    right: 0,
    down: 0,
    jump: 0,
    light: 0,
    heavy: 0,
    block: 0,
    special: 0,
    dash: 0,
    grab: 0,
  };

  // Virtual Joystick independent pointer state & double-flick Dash detector
  private stickPointerId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickMaxRadius = 42;
  private stickJumpActive = false;
  private stickFlickZone: -1 | 0 | 1 = 0;
  private lastStickFlickDir: -1 | 0 | 1 = 0;
  private lastStickFlickMs = 0;

  // D-Pad double-tap Left/Right Dash timers
  private lastDpadTapDir: -1 | 0 | 1 = 0;
  private lastDpadTapMs = 0;

  constructor(
    input: InputManager,
    onFirstInteraction: () => void,
    initialMoveMode: TouchMoveMode = getSavedTouchMoveMode()
  ) {
    this.input = input;
    this.onFirstInteraction = onFirstInteraction;
    this.moveMode = initialMoveMode;

    this.element = document.createElement('div');
    this.element.className = 'touch-controls';
    this.element.id = 'touch-controls-overlay';
    this.element.setAttribute('aria-label', 'Touch Arcade Controls');

    // Block pinch-zoom and double-tap zoom on the overlay container
    const prevent = (e: Event) => e.preventDefault();
    this.element.addEventListener('dblclick', prevent, { passive: false });
    this.element.addEventListener('gesturestart', prevent, { passive: false });
    this.element.addEventListener('gesturechange', prevent, { passive: false });
    this.element.addEventListener('gestureend', prevent, { passive: false });

    // === LEFT CLUSTER: VIRTUAL JOYSTICK OR 4-WAY D-PAD ===
    const leftCluster = document.createElement('div');
    leftCluster.className = 'touch-cluster touch-cluster-left';

    // 1. Virtual Joystick pad
    this.joystickZone = document.createElement('div');
    this.joystickZone.className = 'touch-joystick-base';
    this.joystickZone.id = 'touch-joystick';
    this.joystickZone.setAttribute('aria-label', 'Virtual Movement Joystick');
    this.joystickZone.innerHTML = `
      <span class="stick-cue stick-cue-up" aria-hidden="true">▲</span>
      <span class="stick-cue stick-cue-left" aria-hidden="true">◀</span>
      <span class="stick-cue stick-cue-right" aria-hidden="true">▶</span>
      <span class="stick-cue stick-cue-down" aria-hidden="true">▼</span>
      <span class="stick-dash-hint" aria-hidden="true">2×↔ DASH</span>
    `;
    this.joystickKnob = document.createElement('div');
    this.joystickKnob.className = 'touch-joystick-knob';
    this.joystickKnob.id = 'touch-joystick-knob';
    this.joystickZone.appendChild(this.joystickKnob);
    this.bindJoystickEvents();

    // 2. Crisp 4-Way D-Pad (Up / Left / Right / Down; double-tap Left/Right = Dash)
    this.dpadZone = document.createElement('div');
    this.dpadZone.className = 'touch-dpad-cross';
    this.dpadZone.id = 'touch-dpad';
    this.dpadZone.setAttribute('aria-label', 'Virtual Directional Pad');

    const dpadTopRow = document.createElement('div');
    dpadTopRow.className = 'touch-dpad-center-row';
    dpadTopRow.appendChild(this.createButton('jump', '▲', 'JUMP', 'touch-btn touch-btn-dir touch-btn-up'));

    const dpadMidRow = document.createElement('div');
    dpadMidRow.className = 'touch-dpad-mid-row';
    dpadMidRow.appendChild(this.createButton('left', '◀', 'LEFT', 'touch-btn touch-btn-dir'));
    dpadMidRow.appendChild(this.createButton('right', '▶', 'RIGHT', 'touch-btn touch-btn-dir'));

    const dpadBotRow = document.createElement('div');
    dpadBotRow.className = 'touch-dpad-center-row';
    dpadBotRow.appendChild(this.createButton('down', '▼', 'DROP', 'touch-btn touch-btn-dir touch-btn-down'));

    this.dpadZone.appendChild(dpadTopRow);
    this.dpadZone.appendChild(dpadMidRow);
    this.dpadZone.appendChild(dpadBotRow);

    const leftRow = document.createElement('div');
    leftRow.className = 'touch-left-row';
    leftRow.appendChild(this.joystickZone);
    leftRow.appendChild(this.dpadZone);

    const auxJumpBtn = this.createButton(
      'jump',
      '▲',
      'JUMP',
      'touch-btn touch-btn-jump-aux',
      'touch-btn-jump-aux'
    );
    leftRow.appendChild(auxJumpBtn);
    leftCluster.appendChild(leftRow);

    // === RIGHT CLUSTER: ENLARGED ERGONOMIC ARC ACTION BUTTONS ===
    const rightCluster = document.createElement('div');
    rightCluster.className = 'touch-cluster touch-cluster-right';

    const grabRow = document.createElement('div');
    grabRow.className = 'touch-grab-row';
    grabRow.appendChild(
      this.createButton('dash', '»', 'DASH', 'touch-btn touch-btn-dash')
    );
    this.grabButton = this.createButton('grab', '⚡', 'GRAB', 'touch-btn touch-btn-grab');
    this.grabButton.insertAdjacentHTML(
      'beforeend',
      `<svg class="grab-cd-ring" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <rect class="grab-cd-track" x="2" y="2" width="96" height="36" rx="10" ry="10" pathLength="100"></rect>
        <rect class="grab-cd-sweep" x="2" y="2" width="96" height="36" rx="10" ry="10" pathLength="100"></rect>
      </svg>`
    );
    grabRow.appendChild(this.grabButton);

    const arcGrid = document.createElement('div');
    arcGrid.className = 'touch-action-arc';

    const topArc = document.createElement('div');
    topArc.className = 'touch-arc-row touch-arc-top';
    topArc.appendChild(
      this.createButton('special', '★', 'SPECIAL', 'touch-btn touch-action-btn touch-btn-special')
    );
    topArc.appendChild(
      this.createButton('heavy', 'K', 'KICK', 'touch-btn touch-action-btn touch-btn-heavy')
    );

    const bottomArc = document.createElement('div');
    bottomArc.className = 'touch-arc-row touch-arc-bottom';
    bottomArc.appendChild(
      this.createButton('block', '🛡', 'BLOCK', 'touch-btn touch-action-btn touch-btn-block')
    );
    bottomArc.appendChild(
      this.createButton('light', 'P', 'PUNCH', 'touch-btn touch-action-btn touch-btn-light')
    );

    arcGrid.appendChild(topArc);
    arcGrid.appendChild(bottomArc);

    rightCluster.appendChild(grabRow);
    rightCluster.appendChild(arcGrid);

    this.element.appendChild(leftCluster);
    this.element.appendChild(rightCluster);
    this.applyMoveModeVisibility();
  }

  public getMoveMode(): TouchMoveMode {
    return this.moveMode;
  }

  public setMoveMode(mode: TouchMoveMode): void {
    if (this.moveMode === mode) return;
    this.moveMode = mode;
    saveTouchMoveMode(mode);
    this.releaseJoystick();
    this.releaseDirectionalButtons();
    this.applyMoveModeVisibility();
  }

  /** Highlights the always-visible Grab button subtly when the opponent is within close throw range. */
  public setGrabAvailable(inRange: boolean): void {
    this.grabButton.classList.toggle('is-in-range', inRange);
  }

  /**
   * Updates the 3-second radial perimeter cooldown light on the Grab button.
   * @param remainingRatio01 0 when ready, 1 immediately after grabbing, smoothly decreasing to 0.
   */
  public setGrabCooldown(remainingRatio01: number): void {
    const clamped = Math.max(0, Math.min(1, remainingRatio01));
    const onCooldown = clamped > 0.001;
    this.grabButton.classList.toggle('is-on-cooldown', onCooldown);
    this.grabButton.setAttribute('aria-disabled', onCooldown ? 'true' : 'false');
    const sweep = this.grabButton.querySelector<SVGRectElement>('.grab-cd-sweep');
    if (sweep) {
      // Sweeps light smoothly from 0% -> 100% around the button perimeter over 3 seconds
      const elapsedPct = (1 - clamped) * 100;
      sweep.style.strokeDashoffset = `${(100 - elapsedPct).toFixed(2)}`;
    }
  }

  public reset(): void {
    this.releaseJoystick();
    for (const { btn } of this.pointerToAction.values()) {
      btn.classList.remove('is-pressed');
    }
    this.pointerToAction.clear();
    (Object.keys(this.actionPointerCounts) as VirtualAction[]).forEach((action) => {
      this.actionPointerCounts[action] = 0;
      this.input.setVirtualAction(action, false);
    });
    this.setGrabAvailable(false);
    this.setGrabCooldown(0);
  }

  private applyMoveModeVisibility(): void {
    const isStick = this.moveMode === 'joystick';
    this.joystickZone.classList.toggle('is-hidden', !isStick);
    this.dpadZone.classList.toggle('is-hidden', isStick);
  }

  private syncJumpAction(): void {
    this.input.setVirtualAction('jump', this.stickJumpActive || this.actionPointerCounts.jump > 0);
  }

  private releaseDirectionalButtons(): void {
    this.stickJumpActive = false;
    for (const dir of ['left', 'right', 'down'] as const) {
      this.actionPointerCounts[dir] = 0;
      this.input.setVirtualAction(dir, false);
    }
    this.actionPointerCounts.jump = 0;
    this.syncJumpAction();
  }

  private bindJoystickEvents(): void {
    const base = this.joystickZone;
    const prevent = (e: Event) => e.preventDefault();
    base.addEventListener('contextmenu', prevent);
    base.addEventListener('dblclick', prevent, { passive: false });
    base.addEventListener('touchend', prevent, { passive: false });
    base.addEventListener('touchmove', prevent, { passive: false });

    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onFirstInteraction();
      if (this.stickPointerId !== null) return;
      this.stickPointerId = e.pointerId;
      try {
        base.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
      const rect = base.getBoundingClientRect();
      this.stickOriginX = rect.left + rect.width / 2;
      this.stickOriginY = rect.top + rect.height / 2;
      this.stickMaxRadius = Math.max(30, rect.width * 0.36);
      this.stickFlickZone = 0;
      base.classList.add('is-active');
      this.updateJoystickVector(e.clientX, e.clientY);
    });

    base.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.preventDefault();
      this.updateJoystickVector(e.clientX, e.clientY);
    });

    const onRelease = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointerId) return;
      this.releaseJoystick();
    };
    base.addEventListener('pointerup', onRelease);
    base.addEventListener('pointercancel', onRelease);
    base.addEventListener('lostpointercapture', onRelease);
  }

  private updateJoystickVector(clientX: number, clientY: number): void {
    const rawDx = clientX - this.stickOriginX;
    const rawDy = clientY - this.stickOriginY;
    const dist = Math.hypot(rawDx, rawDy);
    const maxR = this.stickMaxRadius;
    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(rawDy, rawDx);
    const kx = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;

    this.joystickKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;

    const nx = kx / maxR;
    const ny = ky / maxR;

    const leftActive = nx <= -JOYSTICK_DEADZONE;
    const rightActive = nx >= JOYSTICK_DEADZONE;
    const jumpActive = ny <= JOYSTICK_JUMP_THRESHOLD;
    const downActive = ny >= JOYSTICK_DOWN_THRESHOLD;

    this.input.setVirtualAction('left', leftActive);
    this.input.setVirtualAction('right', rightActive);
    this.stickJumpActive = jumpActive;
    this.syncJumpAction();
    this.input.setVirtualAction('down', downActive);

    // Double-swipe / double-flick horizontal Dash detection (~460ms forgiving window)
    const flickDir: -1 | 0 | 1 =
      nx <= -JOYSTICK_FLICK_THRESHOLD ? -1 : nx >= JOYSTICK_FLICK_THRESHOLD ? 1 : 0;

    if (flickDir !== 0 && this.stickFlickZone !== flickDir) {
      const now = performance.now();
      if (this.lastStickFlickDir === flickDir && now - this.lastStickFlickMs <= DOUBLE_FLICK_WINDOW_MS) {
        this.input.triggerVirtualDash(flickDir);
        this.lastStickFlickDir = 0;
        this.lastStickFlickMs = 0;
        this.flashStickDash();
      } else {
        this.lastStickFlickDir = flickDir;
        this.lastStickFlickMs = now;
      }
      this.stickFlickZone = flickDir;
    } else if (Math.abs(nx) < JOYSTICK_FLICK_RESET) {
      this.stickFlickZone = 0;
    }
  }

  private flashStickDash(): void {
    this.joystickZone.classList.add('is-dash-flash');
    window.setTimeout(() => {
      this.joystickZone.classList.remove('is-dash-flash');
    }, 180);
  }

  private releaseJoystick(): void {
    this.stickPointerId = null;
    this.stickFlickZone = 0;
    this.stickJumpActive = false;
    this.joystickZone.classList.remove('is-active');
    this.joystickKnob.style.transform = 'translate(0px, 0px)';
    if (this.moveMode === 'joystick') {
      this.input.setVirtualAction('left', false);
      this.input.setVirtualAction('right', false);
      this.syncJumpAction();
      this.input.setVirtualAction('down', false);
    }
  }

  private createButton(
    action: VirtualAction,
    glyph: string,
    sublabel: string,
    className: string,
    idOverride?: string
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = idOverride ?? `touch-btn-${action}`;
    btn.className = className;
    btn.setAttribute('aria-label', sublabel);
    btn.innerHTML = `<span class="touch-glyph">${glyph}</span><span class="touch-sub">${sublabel}</span>`;

    const prevent = (e: Event) => e.preventDefault();
    btn.addEventListener('contextmenu', prevent);
    btn.addEventListener('dblclick', prevent, { passive: false });
    btn.addEventListener('touchend', prevent, { passive: false });
    btn.addEventListener('touchmove', prevent, { passive: false });

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onFirstInteraction();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
      if (this.pointerToAction.has(e.pointerId)) return;

      // D-Pad double-tap Left/Right Dodge Dash detection!
      if (action === 'left' || action === 'right') {
        const dir: -1 | 1 = action === 'left' ? -1 : 1;
        const now = performance.now();
        if (this.lastDpadTapDir === dir && now - this.lastDpadTapMs <= DOUBLE_FLICK_WINDOW_MS) {
          this.input.triggerVirtualDash(dir);
          this.lastDpadTapDir = 0;
          this.lastDpadTapMs = 0;
        } else {
          this.lastDpadTapDir = dir;
          this.lastDpadTapMs = now;
        }
      }

      this.pointerToAction.set(e.pointerId, { action, btn });
      this.actionPointerCounts[action]++;
      if (action === 'jump') {
        this.syncJumpAction();
      } else {
        this.input.setVirtualAction(action, true);
      }
      btn.classList.add('is-pressed');
    });

    const release = (e: PointerEvent) => {
      const entry = this.pointerToAction.get(e.pointerId);
      if (!entry) return;
      this.pointerToAction.delete(e.pointerId);
      this.actionPointerCounts[entry.action] = Math.max(0, this.actionPointerCounts[entry.action] - 1);
      if (this.actionPointerCounts[entry.action] === 0) {
        if (entry.action === 'jump') {
          this.syncJumpAction();
        } else {
          this.input.setVirtualAction(entry.action, false);
        }
        entry.btn.classList.remove('is-pressed');
      }
    };

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);

    return btn;
  }
}

export function isTouchOrNarrowDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const narrowViewport = window.innerWidth <= 960;
  return coarsePointer || hasTouch || narrowViewport;
}
