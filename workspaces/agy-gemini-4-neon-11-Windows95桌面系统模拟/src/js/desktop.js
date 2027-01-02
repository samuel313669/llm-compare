(function () {
  window.Win95 = window.Win95 || {};

  const WALLPAPERS = [
    { id: 'teal', name: '经典青绿 (#008080)', color: '#008080' },
    { id: 'slate', name: '经典蓝灰 (#3A6EA5)', color: '#3a6ea5' },
    { id: 'navy', name: '深邃午夜蓝 (#003366)', color: '#003366' },
    { id: 'forest', name: '复古墨绿 (#1B4D3E)', color: '#1b4d3e' },
    { id: 'plum', name: '典雅紫褐 (#4B2E54)', color: '#4b2e54' },
    { id: 'brick', name: '复古砖红 (#6B2323)', color: '#6b2323' },
    { id: 'black', name: '纯黑终端 (#000000)', color: '#000000' }
  ];

  const BUILTIN_DESKTOP_ICONS = [
    { id: 'builtin-computer', appId: 'explorer', name: '我的电脑', icon: 'computer', params: { path: 'MY_COMPUTER' } },
    { id: 'builtin-notepad', appId: 'notepad', name: '记事本', icon: 'notepad' },
    { id: 'builtin-calculator', appId: 'calculator', name: '计算器', icon: 'calculator' },
    { id: 'builtin-paint', appId: 'paint', name: '画图', icon: 'paint' },
    { id: 'builtin-minesweeper', appId: 'minesweeper', name: '扫雷', icon: 'minesweeper' },
    { id: 'builtin-dos', appId: 'dos', name: 'MS-DOS 方式', icon: 'dos' },
    { id: 'builtin-recycle', appId: 'recycle', name: '回收站', icon: 'recycle-empty' }
  ];

  let selectedIds = new Set();
  let activeContextMenu = null;
  let renamingIconId = null;

  function getDesktopEl() {
    return document.getElementById('desktop');
  }

  function getIconsContainer() {
    return document.getElementById('desktop-icons');
  }

  function getContextLayer() {
    return document.getElementById('context-menu-layer');
  }

  function closeContextMenu() {
    if (activeContextMenu) {
      activeContextMenu.remove();
      activeContextMenu = null;
    }
  }

  function setWallpaper(colorHex) {
    const color = colorHex || '#008080';
    document.documentElement.style.setProperty('--win95-desktop', color);
    const desk = getDesktopEl();
    if (desk) desk.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    window.Win95.prefs.set('wallpaper', color);
  }

  function getWallpaper() {
    return window.Win95.prefs.get('wallpaper', '#008080');
  }

  function getDesktopItems() {
    const trashCount = window.Win95.vfs.listTrash().length;
    const builtins = BUILTIN_DESKTOP_ICONS.map((item) => {
      if (item.id === 'builtin-recycle') {
        return { ...item, icon: trashCount > 0 ? 'recycle-full' : 'recycle-empty' };
      }
      return { ...item };
    });

    const vfsFiles = window.Win95.vfs.listDir('C:\\Desktop').map((entry) => ({
      id: 'vfs:' + entry.path.toLowerCase(),
      isVfs: true,
      vfsPath: entry.path,
      vfsType: entry.type,
      name: entry.name,
      icon: entry.type === 'dir'
        ? 'folder'
        : (/\.(png|bmp)$/i.test(entry.name) ? 'imagefile' : 'textfile')
    }));

    return builtins.concat(vfsFiles);
  }

  function renderIcons() {
    const container = getIconsContainer();
    if (!container) return;
    container.innerHTML = '';

    const items = getDesktopItems();
    const validIds = new Set(items.map((i) => i.id));
    selectedIds.forEach((id) => {
      if (!validIds.has(id)) selectedIds.delete(id);
    });

    for (const item of items) {
      const el = document.createElement('div');
      el.className = 'desktop-icon' + (selectedIds.has(item.id) ? ' selected' : '');
      el.setAttribute('role', 'listitem');
      el.setAttribute('tabindex', '0');
      el.dataset.iconId = item.id;
      if (item.appId) el.dataset.appId = item.appId;
      if (item.vfsPath) el.dataset.vfsPath = item.vfsPath;

      const glyph = document.createElement('div');
      glyph.className = 'desktop-icon-glyph';
      glyph.innerHTML = window.Win95.icons.get(item.icon, 32);
      el.appendChild(glyph);

      if (renamingIconId === item.id && item.isVfs) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'desktop-icon-rename';
        input.value = item.name;
        let committed = false;
        const finishRename = (save) => {
          if (committed) return;
          committed = true;
          const nextName = input.value.trim();
          renamingIconId = null;
          if (save && nextName && nextName !== item.name) {
            const renamed = window.Win95.vfs.renameEntry(item.vfsPath, nextName);
            if (renamed) {
              selectedIds = new Set(['vfs:' + renamed.path.toLowerCase()]);
            }
          }
          renderIcons();
        };
        input.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            finishRename(true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            finishRename(false);
          }
        });
        input.addEventListener('blur', () => finishRename(true));
        el.appendChild(input);
        setTimeout(() => {
          input.focus();
          const dot = input.value.lastIndexOf('.');
          if (dot > 0) input.setSelectionRange(0, dot);
          else input.select();
        }, 0);
      } else {
        const label = document.createElement('div');
        label.className = 'desktop-icon-label';
        label.textContent = item.name;
        el.appendChild(label);
      }

      el.addEventListener('mousedown', (e) => {
        if (e.button === 0 || e.button === 2) {
          e.stopPropagation();
          closeContextMenu();
          if (window.Win95.taskbar && window.Win95.taskbar.toggleStartMenu) {
            window.Win95.taskbar.toggleStartMenu(false);
          }
          if (e.ctrlKey && e.button === 0) {
            if (selectedIds.has(item.id)) selectedIds.delete(item.id);
            else selectedIds.add(item.id);
          } else {
            if (!selectedIds.has(item.id) || e.button === 0) {
              selectedIds = new Set([item.id]);
            }
          }
          syncSelectionClasses();
        }
      });

      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (renamingIconId === item.id) return;
        openDesktopItem(item);
      });

      el.addEventListener('keydown', (e) => {
        if (renamingIconId === item.id) return;
        if (window.Win95.wm && window.Win95.wm.getActiveWindow && window.Win95.wm.getActiveWindow()) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          openDesktopItem(item);
        } else if (e.key === 'F2' && item.isVfs) {
          e.preventDefault();
          startRename(item.id);
        } else if (e.key === 'Delete' && item.isVfs) {
          e.preventDefault();
          deleteVfsItem(item);
        }
      });

      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        selectedIds = new Set([item.id]);
        syncSelectionClasses();
        showIconContextMenu(e.clientX, e.clientY, item);
      });

      container.appendChild(el);
    }
  }

  function syncSelectionClasses() {
    const container = getIconsContainer();
    if (!container) return;
    container.querySelectorAll('.desktop-icon').forEach((el) => {
      el.classList.toggle('selected', selectedIds.has(el.dataset.iconId));
    });
  }

  function openDesktopItem(item) {
    if (item.isVfs) {
      if (typeof window.Win95.openFile === 'function') {
        window.Win95.openFile(item.vfsPath);
      }
    } else if (typeof window.Win95.launchApp === 'function') {
      window.Win95.launchApp(item.appId, item.params || {});
    }
  }

  function startRename(iconId) {
    renamingIconId = iconId;
    renderIcons();
  }

  async function deleteVfsItem(item) {
    const ok = await window.Win95.dialog.confirm({
      title: '确认文件删除',
      message: `确实要将“${item.name}”放入回收站吗？`,
      icon: 'warning',
      okText: '是(Y)',
      cancelText: '否(N)'
    });
    if (ok) {
      window.Win95.vfs.deleteEntry(item.vfsPath, { toTrash: true });
    }
  }

  function refresh() {
    const desk = getDesktopEl();
    if (!desk) return;
    closeContextMenu();
    desk.classList.add('refreshing');
    renderIcons();
    setTimeout(() => {
      desk.classList.remove('refreshing');
    }, 85);
  }

  function createNewTextDocument() {
    const created = window.Win95.vfs.createUniqueFile('C:\\Desktop', '新建文本文档', '.txt', '');
    if (created) {
      const iconId = 'vfs:' + created.path.toLowerCase();
      selectedIds = new Set([iconId]);
      renderIcons();
    }
    return created;
  }

  function positionMenu(menuEl, clientX, clientY) {
    menuEl.style.left = clientX + 'px';
    menuEl.style.top = clientY + 'px';
    const rect = menuEl.getBoundingClientRect();
    const maxX = window.innerWidth - rect.width - 4;
    const maxY = window.innerHeight - 32 - rect.height - 4;
    const clampedX = Math.max(4, Math.min(clientX, maxX));
    const clampedY = Math.max(4, Math.min(clientY, maxY));
    menuEl.style.left = clampedX + 'px';
    menuEl.style.top = clampedY + 'px';

    // Flip submenus if near right/bottom edge
    menuEl.querySelectorAll('.win95-submenu').forEach((sub) => {
      if (clampedX + rect.width + 185 > window.innerWidth) {
        sub.classList.add('flip-left');
      }
      if (clampedY + rect.height + 160 > window.innerHeight - 30) {
        sub.classList.add('flip-up');
      }
    });
  }

  function buildMenuDom(items) {
    const menu = document.createElement('div');
    menu.className = 'win95-menu';
    menu.setAttribute('role', 'menu');

    for (const entry of items) {
      if (entry.separator) {
        const sep = document.createElement('div');
        sep.className = 'win95-menu-sep';
        menu.appendChild(sep);
        continue;
      }
      const row = document.createElement('div');
      row.className = 'win95-menu-item' + (entry.disabled ? ' disabled' : '');
      if (entry.actionId) row.dataset.action = entry.actionId;
      if (entry.color) row.dataset.color = entry.color;

      let leftHtml = '';
      if (entry.checked) {
        leftHtml += '<span class="win95-menu-check">✓</span>';
      }
      const swatchHtml = entry.swatch
        ? `<span class="win95-menu-swatch" style="background:${entry.swatch};"></span>`
        : '';
      const arrowHtml = entry.submenu ? '<span class="win95-menu-arrow">▶</span>' : '';
      row.innerHTML = `${leftHtml}<span>${swatchHtml}${entry.label}</span>${arrowHtml}`;

      if (entry.submenu) {
        const subEl = buildMenuDom(entry.submenu);
        subEl.classList.add('win95-submenu');
        subEl.style.position = 'absolute';
        row.appendChild(subEl);
        row.addEventListener('click', (e) => {
          e.stopPropagation();
          row.classList.toggle('submenu-open');
        });
      } else if (!entry.disabled && typeof entry.onClick === 'function') {
        row.addEventListener('click', (e) => {
          e.stopPropagation();
          closeContextMenu();
          entry.onClick();
        });
      }
      menu.appendChild(row);
    }
    return menu;
  }

  function showDesktopContextMenu(clientX, clientY) {
    closeContextMenu();
    const currentColor = getWallpaper().toLowerCase();

    const wallpaperItems = WALLPAPERS.map((wp) => ({
      label: wp.name,
      swatch: wp.color,
      color: wp.color,
      actionId: 'wallpaper-' + wp.id,
      checked: currentColor === wp.color.toLowerCase(),
      onClick: () => setWallpaper(wp.color)
    }));

    const items = [
      { label: '刷新(E)', actionId: 'refresh', onClick: () => refresh() },
      { separator: true },
      { label: '新建文本文档(T)', actionId: 'new-text-doc', onClick: () => createNewTextDocument() },
      {
        label: '更换复古壁纸颜色(W)',
        actionId: 'wallpaper-menu',
        submenu: wallpaperItems
      },
      { separator: true },
      {
        label: '属性(R)',
        actionId: 'properties',
        onClick: () => {
          window.Win95.dialog.about({
            title: '显示属性 - Windows 95',
            appName: 'Windows 95 显示器属性',
            icon: 'computer',
            lines: [
              `当前壁纸颜色：${getWallpaper().toUpperCase()}`,
              `屏幕分辨率：${window.innerWidth} × ${window.innerHeight}`,
              '色彩方案：Windows 标准（3D 灰色浮雕）'
            ]
          });
        }
      }
    ];

    const menu = buildMenuDom(items);
    menu.id = 'desktop-context-menu';
    getContextLayer().appendChild(menu);
    positionMenu(menu, clientX, clientY);
    activeContextMenu = menu;
  }

  function showIconContextMenu(clientX, clientY, item) {
    closeContextMenu();
    const items = [
      { label: '打开(O)', actionId: 'open-item', onClick: () => openDesktopItem(item) }
    ];

    if (item.isVfs) {
      items.push(
        { separator: true },
        { label: '重命名(M)', actionId: 'rename-item', onClick: () => startRename(item.id) },
        { label: '删除(D)', actionId: 'delete-item', onClick: () => deleteVfsItem(item) }
      );
    } else if (item.id === 'builtin-recycle') {
      const empty = window.Win95.vfs.listTrash().length === 0;
      items.push(
        { separator: true },
        {
          label: '清空回收站(B)',
          actionId: 'empty-recycle',
          disabled: empty,
          onClick: async () => {
            const ok = await window.Win95.dialog.confirm({
              title: '确认清空回收站',
              message: '确定要永久删除回收站中的所有项目吗？',
              icon: 'warning'
            });
            if (ok) window.Win95.vfs.emptyTrash();
          }
        }
      );
    }

    const menu = buildMenuDom(items);
    menu.id = 'icon-context-menu';
    getContextLayer().appendChild(menu);
    positionMenu(menu, clientX, clientY);
    activeContextMenu = menu;
  }

  function initMarqueeSelection(desk) {
    const marquee = document.getElementById('desktop-marquee');
    if (!marquee) return;
    let startX = 0;
    let startY = 0;
    let dragging = false;

    desk.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('.desktop-icon')) return;
      closeContextMenu();
      if (window.Win95.taskbar && window.Win95.taskbar.toggleStartMenu) {
        window.Win95.taskbar.toggleStartMenu(false);
      }
      selectedIds.clear();
      syncSelectionClasses();

      const rect = desk.getBoundingClientRect();
      startX = e.clientX - rect.left;
      startY = e.clientY - rect.top;
      dragging = true;

      const onMove = (me) => {
        if (!dragging) return;
        const curX = me.clientX - rect.left;
        const curY = me.clientY - rect.top;
        const x = Math.min(startX, curX);
        const y = Math.min(startY, curY);
        const w = Math.abs(curX - startX);
        const h = Math.abs(curY - startY);
        if (w < 4 && h < 4) return;

        marquee.hidden = false;
        marquee.style.left = x + 'px';
        marquee.style.top = y + 'px';
        marquee.style.width = w + 'px';
        marquee.style.height = h + 'px';

        const mRect = { left: x + rect.left, top: y + rect.top, right: x + w + rect.left, bottom: y + h + rect.top };
        selectedIds.clear();
        getIconsContainer().querySelectorAll('.desktop-icon').forEach((iconEl) => {
          const ir = iconEl.getBoundingClientRect();
          const overlap = !(ir.right < mRect.left || ir.left > mRect.right || ir.bottom < mRect.top || ir.top > mRect.bottom);
          if (overlap) selectedIds.add(iconEl.dataset.iconId);
        });
        syncSelectionClasses();
      };

      const onUp = () => {
        dragging = false;
        marquee.hidden = true;
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  function initDesktop() {
    const desk = getDesktopEl();
    if (!desk) return;

    setWallpaper(getWallpaper());
    renderIcons();
    initMarqueeSelection(desk);

    desk.addEventListener('contextmenu', (e) => {
      if (e.target.closest('.desktop-icon')) return;
      e.preventDefault();
      selectedIds.clear();
      syncSelectionClasses();
      showDesktopContextMenu(e.clientX, e.clientY);
    });

    document.addEventListener('mousedown', (e) => {
      if (activeContextMenu && !e.target.closest('.win95-menu')) {
        closeContextMenu();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeContextMenu();
      }
    });

    window.Win95.vfs.onChange(() => {
      renderIcons();
    });
  }

  window.Win95.desktop = {
    WALLPAPERS,
    init: initDesktop,
    renderIcons,
    refresh,
    setWallpaper,
    getWallpaper,
    createNewTextDocument,
    closeContextMenu,
    selectIcon(id) {
      selectedIds = new Set([id]);
      syncSelectionClasses();
    },
    clearSelection() {
      selectedIds.clear();
      syncSelectionClasses();
    },
    getSelectedIds() {
      return Array.from(selectedIds);
    }
  };
})();
