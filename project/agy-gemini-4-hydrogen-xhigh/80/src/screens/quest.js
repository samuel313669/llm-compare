import {
  computePartyPower,
  DIFFICULTY_TIERS,
  ELEMENT_META,
  QUESTS,
  RARITY_META,
} from '../data.js';
import { elementIcon, itemIcon, questTypeIcon, rarityChevronSvg } from '../icons.js';

export function renderQuestScreen(root, state, actions) {
  const qState = state.quest || { difficulty: 'extreme', selectedQuestId: 'q-ext-1' };
  const tierQuests = QUESTS.filter((q) => q.difficulty === qState.difficulty);
  const selectedQuest = tierQuests.find((q) => q.id === qState.selectedQuestId) || tierQuests[0] || QUESTS[0];

  const partyIds = state.partyIds || ['erin', 'rock', 'shea', 'bardo'];
  const partyPower = computePartyPower(partyIds, state.charCustomizations || {});
  const powerDelta = partyPower - selectedQuest.recPower;
  const isDeficit = powerDelta < 0;
  const ratioPct = Math.min(100, Math.round((partyPower / Math.max(1, selectedQuest.recPower)) * 75));

  const bossEl = ELEMENT_META[selectedQuest.bossElement];
  const weakEl = ELEMENT_META[selectedQuest.weakness];

  root.innerHTML = `
    <section class="screen-view screen-quest" aria-label="任务柜台">
      <header class="hud-topbar">
        <div class="hud-title-block">
          <h1>任务柜台</h1>
          <span class="hud-title-sub">QUEST COUNTER // 空行者公会委托</span>
        </div>

        <div class="quest-tier-bar" role="tablist" aria-label="任务难度分档">
          ${DIFFICULTY_TIERS.map(
            (tier) => `
              <button
                type="button"
                role="tab"
                class="tier-btn"
                aria-selected="${qState.difficulty === tier.id}"
                data-action="quest-tier"
                data-tier="${tier.id}"
                data-tour-target="tier-${tier.id}"
              >
                <span>${tier.cn}</span>
                <span style="font-family: var(--font-mono); font-size: 11px; opacity: 0.72;">${tier.en}</span>
              </button>
            `
          ).join('')}
        </div>
      </header>

      <div class="quest-layout">
        <div class="quest-list-col" role="listbox" aria-label="可选任务列表">
          ${tierQuests
            .map((q) => {
              const mr = q.mainReward;
              const rar = RARITY_META[mr.rarity];
              const isSel = q.id === selectedQuest.id;
              return `
                <button
                  type="button"
                  role="option"
                  class="quest-entry-btn"
                  aria-selected="${isSel}"
                  data-action="quest-select"
                  data-quest-id="${q.id}"
                  data-tour-target="quest-${q.id}"
                >
                  <div style="width: 52px; height: 52px; display: grid; place-items: center; background: rgba(7, 15, 29, 0.9); border: 1px solid var(--gold-line); color: var(--gold-bright);">
                    ${questTypeIcon(q.type, 30)}
                  </div>
                  <div>
                    <div class="quest-entry-name">${q.name}</div>
                    <div class="quest-entry-meta">
                      <span style="color: var(--sky-accent); font-weight: 700;">${q.typeName}</span>
                      <span>地点：${q.location}</span>
                    </div>
                  </div>
                  <div class="quest-entry-right">
                    <div class="quest-pwr-tag tabular">推荐战力 ${q.recPower.toLocaleString()}</div>
                    <span class="rarity-badge" data-rarity="${mr.rarity}">
                      ${rarityChevronSvg(mr.rarity, 13)}
                      <span>${rar.cn} · ${mr.name}</span>
                    </span>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>

        <article class="game-plate game-plate--gold quest-detail-panel" aria-label="任务详情">
          <div>
            <div class="quest-detail-header">
              <div>
                <div style="font-size: 13px; letter-spacing: 0.16em; color: var(--sky-accent); margin-bottom: 6px;">
                  ${selectedQuest.typeName} · ${selectedQuest.location}
                </div>
                <h2 class="quest-detail-title">${selectedQuest.name}</h2>
              </div>
              <span class="rarity-badge" data-rarity="${selectedQuest.difficulty === 'legend' || selectedQuest.difficulty === 'extreme' ? 'gold' : selectedQuest.difficulty === 'hard' ? 'silver' : 'copper'}">
                ${DIFFICULTY_TIERS.find((d) => d.id === selectedQuest.difficulty)?.cn}
              </span>
            </div>

            <p style="margin: 16px 0 18px; font-size: 17px; line-height: 1.68; color: var(--text-silver);">
              ${selectedQuest.objective}
            </p>

            <div class="quest-boss-banner" style="margin-bottom: 18px;">
              <div>
                <div class="quest-boss-label">讨伐目标 // TARGET BEHEMOTH (Lv.${selectedQuest.bossLevel})</div>
                <div class="quest-boss-name">${selectedQuest.bossName}</div>
              </div>
              <div style="display: flex; align-items: center; gap: 10px;">
                <span class="elem-badge" data-element="${selectedQuest.bossElement}">
                  ${elementIcon(selectedQuest.bossElement, 16)}
                  <span>属性：${bossEl.cn}</span>
                </span>
                <span class="elem-badge" data-element="${selectedQuest.weakness}">
                  ${elementIcon(selectedQuest.weakness, 16)}
                  <span>弱点：${weakEl.cn}</span>
                </span>
              </div>
            </div>

            <div style="font-size: 14px; letter-spacing: 0.14em; color: var(--gold-bright); margin-bottom: 10px;">
              可能获得的报酬 // POSSIBLE REWARDS
            </div>
            <div class="quest-rewards-grid">
              ${selectedQuest.rewards
                .map(
                  (rw) => `
                  <div class="quest-reward-item" data-rarity="${rw.rarity}">
                    <span style="color: var(--rar-color); display: inline-flex;">${itemIcon(rw.icon, 20)}</span>
                    <span style="font-size: 15px; font-weight: 700; color: var(--text-ivory); flex: 1;">${rw.name}</span>
                    <span style="color: var(--rar-color); font-size: 12px; font-weight: 700;">${RARITY_META[rw.rarity].cn}</span>
                  </div>
                `
                )
                .join('')}
            </div>
          </div>

          <div class="power-compare-box">
            <div class="power-compare-row">
              <div>
                <span style="font-size: 14px; color: var(--text-muted);">推荐战力：</span>
                <strong class="tabular" style="font-size: 22px; color: var(--text-ivory);">${selectedQuest.recPower.toLocaleString()}</strong>
              </div>
              <div>
                <span style="font-size: 14px; color: var(--text-muted);">当前队伍战力：</span>
                <strong class="tabular" style="font-size: 24px; color: ${isDeficit ? 'var(--text-down)' : 'var(--text-up)'};">${partyPower.toLocaleString()}</strong>
                <span class="tabular" style="margin-left: 8px; font-size: 15px; font-weight: 700; color: ${isDeficit ? 'var(--text-down)' : 'var(--text-up)'};">
                  (${powerDelta >= 0 ? '+' : ''}${powerDelta.toLocaleString()})
                </span>
              </div>
            </div>
            <div class="power-bar-track">
              <div class="power-bar-fill ${isDeficit ? 'is-deficit' : ''}" style="width: ${ratioPct}%;"></div>
            </div>
          </div>
        </article>
      </div>

      <footer class="hud-footer-prompts">
        <div class="prompt-legend">
          <button type="button" class="game-btn game-btn--ghost" data-action="quest-back" data-tour-target="quest-back-btn">
            <kbd class="game-keycap">Esc</kbd> 返回剧情
          </button>
          <span class="prompt-legend-item"><kbd class="game-keycap">1–4</kbd> 切换难度</span>
        </div>
        <button type="button" class="game-btn game-btn--primary" data-action="quest-depart" data-tour-target="quest-depart-btn">
          <span>出发 · 前往编队整备</span>
          <span aria-hidden="true">▶</span>
        </button>
      </footer>
    </section>
  `;

  if (actions) {
    root.querySelectorAll('[data-action="quest-tier"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.setDifficulty(btn.getAttribute('data-tier')));
    });
    root.querySelectorAll('[data-action="quest-select"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.selectQuest(btn.getAttribute('data-quest-id')));
    });
    root.querySelector('[data-action="quest-depart"]')?.addEventListener('click', () => actions.departQuest(selectedQuest.id));
    root.querySelector('[data-action="quest-back"]')?.addEventListener('click', actions.backToStory);
  }
}
