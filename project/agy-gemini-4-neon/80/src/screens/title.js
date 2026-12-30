/* ==========================================================================
   Screen 1: Title Screen (标题画面)
   ========================================================================== */

import { titleEmblemSvg } from '../icons.js';
import { audio } from '../audio.js';

function easeOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

export class TitleScreen {
  constructor(app) {
    this.app = app;
    this.root = null;
    this.elapsed = 0;
    this.phase = 'press-any'; // 'press-any' | 'menu'
    this.menuOpenAt = 0;
    this.selectedIdx = 0;
    this.settingsOpen = false;
    this.menuItems = [
      { id: 'continue', cn: '继续游戏', en: 'CONTINUE EXPEDITION' },
      { id: 'new',      cn: '新游戏',   en: 'NEW VOYAGE' },
      { id: 'settings', cn: '设置',     en: 'SYSTEM SETTINGS' },
    ];
  }

  mount(container, opts = {}) {
    this.elapsed = 0;
    this.phase = opts.openMenu ? 'menu' : 'press-any';
    this.menuOpenAt = 0;
    this.selectedIdx = 0;
    this.settingsOpen = false;

    const el = document.createElement('section');
    el.className = 'screen title-screen';
    el.innerHTML = `
      <div class="title-logo-wrap" id="title-logo-wrap">
        ${titleEmblemSvg()}
        <div class="title-cn-wrap">
          <div class="title-cn">浮空群岛传说</div>
        </div>
        <div class="title-divider">
          <span class="title-divider-line"></span>
          <span class="title-en">Legend of the Floating Isles</span>
          <span class="title-divider-line right"></span>
        </div>
        <div class="title-tagline">乘风破云 · 晨星号空行者编年史</div>
      </div>

      <div class="title-press-any" id="title-press-any" role="button" tabindex="0">
        <div class="press-any-ribbon">
          <span class="press-diamond"></span>
          <span class="press-any-text">按任意键开始</span>
          <span class="press-diamond"></span>
        </div>
        <div class="press-any-sub">PRESS ANY KEY OR CLICK TO EMBARK</div>
      </div>

      <div class="title-menu-wrap" id="title-menu-wrap" style="display:none;">
        ${this.menuItems
          .map(
            (m, i) => `
          <button class="title-menu-item ${i === 0 ? 'selected' : ''}" data-menu-idx="${i}" data-menu-id="${m.id}">
            <span class="menu-pointer"></span>
            <span class="menu-cn">${m.cn}</span>
            <span class="menu-en">${m.en}</span>
          </button>`
          )
          .join('')}
        <div class="title-save-ribbon" id="title-save-ribbon">
          <span>存档记录</span>
          <strong>晨星号 · 第四章 熔炉之巅</strong>
          <span>艾琳 Lv.58</span>
          <span>游玩时间 38:24</span>
        </div>
      </div>

      <div id="title-settings-host"></div>

      <div class="title-corner-meta">AIRSHIP MORNING STAR · SKY-YEAR 742 · VER 1.0</div>
      <div class="title-corner-right">© SKYFARER CHRONICLES STUDIO · PC EDITION</div>
    `;

    container.appendChild(el);
    this.root = el;

    // Interactions
    const pressBtn = el.querySelector('#title-press-any');
    pressBtn.addEventListener('click', () => this.openMenu());

    el.querySelectorAll('.title-menu-item').forEach((btn) => {
      const idx = Number(btn.dataset.menuIdx);
      btn.addEventListener('mouseenter', () => {
        if (this.selectedIdx !== idx) {
          this.selectedIdx = idx;
          audio.playHover();
          this._syncMenuSelection();
        }
      });
      btn.addEventListener('click', () => {
        this.selectedIdx = idx;
        this._syncMenuSelection();
        this.confirmSelection();
      });
    });

    this._syncVisibility();
    this.update(0, 0);
  }

  unmount() {
    this.root = null;
  }

  openMenu() {
    if (this.phase === 'menu') return;
    this.phase = 'menu';
    this.menuOpenAt = this.elapsed;
    audio.playClick();
    this._syncVisibility();
    this._syncMenuSelection();
  }

  setSelectedIndex(idx) {
    this.selectedIdx = ((idx % this.menuItems.length) + this.menuItems.length) % this.menuItems.length;
    this._syncMenuSelection();
  }

  confirmSelection() {
    const item = this.menuItems[this.selectedIdx];
    if (!item) return;
    audio.playClick();
    if (item.id === 'continue' || item.id === 'new') {
      this.app.navigate('story', { fromNewGame: item.id === 'new' });
    } else if (item.id === 'settings') {
      this.toggleSettings(true);
    }
  }

  toggleSettings(open) {
    this.settingsOpen = open;
    const host = this.root?.querySelector('#title-settings-host');
    if (!host) return;
    if (!open) {
      host.innerHTML = '';
      return;
    }
    const st = this.app.state.settings;
    host.innerHTML = `
      <div class="settings-backdrop" id="settings-backdrop">
        <div class="settings-panel">
          <div class="settings-header">
            <h2>系统设置 · SYSTEM</h2>
            <button class="btn-back" id="settings-close-btn"><span class="keycap">ESC</span>关闭</button>
          </div>
          <div class="settings-row">
            <div><label>界面音效 (UI AUDIO)</label><span class="setting-sub">切换按钮悬停、确认与战斗演出合成音效</span></div>
            <div class="setting-pills">
              <button class="setting-pill ${st.audio ? 'active' : ''}" data-set="audio" data-val="on">开启</button>
              <button class="setting-pill ${!st.audio ? 'active' : ''}" data-set="audio" data-val="off">静音</button>
            </div>
          </div>
          <div class="settings-row">
            <div><label>剧情文字流速 (TEXT SPEED)</label><span class="setting-sub">控制剧情对话框逐字显示节奏</span></div>
            <div class="setting-pills">
              <button class="setting-pill ${st.textSpeed === 'standard' ? 'active' : ''}" data-set="textSpeed" data-val="standard">标准</button>
              <button class="setting-pill ${st.textSpeed === 'fast' ? 'active' : ''}" data-set="textSpeed" data-val="fast">高速</button>
            </div>
          </div>
          <div class="settings-row">
            <div><label>伤害数字缩放 (DAMAGE POP)</label><span class="setting-sub">战斗中普通/暴击/弱点数字视觉大小</span></div>
            <div class="setting-pills">
              <button class="setting-pill ${st.dmgScale === 'normal' ? 'active' : ''}" data-set="dmgScale" data-val="normal">标准</button>
              <button class="setting-pill ${st.dmgScale === 'large' ? 'active' : ''}" data-set="dmgScale" data-val="large">醒目</button>
            </div>
          </div>
          <div class="settings-row" style="border-bottom:none; padding-top:18px;">
            <div><label>操作键位参考</label><span class="setting-sub">方向键 / WASD 选择 · Enter 确认 · ESC 返回 · 战斗中 1~4 技能 / Q 奥义 / Space 普攻</span></div>
          </div>
        </div>
      </div>
    `;

    host.querySelector('#settings-close-btn').addEventListener('click', () => {
      audio.playBack();
      this.toggleSettings(false);
    });
    host.querySelector('#settings-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'settings-backdrop') {
        audio.playBack();
        this.toggleSettings(false);
      }
    });
    host.querySelectorAll('.setting-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.set;
        const val = btn.dataset.val;
        if (key === 'audio') {
          st.audio = val === 'on';
          audio.enabled = st.audio;
          this.app.syncQuickNav();
        } else {
          st[key] = val;
        }
        audio.playClick();
        this.toggleSettings(true);
      });
    });
  }

  _syncVisibility() {
    if (!this.root) return;
    const pressEl = this.root.querySelector('#title-press-any');
    const menuEl = this.root.querySelector('#title-menu-wrap');
    if (this.phase === 'press-any') {
      pressEl.style.display = 'flex';
      menuEl.style.display = 'none';
    } else {
      pressEl.style.display = 'none';
      menuEl.style.display = 'flex';
    }
  }

  _syncMenuSelection() {
    if (!this.root) return;
    this.root.querySelectorAll('.title-menu-item').forEach((btn) => {
      const idx = Number(btn.dataset.menuIdx);
      btn.classList.toggle('selected', idx === this.selectedIdx);
    });
    const saveRibbon = this.root.querySelector('#title-save-ribbon');
    if (saveRibbon) {
      saveRibbon.style.opacity = this.selectedIdx === 0 ? '1' : '0.32';
    }
  }

  onKeyDown(e) {
    if (this.settingsOpen) {
      if (e.key === 'Escape') {
        audio.playBack();
        this.toggleSettings(false);
      }
      return;
    }
    if (this.phase === 'press-any') {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      e.preventDefault();
      this.openMenu();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      audio.playHover();
      this.setSelectedIndex(this.selectedIdx - 1);
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      audio.playHover();
      this.setSelectedIndex(this.selectedIdx + 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.confirmSelection();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      audio.playBack();
      this.phase = 'press-any';
      this._syncVisibility();
    }
  }

  update(dt, _simTime) {
    this.elapsed += dt;
    if (!this.root) return;

    // Deterministic logo entrance + gentle elevation when menu opens
    const intro = easeOutCubic(this.elapsed / 1.45);
    const menuShift = this.phase === 'menu' ? easeOutCubic((this.elapsed - this.menuOpenAt) / 0.55) : 0;
    const logoWrap = this.root.querySelector('#title-logo-wrap');
    const yOffset = (1 - intro) * 34 - menuShift * 102;
    const scale = 0.92 + intro * 0.08 - menuShift * 0.06;
    logoWrap.style.opacity = String(Math.min(1, intro * 1.15));
    logoWrap.style.transform = `translateX(-50%) translateY(${yOffset.toFixed(1)}px) scale(${scale.toFixed(4)})`;

    if (this.phase === 'press-any') {
      const pressEl = this.root.querySelector('#title-press-any');
      const promptAppear = easeOutCubic((this.elapsed - 0.85) / 0.7);
      const pulse = 0.68 + 0.32 * Math.sin(this.elapsed * 3.1);
      pressEl.style.opacity = (promptAppear * pulse).toFixed(3);
    } else {
      const mElapsed = this.elapsed - this.menuOpenAt;
      const items = this.root.querySelectorAll('.title-menu-item');
      items.forEach((btn, idx) => {
        const p = easeOutCubic((mElapsed - idx * 0.09) / 0.38);
        btn.style.opacity = p.toFixed(3);
        const slide = (1 - p) * 28;
        const selectedOffset = idx === this.selectedIdx ? 8 : 0;
        btn.style.transform = `translateX(${(selectedOffset + slide).toFixed(1)}px)`;
      });
      const saveRibbon = this.root.querySelector('#title-save-ribbon');
      if (saveRibbon) {
        const p = easeOutCubic((mElapsed - 0.28) / 0.35);
        saveRibbon.style.opacity = (p * (this.selectedIdx === 0 ? 1 : 0.35)).toFixed(3);
      }
    }
  }
}
