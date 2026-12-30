/* ==========================================================================
   Screen 7: Results Screen (结算画面)
   Quest Complete, Clear Time, Rank Reveal (C→S+), Party Contribution & MVP,
   EXP Growth & Level-Up, Bronze/Silver/Gold Sequential Treasure Chests + Skip
   ========================================================================== */

import { ELEMENTS, RARITIES, RESULT_CHESTS } from '../data.js';
import { elementIcon, itemIcon, treasureChestSvg } from '../icons.js';
import { getSelectedQuest } from '../state.js';
import { audio } from '../audio.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(x) {
  const c = clamp(x, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

const RANK_STEPS = ['C', 'B', 'A', 'S', 'S+'];

export class ResultsScreen {
  constructor(app) {
    this.app = app;
    this.root = null;
    this.elapsed = 0;
    this.skipped = false;
    this.firedSounds = new Set();
  }

  mount(container) {
    this.elapsed = 0;
    this.skipped = false;
    this.firedSounds = new Set();
    this._lastChestStep = [-1, -1, -1];

    const quest = getSelectedQuest(this.app.state);
    const res = this.app.state.lastBattleResult;
    const mins = Math.floor(res.clearTime / 60);
    const secs = (res.clearTime % 60).toFixed(2).padStart(5, '0');

    // Determine MVP dynamically (highest contribution)
    const sorted = [...res.contributions].sort((a, b) => b.score - a.score);
    this.mvpId = sorted[0]?.id || 'aylin';
    this.maxScore = Math.max(1, sorted[0]?.score || 342800);

    const el = document.createElement('section');
    el.className = 'screen results-screen';
    el.innerHTML = `
      <div class="results-top-banner" id="results-top-banner">
        <div>
          <div class="results-title-en">QUEST COMPLETE // SKYFARER EXPEDITION REPORT</div>
          <div class="results-title-main">任务完成</div>
        </div>
        <div class="results-time-chip">
          <div class="results-stat-pair">
            <span>讨伐目标</span>
            <strong style="font-family:var(--font-display);font-size:21px;color:#fff8e2;">${quest.name}（${quest.boss.name}）</strong>
          </div>
          <div class="results-stat-pair">
            <span>通关时间 CLEAR TIME</span>
            <strong>${String(mins).padStart(2, '0')}:${secs}</strong>
          </div>
        </div>
      </div>

      <div class="results-grid">
        <!-- Left: Grand Evaluation Rank Crest -->
        <div class="results-panel">
          <div class="growth-panel-title">
            <h2>综合评价</h2>
            <span>CLEAR EVALUATION</span>
          </div>
          <div class="rank-stage">
            <div class="rank-medallion" id="rank-medallion">
              <svg viewBox="0 0 260 260" id="rank-halo-svg" aria-hidden="true">
                <circle cx="130" cy="130" r="118" fill="rgba(10,22,42,0.85)" stroke="#f2cc72" stroke-width="2.5"/>
                <circle cx="130" cy="130" r="102" fill="none" stroke="#ffd870" stroke-width="1.5" stroke-dasharray="10 6"/>
                <polygon points="130,8 144,44 130,36 116,44" fill="#ffe794"/>
                <polygon points="130,252 144,216 130,224 116,216" fill="#ffe794"/>
                <polygon points="8,130 44,116 36,130 44,144" fill="#ffe794"/>
                <polygon points="252,130 216,116 224,130 216,144" fill="#ffe794"/>
              </svg>
              <span class="rank-letter" id="rank-letter">C</span>
            </div>
            <div style="font-family:var(--font-display);font-size:18px;letter-spacing:0.2em;color:var(--gold-300);" id="rank-subtitle">评价揭晓中…</div>
            <div class="rank-metrics">
              <div class="rank-metric-row"><span>讨伐速度评价</span><strong>S+ (${String(mins).padStart(2, '0')}:${String(Math.floor(res.clearTime % 60)).padStart(2, '0')})</strong></div>
              <div class="rank-metric-row"><span>最大连锁奥义</span><strong>4 CHAIN FULL BURST</strong></div>
              <div class="rank-metric-row"><span>小队战损评价</span><strong>全员存活 · NO KO</strong></div>
              <div class="rank-metric-row"><span>弱点与破防加成</span><strong>+25% 奖励倍率</strong></div>
            </div>
          </div>
        </div>

        <!-- Center: Contribution, MVP & EXP Level-Up -->
        <div class="results-panel">
          <div class="growth-panel-title">
            <h2>队伍贡献与成长</h2>
            <span>CONTRIBUTION · MVP · EXP</span>
          </div>
          <div class="contrib-list" id="results-contrib-list">
            ${res.contributions
              .map((entry, idx) => {
                const c = this.app.state.roster[entry.id];
                const elDef = ELEMENTS[c.element];
                const isMvp = entry.id === this.mvpId;
                return `
                <div class="contrib-row ${isMvp ? 'is-mvp' : ''}" id="contrib-row-${idx}">
                  <div class="contrib-head">
                    <div class="contrib-name-group">
                      <span class="el-badge el-${c.element}">${elementIcon(c.element, 13)}${elDef.cn}</span>
                      <span class="contrib-name">${c.name}</span>
                      <span style="font-family:var(--font-num);font-size:13px;color:var(--azure-300);" id="res-lv-${idx}">Lv.${c.lv}</span>
                      ${isMvp ? '<span class="mvp-stamp" id="mvp-stamp" style="opacity:0;">★ MVP ★</span>' : ''}
                    </div>
                    <span class="contrib-score" id="res-score-${idx}">0</span>
                  </div>
                  <div class="contrib-bar-track">
                    <div class="contrib-bar-fill" id="res-bar-${idx}" style="width:0%;"></div>
                  </div>
                  <div class="contrib-exp-row">
                    <span style="color:var(--gold-300);font-family:var(--font-num);font-weight:700;">+${entry.expGain.toLocaleString()} EXP</span>
                    <div class="contrib-exp-track">
                      <div class="contrib-exp-fill" id="res-exp-${idx}" style="width:${((c.exp / c.expMax) * 100).toFixed(1)}%;"></div>
                    </div>
                    <span class="levelup-badge" id="res-lvup-${idx}" style="display:none;">LEVEL UP!</span>
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>

        <!-- Right: Reward Treasure Chests (Bronze → Silver → Gold) -->
        <div class="results-panel">
          <div class="growth-panel-title">
            <h2>讨伐奖励宝箱</h2>
            <span>TREASURE CHESTS</span>
          </div>
          <div class="chests-stage" id="chests-stage">
            ${RESULT_CHESTS.map(
              (ch, idx) => `
              <div class="chest-pedestal rar-${ch.rarity} ${ch.rarity === 'gold' ? 'gold-grand' : ''}" id="chest-ped-${idx}">
                <div class="chest-svg-wrap" id="chest-svg-${idx}">${treasureChestSvg(ch.rarity, 0)}</div>
                <div class="chest-tier-name">${ch.title}</div>
                <div class="chest-status-tag" id="chest-status-${idx}">待开启</div>
              </div>`
            ).join('')}
          </div>
          <div class="loot-drops-grid" id="loot-drops-grid"></div>
        </div>
      </div>

      <div class="results-footer">
        <button class="btn-brass" id="results-skip-btn">跳过演出 [SPACE]</button>
        <div class="results-actions">
          <button class="btn-brass" id="results-retry-btn" style="padding:13px 32px;font-size:17px;">再来一次 · RETRY</button>
          <button class="btn-hero" id="results-return-btn" style="padding:13px 40px;font-size:19px;">
            <span>返回</span><span class="btn-en">RETURN ▶</span>
          </button>
        </div>
      </div>
    `;

    container.appendChild(el);
    this.root = el;

    el.querySelector('#results-skip-btn').addEventListener('click', () => this.skipReveal());
    el.querySelector('#results-retry-btn').addEventListener('click', () => {
      audio.playClick();
      this.app.navigate('battle');
    });
    el.querySelector('#results-return-btn').addEventListener('click', () => {
      audio.playClick();
      this.app.navigate('quest');
    });

    this.update(0, 0);
  }

  unmount() {
    this.root = null;
  }

  skipReveal() {
    if (this.elapsed < 10.5) {
      this.elapsed = 10.5;
      this.skipped = true;
      audio.playClick();
      this.update(0, 0);
    }
  }

  _fireOnce(key, fn) {
    if (this.firedSounds.has(key)) return;
    this.firedSounds.add(key);
    fn();
  }

  getFxState() {
    // Gold chest opens around elapsed = 7.4s -> trigger grand golden skybeam on FX canvas!
    const goldP = this.elapsed >= 7.4 ? clamp((this.elapsed - 7.4) / 2.6, 0, 1.5) : 0;
    return { goldChestBurst: goldP };
  }

  onKeyDown(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (this.elapsed < 9.2) {
        this.skipReveal();
      } else {
        audio.playClick();
        this.app.navigate('quest');
      }
    } else if (e.key === 'r' || e.key === 'R') {
      audio.playClick();
      this.app.navigate('battle');
    } else if (e.key === 'Escape') {
      audio.playBack();
      this.app.navigate('quest');
    }
  }

  update(dt, _simTime, skipDom = false) {
    this.elapsed += dt;
    if (skipDom || !this.root) return;

    const t = this.elapsed;

    // 1. Rank Reveal (0.6s -> 2.1s cycles C → B → A → S → S+)
    const rankProg = clamp((t - 0.6) / 1.4, 0, 1);
    const rankIdx = Math.min(RANK_STEPS.length - 1, Math.floor(rankProg * RANK_STEPS.length));
    const rankLetter = this.root.querySelector('#rank-letter');
    rankLetter.textContent = RANK_STEPS[rankIdx];
    const rankDone = t >= 2.0;
    const rankScale = rankDone ? 1 + Math.max(0, 0.35 * (1 - clamp((t - 2.0) / 0.45, 0, 1))) : 0.85 + rankProg * 0.15;
    rankLetter.style.transform = `scale(${rankScale.toFixed(3)})`;
    this.root.querySelector('#rank-halo-svg').style.transform = `rotate(${(t * 22).toFixed(1)}deg)`;
    this.root.querySelector('#rank-subtitle').textContent = rankDone ? '★ 完美讨伐 · 传说空行者 ★' : '综合战绩评定中…';
    if (rankDone) this._fireOnce('rank', () => audio.playLevelUp());

    // 2. Party Contribution, MVP & EXP Level-Up (1.8s -> 4.2s)
    const res = this.app.state.lastBattleResult;
    res.contributions.forEach((entry, idx) => {
      const c = this.app.state.roster[entry.id];
      const rowP = easeOutCubic((t - (1.8 + idx * 0.22)) / 0.9);
      const shownScore = Math.round(entry.score * rowP);
      const barPct = (entry.score / this.maxScore) * 100 * rowP;
      this.root.querySelector(`#res-score-${idx}`).textContent = shownScore.toLocaleString();
      this.root.querySelector(`#res-bar-${idx}`).style.width = `${barPct.toFixed(1)}%`;

      // EXP Growth & Level Up check
      const expP = easeOutCubic((t - (2.6 + idx * 0.2)) / 1.15);
      const totalExp = c.exp + entry.expGain * expP;
      const leveledUp = totalExp >= c.expMax;
      const dispExpPct = leveledUp ? ((totalExp - c.expMax) / c.expMax) * 100 : (totalExp / c.expMax) * 100;
      this.root.querySelector(`#res-exp-${idx}`).style.width = `${clamp(dispExpPct, 4, 100).toFixed(1)}%`;
      this.root.querySelector(`#res-lv-${idx}`).textContent = leveledUp ? `Lv.${c.lv + 1}` : `Lv.${c.lv}`;
      const lvUpBadge = this.root.querySelector(`#res-lvup-${idx}`);
      lvUpBadge.style.display = leveledUp ? 'inline-block' : 'none';
      if (leveledUp) this._fireOnce(`lvup-${idx}`, () => audio.playLevelUp());
    });

    const mvpStamp = this.root.querySelector('#mvp-stamp');
    if (mvpStamp) {
      const mvpP = easeOutCubic((t - 3.1) / 0.35);
      mvpStamp.style.opacity = mvpP.toFixed(3);
      mvpStamp.style.transform = `scale(${(1.4 - mvpP * 0.4).toFixed(3)})`;
    }

    // 3. Treasure Chests Sequential Opening: Bronze (4.6s) -> Silver (6.0s) -> Gold (7.4s)
    const openTimes = [4.6, 6.0, 7.4];
    const visibleDrops = [];
    if (!this._lastChestStep) this._lastChestStep = [-1, -1, -1];
    RESULT_CHESTS.forEach((ch, idx) => {
      const openAt = openTimes[idx];
      const ped = this.root.querySelector(`#chest-ped-${idx}`);
      const svgWrap = this.root.querySelector(`#chest-svg-${idx}`);
      const statusEl = this.root.querySelector(`#chest-status-${idx}`);

      // Gold chest trembles dramatically right before opening!
      const isGoldCharging = ch.rarity === 'gold' && t >= openAt - 0.65 && t < openAt;
      const shakeX = isGoldCharging ? Math.sin(t * 72) * 5 : 0;
      ped.style.transform = `translateX(${shakeX.toFixed(1)}px)`;

      const openP = clamp((t - openAt) / 0.55, 0, 1);
      const qStep = Math.round(openP * 24);
      if (this._lastChestStep[idx] !== qStep) {
        this._lastChestStep[idx] = qStep;
        svgWrap.innerHTML = treasureChestSvg(ch.rarity, openP);
      }
      const isOpened = t >= openAt;
      ped.classList.toggle('opened', isOpened);
      statusEl.textContent = isOpened ? '已开启' : isGoldCharging ? '金光共鸣…' : '待开启';

      if (isOpened) {
        this._fireOnce(`chest-${ch.rarity}`, () => audio.playChest(ch.rarity));
        ch.drops.forEach((d) => visibleDrops.push(d));
      }
    });

    // Render revealed loot drops cleanly
    const lootHost = this.root.querySelector('#loot-drops-grid');
    if (lootHost.dataset.dropCount !== String(visibleDrops.length)) {
      lootHost.dataset.dropCount = String(visibleDrops.length);
      lootHost.innerHTML = visibleDrops
        .map(
          (d) => `
          <div class="loot-drop-row rar-${d.rarity}">
            <div class="loot-drop-left">
              ${itemIcon(d.icon, d.rarity, 28)}
              <div>
                <div class="loot-drop-name">${d.name}</div>
                <span class="rarity-tag ${d.rarity}">${RARITIES[d.rarity].cn}品质 · ${RARITIES[d.rarity].en}</span>
              </div>
            </div>
            <span class="loot-drop-qty">×${d.qty}</span>
          </div>`
        )
        .join('');
    }

    // Hide Skip button once reveal completes
    const skipBtn = this.root.querySelector('#results-skip-btn');
    if (skipBtn) {
      skipBtn.style.opacity = t >= 8.6 ? '0.35' : '1';
      skipBtn.textContent = t >= 8.6 ? '演出完毕' : '跳过演出 [SPACE]';
    }
  }
}
