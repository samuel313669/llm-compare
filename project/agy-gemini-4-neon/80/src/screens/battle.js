/* ==========================================================================
   Screen 5 & 6: Battle Screen + Ougi & 4-Chain Full Burst Showcase
   Real-time interactive ARPG HUD + Deterministic 36s Choreography Engine
   ========================================================================== */

import { ELEMENTS } from '../data.js';
import { elementIcon, skillIcon, weaponIcon, lockOnReticleSvg } from '../icons.js';
import { computeCharStats, getSelectedQuest } from '../state.js';
import { audio } from '../audio.js';

const HP_LAYER_COLORS = [
  'linear-gradient(90deg, #b81d2d, #ff4747)', // Layer 1 (Final ruby)
  'linear-gradient(90deg, #c96818, #ffb33a)', // Layer 2 (Amber gold)
  'linear-gradient(90deg, #c93b1a, #ff6c36)', // Layer 3 (Vermilion)
  'linear-gradient(90deg, #8b1c48, #d9385a)', // Layer 4 (Crimson royal)
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class BattleScreen {
  constructor(app) {
    this.app = app;
    this.root = null;
    this.resetState();
  }

  resetState() {
    this.elapsed = 0;
    this.combatTimer = 0;
    this.combo = 0;
    this.comboDecay = 0;
    this.shake = 0;
    this.scriptIdx = 0;
    this.finished = false;

    // Boss Multi-Layer HP (4 layers × 125,000 = 500,000 total)
    this.bossLayersTotal = 4;
    this.bossMaxHp = 500000;
    this.bossHp = 500000;
    this.bossTrailHp = 500000;
    this.bossMode = 'normal'; // 'normal' | 'overdrive' | 'break'
    this.bossModeVal = 12; // 0..100
    this.breakTimer = 0;
    this.breakBurstAge = -1;

    // Party Link Gauge (0..100)
    this.linkVal = 34;
    this.linkTimeActive = false;

    // Active Party Combat State
    this.allies = [];
    this.skillCds = [0, 0, 0, 0];
    this.skillReadyFlash = [0, 0, 0, 0];

    // Floating Damage Popups, Slashes, Banners & Ougi Chain State
    this.popups = [];
    this.slashes = [];
    this.banner = null; // { kind, kicker, main, sub, age, dur }
    this.ougiState = null; // { stage, chainCount, casterIds, activeCasterId, age, stageDur, totalDmg, displayedDmg }
    this.nextPopupId = 1;
    this.lockAngle = 0;
    this.reticlePulse = 0;
    this.autoAttackAccum = 0;
    this._lastLockMode = null;
    this._lastBannerRef = null;
    this._lastOugiKey = null;
    this._lastBuffKeys = ['', '', '', ''];
    this._lastDmgEmpty = false;
  }

  _initAllies() {
    const ids = this.app.state.partyIds;
    this.allies = ids.map((id, idx) => {
      const char = this.app.state.roster[id];
      const stats = computeCharStats(char);
      return {
        id,
        char,
        stats,
        isPlayer: idx === 0,
        hp: stats.hp,
        maxHp: stats.hp,
        trailHp: stats.hp,
        ougi: idx === 0 ? 48 : 42 + idx * 5,
        buffs: [],
        contribution: 0,
      };
    });
  }

  _buildScriptEvents() {
    // 36-second gripping deterministic ARPG choreography covering every mechanic in plan §4.4 & §4.5
    return [
      { t: 0.25, fn: () => this._showBanner('boss-intro', 'BOSS ENCOUNTER // 天渊兽降临', '焰冠龙 伊格瑞斯', 'IGNIS, THE FLAMECROWN WYRM · 火属性（弱点：水）', 3.1) },
      { t: 3.6,  fn: () => this.useSkill(0, true) },
      { t: 4.5,  fn: () => this._allyAttack(2, 'weak', 14820, '冰晶奔流') },
      { t: 5.3,  fn: () => this._allyAttack(1, 'crit', 12450, '烈焰穿刺') },
      { t: 6.1,  fn: () => this.useSkill(1, true) },
      { t: 7.0,  fn: () => this._allyAttack(3, 'normal', 9640, '震地重劈') },
      { t: 7.8,  fn: () => this._allyAttack(2, 'weak', 17350, '星海瀑落') },
      { t: 8.6,  fn: () => this.basicAttack(true) },
      { t: 9.4,  fn: () => this.useSkill(3, true) },
      // Link reaches 100% -> LINK TIME!
      { t: 10.5, fn: () => this._triggerLinkTime() },
      { t: 11.4, fn: () => this._allyAttack(2, 'weak', 21400, '连携弱点连击') },
      { t: 12.2, fn: () => this.useSkill(0, true) },
      { t: 13.1, fn: () => this._allyAttack(1, 'crit', 18920, '炎枪乱突') },
      { t: 14.0, fn: () => this.basicAttack(true) },
      { t: 14.8, fn: () => this._allyAttack(2, 'weak', 23800, '冰晶奔流') },
      // Boss enters OVERDRIVE!
      { t: 16.0, fn: () => this._triggerOverdrive() },
      { t: 17.2, fn: () => this._bossCounterAttack() },
      { t: 18.2, fn: () => this._theaHealParty() },
      { t: 18.8, fn: () => this._boostAllOugiReady() },
      // 4-Member CHAIN BURST -> Wind FULL BURST -> BOSS BREAK!
      { t: 20.0, fn: () => this.triggerOugi(true) },
      // Follow-up attacks during BREAK to finish the boss!
      { t: 31.8, fn: () => this.useSkill(0, true) },
      { t: 32.5, fn: () => this._allyAttack(2, 'weak', 29400, '破防弱点追击') },
      { t: 33.2, fn: () => this.useSkill(1, true) },
      { t: 33.9, fn: () => this._allyAttack(1, 'crit', 26800, '赤龙跃击') },
      { t: 34.6, fn: () => this._finishBoss() },
    ];
  }

  mount(container, opts = {}) {
    this.resetState();
    this._initAllies();
    this.script = this._buildScriptEvents();

    const quest = getSelectedQuest(this.app.state);
    const boss = quest.boss;
    const bossEl = ELEMENTS[boss.element];
    const weakEl = ELEMENTS[boss.weakness];

    const el = document.createElement('section');
    el.className = 'screen battle-screen';
    el.innerHTML = `
      <div class="battle-state-aura" id="battle-state-aura"></div>

      <!-- Top-Left Quest Telemetry & Combo -->
      <div class="battle-top-left">
        <div class="battle-quest-strip">
          <div class="bq-title">${quest.name} · ${quest.location}</div>
          <div class="bq-meta">
            <span>TIME <strong id="battle-timer" style="color:var(--gold-300);">00:00.0</strong></span>
            <span>|</span>
            <span id="battle-phase-tag">激战进行中</span>
          </div>
        </div>
        <div class="battle-combo-box" id="battle-combo-box" style="opacity:0;">
          <span class="combo-num" id="combo-num">0</span>
          <span class="combo-label">HITS</span>
        </div>
      </div>

      <!-- Top-Center Boss HUD (Multi-Layer HP + Mode Bar) -->
      <div class="boss-hud">
        <div class="boss-hud-header">
          <div class="boss-name-block">
            <span class="boss-tag-species">天渊兽</span>
            <span class="boss-name-text">${boss.name}</span>
            <span class="boss-lv-text">Lv.${boss.lv}</span>
          </div>
          <div class="boss-weak-strip">
            <span class="el-badge el-${boss.element}">${elementIcon(boss.element, 14)}${bossEl.cn}</span>
            <span class="boss-weak-label">WEAK ▶</span>
            <span class="el-badge el-${boss.weakness}">${elementIcon(boss.weakness, 14)}${weakEl.cn}弱点</span>
          </div>
        </div>

        <div class="boss-hp-shell">
          <div class="boss-hp-frame">
            <div class="boss-hp-underlay" id="boss-hp-underlay"></div>
            <div class="boss-hp-trail" id="boss-hp-trail"></div>
            <div class="boss-hp-fill" id="boss-hp-fill"></div>
            <div class="boss-hp-ticks"></div>
            <div class="boss-hp-pct" id="boss-hp-pct">100.0%</div>
          </div>
          <div class="boss-layer-badge" id="boss-layer-badge">×4</div>
        </div>

        <div class="boss-mode-row">
          <div class="boss-mode-pill normal" id="boss-mode-pill">MODE · NORMAL</div>
          <div class="boss-mode-track">
            <div class="boss-mode-fill" id="boss-mode-fill" style="width:12%;"></div>
          </div>
        </div>
      </div>

      <!-- Top-Right Quick Battle Controls -->
      <div class="battle-top-right">
        <div style="display:flex;gap:8px;">
          <button class="battle-mini-btn" id="battle-chain-demo-btn">⚡ 触发连锁奥义</button>
          <button class="battle-mini-btn" id="battle-restart-btn">↺ 重演战斗</button>
          <button class="battle-mini-btn" id="battle-exit-btn">✕ 返回编队</button>
        </div>
      </div>

      <!-- Center Target Lock-On Reticle -->
      <div class="arena-lockon" id="arena-lockon">
        <div id="lockon-svg-host">${lockOnReticleSvg('normal', 0)}</div>
        <div class="lockon-tag" id="lockon-tag">LOCK-ON // ${boss.name}</div>
      </div>

      <!-- Floating Damage Numbers Layer -->
      <div class="damage-layer" id="damage-layer"></div>

      <!-- Bottom-Left 4-Member Party HUD -->
      <div class="battle-party-hud" id="battle-party-hud"></div>

      <!-- Right Party Link Astrolabe Ring -->
      <div class="link-gauge-widget" id="link-gauge-widget">
        <svg class="link-ring-svg" viewBox="0 0 180 180">
          <circle cx="90" cy="90" r="74" fill="rgba(9,18,36,0.78)" stroke="rgba(242,204,114,0.28)" stroke-width="6"/>
          <circle cx="90" cy="90" r="64" fill="none" stroke="rgba(138,216,255,0.25)" stroke-width="1.5" stroke-dasharray="4 6"/>
          <circle id="link-ring-arc" cx="90" cy="90" r="74" fill="none" stroke="#4cc5ff" stroke-width="8" stroke-linecap="butt"
            stroke-dasharray="465" stroke-dashoffset="306" transform="rotate(-90 90 90)"/>
        </svg>
        <div class="link-gauge-center">
          <span class="link-kicker">LINK</span>
          <span class="link-pct-num" id="link-pct-num">34%</span>
          <span class="link-status-label" id="link-status-label">全队连携</span>
        </div>
      </div>

      <!-- Bottom-Right 4-Skill Palette & Ougi Trigger -->
      <div class="battle-skill-cluster">
        <div class="skill-palette-row" id="battle-skill-palette"></div>
        <div class="battle-ougi-col">
          <button class="battle-ougi-btn" id="battle-ougi-btn">
            <strong>奥义</strong>
            <span id="ougi-btn-sub">48% [Q]</span>
          </button>
          <button class="battle-atk-btn" id="battle-atk-btn">普攻连击 [SPACE]</button>
        </div>
      </div>

      <!-- Center Dramatic Banners & Ougi Cut-Ins -->
      <div class="battle-banner-layer" id="battle-banner-layer"></div>
      <div class="ougi-overlay" id="ougi-overlay"></div>
    `;

    container.appendChild(el);
    this.root = el;

    this._renderPartyHudStructure();
    this._renderSkillPaletteStructure();

    el.querySelector('#battle-ougi-btn').addEventListener('click', () => this.triggerOugi(false));
    el.querySelector('#battle-atk-btn').addEventListener('click', () => this.basicAttack(false));
    el.querySelector('#battle-chain-demo-btn').addEventListener('click', () => {
      this._boostAllOugiReady();
      this.bossMode = 'overdrive';
      this.bossModeVal = 72;
      this.triggerOugi(false);
    });
    el.querySelector('#battle-restart-btn').addEventListener('click', () => {
      audio.playClick();
      this.app.navigate('battle');
    });
    el.querySelector('#battle-exit-btn').addEventListener('click', () => {
      audio.playBack();
      this.app.navigate('party');
    });

    // If jumping directly to Section 4.5 (连锁奥义 showcase), fast-forward deterministically to t = 19.3s!
    if (opts.startAtOugi) {
      this._fastForwardTo(19.3);
    }

    this._syncHudDom();
  }

  _fastForwardTo(targetSec) {
    const prevMute = audio.mutedByExport;
    audio.mutedByExport = true;
    const step = 1 / 60;
    const steps = Math.round(targetSec / step);
    for (let i = 0; i < steps; i++) {
      this.update(step, i * step, true);
    }
    audio.mutedByExport = prevMute;
  }

  unmount() {
    this.root = null;
  }

  _renderPartyHudStructure() {
    const host = this.root.querySelector('#battle-party-hud');
    // Display allies 2-4 compactly on top, Player (Slot 1: 艾琳) prominent at bottom!
    const order = [1, 2, 3, 0];
    host.innerHTML = order
      .map((idx) => {
        const a = this.allies[idx];
        const elDef = ELEMENTS[a.char.element];
        return `
        <div class="ally-hud-row ${a.isPlayer ? 'is-player' : ''}" id="ally-row-${idx}" style="--el-color:${elDef.color};">
          <div class="ally-top-line">
            <div class="ally-id">
              <span class="el-badge el-${a.char.element}" style="padding:2px 6px;">${elementIcon(a.char.element, 12)}${elDef.cn}</span>
              <span class="ally-name">${a.char.name}</span>
              <span class="ally-lv">Lv.${a.char.lv}</span>
              ${a.isPlayer ? '<span class="leader-crown-badge" style="font-size:10px;padding:2px 8px;">操作角色</span>' : ''}
              <span class="ougi-ready-pill" id="ally-ready-${idx}" style="display:none;">奥义就绪${a.isPlayer ? ' [Q]' : ''}</span>
            </div>
            <span class="ally-hp-num" id="ally-hp-txt-${idx}">${a.hp.toLocaleString()} / ${a.maxHp.toLocaleString()}</span>
          </div>
          <div class="ally-bars-stack">
            <div class="ally-hp-track">
              <div class="ally-hp-trail" id="ally-hp-trail-${idx}" style="width:100%;"></div>
              <div class="ally-hp-fill" id="ally-hp-fill-${idx}" style="width:100%;"></div>
            </div>
            <div class="ally-ougi-row">
              <div class="ally-ougi-track"><div class="ally-ougi-fill" id="ally-ougi-fill-${idx}" style="width:${a.ougi}%;"></div></div>
              <span class="ally-ougi-pct" id="ally-ougi-pct-${idx}">${Math.floor(a.ougi)}%</span>
            </div>
          </div>
          <div class="ally-buffs-strip" id="ally-buffs-${idx}"></div>
        </div>`;
      })
      .join('');
  }

  _renderSkillPaletteStructure() {
    const player = this.allies[0];
    const elDef = ELEMENTS[player.char.element];
    const host = this.root.querySelector('#battle-skill-palette');
    host.innerHTML = player.char.equippedSkills
      .map((sid, idx) => {
        const sk = player.char.allSkills.find((item) => item.id === sid);
        return `
        <button class="battle-skill-btn" id="bskill-btn-${idx}" data-skill-idx="${idx}">
          <span class="bskill-key">${idx + 1}</span>
          <div class="bskill-icon">${skillIcon(sk.icon, 42, elDef.light)}</div>
          <div class="bskill-name">${sk.name}</div>
          <div class="bskill-cd-curtain" id="bskill-curtain-${idx}" style="height:0%;"></div>
          <div class="bskill-cd-num" id="bskill-cd-num-${idx}" style="display:none;"></div>
          <div class="bskill-ready-flash" id="bskill-flash-${idx}" style="opacity:0;"></div>
        </button>`;
      })
      .join('');

    host.querySelectorAll('.battle-skill-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.useSkill(Number(btn.dataset.skillIdx), false));
    });
  }

  _showBanner(kind, kicker, main, sub, dur = 2.4) {
    this.banner = { kind, kicker, main, sub, age: 0, dur };
    if (kind === 'overdrive') audio.playOverdrive();
    else if (kind === 'link-banner') audio.playLinkTime();
    else if (kind === 'break-banner') audio.playBreak();
    else if (kind === 'clear-banner') audio.playLevelUp();
    else audio.playTransition();
  }

  _spawnPopup(amount, kind, xOffset = 0, yOffset = 0, label = '') {
    const x = 960 + xOffset;
    const y = 450 + yOffset;
    this.popups.push({
      id: this.nextPopupId++,
      amount,
      kind, // 'normal' | 'crit' | 'weak' | 'ougi' | 'heal'
      label,
      x,
      y,
      age: 0,
      dur: kind === 'ougi' ? 1.55 : 1.05,
    });
  }

  _spawnSlash(color, angle, length = 340, width = 22) {
    this.slashes.push({
      x: 960 + Math.sin(this.elapsed * 13) * 45,
      y: 465 + Math.cos(this.elapsed * 17) * 28,
      angle,
      length,
      width,
      color,
      age: 0,
      dur: 0.32,
    });
  }

  _dealDamage(allyIdx, baseAmount, kind = 'normal', modeDelta = 8, xOff = 0, yOff = 0) {
    if (this.finished) return;
    let dmg = baseAmount;
    if (this.bossMode === 'break') dmg = Math.round(dmg * 1.5);
    if (this.linkTimeActive) dmg = Math.round(dmg * 1.25);

    this.bossHp = Math.max(0, this.bossHp - dmg);
    this.combo += kind === 'ougi' ? 6 : 2;
    this.comboDecay = 3.5;
    this.reticlePulse = 1;
    this.shake = Math.max(this.shake, kind === 'ougi' ? 0.9 : kind === 'crit' ? 0.45 : 0.25);

    const ally = this.allies[allyIdx];
    if (ally) {
      ally.contribution += dmg;
      if (kind !== 'ougi') {
        ally.ougi = clamp(ally.ougi + (allyIdx === 0 ? 11 : 9), 0, 100);
      }
    }

    // Update Mode Gauge (capped at 94% until scripted Overdrive at t=16s during tour/choreography)
    if (this.bossMode === 'normal') {
      const cap = this.elapsed < 15.8 ? 92 : 100;
      this.bossModeVal = clamp(this.bossModeVal + modeDelta * 0.58, 0, cap);
      if (this.bossModeVal >= 100) {
        this._triggerOverdrive();
      }
    } else if (this.bossMode === 'overdrive') {
      this.bossModeVal = clamp(this.bossModeVal - modeDelta * 0.85, 0, 100);
      if (this.bossModeVal <= 0) {
        this._triggerBreak();
      }
    }

    // Update Link Gauge
    if (!this.linkTimeActive && kind !== 'ougi') {
      this.linkVal = clamp(this.linkVal + 7, 0, 100);
      if (this.linkVal >= 100) {
        this._triggerLinkTime();
      }
    }

    this._spawnPopup(dmg, kind, xOff, yOff);
    audio.playHit(kind);
  }

  basicAttack(fromScript = false) {
    if (this.finished || this.ougiState) return;
    const det = Math.sin(this.elapsed * 19 + this.combo);
    const kind = det > 0.35 ? 'crit' : 'normal';
    const dmg = kind === 'crit' ? 11420 : 6840;
    this._dealDamage(0, dmg, kind, 5, (det * 95), -20 + Math.cos(this.elapsed * 11) * 30);
    this._spawnSlash('#78f4c1', -0.45 + det * 0.6, 300, 18);
    if (!fromScript) audio.playHit(kind);
  }

  useSkill(slotIdx, fromScript = false) {
    if (this.finished || this.ougiState) return;
    const player = this.allies[0];
    const skId = player.char.equippedSkills[slotIdx];
    const sk = player.char.allSkills.find((item) => item.id === skId);
    if (!sk) return;
    if (this.skillCds[slotIdx] > 0 && !fromScript) {
      audio.playBack();
      return;
    }

    const cdrScale = this.linkTimeActive ? 0.68 : 1 - player.stats.cdr / 100;
    this.skillCds[slotIdx] = Math.max(3.5, sk.cd * cdrScale);
    audio.playSkill();

    if (sk.icon === 'shield') {
      const heal = Math.round(player.maxHp * 0.15);
      player.hp = Math.min(player.maxHp, player.hp + heal);
      player.buffs = Array.from(new Set([...player.buffs, '风壁护盾']));
      this._spawnPopup(heal, 'heal', -420, 220, '风壁回复');
      this._dealDamage(0, 9850, 'normal', 7, -40, -10);
    } else if (slotIdx === 3) {
      this._dealDamage(0, 18640, 'crit', 16, 48, -32);
      this._spawnSlash('#68f4be', -0.7, 460, 26);
      this._spawnSlash('#ffe58c', 0.55, 420, 22);
    } else if (slotIdx === 1) {
      player.buffs = Array.from(new Set([...player.buffs, '破甲突袭']));
      this._dealDamage(0, 15280, 'crit', 11, -65, -24);
      this._spawnSlash('#7ef7c6', -0.35, 410, 24);
    } else {
      this._dealDamage(0, 12960, 'normal', 9, 32, -16);
      this._spawnSlash('#5af0b4', 0.25, 380, 20);
    }
  }

  _allyAttack(allyIdx, kind, dmg, _skillName) {
    if (this.finished || this.ougiState) return;
    const a = this.allies[allyIdx];
    if (!a) return;
    const elColor = ELEMENTS[a.char.element].light;
    const xOff = (allyIdx - 2) * 85;
    const yOff = -30 + (allyIdx % 2) * 42;
    this._dealDamage(allyIdx, dmg, kind, kind === 'weak' ? 12 : 9, xOff, yOff);
    this._spawnSlash(elColor, 0.45 * (allyIdx % 2 === 0 ? 1 : -1), 360, 20);
  }

  _triggerLinkTime() {
    if (this.linkTimeActive) return;
    this.linkVal = 100;
    this.linkTimeActive = true;
    for (const a of this.allies) {
      a.buffs = Array.from(new Set([...a.buffs, '连携强化']));
    }
    this._showBanner('link-banner', 'LINK TIME // 100% RESONANCE', '连携时刻发动', '首领行动迟缓 · 全队攻击 +25% · 技能冷却加速', 2.2);
  }

  _triggerOverdrive() {
    if (this.bossMode === 'overdrive') return;
    this.bossMode = 'overdrive';
    this.bossModeVal = 100;
    this.shake = 0.75;
    this._showBanner('overdrive-banner', 'WARNING // OVERDRIVE ALERT', '首领进入超载状态', '焰冠龙炉心暴走！持续压制以击破超载槽触发破防', 2.3);
  }

  _bossCounterAttack() {
    if (this.finished) return;
    this.shake = 0.85;
    audio.playOverdrive();
    this.allies.forEach((a, idx) => {
      const dmg = idx === 3 ? 2100 : 3200 + idx * 340;
      a.hp = Math.max(Math.round(a.maxHp * 0.35), a.hp - dmg);
      a.ougi = clamp(a.ougi + 18, 0, 100);
    });
    this._spawnSlash('#ff5432', 0.12, 680, 38);
  }

  _theaHealParty() {
    const thea = this.allies[2];
    if (!thea) return;
    audio.playLinkTime();
    this.allies.forEach((a) => {
      const heal = Math.round(a.maxHp * 0.24);
      a.hp = Math.min(a.maxHp, a.hp + heal);
    });
    this._spawnPopup(4280, 'heal', -460, 180, '希娅 · 潮汐圣愈');
  }

  _boostAllOugiReady() {
    this.allies.forEach((a) => {
      a.ougi = 100;
    });
    audio.playEquip();
  }

  triggerOugi(fromScript = false) {
    if (this.finished || this.ougiState) return;
    const player = this.allies[0];
    if (player.ougi < 100 && !fromScript) {
      // Allow manual showcase click when >= 80% or gently notify
      if (player.ougi < 80) {
        audio.playBack();
        return;
      }
      player.ougi = 100;
    }

    // Check how many allies are ready (for full 4-chain showcase if all >= 90%, boost allies to chain!)
    const readyCount = this.allies.filter((a) => a.ougi >= 85).length;
    const chainIds = readyCount >= 2 ? this.allies.map((a) => a.id) : [player.id];
    chainIds.forEach((id) => {
      const a = this.allies.find((item) => item.id === id);
      if (a) a.ougi = 0;
    });

    this.ougiState = {
      chainIds,
      stepIdx: 0, // 0..chainIds.length-1 = individual cut-ins; chainIds.length = FULL BURST!
      stepAge: 0,
      stepDur: 2.0,
      damageDealtThisStep: false,
      totalDmg: 0,
      displayedDmg: 0,
      firstElement: player.char.element,
      finisherName: player.char.ougi.finisherName,
      finisherEn: player.char.ougi.finisherEn,
    };

    audio.playOugi(1);
    this._spawnSlash(ELEMENTS[player.char.element].light, -0.32, 820, 44);
  }

  _triggerBreak() {
    this.bossMode = 'break';
    this.bossModeVal = 100;
    this.breakTimer = 7.5;
    this.breakBurstAge = 0;
    this.shake = 1.0;
    this._showBanner('break-banner', 'BREAK // GUARD SHATTERED', '首领破防！', '焰冠龙陷入硬直无法行动 · 全伤害 +50% 绝佳输出时机', 2.2);
  }

  _finishBoss() {
    if (this.finished) return;
    this.bossHp = 0;
    this.finished = true;
    this.shake = 0.9;
    this._spawnPopup(42680, 'crit', 0, -40, 'FINAL BLOW!');
    this._showBanner('clear-banner', 'QUEST COMPLETE // 天渊兽讨伐成功', '讨伐成功', '焰冠龙 伊格瑞斯 已被击倒 · 正在返回晨星号结算', 2.4);

    // Save dynamic battle results to shared state
    this.app.state.lastBattleResult = {
      clearTime: Math.max(92.4, 102.42 + this.combatTimer),
      rank: 'S+',
      contributions: this.allies.map((a, idx) => ({
        id: a.id,
        score: Math.max(180000 + (3 - idx) * 32000, a.contribution),
        expGain: 11800 - idx * 650,
      })),
    };
  }

  getFxState() {
    let fullBurst = 0;
    if (this.ougiState && this.ougiState.stepIdx >= this.ougiState.chainIds.length) {
      fullBurst = clamp(this.ougiState.stepAge / this.ougiState.stepDur, 0, 1);
    }
    return {
      linkTime: this.linkTimeActive,
      overdrive: this.bossMode === 'overdrive',
      isBreak: this.bossMode === 'break',
      shake: this.shake,
      slashes: this.slashes,
      fullBurst,
      breakBurst: this.breakBurstAge >= 0 ? clamp(this.breakBurstAge / 0.9, 0, 1) : 0,
    };
  }

  onKeyDown(e) {
    if (e.key === '1') this.useSkill(0);
    else if (e.key === '2') this.useSkill(1);
    else if (e.key === '3') this.useSkill(2);
    else if (e.key === '4') this.useSkill(3);
    else if (e.key === 'q' || e.key === 'Q') this.triggerOugi(false);
    else if (e.key === ' ') {
      e.preventDefault();
      this.basicAttack(false);
    } else if (e.key === 'Escape') {
      audio.playBack();
      this.app.navigate('party');
    }
  }

  update(dt, _simTime, skipDom = false) {
    this.elapsed += dt;
    if (!this.finished) this.combatTimer += dt;
    this.lockAngle += dt * (this.bossMode === 'overdrive' ? 92 : this.bossMode === 'break' ? 18 : 44);
    this.reticlePulse = Math.max(0, this.reticlePulse - dt * 3.8);
    this.shake = Math.max(0, this.shake - dt * 2.6);

    if (this.breakBurstAge >= 0) {
      this.breakBurstAge += dt;
      if (this.breakBurstAge > 1.0) this.breakBurstAge = -1;
    }

    // Run deterministic battle script events
    while (this.scriptIdx < this.script.length && this.elapsed >= this.script[this.scriptIdx].t) {
      const evt = this.script[this.scriptIdx++];
      evt.fn();
    }

    // Smooth delayed damage trails
    this.bossTrailHp += (this.bossHp - this.bossTrailHp) * Math.min(1, dt * 4.5);
    for (const a of this.allies) {
      a.trailHp += (a.hp - a.trailHp) * Math.min(1, dt * 5.0);
    }

    // Skill cooldowns + cooldown-ready flash
    for (let i = 0; i < 4; i++) {
      if (this.skillCds[i] > 0) {
        this.skillCds[i] = Math.max(0, this.skillCds[i] - dt);
        if (this.skillCds[i] === 0) {
          this.skillReadyFlash[i] = 0.75;
          audio.playHover();
        }
      }
      if (this.skillReadyFlash[i] > 0) {
        this.skillReadyFlash[i] = Math.max(0, this.skillReadyFlash[i] - dt);
      }
    }

    // Link Time gradual drain
    if (this.linkTimeActive && !this.ougiState) {
      this.linkVal = Math.max(0, this.linkVal - dt * 18.5);
      if (this.linkVal <= 0) {
        this.linkTimeActive = false;
        for (const a of this.allies) {
          a.buffs = a.buffs.filter((b) => b !== '连携强化');
        }
      }
    }

    // Break duration countdown
    if (this.bossMode === 'break' && !this.ougiState) {
      this.breakTimer = Math.max(0, this.breakTimer - dt);
      this.bossModeVal = (this.breakTimer / 7.5) * 100;
      if (this.breakTimer <= 0) {
        this.bossMode = 'normal';
        this.bossModeVal = 10;
      }
    }

    // Combo decay
    if (this.combo > 0 && !this.ougiState) {
      this.comboDecay -= dt;
      if (this.comboDecay <= 0) this.combo = 0;
    }

    // Update Ougi & 4-Chain Full Burst State Machine
    if (this.ougiState) {
      const os = this.ougiState;
      os.stepAge += dt;

      if (os.stepIdx < os.chainIds.length) {
        // Individual Caster Ougi Cut-In
        if (!os.damageDealtThisStep && os.stepAge >= 0.85) {
          os.damageDealtThisStep = true;
          const casterId = os.chainIds[os.stepIdx];
          const allyIdx = this.allies.findIndex((a) => a.id === casterId);
          const isWaterWeak = this.allies[allyIdx]?.char.element === 'water';
          const ougiDmgs = [48620, 44280, 62450, 46800];
          const dmg = ougiDmgs[os.stepIdx] || 46000;
          os.totalDmg += dmg;
          this.bossHp = Math.max(48000, this.bossHp - dmg);
          if (this.bossMode === 'overdrive') {
            this.bossModeVal = Math.max(18, this.bossModeVal - 16);
          }
          if (allyIdx >= 0) this.allies[allyIdx].contribution += dmg;
          this.combo += 8;
          this.shake = 0.85;
          this._spawnPopup(
            dmg,
            isWaterWeak ? 'weak' : 'ougi',
            260 + (os.stepIdx % 2) * 30,
            -35,
            `${this.allies[allyIdx]?.char.name} · 奥义`
          );
          audio.playHit(isWaterWeak ? 'weak' : 'crit');
        }

        if (os.stepAge >= os.stepDur) {
          os.stepIdx += 1;
          os.stepAge = 0;
          os.damageDealtThisStep = false;
          if (os.stepIdx < os.chainIds.length) {
            const nextId = os.chainIds[os.stepIdx];
            const nextAlly = this.allies.find((a) => a.id === nextId);
            os.stepDur = 1.95;
            audio.playOugi(os.stepIdx + 1);
            this._spawnSlash(ELEMENTS[nextAlly.char.element].light, 0.35 * (os.stepIdx % 2 ? 1 : -1), 860, 46);
          } else if (os.chainIds.length === 4) {
            // FULL BURST! (4-Member Chain Finisher — Wind Element!)
            os.stepDur = 3.2;
            audio.playOugi(5);
            this.shake = 1.0;
          } else {
            this.ougiState = null;
          }
        }
      } else {
        // FULL BURST Stage
        const finisherDmg = 116300;
        if (!os.damageDealtThisStep && os.stepAge >= 0.7) {
          os.damageDealtThisStep = true;
          os.totalDmg += finisherDmg; // Total = 318,450!
          this.bossHp = Math.max(28000, this.bossHp - finisherDmg);
          this.allies[0].contribution += Math.round(finisherDmg * 0.4);
          this.combo += 14;
          this.shake = 1.0;
          audio.playBreak();
        }
        const rollP = clamp((os.stepAge - 0.55) / 1.15, 0, 1);
        os.displayedDmg = Math.round(os.totalDmg * (1 - Math.pow(1 - rollP, 3)));

        if (os.stepAge >= os.stepDur) {
          this.ougiState = null;
          // Full Burst shatters Overdrive straight into BREAK!
          this._triggerBreak();
        }
      }
    }

    // Update Banner lifetime
    if (this.banner) {
      this.banner.age += dt;
      if (this.banner.age >= this.banner.dur) {
        this.banner = null;
      }
    }

    // Update Popups & Slashes
    for (const p of this.popups) p.age += dt;
    this.popups = this.popups.filter((p) => p.age < p.dur);

    for (const sl of this.slashes) sl.age += dt;
    this.slashes = this.slashes.filter((sl) => sl.age < sl.dur);

    // Auto-transition to Results after Quest Clear banner in interactive mode
    if (this.finished && !this.app.isTourPlaying() && this.elapsed > 36.8) {
      this.app.navigate('results');
      return;
    }

    if (!skipDom && this.root) {
      this._syncHudDom();
    }
  }

  _syncHudDom() {
    if (!this.root) return;

    // Aura vignette
    const aura = this.root.querySelector('#battle-state-aura');
    aura.className = 'battle-state-aura' + (this.linkTimeActive ? ' link-time' : this.bossMode === 'overdrive' ? ' overdrive' : '');

    // Timer & Phase tag
    const mins = Math.floor(this.combatTimer / 60);
    const secs = (this.combatTimer % 60).toFixed(1).padStart(4, '0');
    this.root.querySelector('#battle-timer').textContent = `${String(mins).padStart(2, '0')}:${secs}`;
    const phaseTag = this.root.querySelector('#battle-phase-tag');
    if (this.finished) phaseTag.textContent = '讨伐成功';
    else if (this.ougiState) phaseTag.textContent = '连锁奥义爆发中';
    else if (this.bossMode === 'break') phaseTag.textContent = '首领破防 · 绝佳输出';
    else if (this.bossMode === 'overdrive') phaseTag.textContent = '警戒 · 首领超载';
    else if (this.linkTimeActive) phaseTag.textContent = '连携时刻强化中';
    else phaseTag.textContent = '讨伐交战中';

    // Combo
    const comboBox = this.root.querySelector('#battle-combo-box');
    comboBox.style.opacity = this.combo > 0 ? '1' : '0';
    this.root.querySelector('#combo-num').textContent = String(this.combo);

    // Boss Multi-Layer HP
    const perLayer = this.bossMaxHp / this.bossLayersTotal;
    const currentLayerIdx = this.bossHp <= 0 ? 0 : Math.min(this.bossLayersTotal - 1, Math.floor((this.bossHp - 1) / perLayer));
    const remLayers = this.bossHp <= 0 ? 0 : currentLayerIdx + 1;
    const layerFillPct = this.bossHp <= 0 ? 0 : clamp(((this.bossHp - currentLayerIdx * perLayer) / perLayer) * 100, 0, 100);
    const trailLayerPct = this.bossTrailHp <= 0 ? 0 : clamp(((this.bossTrailHp - currentLayerIdx * perLayer) / perLayer) * 100, layerFillPct, 100);
    const totalPct = (this.bossHp / this.bossMaxHp) * 100;

    const underlay = this.root.querySelector('#boss-hp-underlay');
    underlay.style.background = currentLayerIdx > 0 ? HP_LAYER_COLORS[currentLayerIdx - 1] : 'transparent';
    const fill = this.root.querySelector('#boss-hp-fill');
    fill.style.background = HP_LAYER_COLORS[currentLayerIdx];
    fill.style.width = `${layerFillPct.toFixed(2)}%`;
    this.root.querySelector('#boss-hp-trail').style.width = `${trailLayerPct.toFixed(2)}%`;
    this.root.querySelector('#boss-hp-pct').textContent = `${totalPct.toFixed(1)}%`;
    this.root.querySelector('#boss-layer-badge').textContent = `×${remLayers}`;

    // Boss Mode Gauge
    const modePill = this.root.querySelector('#boss-mode-pill');
    const modeFill = this.root.querySelector('#boss-mode-fill');
    modePill.className = `boss-mode-pill ${this.bossMode}`;
    modeFill.className = `boss-mode-fill ${this.bossMode}`;
    modeFill.style.width = `${clamp(this.bossModeVal, 0, 100).toFixed(1)}%`;
    if (this.bossMode === 'overdrive') modePill.textContent = 'OVERDRIVE · 超载';
    else if (this.bossMode === 'break') modePill.textContent = `BREAK · 破防 ${this.breakTimer.toFixed(1)}s`;
    else modePill.textContent = 'MODE · NORMAL';

    // Target Lock-On Reticle (rebuild SVG only when bossMode changes; rotate groups in-place!)
    const lockHost = this.root.querySelector('#arena-lockon');
    const driftX = Math.sin(this.elapsed * 1.15) * 24;
    const driftY = Math.cos(this.elapsed * 0.9) * 14;
    const pulseScale = 1 + this.reticlePulse * 0.14;
    lockHost.style.transform = `translate(calc(-50% + ${driftX.toFixed(1)}px), calc(-50% + ${driftY.toFixed(1)}px)) scale(${pulseScale.toFixed(3)})`;
    lockHost.style.opacity = this.ougiState || this.finished ? '0.18' : '0.96';
    const lockSvgHost = this.root.querySelector('#lockon-svg-host');
    if (this._lastLockMode !== this.bossMode) {
      this._lastLockMode = this.bossMode;
      lockSvgHost.innerHTML = lockOnReticleSvg(this.bossMode, this.lockAngle);
    } else {
      const gs = lockSvgHost.querySelectorAll('g');
      if (gs[0]) gs[0].setAttribute('transform', `rotate(${this.lockAngle.toFixed(1)} 90 90)`);
      if (gs[1]) gs[1].setAttribute('transform', `rotate(${(-this.lockAngle * 1.4).toFixed(1)} 90 90)`);
    }

    // 4-Member Party HUD
    if (!this._lastBuffKeys) this._lastBuffKeys = ['', '', '', ''];
    this.allies.forEach((a, idx) => {
      const row = this.root.querySelector(`#ally-row-${idx}`);
      const ready = a.ougi >= 100;
      row.classList.toggle('ougi-ready', ready);
      this.root.querySelector(`#ally-ready-${idx}`).style.display = ready ? 'inline-block' : 'none';
      this.root.querySelector(`#ally-hp-txt-${idx}`).textContent = `${Math.round(a.hp).toLocaleString()} / ${a.maxHp.toLocaleString()}`;
      this.root.querySelector(`#ally-hp-fill-${idx}`).style.width = `${clamp((a.hp / a.maxHp) * 100, 0, 100).toFixed(1)}%`;
      this.root.querySelector(`#ally-hp-trail-${idx}`).style.width = `${clamp((a.trailHp / a.maxHp) * 100, 0, 100).toFixed(1)}%`;
      this.root.querySelector(`#ally-ougi-fill-${idx}`).style.width = `${clamp(a.ougi, 0, 100).toFixed(1)}%`;
      this.root.querySelector(`#ally-ougi-pct-${idx}`).textContent = `${Math.floor(a.ougi)}%`;
      const buffKey = a.buffs.join('|');
      if (this._lastBuffKeys[idx] !== buffKey) {
        this._lastBuffKeys[idx] = buffKey;
        this.root.querySelector(`#ally-buffs-${idx}`).innerHTML = a.buffs
          .map((b) => `<span class="buff-tag ${b === '连携强化' ? 'link' : ''}">${b}</span>`)
          .join('');
      }
    });

    // Link Astrolabe Ring
    const linkWidget = this.root.querySelector('#link-gauge-widget');
    linkWidget.classList.toggle('active-link', this.linkTimeActive);
    const circ = 2 * Math.PI * 74;
    const offset = circ * (1 - clamp(this.linkVal / 100, 0, 1));
    const arc = this.root.querySelector('#link-ring-arc');
    arc.setAttribute('stroke-dasharray', circ.toFixed(1));
    arc.setAttribute('stroke-dashoffset', offset.toFixed(1));
    arc.setAttribute('stroke', this.linkTimeActive ? '#ffe072' : '#4cc5ff');
    this.root.querySelector('#link-pct-num').textContent = `${Math.round(this.linkVal)}%`;
    this.root.querySelector('#link-status-label').textContent = this.linkTimeActive ? '★ 连携时刻 ★' : '全队连携';

    // 4-Skill Palette & Ougi Button
    const player = this.allies[0];
    player.char.equippedSkills.forEach((sid, idx) => {
      const sk = player.char.allSkills.find((item) => item.id === sid);
      const cd = this.skillCds[idx];
      const btn = this.root.querySelector(`#bskill-btn-${idx}`);
      btn.classList.toggle('on-cd', cd > 0);
      btn.classList.toggle('just-ready', this.skillReadyFlash[idx] > 0);
      const pct = sk ? clamp((cd / sk.cd) * 100, 0, 100) : 0;
      this.root.querySelector(`#bskill-curtain-${idx}`).style.height = `${pct.toFixed(1)}%`;
      const numEl = this.root.querySelector(`#bskill-cd-num-${idx}`);
      numEl.style.display = cd > 0 ? 'grid' : 'none';
      if (cd > 0) numEl.textContent = `${cd.toFixed(1)}s`;
      this.root.querySelector(`#bskill-flash-${idx}`).style.opacity = (this.skillReadyFlash[idx] / 0.75).toFixed(2);
    });

    const ougiBtn = this.root.querySelector('#battle-ougi-btn');
    const pReady = player.ougi >= 100;
    ougiBtn.classList.toggle('ready', pReady);
    this.root.querySelector('#ougi-btn-sub').textContent = pReady ? '就绪 [Q]!' : `${Math.floor(player.ougi)}% [Q]`;

    // Floating Damage Popups
    const dmgLayer = this.root.querySelector('#damage-layer');
    if (this.popups.length > 0 || !this._lastDmgEmpty) {
      this._lastDmgEmpty = this.popups.length === 0;
      const scaleBoost = this.app.state.settings.dmgScale === 'large' ? 1.08 : 0.94;
      dmgLayer.innerHTML = this.popups
        .map((p) => {
          const prog = clamp(p.age / p.dur, 0, 1);
          const rise = prog * 76;
          const popScale = prog < 0.16 ? 0.65 + (prog / 0.16) * 0.55 : 1.2 - (prog - 0.16) * 0.25;
          const alpha = prog < 0.72 ? 1 : (1 - prog) / 0.28;
          const tag =
            p.label
              ? `<span class="dmg-tag">${p.label}</span>`
              : p.kind === 'crit'
              ? '<span class="dmg-tag">CRIT!</span>'
              : p.kind === 'weak'
              ? '<span class="dmg-tag">WEAK!</span>'
              : '';
          const text = p.kind === 'heal' ? `+${p.amount.toLocaleString()}` : p.amount.toLocaleString();
          return `<div class="dmg-pop ${p.kind}" style="left:${p.x.toFixed(0)}px;top:${(p.y - rise).toFixed(0)}px;opacity:${alpha.toFixed(2)};transform:translate(-50%,-50%) scale(${(popScale * scaleBoost).toFixed(3)});">${tag}<span>${text}</span></div>`;
        })
        .join('');
    }

    // Dramatic Center Banner (rebuild only when banner object changes!)
    const bannerHost = this.root.querySelector('#battle-banner-layer');
    if (this.banner) {
      const b = this.banner;
      if (this._lastBannerRef !== b) {
        this._lastBannerRef = b;
        bannerHost.innerHTML = `
          <div class="battle-cinematic-banner ${b.kind}" id="active-cin-banner">
            <div class="banner-kicker">${b.kicker}</div>
            <div class="banner-main">${b.main}</div>
            <div class="banner-sub">${b.sub}</div>
          </div>
        `;
      }
      const enter = clamp(b.age / 0.28, 0, 1);
      const exit = b.age > b.dur - 0.35 ? clamp((b.dur - b.age) / 0.35, 0, 1) : 1;
      const op = Math.min(enter, exit);
      const bEl = bannerHost.firstElementChild;
      if (bEl) {
        bEl.style.opacity = op.toFixed(3);
        bEl.style.transform = `scaleY(${(0.75 + enter * 0.25).toFixed(3)})`;
      }
    } else if (this._lastBannerRef !== null) {
      this._lastBannerRef = null;
      bannerHost.innerHTML = '';
    }

    // Ougi Cut-In & 4-Chain Full Burst Overlay (rebuild only on stage change!)
    const ougiHost = this.root.querySelector('#ougi-overlay');
    if (this.ougiState) {
      const os = this.ougiState;
      const isCutin = os.stepIdx < os.chainIds.length;
      const showDmg = !isCutin && os.stepAge >= 0.55;
      const ougiKey = `${os.stepIdx}:${showDmg ? 1 : 0}`;
      if (this._lastOugiKey !== ougiKey) {
        this._lastOugiKey = ougiKey;
        if (isCutin) {
          const cid = os.chainIds[os.stepIdx];
          const caster = this.app.state.roster[cid];
          const elDef = ELEMENTS[caster.element];
          const chainNum = os.stepIdx + 1;
          const trailPips = os.chainIds
            .slice(0, chainNum)
            .map((id) => `<span class="chain-member-pip">${this.app.state.roster[id].name}</span>`)
            .join('');
          ougiHost.innerHTML = `
            <div class="ougi-cutin-band el-${caster.element}" id="ougi-band-active">
              <div class="ougi-cutin-left">
                <div class="ougi-emblem-crest">${weaponIcon(caster.weaponIcon, 78)}</div>
                <div>
                  <div class="ougi-caster-meta">
                    <span class="el-badge el-${caster.element}" style="font-size:15px;padding:4px 12px;">${elementIcon(caster.element, 18)}${elDef.cn}属性奥义</span>
                    <span class="ougi-caster-name">${caster.name}</span>
                  </div>
                  <div class="ougi-skill-title">${caster.ougi.name}</div>
                  <div class="ougi-skill-en">${caster.ougi.en}</div>
                </div>
              </div>
            </div>
            <div class="chain-counter-panel" id="chain-panel-active">
              <div class="chain-num-row">
                <span class="chain-big-num">${chainNum}</span>
                <span class="chain-word">${chainNum === 1 ? 'OUGI' : 'CHAIN!'}</span>
              </div>
              <div style="font-size:13px;color:var(--azure-300);letter-spacing:0.12em;">${chainNum === 1 ? '奥义发动 · 连锁开启' : `连锁奥义共鸣 (${chainNum} / 4)`}</div>
              <div class="chain-members-trail">${trailPips}</div>
            </div>
          `;
        } else {
          ougiHost.innerHTML = `
            <div class="fullburst-panel" id="fullburst-panel-active">
              <div class="fullburst-kicker">★ FULL BURST · 全员连锁 · 4 CHAIN FINISHER ★</div>
              <div class="fullburst-title">${os.finisherName}</div>
              <div class="fullburst-sub">${os.finisherEn}（首发者 艾琳 · 风属性终结技）</div>
              ${
                showDmg
                  ? `<div class="chain-total-dmg-box">
                      <div class="chain-total-label">TOTAL CHAIN BURST DAMAGE · 连锁总伤害</div>
                      <div class="chain-total-value" id="chain-total-val">${os.displayedDmg.toLocaleString()}</div>
                    </div>`
                  : ''
              }
            </div>
          `;
        }
      }
      // Update lightweight per-frame animations only
      if (isCutin) {
        const enter = clamp(os.stepAge / 0.22, 0, 1);
        const exit = os.stepAge > os.stepDur - 0.25 ? clamp((os.stepDur - os.stepAge) / 0.25, 0, 1) : 1;
        const op = Math.min(enter, exit).toFixed(3);
        const slideX = ((1 - enter) * -140).toFixed(1);
        const band = ougiHost.querySelector('#ougi-band-active');
        const panel = ougiHost.querySelector('#chain-panel-active');
        if (band) {
          band.style.opacity = op;
          band.style.transform = `skewY(-4deg) translateX(${slideX}px)`;
        }
        if (panel) panel.style.opacity = op;
      } else {
        const enter = clamp(os.stepAge / 0.3, 0, 1);
        const exit = os.stepAge > os.stepDur - 0.35 ? clamp((os.stepDur - os.stepAge) / 0.35, 0, 1) : 1;
        const op = Math.min(enter, exit).toFixed(3);
        const fb = ougiHost.querySelector('#fullburst-panel-active');
        if (fb) fb.style.opacity = op;
        const valEl = ougiHost.querySelector('#chain-total-val');
        if (valEl) valEl.textContent = os.displayedDmg.toLocaleString();
      }
    } else if (this._lastOugiKey) {
      this._lastOugiKey = null;
      ougiHost.innerHTML = '';
    }
  }
}
