// 4.6 结算画面 (Quest Result / Victory Screen):
// - 「任务完成」 & Clear Time (03:42.85)
// - Comprehensive Rating progression C -> B -> A -> S -> S+
// - 4 Squad Members' Contribution & MVP Badge
// - EXP Growth & Level Up Flashes
// - Bronze, Silver, and Grand Gold Treasure Chest sequential opening choreography & rarity-framed drops
// - Press key / click to Skip Presentation immediately; Bottom actions: 再来一次 / 返回

import { RESULT_DATA } from '../data/gameData.js';
import {
  svgElementIcon,
  svgTreasureChest,
  svgRarityBadge,
  svgSigilIcon,
} from '../ui/icons.js';
import { sfx } from '../audio/soundEngine.js';

export class ResultScreen {
  constructor(rootEl, app) {
    this.root = rootEl;
    this.app = app;
    this.mountedKey = '';
    this.playedChimes = new Set();
  }

  resetChimes() {
    this.playedChimes.clear();
  }

  render(state, sceneTime) {
    const t = state.resultSkipped ? 20.0 : sceneTime;

    // Staged timeline milestones (seconds from entering Result screen):
    // 0.2..1.8s: Rank climbs C -> B -> A -> S -> S+
    // 1.9s: Contribution & MVP revealed
    // 3.1s: EXP & Level Up revealed
    // 4.4s: Bronze chest opens
    // 5.6s: Silver chest opens
    // 6.9s: Gold chest grand ceremony opens!
    // 8.6s: Presentation complete
    const rankIdx =
      t < 0.45 ? 0 : t < 0.8 ? 1 : t < 1.15 ? 2 : t < 1.55 ? 3 : 4;
    const showContrib = t >= 1.9;
    const showExp = t >= 3.1;
    const openBronze = t >= 4.4;
    const openSilver = t >= 5.6;
    const openGold = t >= 6.9;
    const allDone = t >= 8.5;

    if (!this.app.exportMode) {
      if (openBronze && !this.playedChimes.has('bronze')) {
        this.playedChimes.add('bronze');
        sfx.chest('bronze');
      }
      if (openSilver && !this.playedChimes.has('silver')) {
        this.playedChimes.add('silver');
        sfx.chest('silver');
      }
      if (openGold && !this.playedChimes.has('gold')) {
        this.playedChimes.add('gold');
        sfx.chest('gold');
      }
    }

    const partySig = state.partyIds.join(',');
    const key = `${partySig}|${rankIdx}|${showContrib}|${showExp}|${openBronze}|${openSilver}|${openGold}|${allDone}`;
    if (this.mountedKey !== key) {
      this.mountedKey = key;
      this.buildDom(state, {
        rankIdx,
        showContrib,
        showExp,
        openBronze,
        openSilver,
        openGold,
        allDone,
      });
    }

    // Smooth continuous bar fill for contribution & EXP
    const contribP = state.resultSkipped ? 1 : Math.max(0, Math.min(1, (t - 1.9) / 1.0));
    this.root.querySelectorAll('.contrib-bar-fill').forEach((bar) => {
      const target = Number(bar.dataset.pct || 0);
      bar.style.width = `${(target * contribP).toFixed(1)}%`;
    });

    const expP = state.resultSkipped ? 1 : Math.max(0, Math.min(1, (t - 3.1) / 1.1));
    this.root.querySelectorAll('.res-exp-fill').forEach((bar) => {
      const start = Number(bar.dataset.start || 60);
      const end = Number(bar.dataset.end || 100);
      const cur = start + (end - start) * expP;
      bar.style.width = `${Math.min(100, cur).toFixed(1)}%`;
    });
  }

  buildDom(state, stages) {
    const squad = state.partyIds.map((id) => state.characters.find((c) => c.id === id)).filter(Boolean);
    const activeRank = RESULT_DATA.ranks[stages.rankIdx];
    const shares = [
      { score: 164800, pct: 42.6, isMvp: true, lvUp: true },
      { score: 71200, pct: 18.4, isMvp: false, lvUp: true },
      { score: 92400, pct: 23.9, isMvp: false, lvUp: false },
      { score: 58100, pct: 15.1, isMvp: false, lvUp: false },
    ];

    const chestOpenFlags = {
      bronze: stages.openBronze,
      silver: stages.openSilver,
      gold: stages.openGold,
    };

    this.root.innerHTML = `
      <div class="screen-inner result-screen">
        <!-- Top Victory Banner & Clear Time -->
        <header class="result-header">
          <div class="res-title-left">
            <span class="res-kicker">SUBJUGATION ACCOMPLISHED · ${RESULT_DATA.difficulty}</span>
            <div class="res-main-heading">
              <h1>任务完成</h1>
              <span class="res-quest-name">◆ ${RESULT_DATA.questName}</span>
            </div>
          </div>

          <div class="res-clear-time-plate">
            <span>通关时间 · CLEAR TIME</span>
            <strong class="mono-num">${RESULT_DATA.clearTime}</strong>
          </div>
        </header>

        <!-- Main 2-Column Result Stage -->
        <div class="result-main-grid">
          <!-- Left Column: Comprehensive Evaluation (C..S+) + Squad Contribution/MVP & EXP Growth -->
          <section class="result-left-col">
            <!-- Comprehensive Rating Box -->
            <div class="rank-evaluation-plate">
              <div class="rank-left">
                <span class="section-mini-title">◆ 综合讨伐评价 · OVERALL RATING</span>
                <div class="rank-ladder-row">
                  ${RESULT_DATA.ranks
                    .map(
                      (rk, idx) => `
                        <span class="rank-step ${idx <= stages.rankIdx ? 'is-passed' : ''} ${idx === stages.rankIdx ? 'is-current' : ''}">
                          ${rk}
                        </span>
                      `
                    )
                    .join('')}
                </div>
                <div class="rank-subscores">
                  ${RESULT_DATA.subScores
                    .map(
                      (sc) => `
                        <div class="subscore-row">
                          <span>${sc.label}</span>
                          <span class="mono-num">${sc.val}</span>
                          <strong>${sc.grade}</strong>
                        </div>
                      `
                    )
                    .join('')}
                </div>
              </div>

              <div class="rank-emblem-seal rank-${activeRank === 'S+' ? 'splus' : activeRank.toLowerCase()}">
                <span class="seal-caption">RANK</span>
                <strong>${activeRank}</strong>
              </div>
            </div>

            <!-- Squad Contribution, MVP, and EXP / Level Up -->
            <div class="squad-contrib-plate ${stages.showContrib ? 'is-revealed' : 'is-pending'}">
              <div class="section-mini-title">
                <span>◆ 队员贡献与经验成长 · CONTRIBUTION &amp; EXP (+${RESULT_DATA.expGain.toLocaleString()})</span>
                <span>最高贡献荣获 MVP</span>
              </div>

              <div class="contrib-rows">
                ${squad
                  .map((ch, idx) => {
                    const sh = shares[idx] || shares[3];
                    const startPct = Math.round((ch.exp / ch.expMax) * 100);
                    const endPct = sh.lvUp ? 100 : Math.min(96, startPct + 22);
                    const dispLv = stages.showExp && sh.lvUp ? ch.level + 1 : ch.level;
                    return `
                      <div class="contrib-member-row ${sh.isMvp && stages.showContrib ? 'is-mvp' : ''}">
                        <div class="cm-identity">
                          ${svgElementIcon(ch.element, 26)}
                          <div>
                            <div class="cm-name-line">
                              <strong>${ch.name}</strong>
                              <span class="cm-lv mono-num">Lv.${dispLv}</span>
                              ${
                                stages.showExp && sh.lvUp
                                  ? `<span class="lvup-flash-tag">LEVEL UP! ▲</span>`
                                  : ''
                              }
                            </div>
                            <div class="res-exp-track">
                              <div class="res-exp-fill" data-start="${startPct}" data-end="${stages.showExp ? endPct : startPct}"></div>
                            </div>
                          </div>
                        </div>

                        <div class="cm-contrib-meter">
                          <div class="cm-score-top">
                            <span>贡献值 <strong class="mono-num">${sh.score.toLocaleString()}</strong></span>
                            <span class="mono-num">${sh.pct}%</span>
                          </div>
                          <div class="contrib-bar-track">
                            <div class="contrib-bar-fill" data-pct="${sh.pct * 2.1}"></div>
                          </div>
                        </div>

                        <div class="cm-mvp-slot">
                          ${sh.isMvp && stages.showContrib ? `<span class="mvp-crown-badge">★ MVP ★</span>` : ''}
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </section>

          <!-- Right Column: Bronze, Silver, and Grand Gold Reward Chests -->
          <section class="result-chests-col">
            <div class="section-mini-title">
              <span>◆ 讨伐战利宝箱 · REWARD TREASURE CHESTS</span>
              <span>铜 → 银 → 金依次开启</span>
            </div>

            <div class="chests-trio-stage">
              ${RESULT_DATA.chests
                .map((chest) => {
                  const isOpen = chestOpenFlags[chest.rarity];
                  const isGold = chest.rarity === 'gold';
                  return `
                    <div class="chest-pedestal chest-tier-${chest.rarity} ${isOpen ? 'is-opened' : 'is-sealed'} ${isGold && isOpen ? 'gold-ceremony' : ''}">
                      ${isGold && isOpen ? `<div class="gold-astrolabe-halo"></div><div class="gold-light-pillar"></div>` : ''}
                      <div class="chest-head-row">
                        <span class="chest-title">${chest.title}</span>
                        ${svgRarityBadge(chest.rarity)}
                      </div>

                      <div class="chest-visual-wrap">
                        ${svgTreasureChest(chest.rarity, isOpen, isGold ? 116 : 96)}
                      </div>

                      <div class="chest-drops-list">
                        ${
                          isOpen
                            ? chest.drops
                                .map(
                                  (dr) => `
                                    <div class="loot-drop-item rarity-frame-${dr.rarity}">
                                      ${svgSigilIcon(dr.cat, dr.rarity, 24)}
                                      <div class="loot-txt">
                                        <strong>${dr.name}</strong>
                                        <span>${dr.type}</span>
                                      </div>
                                      ${svgRarityBadge(dr.rarity)}
                                    </div>
                                  `
                                )
                                .join('')
                            : `<div class="chest-sealed-hint">开启中……</div>`
                        }
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </section>
        </div>

        <!-- Footer: Skip Presentation Prompt & Replay / Return Options -->
        <footer class="result-footer-bar">
          <div class="result-skip-zone">
            ${
              !stages.allDone
                ? `
                  <button type="button" class="skip-anim-btn" data-action="skip-result" data-tour-id="result-skip-btn">
                    <span class="key-cap">Space</span><span>跳过演出，直接显示全部结算结果</span>
                  </button>
                `
                : `<span class="all-revealed-note">◆ 全部讨伐报酬已存入「晨星号」仓库</span>`
            }
          </div>

          <div class="result-bottom-actions">
            <button type="button" class="ceremonial-btn secondary" data-action="replay" data-tour-id="result-replay-btn">
              <span class="btn-cn">再来一次</span>
              <span class="btn-en">RETRY BATTLE</span>
            </button>
            <button type="button" class="ceremonial-btn primary" data-action="return-quest" data-tour-id="result-return-btn">
              <span class="btn-cn">返回</span>
              <span class="btn-en">RETURN TO COUNTER ▸</span>
            </button>
          </div>
        </footer>
      </div>
    `;

    this.root.querySelector('[data-action="skip-result"]')?.addEventListener('click', () => {
      sfx.select();
      this.app.skipResultAnimation();
    });

    this.root.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
      sfx.confirm();
      this.app.startBattleSortie();
    });

    this.root.querySelector('[data-action="return-quest"]')?.addEventListener('click', () => {
      sfx.confirm();
      this.app.navigateTo('quest');
    });
  }
}
