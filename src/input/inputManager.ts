import type { InputState } from '../engine/types';
import { GamepadManager, type GamepadCombatSnapshot } from './gamepad';

export type VirtualAction =
  | 'left'
  | 'right'
  | 'down'
  | 'jump'
  | 'light'
  | 'heavy'
  | 'block'
  | 'special'
  | 'dash'
  | 'grab';

interface RawPlayerState {
  left: boolean;
  right: boolean;
  down: boolean;
  jump: boolean;
  light: boolean;
  heavy: boolean;
  block: boolean;
  special: boolean;
  dash: boolean;
  grab: boolean;
}

function emptyRaw(): RawPlayerState {
  return {
    left: false,
    right: false,
    down: false,
    jump: false,
    light: false,
    heavy: false,
    block: false,
    special: false,
    dash: false,
    grab: false,
  };
}

const DOUBLE_TAP_WINDOW_MS = 280;
const MOBILE_DROP_WINDOW_MS = 420;
const SIMULTANEOUS_THROW_WINDOW_MS = 95;

/**
 * Manages full keyboard input (P1 + P2), plug-and-play PC Gamepad controllers
 * (Gamepad 0 -> P1, Gamepad 1 -> P2), and virtual multi-touch controls.
 */
export class InputManager {
  public readonly gamepads = new GamepadManager();
  private readonly pressedCodes = new Set<string>();
  private readonly virtualActions: Record<VirtualAction, boolean> = {
    left: false,
    right: false,
    down: false,
    jump: false,
    light: false,
    heavy: false,
    block: false,
    special: false,
    dash: false,
    grab: false,
  };

  private prevP1: RawPlayerState = emptyRaw();
  private prevP2: RawPlayerState = emptyRaw();
  private prevCombined: RawPlayerState = emptyRaw();
  private matchActive = false;
  private lastStartPressed = false;

  // Double-tap dash timers per player & direction
  private lastTapLeft: [number, number] = [0, 0];
  private lastTapRight: [number, number] = [0, 0];
  private pendingDashDir: [-1 | 0 | 1, -1 | 0 | 1] = [0, 0];

  // Simultaneous Light+Heavy throw grace timers & mobile double-tap timers
  private lastLightPressMs: [number, number] = [0, 0];
  private lastHeavyPressMs: [number, number] = [0, 0];
  private lastVirtualHeavyMs = 0;
  private lastVirtualBlockMs = 0;
  private pendingThrow: [boolean, boolean] = [false, false];
  private pendingDrop: [boolean, boolean] = [false, false];

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public setMatchActive(active: boolean): void {
    this.matchActive = active;
    if (!active) {
      this.clearAll();
    }
  }

  /** True if either connected gamepad tapped Start/Options during the last combat poll. */
  public consumeGamepadStartPressed(): boolean {
    const fired = this.lastStartPressed;
    this.lastStartPressed = false;
    return fired;
  }

  /** Directly queues a directional Dodge Dash from mobile Joystick double-flick or D-Pad double-tap. */
  public triggerVirtualDash(dir: -1 | 1): void {
    this.pendingDashDir[0] = dir;
  }

  public setVirtualAction(action: VirtualAction, active: boolean): void {
    const wasActive = this.virtualActions[action];
    this.virtualActions[action] = active;

    if (active && !wasActive) {
      const now = performance.now();
      if (action === 'dash') {
        const dir: -1 | 0 | 1 = this.virtualActions.left
          ? -1
          : this.virtualActions.right
            ? 1
            : 1;
        this.pendingDashDir[0] = dir;
      } else if (action === 'grab') {
        this.pendingThrow[0] = true;
      } else if (action === 'heavy') {
        // Mobile ergonomics: double-tapping Heavy at close range also triggers Guard-Break Throw!
        if (now - this.lastVirtualHeavyMs <= DOUBLE_TAP_WINDOW_MS) {
          this.pendingThrow[0] = true;
          this.lastVirtualHeavyMs = 0;
        } else {
          this.lastVirtualHeavyMs = now;
        }
      } else if (action === 'block') {
        // Fallback drop-through via quick double-tap Block as well as dedicated Down direction
        if (now - this.lastVirtualBlockMs <= MOBILE_DROP_WINDOW_MS) {
          this.pendingDrop[0] = true;
          this.lastVirtualBlockMs = 0;
        } else {
          this.lastVirtualBlockMs = now;
        }
      }
    }
  }

  public clearAll(): void {
    this.pressedCodes.clear();
    (Object.keys(this.virtualActions) as VirtualAction[]).forEach((k) => {
      this.virtualActions[k] = false;
    });
    this.prevP1 = emptyRaw();
    this.prevP2 = emptyRaw();
    this.prevCombined = emptyRaw();
    this.pendingDashDir = [0, 0];
    this.pendingThrow = [false, false];
    this.pendingDrop = [false, false];
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.gamepads.destroy();
  }

  private mergePadIntoRaw(slot: 0 | 1, raw: RawPlayerState, pad: GamepadCombatSnapshot): void {
    if (!pad.connected) return;
    if (pad.left) raw.left = true;
    if (pad.right) raw.right = true;
    if (pad.down) raw.down = true;
    if (pad.jump) raw.jump = true;
    if (pad.light) raw.light = true;
    if (pad.heavy) raw.heavy = true;
    if (pad.block) raw.block = true;
    if (pad.special) raw.special = true;
    if (pad.grab) raw.grab = true;
    if (pad.dash) raw.dash = true;
    if (pad.dashDir !== 0) this.pendingDashDir[slot] = pad.dashDir;
    if (pad.startPressed) this.lastStartPressed = true;
  }

  public pollInputs(): [InputState, InputState] {
    const [gp1, gp2] = this.gamepads.pollCombat();

    const p1Raw: RawPlayerState = {
      left: this.pressedCodes.has('KeyA') || this.virtualActions.left,
      right: this.pressedCodes.has('KeyD') || this.virtualActions.right,
      down: this.pressedCodes.has('KeyS') || this.virtualActions.down,
      jump: this.pressedCodes.has('KeyW') || this.virtualActions.jump,
      light: this.pressedCodes.has('KeyF') || this.virtualActions.light,
      heavy: this.pressedCodes.has('KeyG') || this.virtualActions.heavy,
      block:
        this.pressedCodes.has('KeyH') ||
        this.pressedCodes.has('KeyS') ||
        this.virtualActions.block,
      special: this.pressedCodes.has('Space') || this.virtualActions.special,
      dash: this.virtualActions.dash,
      grab: this.virtualActions.grab,
    };
    this.mergePadIntoRaw(0, p1Raw, gp1);

    const p2Raw: RawPlayerState = {
      left: this.pressedCodes.has('ArrowLeft'),
      right: this.pressedCodes.has('ArrowRight'),
      down: this.pressedCodes.has('ArrowDown'),
      jump: this.pressedCodes.has('ArrowUp'),
      light: this.pressedCodes.has('KeyJ'),
      heavy: this.pressedCodes.has('KeyK'),
      block: this.pressedCodes.has('KeyL') || this.pressedCodes.has('ArrowDown'),
      special: this.pressedCodes.has('Enter') || this.pressedCodes.has('NumpadEnter'),
      dash: false,
      grab: false,
    };
    this.mergePadIntoRaw(1, p2Raw, gp2);

    const p1 = this.toInputState(0, p1Raw, this.prevP1);
    const p2 = this.toInputState(1, p2Raw, this.prevP2);

    this.prevP1 = p1Raw;
    this.prevP2 = p2Raw;
    return [p1, p2];
  }

  /**
   * Maps local keyboard/gamepad/touch inputs onto the 4 slots of a 2v2 match:
   * - Slot 0 (P1): WASD + F/G/H/Space + Gamepad 0 + Touch
   * - First additional HUMAN slot (if any): Arrow keys + J/K/L/Enter + Gamepad 1
   * - Remaining slots default to neutral (CPU slots are computed by MatchEngine AI).
   */
  public pollTeamInputs(controls: readonly ('HUMAN' | 'CPU')[]): InputState[] {
    const [p1, p2] = this.pollInputs();
    const empty = (): InputState => ({
      left: false,
      right: false,
      jump: false,
      light: false,
      heavy: false,
      block: false,
      special: false,
      jumpPressed: false,
      lightPressed: false,
      heavyPressed: false,
      blockPressed: false,
      specialPressed: false,
      dashDir: 0,
      throwPressed: false,
      anyPressed: false,
      dropPressed: false,
    });

    const out: InputState[] = [p1, empty(), empty(), empty()];
    let p2Assigned = false;
    for (let i = 1; i < Math.min(4, controls.length); i++) {
      if (controls[i] === 'HUMAN' && !p2Assigned) {
        out[i] = p2;
        p2Assigned = true;
      }
    }
    return out;
  }

  /**
   * Single-device combined poll used in Online 1v1 so either player can play comfortably
   * with WASD + F/G/H/Space, Arrow keys + J/K/L/Enter, PC Gamepad, or mobile touch controls.
   */
  public pollCombinedLocalInput(): InputState {
    const [gp1] = this.gamepads.pollCombat();

    const combinedRaw: RawPlayerState = {
      left:
        this.pressedCodes.has('KeyA') ||
        this.pressedCodes.has('ArrowLeft') ||
        this.virtualActions.left,
      right:
        this.pressedCodes.has('KeyD') ||
        this.pressedCodes.has('ArrowRight') ||
        this.virtualActions.right,
      down:
        this.pressedCodes.has('KeyS') ||
        this.pressedCodes.has('ArrowDown') ||
        this.virtualActions.down,
      jump:
        this.pressedCodes.has('KeyW') ||
        this.pressedCodes.has('ArrowUp') ||
        this.virtualActions.jump,
      light:
        this.pressedCodes.has('KeyF') ||
        this.pressedCodes.has('KeyJ') ||
        this.virtualActions.light,
      heavy:
        this.pressedCodes.has('KeyG') ||
        this.pressedCodes.has('KeyK') ||
        this.virtualActions.heavy,
      block:
        this.pressedCodes.has('KeyH') ||
        this.pressedCodes.has('KeyL') ||
        this.pressedCodes.has('KeyS') ||
        this.pressedCodes.has('ArrowDown') ||
        this.virtualActions.block,
      special:
        this.pressedCodes.has('Space') ||
        this.pressedCodes.has('Enter') ||
        this.pressedCodes.has('NumpadEnter') ||
        this.virtualActions.special,
      dash: this.virtualActions.dash,
      grab: this.virtualActions.grab,
    };
    this.mergePadIntoRaw(0, combinedRaw, gp1);

    // Merge any double-tap dash from Arrow keys into slot 0
    if (this.pendingDashDir[0] === 0 && this.pendingDashDir[1] !== 0) {
      this.pendingDashDir[0] = this.pendingDashDir[1];
    }
    this.pendingDashDir[1] = 0;

    const result = this.toInputState(0, combinedRaw, this.prevCombined);
    this.prevCombined = combinedRaw;
    return result;
  }

  private toInputState(playerIdx: 0 | 1, cur: RawPlayerState, prev: RawPlayerState): InputState {
    const now = performance.now();
    const jumpPressed = cur.jump && !prev.jump;
    const lightPressed = cur.light && !prev.light;
    const heavyPressed = cur.heavy && !prev.heavy;
    const blockPressed = cur.block && !prev.block;
    const specialPressed = cur.special && !prev.special;
    const dropPressed = (cur.down && !prev.down) || this.pendingDrop[playerIdx];
    this.pendingDrop[playerIdx] = false;

    let throwPressed = this.pendingThrow[playerIdx] || (cur.grab && !prev.grab);
    this.pendingThrow[playerIdx] = false;

    // Detect simultaneous Light + Heavy press within ~95ms grace window on PC!
    if (lightPressed) {
      this.lastLightPressMs[playerIdx] = now;
      if (now - this.lastHeavyPressMs[playerIdx] <= SIMULTANEOUS_THROW_WINDOW_MS) {
        throwPressed = true;
      }
    }
    if (heavyPressed) {
      this.lastHeavyPressMs[playerIdx] = now;
      if (now - this.lastLightPressMs[playerIdx] <= SIMULTANEOUS_THROW_WINDOW_MS) {
        throwPressed = true;
      }
    }

    const dashDir = this.pendingDashDir[playerIdx];
    this.pendingDashDir[playerIdx] = 0;

    const anyPressed =
      jumpPressed ||
      lightPressed ||
      heavyPressed ||
      blockPressed ||
      specialPressed ||
      throwPressed ||
      dropPressed ||
      dashDir !== 0;

    return {
      left: cur.left,
      right: cur.right,
      jump: cur.jump,
      light: cur.light,
      heavy: cur.heavy,
      block: cur.block,
      special: cur.special,
      jumpPressed,
      lightPressed,
      heavyPressed,
      blockPressed,
      specialPressed,
      dashDir,
      throwPressed,
      anyPressed,
      dropPressed,
    };
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.isTypingTarget(e.target)) return;

    const gameCodes = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyF',
      'KeyG',
      'KeyH',
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyJ',
      'KeyK',
      'KeyL',
      'Enter',
      'NumpadEnter',
    ]);

    if (this.matchActive && gameCodes.has(e.code)) {
      e.preventDefault();
    }

    // Detect fresh press (not key repeat) for double-tap Dodge Dash
    if (!e.repeat && !this.pressedCodes.has(e.code)) {
      const now = performance.now();
      if (e.code === 'KeyA') {
        if (now - this.lastTapLeft[0] <= DOUBLE_TAP_WINDOW_MS) {
          this.pendingDashDir[0] = -1;
          this.lastTapLeft[0] = 0;
        } else {
          this.lastTapLeft[0] = now;
        }
      } else if (e.code === 'KeyD') {
        if (now - this.lastTapRight[0] <= DOUBLE_TAP_WINDOW_MS) {
          this.pendingDashDir[0] = 1;
          this.lastTapRight[0] = 0;
        } else {
          this.lastTapRight[0] = now;
        }
      } else if (e.code === 'ArrowLeft') {
        if (now - this.lastTapLeft[1] <= DOUBLE_TAP_WINDOW_MS) {
          this.pendingDashDir[1] = -1;
          this.lastTapLeft[1] = 0;
        } else {
          this.lastTapLeft[1] = now;
        }
      } else if (e.code === 'ArrowRight') {
        if (now - this.lastTapRight[1] <= DOUBLE_TAP_WINDOW_MS) {
          this.pendingDashDir[1] = 1;
          this.lastTapRight[1] = 0;
        } else {
          this.lastTapRight[1] = now;
        }
      }
    }

    this.pressedCodes.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.pressedCodes.delete(e.code);
  };

  private handleBlur = (): void => {
    this.clearAll();
  };
}
