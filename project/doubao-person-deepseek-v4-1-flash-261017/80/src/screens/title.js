import { icon } from '../icons.js';
import { q, qa, starField, astrolabeSVG, clamp, easeOutCubic, smoothstep, lerp } from '../ui.js';

export const MENU_ITEMS = [
  { key: 'continue', label: '继续游戏', en: 'CONTINUE', icon: 'compass' },
  { key: 'new', label: '新游戏', en: 'NEW VOYAGE', icon: 'windrose' },
  { key: 'settings', label: '设置', en: 'SETTINGS', icon: 'settings' },
];

function titleBackdrop() {
  return `
  <div class="t-bg" aria-hidden="true">
    <div class="t-gradient"></div>
    <div class="t-aurora"></div>
    ${starField(96, 23)}
    <div class="t-sun">
      <div class="t-sun-core"></div>
      <div class="t-sun-ring r1"></div>
      <div class="t-sun-ring r2"></div>
    </div>
    <div class="t-astro-wrap">${astrolabeSVG('t-astro')}</div>
    <svg class="t-isles" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="isleA" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#15374e"/><stop offset=".55" stop-color="#0c2237"/><stop offset="1" stop-color="#071423"/>
        </linearGradient>
        <linearGradient id="isleRim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#ffe19a" stop-opacity=".05"/><stop offset=".55" stop-color="#ffe19a" stop-opacity=".76"/><stop offset="1" stop-color="#ffe19a" stop-opacity=".08"/>
        </linearGradient>
        <linearGradient id="cloudFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8ec6d4" stop-opacity=".22"/><stop offset="1" stop-color="#0b2036" stop-opacity=".72"/>
        </linearGradient>
        <linearGradient id="shipTrail" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#ffe19a" stop-opacity="0"/><stop offset="1" stop-color="#ffe19a" stop-opacity=".55"/>
        </linearGradient>
      </defs>

      <!-- far airship and wind trail -->
      <g class="t-ship" transform="translate(1110 318)">
        <path d="M-200 16 C-125 8 -74 4 -22 2" stroke="url(#shipTrail)" stroke-width="1.4" fill="none" stroke-dasharray="2 6"/>
        <path d="M-24 2 C-10 -18 20 -24 42 -15 C56 -9 66 1 64 10 C50 20 12 24 -18 17 Z" fill="#10283d" stroke="#e8b75d" stroke-width="1.3"/>
        <path d="M-12 4 C10 -8 40 -12 58 -2 M-8 11 C12 17 40 16 58 6" stroke="#e8b75d" stroke-width=".9" fill="none" opacity=".65"/>
        <path d="M4 21 L16 33 L35 30 L28 20" fill="#0a1c2e" stroke="#e8b75d" stroke-width="1.1"/>
        <path d="M46 19 C47 31 45 39 43 47" stroke="#ffe19a" stroke-width="1" opacity=".7" fill="none"/>
        <circle cx="43" cy="49" r="2" fill="#ffe19a"/>
        <path d="M-12 -2 -5 -17 9 -18 0 -4 Z" fill="#e8b75d" opacity=".5"/>
      </g>

      <!-- floating islands -->
      <g class="t-isle isle-1">
        <path d="M1178 365 L1418 358 L1362 436 L1316 520 L1262 486 L1220 448 Z" fill="url(#isleA)"/>
        <path d="M1178 365 L1418 358" stroke="url(#isleRim)" stroke-width="3.2"/>
        <path d="M1208 379 L1262 449 L1258 492 M1316 520 L1334 454 L1378 394 M1256 386 L1248 426" stroke="#2b556c" stroke-width="1.2" fill="none" opacity=".75"/>
        <path d="M1302 360 L1302 318 L1315 304 L1328 318 L1328 360 M1354 358 L1354 332 L1363 323 L1372 332 L1372 358" fill="#10263b" stroke="#e8b75d" stroke-width="1.1" opacity=".8"/>
        <path d="M1384 363 C1389 398 1383 421 1380 448" stroke="#8cdde4" stroke-width="1.7" fill="none" opacity=".6"/>
        <path d="M1394 380 C1397 401 1394 414 1391 430" stroke="#8cdde4" stroke-width=".9" fill="none" opacity=".35"/>
      </g>
      <g class="t-isle isle-2">
        <path d="M98 462 L278 454 L238 510 L196 552 L150 518 Z" fill="url(#isleA)" opacity=".92"/>
        <path d="M98 462 L278 454" stroke="url(#isleRim)" stroke-width="2.2"/>
        <path d="M188 455 L188 426 L198 414 L208 426 L208 455" fill="#0e2438" stroke="#e8b75d" stroke-width="1" opacity=".7"/>
        <path d="M222 462 C226 488 222 503 218 520" stroke="#8cdde4" stroke-width="1.2" fill="none" opacity=".5"/>
      </g>
      <g class="t-isle isle-3" opacity=".68" transform="translate(-420 40)">
        <path d="M864 300 L974 296 L948 332 L914 358 L886 326 Z" fill="url(#isleA)"/>
        <path d="M864 300 L974 296" stroke="url(#isleRim)" stroke-width="1.7"/>
      </g>

      <!-- stylised cloud sea -->
      <g class="t-clouds">
        <path d="M-60 706 C120 652 248 678 372 714 C470 742 560 710 668 688 C790 662 898 690 1004 718 C1140 752 1288 686 1432 674 C1530 666 1620 696 1680 724 L1680 940 -60 940 Z" fill="url(#cloudFill)" opacity=".72"/>
        <path d="M-80 760 C88 714 208 748 328 764 C444 780 548 738 668 742 C788 746 894 788 1028 782 C1170 776 1302 730 1448 744 C1542 754 1620 790 1680 802 L1680 940 -80 940 Z" fill="#08182b" opacity=".88"/>
        <path d="M-40 816 C160 774 310 812 480 820 C640 828 780 790 960 806 C1130 820 1240 850 1400 836 C1504 826 1590 806 1660 812 L1660 940 -40 940 Z" fill="#050f1c"/>
        <path d="M0 711 C140 674 242 692 356 718 M810 694 C920 676 1002 696 1104 722 M1288 700 C1382 680 1484 674 1584 704" stroke="#ffe19a" stroke-width="1.1" fill="none" opacity=".2"/>
      </g>
    </svg>
    <div class="t-vignette"></div>
    <div class="t-grain"></div>
  </div>`;
}

function settingsMarkup(settings) {
  return `
  <div class="settings-overlay" aria-hidden="true">
    <div class="settings-panel corners" role="dialog" aria-modal="true" aria-label="设置">
      <div class="settings-head">
        <div>
          <div class="kicker">SYSTEM CONFIG</div>
          <h2>设置</h2>
        </div>
        <button class="icon-btn settings-close" type="button" aria-label="关闭设置">${icon('close')}</button>
      </div>
      <div class="settings-body">
        <div class="setting-row">
          <div class="setting-label"><span>主音量</span><small>MASTER VOLUME</small></div>
          <div class="setting-control volume-control">
            <button class="vol-step" data-step="-10" type="button">−</button>
            <input id="setting-volume" type="range" min="0" max="100" step="10" value="${settings.masterVolume}" aria-label="主音量">
            <button class="vol-step" data-step="10" type="button">+</button>
            <output id="volume-out">${settings.masterVolume}</output>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-label"><span>文本速度</span><small>TEXT SPEED</small></div>
          <div class="setting-control seg-control" data-setting="textSpeed">
            <button type="button" data-value="slow" class="${settings.textSpeed === 'slow' ? 'selected' : ''}">慢</button>
            <button type="button" data-value="normal" class="${settings.textSpeed === 'normal' ? 'selected' : ''}">标准</button>
            <button type="button" data-value="fast" class="${settings.textSpeed === 'fast' ? 'selected' : ''}">快</button>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-label"><span>战斗震动</span><small>IMPACT FEEDBACK</small></div>
          <div class="setting-control seg-control" data-setting="screenShake">
            <button type="button" data-value="true" class="${settings.screenShake ? 'selected' : ''}">开启</button>
            <button type="button" data-value="false" class="${!settings.screenShake ? 'selected' : ''}">关闭</button>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-label"><span>操作提示</span><small>KEY HINTS</small></div>
          <div class="setting-control seg-control" data-setting="keyHints">
            <button type="button" data-value="true" class="${settings.keyHints ? 'selected' : ''}">显示</button>
            <button type="button" data-value="false" class="${!settings.keyHints ? 'selected' : ''}">隐藏</button>
          </div>
        </div>
      </div>
      <div class="settings-foot">
        <p>${icon('info')} 设置会即时生效。按 <span class="keycap">Esc</span> 返回标题画面。</p>
        <button class="gbtn small settings-done" type="button">确认返回</button>
      </div>
    </div>
  </div>`;
}

export function createTitleScreen(ctx) {
  let root = null;
  let el = {};
  let started = false;
  let menuIndex = 0;
  let settingsOpen = false;
  let time = 0;

  function bind() {
    el.screen = q('.screen-title', root);
    el.logo = q('.title-logo', root);
    el.logoChars = qa('.logo-char', root);
    el.prompt = q('.title-prompt', root);
    el.menu = q('.title-menu', root);
    el.menuItems = qa('.menu-item', root);
    el.astro = q('.t-astro', root);
    el.astroWrap = q('.t-astro-wrap', root);
    el.settings = q('.settings-overlay', root);
    el.volume = q('#setting-volume', root);
    el.volumeOut = q('#volume-out', root);

    root.addEventListener('click', e => {
      const menuBtn = e.target.closest('.menu-item');
      if (menuBtn) {
        if (!started) start();
        const idx = Number(menuBtn.dataset.menu);
        setMenuIndex(idx);
        confirmMenu();
        return;
      }
      if (e.target.closest('.title-prompt')) { start(); return; }
      if (settingsOpen) return;
      if (!started && el.screen && el.screen.contains(e.target)) start();
    });

    el.menuItems.forEach((btn, idx) => {
      btn.addEventListener('mouseenter', () => { if (started && !settingsOpen) setMenuIndex(idx); });
    });

    // settings controls
    q('.settings-close', root)?.addEventListener('click', closeSettings);
    q('.settings-done', root)?.addEventListener('click', closeSettings);
    el.settings?.addEventListener('click', e => { if (e.target === el.settings) closeSettings(); });
    el.volume?.addEventListener('input', () => {
      ctx.state.settings.masterVolume = Number(el.volume.value);
      el.volumeOut.textContent = el.volume.value;
      el.volume.style.setProperty('--fill', el.volume.value + '%');
      ctx.applySettings?.();
    });
    qa('.vol-step', root).forEach(btn => btn.addEventListener('click', () => {
      const v = clamp(Number(el.volume.value) + Number(btn.dataset.step), 0, 100);
      el.volume.value = v;
      el.volume.dispatchEvent(new Event('input', { bubbles: true }));
    }));
    qa('.seg-control', root).forEach(ctrl => {
      ctrl.addEventListener('click', e => {
        const b = e.target.closest('button[data-value]');
        if (!b) return;
        const key = ctrl.dataset.setting;
        const raw = b.dataset.value;
        ctx.state.settings[key] = raw === 'true' ? true : raw === 'false' ? false : raw;
        qa('button', ctrl).forEach(x => x.classList.toggle('selected', x === b));
        ctx.applySettings?.();
      });
    });
    el.volume?.style.setProperty('--fill', el.volume.value + '%');
  }

  function setMenuIndex(i) {
    const n = MENU_ITEMS.length;
    menuIndex = ((i % n) + n) % n;
    el.menuItems?.forEach((b, idx) => b.classList.toggle('selected', idx === menuIndex));
    ctx.state.title.menuIndex = menuIndex;
  }

  function start() {
    if (started) return;
    started = true;
    ctx.state.title.started = true;
    el.screen.classList.add('is-started');
    el.logo?.style.removeProperty('transform');
    el.menuItems?.forEach(b => b.style.removeProperty('opacity'));
    el.prompt?.style.removeProperty('opacity');
  }

  function openSettings() {
    settingsOpen = true;
    el.settings?.classList.add('open');
    el.settings?.setAttribute('aria-hidden', 'false');
  }
  function closeSettings() {
    settingsOpen = false;
    el.settings?.classList.remove('open');
    el.settings?.setAttribute('aria-hidden', 'true');
  }

  function confirmMenu() {
    const item = MENU_ITEMS[menuIndex];
    if (!item) return;
    if (item.key === 'settings') { openSettings(); return; }
    el.screen.classList.add('is-confirming');
    el.menuItems[menuIndex]?.classList.add('confirm-flash');
    ctx.startFromTitle?.(item.key);
  }

  function onKey(e) {
    if (e.repeat) return;
    if (settingsOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeSettings(); }
      return;
    }
    if (!started) {
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      e.preventDefault();
      start();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 's') {
      e.preventDefault(); setMenuIndex(menuIndex + 1);
    } else if (e.key === 'ArrowUp' || e.key === 'w') {
      e.preventDefault(); setMenuIndex(menuIndex - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); confirmMenu();
    } else if (e.key === 'Escape') {
      e.preventDefault(); closeSettings();
    }
  }

  function tick(dt) {
    time += dt;
    if (el.astroWrap) el.astroWrap.style.transform = `rotate(${(time * 1.15).toFixed(2)}deg)`;
  }

  // Deterministic timeline for the tour video.
  function applyTour(t) {
    if (!el.screen) return;
    time = t;
    if (el.astroWrap) el.astroWrap.style.transform = `rotate(${(t * 1.15).toFixed(2)}deg)`;
    el.screen.classList.remove('is-confirming');
    el.menuItems?.forEach(b => b.classList.remove('confirm-flash'));
    closeSettings();

    const shift = smoothstep(2.62, 3.18, t);
    started = t >= 2.72;
    el.screen.classList.toggle('is-started', started);
    if (el.logo) {
      el.logo.style.transform = `translate3d(0, ${(-86 * shift).toFixed(2)}px, 0) scale(${(1 - 0.23 * shift).toFixed(4)})`;
    }

    // logo entrance
    el.logoChars.forEach((ch, i) => {
      const p = easeOutCubic(clamp((t - (0.12 + i * 0.085)) / 0.72));
      ch.style.opacity = String(p);
      ch.style.transform = `translateY(${((1 - p) * 48).toFixed(2)}px) scale(${(1.22 - 0.22 * p).toFixed(3)})`;
      ch.style.filter = p < 1 ? `blur(${((1 - p) * 9).toFixed(2)}px)` : 'none';
    });
    const preP = clamp((t - 0.05) / 0.55);
    const subP = easeOutCubic(clamp((t - 0.85) / 0.55));
    const pre = q('.logo-pre', el.logo); if (pre) pre.style.opacity = String(preP);
    const rule = q('.logo-rule', el.logo);
    if (rule) rule.style.transform = `scaleX(${subP})`;
    const sub = q('.logo-sub', el.logo); if (sub) sub.style.opacity = String(subP);
    const seal = q('.logo-seal', el.logo);
    if (seal) { seal.style.opacity = String(subP); seal.style.transform = `rotate(${(1 - subP) * 18 - 6}deg) scale(${(0.7 + 0.3 * subP).toFixed(3)})`; }

    // prompt
    const promptIn = clamp((t - 1.32) / 0.4);
    const promptOut = clamp((t - 2.52) / 0.2);
    if (el.prompt) {
      el.prompt.style.opacity = String(promptIn * (1 - promptOut));
      el.prompt.style.transform = `translate(-50%, 0) scale(${(0.96 + 0.04 * Math.sin(t * 3.2)).toFixed(4)})`;
    }

    // menu
    if (el.menu) el.menu.style.opacity = String(clamp((t - 2.72) / 0.18));
    setMenuIndex(0);
    el.menuItems?.forEach((b, i) => {
      const p = easeOutCubic(clamp((t - (2.80 + i * 0.13)) / 0.38));
      b.style.opacity = String(p);
      b.style.transform = `translateX(${((1 - p) * 28 - 12 * p).toFixed(2)}px)`;
      b.classList.toggle('selected', i === 0);
    });
    if (t >= 4.28 && el.menuItems[0]) el.menuItems[0].classList.add('confirm-flash');
    if (t >= 4.42) el.screen.classList.add('is-confirming');
  }

  function mount(rootEl) {
    root = rootEl;
    const s = ctx.state.settings;
    root.innerHTML = `
      <section class="screen screen-title" aria-label="标题画面">
        ${titleBackdrop()}
        <header class="title-top">
          <div class="title-code"><span class="code-diamond"></span>ASTRAL ARCHIVE <em>NO. 01</em></div>
          <div class="title-date">浮空历 812 年 <span>·</span> 破晓</div>
        </header>

        <div class="title-logo-wrap">
          <div class="title-logo">
            <div class="logo-pre"><span>空行者物语</span><i></i><span>SKYWARD CHRONICLE</span></div>
            <div class="logo-emblem">${icon('windrose')}</div>
            <h1 class="logo-main" aria-label="浮空群岛传说">
              ${'浮空群岛传说'.split('').map((ch, i) => `<span class="logo-char" style="--i:${i};--tilt:${i % 2 ? 1.4 : -1.8}deg">${ch}</span>`).join('')}
            </h1>
            <div class="logo-rule"><i></i><span>${icon('compass')}</span><i></i></div>
            <div class="logo-sub">LEGEND OF THE FLOATING ISLES</div>
            <div class="logo-seal"><span>传</span><span>说</span></div>
          </div>
        </div>

        <button class="title-prompt" type="button" aria-label="按任意键开始">
          <span class="prompt-orn left"></span>
          <span class="prompt-main">按任意键开始</span>
          <span class="prompt-sub">PRESS ANY KEY OR CLICK</span>
          <span class="prompt-orn right"></span>
        </button>

        <div class="title-menu" role="menu" aria-label="主选单">
          <div class="menu-caption"><span>MAIN MENU</span><i></i><em>航路选择</em></div>
          ${MENU_ITEMS.map((m, i) => `
            <button class="menu-item${i === 0 ? ' selected' : ''}" type="button" role="menuitem" data-menu="${i}">
              <span class="menu-mark">${icon('chevronRight')}</span>
              <span class="menu-index">0${i + 1}</span>
              <span class="menu-label">${m.label}</span>
              <span class="menu-en">${m.en}</span>
              <span class="menu-icon">${icon(m.icon)}</span>
            </button>`).join('')}
        </div>

        <footer class="title-foot">
          <div class="title-foot-left">ASTRAL WORKS <span>·</span> GAME UI CONCEPT</div>
          <div class="title-foot-right"><span class="keycap">↑</span><span class="keycap">↓</span> 选择 <i></i> <span class="keycap">Enter</span> 确认</div>
        </footer>

        ${settingsMarkup(s)}
      </section>`;
    bind();
    started = false;
    settingsOpen = false;
    setMenuIndex(0);
    ctx.state.title.started = false;
  }

  function destroy() {
    root = null; el = {};
  }

  return { name: 'title', mount, destroy, onKey, tick, applyTour, start, setMenuIndex };
}