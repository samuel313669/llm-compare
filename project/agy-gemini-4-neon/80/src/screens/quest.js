/* ==========================================================================
   Screen 3: Quest Counter (任务柜台)
   4 Difficulty Tiers, Quest List, Illuminated Dossier, Power Comparison, Embark
   ========================================================================== */

import { DIFFICULTIES, QUESTS_DATA, ELEMENTS, RARITIES } from '../data.js';
import { elementIcon, questTypeIcon, itemIcon, airshipCrestSvg } from '../icons.js';
import { computePartyTotalPower, getSelectedQuest } from '../state.js';
import { audio } from '../audio.js';

function easeOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

export class QuestScreen {
  constructor(app) {
    this.app = app;
    this.root = null;
    this.elapsed = 0;
    this.listAnimElapsed = 0;
    this.dossierAnimElapsed = 0;
  }

  mount(container, opts = {}) {
    this.elapsed = 0;
    this.listAnimElapsed = 0;
    this.dossierAnimElapsed = 0;

    if (opts.difficulty) {
      this.app.state.selectedDifficulty = opts.difficulty;
      const first = QUESTS_DATA.find((q) => q.difficulty === opts.difficulty);
      if (first) this.app.state.selectedQuestId = first.id;
    }

    const el = document.createElement('section');
    el.className = 'screen quest-screen';
    el.innerHTML = `
      <header class="game-header">
        <div class="header-title-group">
          <div class="header-crest">${airshipCrestSvg(28)}</div>
          <div class="header-title-text">
            <h1>任务柜台</h1>
            <div class="sub">SKYFARER GUILD // EXPEDITION QUEST COUNTER</div>
          </div>
        </div>
        <div class="header-right-cluster">
          <div class="airship-status-tag">
            <span>飞空艇 晨星号</span>
            <span>|</span>
            <span>当前队伍战力 <strong id="quest-header-power"></strong></span>
          </div>
          <button class="btn-back" id="quest-back-btn"><span class="keycap">ESC</span>返回</button>
        </div>
      </header>

      <div class="quest-body">
        <div class="difficulty-bar" id="difficulty-bar"></div>
        <div class="quest-split">
          <div class="quest-list-col" id="quest-list-col"></div>
          <div class="quest-dossier" id="quest-dossier"></div>
        </div>
      </div>

      <div class="key-hints-bar">
        <span class="key-hint"><kbd>Q</kbd><kbd>E</kbd> 切换难度档</span>
        <span class="key-hint"><kbd>↑</kbd><kbd>↓</kbd> 选择任务</span>
        <span class="key-hint"><kbd>ENTER</kbd> 确认出发</span>
        <span class="key-hint"><kbd>ESC</kbd> 返回剧情</span>
      </div>
    `;

    container.appendChild(el);
    this.root = el;

    el.querySelector('#quest-back-btn').addEventListener('click', () => {
      audio.playBack();
      this.app.navigate('story');
    });

    this.renderAll();
    this.update(0, 0);
  }

  unmount() {
    this.root = null;
  }

  selectDifficulty(diffId, silent = false) {
    if (this.app.state.selectedDifficulty === diffId) return;
    this.app.state.selectedDifficulty = diffId;
    const list = QUESTS_DATA.filter((q) => q.difficulty === diffId);
    if (list.length > 0) {
      this.app.state.selectedQuestId = list[0].id;
    }
    this.listAnimElapsed = 0;
    this.dossierAnimElapsed = 0;
    if (!silent) audio.playClick();
    this.renderAll();
  }

  selectQuest(questId, silent = false) {
    const q = QUESTS_DATA.find((item) => item.id === questId);
    if (!q) return;
    this.app.state.selectedDifficulty = q.difficulty;
    this.app.state.selectedQuestId = q.id;
    this.dossierAnimElapsed = 0;
    if (!silent) audio.playHover();
    this.renderAll();
  }

  embark() {
    audio.playClick();
    this.app.navigate('party');
  }

  renderAll() {
    if (!this.root) return;
    const partyPower = computePartyTotalPower(this.app.state);
    const powerHeader = this.root.querySelector('#quest-header-power');
    if (powerHeader) powerHeader.textContent = partyPower.toLocaleString();

    this._renderDifficultyBar();
    this._renderQuestList();
    this._renderDossier(partyPower);
  }

  _renderDifficultyBar() {
    const bar = this.root.querySelector('#difficulty-bar');
    const activeDiff = this.app.state.selectedDifficulty;
    bar.innerHTML = DIFFICULTIES.map(
      (d) => `
      <button class="diff-plate ${d.tierClass} ${d.id === activeDiff ? 'active' : ''}" data-diff="${d.id}">
        <div>
          <div class="diff-cn">${d.cn}</div>
          <div class="diff-en">${d.en}</div>
        </div>
        <span class="diff-stars">${d.stars}</span>
      </button>
    `
    ).join('');

    bar.querySelectorAll('.diff-plate').forEach((btn) => {
      btn.addEventListener('click', () => this.selectDifficulty(btn.dataset.diff));
      btn.addEventListener('mouseenter', () => {
        if (btn.dataset.diff !== this.app.state.selectedDifficulty) audio.playHover();
      });
    });
  }

  _renderQuestList() {
    const col = this.root.querySelector('#quest-list-col');
    const diff = this.app.state.selectedDifficulty;
    const quests = QUESTS_DATA.filter((q) => q.difficulty === diff);
    const activeId = this.app.state.selectedQuestId;

    col.innerHTML = quests
      .map((q) => {
        const mainReward = q.rewards[0];
        const elDef = ELEMENTS[q.boss.element];
        const rar = RARITIES[mainReward.rarity];
        const selected = q.id === activeId;
        return `
        <div class="quest-row ${selected ? 'selected' : ''}" data-quest-id="${q.id}" role="button" tabindex="0">
          <div class="quest-type-emblem">${questTypeIcon(q.typeIcon, 32)}</div>
          <div>
            <div class="quest-row-title">${q.name}</div>
            <div class="quest-row-meta">
              <span>${q.type}</span>
              <span>·</span>
              <span>${q.location}</span>
              <span class="el-badge el-${q.boss.element}">${elementIcon(q.boss.element, 13)}${elDef.cn}</span>
            </div>
          </div>
          <div class="quest-row-right">
            <div class="quest-rec-power">推荐战力 ${q.recommendedPower.toLocaleString()}</div>
            <div class="quest-reward-chip rar-${mainReward.rarity}">
              ${itemIcon(mainReward.icon, mainReward.rarity, 16)}
              <span>${mainReward.name} [${rar.cn}]</span>
            </div>
          </div>
        </div>`;
      })
      .join('');

    col.querySelectorAll('.quest-row').forEach((row) => {
      row.addEventListener('click', () => this.selectQuest(row.dataset.questId));
      row.addEventListener('dblclick', () => this.embark());
    });
  }

  _renderDossier(partyPower) {
    const box = this.root.querySelector('#quest-dossier');
    const q = getSelectedQuest(this.app.state);
    const diffObj = DIFFICULTIES.find((d) => d.id === q.difficulty) || DIFFICULTIES[2];
    const bossEl = ELEMENTS[q.boss.element];
    const weakEl = ELEMENTS[q.boss.weakness];

    const delta = partyPower - q.recommendedPower;
    const isOk = delta >= 0;
    const maxScale = Math.max(partyPower, q.recommendedPower) * 1.15;
    const partyPct = Math.min(100, (partyPower / maxScale) * 100);
    const recPct = Math.min(96, (q.recommendedPower / maxScale) * 100);

    box.innerHTML = `
      <div>
        <div class="dossier-top-row">
          <div>
            <div class="dossier-kicker">
              <span>${q.type}</span>
              <span>//</span>
              <span>${q.altitude}</span>
            </div>
            <div class="dossier-title">${q.name}</div>
            <div class="dossier-loc">委托空域：${q.location}</div>
          </div>
          <div class="dossier-wax-seal">
            <strong>${diffObj.cn}</strong>
            <span>${diffObj.en}</span>
          </div>
        </div>

        <div class="dossier-boss-strip">
          <div class="boss-strip-left">
            <div class="boss-strip-icon">${questTypeIcon('boss', 30)}</div>
            <div>
              <div class="boss-strip-label">${q.boss.title} · LV.${q.boss.lv}</div>
              <div class="boss-strip-name">${q.boss.name}</div>
            </div>
          </div>
          <div class="boss-strip-tags">
            <span class="el-badge el-${q.boss.element}">${elementIcon(q.boss.element, 15)}属性: ${bossEl.cn}</span>
            <span class="el-badge el-${q.boss.weakness}">${elementIcon(q.boss.weakness, 15)}弱点: ${weakEl.cn}</span>
          </div>
        </div>

        <div class="dossier-briefing">
          <div class="dossier-section-label">讨伐目标与简报 · OBJECTIVE</div>
          <div>${q.objective}</div>
        </div>

        <div class="power-compare-box">
          <div class="dossier-section-label">战力对比 · COMBAT POWER COMPARISON</div>
          <div class="power-compare-nums">
            <div>
              <span style="font-size:13px;color:var(--ink-mid);margin-right:8px;">当前队伍战力</span>
              <span class="p-val">${partyPower.toLocaleString()}</span>
              <span style="font-size:13px;color:var(--ink-soft);margin:0 10px;">/</span>
              <span style="font-size:13px;color:var(--ink-mid);">推荐 ${q.recommendedPower.toLocaleString()}</span>
            </div>
            <span class="power-delta-badge ${isOk ? 'ok' : 'warn'}">
              ${isOk ? `+${delta.toLocaleString()} · 战力充沛` : `${delta.toLocaleString()} · 高危警告`}
            </span>
          </div>
          <div class="power-track">
            <div class="power-fill-party" style="width:${partyPct.toFixed(1)}%;"></div>
            <div class="power-marker-rec" style="left:${recPct.toFixed(1)}%;" title="推荐战力基准线"></div>
          </div>
        </div>

        <div style="margin-top:16px;">
          <div class="dossier-section-label">可能获得的奖励 · POTENTIAL REWARDS</div>
          <div class="dossier-rewards-grid">
            ${q.rewards
              .map(
                (r) => `
              <div class="reward-tile rar-${r.rarity}" title="${r.name} (${RARITIES[r.rarity].cn}品质 · ${r.rate})">
                <div class="reward-tile-icon">${itemIcon(r.icon, r.rarity, 34)}</div>
                <div class="reward-tile-name">${r.name}</div>
                <div class="reward-tile-rate">${RARITIES[r.rarity].cn} · ${r.rate}</div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="dossier-footer">
        <div class="dossier-hint">承接委托后将前往飞空艇甲板进行小队编成与徽印整备</div>
        <button class="btn-hero" id="quest-embark-btn">
          <span>出发</span>
          <span class="btn-en">EMBARK ▶</span>
        </button>
      </div>
    `;

    box.querySelector('#quest-embark-btn').addEventListener('click', () => this.embark());
  }

  onKeyDown(e) {
    const diffIdx = DIFFICULTIES.findIndex((d) => d.id === this.app.state.selectedDifficulty);
    const list = QUESTS_DATA.filter((q) => q.difficulty === this.app.state.selectedDifficulty);
    const qIdx = list.findIndex((q) => q.id === this.app.state.selectedQuestId);

    if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = DIFFICULTIES[(diffIdx - 1 + DIFFICULTIES.length) % DIFFICULTIES.length];
      this.selectDifficulty(next.id);
    } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = DIFFICULTIES[(diffIdx + 1) % DIFFICULTIES.length];
      this.selectDifficulty(next.id);
    } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      const next = list[(qIdx - 1 + list.length) % list.length];
      if (next) this.selectQuest(next.id);
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      const next = list[(qIdx + 1) % list.length];
      if (next) this.selectQuest(next.id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      this.embark();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      audio.playBack();
      this.app.navigate('story');
    }
  }

  update(dt, _simTime) {
    this.elapsed += dt;
    this.listAnimElapsed += dt;
    this.dossierAnimElapsed += dt;
    if (!this.root) return;

    this.root.querySelectorAll('.quest-row').forEach((row, idx) => {
      const p = easeOutCubic((this.listAnimElapsed - idx * 0.06) / 0.32);
      row.style.opacity = p.toFixed(3);
      const selectedShift = row.classList.contains('selected') ? 10 : 0;
      row.style.transform = `translateX(${(selectedShift - (1 - p) * 24).toFixed(1)}px)`;
    });

    const dossier = this.root.querySelector('#quest-dossier');
    if (dossier) {
      const p = easeOutCubic(this.dossierAnimElapsed / 0.36);
      dossier.style.opacity = p.toFixed(3);
      dossier.style.transform = `translateY(${((1 - p) * 14).toFixed(1)}px)`;
    }
  }
}
