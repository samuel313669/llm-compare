/* ============================================================
   App: 我的电脑 (computer) + 回收站 (recycle)
   ============================================================ */
(function () {
  'use strict';
  const W = window.Win95;
  const { registerApp, addStyles, el, iconEl, fs, dialog, launch } = W;

  addStyles('computer', `
    .app-explorer { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; background: #c0c0c0; }
    .explorer-toolbar { flex: none; display: flex; align-items: center; gap: 6px; padding: 3px 4px 2px; }
    .explorer-up { min-width: 60px; height: 22px; padding: 0 8px; }
    .explorer-location {
      flex: 1 1 auto; min-width: 0; height: 22px; padding: 2px 6px;
      background: #c0c0c0; display: flex; align-items: center; gap: 4px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080, inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
    }
    .explorer-location .icon { width: 16px; height: 16px; }
    .explorer-content {
      flex: 1 1 auto; min-height: 0; margin: 0 4px; background: #ffffff; overflow: auto; padding: 8px 6px;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080, inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
    }
    .explorer-grid { display: grid; grid-template-columns: repeat(auto-fill, 100px); gap: 4px 2px; align-content: start; }
    .explorer-item {
      width: 100px; min-height: 74px; padding: 5px 2px 3px;
      display: flex; flex-direction: column; align-items: center; gap: 4px;
      text-align: center; outline: none; cursor: default;
    }
    .explorer-item .icon { width: 32px; height: 32px; pointer-events: none; }
    .explorer-item-label {
      max-width: 96px; padding: 0 2px 1px; font-size: 11px; line-height: 14px;
      overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      pointer-events: none;
    }
    .explorer-item.selected .explorer-item-label { background: #000080; color: #ffffff; outline: 1px dotted #ffff00; outline-offset: -1px; }
    .explorer-item:focus-visible .explorer-item-label { outline: 1px dotted #000000; }
    .explorer-empty { padding: 6px 8px; font-size: 12px; line-height: 1.8; white-space: pre-wrap; }
    .explorer-note { padding: 2px 4px 6px; font-size: 12px; line-height: 1.5; color: #404040; }
    .explorer-status {
      flex: none; margin: 3px 4px 2px; height: 20px; padding: 2px 6px; font-size: 12px;
      display: flex; align-items: center; gap: 10px;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080, inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
    }
    .recycle-empty { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: #404040; }
    .recycle-empty-icon .icon { width: 48px; height: 48px; }
  `);

  const AUTOEXEC = '@ECHO OFF\r\nPROMPT $p$g\r\nSET TEMP=C:\\WINDOWS\\TEMP\r\nSET BLASTER=A220 I5 D1 T4\r\nLH C:\\WINDOWS\\COMMAND.COM /P /E:2048\r\n';
  const CONFIGSYS = 'DEVICE=C:\\WINDOWS\\HIMEM.SYS\r\nDEVICE=C:\\WINDOWS\\EMM386.EXE NOEMS\r\nDOS=HIGH,UMB\r\nFILES=40\r\nBUFFERS=20\r\nSTACKS=9,256\r\n';

  function parentPath(path) {
    if (!path || path === '我的电脑') return null;
    if (path === 'C:\\') return '我的电脑';
    if (path === '控制面板' || path === '打印机') return '我的电脑';
    if (path === 'C:\\WINDOWS') return 'C:\\';
    if (path.indexOf('C:\\WINDOWS\\') === 0) return 'C:\\WINDOWS';
    if (path === 'C:\\PROGRAM FILES') return 'C:\\';
    if (path.indexOf('C:\\PROGRAM FILES\\') === 0) return 'C:\\PROGRAM FILES';
    if (path === 'C:\\MY DOCUMENTS') return 'C:\\';
    return '我的电脑';
  }

  function windowTitleFor(path) {
    if (path === '我的电脑') return '我的电脑';
    if (path === 'C:\\') return '本地磁盘 (C:)';
    const parts = path.split('\\');
    return parts[parts.length - 1] || '我的电脑';
  }

  function exeItem(name, appId, label) {
    return { name: name, icon: appsIcon(appId), kind: 'exe', appId: appId, displayName: label || name };
  }
  function appsIcon(appId) {
    const map = { notepad: 'notepad', calculator: 'calculator', paint: 'paint', minesweeper: 'mine', dos: 'dos', computer: 'computer', recycle: 'recycle' };
    return map[appId] || 'window';
  }

  function getLocation(path) {
    if (path === '我的电脑') {
      return {
        emptyText: '',
        items: [
          { name: '3.5 软盘 (A:)', icon: 'floppy', kind: 'drive', path: 'A:' },
          { name: '本地磁盘 (C:)', icon: 'hdd', kind: 'drive', path: 'C:\\' },
          { name: '光盘驱动器 (D:)', icon: 'cdrom', kind: 'drive', path: 'D:' },
          { name: '控制面板', icon: 'cpanel', kind: 'folder', path: '控制面板' },
          { name: '打印机', icon: 'printer', kind: 'folder', path: '打印机' },
        ],
      };
    }
    if (path === 'C:\\') {
      return {
        emptyText: '',
        items: [
          { name: 'WINDOWS', icon: 'folder', kind: 'folder', path: 'C:\\WINDOWS' },
          { name: 'PROGRAM FILES', icon: 'folder', kind: 'folder', path: 'C:\\PROGRAM FILES' },
          { name: 'MY DOCUMENTS', icon: 'folder', kind: 'folder', path: 'C:\\MY DOCUMENTS' },
          { name: 'AUTOEXEC.BAT', icon: 'file-text', kind: 'text', content: AUTOEXEC },
          { name: 'CONFIG.SYS', icon: 'file-text', kind: 'text', content: CONFIGSYS },
          { name: 'COMMAND.COM', icon: 'window', kind: 'binary', note: '该文件是 MS-DOS 命令解释程序。' },
        ],
      };
    }
    if (path === 'C:\\WINDOWS') {
      return {
        emptyText: '',
        items: [
          { name: 'SYSTEM', icon: 'folder', kind: 'folder', path: 'C:\\WINDOWS\\SYSTEM' },
          { name: 'DESKTOP', icon: 'folder', kind: 'folder', path: 'C:\\WINDOWS\\DESKTOP' },
          { name: 'TEMP', icon: 'folder', kind: 'folder', path: 'C:\\WINDOWS\\TEMP' },
          { name: 'NOTEPAD.EXE', icon: 'notepad', kind: 'exe', appId: 'notepad' },
          { name: 'CALC.EXE', icon: 'calculator', kind: 'exe', appId: 'calculator' },
          { name: 'MSPAINT.EXE', icon: 'paint', kind: 'exe', appId: 'paint' },
          { name: 'WINMINE.EXE', icon: 'mine', kind: 'exe', appId: 'minesweeper' },
          { name: 'COMMAND.COM', icon: 'dos', kind: 'exe', appId: 'dos' },
          { name: 'WIN.COM', icon: 'winflag', kind: 'binary', note: 'Windows 已经启动。' },
        ],
      };
    }
    if (path === 'C:\\WINDOWS\\SYSTEM') {
      return {
        emptyText: '',
        items: [
          { name: 'SYSTEM.DAT', icon: 'window', kind: 'binary', note: '注册表系统文件，无法在记事本中打开。' },
          { name: 'USER.DAT', icon: 'window', kind: 'binary', note: '注册表用户文件，无法在记事本中打开。' },
          { name: 'HIMEM.SYS', icon: 'window', kind: 'binary', note: '扩展内存驱动程序。' },
        ],
      };
    }
    if (path === 'C:\\WINDOWS\\TEMP') return { emptyText: '此文件夹是空的。', items: [] };
    if (path === 'C:\\WINDOWS\\DESKTOP') {
      const items = fs.listDocs().map(function (d) {
        return { name: d.name, icon: 'file-text', kind: 'doc', docName: d.name };
      });
      return { emptyText: '此文件夹是空的。', items: items };
    }
    if (path === 'C:\\PROGRAM FILES') {
      return {
        emptyText: '',
        items: [
          { name: 'ACCESSORIES', icon: 'folder', kind: 'folder', path: 'C:\\PROGRAM FILES\\ACCESSORIES' },
          { name: 'GAMES', icon: 'folder', kind: 'folder', path: 'C:\\PROGRAM FILES\\GAMES' },
        ],
      };
    }
    if (path === 'C:\\PROGRAM FILES\\ACCESSORIES') {
      return {
        emptyText: '',
        items: [
          { name: 'NOTEPAD.EXE', icon: 'notepad', kind: 'exe', appId: 'notepad' },
          { name: 'CALC.EXE', icon: 'calculator', kind: 'exe', appId: 'calculator' },
          { name: 'MSPAINT.EXE', icon: 'paint', kind: 'exe', appId: 'paint' },
        ],
      };
    }
    if (path === 'C:\\PROGRAM FILES\\GAMES') {
      return {
        emptyText: '',
        items: [{ name: 'WINMINE.EXE', icon: 'mine', kind: 'exe', appId: 'minesweeper' }],
      };
    }
    if (path === 'C:\\MY DOCUMENTS') return { emptyText: '此文件夹是空的。', items: [] };
    if (path === '控制面板') {
      return {
        emptyText: '',
        items: [
          { name: '显示', icon: 'computer', kind: 'action', action: function () { W.openDisplayProperties(); } },
          { name: '日期/时间', icon: 'clock', kind: 'action', action: function () { showDateTime(); } },
          { name: '系统', icon: 'computer', kind: 'action', action: function () { W.openAboutWindows(); } },
        ],
      };
    }
    if (path === '打印机') {
      return {
        emptyText: '没有安装打印机。',
        note: '没有安装打印机。',
        items: [
          {
            name: '添加打印机', icon: 'printer', kind: 'action',
            action: function () {
              dialog({ title: '添加打印机', icon: 'warning', message: '无法检测到打印机。请确认打印机已正确连接并开启。', buttons: [{ label: '确定', value: 'ok', default: true }] });
            },
          },
        ],
      };
    }
    return { emptyText: '此文件夹是空的。', items: [] };
  }

  function showDateTime() {
    const now = W.clock.now();
    const days = ['日', '一', '二', '三', '四', '五', '六'];
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const message = '当前日期: ' + now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 星期' + days[now.getDay()] +
      '\n当前时间: ' + hh + ':' + mm + ':' + ss + '\n\n如需修改日期，请使用 MS-DOS 命令提示符中的 DATE 命令。';
    dialog({ title: '日期/时间', icon: 'info', message: message, buttons: [{ label: '确定', value: 'ok', default: true }] });
  }

  function driveNotReady(title, message) {
    dialog({ title: title, icon: 'error', message: message, buttons: [{ label: '确定', value: 'ok', default: true }] });
  }

  /* ============================================================
     我的电脑 / 资源管理器窗口
     ============================================================ */
  registerApp({
    id: 'computer',
    name: '我的电脑',
    icon: 'computer',
    width: 540,
    height: 400,
    minWidth: 360,
    minHeight: 240,
    singleton: true,
    create: function (win, params) {
      let currentPath = (params && params.path) || '我的电脑';
      let selectedName = null;
      const API = {};

      const root = el('div', { class: 'app-root app-explorer' });
      const menubar = W.buildMenuBar([
        {
          label: '文件(&F)',
          items: function () {
            return [
              { label: '向上(&U)', accel: 'Backspace', disabled: !parentPath(currentPath), action: function () { goUp(); } },
              { separator: true },
              { label: '关闭(&C)', action: function () { win.close(); } },
            ];
          },
        },
        {
          label: '查看(&V)',
          items: [
            { label: '刷新(&R)', action: function () { API.render(); } },
          ],
        },
        {
          label: '帮助(&H)',
          items: [
            { label: '关于 Windows 95(&A)', action: function () { W.openAboutWindows(); } },
          ],
        },
      ]);
      const toolbar = el('div', { class: 'explorer-toolbar' });
      const upBtn = el('button', { type: 'button', class: 'w95-btn explorer-up', text: '↑ 向上', title: '向上一级' });
      upBtn.addEventListener('click', function () { goUp(); });
      const locationEl = el('div', { class: 'explorer-location' });
      toolbar.appendChild(upBtn);
      toolbar.appendChild(locationEl);

      const content = el('div', { class: 'explorer-content' });
      const status = el('div', { class: 'explorer-status' });
      root.appendChild(menubar);
      root.appendChild(toolbar);
      root.appendChild(content);
      root.appendChild(status);
      win.body.appendChild(root);

      function goUp() {
        const p = parentPath(currentPath);
        if (p) navigate(p);
      }

      function openItem(item) {
        if (item.kind === 'folder') { navigate(item.path); return; }
        if (item.kind === 'drive') {
          if (item.path === 'C:\\') { navigate('C:\\'); return; }
          if (item.path === 'A:') { driveNotReady('3.5 软盘 (A:)', '设备未就绪。\n\nA:\\ 驱动器中没有磁盘。'); return; }
          if (item.path === 'D:') { driveNotReady('光盘驱动器 (D:)', '请将光盘插入驱动器 D:。'); return; }
          return;
        }
        if (item.kind === 'exe') { launch(item.appId); return; }
        if (item.kind === 'doc') { launch('notepad', { docName: item.docName }); return; }
        if (item.kind === 'text') {
          dialog({
            title: item.name + ' - 记事本',
            width: 440,
            icon: false,
            message: item.content,
            buttons: [{ label: '确定', value: 'ok', default: true }],
          });
          return;
        }
        if (item.kind === 'binary') {
          dialog({ title: 'Windows', icon: 'warning', message: item.name + '\n\n' + (item.note || '无法在记事本中打开该文件。'), buttons: [{ label: '确定', value: 'ok', default: true }] });
          return;
        }
        if (item.kind === 'action' && typeof item.action === 'function') {
          item.action();
        }
      }

      function render() {
        const loc = getLocation(currentPath);
        const items = loc.items || [];
        win.setTitle(windowTitleFor(currentPath));
        upBtn.disabled = !parentPath(currentPath);
        locationEl.innerHTML = '';
        locationEl.appendChild(iconEl(currentPath === '我的电脑' ? 'computer' : (currentPath.indexOf('C:\\') === 0 ? 'hdd' : 'window'), 16));
        locationEl.appendChild(el('span', { text: currentPath }));
        content.innerHTML = '';
        content.scrollTop = 0;
        if (loc.note) {
          content.appendChild(el('div', { class: 'explorer-note', text: loc.note }));
        }
        if (!items.length) {
          content.appendChild(el('div', { class: 'explorer-empty', text: loc.emptyText || '此文件夹是空的。' }));
        } else {
          const grid = el('div', { class: 'explorer-grid' });
          items.forEach(function (item) {
            const node = el('div', {
              class: 'explorer-item' + (selectedName === item.name ? ' selected' : ''),
              role: 'button', tabindex: '0', 'aria-label': item.name,
              dataset: { name: item.name, kind: item.kind },
            });
            node.appendChild(iconEl(item.icon || 'file-text', 32));
            node.appendChild(el('span', { class: 'explorer-item-label', text: item.name }));
            node.addEventListener('pointerdown', function (e) {
              if (e.button !== 0) return;
              selectedName = item.name;
              Array.prototype.forEach.call(grid.querySelectorAll('.explorer-item'), function (n) {
                n.classList.toggle('selected', n === node);
              });
            });
            node.addEventListener('dblclick', function (e) {
              e.stopPropagation();
              openItem(item);
            });
            node.addEventListener('keydown', function (e) {
              if (e.key === 'Enter') { e.preventDefault(); openItem(item); }
            });
            grid.appendChild(node);
          });
          content.appendChild(grid);
        }
        status.innerHTML = '';
        status.appendChild(el('span', { text: items.length + ' 个对象' }));
        status.appendChild(el('span', { text: currentPath === '我的电脑' ? '' : currentPath }));
      }

      function navigate(path) {
        currentPath = path;
        selectedName = null;
        render();
      }

      API.win = win;
      API.navigate = navigate;
      API.getPath = function () { return currentPath; };
      API.getItems = function () { return (getLocation(currentPath).items || []).slice(); };
      API.render = render;
      API.openItem = openItem;

      const offDocs = W.on('docs-changed', function () {
        if (currentPath === 'C:\\WINDOWS\\DESKTOP') render();
      });
      win.onClose = function () { offDocs(); };

      // 文件菜单中的“向上”快捷键：Backspace
      win.el.addEventListener('keydown', function (e) {
        if (e.key === 'Backspace' && parentPath(currentPath) && !/INPUT|TEXTAREA/.test((e.target.tagName || ''))) {
          e.preventDefault();
          goUp();
        }
      });

      render();
      return API;
    },
  });

  /* ============================================================
     回收站窗口
     ============================================================ */
  registerApp({
    id: 'recycle',
    name: '回收站',
    icon: 'recycle',
    width: 440,
    height: 320,
    minWidth: 340,
    minHeight: 220,
    singleton: true,
    create: function (win) {
      let items = [];
      let selectedIndex = -1;
      const root = el('div', { class: 'app-root app-explorer' });
      const content = el('div', { class: 'explorer-content' });
      const status = el('div', { class: 'explorer-status' });

      function restoreSelected() {
        if (selectedIndex < 0 || selectedIndex >= items.length) return;
        const idx = selectedIndex;
        selectedIndex = -1;
        fs.restoreFromRecycle(idx);
      }

      function emptyRecycle() {
        if (!items.length) return;
        dialog({
          title: '确认删除',
          icon: 'warning',
          message: '确实要删除这 ' + items.length + ' 项吗?',
          buttons: [{ label: '是(&Y)', value: 'yes', default: true }, { label: '否(&N)', value: null }],
        }).then(function (res) {
          if (res === 'yes') fs.emptyRecycle();
        });
      }

      const menubar = W.buildMenuBar([
        {
          label: '文件(&F)',
          items: function () {
            return [
              { label: '还原(&E)', disabled: selectedIndex < 0, action: function () { restoreSelected(); } },
              { label: '清空回收站(&B)', disabled: !items.length, action: function () { emptyRecycle(); } },
              { separator: true },
              { label: '关闭(&C)', action: function () { win.close(); } },
            ];
          },
        },
        {
          label: '查看(&V)',
          items: [{ label: '刷新(&R)', action: function () { render(); } }],
        },
        {
          label: '帮助(&H)',
          items: [{ label: '关于 Windows 95(&A)', action: function () { W.openAboutWindows(); } }],
        },
      ]);

      root.appendChild(menubar);
      root.appendChild(content);
      root.appendChild(status);
      win.body.appendChild(root);

      function render() {
        items = fs.listRecycle();
        if (selectedIndex >= items.length) selectedIndex = -1;
        content.innerHTML = '';
        if (!items.length) {
          const empty = el('div', { class: 'recycle-empty' });
          const ic = el('div', { class: 'recycle-empty-icon' });
          ic.appendChild(iconEl('recycle', 48));
          empty.appendChild(ic);
          empty.appendChild(el('div', { text: '回收站是空的' }));
          content.appendChild(empty);
        } else {
          const grid = el('div', { class: 'explorer-grid' });
          items.forEach(function (item, index) {
            const node = el('div', {
              class: 'explorer-item' + (selectedIndex === index ? ' selected' : ''),
              role: 'button', tabindex: '0', 'aria-label': item.name,
              dataset: { name: item.name, index: String(index) },
            });
            node.appendChild(iconEl('file-text', 32));
            node.appendChild(el('span', { class: 'explorer-item-label', text: item.name }));
            node.addEventListener('pointerdown', function (e) {
              if (e.button !== 0) return;
              selectedIndex = index;
              Array.prototype.forEach.call(grid.querySelectorAll('.explorer-item'), function (n) {
                n.classList.toggle('selected', n === node);
              });
            });
            node.addEventListener('dblclick', function (e) {
              e.stopPropagation();
              selectedIndex = -1;
              fs.restoreFromRecycle(index);
            });
            node.addEventListener('keydown', function (e) {
              if (e.key === 'Enter') {
                e.preventDefault();
                selectedIndex = -1;
                fs.restoreFromRecycle(index);
              }
            });
            grid.appendChild(node);
          });
          content.appendChild(grid);
        }
        status.innerHTML = '';
        status.appendChild(el('span', { text: items.length + ' 个对象' }));
      }

      const off = W.on('recycle-changed', render);
      win.onClose = function () { off(); };
      render();
      return {
        win: win,
        render: render,
        getItems: function () { return fs.listRecycle(); },
        restoreSelected: restoreSelected,
        emptyRecycle: emptyRecycle,
      };
    },
  });
})();