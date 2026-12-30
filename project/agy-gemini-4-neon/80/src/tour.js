/* ==========================================================================
   Deterministic 93-Second Built-In Tour Choreography & Virtual Cursor Engine
   Powers both interactive "▶ 演示" preview and `window.videoExport` ('tour')
   ========================================================================== */

export const TOUR_DURATION = 93.0; // ~1.5 minutes (Battle occupies 36s = 38.7%)

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function easeInOutCubic(x) {
  const c = clamp(x, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export class TourController {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.time = 0;
    this.firedIdx = 0;
    this.cursorEl = document.getElementById('tour-cursor');
    this.ringEl = this.cursorEl?.querySelector('.tour-cursor-ring');
    this.hudEl = document.getElementById('tour-hud');
    this.hudTimeEl = document.getElementById('tour-hud-time');
    this.hudLabelEl = document.getElementById('tour-hud-label');

    this.cursorX = 960;
    this.cursorY = 660;
    this.fromX = 960;
    this.fromY = 660;
    this.toX = 960;
    this.toY = 660;
    this.moveStart = 0;
    this.moveDur = 0.6;
    this.targetSelector = null;
    this.clickRippleAge = 99;
    this.hoverEl = null;

    this.timeline = this._buildTimeline();
  }

  _buildTimeline() {
    const app = this.app;
    return [
      // --- 1. TITLE SCREEN (0.0s - 8.5s) ---
      { t: 0.0,  label: '01 标题画面 · 标志入场', fn: () => { app.navigateImmediate('title', { openMenu: false }); this._aimAt(960, 760, 0.01); } },
      { t: 2.2,  fn: () => this._glideTo('#title-press-any', 0.85, 960, 760) },
      { t: 3.2,  fn: () => { this._clickFx(); app.activeScreen?.openMenu?.(); } },
      { t: 4.5,  fn: () => this._glideTo('[data-menu-id="new"]', 0.65, 960, 675) },
      { t: 5.2,  fn: () => app.activeScreen?.setSelectedIndex?.(1) },
      { t: 5.9,  fn: () => this._glideTo('[data-menu-id="continue"]', 0.6, 960, 595) },
      { t: 6.5,  fn: () => app.activeScreen?.setSelectedIndex?.(0) },
      { t: 7.6,  fn: () => { this._clickFx(); app.navigate('story'); } },

      // --- 2. STORY DIALOGUE, LORE GLOSSARY & CHAPTER CARD (8.5s - 20.5s) ---
      { t: 8.6,  label: '02 剧情画面 · 对话与世界观词条', fn: () => this._glideTo('#dialogue-box', 0.8, 720, 880) },
      { t: 10.6, fn: () => this._glideTo('[data-lore="天渊兽"]', 0.75, 620, 875) },
      { t: 11.5, fn: () => { this._clickFx(); app.activeScreen?.openGlossary?.('天渊兽', false); } },
      { t: 13.7, fn: () => this._glideTo('#glossary-close-btn', 0.55, 1140, 575) },
      { t: 14.3, fn: () => { this._clickFx(); app.activeScreen?.closeGlossary?.(); } },
      { t: 14.7, fn: () => this._glideTo('#dialogue-box', 0.35, 1180, 920) },
      { t: 15.1, fn: () => { this._clickFx(); app.activeScreen?.advance?.(); } },
      { t: 16.5, fn: () => { this._clickFx(); app.activeScreen?.advance?.(); app.activeScreen?.advance?.(); } },
      { t: 17.0, label: '02 剧情画面 · 章节标题卡', fn: () => { this._clickFx(); app.activeScreen?.showChapterCard?.(); } },
      { t: 20.2, fn: () => app.navigate('quest', { difficulty: 'normal' }) },

      // --- 3. QUEST COUNTER (20.5s - 30.5s) ---
      { t: 21.4, label: '03 任务柜台 · 切换难度与详情', fn: () => this._glideTo('[data-diff="extreme"]', 0.85, 690, 152) },
      { t: 22.5, fn: () => { this._clickFx(); app.activeScreen?.selectDifficulty?.('extreme', true); } },
      { t: 23.6, fn: () => this._glideTo('[data-quest-id="q-caldera-roar"]', 0.8, 430, 290) },
      { t: 24.5, fn: () => { this._clickFx(); app.activeScreen?.selectQuest?.('q-caldera-roar', true); } },
      { t: 26.2, fn: () => this._glideTo('.reward-tile.rar-gold', 0.9, 1020, 745) },
      { t: 28.4, fn: () => this._glideTo('#quest-embark-btn', 0.9, 1710, 935) },
      { t: 29.5, fn: () => { this._clickFx(); app.navigate('party'); } },

      // --- 4. PARTY FORMATION & CHARACTER GROWTH (30.5s - 45.5s) ---
      { t: 31.2, label: '04 编队养成 · 更换队员与属性预览', fn: () => this._glideTo('[data-action="swap"][data-slot="1"]', 0.8, 695, 750) },
      { t: 32.1, fn: () => { this._clickFx(); app.activeScreen?.openSwapModal?.(1); } },
      { t: 32.9, fn: () => this._glideTo('[data-pick-char="rin"]', 0.75, 960, 620) },
      { t: 33.7, fn: () => { this._clickFx(); app.activeScreen?.swapCharacter?.('rin', true); } },
      // Swap Roke back so the canonical 4-member demo squad enters battle!
      { t: 34.4, fn: () => this._glideTo('[data-action="swap"][data-slot="1"]', 0.5, 695, 750) },
      { t: 34.9, fn: () => { this._clickFx(); app.activeScreen?.openSwapModal?.(1); } },
      { t: 35.3, fn: () => this._glideTo('[data-pick-char="roke"]', 0.45, 960, 440) },
      { t: 35.8, fn: () => { this._clickFx(); app.activeScreen?.swapCharacter?.('roke', true); } },
      // Open Aylin's Character Growth detail
      { t: 36.2, fn: () => this._glideTo('[data-action="growth"][data-char="aylin"]', 0.55, 360, 750) },
      { t: 36.8, fn: () => { this._clickFx(); app.activeScreen?.openGrowth?.('aylin'); } },
      // Replace Skill Slot 4 with 裂空苍刃 (hover preview -> equip)
      { t: 37.4, fn: () => this._glideTo('[data-skill-slot="3"]', 0.5, 960, 460) },
      { t: 37.9, fn: () => { this._clickFx(); app.activeScreen?.selectSkillSlot?.(3); } },
      { t: 38.4, fn: () => this._glideTo('[data-skill-opt="ay-6"]', 0.5, 830, 860) },
      { t: 38.9, fn: () => app.activeScreen?.previewSkill?.('ay-6') },
      { t: 39.7, fn: () => { this._clickFx(); app.activeScreen?.equipSkill?.('ay-6', true); } },
      // Replace Sigil Slot 5 with 浑身Ⅴ+ (live ATK/Power & Stacked Trait preview -> equip!)
      { t: 40.2, fn: () => this._glideTo('[data-sigil-slot="4"]', 0.5, 1775, 315) },
      { t: 40.7, fn: () => { this._clickFx(); app.activeScreen?.selectSigilSlot?.(4); } },
      { t: 41.2, fn: () => this._glideTo('[data-sigil-opt="sig-stamina-5"]', 0.5, 1520, 680) },
      { t: 41.7, fn: () => app.activeScreen?.previewSigil?.('sig-stamina-5') },
      { t: 43.0, fn: () => { this._clickFx(); app.activeScreen?.equipSigil?.('sig-stamina-5', true); } },
      // Click Sortie to enter Battle!
      { t: 43.7, fn: () => this._glideTo('#growth-sortie-btn', 0.7, 1775, 145) },
      { t: 44.6, fn: () => { this._clickFx(); app.navigate('battle'); } },

      // --- 5. BATTLE + OUGI & 4-CHAIN FULL BURST (45.5s - 81.5s, ~39% of tour) ---
      { t: 45.6, label: '05 战斗画面 · 首领登场与交战', fn: () => this._aimAt(1350, 960, 0.4) },
      { t: 48.4, fn: () => this._glideTo('#bskill-btn-0', 0.55, 1280, 975) },
      { t: 49.0, fn: () => this._clickFx() },
      { t: 50.9, fn: () => this._glideTo('#bskill-btn-1', 0.55, 1406, 975) },
      { t: 51.5, fn: () => this._clickFx() },
      { t: 54.2, fn: () => this._glideTo('#bskill-btn-3', 0.55, 1658, 975) },
      { t: 54.8, fn: () => this._clickFx() },
      { t: 56.0, label: '05 战斗画面 · 连携时刻与首领超载', fn: () => this._glideTo('#link-gauge-widget', 0.8, 1778, 744) },
      { t: 57.1, fn: () => this._glideTo('#bskill-btn-0', 0.5, 1280, 975) },
      { t: 57.7, fn: () => this._clickFx() },
      { t: 64.4, label: '06 连锁奥义 · 全员风属性终结与破防', fn: () => this._glideTo('#battle-ougi-btn', 0.85, 1810, 945) },
      { t: 65.45, fn: () => this._clickFx() },
      { t: 76.8, label: '05 战斗画面 · 首领破防与讨伐完成', fn: () => this._glideTo('#bskill-btn-0', 0.6, 1280, 975) },
      { t: 77.3, fn: () => this._clickFx() },
      { t: 81.1, fn: () => app.navigate('results') },

      // --- 6. RESULTS SCREEN (81.5s - 93.0s) ---
      { t: 82.0, label: '07 结算画面 · S+评价、MVP与金宝箱', fn: () => this._glideTo('#rank-medallion', 0.9, 265, 440) },
      { t: 85.2, fn: () => this._glideTo('#chest-ped-0', 0.9, 1340, 345) },
      { t: 87.2, fn: () => this._glideTo('#chest-ped-1', 0.7, 1516, 345) },
      { t: 88.6, fn: () => this._glideTo('#chest-ped-2', 0.7, 1692, 345) },
      { t: 91.2, fn: () => this._glideTo('#results-return-btn', 0.8, 1740, 1020) },
    ];
  }

  start() {
    this.active = true;
    this.time = 0;
    this.firedIdx = 0;
    this.clickRippleAge = 99;
    this._clearHover();
    this.app.resetGameState();
    document.body.classList.add('tour-playing');
    this.cursorEl?.classList.add('visible');
    if (!this.app.isExportMode()) {
      this.hudEl?.classList.add('active');
    }
    this.app.syncQuickNav();
    this.step(0);
  }

  stop() {
    this.active = false;
    this._clearHover();
    document.body.classList.remove('tour-playing');
    this.cursorEl?.classList.remove('visible');
    this.hudEl?.classList.remove('active');
    this.app.syncQuickNav();
  }

  _clearHover() {
    if (this.hoverEl) {
      this.hoverEl.classList.remove('is-hover');
      this.hoverEl = null;
    }
  }

  _getLogicalCenter(selector, fallbackX, fallbackY) {
    const el = selector ? document.querySelector(selector) : null;
    if (!el) return { x: fallbackX, y: fallbackY, el: null };
    const stage = document.getElementById('stage');
    const sRect = stage.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    if (sRect.width <= 0 || rect.width <= 0) return { x: fallbackX, y: fallbackY, el };
    const scaleX = 1920 / sRect.width;
    const scaleY = 1080 / sRect.height;
    return {
      x: (rect.left + rect.width * 0.5 - sRect.left) * scaleX,
      y: (rect.top + rect.height * 0.5 - sRect.top) * scaleY,
      el,
    };
  }

  _aimAt(x, y, dur = 0.01) {
    this.fromX = this.cursorX;
    this.fromY = this.cursorY;
    this.toX = x;
    this.toY = y;
    this.moveStart = this.time;
    this.moveDur = Math.max(0.01, dur);
    this.targetSelector = null;
    this._clearHover();
  }

  _glideTo(selector, dur, fallbackX, fallbackY) {
    const pos = this._getLogicalCenter(selector, fallbackX, fallbackY);
    this.fromX = this.cursorX;
    this.fromY = this.cursorY;
    this.toX = pos.x;
    this.toY = pos.y;
    this.moveStart = this.time;
    this.moveDur = Math.max(0.05, dur);
    this.targetSelector = selector;
    this._clearHover();
  }

  _clickFx() {
    this.clickRippleAge = 0;
  }

  step(dt) {
    if (!this.active) return;
    this.time += dt;
    this.clickRippleAge += dt;

    while (this.firedIdx < this.timeline.length && this.time >= this.timeline[this.firedIdx].t) {
      const item = this.timeline[this.firedIdx++];
      if (item.label && this.hudLabelEl) {
        this.hudLabelEl.textContent = item.label;
      }
      item.fn();
    }

    // Interpolate virtual cursor smoothly
    const mp = easeInOutCubic((this.time - this.moveStart) / this.moveDur);
    this.cursorX = this.fromX + (this.toX - this.fromX) * mp;
    this.cursorY = this.fromY + (this.toY - this.fromY) * mp;

    // Apply visual hover highlight when cursor reaches target
    if (mp >= 0.85 && this.targetSelector) {
      const el = document.querySelector(this.targetSelector);
      if (el && el !== this.hoverEl) {
        this._clearHover();
        this.hoverEl = el;
        el.classList.add('is-hover');
      }
    }

    if (this.cursorEl) {
      const pressScale = this.clickRippleAge < 0.14 ? 0.86 : 1;
      this.cursorEl.style.left = `${this.cursorX.toFixed(1)}px`;
      this.cursorEl.style.top = `${this.cursorY.toFixed(1)}px`;
      this.cursorEl.style.transform = `translate(-4px, -4px) scale(${pressScale})`;
    }

    if (this.ringEl) {
      if (this.clickRippleAge < 0.45) {
        const rp = this.clickRippleAge / 0.45;
        this.ringEl.style.opacity = (1 - rp).toFixed(2);
        this.ringEl.style.transform = `scale(${(0.4 + rp * 1.45).toFixed(2)})`;
      } else {
        this.ringEl.style.opacity = '0';
      }
    }

    if (this.hudTimeEl) {
      const curM = Math.floor(this.time / 60);
      const curS = Math.floor(this.time % 60);
      const totM = Math.floor(TOUR_DURATION / 60);
      const totS = Math.floor(TOUR_DURATION % 60);
      this.hudTimeEl.textContent = `${String(curM).padStart(2, '0')}:${String(curS).padStart(2, '0')} / ${String(totM).padStart(2, '0')}:${String(totS).padStart(2, '0')}`;
    }

    // End interactive tour cleanly at TOUR_DURATION (during videoExport, caller controls end())
    if (!this.app.isExportMode() && this.time >= TOUR_DURATION) {
      this.stop();
    }
  }
}
