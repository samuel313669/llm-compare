(function () {
  window.Win95 = window.Win95 || {};

  const PROTECTED_KEYS = new Set(['c:', 'c:\\desktop', 'c:\\windows']);

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toolbarSvg(name) {
    const wrap = (inner) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="14" height="14" shape-rendering="crispEdges" aria-hidden="true">${inner}</svg>`;

    switch (name) {
      case 'up':
        return wrap(
          '<rect x="1" y="4" width="5" height="2" fill="#000"/>' +
          '<rect x="2" y="5" width="3" height="1" fill="#ffff80"/>' +
          '<rect x="1" y="6" width="13" height="8" fill="#000"/>' +
          '<rect x="2" y="7" width="11" height="6" fill="#e6c84f"/>' +
          '<rect x="8" y="3" width="2" height="7" fill="#008000"/>' +
          '<rect x="7" y="4" width="4" height="1" fill="#008000"/>' +
          '<rect x="6" y="5" width="6" height="1" fill="#008000"/>' +
          '<rect x="8" y="9" width="4" height="2" fill="#008000"/>'
        );
      case 'refresh':
        return wrap(
          '<rect x="4" y="2" width="7" height="2" fill="#000080"/>' +
          '<rect x="10" y="3" width="2" height="3" fill="#000080"/>' +
          '<rect x="9" y="5" width="4" height="1" fill="#000080"/>' +
          '<rect x="3" y="4" width="2" height="3" fill="#000080"/>' +
          '<rect x="5" y="12" width="7" height="2" fill="#008080"/>' +
          '<rect x="4" y="10" width="2" height="3" fill="#008080"/>' +
          '<rect x="3" y="10" width="4" height="1" fill="#008080"/>' +
          '<rect x="11" y="9" width="2" height="3" fill="#008080"/>'
        );
      case 'new-folder':
        return wrap(
          '<rect x="1" y="4" width="5" height="2" fill="#000"/>' +
          '<rect x="2" y="5" width="3" height="1" fill="#ffff80"/>' +
          '<rect x="1" y="6" width="12" height="8" fill="#000"/>' +
          '<rect x="2" y="7" width="10" height="6" fill="#e6c84f"/>' +
          '<rect x="10" y="2" width="2" height="6" fill="#008000"/>' +
          '<rect x="8" y="4" width="6" height="2" fill="#008000"/>'
        );
      case 'new-file':
        return wrap(
          '<rect x="2" y="2" width="8" height="12" fill="#000"/>' +
          '<rect x="3" y="3" width="6" height="10" fill="#ffffff"/>' +
          '<rect x="4" y="6" width="4" height="1" fill="#808080"/>' +
          '<rect x="4" y="8" width="4" height="1" fill="#808080"/>' +
          '<rect x="4" y="10" width="3" height="1" fill="#808080"/>' +
          '<rect x="11" y="2" width="2" height="6" fill="#000080"/>' +
          '<rect x="9" y="4" width="6" height="2" fill="#000080"/>'
        );
      case 'delete':
        return wrap(
          '<rect x="3" y="3" width="2" height="2" fill="#c00000"/>' +
          '<rect x="5" y="5" width="2" height="2" fill="#c00000"/>' +
          '<rect x="7" y="7" width="2" height="2" fill="#c00000"/>' +
          '<rect x="9" y="9" width="2" height="2" fill="#c00000"/>' +
          '<rect x="11" y="11" width="2" height="2" fill="#c00000"/>' +
          '<rect x="11" y="3" width="2" height="2" fill="#c00000"/>' +
          '<rect x="9" y="5" width="2" height="2" fill="#c00000"/>' +
          '<rect x="5" y="9" width="2" height="2" fill="#c00000"/>' +
          '<rect x="3" y="11" width="2" height="2" fill="#c00000"/>'
        );
      case 'restore':
        return wrap(
          '<rect x="2" y="6" width="2" height="2" fill="#008000"/>' +
          '<rect x="4" y="4" width="2" height="6" fill="#008000"/>' +
          '<rect x="6" y="6" width="6" height="2" fill="#008000"/>' +
          '<rect x="11" y="7" width="2" height="5" fill="#008000"/>' +
          '<rect x="7" y="11" width="5" height="2" fill="#008000"/>'
        );
      case 'empty-trash':
        return wrap(
          '<rect x="3" y="3" width="10" height="2" fill="#000"/>' +
          '<rect x="4" y="5" width="8" height="9" fill="#000"/>' +
          '<rect x="5" y="6" width="6" height="7" fill="#dfdfdf"/>' +
          '<rect x="6" y="7" width="1" height="5" fill="#808080"/>' +
          '<rect x="9" y="7" width="1" height="5" fill="#808080"/>' +
          '<rect x="9" y="2" width="5" height="5" fill="#ffffff"/>' +
          '<rect x="10" y="3" width="1" height="1" fill="#ff0000"/>' +
          '<rect x="12" y="3" width="1" height="1" fill="#ff0000"/>' +
          '<rect x="11" y="4" width="1" height="1" fill="#ff0000"/>' +
          '<rect x="10" y="5" width="1" height="1" fill="#ff0000"/>' +
          '<rect x="12" y="5" width="1" height="1" fill="#ff0000"/>'
        );
      default:
        return '';
    }
  }

  function getEntryIcon(entry) {
    if (entry.type === 'dir') return 'folder';
    if (/\.(png|bmp)$/i.test(entry.name || '')) return 'imagefile';
    return 'textfile';
  }

  function getEntryTypeLabel(entry) {
    if (entry.type === 'dir') return '文件夹';
    const name = String(entry.name || '').toLowerCase();
    if (name.endsWith('.txt')) return '文本文档';
    if (name.endsWith('.bat')) return 'MS-DOS 批处理文件';
    if (name.endsWith('.ini')) return '配置设置';
    if (name.endsWith('.png') || name.endsWith('.bmp')) return '位图图像';
    const dot = name.lastIndexOf('.');
    if (dot > 0 && dot < name.length - 1) {
      return name.slice(dot + 1).toUpperCase() + ' 文件';
    }
    return '文件';
  }

  function getByteSize(entry) {
    if (!entry || entry.type === 'dir') return 0;
    if (typeof entry.content === 'string') {
      try {
        return new Blob([entry.content]).size;
      } catch (_e) {
        return entry.content.length;
      }
    }
    return Number(entry.size || 0);
  }

  function formatSize(bytes) {
    const n = Number(bytes || 0);
    if (n < 1024) return `${n} 字节`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const pad = (v) => String(v).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function computeVfsStats() {
    const vfs = window.Win95.vfs;
    let fileCount = 0;
    let dirCount = 0;
    let totalBytes = 0;

    function walk(dirPath) {
      const items = vfs.listDir(dirPath);
      for (const item of items) {
        if (item.type === 'dir') {
          dirCount += 1;
          walk(item.path);
        } else {
          fileCount += 1;
          totalBytes += getByteSize(item);
        }
      }
    }

    walk('C:');
    const trashItems = vfs.listTrash();
    return {
      fileCount,
      dirCount,
      totalBytes,
      trashCount: trashItems.length
    };
  }

  /* ============================================================
     APP 1: My Computer / File Explorer (appId: 'explorer')
     ============================================================ */
  function launchExplorer(params) {
    const vfs = window.Win95.vfs;
    const p = params || {};

    function resolveInitialLocation(raw) {
      if (!raw) return 'MY_COMPUTER';
      const trimmed = String(raw).trim();
      const upper = trimmed.toUpperCase();
      if (upper === 'MY_COMPUTER' || trimmed === '我的电脑') return 'MY_COMPUTER';
      if (upper === 'CONTROL_PANEL' || trimmed === '控制面板') return 'CONTROL_PANEL';
      const norm = vfs.normalizePath(trimmed);
      const st = vfs.stat(norm);
      if (st && st.type === 'dir') return st.path;
      return 'MY_COMPUTER';
    }

    let currentLocation = resolveInitialLocation(p.path);
    let viewMode = 'icons'; // 'icons' | 'details'
    let selectedKey = null; // path (for VFS) or item id (for MY_COMPUTER)
    let sortField = 'name'; // 'name' | 'type' | 'size' | 'modified'
    let sortAsc = true;
    let win = null;

    function isSpecialLocation(loc) {
      return loc === 'MY_COMPUTER' || loc === 'CONTROL_PANEL';
    }

    function getLocationTitle(loc) {
      if (loc === 'MY_COMPUTER') return '我的电脑';
      if (loc === 'CONTROL_PANEL') return '控制面板';
      if (loc.toLowerCase() === 'c:') return '本地磁盘 (C:)';
      return vfs.baseNameOf(loc);
    }

    function getLocationIcon(loc) {
      if (loc === 'MY_COMPUTER') return 'computer';
      if (loc === 'CONTROL_PANEL') return 'control-panel';
      if (loc.toLowerCase() === 'c:') return 'drive-c';
      return 'folder-open';
    }

    function getAddressDisplay(loc) {
      if (loc === 'MY_COMPUTER') return '我的电脑';
      if (loc === 'CONTROL_PANEL') return '控制面板';
      if (loc.toLowerCase() === 'c:') return 'C:\\';
      return loc;
    }

    const MY_COMPUTER_ITEMS = [
      {
        id: 'mc-drive-c',
        name: '本地磁盘 (C:)',
        icon: 'drive-c',
        typeLabel: '本地磁盘',
        desc: '虚拟系统驱动器 (localStorage)',
        onOpen: () => navigate('C:')
      },
      {
        id: 'mc-desktop',
        name: '桌面 (Desktop)',
        icon: 'folder',
        typeLabel: '系统文件夹',
        desc: 'C:\\Desktop',
        onOpen: () => navigate('C:\\Desktop')
      },
      {
        id: 'mc-control-panel',
        name: '控制面板',
        icon: 'control-panel',
        typeLabel: '系统文件夹',
        desc: '更改桌面壁纸颜色与查看系统信息',
        onOpen: () => navigate('CONTROL_PANEL')
      },
      {
        id: 'mc-dos',
        name: 'MS-DOS 方式',
        icon: 'dos',
        typeLabel: 'MS-DOS 应用程序',
        desc: '启动 Windows 95 命令提示符',
        onOpen: () => window.Win95.launchApp('dos')
      }
    ];

    // Build root container
    const root = document.createElement('div');
    root.className = 'exp-app';

    // 1. Menu Bar
    const menuBar = window.Win95.ui.createMenuBar([
      {
        id: 'exp-file',
        label: '文件(F)',
        items: () => {
          const inVfs = !isSpecialLocation(currentLocation);
          return [
            {
              label: '新建文件夹',
              actionId: 'exp-new-folder',
              disabled: !inVfs,
              onClick: () => handleNewFolder()
            },
            {
              label: '新建文本文档',
              actionId: 'exp-new-file',
              disabled: !inVfs,
              onClick: () => handleNewTextFile()
            },
            { separator: true },
            {
              label: '关闭(C)',
              actionId: 'exp-close',
              shortcut: 'Alt+F4',
              onClick: () => {
                if (win) win.close();
              }
            }
          ];
        }
      },
      {
        id: 'exp-edit',
        label: '编辑(E)',
        items: () => {
          const hasVfsSelection = !isSpecialLocation(currentLocation) && Boolean(getSelectedVfsEntry());
          return [
            {
              label: '重命名',
              actionId: 'exp-rename',
              shortcut: 'F2',
              disabled: !hasVfsSelection,
              onClick: () => handleRenameSelected()
            },
            {
              label: '删除',
              actionId: 'exp-delete',
              shortcut: 'Del',
              disabled: !hasVfsSelection,
              onClick: () => handleDeleteSelected()
            }
          ];
        }
      },
      {
        id: 'exp-view',
        label: '查看(V)',
        items: () => [
          {
            label: '大图标',
            actionId: 'exp-view-icons',
            checked: viewMode === 'icons',
            onClick: () => {
              viewMode = 'icons';
              render();
            }
          },
          {
            label: '详细信息',
            actionId: 'exp-view-details',
            checked: viewMode === 'details',
            onClick: () => {
              viewMode = 'details';
              render();
            }
          },
          { separator: true },
          {
            label: '刷新',
            actionId: 'exp-refresh',
            shortcut: 'F5',
            onClick: () => render()
          }
        ]
      },
      {
        id: 'exp-help',
        label: '帮助(H)',
        items: () => [
          {
            label: '关于 Windows 95',
            actionId: 'exp-about',
            onClick: () => {
              window.Win95.dialog.about({
                title: '关于 Windows 95',
                appName: 'Microsoft Windows 95 资源管理器',
                icon: 'win95-flag',
                lines: [
                  '版本 4.00.950 (复古高还原单文件版)',
                  '我的电脑与虚拟文件系统浏览器',
                  '版权所有 (C) 1995 Classic Retro Edition'
                ]
              });
            }
          }
        ]
      }
    ]);

    // 2. Classic Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'exp-toolbar';
    toolbar.innerHTML = `
      <button type="button" class="exp-tool-btn" data-exp-up title="向上一级">
        <span class="exp-tool-icon">${toolbarSvg('up')}</span>
        <span>向上</span>
      </button>
      <button type="button" class="exp-tool-btn" data-exp-refresh title="刷新 (F5)">
        <span class="exp-tool-icon">${toolbarSvg('refresh')}</span>
        <span>刷新</span>
      </button>
      <span class="exp-tool-sep" aria-hidden="true"></span>
      <button type="button" class="exp-tool-btn" data-exp-new-folder title="在当前目录新建文件夹">
        <span class="exp-tool-icon">${toolbarSvg('new-folder')}</span>
        <span>新建文件夹</span>
      </button>
      <button type="button" class="exp-tool-btn" data-exp-new-file title="在当前目录新建文本文档">
        <span class="exp-tool-icon">${toolbarSvg('new-file')}</span>
        <span>新建文本</span>
      </button>
      <span class="exp-tool-sep" aria-hidden="true"></span>
      <button type="button" class="exp-tool-btn" data-exp-delete title="将选中项放入回收站 (Del)">
        <span class="exp-tool-icon">${toolbarSvg('delete')}</span>
        <span>删除</span>
      </button>
    `;

    const btnUp = toolbar.querySelector('[data-exp-up]');
    const btnRefresh = toolbar.querySelector('[data-exp-refresh]');
    const btnNewFolder = toolbar.querySelector('[data-exp-new-folder]');
    const btnNewFile = toolbar.querySelector('[data-exp-new-file]');
    const btnDelete = toolbar.querySelector('[data-exp-delete]');

    // 3. Address Bar
    const addressBar = document.createElement('div');
    addressBar.className = 'exp-addressbar';
    addressBar.innerHTML = `
      <label class="exp-address-label">地址(D):</label>
      <div class="exp-address-wrap">
        <span class="exp-address-icon" data-exp-addr-icon></span>
        <input type="text" class="win95-field exp-address-input" data-exp-address spellcheck="false" autocomplete="off" />
      </div>
    `;
    const addrIconEl = addressBar.querySelector('[data-exp-addr-icon]');
    const addrInput = addressBar.querySelector('[data-exp-address]');

    // 4. Viewport
    const viewport = document.createElement('div');
    viewport.className = 'exp-viewport';
    viewport.setAttribute('tabindex', '0');

    // 5. Status Bar
    const statusBar = document.createElement('div');
    statusBar.className = 'win95-statusbar';
    statusBar.innerHTML = `
      <div class="win95-status-pane exp-status-main" data-exp-status-main></div>
      <div class="win95-status-pane exp-status-side" data-exp-status-side></div>
    `;
    const statusMain = statusBar.querySelector('[data-exp-status-main]');
    const statusSide = statusBar.querySelector('[data-exp-status-side]');

    root.appendChild(menuBar);
    root.appendChild(toolbar);
    root.appendChild(addressBar);
    root.appendChild(viewport);
    root.appendChild(statusBar);

    function getCurrentEntries() {
      if (isSpecialLocation(currentLocation)) return [];
      const list = vfs.listDir(currentLocation).map((entry) => ({
        ...entry,
        byteSize: getByteSize(entry),
        typeLabel: getEntryTypeLabel(entry)
      }));

      list.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
        let cmp = 0;
        if (sortField === 'name') {
          cmp = a.name.localeCompare(b.name, 'zh-CN');
        } else if (sortField === 'type') {
          cmp = a.typeLabel.localeCompare(b.typeLabel, 'zh-CN');
        } else if (sortField === 'size') {
          cmp = a.byteSize - b.byteSize;
        } else if (sortField === 'modified') {
          cmp = String(a.modified || '').localeCompare(String(b.modified || ''));
        }
        if (cmp === 0) cmp = a.name.localeCompare(b.name, 'zh-CN');
        return sortAsc ? cmp : -cmp;
      });
      return list;
    }

    function getSelectedVfsEntry() {
      if (!selectedKey || isSpecialLocation(currentLocation)) return null;
      const entries = vfs.listDir(currentLocation);
      return entries.find((e) => e.path.toLowerCase() === selectedKey.toLowerCase()) || null;
    }

    function syncChrome() {
      const title = getLocationTitle(currentLocation);
      const icon = getLocationIcon(currentLocation);
      if (win) {
        win.setTitle(title);
        win.setIcon(icon);
      }
      addrIconEl.innerHTML = window.Win95.icons.get(icon, 16);
      if (document.activeElement !== addrInput) {
        addrInput.value = getAddressDisplay(currentLocation);
      }
      syncToolbarState();
    }

    function syncToolbarState() {
      const inVfs = !isSpecialLocation(currentLocation);
      btnUp.disabled = currentLocation === 'MY_COMPUTER';
      btnNewFolder.disabled = !inVfs;
      btnNewFile.disabled = !inVfs;
      btnDelete.disabled = !inVfs || !getSelectedVfsEntry();
    }

    function updateStatusBar(vfsEntries) {
      if (currentLocation === 'MY_COMPUTER') {
        const sel = MY_COMPUTER_ITEMS.find((i) => i.id === selectedKey);
        if (sel) {
          statusMain.textContent = `已选定: ${sel.name}`;
          statusSide.textContent = sel.desc;
        } else {
          statusMain.textContent = `${MY_COMPUTER_ITEMS.length} 个对象`;
          statusSide.textContent = '我的电脑';
        }
        return;
      }

      if (currentLocation === 'CONTROL_PANEL') {
        const stats = computeVfsStats();
        statusMain.textContent = '控制面板 — 外观壁纸与系统信息';
        statusSide.textContent = `已用 ${formatSize(stats.totalBytes)}`;
        return;
      }

      const entries = vfsEntries || getCurrentEntries();
      const totalBytes = entries.reduce((sum, item) => sum + (item.type === 'file' ? item.byteSize : 0), 0);
      const sel = entries.find((e) => selectedKey && e.path.toLowerCase() === selectedKey.toLowerCase());

      if (sel) {
        statusMain.textContent = `已选定 1 个对象: ${sel.name}`;
        statusSide.textContent = sel.type === 'dir' ? '文件夹' : `${sel.typeLabel} (${formatSize(sel.byteSize)})`;
      } else {
        statusMain.textContent = `${entries.length} 个对象`;
        statusSide.textContent = `总计 ${formatSize(totalBytes)}`;
      }
    }

    function syncSelectionDom() {
      viewport.querySelectorAll('[data-exp-item-key]').forEach((el) => {
        const k = el.dataset.expItemKey;
        const isSel = selectedKey !== null && k.toLowerCase() === selectedKey.toLowerCase();
        el.classList.toggle('exp-selected', isSel);
      });
      syncToolbarState();
      updateStatusBar();
    }

    function navigate(nextLoc) {
      currentLocation = nextLoc;
      selectedKey = null;
      addrInput.value = getAddressDisplay(currentLocation);
      render();
    }

    function navigateUp() {
      if (currentLocation === 'MY_COMPUTER') return;
      if (currentLocation === 'CONTROL_PANEL' || currentLocation.toLowerCase() === 'c:') {
        navigate('MY_COMPUTER');
        return;
      }
      const parent = vfs.parentOf(currentLocation);
      navigate(parent || 'MY_COMPUTER');
    }

    function handleAddressSubmit() {
      const raw = addrInput.value.trim();
      if (!raw) {
        addrInput.value = getAddressDisplay(currentLocation);
        return;
      }
      const upper = raw.toUpperCase();
      if (upper === 'MY_COMPUTER' || raw === '我的电脑') {
        navigate('MY_COMPUTER');
        viewport.focus();
        return;
      }
      if (upper === 'CONTROL_PANEL' || raw === '控制面板') {
        navigate('CONTROL_PANEL');
        viewport.focus();
        return;
      }

      const cwd = isSpecialLocation(currentLocation) ? 'C:\\' : currentLocation;
      const norm = vfs.normalizePath(raw, cwd);
      const st = vfs.stat(norm);
      if (st && st.type === 'dir') {
        navigate(st.path);
        viewport.focus();
        return;
      }
      if (st && st.type === 'file') {
        addrInput.value = getAddressDisplay(currentLocation);
        window.Win95.openFile(st.path);
        return;
      }

      window.Win95.dialog.alert({
        title: '地址栏',
        message: `找不到路径“${raw}”。请检查路径拼写是否正确。`,
        icon: 'warning'
      });
      addrInput.value = getAddressDisplay(currentLocation);
    }

    function handleNewFolder() {
      if (isSpecialLocation(currentLocation)) return;
      const base = '新建文件夹';
      let candidate = `${currentLocation}\\${base}`;
      let idx = 2;
      while (vfs.exists(candidate)) {
        candidate = `${currentLocation}\\${base} (${idx})`;
        idx += 1;
      }
      if (vfs.mkdir(candidate)) {
        const st = vfs.stat(candidate);
        selectedKey = st ? st.path : candidate;
        render();
      }
    }

    function handleNewTextFile() {
      if (isSpecialLocation(currentLocation)) return;
      const created = vfs.createUniqueFile(currentLocation, '新建文本文档', '.txt', '');
      if (created) {
        selectedKey = created.path;
        render();
      }
    }

    async function handleRenameSelected() {
      const entry = getSelectedVfsEntry();
      if (!entry) return;
      if (PROTECTED_KEYS.has(entry.path.toLowerCase())) {
        await window.Win95.dialog.alert({
          title: '重命名',
          message: `“${entry.name}”是受保护的系统文件夹，无法重命名。`,
          icon: 'warning'
        });
        return;
      }

      const nextName = await window.Win95.dialog.prompt({
        title: '重命名',
        message: `请输入“${entry.name}”的新名称：`,
        icon: getEntryIcon(entry),
        defaultValue: entry.name,
        okText: '确定',
        cancelText: '取消'
      });

      if (nextName === null) return;
      const cleaned = nextName.trim();
      if (!cleaned || cleaned === entry.name) return;

      const renamed = vfs.renameEntry(entry.path, cleaned);
      if (!renamed) {
        await window.Win95.dialog.alert({
          title: '重命名失败',
          message: `无法将“${entry.name}”重命名为“${cleaned}”。名称可能包含非法字符或与现有项目重名。`,
          icon: 'error'
        });
        return;
      }
      selectedKey = renamed.path;
      render();
    }

    async function handleDeleteSelected() {
      const entry = getSelectedVfsEntry();
      if (!entry) return;
      if (PROTECTED_KEYS.has(entry.path.toLowerCase())) {
        await window.Win95.dialog.alert({
          title: '确认文件删除',
          message: `“${entry.name}”是受保护的系统文件夹，无法删除。`,
          icon: 'warning'
        });
        return;
      }

      const kind = entry.type === 'dir' ? '文件夹' : '文件';
      const ok = await window.Win95.dialog.confirm({
        title: `确认${kind}删除`,
        message: `确实要将${kind}“${entry.name}”放入回收站吗？`,
        icon: 'warning',
        okText: '是(Y)',
        cancelText: '否(N)'
      });
      if (!ok) return;

      const removed = vfs.deleteEntry(entry.path, { toTrash: true });
      if (removed) {
        selectedKey = null;
        render();
      }
    }

    function openSelectedItem() {
      if (!selectedKey) return;
      if (currentLocation === 'MY_COMPUTER') {
        const item = MY_COMPUTER_ITEMS.find((i) => i.id === selectedKey);
        if (item) item.onOpen();
        return;
      }
      const entry = getSelectedVfsEntry();
      if (!entry) return;
      if (entry.type === 'dir') {
        navigate(entry.path);
      } else {
        window.Win95.openFile(entry.path);
      }
    }

    function renderMyComputer() {
      viewport.classList.remove('exp-viewport-cp');
      viewport.innerHTML = '';

      if (viewMode === 'details') {
        const table = document.createElement('table');
        table.className = 'exp-details-table';
        table.innerHTML = `
          <thead class="exp-details-thead">
            <tr>
              <th class="exp-th" style="width:42%;">名称</th>
              <th class="exp-th" style="width:24%;">类型</th>
              <th class="exp-th" style="width:34%;">说明</th>
            </tr>
          </thead>
          <tbody></tbody>
        `;
        const tbody = table.querySelector('tbody');
        for (const item of MY_COMPUTER_ITEMS) {
          const tr = document.createElement('tr');
          tr.className = 'exp-tr' + (selectedKey === item.id ? ' exp-selected' : '');
          tr.dataset.expItemKey = item.id;
          tr.dataset.expItem = item.id;
          tr.innerHTML = `
            <td class="exp-td">
              <div class="exp-td-name">
                <span class="exp-td-icon">${window.Win95.icons.get(item.icon, 16)}</span>
                <span class="exp-td-text">${escapeHtml(item.name)}</span>
              </div>
            </td>
            <td class="exp-td">${escapeHtml(item.typeLabel)}</td>
            <td class="exp-td">${escapeHtml(item.desc)}</td>
          `;
          tr.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedKey = item.id;
            syncSelectionDom();
            viewport.focus();
          });
          tr.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            item.onOpen();
          });
          tbody.appendChild(tr);
        }
        viewport.appendChild(table);
        return;
      }

      const grid = document.createElement('div');
      grid.className = 'exp-icon-grid';
      for (const item of MY_COMPUTER_ITEMS) {
        const card = document.createElement('div');
        card.className = 'exp-icon-item' + (selectedKey === item.id ? ' exp-selected' : '');
        card.dataset.expItemKey = item.id;
        card.dataset.expItem = item.id;
        card.innerHTML = `
          <div class="exp-icon-glyph">${window.Win95.icons.get(item.icon, 32)}</div>
          <div class="exp-icon-label">${escapeHtml(item.name)}</div>
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedKey = item.id;
          syncSelectionDom();
          viewport.focus();
        });
        card.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          item.onOpen();
        });
        grid.appendChild(card);
      }
      viewport.appendChild(grid);
    }

    function syncControlPanelWallpaper() {
      const currentColor = (
        window.Win95.desktop && typeof window.Win95.desktop.getWallpaper === 'function'
          ? window.Win95.desktop.getWallpaper()
          : '#008080'
      ).toLowerCase();

      const monitorScreen = viewport.querySelector('[data-exp-cp-screen]');
      const caption = viewport.querySelector('[data-exp-cp-color-label]');
      if (monitorScreen) {
        monitorScreen.style.backgroundColor = currentColor;
      }
      if (caption) {
        caption.textContent = currentColor.toUpperCase();
      }
      viewport.querySelectorAll('.exp-cp-swatch').forEach((btn) => {
        const isAct = (btn.dataset.color || '').toLowerCase() === currentColor;
        btn.classList.toggle('exp-swatch-active', isAct);
        btn.setAttribute('aria-pressed', String(isAct));
      });
    }

    function renderControlPanel() {
      viewport.classList.add('exp-viewport-cp');
      viewport.innerHTML = '';

      const wallpapers =
        (window.Win95.desktop && Array.isArray(window.Win95.desktop.WALLPAPERS)
          ? window.Win95.desktop.WALLPAPERS
          : [
              { id: 'teal', name: '经典青绿 (#008080)', color: '#008080' },
              { id: 'slate', name: '经典蓝灰 (#3A6EA5)', color: '#3a6ea5' }
            ]);
      const activeColor = (
        window.Win95.desktop && typeof window.Win95.desktop.getWallpaper === 'function'
          ? window.Win95.desktop.getWallpaper()
          : '#008080'
      ).toLowerCase();

      const stats = computeVfsStats();
      const quotaBytes = 64 * 1024; // 64 KB visual gauge for retro feel
      const pct = Math.max(4, Math.min(100, Math.round((stats.totalBytes / quotaBytes) * 100)));

      const wrap = document.createElement('div');
      wrap.className = 'exp-cp-wrap';
      wrap.innerHTML = `
        <div class="exp-cp-header">
          <div class="exp-cp-header-icon">${window.Win95.icons.get('control-panel', 32)}</div>
          <div>
            <div class="exp-cp-header-title">Windows 95 控制面板</div>
            <div class="exp-cp-header-desc">自定义桌面背景颜色、查看系统配置并管理虚拟磁盘 (C:)</div>
          </div>
        </div>

        <fieldset class="exp-cp-group">
          <legend class="exp-cp-legend">显示属性 — 复古桌面壁纸颜色</legend>
          <div class="exp-cp-wallpaper-layout">
            <div class="exp-cp-monitor-box">
              <div class="exp-cp-monitor">
                <div class="exp-cp-monitor-screen" data-exp-cp-screen style="background:${escapeHtml(activeColor)};">
                  <div class="exp-cp-mini-win"><div class="exp-cp-mini-title"></div></div>
                  <div class="exp-cp-mini-bar"></div>
                </div>
              </div>
              <div class="exp-cp-monitor-stand"></div>
              <div class="exp-cp-monitor-caption" data-exp-cp-color-label>${escapeHtml(activeColor.toUpperCase())}</div>
            </div>
            <div class="exp-cp-swatches" data-exp-swatches></div>
          </div>
        </fieldset>

        <fieldset class="exp-cp-group">
          <legend class="exp-cp-legend">系统信息</legend>
          <div class="exp-cp-sysgrid">
            <div class="exp-cp-sys-badge">${window.Win95.icons.get('win95-flag', 32)}</div>
            <div class="exp-cp-sys-rows">
              <div class="exp-cp-sys-row">
                <span class="exp-cp-sys-key">操作系统：</span>
                <span class="exp-cp-sys-val">Microsoft Windows 95 (4.00.950)</span>
              </div>
              <div class="exp-cp-sys-row">
                <span class="exp-cp-sys-key">虚拟磁盘 (C:)：</span>
                <span class="exp-cp-sys-val">${stats.fileCount} 个文件，${stats.dirCount} 个文件夹</span>
              </div>
              <div class="exp-cp-sys-row">
                <span class="exp-cp-sys-key">已用存储空间：</span>
                <span class="exp-cp-sys-val">${formatSize(stats.totalBytes)}（回收站 ${stats.trashCount} 项）</span>
              </div>
              <div class="exp-cp-sys-row">
                <span class="exp-cp-sys-key">当前显示分辨率：</span>
                <span class="exp-cp-sys-val">${window.innerWidth} × ${window.innerHeight}</span>
              </div>
              <div class="exp-cp-disk-bar" title="虚拟磁盘占用示意">
                <div class="exp-cp-disk-fill" style="width:${pct}%;"></div>
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset class="exp-cp-group">
          <legend class="exp-cp-legend">虚拟文件系统维护</legend>
          <div class="exp-cp-maint">
            <div class="exp-cp-maint-text">
              将虚拟驱动器 (C:) 恢复为出厂初始目录与示例文件，同时清空回收站。
            </div>
            <button type="button" class="win95-btn" data-exp-reset-vfs>重置虚拟文件系统</button>
          </div>
        </fieldset>
      `;

      const swatchesEl = wrap.querySelector('[data-exp-swatches]');
      for (const wp of wallpapers) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isAct = wp.color.toLowerCase() === activeColor;
        btn.className = 'exp-cp-swatch' + (isAct ? ' exp-swatch-active' : '');
        btn.dataset.color = wp.color;
        btn.dataset.wallpaperId = wp.id;
        btn.setAttribute('aria-pressed', String(isAct));
        btn.innerHTML = `
          <span class="exp-cp-swatch-chip" style="background:${escapeHtml(wp.color)};"></span>
          <span class="exp-cp-swatch-name">${escapeHtml(wp.name)}</span>
        `;
        btn.addEventListener('click', () => {
          if (window.Win95.desktop && typeof window.Win95.desktop.setWallpaper === 'function') {
            window.Win95.desktop.setWallpaper(wp.color);
          }
          syncControlPanelWallpaper();
        });
        swatchesEl.appendChild(btn);
      }

      const resetBtn = wrap.querySelector('[data-exp-reset-vfs]');
      resetBtn.addEventListener('click', async () => {
        const ok = await window.Win95.dialog.confirm({
          title: '重置虚拟文件系统',
          message: '确定要重置虚拟磁盘 (C:) 吗？所有新建或修改的文件与回收站内容都将恢复为初始默认状态。',
          icon: 'warning',
          okText: '是(Y)',
          cancelText: '否(N)'
        });
        if (!ok) return;
        vfs.reset();
        await window.Win95.dialog.alert({
          title: '控制面板',
          message: '虚拟文件系统已成功恢复为 Windows 95 初始状态。',
          icon: 'info'
        });
      });

      viewport.appendChild(wrap);
    }

    function renderVfsDirectory() {
      viewport.classList.remove('exp-viewport-cp');
      viewport.innerHTML = '';

      const entries = getCurrentEntries();
      if (selectedKey && !entries.some((e) => e.path.toLowerCase() === selectedKey.toLowerCase())) {
        selectedKey = null;
      }

      if (entries.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'exp-empty-state';
        empty.innerHTML = `
          <div>此文件夹为空。</div>
          <div class="exp-empty-sub">可使用上方工具栏新建文件夹或文本文档。</div>
        `;
        viewport.appendChild(empty);
        updateStatusBar(entries);
        return;
      }

      if (viewMode === 'details') {
        const sortArrow = (field) => {
          if (sortField !== field) return '';
          return `<span class="exp-sort-mark">${sortAsc ? '▲' : '▼'}</span>`;
        };

        const table = document.createElement('table');
        table.className = 'exp-details-table';
        table.innerHTML = `
          <thead class="exp-details-thead">
            <tr>
              <th class="exp-th exp-th-sortable" data-sort="name" style="width:40%;">名称${sortArrow('name')}</th>
              <th class="exp-th exp-th-sortable" data-sort="type" style="width:22%;">类型${sortArrow('type')}</th>
              <th class="exp-th exp-th-sortable exp-th-right" data-sort="size" style="width:16%;">大小${sortArrow('size')}</th>
              <th class="exp-th exp-th-sortable" data-sort="modified" style="width:22%;">修改日期${sortArrow('modified')}</th>
            </tr>
          </thead>
          <tbody></tbody>
        `;

        table.querySelectorAll('[data-sort]').forEach((th) => {
          th.addEventListener('click', (e) => {
            e.stopPropagation();
            const field = th.dataset.sort;
            if (sortField === field) {
              sortAsc = !sortAsc;
            } else {
              sortField = field;
              sortAsc = true;
            }
            render();
          });
        });

        const tbody = table.querySelector('tbody');
        for (const entry of entries) {
          const isSel = selectedKey !== null && entry.path.toLowerCase() === selectedKey.toLowerCase();
          const tr = document.createElement('tr');
          tr.className = 'exp-tr' + (isSel ? ' exp-selected' : '');
          tr.dataset.expItemKey = entry.path;
          tr.dataset.path = entry.path;
          tr.dataset.type = entry.type;
          tr.innerHTML = `
            <td class="exp-td">
              <div class="exp-td-name">
                <span class="exp-td-icon">${window.Win95.icons.get(getEntryIcon(entry), 16)}</span>
                <span class="exp-td-text">${escapeHtml(entry.name)}</span>
              </div>
            </td>
            <td class="exp-td">${escapeHtml(entry.typeLabel)}</td>
            <td class="exp-td exp-td-right">${entry.type === 'dir' ? '' : escapeHtml(formatSize(entry.byteSize))}</td>
            <td class="exp-td">${escapeHtml(formatDateTime(entry.modified))}</td>
          `;
          tr.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedKey = entry.path;
            syncSelectionDom();
            viewport.focus();
          });
          tr.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            if (entry.type === 'dir') {
              navigate(entry.path);
            } else {
              window.Win95.openFile(entry.path);
            }
          });
          tbody.appendChild(tr);
        }

        viewport.appendChild(table);
        updateStatusBar(entries);
        return;
      }

      const grid = document.createElement('div');
      grid.className = 'exp-icon-grid';
      for (const entry of entries) {
        const isSel = selectedKey !== null && entry.path.toLowerCase() === selectedKey.toLowerCase();
        const item = document.createElement('div');
        item.className = 'exp-icon-item' + (isSel ? ' exp-selected' : '');
        item.dataset.expItemKey = entry.path;
        item.dataset.path = entry.path;
        item.dataset.type = entry.type;
        item.innerHTML = `
          <div class="exp-icon-glyph">${window.Win95.icons.get(getEntryIcon(entry), 32)}</div>
          <div class="exp-icon-label">${escapeHtml(entry.name)}</div>
        `;
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedKey = entry.path;
          syncSelectionDom();
          viewport.focus();
        });
        item.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          if (entry.type === 'dir') {
            navigate(entry.path);
          } else {
            window.Win95.openFile(entry.path);
          }
        });
        grid.appendChild(item);
      }
      viewport.appendChild(grid);
      updateStatusBar(entries);
    }

    function ensureCurrentLocationValid() {
      if (isSpecialLocation(currentLocation)) return;
      let candidate = currentLocation;
      while (candidate) {
        const st = vfs.stat(candidate);
        if (st && st.type === 'dir') {
          currentLocation = st.path;
          return;
        }
        candidate = vfs.parentOf(candidate);
      }
      currentLocation = 'MY_COMPUTER';
      selectedKey = null;
    }

    function render() {
      ensureCurrentLocationValid();
      if (currentLocation === 'MY_COMPUTER') {
        renderMyComputer();
        updateStatusBar();
      } else if (currentLocation === 'CONTROL_PANEL') {
        renderControlPanel();
        updateStatusBar();
      } else {
        renderVfsDirectory();
      }
      syncChrome();
    }

    // Bind toolbar events
    btnUp.addEventListener('click', () => navigateUp());
    btnRefresh.addEventListener('click', () => render());
    btnNewFolder.addEventListener('click', () => handleNewFolder());
    btnNewFile.addEventListener('click', () => handleNewTextFile());
    btnDelete.addEventListener('click', () => handleDeleteSelected());

    // Bind address bar events
    addrInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddressSubmit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        addrInput.value = getAddressDisplay(currentLocation);
        viewport.focus();
      }
    });
    addrInput.addEventListener('focus', () => {
      addrInput.select();
    });

    // Clear selection on background click
    viewport.addEventListener('click', () => {
      if (currentLocation === 'CONTROL_PANEL') return;
      if (selectedKey !== null) {
        selectedKey = null;
        syncSelectionDom();
      }
    });

    // Keyboard shortcuts when viewport is focused
    viewport.addEventListener('keydown', (e) => {
      if (currentLocation === 'CONTROL_PANEL') return;
      if (e.key === 'Enter') {
        e.preventDefault();
        openSelectedItem();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        navigateUp();
      } else if (e.key === 'F2' && !isSpecialLocation(currentLocation)) {
        e.preventDefault();
        handleRenameSelected();
      } else if (e.key === 'Delete' && !isSpecialLocation(currentLocation)) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'F5') {
        e.preventDefault();
        render();
      }
    });

    // Live VFS synchronization
    const unsubVfs = vfs.onChange(() => {
      if (currentLocation !== 'MY_COMPUTER') {
        render();
      }
    });

    win = window.Win95.wm.open({
      appId: 'explorer',
      title: getLocationTitle(currentLocation),
      icon: getLocationIcon(currentLocation),
      width: 560,
      height: 390,
      minWidth: 360,
      minHeight: 260,
      resizable: true,
      maximizable: true,
      contentEl: root,
      onFocus: () => {
        if (currentLocation === 'CONTROL_PANEL') {
          syncControlPanelWallpaper();
        }
      },
      onClose: () => {
        if (typeof unsubVfs === 'function') unsubVfs();
        if (menuBar && typeof menuBar._cleanup === 'function') menuBar._cleanup();
      }
    });

    render();
    return win;
  }

  /* ============================================================
     APP 2: Recycle Bin (appId: 'recycle')
     ============================================================ */
  function launchRecycleBin() {
    const vfs = window.Win95.vfs;

    // Prevent listener leak if single-instance Recycle Bin is already open
    const existing = window.Win95.wm.listWindows().find((w) => w.appId === 'recycle');
    if (existing) {
      window.Win95.wm.restore(existing.id);
      return window.Win95.wm.getWindow(existing.id);
    }

    let selectedTrashId = null;
    let win = null;

    const root = document.createElement('div');
    root.className = 'exp-app';

    const menuBar = window.Win95.ui.createMenuBar([
      {
        id: 'recycle-file',
        label: '文件(F)',
        items: () => {
          const items = vfs.listTrash();
          const hasSel = Boolean(selectedTrashId && items.some((t) => t.id === selectedTrashId));
          return [
            {
              label: '还原选中项(R)',
              actionId: 'recycle-menu-restore',
              disabled: !hasSel,
              onClick: () => handleRestoreSelected()
            },
            {
              label: '清空回收站(B)',
              actionId: 'recycle-menu-empty',
              disabled: items.length === 0,
              onClick: () => handleEmptyTrash()
            },
            { separator: true },
            {
              label: '关闭(C)',
              actionId: 'recycle-menu-close',
              shortcut: 'Alt+F4',
              onClick: () => {
                if (win) win.close();
              }
            }
          ];
        }
      },
      {
        id: 'recycle-view',
        label: '查看(V)',
        items: () => [
          {
            label: '刷新',
            actionId: 'recycle-menu-refresh',
            shortcut: 'F5',
            onClick: () => render()
          }
        ]
      }
    ]);

    const toolbar = document.createElement('div');
    toolbar.className = 'exp-toolbar';
    toolbar.innerHTML = `
      <button type="button" class="exp-tool-btn" data-recycle-restore title="将选中项还原到原位置">
        <span class="exp-tool-icon">${toolbarSvg('restore')}</span>
        <span>还原选中项</span>
      </button>
      <button type="button" class="exp-tool-btn" data-recycle-empty title="永久清空回收站">
        <span class="exp-tool-icon">${toolbarSvg('empty-trash')}</span>
        <span>清空回收站</span>
      </button>
      <span class="exp-tool-sep" aria-hidden="true"></span>
      <button type="button" class="exp-tool-btn" data-recycle-refresh title="刷新">
        <span class="exp-tool-icon">${toolbarSvg('refresh')}</span>
        <span>刷新</span>
      </button>
    `;

    const btnRestore = toolbar.querySelector('[data-recycle-restore]');
    const btnEmpty = toolbar.querySelector('[data-recycle-empty]');
    const btnRefresh = toolbar.querySelector('[data-recycle-refresh]');

    const viewport = document.createElement('div');
    viewport.className = 'exp-viewport';
    viewport.setAttribute('tabindex', '0');

    const statusBar = document.createElement('div');
    statusBar.className = 'win95-statusbar';
    statusBar.innerHTML = `
      <div class="win95-status-pane exp-status-main" data-recycle-status-main></div>
      <div class="win95-status-pane exp-status-side" data-recycle-status-side></div>
    `;
    const statusMain = statusBar.querySelector('[data-recycle-status-main]');
    const statusSide = statusBar.querySelector('[data-recycle-status-side]');

    root.appendChild(menuBar);
    root.appendChild(toolbar);
    root.appendChild(viewport);
    root.appendChild(statusBar);

    function handleRestoreSelected() {
      if (!selectedTrashId) return;
      const restored = vfs.restoreTrash(selectedTrashId);
      if (restored) {
        selectedTrashId = null;
        render();
      }
    }

    async function handleEmptyTrash() {
      const items = vfs.listTrash();
      if (items.length === 0) return;
      const ok = await window.Win95.dialog.confirm({
        title: '确认清空回收站',
        message: `确定要永久删除回收站中的这 ${items.length} 个项目吗？此操作无法撤销。`,
        icon: 'warning',
        okText: '是(Y)',
        cancelText: '否(N)'
      });
      if (!ok) return;
      selectedTrashId = null;
      vfs.emptyTrash();
    }

    function syncControls(items) {
      const sel = items.find((t) => t.id === selectedTrashId) || null;
      btnRestore.disabled = !sel;
      btnEmpty.disabled = items.length === 0;

      if (win) {
        win.setIcon(items.length > 0 ? 'recycle-full' : 'recycle-empty');
      }

      if (sel) {
        const origin = vfs.parentOf(sel.originalPath) || 'C:\\';
        statusMain.textContent = `已选定: ${sel.name}`;
        statusSide.textContent = `原位置: ${origin === 'C:' ? 'C:\\' : origin}`;
      } else {
        statusMain.textContent = `${items.length} 个对象`;
        statusSide.textContent = items.length > 0 ? '回收站 (含项目)' : '回收站 (空)';
      }
    }

    function syncRowSelection(items) {
      viewport.querySelectorAll('[data-trash-id]').forEach((row) => {
        row.classList.toggle('exp-selected', row.dataset.trashId === selectedTrashId);
      });
      syncControls(items);
    }

    function render() {
      const items = vfs.listTrash();
      if (selectedTrashId && !items.some((t) => t.id === selectedTrashId)) {
        selectedTrashId = null;
      }

      viewport.innerHTML = '';

      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'exp-empty-state';
        empty.innerHTML = `
          <div>${window.Win95.icons.get('recycle-empty', 32)}</div>
          <div>回收站是空的。</div>
          <div class="exp-empty-sub">在桌面或我的电脑中删除的文件会暂存于此，可随时还原。</div>
        `;
        viewport.appendChild(empty);
        syncControls(items);
        return;
      }

      const table = document.createElement('table');
      table.className = 'exp-details-table';
      table.innerHTML = `
        <thead class="exp-details-thead">
          <tr>
            <th class="exp-th" style="width:28%;">名称</th>
            <th class="exp-th" style="width:28%;">原位置</th>
            <th class="exp-th" style="width:18%;">类型</th>
            <th class="exp-th" style="width:26%;">删除时间</th>
          </tr>
        </thead>
        <tbody></tbody>
      `;
      const tbody = table.querySelector('tbody');

      for (const item of items) {
        const originDir = vfs.parentOf(item.originalPath) || 'C:';
        const originLabel = originDir.toLowerCase() === 'c:' ? 'C:\\' : originDir;
        const tr = document.createElement('tr');
        tr.className = 'exp-tr' + (selectedTrashId === item.id ? ' exp-selected' : '');
        tr.dataset.trashId = item.id;
        tr.innerHTML = `
          <td class="exp-td">
            <div class="exp-td-name">
              <span class="exp-td-icon">${window.Win95.icons.get(getEntryIcon(item), 16)}</span>
              <span class="exp-td-text">${escapeHtml(item.name)}</span>
            </div>
          </td>
          <td class="exp-td">${escapeHtml(originLabel)}</td>
          <td class="exp-td">${escapeHtml(getEntryTypeLabel(item))}</td>
          <td class="exp-td">${escapeHtml(formatDateTime(item.deletedAt))}</td>
        `;
        tr.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedTrashId = item.id;
          syncRowSelection(items);
          viewport.focus();
        });
        tr.addEventListener('dblclick', async (e) => {
          e.stopPropagation();
          selectedTrashId = item.id;
          syncRowSelection(items);
          const ok = await window.Win95.dialog.confirm({
            title: '还原项目',
            message: `是否将“${item.name}”还原到原位置（${originLabel}）？`,
            icon: 'info',
            okText: '还原(R)',
            cancelText: '取消'
          });
          if (ok) {
            handleRestoreSelected();
          }
        });
        tbody.appendChild(tr);
      }

      viewport.appendChild(table);
      syncControls(items);
    }

    btnRestore.addEventListener('click', () => handleRestoreSelected());
    btnEmpty.addEventListener('click', () => handleEmptyTrash());
    btnRefresh.addEventListener('click', () => render());

    viewport.addEventListener('click', () => {
      if (selectedTrashId !== null) {
        selectedTrashId = null;
        syncRowSelection(vfs.listTrash());
      }
    });

    viewport.addEventListener('keydown', (e) => {
      if (e.key === 'F5') {
        e.preventDefault();
        render();
      }
    });

    const unsubVfs = vfs.onChange(() => {
      render();
    });

    const initialIcon = vfs.listTrash().length > 0 ? 'recycle-full' : 'recycle-empty';
    win = window.Win95.wm.open({
      appId: 'recycle',
      title: '回收站',
      icon: initialIcon,
      width: 480,
      height: 320,
      minWidth: 320,
      minHeight: 220,
      resizable: true,
      maximizable: true,
      singleInstance: true,
      contentEl: root,
      onClose: () => {
        if (typeof unsubVfs === 'function') unsubVfs();
        if (menuBar && typeof menuBar._cleanup === 'function') menuBar._cleanup();
      }
    });

    render();
    return win;
  }

  // Register both built-in applications
  window.Win95.registerApp({
    id: 'explorer',
    name: '我的电脑',
    icon: 'computer',
    launch: launchExplorer
  });

  window.Win95.registerApp({
    id: 'recycle',
    name: '回收站',
    icon: 'recycle-empty',
    launch: launchRecycleBin
  });
})();
