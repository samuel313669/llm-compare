import { ELEMENT_META, QUESTS } from '../data.js';
import { elementIcon, lockReticleSvg, skillIcon } from '../icons.js';

const LAYER_COLORS = [
  'linear-gradient(90deg, #ff3838, #ff7043)', // Layer 1 (last)
  'linear-gradient(90deg, #e86b28, #ffb347)', // Layer 2
  'linear-gradient(90deg, #d89b2b, #ffe066)', // Layer 3
  'linear-gradient(90deg, #c94e32, #ff8f59)', // Layer 4
];

function buildBattleSkeleton(root, state, actions) {
  const b = state.battleState;
  const quest = QUESTS.find((q) => q.id === (state.selectedQuestId || 'q-ext-1')) || QUESTS[4];
  const bossEl = ELEMENT_META[quest.bossElement];
  const weakEl = ELEMENT_META[quest.weakness];

  root.innerHTML = `
    <section class="screen-view screen-battle" aria-label="战斗画面">
      <div class="battle-top-row">
        <div class="battle-quest-badge">
          <div style="font-size: 12px; letter-spacing: 0.14em; color: var(--sky-accent);">ACTIVE OPERATION // 交战海域</div>
          <div style="font-family: var(--font-display); font-size: 19px; color: var(--gold-bright); margin-top: 2px;">${quest.name}</div>
          <div style="font-size: 13px; color: var(--text-silver); margin-top: 2px;">${quest.location}</div>
        </div>

        <article class="boss-hud" data-bref="boss-hud" aria-label="首领状态">
          <div class="boss-hud-head">
            <div class="boss-name-row">
              <span class="elem-badge" data-element="${quest.bossElement}">
                ${elementIcon(quest.bossElement, 16)}
                <span>${bossEl.cn}</span>
              </span>
              <div>
                <div style="font-size: 12px; letter-spacing: 0.14em; color: var(--text-muted);">${quest.bossTitle} · Lv.${quest.bossLevel}</div>
                <div class="boss-title-cn">${quest.bossName}</div>
              </div>
              <span class="elem-badge" data-element="${quest.weakness}">
                ${elementIcon(quest.weakness, 15)}
                <span>弱点：${weakEl.cn}</span>
              </span>
            </div>

            <div style="display: flex; align-items: center; gap: 12px;">
              <span class="tabular" data-bref="boss-layer-label" style="font-size: 17px; font-weight: 700; color: var(--gold-bright);">×4</span>
              <div class="boss-layer-stocks" data-bref="boss-stocks">
                <span class="boss-stock-pip is-active"></span>
                <span class="boss-stock-pip is-active"></span>
                <span class="boss-stock-pip is-active"></span>
                <span class="boss-stock-pip is-active"></span>
              </div>
            </div>
          </div>

          <div class="boss-hp-track">
            <div class="boss-hp-underlayer" data-bref="boss-hp-under"></div>
            <div class="boss-hp-fill" data-bref="boss-hp-fill" style="width: 100%;"></div>
          </div>

          <div class="boss-mode-row">
            <span class="tabular" data-bref="boss-mode-tag" style="font-size: 13px; font-weight: 700; letter-spacing: 0.12em; color: var(--gold-bright);">MODE // 平常</span>
            <div class="boss-mode-track">
              <div class="boss-mode-fill" data-bref="boss-mode-fill" style="width: 0%;"></div>
            </div>
            <span class="tabular" data-bref="boss-mode-pct" style="font-size: 13px; text-align: right; color: var(--text-silver);">模式槽 0%</span>
          </div>
        </article>

        <div class="battle-right-controls">
          <div class="game-plate" style="padding: 8px 14px; font-size: 12px; color: var(--text-silver);" data-bref="flow-status">
            AUTO 编排演示中 · 按 1–4/R 可接管操作
          </div>
          <div style="display: flex; gap: 8px;" data-hide-export="true">
            <button type="button" class="game-btn game-btn--ghost" style="padding: 6px 14px; font-size: 13px;" data-action="battle-replay">重播战斗</button>
            <button type="button" class="game-btn game-btn--ghost" style="padding: 6px 14px; font-size: 13px;" data-action="battle-back">返回编队</button>
          </div>
        </div>
      </div>

      <div class="battle-arena-space">
        <div class="target-lock-reticle" data-bref="lock-reticle">
          <div data-bref="lock-svg" style="display: grid; place-items: center;">${lockReticleSvg(true)}</div>
          <span class="lock-label-tag">LOCK-ON // 焰冠龙 伊格瑞斯</span>
        </div>

        <div class="damage-popups-layer" data-bref="popups-layer"></div>
        <div data-bref="banner-slot"></div>
      </div>

      <div class="battle-bottom-row">
        <!-- 4-Member Party HUD -->
        <div class="battle-party-stack" data-bref="party-stack" aria-label="小队状态">
          ${b.partyMembers
            .map(
              (m, idx) => `
            <div class="battle-member-plate ${m.isPlayer ? 'is-player' : ''}" data-bref="member-plate-${idx}">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="color: var(--el-color); display: inline-flex;" data-element="${m.char.element}">${elementIcon(m.char.element, 18)}</span>
                <div>
                  <div style="font-size: ${m.isPlayer ? '18px' : '15px'}; font-weight: 700; color: ${m.isPlayer ? 'var(--gold-bright)' : 'var(--text-ivory)'};">
                    ${m.char.name}
                    ${m.isPlayer ? '<span style="font-size: 11px; color: var(--sky-accent); margin-left: 4px;">操作</span>' : ''}
                  </div>
                  <div class="tabular" style="font-size: 11px; color: var(--text-muted);">Lv.${m.char.level}</div>
                </div>
              </div>

              <div>
                <div class="mini-bar-track"><div class="mini-hp-fill" data-bref="m-hp-bar-${idx}" style="width: 100%;"></div></div>
                <div class="mini-ult-track"><div class="mini-ult-fill" data-bref="m-ult-bar-${idx}" style="width: 0%;"></div></div>
              </div>

              <div class="tabular" style="text-align: right; font-size: 13px;">
                <div data-bref="m-hp-num-${idx}" style="color: var(--text-ivory);">${m.hpVal}</div>
                <div data-bref="m-ult-num-${idx}" style="color: var(--sky-accent); font-weight: 700;">奥义 0%</div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>

        <!-- Link Gauge -->
        <div class="link-gauge-widget" data-bref="link-widget">
          <div style="position: relative; width: 108px; height: 108px; display: grid; place-items: center;">
            <svg width="108" height="108" viewBox="0 0 108 108" aria-hidden="true">
              <circle cx="54" cy="54" r="44" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="8"/>
              <circle
                data-bref="link-ring"
                cx="54"
                cy="54"
                r="44"
                fill="none"
                stroke="#39e5a6"
                stroke-width="8"
                stroke-linecap="butt"
                stroke-dasharray="276.46"
                stroke-dashoffset="276.46"
                transform="rotate(-90 54 54)"
              />
            </svg>
            <div style="position: absolute; text-align: center;">
              <div style="font-size: 11px; letter-spacing: 0.14em; color: var(--text-muted);">LINK</div>
              <div class="tabular" data-bref="link-pct" style="font-size: 24px; font-weight: 800; color: var(--elem-wind);">0%</div>
            </div>
          </div>
          <div data-bref="link-status" style="margin-top: 8px; font-size: 13px; font-weight: 700; letter-spacing: 0.08em; color: var(--text-silver);">
            连携值充能中
          </div>
        </div>

        <!-- 4-Skill Bar + Ultimate Trigger -->
        <div class="skill-deck" aria-label="技能与奥义栏">
          ${b.skillStates
            .map(
              (skState, idx) => `
            <button
              type="button"
              class="skill-slot-btn is-ready"
              data-action="cast-skill"
              data-slot="${idx}"
              data-bref="skill-btn-${idx}"
              data-tour-target="battle-skill-${idx}"
            >
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span class="game-keycap">${idx + 1}</span>
                <span style="color: var(--elem-wind); display: inline-flex;">${skillIcon(skState.skill.icon, 22)}</span>
              </div>
              <div>
                <div data-bref="skill-name-${idx}" style="font-size: 16px; font-weight: 700; color: var(--text-ivory);">${skState.skill.name}</div>
                <div data-bref="skill-sub-${idx}" class="tabular" style="font-size: 12px; color: var(--gold-bright);">就绪 READY</div>
              </div>
              <div class="skill-cd-mask" data-bref="skill-mask-${idx}" style="height: 0%;"></div>
              <div class="skill-cd-timer" data-bref="skill-timer-${idx}" style="display: none;"></div>
            </button>
          `
            )
            .join('')}

          <button
            type="button"
            class="ult-launch-btn"
            data-action="cast-ult"
            data-bref="ult-btn"
            data-tour-target="battle-ult-btn"
          >
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <span class="game-keycap">R</span>
              <span data-bref="ult-pct-badge" class="tabular" style="font-size: 18px; font-weight: 800; color: var(--gold-bright);">0%</span>
            </div>
            <div>
              <div style="font-size: 12px; letter-spacing: 0.14em; color: var(--elem-wind);">SKYBOUND ART</div>
              <div style="font-family: var(--font-display); font-size: 19px; font-weight: 700; color: var(--text-ivory);">释放奥义</div>
              <div data-bref="ult-sub" style="font-size: 12px; color: var(--text-muted);">蓄力中 · Space 攻击</div>
            </div>
          </button>
        </div>
      </div>
    </section>
  `;

  if (actions) {
    root.querySelectorAll('[data-action="cast-skill"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.castSkill(Number(btn.getAttribute('data-slot'))));
    });
    root.querySelector('[data-action="cast-ult"]')?.addEventListener('click', actions.castUltimate);
    root.querySelector('[data-action="battle-replay"]')?.addEventListener('click', actions.replayBattle);
    root.querySelector('[data-action="battle-back"]')?.addEventListener('click', actions.backToParty);
  }
}

export function renderBattleScreen(root, state, actions) {
  const b = state.battleState;
  const skillSig = b.skillStates.map((s) => s.skill.id).join('|');
  const partySig = b.partyMembers.map((m) => m.char.id).join('|');
  const needsRebuild =
    root.dataset.activeView !== 'battle' ||
    root.dataset.skillSig !== skillSig ||
    root.dataset.partySig !== partySig;

  if (needsRebuild) {
    buildBattleSkeleton(root, state, actions);
    root.dataset.activeView = 'battle';
    root.dataset.skillSig = skillSig;
    root.dataset.partySig = partySig;
  }

  const q = (ref) => root.querySelector(`[data-bref="${ref}"]`);

  // Export mode hides manual battle control buttons cleanly
  root.querySelectorAll('[data-hide-export="true"]').forEach((el) => {
    el.style.display = state.isExport ? 'none' : 'flex';
  });
  const flowEl = q('flow-status');
  if (flowEl) {
    flowEl.textContent = state.isExport
      ? 'BATTLE TELEMETRY // 实战状态'
      : state.manualBattleMode
      ? '自由操控中 · 按 1–4 放技能 / Space 斩击 / R 奥义'
      : 'AUTO 流程演绎中 · 按 1–4 / R 随时接管';
  }

  // Boss HUD
  const bossHud = q('boss-hud');
  bossHud.classList.toggle('is-overdrive', b.battleMode === 'overdrive');
  bossHud.classList.toggle('is-break', b.battleMode === 'break');

  const layerColor = LAYER_COLORS[Math.max(0, Math.min(3, b.bossStocksLeft - 1))];
  const underColor = b.bossStocksLeft > 1 ? LAYER_COLORS[b.bossStocksLeft - 2] : 'transparent';
  q('boss-hp-fill').style.width = `${b.bossCurrentLayerPct.toFixed(2)}%`;
  q('boss-hp-fill').style.background = layerColor;
  q('boss-hp-under').style.background = underColor;
  q('boss-layer-label').textContent = `×${b.bossStocksLeft}`;

  const pips = q('boss-stocks').children;
  for (let i = 0; i < pips.length; i++) {
    pips[i].classList.toggle('is-active', i < b.bossStocksLeft);
  }

  const modeFill = q('boss-mode-fill');
  const modeTag = q('boss-mode-tag');
  const modePct = q('boss-mode-pct');
  modeFill.classList.toggle('is-break', b.battleMode === 'break');
  if (b.battleMode === 'overdrive') {
    modeTag.textContent = 'MODE // 超载 OVERDRIVE';
    modeTag.style.color = '#ff6b6b';
    modeFill.style.width = `${b.modeGaugePct.toFixed(1)}%`;
    modePct.textContent = `超载压制 ${Math.round(b.modeGaugePct)}%`;
  } else if (b.battleMode === 'break') {
    modeTag.textContent = 'MODE // 破防 BREAK!';
    modeTag.style.color = '#4ce5ff';
    modeFill.style.width = `${Math.min(100, b.breakRemain * 10).toFixed(1)}%`;
    modePct.textContent = `破防倒计时 ${b.breakRemain.toFixed(1)}s`;
  } else {
    modeTag.textContent = 'MODE // 平常';
    modeTag.style.color = 'var(--gold-bright)';
    modeFill.style.width = `${b.modeGaugePct.toFixed(1)}%`;
    modePct.textContent = `超载蓄积 ${Math.round(b.modeGaugePct)}%`;
  }

  // Reticle rotation
  const lockSvg = q('lock-svg');
  if (lockSvg) {
    const rot = (b.t * 18) % 360;
    const pulse = b.slashes.length > 0 ? 1.07 : 1.0;
    lockSvg.style.transform = `rotate(${rot.toFixed(1)}deg) scale(${pulse})`;
  }

  // Party Members
  b.partyMembers.forEach((m, idx) => {
    const plate = q(`member-plate-${idx}`);
    if (!plate) return;
    plate.classList.toggle('is-ult-ready', m.ultReady);
    q(`m-hp-bar-${idx}`).style.width = `${m.hpPct.toFixed(1)}%`;
    q(`m-ult-bar-${idx}`).style.width = `${m.ultPct}%`;
    q(`m-hp-num-${idx}`).textContent = `${m.hpVal}`;
    const ultLabel = q(`m-ult-num-${idx}`);
    ultLabel.textContent = m.ultReady ? '奥义就绪!' : `奥义 ${m.ultPct}%`;
    ultLabel.style.color = m.ultReady ? '#ffe37a' : 'var(--sky-accent)';
  });

  // Link Gauge
  const linkWidget = q('link-widget');
  linkWidget.classList.toggle('is-active', b.linkActive);
  const circ = 276.46;
  q('link-ring').style.strokeDashoffset = `${(circ * (1 - b.linkGauge / 100)).toFixed(2)}`;
  q('link-pct').textContent = `${b.linkGauge}%`;
  const linkStatus = q('link-status');
  if (b.linkActive) {
    linkStatus.textContent = '连携时刻 · 敌迟缓 & 全队强化';
    linkStatus.style.color = '#5cf2a8';
  } else {
    linkStatus.textContent = b.linkGauge >= 95 ? '即将进入连携时刻!' : '连携值充能中';
    linkStatus.style.color = 'var(--text-silver)';
  }

  // 4 Skills
  b.skillStates.forEach((sk, idx) => {
    const btn = q(`skill-btn-${idx}`);
    const mask = q(`skill-mask-${idx}`);
    const timer = q(`skill-timer-${idx}`);
    const sub = q(`skill-sub-${idx}`);
    const isReady = sk.ready || sk.remain < 0.05;
    btn.classList.toggle('is-ready', isReady);
    btn.classList.toggle('is-cooldown', !isReady);
    btn.style.boxShadow = sk.readyFlash ? '0 0 28px rgba(249,227,160,0.85)' : '';

    if (isReady) {
      mask.style.height = '0%';
      timer.style.display = 'none';
      sub.textContent = sk.readyFlash ? '冷却完毕!' : '就绪 READY';
      sub.style.color = 'var(--gold-bright)';
    } else {
      mask.style.height = `${Math.round(sk.cdRatio * 100)}%`;
      timer.style.display = 'block';
      timer.textContent = `${sk.remain.toFixed(1)}`;
      sub.textContent = `冷却中 ${sk.skill.cd}s`;
      sub.style.color = 'var(--text-muted)';
    }
  });

  // Ultimate Button
  const leaderUlt = b.partyMembers[0];
  const ultBtn = q('ult-btn');
  ultBtn.classList.toggle('is-ready', leaderUlt.ultReady);
  q('ult-pct-badge').textContent = `${leaderUlt.ultPct}%`;
  q('ult-sub').textContent = leaderUlt.ultReady ? '按 [R] 发动全员连锁奥义!' : '蓄力中 · Space 攻击';

  // Floating Damage Numbers (3 distinct visual styles)
  const popupsLayer = q('popups-layer');
  popupsLayer.innerHTML = b.popups
    .map((p) => {
      const cls = p.type === 'crit' ? 'dmg-num--crit' : p.type === 'weak' ? 'dmg-num--weak' : 'dmg-num--normal';
      const tag =
        p.type === 'crit'
          ? '<span class="dmg-tag">CRIT!</span>'
          : p.type === 'weak'
          ? '<span class="dmg-tag">WEAK · 水</span>'
          : '';
      return `
        <div class="dmg-num ${cls}" style="left: ${p.x.toFixed(1)}px; top: ${p.y.toFixed(1)}px; opacity: ${p.alpha.toFixed(3)}; transform: translate(-50%, -50%) scale(${p.scale.toFixed(3)});">
          ${tag}
          <span>${p.dmg.toLocaleString()}</span>
        </div>
      `;
    })
    .join('');

  // Combat Event Banner
  const bannerSlot = q('banner-slot');
  if (b.banner) {
    const kindCls =
      b.banner.kind === 'overdrive'
        ? 'is-overdrive'
        : b.banner.kind === 'link'
        ? 'is-link'
        : b.banner.kind === 'break'
        ? 'is-break'
        : '';
    bannerSlot.innerHTML = `
      <div class="battle-event-banner ${kindCls}" style="opacity: ${(b.banner.alpha ?? 1).toFixed(3)};">
        <div class="battle-banner-sub">${b.banner.sub}</div>
        <div class="battle-banner-main">${b.banner.main}</div>
      </div>
    `;
  } else {
    bannerSlot.innerHTML = '';
  }
}
