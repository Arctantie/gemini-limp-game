import { renderLevelBadgeHtml } from '../progression/badges';
import {
  getLevelProgressInfo,
  MAX_ACCOUNT_LEVEL,
  type MatchXpOutcome,
} from '../progression/progressionStore';

/**
 * Renders the compact Post-Match XP Summary (breakdown lines, animated XP bar,
 * and LEVEL UP! / MAX LEVEL 50 banner) inside the target container.
 */
export function renderXpFeedback(container: HTMLElement, outcome: MatchXpOutcome): void {
  const prevInfo = getLevelProgressInfo(outcome.previousXp);
  const newInfo = getLevelProgressInfo(outcome.newXp);
  const startPct = outcome.leveledUp
    ? 0
    : Math.max(0, Math.min(100, Math.round(prevInfo.progressRatio * 100)));
  const endPct = Math.max(0, Math.min(100, Math.round(newInfo.progressRatio * 100)));

  const bannerHtml = outcome.leveledUp
    ? `<div class="xp-levelup-banner" role="status">
         <span class="xp-levelup-spark" aria-hidden="true">★</span>
         ${
           outcome.isMaxLevel
             ? `MAX LEVEL ${MAX_ACCOUNT_LEVEL}!`
             : `LEVEL UP! LV ${outcome.previousLevel} → LV ${outcome.newLevel}`
         }
         <span class="xp-levelup-spark" aria-hidden="true">★</span>
       </div>`
    : outcome.isMaxLevel
      ? `<div class="xp-max-banner">MAX LEVEL ${MAX_ACCOUNT_LEVEL}</div>`
      : '';

  container.innerHTML = `
    <div class="xp-summary-box ${outcome.leveledUp ? 'has-levelup' : ''}">
      ${bannerHtml}
      <div class="xp-summary-top">
        <div class="xp-summary-badge">
          ${renderLevelBadgeHtml(newInfo.level, { compact: true })}
        </div>
        <div class="xp-summary-total">+${outcome.xpEarned} XP</div>
      </div>

      <div class="xp-breakdown-list">
        ${outcome.breakdown
          .map(
            (line) => `
              <div class="xp-breakdown-item is-${line.kind}">
                <span class="xp-b-label">${line.label}</span>
                <span class="xp-b-amt">+${line.amount} XP</span>
              </div>
            `
          )
          .join('')}
      </div>

      <div class="xp-bar-wrap">
        <div class="xp-bar-labels">
          <span>LV ${newInfo.level}</span>
          <span>${
            newInfo.isMaxLevel
              ? 'MAX'
              : `${newInfo.xpInLevel} / ${newInfo.xpNeeded} XP → LV ${newInfo.level + 1}`
          }</span>
        </div>
        <div class="xp-bar-track">
          <div class="xp-bar-fill" style="width:${startPct}%"></div>
        </div>
      </div>
    </div>
  `;

  const fillEl = container.querySelector('.xp-bar-fill') as HTMLElement | null;
  if (fillEl) {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        fillEl.style.width = `${endPct}%`;
      });
    });
  }
}
