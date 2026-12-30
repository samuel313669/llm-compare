/* 4.4 战斗画面 & 4.5 奥义与连锁奥义 (Choreographed + Interactive Battle HUD & Ultimate Chain Burst) */
import { BOSS_DEMO, ELEMENTS } from '../data.js';
import { getHero, getSkill, formatClockShort, formatNum } from '../state.js';
import { bossSigilSvg, elementBadge, elementIcon, heroCrestSvg, linkDialSvg, lockReticleSvg, skillIcon } from '../icons.js';
import { audio } from '../audio.js';

// Choreographed 37.0s timeline (matches tour battle slice 42.5s -> 79.5s EXACTLY!)
export const BATTLE_DURATION = 37.0;
export const ULT_START_TIME = 20.0; // Jump point for screen directory "奥义演出"

const LAYER_COLORS = [
  'linear-gradient(90deg, #961a18 0%, #df3827 72%, #ff7a4a 100%)', // Layer 1 (last)
  'linear-gradient(90deg, #b53219 0%, #ee6028 70%, #ffa94d 100%)', // Layer 2
  'linear-gradient(90deg, #a64a17 0%, #e57a24 70%, #ffc859 100%)', // Layer 3
  'linear-gradient(90deg, #9e241b 0%, #e85032 68%, #ff9b54 100%)', // Layer 4 (top)
];

// Deterministic damage popup script during choreographed battle
const SCRIPT_DAMAGE_EVENTS = [
  { t: 4.5,  val: 8420,   kind: 'normal', x: 920,  y: 440 },
  { t: 4.9,  val: 11250,  kind: 'weak',   x: 1030, y: 410 },
  { t: 5.4,  val: 24800,  kind: 'crit',   x: 880,  y: 380 },
  { t: 6.1,  val: 9130,   kind: 'normal', x: 1080, y: 470 },
  { t: 6.6,  val: 18940,  kind: 'weak',   x: 960,  y: 360 },
  { t: 7.3,  val: 32600,  kind: 'crit',   x: 830,  y: 460 },
  { t: 8.1,  val: 14200,  kind: 'weak',   x: 1060, y: 390 },
  { t: 8.9,  val: 28750,  kind: 'crit',   x: 950,  y: 430 },
  { t: 9.7,  val: 10540,  kind: 'normal', x: 890,  y: 500 },
  // Link Time boosted barrage!
  { t: 11.4, val: 42300,  kind: 'crit',   x: 940,  y: 390 },
  { t: 12.0, val: 28600,  kind: 'weak',   x: 1070, y: 440 },
  { t: 12.5, val: 51800,  kind: 'crit',   x: 850,  y: 420 },
  { t: 13.1, val: 31400,  kind: 'weak',   x: 1010, y: 365 },
  { t: 13.8, val: 48200,  kind: 'crit',   x: 910,  y: 480 },
  { t: 14.5, val: 34900,  kind: 'weak',   x: 1040, y: 405 },
  // Overdrive skirmish
  { t: 16.4, val: 16200,  kind: 'normal', x: 960,  y: 430 },
  { t: 17.2, val: 26400,  kind: 'weak',   x: 870,  y: 380 },
  { t: 18.0, val: 38500,  kind: 'crit',   x: 1050, y: 460 },
  { t: 18.8, val: 22100,  kind: 'weak',   x: 930,  y: 390 },
  // Individual Ultimates
  { t: 21.1, val: 186400, kind: 'ult',    x: 960,  y: 410 },
  { t: 23.0, val: 204200, kind: 'ult',    x: 1020, y: 465 },
  { t: 24.8, val: 268500, kind: 'weak',   x: 900,  y: 395 },
  { t: 26.5, val: 224800, kind: 'ult',    x: 990,  y: 445 },
  // Full Chain Burst Finisher!!
  { t: 29.2, val: 764420, kind: 'ult',    x: 960,  y: 440 },
  // Post-Break execute barrage!
  { t: 31.4, val: 64200,  kind: 'crit',   x: 910,  y: 400 },
  { t: 32.0, val: 58900,  kind: 'weak',   x: 1050, y: 430 },
  { t: 32.6, val: 78400,  kind: 'crit',   x: 860,  y: 460 },
  { t: 33.2, val: 82100,  kind: 'crit',   x: 980,  y: 375 },
  { t: 33.9, val: 96400,  kind: 'crit',   x: 940,  y: 455 },
];

export function renderBattleMarkup() {
  return `
    <div class="battle-edge-aura" id="battle-edge-aura"></div>

    <!-- Top-Left Quest Clock -->
    <div class="battle-meta-tl">
      <div class="battle-timer-chip">
        <span class="battle-timer-lbl">讨伐计时</span>
        <span class="battle-timer-val" id="battle-clock">02:41</span>
      </div>
      <div class="battle-mode-pill" id="battle-mode-pill">● 自动演练中 · 按 1–4 / Q 随时接管</div>
    </div>

    <!-- Boss HUD (Top Center) -->
    <div class="boss-hud" id="boss-hud">
      <div class="boss-name-row">
        <div class="boss-identity">
          <div class="boss-crest-mini">${bossSigilSvg(BOSS_DEMO.element, 36)}</div>
          <div>
            <div class="boss-title-tiny">天渊兽 · ${BOSS_DEMO.title}</div>
            <div class="boss-name">${BOSS_DEMO.name}<span class="boss-lv">Lv.${BOSS_DEMO.level}</span></div>
          </div>
        </div>
        <div class="boss-meta-right">
          ${elementBadge(BOSS_DEMO.element, '属性 火')}
          <span class="weak-tag">${elementIcon(BOSS_DEMO.weakness, 15)}弱点 水</span>
        </div>
      </div>

      <div class="boss-hp-row">
        <div class="boss-hp-frame">
          <div class="boss-hp-under" id="boss-hp-under">
            <div class="boss-hp-trail" id="boss-hp-trail" style="width:100%;"></div>
            <div class="boss-hp-fill" id="boss-hp-fill" style="width:100%;"></div>
          </div>
          <span class="boss-hp-pct" id="boss-hp-pct">100.0%</span>
        </div>
        <div class="boss-layer-badge" id="boss-layer-badge">×4</div>
      </div>

      <div class="boss-mode-row">
        <span class="boss-mode-state" id="boss-mode-state">通常状态</span>
        <div class="boss-mode-track">
          <div class="boss-mode-fill" id="boss-mode-fill" style="width:20%;"></div>
        </div>
        <span class="boss-mode-val" id="boss-mode-val">20%</span>
      </div>
    </div>

    <!-- Center Lock-On Reticle -->
    <div class="lock-reticle" id="lock-reticle">
      ${lockReticleSvg()}
      <div class="lock-reticle-tag">锁定中 · 14.2m · 弱点 水</div>
    </div>

    <!-- Floating Damage Numbers -->
    <div id="damage-layer"></div>

    <!-- Link Level Radial Gauge (Right Mid) -->
    <div class="link-hud" id="link-hud">
      <div class="link-title" id="link-title">连携值</div>
      <div class="link-dial">
        ${linkDialSvg()}
        <div class="link-pct" id="link-pct">42<small>%</small></div>
      </div>
      <div class="link-sub-bar"><div class="link-sub-fill" id="link-sub-fill" style="width:42%;"></div></div>
      <div class="link-buff-note" id="link-buff-note">蓄力中…</div>
    </div>

    <!-- Party Stack (Bottom Left) -->
    <div class="party-hud" id="party-hud"></div>

    <!-- Active Hero Skills + Ultimate Trigger (Bottom Right) -->
    <div class="skill-hud" id="skill-hud">
      <div class="battle-skill-grid" id="battle-skill-grid"></div>
      <button type="button" class="ult-trigger" id="btn-ult-trigger" data-tour-id="battle-ult">
        <kbd class="keycap" style="position:absolute;top:-10px;">Q</kbd>
        <span class="ult-lbl">奥义</span>
        <span class="ult-pct" id="ult-trigger-pct">64%</span>
      </button>
    </div>

    <!-- Compact Hotkey Bar -->
    <div class="battle-hotkeys-bar">
      <button type="button" class="bh-btn" id="bh-dodge"><kbd class="keycap">Space</kbd> 回避</button>
      <button type="button" class="bh-btn" id="bh-lock"><kbd class="keycap">Tab</kbd> 锁定</button>
      <button type="button" class="bh-btn" id="bh-chain"><kbd class="keycap">C</kbd> 触发连锁奥义</button>
      <button type="button" class="bh-btn" id="bh-toggle-auto"><kbd class="keycap">P</kbd> 暂停/继续</button>
      <button type="button" class="bh-btn" id="bh-skip-result"><kbd class="keycap">Enter</kbd> 前往结算</button>
    </div>

    <!-- Cinematic Letterbox -->
    <div class="cine-letterbox-top" id="cine-lb-top"></div>
    <div class="cine-letterbox-bot" id="cine-lb-bot"></div>

    <!-- Boss Intro Banner -->
    <div class="cine-banner cine-boss-intro" id="cine-boss-intro">
      <div class="cbi-kicker">天渊兽讨伐任务 · 极难</div>
      <div class="cbi-name">${BOSS_DEMO.name}</div>
      <div class="cbi-sub">IGNIS, CROWN OF THE FURNACE</div>
    </div>

    <!-- State Alert Banners (Link Time / Overdrive / Break / Clear) -->
    <div class="cine-banner cine-alert-banner cine-link" id="cine-alert-banner">
      <div class="cab-title" id="cab-title">连携时刻</div>
      <div class="cab-sub" id="cab-sub">LINK TIME · 敌方减速 · 全队伤害 +30%</div>
    </div>

    <!-- Ultimate Cut-In Overlay -->
    <div class="ult-cutin" id="ult-cutin">
      <div class="ult-cutin-inner">
        <div id="ult-cutin-crest"></div>
        <div class="ult-text-block">
          <div class="ult-caster-row">
            <span id="ult-cutin-caster">艾琳</span>
            <span id="ult-cutin-el"></span>
            <span id="ult-cutin-chain-tag" style="color:var(--gold-bright);">奥义解放</span>
          </div>
          <div class="ult-name" id="ult-cutin-name">苍岚裂空斩</div>
          <div class="ult-sub-en" id="ult-cutin-sub">AZURE GALE CLEAVE</div>
        </div>
      </div>
    </div>

    <!-- Chain Burst Counter Panel -->
    <div class="chain-hud" id="chain-hud">
      <div class="chain-top">
        <div>
          <div class="chain-kicker" id="chain-kicker">连锁奥义</div>
          <div style="font-size:13px;color:var(--ink-muted);letter-spacing:0.14em;">CHAIN BURST</div>
        </div>
        <div class="chain-count" id="chain-count">×1</div>
      </div>
      <div class="chain-nodes" id="chain-nodes"></div>
      <div class="chain-total-box">
        <span class="chain-total-lbl">连锁总伤害</span>
        <span class="chain-total-val" id="chain-total-val">0</span>
      </div>
    </div>
  `;
}

export class BattleController {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.t = 0; // local battle clock (seconds)
    this.autoPlaying = true;
    this.locked = true;
    this.manualPopups = []; // { id, val, kind, x, y, bornAt }
    this.manualCooldowns = [0, 0, 0, 0];
    this.manualBonusUlt = 0;
    this.manualBonusDmg = 0;
    this.lastRenderKey = '';
    this.manualFx = []; // extra transient VFX events when user interacts
    this.manualBanner = null; // { title, sub, cls, start, dur }
    this.nextPopupId = 1;
    this.bindEvents();
  }

  reset(startTime = 0) {
    this.t = startTime;
    this.autoPlaying = true;
    this.manualPopups = [];
    this.manualCooldowns = [0, 0, 0, 0];
    this.manualBonusUlt = 0;
    this.manualBonusDmg = 0;
    this.manualFx = [];
    this.manualBanner = null;
    this.lastRenderKey = '';
  }

  bindEvents() {
    this.root.querySelector('#battle-skill-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('.bs-slot');
      if (!btn) return;
      this.triggerSkill(Number(btn.dataset.slotIdx));
    });
    this.root.querySelector('#btn-ult-trigger').addEventListener('click', () => this.triggerUltimate());
    this.root.querySelector('#bh-dodge').addEventListener('click', () => this.triggerDodge());
    this.root.querySelector('#bh-lock').addEventListener('click', () => {
      this.locked = !this.locked;
      audio.click();
    });
    this.root.querySelector('#bh-chain').addEventListener('click', () => {
      this.t = ULT_START_TIME;
      this.autoPlaying = true;
      audio.ult();
    });
    this.root.querySelector('#bh-toggle-auto').addEventListener('click', () => {
      this.autoPlaying = !this.autoPlaying;
      audio.click();
    });
    this.root.querySelector('#bh-skip-result').addEventListener('click', () => {
      this.finishToResult();
    });
  }

  triggerSkill(idx) {
    const party = this.app.state.party;
    const h = getHero(party[0]);
    const sid = this.app.state.loadouts[h.id].skills[idx];
    const sk = getSkill(h.id, sid);
    if (this.manualCooldowns[idx] > 0) {
      audio.back();
      return;
    }
    this.manualCooldowns[idx] = sk.cd;
    this.manualBonusUlt = Math.min(100, this.manualBonusUlt + 18);
    const dmg = Math.round((sk.power || 220) * 86 + (idx * 3400));
    this.manualBonusDmg += dmg;
    const isCrit = idx % 2 === 1;
    this.manualPopups.push({
      val: dmg, kind: isCrit ? 'crit' : 'normal',
      x: 860 + idx * 70, y: 390 + (idx % 2) * 55, bornAt: this.t,
    });
    this.manualFx.push({ kind: 'slash', start: this.t, dur: 0.42, angle: -0.6 + idx * 0.42, color: ELEMENTS[sk.element].color, width: 22 });
    this.manualFx.push({ kind: 'ring', start: this.t, dur: 0.45, color: ELEMENTS[sk.element].soft, radius: 280 });
    audio.hit();
  }

  triggerUltimate() {
    if (this.t < ULT_START_TIME) {
      this.t = ULT_START_TIME;
      this.autoPlaying = true;
      audio.ult();
    } else {
      this.manualPopups.push({ val: 198000, kind: 'ult', x: 960, y: 420, bornAt: this.t });
      this.manualFx.push({ kind: 'burst', start: this.t, dur: 0.9, color: '#38d69c', seed: 51 });
      audio.ult();
    }
  }

  triggerDodge() {
    this.manualFx.push({ kind: 'ring', start: this.t, dur: 0.45, color: '#8ad6ff', radius: 340 });
    this.manualBanner = { title: '完美回避', sub: 'JUST DODGE · 连携值 +10%', cls: 'cine-link', start: this.t, dur: 0.95 };
    audio.click();
  }

  finishToResult() {
    const party = this.app.state.party;
    const baseShares = [0.384, 0.236, 0.208, 0.172];
    const total = 2648000 + this.manualBonusDmg;
    this.app.state.lastClearTime = 198.42;
    this.app.state.lastRank = 'S+';
    this.app.state.lastContrib = party.map((hid, i) => ({
      heroId: hid,
      share: baseShares[i],
      dmg: Math.round(total * baseShares[i] + (i === 0 ? this.manualBonusDmg * 0.3 : 0)),
      xpGain: i === 0 ? 48 : 34,
      leveledUp: i === 0 || i === 2,
    }));
    audio.confirm();
    this.app.goTo('result');
  }

  step(dt) {
    if (this.app.state.exportMode) return;
    if (this.autoPlaying) {
      this.t += dt;
    }
    for (let i = 0; i < 4; i++) {
      this.manualCooldowns[i] = Math.max(0, this.manualCooldowns[i] - dt);
    }
    if (this.autoPlaying && this.t >= BATTLE_DURATION) {
      this.finishToResult();
    }
  }

  /** Compute exact deterministic battle snapshot at time `bt` in [0, 37.0] */
  computeSnapshot(bt) {
    const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
    const lerp = (a, b, p) => a + (b - a) * clamp(p);

    // Boss HP remaining across 4 layers (0.0 -> 4.0)
    let totalHpUnits = 4.0;
    if (bt < 4.0) totalHpUnits = 4.0;
    else if (bt < 10.5) totalHpUnits = lerp(4.0, 3.15, (bt - 4.0) / 6.5);
    else if (bt < 15.5) totalHpUnits = lerp(3.15, 2.28, (bt - 10.5) / 5.0);
    else if (bt < 20.0) totalHpUnits = lerp(2.28, 1.88, (bt - 15.5) / 4.5);
    else if (bt < 27.5) totalHpUnits = lerp(1.88, 1.18, (bt - 20.0) / 7.5);
    else if (bt < 31.0) totalHpUnits = lerp(1.18, 0.56, (bt - 27.5) / 3.5);
    else if (bt < 35.0) totalHpUnits = lerp(0.56, 0.0, (bt - 31.0) / 4.0);
    else totalHpUnits = 0.0;

    const layersLeft = totalHpUnits <= 0 ? 0 : Math.ceil(totalHpUnits);
    const curLayerPct = totalHpUnits <= 0 ? 0 : (totalHpUnits - Math.floor(totalHpUnits)) || (totalHpUnits > 0 ? 1 : 0);
    const overallHpPct = clamp(totalHpUnits / 4.0) * 100;

    // Mode gauge & state: normal -> overdrive (15.5..29.6) -> break (29.6..37)
    let modeState = 'normal'; // 'normal' | 'overdrive' | 'break'
    let modePct = 20;
    if (bt < 15.5) {
      modeState = 'normal';
      modePct = lerp(18, 100, (bt - 3.5) / 12.0);
    } else if (bt < 29.4) {
      modeState = 'overdrive';
      // Drains during combat & plunges to 0 on Full Chain Burst!
      if (bt < 20.0) modePct = lerp(100, 74, (bt - 15.5) / 4.5);
      else if (bt < 27.5) modePct = lerp(74, 24, (bt - 20.0) / 7.5);
      else modePct = lerp(24, 0, (bt - 27.5) / 1.9);
    } else {
      modeState = 'break';
      modePct = lerp(100, 12, (bt - 29.4) / 7.6);
    }

    // Link gauge (reaches 100% at 10.5 -> Link Time drains 10.5..15.5)
    let linkActive = false;
    let linkPct = 0;
    if (bt < 10.5) {
      linkPct = lerp(26, 100, (bt - 4.0) / 6.5);
    } else if (bt < 15.5) {
      linkActive = true;
      linkPct = lerp(100, 0, (bt - 10.5) / 5.0);
    } else if (bt < 29.0) {
      linkPct = lerp(10, 62, (bt - 15.5) / 13.5);
    } else {
      linkPct = lerp(62, 92, (bt - 29.0) / 6.0);
    }

    // Party Ult gauges & HP
    const ultBase = [
      bt < 20.0 ? lerp(48, 100, (bt - 3.5) / 14.5) : bt < 22.0 ? 0 : lerp(0, 32, (bt - 22.0) / 13.0),
      bt < 20.0 ? lerp(40, 100, (bt - 3.5) / 15.0) : bt < 23.8 ? 0 : lerp(0, 26, (bt - 23.8) / 11.2),
      bt < 20.0 ? lerp(52, 100, (bt - 3.5) / 14.0) : bt < 25.6 ? 0 : lerp(0, 35, (bt - 25.6) / 9.4),
      bt < 20.0 ? lerp(36, 100, (bt - 3.5) / 15.6) : bt < 27.4 ? 0 : lerp(0, 22, (bt - 27.4) / 7.6),
    ];
    if (this.manualBonusUlt > 0 && bt < 20.0) {
      ultBase[0] = Math.min(100, ultBase[0] + this.manualBonusUlt);
    }

    const hpRatios = [
      bt > 16.5 && bt < 20.0 ? 0.74 : bt >= 20.0 ? 0.86 : 0.94,
      bt > 16.5 && bt < 20.0 ? 0.68 : 0.88,
      bt > 16.5 && bt < 20.0 ? 0.82 : 0.96,
      bt > 16.5 && bt < 20.0 ? 0.78 : 0.91,
    ];

    // Chain burst state (20.0 -> 31.2)
    let chainCount = 0;
    let activeUlt = null;
    let chainTotalDmg = 0;
    const party = this.app.state.party;
    if (bt >= 20.0 && bt < 22.2) {
      chainCount = 1;
      activeUlt = { hero: getHero(party[0]), isFinisher: false, tag: '奥义解放 · CHAIN 1', p: (bt - 20.0) / 2.2 };
      chainTotalDmg = Math.round(lerp(0, 186400, (bt - 20.8) / 1.0));
    } else if (bt >= 22.2 && bt < 24.0) {
      chainCount = 2;
      activeUlt = { hero: getHero(party[1]), isFinisher: false, tag: '连锁衔接 · CHAIN 2', p: (bt - 22.2) / 1.8 };
      chainTotalDmg = Math.round(lerp(186400, 390600, (bt - 22.6) / 1.0));
    } else if (bt >= 24.0 && bt < 25.8) {
      chainCount = 3;
      activeUlt = { hero: getHero(party[2]), isFinisher: false, tag: '弱点追击 · CHAIN 3', p: (bt - 24.0) / 1.8 };
      chainTotalDmg = Math.round(lerp(390600, 659100, (bt - 24.4) / 1.0));
    } else if (bt >= 25.8 && bt < 27.5) {
      chainCount = 4;
      activeUlt = { hero: getHero(party[3]), isFinisher: false, tag: '全员蓄势 · CHAIN 4', p: (bt - 25.8) / 1.7 };
      chainTotalDmg = Math.round(lerp(659100, 883900, (bt - 26.2) / 1.0));
    } else if (bt >= 27.5 && bt < 29.25) {
      chainCount = 4;
      const firstHero = getHero(party[0]);
      activeUlt = { hero: firstHero, isFinisher: true, tag: '全员连锁 · 终结技', p: (bt - 27.5) / 1.75 };
      chainTotalDmg = Math.round(lerp(883900, 1648320, (bt - 27.7) / 1.2));
    } else if (bt >= 29.25 && bt < 33.4) {
      chainCount = 4;
      chainTotalDmg = 1648320;
    }

    // Active banner
    let banner = null;
    if (bt >= 0.2 && bt < 3.6) {
      banner = { type: 'boss', p: (bt - 0.2) / 3.4 };
    } else if (bt >= 10.5 && bt < 12.6) {
      banner = { type: 'alert', cls: 'cine-link', title: '连携时刻', sub: 'LINK TIME · 敌方减速 · 全队伤害 +30%', p: (bt - 10.5) / 2.1 };
    } else if (bt >= 15.5 && bt < 17.8) {
      banner = { type: 'alert', cls: 'cine-overdrive', title: '首领超载', sub: 'OVERDRIVE · 警戒！焰冠龙攻势加剧，集中火力压制！', p: (bt - 15.5) / 2.3 };
    } else if (bt >= 29.4 && bt < 31.8) {
      banner = { type: 'alert', cls: 'cine-break', title: '破防!! BREAK', sub: '首领陷入僵直 · 全伤害倍率 ×1.5', p: (bt - 29.4) / 2.4 };
    } else if (bt >= 35.0) {
      banner = { type: 'alert', cls: 'cine-clear', title: '讨伐成功', sub: 'QUEST COMPLETE · 天渊兽「焰冠龙 伊格瑞斯」击破', p: (bt - 35.0) / 2.0 };
    } else if (this.manualBanner && bt >= this.manualBanner.start && bt < this.manualBanner.start + this.manualBanner.dur) {
      banner = { ...this.manualBanner, type: 'alert', p: (bt - this.manualBanner.start) / this.manualBanner.dur };
    }

    // Deterministic camera shake + Canvas VFX list
    let shake = 0;
    if (bt >= 15.5 && bt < 16.4) shake = Math.max(shake, (16.4 - bt) * 0.9);
    if (bt >= 27.6 && bt < 29.6) shake = Math.max(shake, Math.sin((bt - 27.6) / 2.0 * Math.PI) * 1.4);
    if (bt >= 29.3 && bt < 30.2) shake = Math.max(shake, (30.2 - bt) * 1.2);

    const vfx = [
      { kind: 'slash', start: 4.5, dur: 0.4, angle: -0.5, color: '#38d69c', width: 20 },
      { kind: 'slash', start: 5.4, dur: 0.45, angle: 0.6, color: '#ffe599', width: 24 },
      { kind: 'slash', start: 7.2, dur: 0.4, angle: -0.9, color: '#35b2f0', width: 22 },
      { kind: 'ring',  start: 10.5, dur: 0.9, color: '#8ad6ff', radius: 680 },
      { kind: 'flash', start: 10.5, dur: 0.35, color: '#78d8ff', alpha: 0.28 },
      { kind: 'ring',  start: 15.5, dur: 0.85, color: '#ef573b', radius: 640 },
      { kind: 'flash', start: 15.5, dur: 0.35, color: '#ff5233', alpha: 0.3 },
      { kind: 'burst', start: 20.6, dur: 1.0, color: '#38d69c', seed: 11 },
      { kind: 'burst', start: 22.6, dur: 0.9, color: '#ef573b', seed: 22 },
      { kind: 'burst', start: 24.4, dur: 0.9, color: '#35b2f0', seed: 33 },
      { kind: 'burst', start: 26.2, dur: 0.9, color: '#d29642', seed: 44 },
      // Full Chain Burst emerald-gold tempest!
      { kind: 'burst', start: 27.6, dur: 2.2, color: '#38d69c', rays: 40, seed: 88 },
      { kind: 'ring',  start: 27.9, dur: 1.4, color: '#ffe599', radius: 780 },
      { kind: 'slash', start: 28.0, dur: 0.7, angle: -0.35, color: '#38d69c', width: 42 },
      { kind: 'slash', start: 28.3, dur: 0.7, angle: 0.45, color: '#ffe599', width: 38 },
      { kind: 'flash', start: 29.3, dur: 0.45, color: '#d4fff3', alpha: 0.48 },
      { kind: 'shards', start: 29.4, dur: 1.8, seed: 99 },
      { kind: 'burst', start: 35.0, dur: 1.6, color: '#ffe599', rays: 32, seed: 120 },
      ...this.manualFx,
    ];

    return {
      bt,
      totalHpUnits,
      layersLeft,
      curLayerPct,
      overallHpPct,
      modeState,
      modePct,
      linkActive,
      linkPct,
      ultBase,
      hpRatios,
      chainCount,
      activeUlt,
      chainTotalDmg,
      banner,
      shake,
      vfx,
    };
  }

  /** Return Canvas fxState for SkyCanvasEngine */
  getFxState(overrideTime = null) {
    const bt = overrideTime !== null ? overrideTime : this.t;
    const snap = this.computeSnapshot(bt);
    return {
      linkActive: snap.linkActive,
      overdrive: snap.modeState === 'overdrive',
      broken: snap.modeState === 'break',
      shake: snap.shake,
      events: snap.vfx,
      vfxTime: bt,
    };
  }

  render(overrideTime = null) {
    const bt = overrideTime !== null ? overrideTime : this.t;
    const snap = this.computeSnapshot(bt);
    const root = this.root;
    const party = this.app.state.party;
    const playerHero = getHero(party[0]);
    const playerLoadout = this.app.state.loadouts[playerHero.id];

    // Clock
    root.querySelector('#battle-clock').textContent = formatClockShort(156 + bt);
    const modePill = root.querySelector('#battle-mode-pill');
    if (this.app.state.exportMode) {
      modePill.textContent = '◆ 演示录像 · 火山岛 熔岩竞技场';
    } else if (!this.autoPlaying) {
      modePill.textContent = '❚❚ 已暂停演练 · 按 P 继续';
    } else {
      modePill.textContent = '● 自动演练中 · 按 1–4 / Q 随时接管';
    }

    // Screen edge aura
    const aura = root.querySelector('#battle-edge-aura');
    aura.className = 'battle-edge-aura';
    if (snap.modeState === 'break') aura.classList.add('is-break');
    else if (snap.linkActive) aura.classList.add('is-link');
    else if (snap.modeState === 'overdrive') aura.classList.add('is-overdrive');

    // Boss HP multi-layer bar
    const hpFill = root.querySelector('#boss-hp-fill');
    const hpTrail = root.querySelector('#boss-hp-trail');
    const hpUnder = root.querySelector('#boss-hp-under');
    const layerIdx = Math.max(0, Math.min(3, snap.layersLeft - 1));
    hpFill.style.width = `${(snap.curLayerPct * 100).toFixed(1)}%`;
    hpFill.style.background = LAYER_COLORS[layerIdx];
    const trailW = Math.min(100, snap.curLayerPct * 100 + (snap.totalHpUnits > 0 ? 5.5 : 0));
    hpTrail.style.width = `${trailW.toFixed(1)}%`;
    hpUnder.style.background = snap.layersLeft > 1 ? '#291522' : '#120a0d';
    root.querySelector('#boss-layer-badge').textContent = snap.layersLeft > 0 ? `×${snap.layersLeft}` : '击破';
    root.querySelector('#boss-hp-pct').textContent = `${snap.overallHpPct.toFixed(1)}%`;

    // Boss Mode Gauge (Normal / Overdrive / Break)
    const mStateEl = root.querySelector('#boss-mode-state');
    const mFillEl = root.querySelector('#boss-mode-fill');
    const mValEl = root.querySelector('#boss-mode-val');
    mStateEl.className = 'boss-mode-state';
    mFillEl.className = 'boss-mode-fill';
    if (snap.modeState === 'overdrive') {
      mStateEl.classList.add('is-overdrive');
      mFillEl.classList.add('is-overdrive');
      mStateEl.textContent = '▲ 超载 OVERDRIVE';
      mValEl.textContent = `${Math.round(snap.modePct)}%`;
    } else if (snap.modeState === 'break') {
      mStateEl.classList.add('is-break');
      mFillEl.classList.add('is-break');
      mStateEl.textContent = '✦ 破防 BREAK!';
      mValEl.textContent = `${((snap.modePct / 100) * 8.0).toFixed(1)}s`;
    } else {
      mStateEl.textContent = '通常模式';
      mValEl.textContent = `${Math.round(snap.modePct)}%`;
    }
    mFillEl.style.width = `${snap.modePct.toFixed(1)}%`;

    // Lock-on Reticle
    const ret = root.querySelector('#lock-reticle');
    ret.classList.toggle('is-off', !this.locked || snap.activeUlt !== null);
    const outer = ret.querySelector('.lr-ring-outer');
    const inner = ret.querySelector('.lr-ring-inner');
    if (outer) outer.style.transform = `rotate(${(bt * 24).toFixed(1)}deg)`;
    if (inner) inner.style.transform = `rotate(${(-bt * 42).toFixed(1)}deg)`;
    if (outer) outer.style.transformOrigin = '124px 124px';
    if (inner) inner.style.transformOrigin = '124px 124px';

    // Link Level Dial (yields top-right slot cleanly when Chain Burst panel is displayed)
    const linkHud = root.querySelector('#link-hud');
    linkHud.classList.toggle('is-active', snap.linkActive);
    linkHud.style.opacity = snap.chainCount > 0 ? '0' : '1';
    root.querySelector('#link-title').textContent = snap.linkActive ? '连携时刻!' : '连携值';
    root.querySelector('#link-pct').innerHTML = `${Math.round(snap.linkPct)}<small>%</small>`;
    root.querySelector('#link-sub-fill').style.width = `${snap.linkPct.toFixed(1)}%`;
    root.querySelector('#link-buff-note').textContent = snap.linkActive ? '敌方减速 · 伤害 +30%' : snap.linkPct >= 95 ? '★ 连携即将触发!' : '蓄力中…';
    const arc = root.querySelector('#link-arc-circle');
    if (arc) {
      const circ = 402.12;
      arc.setAttribute('stroke-dashoffset', (circ * (1 - snap.linkPct / 100)).toFixed(2));
      arc.setAttribute('stroke', snap.linkActive ? '#ffe599' : '#35b2f0');
    }

    // Party Stack
    const partyEl = root.querySelector('#party-hud');
    const partyHtmlKey = `${party.join(',')}|${snap.linkActive}|${snap.ultBase.map((x) => Math.round(x)).join(',')}|${snap.hpRatios.map((x) => x.toFixed(2)).join(',')}`;
    if (partyEl.dataset.key !== partyHtmlKey) {
      partyEl.innerHTML = party.map((hid, idx) => {
        const h = getHero(hid);
        const el = ELEMENTS[h.element];
        const hp = Math.round(snap.hpRatios[idx] * 100);
        const ult = Math.round(snap.ultBase[idx]);
        const ready = ult >= 100;
        return `
          <div class="member-strip${idx === 0 ? ' is-player' : ''}${ready ? ' is-ult-ready' : ''}" style="--m-el:${el.color};">
            <div class="ms-top">
              <div class="ms-id">
                ${elementIcon(h.element, idx === 0 ? 20 : 16)}
                <span class="ms-name">${h.name}</span>
                <span class="ms-lv">Lv.${h.level}</span>
              </div>
              <span class="ms-status-pill${ready ? ' ready' : snap.linkActive ? ' buff' : ''}">
                ${ready ? '★ 奥义就绪' : snap.linkActive ? '连携强化' : idx === 0 ? '操作中' : 'AI 支援'}
              </span>
            </div>
            <div class="ms-bar-row">
              <span class="ms-bar-lbl">HP</span>
              <div class="ms-track"><div class="ms-fill-hp${hp < 40 ? ' low' : ''}" style="width:${hp}%;"></div></div>
              <span class="ms-val">${hp}%</span>
            </div>
            <div class="ms-bar-row">
              <span class="ms-bar-lbl">奥义</span>
              <div class="ms-track"><div class="ms-fill-ult${ready ? ' full' : ''}" style="width:${ult}%;"></div></div>
              <span class="ms-val${ready ? ' ult-full' : ''}">${ready ? 'MAX!' : `${ult}%`}</span>
            </div>
          </div>
        `;
      }).join('');
      partyEl.dataset.key = partyHtmlKey;
    }

    // Active Hero 4 Equipped Skills Bar (live-synced with Formation!)
    const skGrid = root.querySelector('#battle-skill-grid');
    const elColor = ELEMENTS[playerHero.element].soft;
    const skData = playerLoadout.skills.map((sid, i) => {
      const sk = getSkill(playerHero.id, sid);
      // Choreographed cooldown pulses during battle
      const cycle = (bt + i * 2.4) % 9.0;
      let cd = this.manualCooldowns[i];
      if (!this.app.state.exportMode && cd > 0) {
        // user manual cooldown
      } else if (bt > 4.2 && bt < 20.0 && cycle > 6.2) {
        cd = (9.0 - cycle) * 1.6;
      } else if (bt > 31.0 && i === 1 && bt < 32.6) {
        cd = 32.6 - bt;
      }
      const readyFlash = bt > 4.2 && cycle >= 0 && cycle < 0.7;
      return { sk, cd, readyFlash };
    });
    const skKey = `${playerLoadout.skills.join(',')}|${skData.map((d) => `${d.cd.toFixed(1)}-${d.readyFlash}`).join(',')}`;
    if (skGrid.dataset.key !== skKey) {
      skGrid.innerHTML = skData.map((d, i) => {
        const onCd = d.cd > 0.05;
        return `
          <button type="button" class="bs-slot${onCd ? ' is-cooldown' : ''}${d.readyFlash ? ' is-ready-flash' : ''}" data-slot-idx="${i}" data-tour-id="bs-${i}">
            <kbd class="keycap bs-key">${i + 1}</kbd>
            <div class="bs-icon">${skillIcon(d.sk.icon, 36, onCd ? '#8da1bc' : elColor)}</div>
            <div class="bs-name">${d.sk.name}</div>
            <div class="bs-cd-veil">${d.cd.toFixed(1)}</div>
          </button>
        `;
      }).join('');
      skGrid.dataset.key = skKey;
    }

    const ultBtn = root.querySelector('#btn-ult-trigger');
    const pUlt = Math.round(snap.ultBase[0]);
    ultBtn.classList.toggle('is-ready', pUlt >= 100);
    root.querySelector('#ult-trigger-pct').textContent = pUlt >= 100 ? 'READY' : `${pUlt}%`;

    // Floating Damage Numbers
    const dmgLayer = root.querySelector('#damage-layer');
    const activePopups = [];
    for (const ev of SCRIPT_DAMAGE_EVENTS) {
      const age = bt - ev.t;
      if (age >= 0 && age < 1.25) activePopups.push({ ...ev, age, dur: 1.25 });
    }
    for (const ev of this.manualPopups) {
      const age = bt - ev.bornAt;
      if (age >= 0 && age < 1.2) activePopups.push({ ...ev, age, dur: 1.2 });
    }
    dmgLayer.innerHTML = activePopups.map((p) => {
      const pr = p.age / p.dur;
      const lift = pr * 74;
      const scale = pr < 0.14 ? 0.55 + (pr / 0.14) * 0.72 : pr < 0.3 ? 1.27 - ((pr - 0.14) / 0.16) * 0.27 : 1.0;
      const op = pr > 0.7 ? (1 - pr) / 0.3 : 1;
      return `<div class="dmg-num dmg-${p.kind}" style="left:${p.x}px;top:${(p.y - lift).toFixed(1)}px;opacity:${op.toFixed(2)};transform:translate(-50%,-50%) scale(${scale.toFixed(2)});">${formatNum(p.val)}</div>`;
    }).join('');

    // Letterbox bars during Boss Intro or Ultimate Chain Burst
    const lbHeight = (snap.banner?.type === 'boss')
      ? Math.round(Math.sin(Math.min(1, snap.banner.p) * Math.PI) * 86)
      : snap.activeUlt
        ? Math.round((snap.activeUlt.isFinisher ? 92 : 64) * Math.min(1, Math.sin(Math.min(1, snap.activeUlt.p) * Math.PI) * 2.2))
        : 0;
    root.querySelector('#cine-lb-top').style.height = `${lbHeight}px`;
    root.querySelector('#cine-lb-bot').style.height = `${lbHeight}px`;

    // Cinematic Banners
    const bossBan = root.querySelector('#cine-boss-intro');
    const alertBan = root.querySelector('#cine-alert-banner');
    if (snap.banner?.type === 'boss') {
      const op = Math.min(1, Math.sin(Math.min(1, snap.banner.p) * Math.PI) * 2.1);
      bossBan.style.opacity = op.toFixed(3);
      bossBan.style.transform = `translateY(-50%) scale(${(0.94 + Math.min(1, snap.banner.p * 2) * 0.06).toFixed(3)})`;
      alertBan.style.opacity = '0';
    } else if (snap.banner?.type === 'alert') {
      const op = Math.min(1, Math.sin(Math.min(1, snap.banner.p) * Math.PI) * 2.4);
      alertBan.className = `cine-banner cine-alert-banner ${snap.banner.cls}`;
      root.querySelector('#cab-title').textContent = snap.banner.title;
      root.querySelector('#cab-sub').textContent = snap.banner.sub;
      alertBan.style.opacity = op.toFixed(3);
      bossBan.style.opacity = '0';
    } else {
      bossBan.style.opacity = '0';
      alertBan.style.opacity = '0';
    }

    // Ultimate Cut-In & Full Chain Finisher
    const cutin = root.querySelector('#ult-cutin');
    if (snap.activeUlt) {
      const u = snap.activeUlt;
      const el = ELEMENTS[u.hero.element];
      const slideIn = u.p < 0.16 ? (1 - u.p / 0.16) * -180 : u.p > 0.84 ? ((u.p - 0.84) / 0.16) * 220 : 0;
      const op = u.p < 0.1 ? u.p / 0.1 : u.p > 0.88 ? (1 - u.p) / 0.12 : 1;
      cutin.style.setProperty('--ult-c', el.color);
      cutin.style.setProperty('--ult-bg', el.bg);
      cutin.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
      cutin.style.transform = `skewX(-12deg) translateX(${slideIn.toFixed(1)}px)`;
      const cKey = `${u.hero.id}|${u.isFinisher}|${u.tag}`;
      if (cutin.dataset.key !== cKey) {
        root.querySelector('#ult-cutin-crest').innerHTML = heroCrestSvg(u.hero, 'ult-crest');
        root.querySelector('#ult-cutin-caster').textContent = u.isFinisher ? '四人全员连锁' : u.hero.name;
        root.querySelector('#ult-cutin-el').innerHTML = elementBadge(u.hero.element, `${el.name}属性`);
        root.querySelector('#ult-cutin-chain-tag').textContent = u.tag;
        root.querySelector('#ult-cutin-name').textContent = u.isFinisher ? u.hero.chainFinisher : u.hero.ultName;
        root.querySelector('#ult-cutin-sub').textContent = u.isFinisher ? u.hero.chainSub : u.hero.ultSub;
        cutin.dataset.key = cKey;
      }
    } else {
      cutin.style.opacity = '0';
    }

    // Chain Burst Counter HUD
    const chainHud = root.querySelector('#chain-hud');
    if (snap.chainCount > 0) {
      chainHud.style.opacity = '1';
      root.querySelector('#chain-kicker').textContent = snap.chainCount === 4 && bt >= 27.5 ? '全员连锁!' : '连锁奥义';
      root.querySelector('#chain-count').textContent = `×${snap.chainCount}`;
      root.querySelector('#chain-total-val').textContent = formatNum(snap.chainTotalDmg);
      root.querySelector('#chain-nodes').innerHTML = party.map((hid, idx) => {
        const h = getHero(hid);
        const el = ELEMENTS[h.element];
        const linked = idx < snap.chainCount;
        return `<div class="chain-node${linked ? ' is-linked' : ''}" style="--node-c:${el.color};--node-bg:${el.bg};">${h.name}</div>`;
      }).join('');
    } else {
      chainHud.style.opacity = '0';
    }
  }
}
