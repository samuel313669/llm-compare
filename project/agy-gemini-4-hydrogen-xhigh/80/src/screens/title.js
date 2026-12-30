import { titleCrestSvg } from '../icons.js';

export function renderTitleScreen(root, state, actions) {
  const t = state.title || {
    logoReveal: 1,
    menuExpanded: false,
    selectedItem: 'continue',
    pulsePhase: 0,
  };

  const reveal = Math.max(0, Math.min(1, t.logoReveal));
  const crestScale = 0.88 + reveal * 0.12;
  const crestTy = (1 - reveal) * 26;
  const promptOpacity = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t.pulsePhase * 3.2));
  const expandedKey = String(Boolean(t.menuExpanded));

  if (root.dataset.activeView !== 'title' || root.dataset.titleExpanded !== expandedKey) {
    root.innerHTML = `
      <section class="screen-view screen-title" aria-label="标题画面">
        <div class="title-meta-bar" style="padding-right: 140px;">
          <span>VER 1.00 // ASTRAL CHRONICLE BUILD</span>
          <span>AIRSHIP MORNING STAR // 晨星号</span>
        </div>

        <div class="title-crest-wrap" data-tref="crest">
          ${titleCrestSvg()}
          <h1 class="title-logo-cn">浮空群岛传说</h1>
          <div class="title-divider" aria-hidden="true">
            <span class="title-divider-line"></span>
            <svg width="18" height="18" viewBox="0 0 24 24"><polygon points="12,2 22,12 12,22 2,12" fill="#f9e3a0"/></svg>
            <span class="title-divider-line"></span>
          </div>
          <p class="title-logo-en" lang="en">Legend of the Floating Isles</p>
        </div>

        <div class="title-lower-dock">
          ${
            !t.menuExpanded
              ? `<button type="button" class="press-any-key" data-tref="press-any" data-action="title-expand" data-tour-target="title-press-any">
                  按任意键开始 · PRESS ANY KEY
                </button>`
              : `<div class="title-menu-list" role="menu" aria-label="主选单">
                  <button type="button" role="menuitem" class="title-menu-item" data-menu-id="continue" data-action="title-continue" data-tour-target="title-menu-continue">
                    <span>继续游戏</span>
                    <span class="hud-title-sub">CONTINUE</span>
                  </button>
                  <button type="button" role="menuitem" class="title-menu-item" data-menu-id="new" data-action="title-new" data-tour-target="title-menu-new">
                    <span>新游戏</span>
                    <span class="hud-title-sub">NEW GAME</span>
                  </button>
                  <button type="button" role="menuitem" class="title-menu-item" data-menu-id="settings" data-action="title-settings" data-tour-target="title-menu-settings">
                    <span>设置</span>
                    <span class="hud-title-sub">SETTINGS</span>
                  </button>
                </div>`
          }
        </div>

        <div class="title-meta-bar">
          <span class="prompt-legend">
            <span class="prompt-legend-item"><kbd class="game-keycap">↑/↓</kbd> 选择</span>
            <span class="prompt-legend-item"><kbd class="game-keycap">Enter</kbd> 确认</span>
            <span class="prompt-legend-item"><kbd class="game-keycap">Esc</kbd> 返回</span>
          </span>
          <span>SKYWARD ARPG UI PROTOTYPE</span>
        </div>
      </section>
    `;

    root.dataset.activeView = 'title';
    root.dataset.titleExpanded = expandedKey;

    if (actions) {
      root.querySelector('[data-action="title-expand"]')?.addEventListener('click', actions.expandMenu);
      root.querySelector('[data-action="title-continue"]')?.addEventListener('click', actions.continueGame);
      root.querySelector('[data-action="title-new"]')?.addEventListener('click', actions.newGame);
      root.querySelector('[data-action="title-settings"]')?.addEventListener('click', actions.openSettings);
    }
  }

  // Patch animated properties in-place without detaching interactive DOM buttons
  const crestEl = root.querySelector('[data-tref="crest"]');
  if (crestEl) {
    crestEl.style.opacity = reveal.toFixed(3);
    crestEl.style.transform = `translateY(${crestTy.toFixed(1)}px) scale(${crestScale.toFixed(3)})`;
  }
  const pressAnyEl = root.querySelector('[data-tref="press-any"]');
  if (pressAnyEl) {
    pressAnyEl.style.opacity = promptOpacity.toFixed(3);
  }
  root.querySelectorAll('.title-menu-item').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.getAttribute('data-menu-id') === t.selectedItem);
  });
}
