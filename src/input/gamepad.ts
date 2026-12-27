export interface GamepadCombatSnapshot {
  connected: boolean;
  left: boolean;
  right: boolean;
  down: boolean;
  jump: boolean;
  light: boolean;
  heavy: boolean;
  block: boolean;
  special: boolean;
  grab: boolean;
  dash: boolean;
  startPressed: boolean;
  /** Non-zero on the frame RT/R2 or double-tap Left/Right triggers a Dodge Dash */
  dashDir: -1 | 0 | 1;
  /** True on any fresh button press (for skipping Rival Intros) */
  anyPressed: boolean;
}

export interface GamepadMenuEvent {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  confirm: boolean;
  back: boolean;
  pause: boolean;
}

interface PadPrevState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  a: boolean;
  b: boolean;
  x: boolean;
  y: boolean;
  lb: boolean;
  rb: boolean;
  lt: boolean;
  rt: boolean;
  start: boolean;
}

function emptyPrev(): PadPrevState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    a: false,
    b: false,
    x: false,
    y: false,
    lb: false,
    rb: false,
    lt: false,
    rt: false,
    start: false,
  };
}

export function emptyGamepadCombat(): GamepadCombatSnapshot {
  return {
    connected: false,
    left: false,
    right: false,
    down: false,
    jump: false,
    light: false,
    heavy: false,
    block: false,
    special: false,
    grab: false,
    dash: false,
    startPressed: false,
    dashDir: 0,
    anyPressed: false,
  };
}

const STICK_DEADZONE = 0.28;
const TRIGGER_THRESHOLD = 0.45;
const DOUBLE_TAP_WINDOW_MS = 280;
const MENU_REPEAT_DELAY_MS = 240;

function readButton(pad: Gamepad, idx: number): boolean {
  const b = pad.buttons[idx];
  if (!b) return false;
  return Boolean(b.pressed || b.value >= TRIGGER_THRESHOLD);
}

/**
 * Native browser Gamepad API manager with zero external dependencies.
 * Follows the W3C "standard" controller mapping:
 *   Move: L-Stick (0.28 deadzone) or D-Pad (12..15)
 *   Jump: Up or A/Cross (0)
 *   Light: X/Square (2)    | Heavy: Y/Triangle (3)
 *   Special: B/Circle (1)  | Block/Parry: LB (4) / LT (6)
 *   Grab/Throw: RB (5)     | Dash: RT (7) or double-tap L/R
 *   Pause/Skip: Start (9)
 */
export class GamepadManager {
  private prevStates: [PadPrevState, PadPrevState] = [emptyPrev(), emptyPrev()];
  private lastTapLeft: [number, number] = [0, 0];
  private lastTapRight: [number, number] = [0, 0];
  private lastMenuRepeatMs = 0;
  private menuPrev: PadPrevState = emptyPrev();
  private connectedSlots: [boolean, boolean] = [false, false];
  private onConnectionChange?: (message: string, slots: [boolean, boolean]) => void;

  constructor(onConnectionChange?: (message: string, slots: [boolean, boolean]) => void) {
    this.onConnectionChange = onConnectionChange;
    window.addEventListener('gamepadconnected', this.handleConnected);
    window.addEventListener('gamepaddisconnected', this.handleDisconnected);
    this.syncConnectedSlots();
  }

  public setConnectionListener(
    cb?: (message: string, slots: [boolean, boolean]) => void
  ): void {
    this.onConnectionChange = cb;
  }

  public getConnectedSlots(): [boolean, boolean] {
    this.syncConnectedSlots();
    return [this.connectedSlots[0], this.connectedSlots[1]];
  }

  public hasAnyConnected(): boolean {
    const [p1, p2] = this.getConnectedSlots();
    return p1 || p2;
  }

  private getActivePads(): [Gamepad | null, Gamepad | null] {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return [null, null];
    }
    const raw = navigator.getGamepads();
    const list: Gamepad[] = [];
    for (let i = 0; i < raw.length; i++) {
      const gp = raw[i];
      if (gp && gp.connected) {
        list.push(gp);
      }
    }
    return [list[0] ?? null, list[1] ?? null];
  }

  private syncConnectedSlots(): void {
    const [p1, p2] = this.getActivePads();
    this.connectedSlots = [Boolean(p1), Boolean(p2)];
  }

  private handleConnected = (e: GamepadEvent): void => {
    this.syncConnectedSlots();
    const slot = this.connectedSlots[1] && e.gamepad.index > 0 ? 'P2' : 'P1';
    this.onConnectionChange?.(`${slot} Controller Connected`, [...this.connectedSlots] as [boolean, boolean]);
  };

  private handleDisconnected = (e: GamepadEvent): void => {
    const wasSlot2 = e.gamepad.index > 0 && this.connectedSlots[1];
    this.syncConnectedSlots();
    const slot = wasSlot2 ? 'P2' : 'P1';
    this.prevStates[wasSlot2 ? 1 : 0] = emptyPrev();
    this.onConnectionChange?.(`${slot} Controller Disconnected`, [...this.connectedSlots] as [boolean, boolean]);
  };

  private readPadState(pad: Gamepad): PadPrevState {
    const axX = pad.axes[0] ?? 0;
    const axY = pad.axes[1] ?? 0;
    return {
      left: axX <= -STICK_DEADZONE || readButton(pad, 14),
      right: axX >= STICK_DEADZONE || readButton(pad, 15),
      up: axY <= -STICK_DEADZONE || readButton(pad, 12),
      down: axY >= STICK_DEADZONE || readButton(pad, 13),
      a: readButton(pad, 0),
      b: readButton(pad, 1),
      x: readButton(pad, 2),
      y: readButton(pad, 3),
      lb: readButton(pad, 4),
      rb: readButton(pad, 5),
      lt: readButton(pad, 6),
      rt: readButton(pad, 7),
      start: readButton(pad, 9),
    };
  }

  /** Polls both gamepad slots (0 -> P1, 1 -> P2) once per 60 FPS simulation tick. */
  public pollCombat(): [GamepadCombatSnapshot, GamepadCombatSnapshot] {
    const [p1Pad, p2Pad] = this.getActivePads();
    return [this.pollSingleCombat(0, p1Pad), this.pollSingleCombat(1, p2Pad)];
  }

  private pollSingleCombat(slot: 0 | 1, pad: Gamepad | null): GamepadCombatSnapshot {
    if (!pad) {
      this.prevStates[slot] = emptyPrev();
      return emptyGamepadCombat();
    }

    const cur = this.readPadState(pad);
    const prev = this.prevStates[slot];
    const now = performance.now();

    let dashDir: -1 | 0 | 1 = 0;

    // Double-tap Left/Right to Dash
    const leftEdge = cur.left && !prev.left;
    const rightEdge = cur.right && !prev.right;
    if (leftEdge) {
      if (now - this.lastTapLeft[slot] <= DOUBLE_TAP_WINDOW_MS) {
        dashDir = -1;
        this.lastTapLeft[slot] = 0;
      } else {
        this.lastTapLeft[slot] = now;
      }
    }
    if (rightEdge) {
      if (now - this.lastTapRight[slot] <= DOUBLE_TAP_WINDOW_MS) {
        dashDir = 1;
        this.lastTapRight[slot] = 0;
      } else {
        this.lastTapRight[slot] = now;
      }
    }

    // Direct RT / R2 Dodge Dash
    const rtEdge = cur.rt && !prev.rt;
    if (rtEdge) {
      dashDir = cur.left ? -1 : cur.right ? 1 : 1;
    }

    const startPressed = cur.start && !prev.start;
    const anyPressed =
      (cur.a && !prev.a) ||
      (cur.b && !prev.b) ||
      (cur.x && !prev.x) ||
      (cur.y && !prev.y) ||
      (cur.lb && !prev.lb) ||
      (cur.rb && !prev.rb) ||
      (cur.lt && !prev.lt) ||
      rtEdge ||
      startPressed;

    this.prevStates[slot] = cur;

    return {
      connected: true,
      left: cur.left,
      right: cur.right,
      down: cur.down,
      jump: cur.up || cur.a,
      light: cur.x,
      heavy: cur.y,
      block: cur.lb || cur.lt || cur.down,
      special: cur.b,
      grab: cur.rb,
      dash: cur.rt,
      startPressed,
      dashDir,
      anyPressed,
    };
  }

  /**
   * Lightweight menu polling driven by Gamepad 0 (D-Pad/L-Stick to move focus,
   * A/Cross to confirm, B/Circle to go back, Start to pause/skip).
   */
  public pollMenuEvent(): GamepadMenuEvent | null {
    const [pad] = this.getActivePads();
    if (!pad) {
      this.menuPrev = emptyPrev();
      return null;
    }
    const cur = this.readPadState(pad);
    const prev = this.menuPrev;
    const now = performance.now();

    const dirHeld = cur.left || cur.right || cur.up || cur.down;
    const allowRepeat = dirHeld && now - this.lastMenuRepeatMs >= MENU_REPEAT_DELAY_MS;

    const left = (cur.left && !prev.left) || (cur.left && allowRepeat);
    const right = (cur.right && !prev.right) || (cur.right && allowRepeat);
    const up = (cur.up && !prev.up) || (cur.up && allowRepeat);
    const down = (cur.down && !prev.down) || (cur.down && allowRepeat);
    const confirm = cur.a && !prev.a;
    const back = cur.b && !prev.b;
    const pause = cur.start && !prev.start;

    if (left || right || up || down) {
      this.lastMenuRepeatMs = now;
    }
    if (!dirHeld) {
      this.lastMenuRepeatMs = 0;
    }

    this.menuPrev = cur;

    if (!left && !right && !up && !down && !confirm && !back && !pause) {
      return null;
    }
    return { left, right, up, down, confirm, back, pause };
  }

  public syncMenuPrev(): void {
    const [pad] = this.getActivePads();
    this.menuPrev = pad ? this.readPadState(pad) : emptyPrev();
  }

  public destroy(): void {
    window.removeEventListener('gamepadconnected', this.handleConnected);
    window.removeEventListener('gamepaddisconnected', this.handleDisconnected);
  }
}
