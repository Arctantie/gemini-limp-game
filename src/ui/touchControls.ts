import type { InputManager, VirtualAction } from '../input/inputManager';

/**
 * Multi-touch virtual arcade controls built with Pointer Events.
 * Tracks active pointerIds independently per button so simultaneous
 * movement + jump + attack / special works cleanly on mobile screens.
 */
export class TouchControls {
  public readonly element: HTMLDivElement;
  private readonly input: InputManager;
  private readonly pointerToAction = new Map<number, { action: VirtualAction; btn: HTMLButtonElement }>();
  private readonly actionPointerCounts: Record<VirtualAction, number> = {
    left: 0,
    right: 0,
    jump: 0,
    light: 0,
    heavy: 0,
    block: 0,
    special: 0,
  };
  private readonly onFirstInteraction: () => void;

  constructor(input: InputManager, onFirstInteraction: () => void) {
    this.input = input;
    this.onFirstInteraction = onFirstInteraction;

    this.element = document.createElement('div');
    this.element.className = 'touch-controls';
    this.element.id = 'touch-controls-overlay';
    this.element.setAttribute('aria-label', 'Touch Arcade Controls');

    // Left cluster: movement + jump
    const leftCluster = document.createElement('div');
    leftCluster.className = 'touch-cluster touch-cluster-left';

    const dpadTop = document.createElement('div');
    dpadTop.className = 'touch-dpad-top';
    dpadTop.appendChild(this.createButton('jump', '▲', 'JUMP', 'touch-btn touch-btn-jump'));

    const dpadRow = document.createElement('div');
    dpadRow.className = 'touch-dpad-row';
    dpadRow.appendChild(this.createButton('left', '◀', 'LEFT', 'touch-btn touch-btn-dir'));
    dpadRow.appendChild(this.createButton('right', '▶', 'RIGHT', 'touch-btn touch-btn-dir'));

    leftCluster.appendChild(dpadTop);
    leftCluster.appendChild(dpadRow);

    // Right cluster: Light, Heavy, Block, Special
    const rightCluster = document.createElement('div');
    rightCluster.className = 'touch-cluster touch-cluster-right';

    const topActions = document.createElement('div');
    topActions.className = 'touch-action-row';
    topActions.appendChild(this.createButton('special', '★', 'SP', 'touch-btn touch-btn-special'));
    topActions.appendChild(this.createButton('heavy', 'K', 'KICK', 'touch-btn touch-btn-heavy'));

    const bottomActions = document.createElement('div');
    bottomActions.className = 'touch-action-row';
    bottomActions.appendChild(this.createButton('block', 'B', 'BLK', 'touch-btn touch-btn-block'));
    bottomActions.appendChild(this.createButton('light', 'P', 'PUNCH', 'touch-btn touch-btn-light'));

    rightCluster.appendChild(topActions);
    rightCluster.appendChild(bottomActions);

    this.element.appendChild(leftCluster);
    this.element.appendChild(rightCluster);
  }

  public reset(): void {
    for (const { btn } of this.pointerToAction.values()) {
      btn.classList.remove('is-pressed');
    }
    this.pointerToAction.clear();
    (Object.keys(this.actionPointerCounts) as VirtualAction[]).forEach((action) => {
      this.actionPointerCounts[action] = 0;
      this.input.setVirtualAction(action, false);
    });
  }

  private createButton(
    action: VirtualAction,
    glyph: string,
    sublabel: string,
    className: string
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `touch-btn-${action}`;
    btn.className = className;
    btn.setAttribute('aria-label', sublabel);
    btn.innerHTML = `<span class="touch-glyph">${glyph}</span><span class="touch-sub">${sublabel}</span>`;

    btn.addEventListener('contextmenu', (e) => e.preventDefault());

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onFirstInteraction();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
      if (this.pointerToAction.has(e.pointerId)) return;
      this.pointerToAction.set(e.pointerId, { action, btn });
      this.actionPointerCounts[action]++;
      this.input.setVirtualAction(action, true);
      btn.classList.add('is-pressed');
    });

    const release = (e: PointerEvent) => {
      const entry = this.pointerToAction.get(e.pointerId);
      if (!entry) return;
      this.pointerToAction.delete(e.pointerId);
      this.actionPointerCounts[entry.action] = Math.max(0, this.actionPointerCounts[entry.action] - 1);
      if (this.actionPointerCounts[entry.action] === 0) {
        this.input.setVirtualAction(entry.action, false);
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
  const narrowViewport = window.innerWidth <= 900;
  return coarsePointer || hasTouch || narrowViewport;
}
