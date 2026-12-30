// 4.1 标题画面 (Title Screen): Game Logo, Press Any Key, Main Menu (继续游戏 / 新游戏 / 设置), Settings Overlay

import { svgLogoCrest } from '../ui/icons.js';
import { sfx } from '../audio/soundEngine.js';

export class TitleScreen {
  constructor(rootEl, app) {
    this.root = rootEl;
    this.app = app;
    this.mountedKey = '';
  }

  render(state, sceneTime) {
    const key = `${state.titleMenuOpen}|${state.titleSelectedIdx}|${state.settingsOpen}|${state.sfxEnabled}|${Math.round(state.sfxVolume * 100)}|${state.battleAutoPlay}`;
    if (this.mountedKey !== key) {
      this.mountedKey = key;
      this.buildDom(state);
    }

    // Continuous deterministic entrance animation (0s -> 2.2s)
    const crestEl = this.root.querySelector('.title-hero-lockup');
    if (crestEl) {
      const p = Math.max(0, Math.min(1, sceneTime / 1.6));
      const ease = 1 - Math.pow(1 - p, 3);
      crestEl.style.opacity = String(0.12 + 0.88 * ease);
      crestEl.style.transform = `translateY(${(1 - ease) * -26}px) scale(${0.94 + 0.06 * ease})`;
    }

    const pressEl = this.root.querySelector('.title-press-prompt');
    if (pressEl) {
      const pulse = 0.58 + 0.42 * Math.sin(sceneTime * 3.1);
      pressEl.style.opacity = String(pulse);
    }
  }

  buildDom(state) {
    const menuItems = [
      { id: 'continue', label: '继续游戏', en: 'CONTINUE VOYAGE', tourId: 'title-continue' },
      { id: 'newgame', label: '新游戏', en: 'NEW CHRONICLE', tourId: 'title-newgame' },
      { id: 'settings', label: '设置', en: 'ASTROLABE CONFIG', tourId: 'title-settings' },
    ];

    this.root.innerHTML = `
      <div class="screen-inner title-screen">
        <div class="title-top-meta">
          <span class="astrolabe-tag">MORNING STAR EXPEDITION · VER 1.04</span>
          <span class="astrolabe-coords">ALTITUDE 14,800M · CLOUD SEA SECTOR VII</span>
        </div>

        <div class="title-hero-lockup">
          <div class="title-crest-wrap">
            ${svgLogoCrest(168)}
          </div>
          <div class="title-banner-ornament">
            <span class="orn-line"></span>
            <span class="orn-diamond">◆</span>
            <span class="orn-caption">SKYFARING ACTION RPG</span>
            <span class="orn-diamond">◆</span>
            <span class="orn-line"></span>
          </div>
          <h1 class="game-logo-cn" data-text="浮空群岛传说">浮空群岛传说</h1>
          <div class="game-logo-en">LEGEND OF THE FLOATING ISLES</div>
        </div>

        <div class="title-interaction-zone">
          ${
            !state.titleMenuOpen
              ? `
                <button class="title-press-prompt" data-tour-id="title-press-start" type="button">
                  <span class="wing-orn left"></span>
                  <span class="press-main">按任意键开始</span>
                  <span class="press-sub">PRESS ANY KEY OR CLICK</span>
                  <span class="wing-orn right"></span>
                </button>
              `
              : `
                <div class="title-main-menu" role="menu">
                  ${menuItems
                    .map(
                      (item, idx) => `
                        <button
                          type="button"
                          class="title-menu-btn ${state.titleSelectedIdx === idx ? 'is-selected' : ''}"
                          data-menu-id="${item.id}"
                          data-menu-idx="${idx}"
                          data-tour-id="${item.tourId}"
                        >
                          <span class="menu-pointer">◆</span>
                          <span class="menu-label-group">
                            <span class="menu-cn">${item.label}</span>
                            <span class="menu-en">${item.en}</span>
                          </span>
                          <span class="menu-tail-glyph">▸</span>
                        </button>
                      `
                    )
                    .join('')}
                </div>
              `
          }
        </div>

        <div class="title-footer-bar">
          <span>[↑/↓] 选择项 &nbsp; [Enter / 点击] 确认</span>
          <span>飞空艇「晨星号」航海日志 · 空行者公会认证</span>
        </div>

        ${state.settingsOpen ? this.renderSettingsModal(state) : ''}
      </div>
    `;

    const pressBtn = this.root.querySelector('.title-press-prompt');
    if (pressBtn) {
      pressBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.confirm();
        this.app.openTitleMenu();
      });
    }

    this.root.querySelectorAll('.title-menu-btn').forEach((btn) => {
      const idx = Number(btn.dataset.menuIdx);
      const id = btn.dataset.menuId;
      btn.addEventListener('mouseenter', () => {
        if (this.app.state.titleSelectedIdx !== idx) {
          sfx.hover();
          this.app.state.titleSelectedIdx = idx;
          this.mountedKey = '';
          this.render(this.app.state, this.app.sceneTime);
        }
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.triggerTitleAction(id);
      });
    });

    if (state.settingsOpen) {
      const closeBtn = this.root.querySelector('[data-action="close-settings"]');
      if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          sfx.back();
          this.app.state.settingsOpen = false;
          this.mountedKey = '';
          this.render(this.app.state, this.app.sceneTime);
        });
      }
      const toggleSfx = this.root.querySelector('[data-action="toggle-sfx"]');
      if (toggleSfx) {
        toggleSfx.addEventListener('click', (e) => {
          e.stopPropagation();
          this.app.state.sfxEnabled = !this.app.state.sfxEnabled;
          sfx.setEnabled(this.app.state.sfxEnabled);
          sfx.select();
          this.mountedKey = '';
          this.render(this.app.state, this.app.sceneTime);
        });
      }
      const toggleAuto = this.root.querySelector('[data-action="toggle-battle-auto"]');
      if (toggleAuto) {
        toggleAuto.addEventListener('click', (e) => {
          e.stopPropagation();
          this.app.state.battleAutoPlay = !this.app.state.battleAutoPlay;
          sfx.select();
          this.mountedKey = '';
          this.render(this.app.state, this.app.sceneTime);
        });
      }
      this.root.querySelectorAll('[data-vol]').forEach((vBtn) => {
        vBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const v = Number(vBtn.dataset.vol);
          this.app.state.sfxVolume = v;
          sfx.setVolume(v);
          sfx.select();
          this.mountedKey = '';
          this.render(this.app.state, this.app.sceneTime);
        });
      });
    }
  }

  renderSettingsModal(state) {
    const vols = [0.2, 0.4, 0.7, 1.0];
    return `
      <div class="game-overlay-backdrop">
        <div class="astrolabe-modal settings-modal">
          <div class="modal-header">
            <span class="modal-kicker">ASTROLABE SYSTEM</span>
            <h2>星盘环境设置</h2>
          </div>
          <div class="settings-rows">
            <div class="setting-row">
              <div class="setting-name">界面与战斗音效<span>PROCEDURAL AUDIO</span></div>
              <button type="button" class="tactical-switch ${state.sfxEnabled ? 'is-on' : ''}" data-action="toggle-sfx">
                ${state.sfxEnabled ? '开启 ON' : '静音 OFF'}
              </button>
            </div>
            <div class="setting-row">
              <div class="setting-name">音效强度档位<span>MASTER GAIN</span></div>
              <div class="vol-pip-group">
                ${vols
                  .map(
                    (v) => `
                    <button type="button" class="vol-pip ${Math.abs(state.sfxVolume - v) < 0.08 ? 'is-active' : ''}" data-vol="${v}">
                      ${Math.round(v * 100)}%
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </div>
            <div class="setting-row">
              <div class="setting-name">战斗自动演出推进<span>AUTO COMBAT CHOREOGRAPHY</span></div>
              <button type="button" class="tactical-switch ${state.battleAutoPlay ? 'is-on' : ''}" data-action="toggle-battle-auto">
                ${state.battleAutoPlay ? '开启 ON' : '手动 MANUAL'}
              </button>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="ceremonial-btn primary" data-action="close-settings">
              <span>确认并返回 [Esc]</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }
}
