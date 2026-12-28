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
  dpadUp: boolean;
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
    dpadUp: false,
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

export interface GamepadDebugInfo {
  index: number;
  id: string;
  mapping: string;
  layout: 'standard' | 'dualsense-raw';
  pressedButtons: number[];
  axes: number[];
  mapped: PadPrevState;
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
 * Returns true when a Sony DualSense / DualShock controller is exposed
 * with raw DirectInput/HID mapping (common on Windows 10 Chrome over Bluetooth).
 */
function isSonyRawPad(pad: Gamepad): boolean {
  if (pad.mapping === 'standard') return false;
  return /dualsense|dualshock|wireless controller|054c|0ce6|0df2|09cc|05c4/i.test(pad.id);
}

/**
 * Decodes Windows DirectInput/HID hat-switch value on axes[9] into D-Pad directions.
 * Neutral is typically > 1.1 (e.g., 1.2857 or 3.2857).
 */
function decodeHatSwitch(hat: number | undefined): {
  up: boolean;
  right: boolean;
  down: boolean;
  left: boolean;
} {
  if (hat === undefined || Number.isNaN(hat) || hat > 1.1 || hat < -1.1) {
    return { up: false, right: false, down: false, left: false };
  }
  const near = (target: number) => Math.abs(hat - target) <= 0.16;
  return {
    up: near(-1.0) || near(-0.714) || near(1.0),
    right: near(-0.714) || near(-0.429) || near(-0.143),
    down: near(-0.143) || near(0.143) || near(0.429),
    left: near(0.429) || near(0.714) || near(1.0),
  };
}

/**
 * Native browser Gamepad API manager with zero external dependencies.
 * Supports:
 *   1) W3C "standard" controllers (Xbox, PlayStation USB, Switch Pro, Steam Input)
 *   2) Raw HID Sony DualSense / DualShock on Windows 10 Chrome (Bluetooth / DirectInput),
 *      where Square/Cross/Circle/Triangle shift indices and D-Pad reports on hat-switch axes[9].
 *
 * Normalized combat controls (DualSense labels):
 *   Move: L-Stick (0.28 deadzone) or D-Pad
 *   Jump: D-Pad Up or Cross (×) | Light: Square (□)
 *   Heavy: Triangle (△)      | Special: Circle (○)
 *   Block/Parry: L1 / L2     | Grab/Throw: R1
 *   Dash: R2 or 2× L/R       | Pause/Skip: Options
 */
export class GamepadManager {
  private prevStates: [PadPrevState, PadPrevState] = [emptyPrev(), emptyPrev()];
  private lastTapLeft: [number, number] = [0, 0];
  private lastTapRight: [number, number] = [0, 0];
  private lastMenuRepeatMs = 0;
  private menuPrev: PadPrevState = emptyPrev();
  private connectedSlots: [boolean, boolean] = [false, false];
  private rawTriggerAxesActive = new Map<number, { l2: boolean; r2: boolean }>();
  private preferredP1Index: number | null = null;
  private onConnectionChange?: (message: string, slots: [boolean, boolean]) => void;

  constructor(onConnectionChange?: (message: string, slots: [boolean, boolean]) => void) {
    this.onConnectionChange = onConnectionChange;
    window.addEventListener('gamepadconnected', this.handleConnected);
    window.addEventListener('gamepaddisconnected', this.handleDisconnected);
    this.syncConnectedSlots(false);
  }

  public setConnectionListener(
    cb?: (message: string, slots: [boolean, boolean]) => void
  ): void {
    this.onConnectionChange = cb;
  }

  public getConnectedSlots(): [boolean, boolean] {
    this.syncConnectedSlots(true);
    return [this.connectedSlots[0], this.connectedSlots[1]];
  }

  public hasAnyConnected(): boolean {
    const [p1, p2] = this.getConnectedSlots();
    return p1 || p2;
  }

  private getAllConnectedPads(): Gamepad[] {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return [];
    }
    const raw = navigator.getGamepads();
    const list: Gamepad[] = [];
    for (let i = 0; i < raw.length; i++) {
      const gp = raw[i];
      if (gp && gp.connected) {
        list.push(gp);
      }
    }
    return list;
  }

  private hasAnyActivity(pad: Gamepad): boolean {
    for (let i = 0; i < pad.buttons.length; i++) {
      if (readButton(pad, i)) return true;
    }
    if (Math.abs(pad.axes[0] ?? 0) >= STICK_DEADZONE) return true;
    if (Math.abs(pad.axes[1] ?? 0) >= STICK_DEADZONE) return true;
    if (isSonyRawPad(pad)) {
      const hat = decodeHatSwitch(pad.axes[9]);
      if (hat.up || hat.down || hat.left || hat.right) return true;
    }
    return false;
  }

  public getDebugInfo(): GamepadDebugInfo[] {
    const pads = this.getAllConnectedPads();
    return pads.map((pad) => {
      const pressedButtons: number[] = [];
      for (let i = 0; i < pad.buttons.length; i++) {
        if (readButton(pad, i)) pressedButtons.push(i);
      }
      return {
        index: pad.index,
        id: pad.id || 'Unknown Gamepad',
        mapping: pad.mapping || '(raw/empty)',
        layout: isSonyRawPad(pad) ? 'dualsense-raw' : 'standard',
        pressedButtons,
        axes: Array.from(pad.axes, (v) => Math.round(v * 100) / 100),
        mapped: this.readPadState(pad),
      };
    });
  }

  private getActivePads(): [Gamepad | null, Gamepad | null] {
    const list = this.getAllConnectedPads();
    if (list.length === 0) {
      this.preferredP1Index = null;
      return [null, null];
    }
    if (list.length === 1) {
      this.preferredP1Index = list[0].index;
      return [list[0], null];
    }

    // On Windows 10, virtual drivers (Steam/vJoy/headsets) sometimes occupy index 0.
    // Prefer a Sony/Xbox/standard pad OR whichever pad has live button/stick activity.
    if (
      this.preferredP1Index === null ||
      !list.some((p) => p.index === this.preferredP1Index)
    ) {
      const active = list.find((p) => this.hasAnyActivity(p));
      const realBrand = list.find((p) =>
        /dualsense|dualshock|wireless controller|xbox|xinput|054c|045e|057e/i.test(p.id)
      );
      this.preferredP1Index = (active ?? realBrand ?? list[0]).index;
    }

    const p1 = list.find((p) => p.index === this.preferredP1Index) ?? list[0];
    const p2 = list.find((p) => p.index !== p1.index) ?? null;
    return [p1, p2];
  }

  private syncConnectedSlots(emit = true): void {
    const [p1, p2] = this.getActivePads();
    const next: [boolean, boolean] = [Boolean(p1), Boolean(p2)];
    if (emit && this.onConnectionChange) {
      if (next[0] !== this.connectedSlots[0]) {
        this.connectedSlots[0] = next[0];
        this.onConnectionChange(
          next[0] ? 'P1 Controller Connected' : 'P1 Controller Disconnected',
          [next[0], next[1]]
        );
      }
      if (next[1] !== this.connectedSlots[1]) {
        this.connectedSlots[1] = next[1];
        this.onConnectionChange(
          next[1] ? 'P2 Controller Connected' : 'P2 Controller Disconnected',
          [next[0], next[1]]
        );
      }
    }
    this.connectedSlots = next;
  }

  private handleConnected = (e: GamepadEvent): void => {
    const prev0 = this.connectedSlots[0];
    const prev1 = this.connectedSlots[1];
    this.syncConnectedSlots(false);
    const isSlot2 = this.connectedSlots[1] && e.gamepad.index > 0 && prev0;
    const slot = isSlot2 ? 'P2' : 'P1';
    if ((slot === 'P1' && !prev0) || (slot === 'P2' && !prev1)) {
      this.onConnectionChange?.(
        `${slot} Controller Connected`,
        [...this.connectedSlots] as [boolean, boolean]
      );
    }
  };

  private handleDisconnected = (e: GamepadEvent): void => {
    const prev0 = this.connectedSlots[0];
    const prev1 = this.connectedSlots[1];
    const wasSlot2 = e.gamepad.index > 0 && prev1;
    this.rawTriggerAxesActive.delete(e.gamepad.index);
    this.syncConnectedSlots(false);
    const slot = wasSlot2 ? 'P2' : 'P1';
    this.prevStates[wasSlot2 ? 1 : 0] = emptyPrev();
    if ((slot === 'P1' && prev0) || (slot === 'P2' && prev1)) {
      this.onConnectionChange?.(
        `${slot} Controller Disconnected`,
        [...this.connectedSlots] as [boolean, boolean]
      );
    }
  };

  private readPadState(pad: Gamepad): PadPrevState {
    const axX = pad.axes[0] ?? 0;
    const axY = pad.axes[1] ?? 0;

    if (isSonyRawPad(pad)) {
      const hat = decodeHatSwitch(pad.axes[9]);
      // On Windows DualSense raw HID, analog triggers can report on axes[3]/axes[4]
      // resting at -1. Only treat an axis as a trigger once we've seen it < -0.5
      // so a right stick resting near 0 never causes false Block/Dash presses.
      let trig = this.rawTriggerAxesActive.get(pad.index);
      if (!trig) {
        trig = { l2: false, r2: false };
        this.rawTriggerAxesActive.set(pad.index, trig);
      }
      if ((pad.axes[3] ?? 0) < -0.5) trig.l2 = true;
      if ((pad.axes[4] ?? 0) < -0.5) trig.r2 = true;

      const l2AxisPressed = trig.l2 && (pad.axes[3] ?? -1) > 0.15;
      const r2AxisPressed = trig.r2 && (pad.axes[4] ?? -1) > 0.15;

      const dpadUp = hat.up || readButton(pad, 12);
      return {
        left: axX <= -STICK_DEADZONE || hat.left || readButton(pad, 14),
        right: axX >= STICK_DEADZONE || hat.right || readButton(pad, 15),
        up: axY <= -STICK_DEADZONE || dpadUp,
        dpadUp,
        down: axY >= STICK_DEADZONE || hat.down || readButton(pad, 13),
        // DualSense raw HID face buttons: 0=Square, 1=Cross, 2=Circle, 3=Triangle
        a: readButton(pad, 1), // Cross
        b: readButton(pad, 2), // Circle
        x: readButton(pad, 0), // Square
        y: readButton(pad, 3), // Triangle
        lb: readButton(pad, 4), // L1
        rb: readButton(pad, 5), // R1
        lt: readButton(pad, 6) || l2AxisPressed, // L2
        rt: readButton(pad, 7) || r2AxisPressed, // R2
        start: readButton(pad, 9), // Options
      };
    }

    const dpadUp = readButton(pad, 12);
    return {
      left: axX <= -STICK_DEADZONE || readButton(pad, 14),
      right: axX >= STICK_DEADZONE || readButton(pad, 15),
      up: axY <= -STICK_DEADZONE || dpadUp,
      dpadUp,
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
    this.syncConnectedSlots(true);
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
      jump: cur.dpadUp || cur.a,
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
