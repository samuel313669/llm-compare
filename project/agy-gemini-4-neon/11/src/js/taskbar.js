(function () {
  window.Win95 = window.Win95 || {};

  let startMenuOpen = false;
  let startMenuEl = null;
  let startBtnEl = null;
  let tasksEl = null;
  let clockEl = null;
  let soundEnabled = false;
  let clockTimer = null;

  function playRetroBeep(freq, duration) {
    if (!soundEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq || 660;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        osc.stop();
        ctx.close();
      }, duration || 45);
    } catch (_e) {
      // ignore audio restrictions
    }
  }

  function formatTime(now) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  function formatFullDate(now) {
    const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${days[now.getDay()]}`;
  }

  function updateClock() {
    if (!clockEl) return;
    const now = new Date();
    clockEl.textContent = formatTime(now);
    clockEl.title = formatFullDate(now);
  }

  function renderTasks() {
    if (!tasksEl || !window.Win95.wm) return;
    const list = window.Win95.wm.listWindows();
    tasksEl.innerHTML = '';

    for (const win of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'taskbar-btn' + (win.active ? ' active' : '');
      btn.dataset.winId = win.id;
      btn.title = win.title;
      btn.innerHTML = `
        <span class="taskbar-btn-icon">${window.Win95.icons.get(win.icon, 16)}</span>
        <span class="taskbar-btn-label"></span>
      `;
      btn.querySelector('.taskbar-btn-label').textContent = win.title;

      btn.addEventListener('click', () => {
        toggleStartMenu(false);
        playRetroBeep(520, 30);
        if (win.minimized) {
          window.Win95.wm.restore(win.id);
        } else if (win.active) {
          window.Win95.wm.minimize(win.id);
        } else {
          window.Win95.wm.focus(win.id);
        }
      });

      tasksEl.appendChild(btn);
    }
  }

  function buildStartMenu() {
    const menu = document.createElement('div');
    menu.id = 'start-menu';
    menu.className = 'start-menu';
    menu.setAttribute('role', 'menu');

    const banner = document.createElement('div');
    banner.className = 'start-menu-banner';
    banner.innerHTML = '<div class="start-menu-banner-text">Windows <strong>95</strong></div>';

    const list = document.createElement('div');
    list.className = 'start-menu-list';

    function makeItem(opts) {
      const item = document.createElement('div');
      item.className = 'start-menu-item';
      if (opts.actionId) item.dataset.action = opts.actionId;
      const arrow = opts.submenu ? '<span class="win95-menu-arrow">▶</span>' : '';
      item.innerHTML = `
        <span class="start-menu-item-icon">${window.Win95.icons.get(opts.icon || 'programs', 20)}</span>
        <span>${opts.label}</span>
        ${arrow}
      `;
      if (opts.submenu) {
        const sub = document.createElement('div');
        sub.className = 'start-submenu';
        for (const subOpt of opts.submenu) {
          if (subOpt.separator) {
            const sep = document.createElement('div');
            sep.className = 'start-menu-sep';
            sub.appendChild(sep);
            continue;
          }
          const subItem = document.createElement('div');
          subItem.className = 'start-menu-item';
          if (subOpt.actionId) subItem.dataset.action = subOpt.actionId;
          subItem.innerHTML = `
            <span class="start-menu-item-icon">${window.Win95.icons.get(subOpt.icon || 'textfile', 18)}</span>
            <span></span>
          `;
          subItem.querySelector('span:last-child').textContent = subOpt.label;
          subItem.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleStartMenu(false);
            if (typeof subOpt.onClick === 'function') subOpt.onClick();
          });
          sub.appendChild(subItem);
        }
        item.appendChild(sub);
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          list.querySelectorAll('.start-menu-item.open').forEach((el) => {
            if (el !== item) el.classList.remove('open');
          });
          item.classList.toggle('open');
        });
      } else if (typeof opts.onClick === 'function') {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleStartMenu(false);
          opts.onClick();
        });
      }
      return item;
    }

    function addSep() {
      const sep = document.createElement('div');
      sep.className = 'start-menu-sep';
      list.appendChild(sep);
    }

    const programEntries = [
      { label: '记事本 (Notepad)', icon: 'notepad', actionId: 'launch-notepad', onClick: () => window.Win95.launchApp('notepad') },
      { label: '计算器 (Calculator)', icon: 'calculator', actionId: 'launch-calculator', onClick: () => window.Win95.launchApp('calculator') },
      { label: '画图 (MS Paint)', icon: 'paint', actionId: 'launch-paint', onClick: () => window.Win95.launchApp('paint') },
      { label: '扫雷 (Minesweeper)', icon: 'minesweeper', actionId: 'launch-minesweeper', onClick: () => window.Win95.launchApp('minesweeper') },
      { label: 'MS-DOS 方式', icon: 'dos', actionId: 'launch-dos', onClick: () => window.Win95.launchApp('dos') },
      { separator: true },
      { label: '我的电脑 (Explorer)', icon: 'computer', actionId: 'launch-explorer', onClick: () => window.Win95.launchApp('explorer', { path: 'MY_COMPUTER' }) }
    ];

    const desktopFiles = window.Win95.vfs
      .listDir('C:\\Desktop')
      .filter((e) => e.type === 'file')
      .slice(0, 8);
    const docEntries = desktopFiles.length > 0
      ? desktopFiles.map((f) => ({
          label: f.name,
          icon: /\.(png|bmp)$/i.test(f.name) ? 'imagefile' : 'textfile',
          onClick: () => window.Win95.openFile(f.path)
        }))
      : [{ label: '(暂无文档)', icon: 'textfile', onClick: () => {} }];

    const wallpaperEntries = (window.Win95.desktop ? window.Win95.desktop.WALLPAPERS : []).map((wp) => ({
      label: wp.name,
      icon: 'settings',
      onClick: () => window.Win95.desktop && window.Win95.desktop.setWallpaper(wp.color)
    }));

    list.appendChild(makeItem({ label: '程序(P)', icon: 'programs', actionId: 'start-programs', submenu: programEntries }));
    list.appendChild(makeItem({ label: '文档(D)', icon: 'documents', actionId: 'start-documents', submenu: docEntries }));
    list.appendChild(makeItem({ label: '设置壁纸(S)', icon: 'settings', actionId: 'start-settings', submenu: wallpaperEntries }));
    addSep();
    list.appendChild(makeItem({ label: '运行(R)...', icon: 'run', actionId: 'start-run', onClick: () => showRunDialog() }));
    list.appendChild(makeItem({
      label: '关于 Windows 95(A)',
      icon: 'win95-flag',
      actionId: 'start-about',
      onClick: () => window.Win95.dialog.about({
        title: '关于 Windows 95',
        appName: 'Microsoft Windows 95',
        icon: 'win95-flag',
        lines: [
          '版本 4.00.950 (复古高还原单文件版)',
          '纯 HTML + CSS + 原生 JavaScript 构建',
          '包含记事本、计算器、画图、扫雷、MS-DOS 与我的电脑'
        ]
      })
    }));
    addSep();
    list.appendChild(makeItem({ label: '关闭系统(U)...', icon: 'shutdown', actionId: 'start-shutdown', onClick: () => showShutdownDialog() }));

    menu.appendChild(banner);
    menu.appendChild(list);
    return menu;
  }

  function toggleStartMenu(force) {
    const next = typeof force === 'boolean' ? force : !startMenuOpen;
    if (next === startMenuOpen) return;
    startMenuOpen = next;

    const layer = document.getElementById('start-menu-layer');
    if (startMenuEl) {
      startMenuEl.remove();
      startMenuEl = null;
    }

    if (startBtnEl) {
      startBtnEl.classList.toggle('active', startMenuOpen);
      startBtnEl.setAttribute('aria-expanded', String(startMenuOpen));
    }

    if (startMenuOpen && layer) {
      if (window.Win95.desktop && window.Win95.desktop.closeContextMenu) {
        window.Win95.desktop.closeContextMenu();
      }
      startMenuEl = buildStartMenu();
      layer.appendChild(startMenuEl);
      playRetroBeep(740, 35);
    }
  }

  async function showRunDialog() {
    const cmd = await window.Win95.dialog.prompt({
      title: '运行',
      message: '请输入程序名（如 notepad、calc、mspaint、winmine、cmd、explorer）：',
      icon: 'run',
      defaultValue: 'notepad',
      okText: '确定',
      cancelText: '取消'
    });
    if (!cmd) return;
    const key = cmd.trim().toLowerCase().replace(/\.exe$/, '');
    const map = {
      notepad: 'notepad',
      calc: 'calculator',
      calculator: 'calculator',
      mspaint: 'paint',
      paint: 'paint',
      pbrush: 'paint',
      winmine: 'minesweeper',
      minesweeper: 'minesweeper',
      cmd: 'dos',
      command: 'dos',
      dos: 'dos',
      explorer: 'explorer'
    };
    if (map[key]) {
      window.Win95.launchApp(map[key]);
    } else if (window.Win95.vfs.exists(cmd.trim())) {
      window.Win95.openFile(cmd.trim());
    } else {
      window.Win95.dialog.alert({
        title: '运行',
        message: `找不到文件“${cmd}”（或其组件之一）。请确认路径和文件名是否正确。`,
        icon: 'error'
      });
    }
  }

  async function showShutdownDialog() {
    const ok = await window.Win95.dialog.confirm({
      title: '关闭 Windows',
      message: '确定要关闭 Windows 95 计算机吗？',
      icon: 'shutdown',
      okText: '是(Y)',
      cancelText: '否(N)'
    });
    if (!ok) return;
    const screen = document.getElementById('power-screen');
    if (!screen) return;
    screen.hidden = false;
    screen.innerHTML = `
      <div class="power-screen-title">现在您可以安全地关闭计算机了。</div>
      <div class="power-screen-sub">It is now safe to turn off your computer.</div>
      <button type="button" class="win95-btn" id="reboot-btn" style="min-width:120px;">重新启动 Windows 95</button>
    `;
    screen.querySelector('#reboot-btn').addEventListener('click', () => {
      screen.hidden = true;
    });
  }

  function init() {
    const bar = document.getElementById('taskbar');
    if (!bar) return;

    bar.innerHTML = `
      <button type="button" id="start-button" class="start-btn" aria-haspopup="menu" aria-expanded="false">
        ${window.Win95.icons.get('win95-flag', 16)}
        <span>开始</span>
      </button>
      <div class="taskbar-divider"></div>
      <div id="taskbar-tasks" class="taskbar-tasks"></div>
      <div class="taskbar-tray">
        <button type="button" id="tray-sound-btn" class="tray-icon-btn" title="复古音效（当前：静音，点击切换）">
          ${window.Win95.icons.get('speaker-mute', 16)}
        </button>
        <span id="tray-clock" class="tray-clock" aria-label="系统时间">00:00:00</span>
      </div>
    `;

    startBtnEl = bar.querySelector('#start-button');
    tasksEl = bar.querySelector('#taskbar-tasks');
    clockEl = bar.querySelector('#tray-clock');
    const soundBtn = bar.querySelector('#tray-sound-btn');

    startBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleStartMenu();
    });

    soundBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      soundBtn.innerHTML = window.Win95.icons.get(soundEnabled ? 'speaker' : 'speaker-mute', 16);
      soundBtn.title = soundEnabled ? '复古音效（当前：开启，点击静音）' : '复古音效（当前：静音，点击切换）';
      if (soundEnabled) playRetroBeep(880, 50);
    });

    document.addEventListener('mousedown', (e) => {
      if (startMenuOpen && !e.target.closest('#start-menu') && !e.target.closest('#start-button')) {
        toggleStartMenu(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && startMenuOpen) {
        toggleStartMenu(false);
      }
    });

    if (window.Win95.wm && window.Win95.wm.onChange) {
      window.Win95.wm.onChange(() => renderTasks());
    }

    updateClock();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(updateClock, 1000);
    renderTasks();
  }

  window.Win95.taskbar = {
    init,
    renderTasks,
    toggleStartMenu,
    showRunDialog,
    showShutdownDialog,
    playRetroBeep
  };
})();
