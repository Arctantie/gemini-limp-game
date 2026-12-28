/**
 * Cross-platform iOS & Android "Add to Home Screen" (PWA) support and smart install reminder.
 * - Captures Android's single-use `beforeinstallprompt` event early on startup.
 * - Detects iPhone/iPad (iOS) vs Android vs Desktop and suppresses reminders on desktop or standalone mode.
 * - Triggers once on first launch (before Tutorial), once after finishing the Tutorial, and after every 4 completed matches.
 */

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export type MobileInstallPlatform = 'ios' | 'android' | 'desktop';

const INSTALLED_KEY = 'aviv_showdown_pwa_installed';
const INITIAL_PROMPT_KEY = 'hasSeenInitialInstallPrompt';
const TUTORIAL_REMINDED_KEY = 'aviv_showdown_pwa_tutorial_reminded';
const FIRST_MATCH_REMINDED_KEY = 'aviv_showdown_pwa_first_match_reminded';
const MATCHES_SINCE_KEY = 'aviv_showdown_pwa_matches_since';
const MATCHES_PER_REMINDER = 4;

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let listenersAttached = false;

export function initInstallPromptListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    markAppInstalled();
  });
}

export function isAppInstalledFlag(): boolean {
  try {
    return window.localStorage.getItem(INSTALLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markAppInstalled(): void {
  try {
    window.localStorage.setItem(INSTALLED_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  return false;
}

export function detectMobileInstallPlatform(): MobileInstallPlatform {
  if (typeof window === 'undefined') return 'desktop';
  const ua = window.navigator.userAgent || '';
  if (/iPhone|iPod/i.test(ua)) return 'ios';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && (window.navigator.maxTouchPoints ?? 0) > 1)) {
    return 'ios';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function canShowInstallReminder(): boolean {
  if (isAppInstalledFlag()) return false;
  if (isRunningStandalone()) return false;
  const platform = detectMobileInstallPlatform();
  return platform === 'ios' || platform === 'android';
}

function getMatchesSincePrompt(): number {
  try {
    const raw = Number(window.localStorage.getItem(MATCHES_SINCE_KEY) ?? '0');
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
  } catch {
    return 0;
  }
}

function setMatchesSincePrompt(count: number): void {
  try {
    window.localStorage.setItem(MATCHES_SINCE_KEY, String(Math.max(0, Math.floor(count))));
  } catch {
    // Ignore storage errors
  }
}

function hasFirstMatchReminded(): boolean {
  try {
    return window.localStorage.getItem(FIRST_MATCH_REMINDED_KEY) === 'true';
  } catch {
    return false;
  }
}

function markFirstMatchReminded(): void {
  try {
    window.localStorage.setItem(FIRST_MATCH_REMINDED_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

export function hasSeenInitialInstallPrompt(): boolean {
  try {
    return window.localStorage.getItem(INITIAL_PROMPT_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markInitialInstallPromptSeen(): void {
  try {
    window.localStorage.setItem(INITIAL_PROMPT_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Called on first launch (before the Tutorial prompt).
 * Fires once on eligible non-standalone mobile browsers (iPhone / Android).
 */
export function maybeShowInitialInstallReminder(onClose?: () => void): boolean {
  if (!canShowInstallReminder()) return false;
  if (hasSeenInitialInstallPrompt()) return false;
  markInitialInstallPromptSeen();
  openInstallReminderModal(onClose);
  return true;
}

/**
 * Called when the player completes or finishes the Interactive Tutorial.
 * Fires the install reminder once (persisted in localStorage) on eligible mobile browsers.
 */
export function maybeShowInstallReminderAfterTutorial(onClose?: () => void): boolean {
  if (!canShowInstallReminder()) return false;
  try {
    if (window.localStorage.getItem(TUTORIAL_REMINDED_KEY) === 'true') {
      return false;
    }
    window.localStorage.setItem(TUTORIAL_REMINDED_KEY, 'true');
  } catch {
    return false;
  }
  setMatchesSincePrompt(0);
  openInstallReminderModal(onClose);
  return true;
}

/**
 * Records a completed non-tutorial match and returns true if a reminder should be shown
 * (first completed non-tutorial match, or every 4 completed matches thereafter).
 */
export function recordCompletedMatchForInstallReminder(): boolean {
  const next = getMatchesSincePrompt() + 1;
  setMatchesSincePrompt(next);
  if (!canShowInstallReminder()) return false;
  return !hasFirstMatchReminded() || next >= MATCHES_PER_REMINDER;
}

/**
 * Shows the reminder if a first-match or 4-match threshold is pending and the device is eligible.
 */
export function maybeShowPendingMatchInstallReminder(onClose?: () => void): boolean {
  if (!canShowInstallReminder()) return false;
  const shouldShowForFirstMatch = !hasFirstMatchReminded() && getMatchesSincePrompt() >= 1;
  const shouldShowForCadence = getMatchesSincePrompt() >= MATCHES_PER_REMINDER;
  if (!shouldShowForFirstMatch && !shouldShowForCadence) return false;
  markFirstMatchReminded();
  setMatchesSincePrompt(0);
  openInstallReminderModal(onClose);
  return true;
}

export function openInstallReminderModal(onClose?: () => void): () => void {
  const existing = document.getElementById('install-reminder-modal');
  existing?.remove();

  const platform = detectMobileInstallPlatform();
  const hasOneTapAndroid = platform === 'android' && deferredInstallPrompt !== null;
  const iconSrc = platform === 'ios' ? '/icons/apple-touch-icon.png' : '/icons/icon-192.png';

  const benefitCopyHtml = `
    <p class="install-copy">
      Adding <strong>Aviv Showdown</strong> to your Home Screen <strong>improves the experience</strong> with fullscreen landscape play, no browser bars, faster launch, and cleaner controls.
    </p>
  `;

  const bodyHtml =
    platform === 'ios'
      ? `
        ${benefitCopyHtml}
        <div class="install-steps">
          <div class="install-step">
            <span class="install-step-num">1</span>
            <span>Tap the <strong>Share</strong> icon <span class="ios-share-glyph" aria-label="Share icon">⎋</span> (<kbd>↑</kbd> inside a square) in Safari</span>
          </div>
          <div class="install-step">
            <span class="install-step-num">2</span>
            <span>Scroll &amp; tap <strong>"Add to Home Screen"</strong></span>
          </div>
        </div>
      `
      : hasOneTapAndroid
        ? benefitCopyHtml
        : `
          ${benefitCopyHtml}
          <div class="install-steps">
            <div class="install-step">
              <span class="install-step-num">1</span>
              <span>Tap the browser menu button (<strong>⋮</strong>)</span>
            </div>
            <div class="install-step">
              <span class="install-step-num">2</span>
              <span>Tap <strong>"Install"</strong> or <strong>"Add to Home Screen"</strong></span>
            </div>
          </div>
        `;

  const overlay = document.createElement('div');
  overlay.id = 'install-reminder-modal';
  overlay.className = 'modal-backdrop';
  overlay.innerHTML = `
    <div class="modal-card install-reminder-card" role="dialog" aria-modal="true" aria-labelledby="install-modal-title">
      <div class="install-card-head">
        <img src="${iconSrc}" alt="Aviv Showdown App Icon" class="install-app-icon" width="60" height="60" />
        <div class="install-head-text">
          <div class="brand-badge">FULLSCREEN WEB APP</div>
          <h2 id="install-modal-title" class="install-modal-title">ADD TO HOME SCREEN</h2>
        </div>
      </div>

      ${bodyHtml}

      <div class="install-modal-actions">
        ${
          hasOneTapAndroid
            ? `<button type="button" id="install-one-tap-btn" class="arcade-btn arcade-btn-primary">⬇ INSTALL APP</button>`
            : ''
        }
        <button type="button" id="install-dismiss-btn" class="arcade-btn ${hasOneTapAndroid ? 'arcade-btn-ghost' : 'arcade-btn-primary'}">GOT IT</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => {
    setMatchesSincePrompt(0);
    overlay.remove();
    onClose?.();
  };

  overlay.querySelector('#install-dismiss-btn')?.addEventListener('click', close);

  overlay.querySelector('#install-one-tap-btn')?.addEventListener('click', async () => {
    const evt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    if (!evt) {
      close();
      return;
    }
    try {
      await evt.prompt();
      const choice = await evt.userChoice;
      if (choice.outcome === 'accepted') {
        markAppInstalled();
      }
    } catch {
      // Prompt dismissed or unavailable
    }
    close();
  });

  return close;
}
