import { SPECIAL_METER_MAX } from '../engine/constants';
import type { MatchEngine } from '../engine/match';
import type { InputState } from '../engine/types';

const SEEN_PROMPT_KEY = 'hasSeenTutorialPrompt';
const COMPLETED_KEY = 'aviv_showdown_tutorial_completed';

export type TutorialStepId = 'dash' | 'light' | 'heavy' | 'block' | 'throw' | 'special';

export interface TutorialChecklistItem {
  id: TutorialStepId;
  label: string;
  hintKb: string;
  hintPad: string;
  hintTouch: string;
  done: boolean;
}

export interface TutorialExplainerCard {
  id: string;
  title: string;
  icon: string;
  summary: string;
  kbControl: string;
  padControl: string;
  touchControl: string;
  accent: string;
}

export const TUTORIAL_EXPLAINER_CARDS: ReadonlyArray<TutorialExplainerCard> = [
  {
    id: 'dash',
    title: '1. DODGE DASH',
    icon: '💨',
    summary: 'Burst forward or backward with brief invincibility (i-frames) to phase straight through projectiles and hazards!',
    kbControl: 'Double-tap A / D',
    padControl: 'RT / R2 (or Double-tap Stick)',
    touchControl: 'Tap DASH button or Double-swipe Joystick',
    accent: '#38bdf8',
  },
  {
    id: 'attacks',
    title: '2. LIGHT & HEAVY ATTACKS',
    icon: '🥊',
    summary: 'Tap Light rapidly for a 3-hit auto-combo. Heavy hits slower for big knockback—and both work in mid-air!',
    kbControl: 'F = Light • G = Heavy',
    padControl: 'X / Square = Light • Y / Triangle = Heavy',
    touchControl: 'Tap LIGHT or HEAVY on the right pad',
    accent: '#fbbf24',
  },
  {
    id: 'shield_throw',
    title: '3. SHIELD VS. THROW',
    icon: '🛡️',
    summary: 'Hold Shield to block attacks (tap right before impact to PARRY!). Grab / Throw breaks straight through a blocking enemy.',
    kbControl: 'H = Shield • F+G (close) = Throw',
    padControl: 'LB/L1 = Shield • RB/R1 = Throw',
    touchControl: 'Hold BLK to Shield • Tap GRAB to Throw',
    accent: '#22c55e',
  },
  {
    id: 'special',
    title: '4. SPECIAL METER',
    icon: '⚡',
    summary: 'Fighting builds your golden Special Meter. At 100%, unleash your character\'s unique signature Special—only a timed PARRY can stop it!',
    kbControl: 'SPACE = Special Move',
    padControl: 'B / Circle = Special Move',
    touchControl: 'Tap SP button when glowing',
    accent: '#f43f5e',
  },
];

export function hasSeenTutorialPrompt(): boolean {
  try {
    return window.localStorage.getItem(SEEN_PROMPT_KEY) === 'true';
  } catch {
    return true;
  }
}

export function markTutorialPromptSeen(): void {
  try {
    window.localStorage.setItem(SEEN_PROMPT_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

export function hasCompletedTutorial(): boolean {
  try {
    return window.localStorage.getItem(COMPLETED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markTutorialCompleted(): void {
  try {
    window.localStorage.setItem(COMPLETED_KEY, 'true');
    window.localStorage.setItem(SEEN_PROMPT_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

function createNeutralInput(): InputState {
  return {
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
  };
}

export class TutorialController {
  public readonly items: TutorialChecklistItem[] = [
    {
      id: 'dash',
      label: 'Move & Dash',
      hintKb: 'Double-tap A or D to Dodge Dash',
      hintPad: 'Press RT / R2 to Dodge Dash',
      hintTouch: 'Tap DASH or double-swipe Joystick',
      done: false,
    },
    {
      id: 'light',
      label: 'Light Attack / Combo',
      hintKb: 'Walk close and press F to hit the dummy',
      hintPad: 'Walk close and press X / Square',
      hintTouch: 'Move close and tap LIGHT',
      done: false,
    },
    {
      id: 'heavy',
      label: 'Heavy Attack',
      hintKb: 'Press G to land a Heavy hit',
      hintPad: 'Press Y / Triangle for Heavy',
      hintTouch: 'Tap HEAVY to smash the dummy',
      done: false,
    },
    {
      id: 'block',
      label: 'Block / Shield',
      hintKb: 'Hold H to raise your Shield',
      hintPad: 'Hold LB / L1 to raise your Shield',
      hintTouch: 'Hold BLK to raise your Shield',
      done: false,
    },
    {
      id: 'throw',
      label: 'Throw / Grab (Breaks Shield!)',
      hintKb: 'Dummy is blocking! Get close & press F+G together',
      hintPad: 'Dummy is blocking! Get close & press RB / R1',
      hintTouch: 'Dummy is blocking! Get close & tap GRAB',
      done: false,
    },
    {
      id: 'special',
      label: 'Special Move',
      hintKb: 'Meter is 100%! Press SPACE to unleash Special',
      hintPad: 'Meter is 100%! Press B / Circle for Special',
      hintTouch: 'Meter is 100%! Tap SP to unleash Special',
      done: false,
    },
  ];

  private tickCount = 0;
  private prevDummyHp = -1;
  private blockHoldFrames = 0;
  private completedNotified = false;
  private onChanged: () => void;
  private onComplete: () => void;

  constructor(onChanged: () => void, onComplete: () => void) {
    this.onChanged = onChanged;
    this.onComplete = onComplete;
  }

  public get activeStep(): TutorialChecklistItem | null {
    return this.items.find((i) => !i.done) ?? null;
  }

  public get isComplete(): boolean {
    return this.items.every((i) => i.done);
  }

  /**
   * Computes passive, cooperative Training Dummy input for the active tutorial step:
   * - On 'block' step: walks gently within range and throws occasional slow punches so player can block/parry.
   * - On 'throw' step: holds Block steadily so the player feels Grab break straight through Shield.
   * - On all other steps: stays passive so the player can practice freely.
   */
  public computeDummyInput(match: MatchEngine): InputState {
    this.tickCount++;
    const input = createNeutralInput();
    const p1 = match.fighters[0];
    const dummy = match.fighters[1];
    const active = this.activeStep;
    const dx = p1.x - dummy.x;
    const dist = Math.abs(dx);

    if (active?.id === 'throw') {
      // Hold shield so player experiences Guard-Break Throw cleanly
      input.block = true;
      if (this.tickCount % 120 === 1) {
        input.blockPressed = true;
      }
      // Keep dummy guard topped up so it stays visibly shielding until thrown
      dummy.guardMeter = Math.max(dummy.guardMeter, 75);
      return input;
    }

    if (active?.id === 'block') {
      // Gently approach and throw a slow telegraphed punch every ~1.5s
      if (dist > 44) {
        input.left = dx < 0;
        input.right = dx > 0;
      } else if (this.tickCount % 85 === 20) {
        input.light = true;
        input.lightPressed = true;
      }
      return input;
    }

    return input;
  }

  /**
   * Inspects P1 and Training Dummy state after each physics tick to check off tutorial milestones.
   */
  public observeTick(match: MatchEngine): void {
    const p1 = match.fighters[0];
    const dummy = match.fighters[1];

    if (this.prevDummyHp < 0) {
      this.prevDummyHp = dummy.health;
    }

    const active = this.activeStep;
    // Auto-fill Special Meter to 100% once player reaches the Special Move step
    if (active?.id === 'special' && p1.specialMeter < SPECIAL_METER_MAX) {
      p1.specialMeter = SPECIAL_METER_MAX;
      p1.specialCooldownMs = 0;
    }

    let changed = false;
    const markDone = (id: TutorialStepId) => {
      const item = this.items.find((i) => i.id === id);
      if (item && !item.done) {
        item.done = true;
        changed = true;
      }
    };

    const dummyTookHit = dummy.health < this.prevDummyHp || dummy.state === 'HITSTUN';

    // 1. Move & Dash
    if (p1.state === 'DASH') {
      markDone('dash');
    }

    // 2. Light Attack / Combo
    if (
      (p1.state === 'LIGHT_ATTACK' ||
        p1.state === 'COMBO_1' ||
        p1.state === 'COMBO_2' ||
        p1.state === 'COMBO_3') &&
      (dummyTookHit || p1.stateFrame >= 4)
    ) {
      markDone('light');
    }

    // 3. Heavy Attack
    if ((p1.state === 'HEAVY_ATTACK' || p1.state === 'AIR_ATTACK') && (dummyTookHit || p1.stateFrame >= 5)) {
      markDone('heavy');
    }

    // 4. Block / Shield
    if (p1.state === 'PARRY_FLASH') {
      markDone('block');
    } else if (p1.state === 'BLOCK') {
      this.blockHoldFrames++;
      if (this.blockHoldFrames >= 12) {
        markDone('block');
      }
    } else {
      this.blockHoldFrames = 0;
    }

    // 5. Throw / Grab
    if (p1.state === 'THROW' && dummy.state === 'THROWN') {
      markDone('throw');
    }

    // 6. Special Move
    if (p1.state === 'SPECIAL') {
      markDone('special');
    }

    this.prevDummyHp = dummy.health;

    if (changed) {
      this.onChanged();
      if (this.isComplete && !this.completedNotified) {
        this.completedNotified = true;
        markTutorialCompleted();
        this.onComplete();
      }
    }
  }
}
