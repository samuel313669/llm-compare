import { ELEMENT_META } from '../data.js';
import { elementIcon, weaponIcon } from '../icons.js';

export function renderUltimateScreen(root, state, actions) {
  const b = state.battleState;
  const u = b.ultState;
  const initEl = ELEMENT_META[u.initiator.element];
  const partySig = u.chainChars.map((c) => c.id).join('|');

  if (root.dataset.activeView !== 'ultimate' || root.dataset.ultParty !== partySig) {
    root.innerHTML = `
      <section class="screen-view screen-ultimate" aria-label="奥义与连锁奥义演出">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <div>
            <div style="font-family: var(--font-mono); font-size: 14px; letter-spacing: 0.28em; color: var(--sky-accent);">
              SKYBOUND ART // CHAIN BURST SEQUENCE
            </div>
            <h1 data-uref="heading" style="margin: 4px 0 0; font-family: var(--font-display); font-size: 40px; letter-spacing: 0.14em; color: var(--gold-bright);">
              奥义连锁 · 1 CHAIN
            </h1>
          </div>

          <div class="game-plate" style="padding: 12px 24px; min-width: 340px; margin-right: 120px;">
            <div style="display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 6px;">
              <span style="color: #ff7e7e;">焰冠龙 伊格瑞斯 · 超载槽</span>
              <strong data-uref="boss-mode-lbl" class="tabular" style="color: #ff6b6b;">86%</strong>
            </div>
            <div class="boss-mode-track">
              <div data-uref="boss-mode-fill" class="boss-mode-fill" style="width: 86%;"></div>
            </div>
          </div>
        </div>

        <div class="ult-chain-strip">
          ${u.chainChars
            .map((ch, idx) => {
              const step = u.chainSteps[idx];
              const el = ELEMENT_META[ch.element];
              return `
                <article class="chain-cutin-card" data-uref="card-${idx}" data-element="${ch.element}">
                  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                    <span class="tabular" style="font-size: 14px; font-weight: 700; color: var(--el-color); letter-spacing: 0.14em;">
                      ${step.label}
                    </span>
                    <span class="elem-badge" data-element="${ch.element}">
                      ${elementIcon(ch.element, 15)}
                      <span>${el.cn}</span>
                    </span>
                  </div>

                  <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 10px;">
                    <span style="color: var(--el-color); display: inline-flex;">${weaponIcon(ch.weapon, 28)}</span>
                    <span style="font-family: var(--font-display); font-size: 26px; font-weight: 700;">${ch.name}</span>
                  </div>

                  <div style="font-size: 18px; font-weight: 700; color: var(--gold-bright); margin-bottom: 6px;">${ch.ultimateName}</div>
                  <div style="font-size: 13px; color: var(--text-silver); min-height: 36px;">${ch.ultimateQuote}</div>

                  <div data-uref="card-dmg-${idx}" class="tabular" style="margin-top: 10px; font-size: 14px; color: var(--text-muted);">等待连锁衔接…</div>
                </article>
              `;
            })
            .join('')}
        </div>

        <div class="ult-finisher-center" data-uref="finisher-box"></div>

        <div style="display: flex; align-items: center; justify-content: space-between;">
          <span style="font-family: var(--font-mono); font-size: 13px; color: var(--text-muted);">
            INITIATOR ELEMENT: ${u.initiator.name} (${initEl.cn} / ${initEl.en})
          </span>
          <div style="display: flex; gap: 12px;" data-uref="ult-actions">
            <button type="button" class="game-btn game-btn--ghost" data-action="ult-replay">重播连锁演出</button>
            <button type="button" class="game-btn game-btn--primary" data-action="ult-finish">进入破防收尾 ▶</button>
          </div>
        </div>
      </section>
    `;

    root.dataset.activeView = 'ultimate';
    root.dataset.ultParty = partySig;

    if (actions) {
      root.querySelector('[data-action="ult-replay"]')?.addEventListener('click', actions.replayUltimate);
      root.querySelector('[data-action="ult-finish"]')?.addEventListener('click', actions.finishUltimate);
    }
  }

  const q = (ref) => root.querySelector(`[data-uref="${ref}"]`);
  q('heading').textContent = `奥义连锁 · ${u.activeChainCount} CHAIN`;

  const modeLbl = q('boss-mode-lbl');
  modeLbl.textContent = u.bossBroken ? '破防 BREAK!!' : `${u.bossModeAfterPct}%`;
  modeLbl.style.color = u.bossBroken ? '#4ce5ff' : '#ff6b6b';
  const modeFill = q('boss-mode-fill');
  modeFill.classList.toggle('is-break', u.bossBroken);
  modeFill.style.width = `${u.bossModeAfterPct}%`;

  const acts = q('ult-actions');
  if (acts) acts.style.display = state.isExport ? 'none' : 'flex';

  u.chainChars.forEach((_, idx) => {
    const active = idx < u.activeChainCount;
    const step = u.chainSteps[idx];
    const card = q(`card-${idx}`);
    const dmgEl = q(`card-dmg-${idx}`);
    card.classList.toggle('is-active', active);
    if (active) {
      dmgEl.style.fontSize = '22px';
      dmgEl.style.fontWeight = '800';
      dmgEl.style.color = '#ffe37a';
      dmgEl.textContent = `${step.dmg.toLocaleString()} DMG`;
    } else {
      dmgEl.style.fontSize = '14px';
      dmgEl.style.fontWeight = '400';
      dmgEl.style.color = 'var(--text-muted)';
      dmgEl.textContent = '等待连锁衔接…';
    }
  });

  const finBox = q('finisher-box');
  if (u.fullBurst) {
    finBox.innerHTML = `
      <div class="full-burst-badge">全员连锁 · FULL BURST!! (${initEl.cn}属性终结技)</div>
      <h2 class="finisher-title">${u.finisherName}</h2>
      <div class="chain-total-dmg-box">
        <div style="font-size: 14px; letter-spacing: 0.24em; color: var(--sky-accent); margin-bottom: 4px;">
          CHAIN BURST TOTAL DAMAGE // 连锁总伤害
        </div>
        <div class="chain-total-val tabular">${u.totalDamage.toLocaleString()}</div>
        ${
          u.bossBroken
            ? `<div style="margin-top: 8px; font-size: 18px; font-weight: 700; color: #4ce5ff; letter-spacing: 0.16em;">
                 首领超载击破 · 破防 BREAK!!
               </div>`
            : ''
        }
      </div>
    `;
  } else {
    finBox.innerHTML = `
      <div class="game-plate" style="padding: 20px 44px;">
        <div style="font-family: var(--font-mono); font-size: 15px; letter-spacing: 0.24em; color: var(--gold-bright);">
          CHAIN LINK IN PROGRESS (${u.activeChainCount}/4)
        </div>
        <div style="font-family: var(--font-display); font-size: 36px; margin-top: 6px; color: var(--text-ivory);">
          全员奥义共鸣加速中 — 即将触发「全员连锁」终结技
        </div>
      </div>
    `;
  }
}
