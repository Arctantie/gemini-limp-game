/**
 * Paste your anonymous Google Form share URL here once created.
 * When set, clicking "MESSAGE CREATOR" on the main menu opens this URL directly in a new tab.
 * Recommended Form setup:
 *   - 1 question: "whats your message?" (Paragraph / Short answer)
 *   - Settings -> Responses -> Collect email addresses: Do not collect
 *   - Settings -> Responses -> Limit to 1 response: OFF
 */
export const MESSAGE_CREATOR_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSei5UR9ViYKl9FLZSLNaGFr8Eqv4Gaz9lwHpyby_K1BsRWvPA/viewform?usp=publish-editor';

export interface MessageCreatorModalOptions {
  onClose?: () => void;
}

export function openMessageCreatorAction(opts: MessageCreatorModalOptions = {}): void {
  if (MESSAGE_CREATOR_FORM_URL.trim().length > 0) {
    window.open(MESSAGE_CREATOR_FORM_URL.trim(), '_blank', 'noopener,noreferrer');
    return;
  }

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'message-creator-modal';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Message the Creator');

  backdrop.innerHTML = `
    <div class="modal-card message-modal-card">
      <div class="modal-header">
        <h2>✉ MESSAGE THE CREATOR</h2>
        <button type="button" id="msg-modal-close-btn" class="icon-btn" aria-label="Close">✕</button>
      </div>
      <div class="modal-body">
        <p class="controls-tip" style="font-size:18px;color:#e2e8f0;">
          Link your anonymous Google Form so players can send you unlimited messages straight from this button!
        </p>
        <div class="controls-sheet">
          <h3 class="controls-sheet-title">10-SECOND SETUP</h3>
          <ol class="message-setup-steps">
            <li>Click <strong>Create Google Form</strong> below.</li>
            <li>Add 1 question: <kbd>whats your message?</kbd></li>
            <li>In <strong>Settings → Responses</strong>: turn <strong>Collect email addresses</strong> to <em>Do not collect</em> and leave <strong>Limit to 1 response</strong> <em>OFF</em>.</li>
            <li>Click <strong>Send / Share → Copy link</strong> and paste the URL in chat so it gets linked here permanently.</li>
          </ol>
        </div>
        <div class="message-modal-actions">
          <a href="https://forms.new" target="_blank" rel="noopener noreferrer" class="arcade-btn arcade-btn-primary">
            CREATE GOOGLE FORM ↗
          </a>
          <button type="button" id="msg-modal-done-btn" class="arcade-btn arcade-btn-ghost">CLOSE</button>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    window.removeEventListener('keydown', onKeyDown, true);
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

  backdrop.querySelector('#msg-modal-close-btn')?.addEventListener('click', close);
  backdrop.querySelector('#msg-modal-done-btn')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  window.addEventListener('keydown', onKeyDown, true);

  document.body.appendChild(backdrop);
}
