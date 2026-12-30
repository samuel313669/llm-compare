import { ELEMENT_META, getCharacterById, RARITY_META, RESULT_DATA } from '../data.js';
import { chestSvg, elementIcon, itemIcon, rarityChevronSvg } from '../icons.js';

export function renderResultScreen(root, state, actions) {
  const r = state.result || {
    rankDisplay: 'S+',
    rankLanded: true,
    rankScale: 1,
    expProgress: 1,
    contribProgress: 1,
    openedChests: { 'chest-copper': true, 'chest-silver': true, 'chest-gold': true },
    skipped: false,
  };

  const expPct = Math.round(78 + r.expProgress * 122);
  const leveledUp = expPct >= 100;
  const shownLevel = leveledUp ? 55 : 54;
  const barExp = leveledUp ? expPct - 100 : expPct;
  const maxDmg = Math.max(...RESULT_DATA.contributors.map((c) => c.damage));

  const chestKey = RESULT_DATA.chests.map((c) => (r.openedChests[c.id] ? '1' : '0')).join('');
  const allOpened = chestKey === '111';
  const showSkip = !allOpened || !r.rankLanded;

  if (root.dataset.activeView !== 'result') {
    root.innerHTML = `
      <section class="screen-view screen-result" aria-label="结算画面">
        <header class="hud-topbar">
          <div class="hud-title-block">
            <h1>任务完成</h1>
            <span class="hud-title-sub">QUEST CLEAR // ${RESULT_DATA.questName}</span>
          </div>
          <div style="display: flex; align-items: center; gap: 22px; margin-right: 145px;">
            <span style="font-size: 16px; color: var(--text-silver);">讨伐时间：<strong class="tabular" style="font-size: 24px; color: var(--gold-bright);">${RESULT_DATA.clearTime}</strong></span>
            <button type="button" class="game-btn game-btn--ghost" data-rref="skip-btn" data-action="result-skip" data-tour-target="result-skip-btn">
              <kbd class="game-keycap">Space</kbd> 跳过演出
            </button>
          </div>
        </header>

        <div class="result-top-grid">
          <div class="game-plate game-plate--gold result-rank-panel">
            <div>
              <div style="font-family: var(--font-mono); font-size: 14px; letter-spacing: 0.22em; color: var(--sky-accent);">OVERALL EVALUATION // 综合评价</div>
              <div data-rref="rank-sub" style="font-family: var(--font-display); font-size: 34px; color: var(--text-ivory); margin: 8px 0;">
                战绩评定中…
              </div>
              <div style="display: flex; gap: 18px; font-size: 15px; color: var(--text-silver);">
                <span>连携破防达成：×2</span>
                <span>全员连锁奥义：4 CHAIN</span>
                <span>无人阵亡奖励：+15%</span>
              </div>
            </div>

            <div class="rank-stamp-seal">
              <svg aria-hidden="true" viewBox="0 0 170 170" style="position: absolute; inset: 0; width: 100%; height: 100%;">
                <polygon points="85,6 154,45 154,125 85,164 16,125 16,45" fill="rgba(249,227,160,0.14)" stroke="#f9e3a0" stroke-width="3"/>
                <polygon points="85,16 144,50 144,120 85,154 26,120 26,50" fill="none" stroke="rgba(249,227,160,0.45)" stroke-width="1.5"/>
              </svg>
              <span data-rref="rank-seal" style="position: relative; z-index: 1;">C</span>
            </div>
          </div>

          <div class="game-plate" style="padding: 22px 28px; display: flex; flex-direction: column; justify-content: space-between;">
            <div style="display: flex; align-items: baseline; justify-content: space-between;">
              <span style="font-size: 14px; letter-spacing: 0.14em; color: var(--sky-accent);">经验增长 // EXP GAIN</span>
              <span class="tabular" data-rref="exp-gain" style="font-size: 20px; font-weight: 700; color: var(--text-up);">+0 EXP</span>
            </div>

            <div style="display: flex; align-items: baseline; justify-content: space-between; margin: 6px 0;">
              <span style="font-family: var(--font-display); font-size: 28px;">艾琳 · <strong class="tabular" data-rref="exp-lvl" style="color: var(--gold-bright);">Lv.54</strong></span>
              <span data-rref="exp-badge"></span>
            </div>

            <div class="power-bar-track" style="height: 14px;">
              <div class="power-bar-fill" data-rref="exp-bar" style="width: 78%;"></div>
            </div>
            <div class="tabular" data-rref="exp-note" style="font-size: 13px; color: var(--text-silver); margin-top: 6px;">
              小队全员经验同步结算中…
            </div>
          </div>
        </div>

        <div class="result-main-grid">
          <article class="game-plate" style="padding: 22px 26px;">
            <div style="font-size: 15px; letter-spacing: 0.14em; color: var(--gold-bright); margin-bottom: 14px;">
              队伍贡献与 MVP // PARTY CONTRIBUTION
            </div>
            <div class="contrib-list">
              ${RESULT_DATA.contributors
                .map((c, idx) => {
                  const ch = getCharacterById(c.id);
                  const el = ELEMENT_META[c.element];
                  return `
                    <div class="contrib-row ${c.mvp ? 'is-mvp' : ''}">
                      <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="color: var(--el-color); display: inline-flex;" data-element="${c.element}">${elementIcon(c.element, 20)}</span>
                        <div>
                          <div style="display: flex; align-items: center; gap: 8px;">
                            <strong style="font-size: 20px;">${ch.name}</strong>
                            ${c.mvp ? '<span class="mvp-crown-pill">MVP</span>' : ''}
                          </div>
                          <span data-rref="c-brk-${idx}" style="font-size: 12px; color: var(--text-muted);">${el.cn} · 破防贡献 0</span>
                        </div>
                      </div>

                      <div class="power-bar-track" style="height: 12px;">
                        <div class="power-bar-fill" data-rref="c-bar-${idx}" style="width: 0%; background: ${c.mvp ? 'linear-gradient(90deg, #ffd45e, #fff2b2)' : 'linear-gradient(90deg, var(--sky-accent), var(--elem-wind))'};"></div>
                      </div>

                      <div class="tabular" data-rref="c-dmg-${idx}" style="text-align: right; font-size: 20px; font-weight: 700; color: ${c.mvp ? 'var(--gold-bright)' : 'var(--text-ivory)'};">
                        0
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </article>

          <article class="game-plate game-plate--gold" style="padding: 22px 26px; display: flex; flex-direction: column;">
            <div style="font-size: 15px; letter-spacing: 0.14em; color: var(--gold-bright); margin-bottom: 14px;">
              讨伐报酬宝箱 // REWARD CHESTS (点击逐个开启)
            </div>

            <div class="chests-row">
              ${RESULT_DATA.chests
                .map(
                  (chest) => `
                  <button
                    type="button"
                    class="chest-card-btn"
                    data-rarity="${chest.rarity}"
                    data-action="open-chest"
                    data-chest-id="${chest.id}"
                    data-tour-target="chest-${chest.id}"
                  >
                    <span data-rref="chest-svg-${chest.id}">${chestSvg(chest.rarity, false, 82)}</span>
                    <span class="rarity-badge" data-rarity="${chest.rarity}">
                      ${rarityChevronSvg(chest.rarity, 13)}
                      <span>${RARITY_META[chest.rarity].cn}宝箱</span>
                    </span>
                    <span data-rref="chest-lbl-${chest.id}" style="font-size: 13px; color: var(--text-silver);">点击开启</span>
                  </button>
                `
                )
                .join('')}
            </div>

            <div class="loot-reveal-grid" data-rref="loot-grid"></div>
          </article>
        </div>

        <footer class="hud-footer-prompts">
          <button type="button" class="game-btn game-btn--ghost" data-action="result-return" data-tour-target="result-return-btn">
            <kbd class="game-keycap">Esc</kbd> 返回任务柜台
          </button>
          <div class="prompt-legend">
            <span class="prompt-legend-item"><kbd class="game-keycap">Space</kbd> 跳过结算演出 / 开启全部宝箱</span>
          </div>
          <button type="button" class="game-btn game-btn--primary" data-action="result-replay" data-tour-target="result-replay-btn">
            <span>再来一次 · 再次挑战</span>
          </button>
        </footer>
      </section>
    `;

    root.dataset.activeView = 'result';
    root.dataset.chestKey = '';

    if (actions) {
      root.querySelector('[data-action="result-skip"]')?.addEventListener('click', actions.skipResult);
      root.querySelectorAll('[data-action="open-chest"]').forEach((btn) => {
        btn.addEventListener('click', () => actions.openChest(btn.getAttribute('data-chest-id')));
      });
      root.querySelector('[data-action="result-replay"]')?.addEventListener('click', actions.replayBattle);
      root.querySelector('[data-action="result-return"]')?.addEventListener('click', actions.returnQuest);
    }
  }

  const q = (ref) => root.querySelector(`[data-rref="${ref}"]`);

  // Patch animated metrics in place
  const skipBtn = q('skip-btn');
  if (skipBtn) skipBtn.style.display = showSkip ? 'inline-flex' : 'none';

  q('rank-sub').textContent = r.rankLanded ? '辉煌战果 · 完美压制讨伐' : '战绩评定中…';
  const seal = q('rank-seal');
  seal.textContent = r.rankDisplay;
  seal.style.transform = `scale(${r.rankScale.toFixed(3)})`;

  q('exp-gain').textContent = `+${Math.round(RESULT_DATA.expGain * r.expProgress).toLocaleString()} EXP`;
  q('exp-lvl').textContent = `Lv.${shownLevel}`;
  q('exp-bar').style.width = `${barExp}%`;
  q('exp-badge').innerHTML = leveledUp
    ? '<span class="rarity-badge" data-rarity="gold" style="font-size: 14px;">LEVEL UP! 54 → 55</span>'
    : `<span class="tabular" style="font-size: 14px; color: var(--text-muted);">${barExp}%</span>`;
  q('exp-note').textContent = leveledUp
    ? '升级奖励：生命 +140 · 攻击 +48 · 暴击 +1%'
    : '小队全员经验同步结算中…';

  RESULT_DATA.contributors.forEach((c, idx) => {
    const el = ELEMENT_META[c.element];
    const barW = Math.round((c.damage / maxDmg) * 100 * r.contribProgress);
    const dmgShown = Math.round(c.damage * r.contribProgress);
    q(`c-brk-${idx}`).textContent = `${el.cn} · 破防贡献 ${Math.round(c.breakScore * r.contribProgress).toLocaleString()}`;
    q(`c-bar-${idx}`).style.width = `${barW}%`;
    q(`c-dmg-${idx}`).textContent = dmgShown.toLocaleString();
  });

  // Update chests & loot only when chest open state changes
  if (root.dataset.chestKey !== chestKey) {
    root.dataset.chestKey = chestKey;
    for (const chest of RESULT_DATA.chests) {
      const opened = Boolean(r.openedChests[chest.id]);
      const card = root.querySelector(`[data-chest-id="${chest.id}"]`);
      if (card) card.classList.toggle('is-opened', opened);
      const svgBox = q(`chest-svg-${chest.id}`);
      if (svgBox) svgBox.innerHTML = chestSvg(chest.rarity, opened, 82);
      const lbl = q(`chest-lbl-${chest.id}`);
      if (lbl) {
        lbl.textContent = opened ? '已开启' : '点击开启';
        lbl.style.color = opened ? 'var(--gold-bright)' : 'var(--text-silver)';
      }
    }

    q('loot-grid').innerHTML = RESULT_DATA.chests
      .filter((c) => r.openedChests[c.id])
      .flatMap((c) => c.drops)
      .map(
        (drop) => `
        <div class="loot-drop-item" data-rarity="${drop.rarity}">
          <span style="color: var(--rar-color); display: inline-flex;">${itemIcon(drop.icon, 20)}</span>
          <span style="font-size: 15px; font-weight: 700; color: var(--text-ivory); flex: 1;">${drop.name}</span>
          <span style="color: var(--rar-color); font-size: 12px; font-weight: 700;">${RARITY_META[drop.rarity].cn}</span>
        </div>
      `
      )
      .join('');
  }
}
