import type { InputState } from '../engine/types';

export type VirtualAction = 'left' | 'right' | 'jump' | 'light' | 'heavy' | 'block' | 'special';

interface RawPlayerState {
  left: boolean;
  right: boolean;
  jump: boolean;
  light: boolean;
  heavy: boolean;
  block: boolean;
  special: boolean;
}

function emptyRaw(): RawPlayerState {
  return {
    left: false,
    right: false,
    jump: false,
    light: false,
    heavy: false,
    block: false,
    special: false,
  };
}

/**
 * Manages full keyboard input (P1 + P2) and virtual multi-touch controls,
 * exposing clean edge-triggered InputState snapshots per 60 Hz simulation tick.
 */
export class InputManager {
  private readonly pressedCodes = new Set<string>();
  private readonly virtualActions: Record<VirtualAction, boolean> = {
    left: false,
    right: false,
    jump: false,
    light: false,
    heavy: false,
    block: false,
    special: false,
  };

  private prevP1: RawPlayerState = emptyRaw();
  private prevP2: RawPlayerState = emptyRaw();
  private matchActive = false;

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

  public setVirtualAction(action: VirtualAction, active: boolean): void {
    this.virtualActions[action] = active;
  }

  public clearAll(): void {
    this.pressedCodes.clear();
    (Object.keys(this.virtualActions) as VirtualAction[]).forEach((k) => {
      this.virtualActions[k] = false;
    });
    this.prevP1 = emptyRaw();
    this.prevP2 = emptyRaw();
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  public pollInputs(): [InputState, InputState] {
    const p1Raw: RawPlayerState = {
      left: this.pressedCodes.has('KeyA') || this.virtualActions.left,
      right: this.pressedCodes.has('KeyD') || this.virtualActions.right,
      jump: this.pressedCodes.has('KeyW') || this.virtualActions.jump,
      light: this.pressedCodes.has('KeyF') || this.virtualActions.light,
      heavy: this.pressedCodes.has('KeyG') || this.virtualActions.heavy,
      block:
        this.pressedCodes.has('KeyH') ||
        this.pressedCodes.has('KeyS') ||
        this.virtualActions.block,
      special: this.pressedCodes.has('Space') || this.virtualActions.special,
    };

    const p2Raw: RawPlayerState = {
      left: this.pressedCodes.has('ArrowLeft'),
      right: this.pressedCodes.has('ArrowRight'),
      jump: this.pressedCodes.has('ArrowUp'),
      light: this.pressedCodes.has('KeyJ'),
      heavy: this.pressedCodes.has('KeyK'),
      block: this.pressedCodes.has('KeyL') || this.pressedCodes.has('ArrowDown'),
      special: this.pressedCodes.has('Enter') || this.pressedCodes.has('NumpadEnter'),
    };

    const p1 = this.toInputState(p1Raw, this.prevP1);
    const p2 = this.toInputState(p2Raw, this.prevP2);

    this.prevP1 = p1Raw;
    this.prevP2 = p2Raw;
    return [p1, p2];
  }

  private toInputState(cur: RawPlayerState, prev: RawPlayerState): InputState {
    return {
      ...cur,
      jumpPressed: cur.jump && !prev.jump,
      lightPressed: cur.light && !prev.light,
      heavyPressed: cur.heavy && !prev.heavy,
      specialPressed: cur.special && !prev.special,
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
    this.pressedCodes.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.pressedCodes.delete(e.code);
  };

  private handleBlur = (): void => {
    this.clearAll();
  };
}
