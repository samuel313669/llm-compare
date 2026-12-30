// 4.2 任务柜台 (Quest Counter): Difficulty Tiers (普通/困难/极难/传说), Quest List,
// Selected Quest Details (Objective, Rewards, Boss Name & Element/Weakness), Squad vs Recommended Power Comparison, & Depart Button.

import { QUEST_TIERS, QUESTS } from '../data/gameData.js';
import { svgElementIcon, svgQuestTypeIcon, svgRarityBadge, svgSigilIcon, ELEMENT_META } from '../ui/icons.js';
import { sfx } from '../audio/soundEngine.js';

export class QuestScreen {
  constructor(rootEl, app) {
    this.root = rootEl;
    this.app = app;
    this.mountedKey = '';
  }

  render(state, _sceneTime) {
    const squadPower = this.app.getTotalSquadPower();
    const key = `${state.questTier}|${state.selectedQuestId}|${squadPower}`;
    if (this.mountedKey !== key) {
      this.mountedKey = key;
      this.buildDom(state, squadPower);
    }
  }

  buildDom(state, squadPower) {
    const tierQuests = QUESTS.filter((q) => q.tier === state.questTier);
    const activeQuest =
      QUESTS.find((q) => q.id === state.selectedQuestId) || tierQuests[0] || QUESTS[0];

    const diffDelta = squadPower - activeQuest.recPower;
    const powerRatio = Math.min(100, Math.round((squadPower / Math.max(1, activeQuest.recPower * 1.25)) * 100));
    const recMarkerPct = Math.min(95, Math.round((activeQuest.recPower / Math.max(1, activeQuest.recPower * 1.25)) * 100));
    const isSufficient = diffDelta >= 0;

    const bossEl = ELEMENT_META[activeQuest.boss.element] || ELEMENT_META.fire;
    const weakEl = ELEMENT_META[activeQuest.boss.weakness] || ELEMENT_META.water;

    this.root.innerHTML = `
      <div class="screen-inner quest-screen">
        <!-- Header Bar -->
        <header class="screen-header">
          <div class="header-left">
            <button type="button" class="nav-back-btn" data-action="back" data-tour-id="quest-back">
              <span class="key-cap">Esc</span><span>返回</span>
            </button>
            <div class="screen-title-block">
              <span class="screen-kicker">SKYFARER GUILD · QUEST COUNTER</span>
              <h1 class="screen-title">空行者任务柜台</h1>
            </div>
          </div>

          <div class="header-squad-summary">
            <span class="summary-label">当前编队总战力</span>
            <strong class="summary-power">${squadPower.toLocaleString()}</strong>
          </div>
        </header>

        <!-- Difficulty Tier Seals (普通 / 困难 / 极难 / 传说) -->
        <div class="quest-tier-rail" role="tablist" aria-label="任务难度分档">
          ${QUEST_TIERS.map(
            (tier) => `
              <button
                type="button"
                class="tier-seal-btn tier-${tier.id} ${state.questTier === tier.id ? 'is-active' : ''}"
                data-tier="${tier.id}"
                data-tour-id="tier-${tier.id}"
              >
                <span class="tier-rank-code">${tier.rankCode}</span>
                <span class="tier-name-cn">${tier.name}</span>
                <span class="tier-name-en">${tier.en}</span>
              </button>
            `
          ).join('')}
        </div>

        <!-- Main Two-Column Tactical Board -->
        <div class="quest-main-layout">
          <!-- Left: Quest Banners List -->
          <div class="quest-list-pane">
            <div class="pane-section-caption">
              <span>◆ 可承接委托列表（${tierQuests.length} 项）</span>
              <span>点击条目检视讨伐情报</span>
            </div>
            <div class="quest-banner-list">
              ${tierQuests
                .map((q) => {
                  const sel = q.id === activeQuest.id;
                  return `
                    <button
                      type="button"
                      class="quest-item-banner ${sel ? 'is-selected' : ''}"
                      data-quest-id="${q.id}"
                      data-tour-id="quest-${q.id}"
                    >
                      <div class="q-item-icon">${svgQuestTypeIcon(q.type, 34)}</div>
                      <div class="q-item-main">
                        <div class="q-item-top">
                          <span class="q-type-tag">${q.type}</span>
                          <span class="q-loc-tag">${q.location}</span>
                        </div>
                        <div class="q-item-title">${q.name}</div>
                        <div class="q-item-reward-row">
                          <span class="q-reward-lbl">主要奖励：</span>
                          ${svgRarityBadge(q.mainReward.rarity)}
                          <span class="q-reward-name">${q.mainReward.name}</span>
                        </div>
                      </div>
                      <div class="q-item-power">
                        <span class="rec-lbl">推荐战力</span>
                        <strong class="rec-val">${q.recPower.toLocaleString()}</strong>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>

          <!-- Right: Selected Quest Detail Briefing -->
          <div class="quest-detail-pane">
            <div class="detail-header-banner">
              <div class="detail-head-meta">
                <span class="detail-tier-chip tier-${activeQuest.tier}">
                  ${QUEST_TIERS.find((t) => t.id === activeQuest.tier)?.name || '极难'}委托
                </span>
                <span class="detail-type-text">${svgQuestTypeIcon(activeQuest.type, 18)} ${activeQuest.type}</span>
                <span class="detail-loc-text">◆ ${activeQuest.location}</span>
              </div>
              <h2 class="detail-quest-title">${activeQuest.name}</h2>
            </div>

            <!-- Boss Intelligence Plate -->
            <div class="detail-boss-plate">
              <div class="boss-plate-left">
                <span class="plate-sub">讨伐目标首领 · TARGET BOSS</span>
                <strong class="boss-plate-name">${activeQuest.boss.name}</strong>
              </div>
              <div class="boss-plate-elements">
                <div class="el-chip">
                  <span>首领属性</span>
                  ${svgElementIcon(activeQuest.boss.element, 24)}
                  <strong style="color:${bossEl.bright}">${bossEl.name}</strong>
                </div>
                <div class="el-chip is-weakness">
                  <span>弱点属性</span>
                  ${svgElementIcon(activeQuest.boss.weakness, 24)}
                  <strong style="color:${weakEl.bright}">${weakEl.name}</strong>
                </div>
              </div>
            </div>

            <!-- Objective Briefing -->
            <div class="detail-objective-box">
              <div class="section-mini-title">◆ 任务目标说明 · OBJECTIVE</div>
              <p>${activeQuest.objective}</p>
            </div>

            <!-- Possible Rewards List -->
            <div class="detail-rewards-box">
              <div class="section-mini-title">◆ 可能获得的报酬 · POSSIBLE REWARDS</div>
              <div class="reward-grid">
                ${activeQuest.rewards
                  .map(
                    (rw) => `
                      <div class="reward-chip rarity-frame-${rw.rarity}" title="${rw.desc}">
                        ${svgSigilIcon('crit', rw.rarity, 24)}
                        <div class="rw-info">
                          <div class="rw-name">${rw.name}</div>
                          <div class="rw-desc">${rw.desc}</div>
                        </div>
                        ${svgRarityBadge(rw.rarity)}
                      </div>
                    `
                  )
                  .join('')}
              </div>
            </div>

            <!-- Power Comparison & Depart Action -->
            <div class="detail-footer-action">
              <div class="power-compare-box">
                <div class="power-numbers-row">
                  <div class="pw-col">
                    <span>当前队伍战力</span>
                    <strong class="pw-cur ${isSufficient ? 'is-good' : 'is-warn'}">${squadPower.toLocaleString()}</strong>
                  </div>
                  <div class="pw-vs">VS</div>
                  <div class="pw-col">
                    <span>推荐战力基准</span>
                    <strong class="pw-rec">${activeQuest.recPower.toLocaleString()}</strong>
                  </div>
                  <div class="pw-status-badge ${isSufficient ? 'is-good' : 'is-warn'}">
                    ${isSufficient ? `战力充足 (+${diffDelta.toLocaleString()})` : `战力吃紧 (${diffDelta.toLocaleString()})`}
                  </div>
                </div>
                <div class="power-bar-track">
                  <div class="power-bar-fill ${isSufficient ? 'is-good' : 'is-warn'}" style="width:${powerRatio}%"></div>
                  <div class="power-rec-marker" style="left:${recMarkerPct}%" title="推荐战力线"></div>
                </div>
              </div>

              <button type="button" class="ceremonial-btn depart-btn" data-action="depart" data-tour-id="quest-depart-btn">
                <span class="btn-cn">出发</span>
                <span class="btn-en">PREPARE &amp; DEPART ▸</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind handlers
    this.root.querySelector('[data-action="back"]')?.addEventListener('click', () => {
      sfx.back();
      this.app.goBack();
    });

    this.root.querySelectorAll('[data-tier]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => sfx.hover());
      btn.addEventListener('click', () => {
        const tierId = btn.dataset.tier;
        if (this.app.state.questTier !== tierId) {
          sfx.select();
          this.app.selectQuestTier(tierId);
        }
      });
    });

    this.root.querySelectorAll('[data-quest-id]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => sfx.hover());
      btn.addEventListener('click', () => {
        const qid = btn.dataset.questId;
        sfx.select();
        this.app.selectQuest(qid);
      });
    });

    this.root.querySelector('[data-action="depart"]')?.addEventListener('click', () => {
      sfx.confirm();
      this.app.navigateTo('party');
    });
  }
}
