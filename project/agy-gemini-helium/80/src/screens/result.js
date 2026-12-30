/* 4.6 结算画面 (Quest Complete, S+ Rank Reveal, Contribution & MVP, XP/Level-Up, 3-Tier Treasure Chests) */
import { RESULT_CHESTS, ELEMENTS } from '../data.js';
import { formatClock, formatNum, getHero, getSelectedQuest, easeOutCubic } from '../state.js';
import { astrolabeSvg, chestSvg, elementIcon, itemMiniIcon } from '../icons.js';
import { audio } from '../audio.js';

const RANK_SEQ = ['C', 'B', 'A', 'S', 'S+'];

export function renderResultMarkup() {
  return `
    <div class="result-wrap">
      <header class="result-header">
        <div>
          <div class="rh-kicker">QUEST COMPLETE · 讨伐达成</div>
          <h2 class="rh-title">任务完成</h2>
        </div>
        <div class="rh-quest-meta">
          <div class="rh-meta-cell">
            <div class="lbl">完成任务</div>
            <div class="val" id="res-qname" style="font-family:var(--font-display);font-size:28px;">熔炉之巅的咆哮</div>
          </div>
          <div class="rh-meta-cell">
            <div class="lbl">通关时间</div>
            <div class="val" id="res-time">03:18.42</div>
          </div>
        </div>
      </header>

      <div class="result-main">
        <!-- Left: Overall Rank Seal -->
        <aside class="sky-panel rank-panel">
          <div class="rank-label">综合评价</div>
          <div class="rank-medallion">
            ${astrolabeSvg('rank-astrolabe')}
            <div class="rank-glyph" id="res-rank-glyph">S+</div>
          </div>
          <div class="rank-metrics">
            <div class="rm-box"><div class="lbl">倒地次数</div><div class="val" style="color:var(--emerald-bright);">0</div></div>
            <div class="rm-box"><div class="lbl">首领破防</div><div class="val">1 次</div></div>
            <div class="rm-box"><div class="lbl">全员连锁</div><div class="val" style="color:var(--gold-bright);">达成</div></div>
            <div class="rm-box"><div class="lbl">伤害效率</div><div class="val">142%</div></div>
          </div>
        </aside>

        <!-- Right: Contribution + Chests -->
        <div class="result-right">
          <section class="sky-panel contrib-panel">
            <div class="cp-head">
              <h3>小队贡献与经验成长</h3>
              <span class="cp-lvup-pill" id="res-lvup-pill">★ LEVEL UP · 艾琳 Lv.62 → Lv.63</span>
            </div>
            <div class="contrib-rows" id="res-contrib-rows"></div>
          </section>

          <section class="sky-panel chest-panel">
            <div class="cp-head" style="margin-bottom:6px;">
              <h3>奖励宝箱（铜 · 银 · 金）</h3>
              <span style="font-size:14px;color:var(--gold-bright);letter-spacing:0.12em;" id="res-chest-status">依次开启中…</span>
            </div>
            <div class="chest-stage" id="res-chest-stage"></div>
          </section>
        </div>
      </div>

      <footer class="result-footer">
        <div style="display:flex;align-items:center;gap:16px;">
          <button type="button" class="hub-back-btn" id="btn-res-skip" data-tour-id="res-skip">跳过演出 [Space]</button>
          <span style="font-size:14px;color:var(--ink-muted);">按 Enter 再次挑战 · 按 Esc 返回任务柜台</span>
        </div>
        <div class="rf-right">
          <button type="button" class="g-btn g-btn-navy rf-btn" id="btn-res-return" data-tour-id="res-return">返回任务</button>
          <button type="button" class="g-btn g-btn-gold rf-btn" id="btn-res-retry" data-tour-id="res-retry">再来一次</button>
        </div>
      </footer>
    </div>
  `;
}

export function bindResultEvents(root, app) {
  root.querySelector('#btn-res-skip').addEventListener('click', () => {
    app.state.resultSkipped = true;
    app.state.resultTime = 20;
    audio.click();
    updateResultVisuals(root, app.state, app.virtualTime);
  });

  root.querySelector('#btn-res-retry').addEventListener('click', () => {
    audio.confirm();
    app.startBattle('auto');
  });

  root.querySelector('#btn-res-return').addEventListener('click', () => {
    audio.back();
    app.goTo('quest');
  });
}

export function getResultFxEvents(resTime) {
  return [
    { kind: 'burst', start: 1.9, dur: 1.0, x: 248, y: 510, color: '#ffe07c', rays: 20, maxRadius: 340, seed: 50 },
    { kind: 'confetti', start: 5.5, dur: 1.6, x: 740, y: 690, colors: ['#c98656', '#f0be96', '#ffe599'], seed: 61 },
    { kind: 'confetti', start: 7.5, dur: 1.6, x: 1120, y: 690, colors: ['#a7bdd4', '#e8f1fb', '#8ad6ff'], seed: 62 },
    // Grand Gold Chest Celebration!
    { kind: 'burst', start: 9.4, dur: 2.0, x: 1520, y: 680, color: '#ffe680', rays: 28, maxRadius: 380, seed: 63 },
    { kind: 'ring', start: 9.4, dur: 1.2, x: 1520, y: 680, color: '#fff3b0', radius: 360 },
    { kind: 'confetti', start: 9.5, dur: 2.0, x: 1520, y: 690, colors: ['#ffe599', '#e6b13e', '#fff7d6', '#38d69c'], seed: 64 },
  ].map((ev) => ({ ...ev, start: ev.start })); // relative to resTime
}

export function updateResultVisuals(root, state, globalT) {
  const rt = state.resultSkipped ? 20 : state.resultTime;
  const q = getSelectedQuest(state);

  root.querySelector('#res-qname').textContent = q.name;
  const timeRoll = Math.min(1, rt / 1.1);
  root.querySelector('#res-time').textContent = formatClock(state.lastClearTime * easeOutCubic(timeRoll));

  // Rank spin reveal (C -> B -> A -> S -> S+)
  const rankEl = root.querySelector('#res-rank-glyph');
  const rankIdx = rt < 2.1 ? Math.min(4, Math.floor((rt / 2.1) * 5)) : 4;
  rankEl.textContent = RANK_SEQ[rankIdx];
  const slamP = rt >= 2.0 ? Math.min(1, (rt - 2.0) / 0.35) : 1;
  const rankScale = rt >= 2.0 && rt < 2.35 ? 1.48 - easeOutCubic(slamP) * 0.48 : 1.0;
  rankEl.style.transform = `scale(${rankScale.toFixed(3)})`;
  const astro = root.querySelector('.rank-astrolabe');
  if (astro) {
    astro.style.position = 'absolute';
    astro.style.width = '240px';
    astro.style.height = '240px';
    astro.style.opacity = '0.45';
    astro.style.transform = `rotate(${(globalT * 10).toFixed(1)}deg)`;
  }

  // Contribution rows & XP growth
  const defaultShares = [0.384, 0.236, 0.208, 0.172];
  const contrib = state.lastContrib || state.party.map((hid, i) => ({
    heroId: hid,
    share: defaultShares[i],
    dmg: Math.round(2648000 * defaultShares[i]),
    xpGain: i === 0 ? 48 : 34,
    leveledUp: i === 0 || i === 2,
  }));
  const maxDmg = Math.max(...contrib.map((c) => c.dmg));
  const cReveal = easeOutCubic(Math.max(0, Math.min(1, (rt - 1.6) / 2.2)));
  const xpDone = rt >= 3.8;
  root.querySelector('#res-lvup-pill').style.opacity = xpDone ? '1' : '0.25';

  root.querySelector('#res-contrib-rows').innerHTML = contrib.map((c) => {
    const h = getHero(c.heroId);
    const el = ELEMENTS[h.element];
    const isMvp = c.dmg === maxDmg;
    const shownDmg = Math.round(c.dmg * cReveal);
    const barPct = ((c.dmg / maxDmg) * 100 * cReveal).toFixed(1);
    const lvText = c.leveledUp && xpDone ? `Lv.${h.level} → <strong>Lv.${h.level + 1} UP!</strong>` : `Lv.${h.level} (+${Math.round(c.xpGain * cReveal)}% XP)`;
    return `
      <div class="c-row${isMvp ? ' is-mvp' : ''}" style="--c-el:${el.color};">
        <div class="c-top">
          <div class="c-name-grp">${elementIcon(h.element, 17)}<span class="c-name">${h.name}</span><span style="font-size:13px;color:var(--ink-muted);">${Math.round(c.share * 1000) / 10}%</span>${isMvp ? '<span class="c-mvp-badge">★ MVP</span>' : ''}</div>
          <span class="c-dmg">${formatNum(shownDmg)}</span>
        </div>
        <div class="c-bar-track"><div class="c-bar-fill" style="width:${barPct}%;"></div></div>
        <div class="c-xp-line"><span>贡献伤害</span><span>${lvText}</span></div>
      </div>
    `;
  }).join('');

  // Treasure Chests: Bronze (5.4s) -> Silver (7.4s) -> Gold (9.3s)
  const openTimes = [5.1, 7.1, 9.0];
  let openedCount = 0;
  const stage = root.querySelector('#res-chest-stage');
  stage.innerHTML = RESULT_CHESTS.map((ch, i) => {
    const t0 = openTimes[i];
    const shakeAmt = rt >= t0 - 0.65 && rt < t0 ? Math.sin(rt * 38) * 5 : 0;
    const openP = easeOutCubic(Math.max(0, Math.min(1, (rt - t0) / 0.55)));
    const isOpened = rt >= t0;
    if (isOpened) openedCount++;
    const showItems = rt >= t0 + 0.25;
    return `
      <div class="chest-card rar-${ch.rarity}${ch.rarity === 'gold' ? ' is-gold' : ''}${isOpened ? ' is-opened' : ''}">
        <div class="chest-rays" style="transform:translate(-50%,-50%) rotate(${(globalT * (ch.rarity === 'gold' ? 28 : 14)).toFixed(1)}deg);"></div>
        <div class="chest-tier-lbl">${ch.label}</div>
        <div class="chest-svg-wrap" style="transform:translateX(${shakeAmt.toFixed(1)}px);">${chestSvg(ch.rarity, openP)}</div>
        <div class="chest-loot-list">
          ${ch.items.map((it) => `
            <div class="loot-chip rar-${it.rarity}${showItems ? ' is-shown' : ''}">
              <span class="loot-chip-name">${itemMiniIcon(it.icon, it.rarity)}<span>${it.name}</span></span>
              <span class="loot-chip-qty">${it.qty}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  root.querySelector('#res-chest-status').textContent = openedCount === 3 ? '✦ 全部开启完成' : `已开启 ${openedCount} / 3`;
}
