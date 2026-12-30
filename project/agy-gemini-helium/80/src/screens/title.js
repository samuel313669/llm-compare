/* 4.1 标题画面 (Title Screen) */
import { brandCrestSvg, astrolabeSvg } from '../icons.js';
import { audio } from '../audio.js';

export const TITLE_MENU_ITEMS = [
  { id: 'continue', label: '继续游戏', en: 'CONTINUE' },
  { id: 'new',      label: '新游戏',   en: 'NEW GAME' },
  { id: 'settings', label: '设置',     en: 'SETTINGS' },
];

export function renderTitleMarkup() {
  return `
    ${astrolabeSvg('title-astrolabe')}
    <div class="title-subtitle-ribbon">
      <span>晨星航路</span>
      <span>•</span>
      <span class="num">MORNINGSTAR EXPEDITION</span>
    </div>
    <div class="title-emblem-wrap" id="title-emblem-wrap">
      ${brandCrestSvg('title-crest-svg')}
      <div class="title-ornament-rule"><span class="line"></span><span class="diamond"></span><span class="line"></span></div>
      <h1 class="title-main">浮空群岛传说</h1>
      <div class="title-en">Legend of the Floating Isles</div>
    </div>
    <div class="title-action-zone">
      <button type="button" class="press-any-key" id="btn-press-start" data-tour-id="title-start">
        <span>按任意键开始</span>
      </button>
      <div class="title-menu" id="title-menu" role="menu" aria-label="主选单">
        ${TITLE_MENU_ITEMS.map((m, idx) => `
          <button type="button" class="title-menu-btn" data-menu-id="${m.id}" data-menu-idx="${idx}" data-tour-id="title-${m.id}" role="menuitem">
            <span class="menu-wing"></span>
            <span>${m.label}</span>
            <span class="menu-en">${m.en}</span>
          </button>
        `).join('')}
      </div>
    </div>
    <div class="key-strip">
      <span class="key-strip-item"><kbd class="keycap">↑↓</kbd> 选择</span>
      <span class="key-strip-item"><kbd class="keycap">Enter</kbd> 确认</span>
      <span class="key-strip-item"><kbd class="keycap">鼠标</kbd> 点击</span>
    </div>
    <div class="title-version">VER 1.00 — SKYFARER ARCHIPELAGO EDITION</div>
  `;
}

export function bindTitleEvents(root, app) {
  const startBtn = root.querySelector('#btn-press-start');
  startBtn.addEventListener('click', () => {
    audio.unlock();
    audio.confirm();
    app.state.titleMenuOpen = true;
    updateTitleVisuals(root, app.state, app.virtualTime, 1);
  });

  root.querySelectorAll('.title-menu-btn').forEach((btn) => {
    const idx = Number(btn.dataset.menuIdx);
    const id = btn.dataset.menuId;
    btn.addEventListener('mouseenter', () => {
      app.state.titleSelectedIdx = idx;
      audio.hover();
      updateTitleVisuals(root, app.state, app.virtualTime, 1);
    });
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.confirm();
      if (id === 'settings') {
        app.state.settingsOpen = true;
        app.renderSettings();
      } else if (id === 'new') {
        app.state.storyMode = 'chapter';
        app.state.storyLineIdx = 0;
        app.state.storyChapterProgress = 0;
        app.goTo('story');
      } else {
        app.state.storyMode = 'dialogue';
        app.state.storyLineIdx = 0;
        app.state.storyCharProgress = 0;
        app.goTo('story');
      }
    });
  });
}

export function updateTitleVisuals(root, state, t, introProgress = 1) {
  const astro = root.querySelector('.title-astrolabe');
  const emblem = root.querySelector('#title-emblem-wrap');
  const pressBtn = root.querySelector('#btn-press-start');
  const menu = root.querySelector('#title-menu');

  if (astro) {
    astro.style.transform = `translate(-50%, -50%) rotate(${(t * 4.5).toFixed(2)}deg)`;
    astro.style.opacity = (0.18 + 0.26 * Math.min(1, introProgress)).toFixed(3);
  }
  if (emblem) {
    const e = Math.min(1, Math.max(0, introProgress));
    const ease = 1 - Math.pow(1 - e, 3);
    emblem.style.opacity = ease.toFixed(3);
    emblem.style.transform = `translateY(${((1 - ease) * -28).toFixed(1)}px) scale(${(0.95 + ease * 0.05).toFixed(3)})`;
  }
  if (pressBtn) {
    pressBtn.classList.toggle('is-hidden', state.titleMenuOpen);
    const pulse = 0.72 + 0.28 * Math.sin(t * 3.1);
    if (!state.titleMenuOpen) {
      pressBtn.style.opacity = (pulse * Math.min(1, introProgress * 1.4)).toFixed(3);
    } else {
      pressBtn.style.opacity = '0';
    }
  }
  if (menu) {
    menu.classList.toggle('is-open', state.titleMenuOpen);
    menu.style.opacity = state.titleMenuOpen ? '1' : '0';
    menu.style.transform = state.titleMenuOpen ? 'translateY(0px)' : 'translateY(16px)';
    menu.querySelectorAll('.title-menu-btn').forEach((btn) => {
      const idx = Number(btn.dataset.menuIdx);
      btn.classList.toggle('is-selected', idx === state.titleSelectedIdx);
    });
  }
}
