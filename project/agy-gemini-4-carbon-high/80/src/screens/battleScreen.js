// 4.4 战斗画面 & 4.5 奥义与连锁奥义 (Battle HUD & Ougi / Chain Burst Presentation):
// Zero-thrash 60fps reactive DOM updater: mounts clean semantic HUD shell once per squad setup,
// then updates gauges, multi-layer boss HP, Overdrive/Break mode bar, Lock-on reticle, Link Chronometer,
// 4 skill cooldown diamonds, 3 distinct damage popup styles, battle callouts, and 4-person Full Chain Ougi Cut-ins!

import {
  svgElementIcon,
  svgSkillIcon,
  svgLockReticle,
  ELEMENT_META,
} from '../ui/icons.js';
import { sfx } from '../audio/soundEngine.js';

const LAYER_COLORS = ['#DC2626', '#EA580C', '#A855F7', '#EAB308']; // Layer 1 -> Layer 4

export class BattleScreen {
  constructor(rootEl, app) {
    this.root = rootEl;
    this.app = app;
    this.mountedSig = '';
    this.lastReticleMode = '';
    this.lastCutinKey = '';
    this.lastCalloutKey = '';
  }

  render(state, snap) {
    const squadSig = snap.squadHud.map((s) => s.id).join(',') + '|' + snap.leaderSkills.map((k) => k.id).join(',');
    if (this.mountedSig !== squadSig) {
      this.mountedSig = squadSig;
      this.buildShell(snap);
    }

    this.updateFrame(state, snap);
  }

  buildShell(snap) {
    const leader = snap.squadHud[0];
    const leaderEl = ELEMENT_META[leader ? leader.element : 'wind'] || ELEMENT_META.wind;

    this.root.innerHTML = `
      <div class="screen-inner battle-screen" id="battle-stage-root">
        <!-- Link Time Chronometer Screen Border Vignette -->
        <div class="link-time-border-aura" id="bt-link-aura"></div>
        <div class="overdrive-border-aura" id="bt-overdrive-aura"></div>

        <!-- Top-Left Quest Mini Status & Back -->
        <div class="battle-top-left">
          <button type="button" class="battle-mini-back" data-action="back" title="退回编队 [Esc]">
            <span class="key-cap">Esc</span><span>撤退整备</span>
          </button>
          <div class="battle-quest-tag">
            <span class="bq-diff">极难讨伐</span>
            <strong class="bq-name">熔炉之巅的咆哮</strong>
          </div>
        </div>

        <!-- Top-Center: Boss Multi-Layer HP & Overdrive/Break Mode Gauge -->
        <section class="boss-hud-panel" aria-label="首领状态">
          <div class="boss-header-row">
            <div class="boss-name-group">
              <span class="boss-lv-tag">Lv.${snap.boss.level}</span>
              <span class="boss-species">${snap.boss.title}</span>
              <h2 class="boss-name">${snap.boss.name}</h2>
              <span class="boss-el-badge">${svgElementIcon(snap.boss.element, 22)} 火</span>
            </div>
            <div class="boss-right-meta">
              <div class="boss-weakness-pill">
                <span>弱点</span>
                ${svgElementIcon(snap.boss.weakness, 20)}
                <strong>水属性</strong>
              </div>
              <div class="boss-layers-counter">
                <div class="layer-pips" id="bt-boss-pips"></div>
                <strong class="layer-mul mono-num" id="bt-boss-layer-num">×4</strong>
              </div>
            </div>
          </div>

          <!-- Multi-Layer HP Track -->
          <div class="boss-hp-outer">
            <div class="boss-hp-underlay" id="bt-boss-hp-under"></div>
            <div class="boss-hp-delayed" id="bt-boss-hp-delay"></div>
            <div class="boss-hp-fill" id="bt-boss-hp-fill"></div>
          </div>

          <!-- Mode Gauge (Normal -> OVERDRIVE -> BREAK) -->
          <div class="boss-mode-row">
            <span class="mode-state-tag" id="bt-mode-tag">MODE</span>
            <div class="boss-mode-track">
              <div class="boss-mode-fill" id="bt-mode-fill"></div>
            </div>
            <span class="mode-pct-txt mono-num" id="bt-mode-pct">12%</span>
          </div>
        </section>

        <!-- Upper-Right: Link Gauge & Link Time Astrolabe Dial -->
        <aside class="link-gauge-widget" id="bt-link-widget">
          <div class="link-dial-ring">
            <svg width="96" height="96" viewBox="0 0 96 96">
              <circle cx="48" cy="48" r="39" fill="rgba(10,22,42,0.75)" stroke="rgba(255,255,255,0.16)" stroke-width="5"/>
              <circle
                id="bt-link-arc"
                cx="48"
                cy="48"
                r="39"
                fill="none"
                stroke="#38BDF8"
                stroke-width="5.5"
                stroke-linecap="round"
                stroke-dasharray="245"
                stroke-dashoffset="120"
                transform="rotate(-90 48 48)"
              />
            </svg>
            <div class="link-dial-center">
              <span class="link-lbl">连携</span>
              <strong class="link-val mono-num" id="bt-link-val">48%</strong>
            </div>
          </div>
          <div class="link-side-info">
            <div class="link-status-title" id="bt-link-title">LINK GAUGE</div>
            <div class="link-status-desc" id="bt-link-desc">攒满 100% 发动连携时刻</div>
          </div>
        </aside>

        <!-- Center Arena: Target Lock-On Reticle & Floating Damage Numbers -->
        <div class="battle-arena-center">
          <button
            type="button"
            class="lock-on-target-zone"
            id="bt-lock-zone"
            data-action="toggle-lock"
            title="切换锁定目标 [Tab]"
          >
            <div class="reticle-graphic" id="bt-reticle-box">${svgLockReticle('normal')}</div>
            <div class="lock-target-caption">
              <span class="lock-indicator">◆ LOCK-ON [Tab]</span>
              <strong>焰冠龙 伊格瑞斯</strong>
            </div>
          </button>

          <div class="damage-popups-layer" id="bt-damage-layer"></div>
        </div>

        <!-- Bottom-Left: 4-Member Squad Info (1P Leader Prominent + 3 AI Allies) -->
        <section class="squad-hud-stack" aria-label="小队状态">
          ${snap.squadHud
            .map((m, idx) => {
              const el = ELEMENT_META[m.element] || ELEMENT_META.wind;
              if (idx === 0) {
                return `
                  <div class="squad-leader-card el-card-${m.element}" id="bt-member-0">
                    <div class="leader-top-line">
                      <span class="leader-1p-badge">1P 操作中</span>
                      ${svgElementIcon(m.element, 26)}
                      <strong class="leader-name">${m.name}</strong>
                      <span class="leader-lv">Lv.${m.level}</span>
                      <span class="squad-buff-pill" id="bt-buff-0">▲ 连携强化中</span>
                    </div>
                    <div class="leader-bars-grid">
                      <div class="hud-bar-group">
                        <div class="bar-meta">
                          <span>HP 生命</span>
                          <strong class="mono-num" id="bt-hp-txt-0">${m.hp.toLocaleString()} / ${m.maxHp.toLocaleString()}</strong>
                        </div>
                        <div class="hud-hp-track is-leader">
                          <div class="hud-hp-delay" id="bt-hp-delay-0"></div>
                          <div class="hud-hp-fill" id="bt-hp-fill-0"></div>
                        </div>
                      </div>
                      <div class="hud-bar-group">
                        <div class="bar-meta">
                          <span>奥义槽</span>
                          <strong class="mono-num ougi-txt" id="bt-ougi-txt-0">${m.ougiPct}%</strong>
                        </div>
                        <div class="hud-ougi-track is-leader" id="bt-ougi-track-0">
                          <div class="hud-ougi-fill" id="bt-ougi-fill-0" style="--el-col:${el.color}"></div>
                        </div>
                      </div>
                    </div>
                    <div class="ougi-ready-callout" id="bt-ougi-ready-0">✦ 奥义就绪！按 [Q] 释放必杀</div>
                  </div>
                `;
              }
              return `
                <div class="squad-ally-row el-card-${m.element}" id="bt-member-${idx}">
                  <div class="ally-head">
                    ${svgElementIcon(m.element, 20)}
                    <strong class="ally-name">${m.name}</strong>
                    <span class="ally-lv">Lv.${m.level}</span>
                    <span class="squad-buff-pill" id="bt-buff-${idx}">▲ 强化</span>
                    <span class="ally-ougi-ready-tag" id="bt-ougi-ready-${idx}">奥义MAX</span>
                  </div>
                  <div class="ally-bars">
                    <div class="ally-hp-wrap">
                      <div class="hud-hp-track">
                        <div class="hud-hp-delay" id="bt-hp-delay-${idx}"></div>
                        <div class="hud-hp-fill" id="bt-hp-fill-${idx}"></div>
                      </div>
                      <span class="mono-num ally-hp-num" id="bt-hp-txt-${idx}">${m.hp}</span>
                    </div>
                    <div class="ally-ougi-wrap">
                      <div class="hud-ougi-track" id="bt-ougi-track-${idx}">
                        <div class="hud-ougi-fill" id="bt-ougi-fill-${idx}"></div>
                      </div>
                      <span class="mono-num ally-ougi-num" id="bt-ougi-txt-${idx}">${m.ougiPct}%</span>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </section>

        <!-- Bottom-Right: Ougi Trigger + 4 Skill Slots Action Cluster -->
        <section class="action-command-cluster" aria-label="技能与奥义操作栏">
          <button
            type="button"
            class="ougi-command-diamond"
            id="bt-ougi-btn"
            data-action="cast-ougi"
            data-tour-id="battle-ougi-btn"
          >
            <span class="key-badge ougi-key">Q</span>
            <div class="ougi-diamond-inner">
              <span class="ougi-cmd-title">奥义释放</span>
              <span class="ougi-cmd-pct mono-num" id="bt-cmd-ougi-pct">62%</span>
            </div>
          </button>

          <div class="skills-quartet-bar">
            ${snap.leaderSkills
              .map(
                (sk, idx) => `
                  <button
                    type="button"
                    class="battle-skill-slot"
                    id="bt-skill-${idx}"
                    data-skill-idx="${idx}"
                    data-tour-id="battle-skill-${idx}"
                  >
                    <span class="key-badge">${idx + 1}</span>
                    <div class="sk-diamond-box">
                      ${svgSkillIcon(sk.icon, leaderEl.bright, 32)}
                      <div class="sk-cd-veil" id="bt-sk-veil-${idx}"></div>
                      <span class="sk-cd-timer mono-num" id="bt-sk-timer-${idx}"></span>
                    </div>
                    <span class="sk-slot-name">${sk.name}</span>
                    <span class="sk-ready-gleam" id="bt-sk-ready-${idx}">可使用!</span>
                  </button>
                `
              )
              .join('')}
          </div>
        </section>

        <!-- Battle Event Callout Banner Layer (Boss Intro / Link Time / Overdrive / Break / Victory) -->
        <div class="battle-callout-layer" id="bt-callout-layer"></div>

        <!-- 4.5 Ougi & 4-Person Full Chain Cut-in Presentation Overlay -->
        <div class="ougi-cutin-overlay" id="bt-cutin-layer"></div>
      </div>
    `;

    // Bind interactive controls
    this.root.querySelector('[data-action="back"]')?.addEventListener('click', () => {
      sfx.back();
      this.app.goBack();
    });

    this.root.querySelector('[data-action="toggle-lock"]')?.addEventListener('click', () => {
      sfx.select();
      this.app.battleEngine.toggleLockOn();
    });

    this.root.querySelectorAll('[data-skill-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.skillIdx);
        this.app.triggerBattleSkill(idx);
      });
    });

    this.root.querySelector('[data-action="cast-ougi"]')?.addEventListener('click', () => {
      this.app.triggerBattleOugi();
    });
  }

  updateFrame(_state, snap) {
    // 1. Screen Aura Borders
    const linkAura = this.root.querySelector('#bt-link-aura');
    if (linkAura) linkAura.classList.toggle('is-active', snap.linkActive);
    const overAura = this.root.querySelector('#bt-overdrive-aura');
    if (overAura) overAura.classList.toggle('is-active', snap.bossMode === 'overdrive');

    // 2. Boss HP Multi-Layer Update
    const rem = snap.boss.remainingLayers;
    const layerNumEl = this.root.querySelector('#bt-boss-layer-num');
    if (layerNumEl) layerNumEl.textContent = `×${rem}`;

    const pipsEl = this.root.querySelector('#bt-boss-pips');
    if (pipsEl && pipsEl.dataset.rem !== String(rem)) {
      pipsEl.dataset.rem = String(rem);
      pipsEl.innerHTML = Array.from({ length: snap.boss.maxLayers })
        .map((_, idx) => `<span class="layer-pip ${idx < rem ? 'is-filled' : ''}">◆</span>`)
        .join('');
    }

    const activeColor = rem > 0 ? LAYER_COLORS[(rem - 1) % LAYER_COLORS.length] : 'transparent';
    const underColor = rem > 1 ? LAYER_COLORS[(rem - 2) % LAYER_COLORS.length] : 'rgba(15, 23, 42, 0.7)';

    const underEl = this.root.querySelector('#bt-boss-hp-under');
    const delayEl = this.root.querySelector('#bt-boss-hp-delay');
    const fillEl = this.root.querySelector('#bt-boss-hp-fill');
    if (underEl) underEl.style.background = underColor;
    if (delayEl) delayEl.style.width = `${snap.boss.delayedLayerPct.toFixed(1)}%`;
    if (fillEl) {
      fillEl.style.width = `${snap.boss.currentLayerPct.toFixed(1)}%`;
      fillEl.style.background = activeColor;
    }

    // 3. Boss Mode Gauge (Normal / Overdrive / Break)
    const modeTag = this.root.querySelector('#bt-mode-tag');
    const modeFill = this.root.querySelector('#bt-mode-fill');
    const modePct = this.root.querySelector('#bt-mode-pct');
    if (modeTag && modeFill && modePct) {
      modeTag.className = `mode-state-tag mode-${snap.bossMode}`;
      modeFill.className = `boss-mode-fill mode-${snap.bossMode}`;
      modeFill.style.width = `${snap.modePct.toFixed(1)}%`;
      if (snap.bossMode === 'overdrive') {
        modeTag.textContent = 'OVERDRIVE · 超载';
        modePct.textContent = `${Math.round(snap.modePct)}%`;
      } else if (snap.bossMode === 'break') {
        modeTag.textContent = 'BREAK · 破防失衡';
        modePct.textContent = '行动不能';
      } else {
        modeTag.textContent = 'MODE · 狂暴积蓄';
        modePct.textContent = `${Math.round(snap.modePct)}%`;
      }
    }

    // 4. Link Gauge Dial
    const linkArc = this.root.querySelector('#bt-link-arc');
    const linkVal = this.root.querySelector('#bt-link-val');
    const linkWidget = this.root.querySelector('#bt-link-widget');
    const linkTitle = this.root.querySelector('#bt-link-title');
    const linkDesc = this.root.querySelector('#bt-link-desc');
    if (linkArc && linkVal) {
      const circ = 245;
      const offset = circ * (1 - snap.linkPct / 100);
      linkArc.setAttribute('stroke-dashoffset', offset.toFixed(1));
      linkArc.setAttribute('stroke', snap.linkActive ? '#FDE047' : '#38BDF8');
      linkVal.textContent = `${snap.linkPct}%`;
    }
    if (linkWidget && linkTitle && linkDesc) {
      linkWidget.classList.toggle('is-link-time', snap.linkActive);
      linkTitle.textContent = snap.linkActive ? 'LINK TIME · 连携时刻' : 'LINK GAUGE · 连携值';
      linkDesc.textContent = snap.linkActive ? '敌方减速 · 全队强化生效中！' : '攒满 100% 进入连携时刻';
    }

    // 5. Lock-On Reticle
    const lockZone = this.root.querySelector('#bt-lock-zone');
    const retBox = this.root.querySelector('#bt-reticle-box');
    if (lockZone) {
      lockZone.style.opacity = snap.lockOn ? '1' : '0.28';
      const rot = (snap.t * (snap.bossMode === 'overdrive' ? 52 : 24)) % 360;
      if (retBox) {
        if (this.lastReticleMode !== snap.bossMode) {
          this.lastReticleMode = snap.bossMode;
          retBox.innerHTML = svgLockReticle(snap.bossMode);
        }
        retBox.style.transform = `rotate(${rot.toFixed(1)}deg) scale(${snap.bossMode === 'break' ? 1.14 : 1})`;
      }
    }

    // 6. Squad HP, Ougi, Ready Hints & Link Buffs
    snap.squadHud.forEach((m, idx) => {
      const hpTxt = this.root.querySelector(`#bt-hp-txt-${idx}`);
      const hpFill = this.root.querySelector(`#bt-hp-fill-${idx}`);
      const hpDelay = this.root.querySelector(`#bt-hp-delay-${idx}`);
      const ougiTxt = this.root.querySelector(`#bt-ougi-txt-${idx}`);
      const ougiFill = this.root.querySelector(`#bt-ougi-fill-${idx}`);
      const ougiTrack = this.root.querySelector(`#bt-ougi-track-${idx}`);
      const readyTag = this.root.querySelector(`#bt-ougi-ready-${idx}`);
      const buffTag = this.root.querySelector(`#bt-buff-${idx}`);

      if (hpTxt) {
        hpTxt.textContent = idx === 0 ? `${m.hp.toLocaleString()} / ${m.maxHp.toLocaleString()}` : m.hp.toLocaleString();
      }
      if (hpFill) hpFill.style.width = `${m.hpPct.toFixed(1)}%`;
      if (hpDelay) hpDelay.style.width = `${m.delayedHpPct.toFixed(1)}%`;
      if (ougiTxt) ougiTxt.textContent = `${m.ougiPct}%`;
      if (ougiFill) ougiFill.style.width = `${m.ougiPct}%`;
      if (ougiTrack) ougiTrack.classList.toggle('is-full', m.ougiReady);
      if (readyTag) readyTag.classList.toggle('is-visible', m.ougiReady);
      if (buffTag) buffTag.classList.toggle('is-visible', m.buffed);
    });

    // 7. Leader Ougi Button & 4 Skill Diamonds
    const leaderHud = snap.squadHud[0];
    const ougiBtn = this.root.querySelector('#bt-ougi-btn');
    const cmdOugiPct = this.root.querySelector('#bt-cmd-ougi-pct');
    const allReady = snap.squadHud.every((s) => s.ougiReady);
    if (ougiBtn && leaderHud && cmdOugiPct) {
      ougiBtn.classList.toggle('is-ready', leaderHud.ougiReady);
      ougiBtn.classList.toggle('is-chain-ready', allReady);
      cmdOugiPct.textContent = allReady ? '全员连锁!' : leaderHud.ougiReady ? 'READY!' : `${leaderHud.ougiPct}%`;
    }

    snap.leaderSkills.forEach((sk, idx) => {
      const slotEl = this.root.querySelector(`#bt-skill-${idx}`);
      const veilEl = this.root.querySelector(`#bt-sk-veil-${idx}`);
      const timerEl = this.root.querySelector(`#bt-sk-timer-${idx}`);
      const readyEl = this.root.querySelector(`#bt-sk-ready-${idx}`);
      if (!slotEl || !veilEl || !timerEl) return;

      const onCd = sk.remaining > 0.05;
      slotEl.classList.toggle('on-cooldown', onCd);
      slotEl.classList.toggle('just-cast', sk.justCast);
      slotEl.classList.toggle('ready-pulse', sk.readyFlash);
      veilEl.style.height = onCd ? `${(sk.ratio * 100).toFixed(1)}%` : '0%';
      timerEl.textContent = onCd ? `${sk.remaining.toFixed(1)}s` : '';
      if (readyEl) readyEl.classList.toggle('is-visible', sk.readyFlash);
    });

    // 8. Floating Damage Numbers (Normal / Critical / Weakness)
    const dmgLayer = this.root.querySelector('#bt-damage-layer');
    if (dmgLayer) {
      dmgLayer.innerHTML = snap.popups
        .map((p) => {
          const fade = p.progress > 0.7 ? (1 - p.progress) / 0.3 : 1;
          const popScale = p.progress < 0.16 ? 0.7 + (p.progress / 0.16) * 0.45 : 1.0;
          const badge =
            p.kind === 'weak'
              ? `<span class="dmg-tag weak-tag">WEAK · 弱点</span>`
              : p.kind === 'crit'
              ? `<span class="dmg-tag crit-tag">✦ CRIT 暴击</span>`
              : '';
          return `
            <div
              class="dmg-popup dmg-${p.kind}"
              style="transform: translate(${p.dx.toFixed(1)}px, ${p.dy.toFixed(1)}px) scale(${popScale.toFixed(2)}); opacity:${fade.toFixed(2)}"
            >
              ${badge}
              <strong class="mono-num">${p.val.toLocaleString()}${p.kind !== 'normal' ? '!' : ''}</strong>
            </div>
          `;
        })
        .join('');
    }

    // 9. Battle Presentation Callouts (Boss Intro / Link Time / Overdrive / Break / Victory)
    this.renderCallout(snap.callout);

    // 10. 4.5 Ougi & 4-Person Chain Burst Cut-in Layer
    this.renderOugiCutin(snap.ougiCutin);
  }

  renderCallout(callout) {
    const layer = this.root.querySelector('#bt-callout-layer');
    if (!layer) return;
    if (!callout) {
      if (this.lastCalloutKey !== '') {
        this.lastCalloutKey = '';
        layer.innerHTML = '';
      }
      return;
    }

    const fade =
      callout.progress < 0.14
        ? callout.progress / 0.14
        : callout.progress > 0.84 && callout.kind !== 'victory'
        ? (1 - callout.progress) / 0.16
        : 1;

    if (this.lastCalloutKey !== callout.kind) {
      this.lastCalloutKey = callout.kind;
      layer.innerHTML = `
        <div class="battle-callout-banner callout-${callout.kind}">
          <div class="callout-sub">${callout.sub}</div>
          <div class="callout-title">${callout.title}</div>
          ${callout.en ? `<div class="callout-en">${callout.en}</div>` : ''}
          ${callout.desc ? `<div class="callout-desc">${callout.desc}</div>` : ''}
        </div>
      `;
    }
    const banner = layer.firstElementChild;
    if (banner) {
      banner.style.opacity = Math.max(0, Math.min(1, fade)).toFixed(2);
      banner.style.transform = `scale(${(0.95 + 0.05 * Math.min(1, callout.progress * 5)).toFixed(3)})`;
    }
  }

  renderOugiCutin(cutin) {
    const layer = this.root.querySelector('#bt-cutin-layer');
    if (!layer) return;
    if (!cutin) {
      if (this.lastCutinKey !== '') {
        this.lastCutinKey = '';
        layer.classList.remove('is-active');
        layer.innerHTML = '';
      }
      return;
    }

    layer.classList.add('is-active');
    const el = ELEMENT_META[cutin.element] || ELEMENT_META.wind;
    const key =
      cutin.mode === 'caster'
        ? `caster|${cutin.chainCount}|${cutin.casterName}|${cutin.showDamage}`
        : `finisher|${cutin.element}|${cutin.showFinisherDamage}|${cutin.showTotalDamage}`;

    if (this.lastCutinKey !== key) {
      this.lastCutinKey = key;
      if (cutin.mode === 'caster') {
        const chainLabel =
          cutin.chainCount === 1
            ? 'OUGI UNLEASHED · 奥义解放'
            : cutin.chainCount === 2
            ? '2 CHAIN · 二重连锁奥义！'
            : cutin.chainCount === 3
            ? '3 CHAIN · 三重连锁奥义！'
            : '4 CHAIN · 四人全员连锁达成！';

        layer.innerHTML = `
          <div class="ougi-caster-stage el-cutin-${cutin.element}">
            ${
              cutin.chainCount >= 2
                ? `
                  <div class="chain-counter-emblem ${cutin.isFullChainTrigger ? 'is-full-chain' : ''}">
                    <span class="chain-num mono-num">${cutin.chainCount}</span>
                    <div class="chain-txt">
                      <strong>${cutin.isFullChainTrigger ? '全员连锁 · FULL CHAIN' : 'CHAIN BURST'}</strong>
                      <span>连锁奥义叠加上升</span>
                    </div>
                  </div>
                `
                : ''
            }

            <div class="ougi-diagonal-slash" style="--cut-col:${el.color}; --cut-deep:${el.deep}">
              <div class="cutin-caster-meta">
                ${svgElementIcon(cutin.element, 48)}
                <div>
                  <span class="cutin-attr">${el.name}属性奥义 · ${chainLabel}</span>
                  <strong class="cutin-caster-name">${cutin.casterName} <em>${cutin.casterEn}</em></strong>
                </div>
              </div>
              <div class="cutin-skill-title">「${cutin.ougiName}」</div>
              <div class="cutin-skill-en">${cutin.ougiEn}</div>
            </div>

            ${
              cutin.showDamage
                ? `
                  <div class="ougi-impact-dmg ${cutin.isWeakness ? 'is-weak' : ''}">
                    <span class="ougi-dmg-kicker">${cutin.isWeakness ? 'WEAKNESS OUGI HIT · 弱点奥义直击' : 'OUGI DAMAGE · 奥义伤害'}</span>
                    <strong class="mono-num">${cutin.damage.toLocaleString()}!</strong>
                  </div>
                `
                : ''
            }
          </div>
        `;
      } else {
        // Full 4-Person Chain Burst Elemental Finisher!
        layer.innerHTML = `
          <div class="ougi-finisher-stage el-cutin-${cutin.element}">
            <div class="full-chain-top-crest">
              <span class="fc-star">✦</span>
              <span>4-PERSON FULL CHAIN · 四人全员连锁终结</span>
              <span class="fc-star">✦</span>
            </div>

            <div class="finisher-central-banner" style="--cut-col:${el.color}; --cut-bright:${el.bright}">
              <div class="finisher-attr-badge">
                ${svgElementIcon(cutin.element, 40)}
                <span>首位释放者【${cutin.firstCasterName}】主导 · <strong>${cutin.finisherLabel}</strong></span>
              </div>
              <h2 class="finisher-name">「${cutin.ougiName}」</h2>
              <div class="finisher-en">${cutin.ougiEn}</div>
            </div>

            <div class="finisher-damage-stack">
              ${
                cutin.showFinisherDamage
                  ? `
                    <div class="finisher-hit-num">
                      <span>终结技爆发伤害</span>
                      <strong class="mono-num">${cutin.finisherDamage.toLocaleString()}!</strong>
                    </div>
                  `
                  : ''
              }
              ${
                cutin.showTotalDamage
                  ? `
                    <div class="total-chain-damage-stamp">
                      <div class="tcd-left">
                        <span class="tcd-en">TOTAL CHAIN BURST DAMAGE</span>
                        <strong class="tcd-cn">全员连锁总伤害</strong>
                        <span class="tcd-break-note">◆ 超载击穿 → 首领打入【破防 BREAK】！</span>
                      </div>
                      <strong class="tcd-val mono-num">${cutin.totalChainDamage.toLocaleString()}</strong>
                    </div>
                  `
                  : ''
              }
            </div>
          </div>
        `;
      }
    }
  }
}
