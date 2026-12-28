import type { FighterConfig } from '../engine/types';
import { getLevelBadge, renderLevelBadgeHtml } from '../progression/badges';
import {
  BATTLE_PASS_TIERS,
  MAX_BATTLE_PASS_TIER,
  type BattlePassTier,
} from '../progression/battlePass';
import {
  getCharacterWinChallenges,
  WIN_CHALLENGE_TARGET,
} from '../progression/challenges';
import {
  getLevelProgressInfo,
  getSelectedAltSkinId,
  setSelectedAltSkin,
  type ProgressionData,
} from '../progression/progressionStore';
import { resolveSpriteAssetUrl } from '../rendering/spriteLoader';

export type ProgressionTab = 'pass' | 'challenges';
export type ChallengeFilter = 'incomplete' | 'completed';

export interface ProgressionModalOptions {
  progression: ProgressionData;
  roster: FighterConfig[];
  initialTab?: ProgressionTab;
  onChange?: () => void;
  onClose?: () => void;
}

export function openProgressionModal(options: ProgressionModalOptions): {
  element: HTMLDivElement;
  close: () => void;
} {
  let activeTab: ProgressionTab = options.initialTab ?? 'pass';
  let challengeFilter: ChallengeFilter = 'incomplete';
  let searchQuery = '';

  const backdrop = document.createElement('div');
  backdrop.className = 'prog-modal-backdrop';
  backdrop.id = 'progression-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Battle Pass and Challenges');

  const close = () => {
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    options.onClose?.();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const renderTierCard = (entry: BattlePassTier): string => {
    const unlocked = options.progression.level >= entry.tier;
    const reward = entry.reward;
    let bodyHtml = '';

    if (reward.type === 'badge') {
      const badge = getLevelBadge(entry.tier);
      bodyHtml = `
        <div class="bp-reward-art bp-reward-badge" style="--badge-a:${badge.primaryColor};--badge-b:${badge.secondaryColor};--badge-glow:${badge.glowColor};--badge-ink:${badge.textColor}">
          <span class="bp-badge-icon">${reward.icon}</span>
        </div>
        <div class="bp-reward-kind">LEVEL BADGE</div>
        <div class="bp-reward-label">${reward.label}</div>
      `;
    } else if (reward.type === 'altSkin') {
      const fighter = options.roster.find((f) => f.id === reward.fighterId);
      const portraitSrc = resolveSpriteAssetUrl(reward.portrait);
      const selectedSkin = getSelectedAltSkinId(options.progression, reward.fighterId);
      const isEquipped = selectedSkin === reward.skinId;
      bodyHtml = `
        <div class="bp-reward-art bp-reward-skin">
          <img src="${portraitSrc}" alt="${fighter?.name ?? reward.fighterId} ${reward.label}" class="bp-skin-img" />
        </div>
        <div class="bp-reward-kind">${fighter?.name ?? reward.fighterId}</div>
        <div class="bp-reward-label">${reward.label}</div>
        ${
          unlocked
            ? `<button type="button" class="bp-equip-btn ${isEquipped ? 'is-equipped' : ''}" data-equip-fighter="${reward.fighterId}" data-equip-skin="${reward.skinId}">${isEquipped ? 'EQUIPPED' : 'EQUIP'}</button>`
            : ''
        }
      `;
    } else {
      bodyHtml = `
        <div class="bp-reward-art bp-reward-placeholder" aria-hidden="true">
          <span>${reward.label === 'ALT SKIN SLOT' ? '◈' : '•'}</span>
        </div>
        <div class="bp-reward-kind">TIER ${entry.tier}</div>
        <div class="bp-reward-label">${reward.label}</div>
      `;
    }

    return `
      <article class="bp-tier-card ${unlocked ? 'is-unlocked' : 'is-locked'} ${reward.type === 'badge' ? 'is-milestone' : ''} ${reward.type === 'altSkin' ? 'is-altskin' : ''} ${entry.tier === options.progression.level ? 'is-current' : ''}" data-tier="${entry.tier}">
        <div class="bp-tier-head">
          <span class="bp-tier-num">T${entry.tier}</span>
          <span class="bp-tier-state">${unlocked ? 'UNLOCKED ✓' : `LV ${entry.tier}`}</span>
        </div>
        ${bodyHtml}
      </article>
    `;
  };

  const renderChallengesList = (): string => {
    const challenges = getCharacterWinChallenges();
    const q = searchQuery.trim().toLowerCase();

    const filtered = challenges.filter((ch) => {
      const wins = options.progression.characterWins[ch.fighterId] ?? 0;
      const done =
        options.progression.completedChallenges.includes(ch.id) || wins >= ch.targetWins;
      if (challengeFilter === 'incomplete' && done) return false;
      if (challengeFilter === 'completed' && !done) return false;
      if (q && !ch.fighterName.toLowerCase().includes(q) && !ch.label.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      return `<div class="ch-empty-state">${
        challengeFilter === 'completed'
          ? 'No completed character challenges yet — win 3 matches with any fighter!'
          : 'No matching incomplete challenges.'
      }</div>`;
    }

    return filtered
      .map((ch) => {
        const wins = Math.min(WIN_CHALLENGE_TARGET, options.progression.characterWins[ch.fighterId] ?? 0);
        const done =
          options.progression.completedChallenges.includes(ch.id) || wins >= ch.targetWins;
        const pct = Math.round((wins / ch.targetWins) * 100);
        return `
          <div class="ch-row ${done ? 'is-complete' : ''}" data-challenge-id="${ch.id}">
            <div class="ch-row-top">
              <span class="ch-row-name">${ch.label}</span>
              <span class="ch-row-reward">+${ch.xpReward} XP</span>
            </div>
            <div class="ch-row-bottom">
              <div class="ch-bar-track" aria-label="${wins} of ${ch.targetWins} wins">
                <div class="ch-bar-fill" style="width:${pct}%"></div>
              </div>
              <span class="ch-progress-label">${done ? 'COMPLETE ✓' : `${wins}/${ch.targetWins}`}</span>
            </div>
          </div>
        `;
      })
      .join('');
  };

  const render = () => {
    const info = getLevelProgressInfo(options.progression.totalXp);
    const pct = Math.round(info.progressRatio * 100);
    const allChallenges = getCharacterWinChallenges();
    const completedCount = allChallenges.filter(
      (c) =>
        options.progression.completedChallenges.includes(c.id) ||
        (options.progression.characterWins[c.fighterId] ?? 0) >= c.targetWins
    ).length;

    backdrop.innerHTML = `
      <div class="prog-modal-card">
        <header class="prog-modal-header">
          <div class="prog-modal-identity">
            ${renderLevelBadgeHtml(info.level, { showTierLabel: true })}
            <div class="prog-modal-xp-meta">
              <div class="prog-modal-xp-text">
                ${
                  info.isMaxLevel
                    ? `<strong>MAX LEVEL ${MAX_BATTLE_PASS_TIER}</strong> • ${options.progression.totalXp.toLocaleString()} XP`
                    : `<span>${info.xpInLevel} / ${info.xpNeeded} XP</span> <span class="prog-next-lv">→ LV ${info.level + 1}</span>`
                }
              </div>
              <div class="prog-modal-xp-bar">
                <div class="prog-modal-xp-fill" style="width:${pct}%"></div>
              </div>
            </div>
          </div>
          <button type="button" id="prog-modal-close-btn" class="arcade-btn arcade-btn-ghost compact-btn" aria-label="Close">✕</button>
        </header>

        <div class="prog-tabs" role="tablist">
          <button type="button" role="tab" id="prog-tab-pass" class="prog-tab-btn ${activeTab === 'pass' ? 'is-active' : ''}" aria-selected="${activeTab === 'pass'}">
            BATTLE PASS (1–50)
          </button>
          <button type="button" role="tab" id="prog-tab-challenges" class="prog-tab-btn ${activeTab === 'challenges' ? 'is-active' : ''}" aria-selected="${activeTab === 'challenges'}">
            CHALLENGES (${completedCount}/${allChallenges.length})
          </button>
        </div>

        <div class="prog-modal-body">
          ${
            activeTab === 'pass'
              ? `
                <div class="bp-track-note">
                  Unlocked Tiers: <strong>${options.progression.level} / ${MAX_BATTLE_PASS_TIER}</strong> • Cosmetics only — all fighters stay unlocked!
                </div>
                <div class="bp-track-scroll" id="bp-track-scroll">
                  ${BATTLE_PASS_TIERS.map(renderTierCard).join('')}
                </div>
              `
              : `
                <div class="ch-controls-bar">
                  <div class="ch-filter-group" role="group" aria-label="Challenge filter">
                    <button type="button" id="ch-filter-incomplete" class="mode-btn ${challengeFilter === 'incomplete' ? 'is-active' : ''}">
                      INCOMPLETE (${allChallenges.length - completedCount})
                    </button>
                    <button type="button" id="ch-filter-completed" class="mode-btn ${challengeFilter === 'completed' ? 'is-active' : ''}">
                      COMPLETED (${completedCount})
                    </button>
                  </div>
                  <input
                    type="search"
                    id="ch-search-input"
                    class="ch-search-input"
                    placeholder="Search fighter..."
                    value="${searchQuery.replace(/"/g, '&quot;')}"
                    autocomplete="off"
                  />
                </div>
                <div class="ch-list-scroll" id="ch-list-scroll">
                  ${renderChallengesList()}
                </div>
              `
          }
        </div>
      </div>
    `;

    backdrop.querySelector('#prog-modal-close-btn')?.addEventListener('click', close);
    backdrop.querySelector('#prog-tab-pass')?.addEventListener('click', () => {
      activeTab = 'pass';
      render();
    });
    backdrop.querySelector('#prog-tab-challenges')?.addEventListener('click', () => {
      activeTab = 'challenges';
      render();
    });

    if (activeTab === 'pass') {
      backdrop.querySelectorAll<HTMLButtonElement>('button[data-equip-fighter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const fighterId = btn.dataset.equipFighter;
          const skinId = btn.dataset.equipSkin;
          if (!fighterId || !skinId) return;
          const current = getSelectedAltSkinId(options.progression, fighterId);
          setSelectedAltSkin(options.progression, fighterId, current === skinId ? null : skinId);
          options.onChange?.();
          render();
        });
      });

      const currentCard = backdrop.querySelector('.bp-tier-card.is-current') as HTMLElement | null;
      if (currentCard) {
        window.requestAnimationFrame(() => {
          currentCard.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
        });
      }
    } else {
      backdrop.querySelector('#ch-filter-incomplete')?.addEventListener('click', () => {
        challengeFilter = 'incomplete';
        render();
      });
      backdrop.querySelector('#ch-filter-completed')?.addEventListener('click', () => {
        challengeFilter = 'completed';
        render();
      });
      const searchEl = backdrop.querySelector('#ch-search-input') as HTMLInputElement | null;
      searchEl?.addEventListener('input', () => {
        searchQuery = searchEl.value;
        const listEl = backdrop.querySelector('#ch-list-scroll');
        if (listEl) {
          listEl.innerHTML = renderChallengesList();
        }
      });
    }
  };

  render();
  return { element: backdrop, close };
}
