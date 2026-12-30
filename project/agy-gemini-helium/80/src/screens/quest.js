/* 4.2 任务柜台 (Quest Counter) */
import { QUEST_TIERS, QUESTS, QUEST_TYPES, ELEMENTS, RARITIES } from '../data.js';
import { computePartyPower, formatNum, getHero, getSelectedQuest } from '../state.js';
import { compassIcon, questTypeIcon, elementBadge, bossSigilSvg, rarityPips, itemMiniIcon, elementIcon } from '../icons.js';
import { audio } from '../audio.js';

export function renderQuestMarkup() {
  return `
    <header class="hub-header">
      <div class="hub-title-group">
        <div class="hub-crest">${compassIcon(24)}</div>
        <div>
          <h2 class="hub-title">任务柜台</h2>
          <div class="hub-subtitle">SKYFARER GUILD · QUEST BOARD</div>
        </div>
      </div>
      <div class="hub-header-right">
        <div class="hub-location-tag">${compassIcon(16)}<span>晨星号 · 委托甲板</span></div>
        <button type="button" class="hub-back-btn" id="btn-quest-back" data-tour-id="quest-back">← 返回剧情</button>
      </div>
    </header>

    <div class="quest-layout">
      <div class="quest-left">
        <div class="tier-bar" id="quest-tier-bar" role="tablist" aria-label="难度分档">
          ${QUEST_TIERS.map((t) => `
            <button type="button" class="tier-btn" data-tier="${t.id}" data-tour-id="tier-${t.id}" style="--tier-c:${t.color};" role="tab">
              <div class="tier-btn-top">
                <span class="tier-name">${t.name}</span>
                <span class="tier-stars">${'<i class="tier-star"></i>'.repeat(t.stars)}</span>
              </div>
              <span class="tier-en">${t.en}</span>
            </button>
          `).join('')}
        </div>

        <div class="quest-list" id="quest-list"></div>

        <div class="sky-panel quest-party-preview" id="quest-party-preview"></div>
      </div>

      <aside class="vellum-panel quest-detail" id="quest-detail"></aside>
    </div>

    <div class="key-strip">
      <span class="key-strip-item"><kbd class="keycap">←→</kbd> 切换难度</span>
      <span class="key-strip-item"><kbd class="keycap">↑↓</kbd> 选择任务</span>
      <span class="key-strip-item"><kbd class="keycap">Enter</kbd> 出发前往编队</span>
      <span class="key-strip-item"><kbd class="keycap">Esc</kbd> 返回</span>
    </div>
  `;
}

export function bindQuestEvents(root, app) {
  root.querySelector('#btn-quest-back').addEventListener('click', () => {
    audio.back();
    app.goTo('story');
  });

  root.querySelector('#quest-tier-bar').addEventListener('click', (e) => {
    const btn = e.target.closest('.tier-btn');
    if (!btn) return;
    const tier = btn.dataset.tier;
    app.state.questTier = tier;
    const first = QUESTS.find((q) => q.tier === tier);
    if (first) app.state.selectedQuestId = first.id;
    audio.click();
    updateQuestVisuals(root, app.state);
  });

  root.querySelector('#quest-list').addEventListener('click', (e) => {
    const row = e.target.closest('.quest-row');
    if (!row) return;
    app.state.selectedQuestId = row.dataset.qid;
    audio.click();
    updateQuestVisuals(root, app.state);
  });

  root.querySelector('#quest-detail').addEventListener('click', (e) => {
    if (e.target.closest('#btn-quest-depart')) {
      audio.confirm();
      app.goTo('formation');
    }
  });
}

export function updateQuestVisuals(root, state) {
  // Tier buttons
  root.querySelectorAll('.tier-btn').forEach((btn) => {
    const active = btn.dataset.tier === state.questTier;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  const tierObj = QUEST_TIERS.find((t) => t.id === state.questTier) || QUEST_TIERS[2];
  const quests = QUESTS.filter((q) => q.tier === state.questTier);
  const partyPow = computePartyPower(state);

  // Quest list rows
  const listEl = root.querySelector('#quest-list');
  const listKey = `${state.questTier}|${state.selectedQuestId}`;
  if (listEl.dataset.key !== listKey) {
    listEl.innerHTML = quests.map((q) => {
      const qt = QUEST_TYPES[q.type] || QUEST_TYPES.boss;
      const sel = q.id === state.selectedQuestId;
      const r = RARITIES[q.mainReward.rarity] || RARITIES.gold;
      return `
        <button type="button" class="quest-row${sel ? ' is-selected' : ''}" data-qid="${q.id}" data-tour-id="quest-${q.id}" style="--tier-c:${tierObj.color};">
          <div class="quest-type-box">${questTypeIcon(q.type, 34, tierObj.color)}</div>
          <div>
            <div class="quest-row-title">
              <span>${q.name}</span>
              ${q.cleared ? '<span class="quest-tag-clear">已讨伐</span>' : q.featured ? '<span class="quest-tag-hot">主线推荐</span>' : ''}
            </div>
            <div class="quest-row-meta">
              <span>${qt.name}</span>
              <span>•</span>
              <span>${q.location}</span>
              ${elementBadge(q.boss.element)}
            </div>
          </div>
          <div>
            <div class="quest-col-label">推荐战力</div>
            <div class="quest-power-val">${formatNum(q.recPower)}</div>
          </div>
          <div>
            <div class="quest-col-label">主要奖励</div>
            <div class="quest-reward-chip rar-${r.id}">${rarityPips(r.id)}<span>${q.mainReward.name}</span></div>
          </div>
        </button>
      `;
    }).join('');
    listEl.dataset.key = listKey;
  }

  // Squad preview footer
  const qpp = root.querySelector('#quest-party-preview');
  const qppKey = `${state.party.join(',')}|${partyPow}`;
  if (qpp.dataset.key !== qppKey) {
    qpp.innerHTML = `
      <div class="qpp-heroes">
        <span style="font-size:14px;letter-spacing:0.16em;color:var(--gold-bright);font-weight:700;">当前出击</span>
        ${state.party.map((hid, idx) => {
          const h = getHero(hid);
          return `<div class="qpp-hero-chip">${elementIcon(h.element, 16)}<strong>${h.name}</strong><span class="num" style="font-size:13px;color:var(--gold-bright);">${idx === 0 ? '操' : `AI${idx}`}</span></div>`;
        }).join('')}
      </div>
      <div style="text-align:right;">
        <div style="font-size:12px;letter-spacing:0.16em;color:var(--ink-muted);">小队总战力</div>
        <div class="num" style="font-size:30px;font-weight:700;color:var(--gold-bright);">${formatNum(partyPow)}</div>
      </div>
    `;
    qpp.dataset.key = qppKey;
  }

  // Right detail panel
  const q = getSelectedQuest(state);
  const diff = partyPow - q.recPower;
  const isGood = diff >= 0;
  const pct = Math.min(100, Math.max(20, (partyPow / (q.recPower * 1.3)) * 100));
  const markPct = (1 / 1.3) * 100;
  const detEl = root.querySelector('#quest-detail');
  const detKey = `${q.id}|${partyPow}`;
  if (detEl.dataset.key !== detKey) {
    detEl.innerHTML = `
      <div>
        <div class="qd-head">
          <div class="qd-kicker">
            <span>${QUEST_TYPES[q.type].en} · ${tierObj.name}</span>
            <span>时限 ${q.timeLimit} · 4人小队</span>
          </div>
          <h3 class="qd-title">${q.name}</h3>
          <div class="qd-loc">地点：${q.location}</div>
        </div>

        <div class="qd-boss-box">
          <div class="qd-boss-crest">${bossSigilSvg(q.boss.element, 78)}</div>
          <div style="flex:1;min-width:0;">
            <div class="qd-boss-name">${q.boss.name} <span class="num" style="font-size:17px;color:var(--vellum-warm);">Lv.${q.boss.level}</span></div>
            <div class="qd-boss-sub">${q.boss.title} · ${q.boss.trait}</div>
            <div class="qd-boss-tags">
              ${elementBadge(q.boss.element, `属性：${ELEMENTS[q.boss.element].name}`)}
              ${elementBadge(q.boss.weakness, `弱点：${ELEMENTS[q.boss.weakness].name}`)}
            </div>
          </div>
        </div>

        <div class="qd-section-label">目标说明</div>
        <p class="qd-target-text">${q.target}</p>

        <div class="qd-section-label">可能获得的奖励</div>
        <div class="qd-rewards-grid">
          ${q.rewards.map((rw) => `
            <div class="qd-reward-item rar-${rw.rarity}">
              <span style="display:inline-flex;align-items:center;gap:7px;">${itemMiniIcon(rw.rarity === 'gold' ? 'core' : 'sigil', rw.rarity)}<strong>${rw.name}</strong></span>
              <span class="num" style="color:var(--rar-hi);">${rw.qty}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div>
        <div class="power-compare">
          <div class="pc-nums">
            <div>
              <span style="font-size:13px;color:var(--ink-mid);letter-spacing:0.12em;">队伍战力 </span>
              <span class="pc-big">${formatNum(partyPow)}</span>
              <span style="font-size:15px;color:var(--ink-mid);"> / 推荐 ${formatNum(q.recPower)}</span>
            </div>
            <span class="pc-delta ${isGood ? 'is-good' : 'is-warn'}">${isGood ? `+${formatNum(diff)} 优势` : `${formatNum(diff)} 警戒`}</span>
          </div>
          <div class="pc-track">
            <div class="pc-fill ${isGood ? '' : 'is-warn'}" style="width:${pct.toFixed(1)}%;"></div>
            <i class="pc-marker" style="left:${markPct.toFixed(1)}%;"></i>
          </div>
        </div>

        <div class="qd-actions">
          <button type="button" class="g-btn g-btn-crimson" id="btn-quest-depart" data-tour-id="quest-depart">出发 → 编队</button>
        </div>
      </div>
    `;
    detEl.dataset.key = detKey;
  }
}
