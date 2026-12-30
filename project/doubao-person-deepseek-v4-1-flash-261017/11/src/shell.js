/* ============================================================
   Windows 95 桌面模拟 —— 核心 shell
   （DOM 工具、虚拟文件系统、窗口管理器、菜单、对话框、桌面、任务栏、开始菜单）
   ============================================================ */
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STORAGE_KEYS = {
    wallpaper: 'win95.wallpaper',
    docs: 'win95.docs',
    recycle: 'win95.recycle',
  };

  const WALLPAPERS = [
    { name: '经典青绿', color: '#008080' },
    { name: '海军蓝', color: '#000080' },
    { name: '紫罗兰', color: '#4b2e83' },
    { name: '酒红', color: '#7b1e1e' },
    { name: '橄榄绿', color: '#4f5b2a' },
    { name: '石墨灰', color: '#3f4a4a' },
    { name: '牛仔蓝', color: '#2f5d8a' },
    { name: '咖啡棕', color: '#5a3a22' },
  ];

  /* ============================================================
     一、基础工具
     ============================================================ */
  function esc(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(tag, attrs) {
    const node = document.createElement(tag);
    const children = Array.prototype.slice.call(arguments, 2);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'dataset') Object.keys(v).forEach(function (dk) { node.dataset[dk] = v[dk]; });
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      });
    }
    appendChildren(node, children);
    return node;
  }

  function appendChildren(node, children) {
    children.forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      if (Array.isArray(child)) { appendChildren(node, child); return; }
      node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
    });
  }

  function iconEl(name, size, extraClass) {
    size = size || 16;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'icon' + (extraClass ? ' ' + extraClass : ''));
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function mnemonicHTML(text) {
    const s = String(text == null ? '' : text);
    let out = '';
    let i = 0;
    while (i < s.length) {
      if (s[i] === '&' && i + 1 < s.length) {
        if (s[i + 1] === '&') { out += '&'; i += 2; continue; }
        if (s[i + 1] === '(' && i + 3 < s.length && s[i + 3] === ')') {
          out += '(<u>' + esc(s[i + 2]) + '</u>)';
          i += 4;
          continue;
        }
        out += '<u>' + esc(s[i + 1]) + '</u>';
        i += 2;
        continue;
      }
      out += esc(s[i]);
      i++;
    }
    return out;
  }

  /* ---------- localStorage 安全封装 ---------- */
  const memoryStore = new Map();
  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  const storage = {
    getJSON: function (key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw === null) return clone(fallback);
        return JSON.parse(raw);
      } catch (err) {
        return memoryStore.has(key) ? clone(memoryStore.get(key)) : clone(fallback);
      }
    },
    setJSON: function (key, value) {
      memoryStore.set(key, clone(value));
      try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* 内存降级 */ }
    },
    remove: function (key) {
      memoryStore.delete(key);
      try { window.localStorage.removeItem(key); } catch (err) { /* ignore */ }
    },
  };

  /* ---------- 事件总线 ---------- */
  const eventHandlers = new Map();
  function on(event, handler) {
    if (!eventHandlers.has(event)) eventHandlers.set(event, new Set());
    eventHandlers.get(event).add(handler);
    return function off() {
      const set = eventHandlers.get(event);
      if (set) set.delete(handler);
    };
  }
  function emit(event, detail) {
    const set = eventHandlers.get(event);
    if (set) {
      Array.from(set).forEach(function (fn) {
        try { fn(detail); } catch (err) { console.error(err); }
      });
    }
    try { document.dispatchEvent(new CustomEvent('win95:' + event, { detail: detail })); } catch (err) { /* ignore */ }
  }

  /* ---------- 虚拟时钟（支持 DOS date 修改） ---------- */
  const clock = {
    offsetMs: 0,
    now: function () { return new Date(Date.now() + this.offsetMs); },
    setDateParts: function (year, month, day) {
      const now = new Date();
      const target = new Date(year, month - 1, day, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
      if (isNaN(target.getTime())) return false;
      this.offsetMs = target.getTime() - Date.now();
      updateClockDisplay();
      return true;
    },
    reset: function () { this.offsetMs = 0; updateClockDisplay(); },
  };

  /* ---------- 虚拟文件系统（桌面文本文件 + 回收站） ---------- */
  function loadDocs() {
    const raw = storage.getJSON(STORAGE_KEYS.docs, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }
  function persistDocs(docs) { storage.setJSON(STORAGE_KEYS.docs, docs); }

  const fs = {
    listDocs: function () {
      const docs = loadDocs();
      return Object.keys(docs).map(function (name) {
        const rec = docs[name] || {};
        return {
          name: name,
          content: String(rec.content == null ? '' : rec.content),
          created: Number(rec.created) || 0,
          updated: Number(rec.updated) || 0,
        };
      }).sort(function (a, b) { return (a.created - b.created) || a.name.localeCompare(b.name); });
    },
    listDocNames: function () { return this.listDocs().map(function (d) { return d.name; }); },
    getDoc: function (name) {
      const docs = loadDocs();
      const rec = Object.prototype.hasOwnProperty.call(docs, name) ? docs[name] : null;
      if (!rec) return null;
      return {
        name: name,
        content: String(rec.content == null ? '' : rec.content),
        created: Number(rec.created) || 0,
        updated: Number(rec.updated) || 0,
      };
    },
    exists: function (name) { return Object.prototype.hasOwnProperty.call(loadDocs(), name); },
    saveDoc: function (name, content) {
      name = String(name == null ? '' : name).trim();
      if (!name) return null;
      const docs = loadDocs();
      const now = Date.now();
      const prev = docs[name];
      docs[name] = {
        content: String(content == null ? '' : content),
        created: prev ? (Number(prev.created) || now) : now,
        updated: now,
      };
      persistDocs(docs);
      emit('docs-changed', { name: name });
      return this.getDoc(name);
    },
    newDocName: function () {
      const docs = loadDocs();
      let name = '新建文本文档.txt';
      let i = 2;
      while (Object.prototype.hasOwnProperty.call(docs, name)) {
        name = '新建文本文档 (' + i + ').txt';
        i++;
      }
      return name;
    },
    deleteDoc: function (name) {
      const docs = loadDocs();
      if (!Object.prototype.hasOwnProperty.call(docs, name)) return false;
      const rec = docs[name] || {};
      delete docs[name];
      persistDocs(docs);
      let recycle = storage.getJSON(STORAGE_KEYS.recycle, []);
      if (!Array.isArray(recycle)) recycle = [];
      recycle.push({ name: name, content: String(rec.content == null ? '' : rec.content), deletedAt: Date.now() });
      storage.setJSON(STORAGE_KEYS.recycle, recycle);
      emit('docs-changed', { name: name, deleted: true });
      emit('recycle-changed', {});
      return true;
    },
    listRecycle: function () {
      const r = storage.getJSON(STORAGE_KEYS.recycle, []);
      return Array.isArray(r) ? r.slice() : [];
    },
    restoreFromRecycle: function (index) {
      let recycle = storage.getJSON(STORAGE_KEYS.recycle, []);
      if (!Array.isArray(recycle) || index < 0 || index >= recycle.length) return null;
      const item = recycle.splice(index, 1)[0];
      storage.setJSON(STORAGE_KEYS.recycle, recycle);
      const docs = loadDocs();
      let name = String(item.name || '新建文本文档.txt');
      if (Object.prototype.hasOwnProperty.call(docs, name)) {
        const extMatch = name.match(/(\.[^.]+)$/);
        const ext = extMatch ? extMatch[1] : '';
        const base = ext ? name.slice(0, -ext.length) : name;
        let n = 1;
        do {
          name = base + ' (还原' + n + ')' + ext;
          n++;
        } while (Object.prototype.hasOwnProperty.call(docs, name));
      }
      const now = Date.now();
      docs[name] = { content: String(item.content == null ? '' : item.content), created: now, updated: now };
      persistDocs(docs);
      emit('docs-changed', { name: name });
      emit('recycle-changed', {});
      return name;
    },
    emptyRecycle: function () {
      storage.setJSON(STORAGE_KEYS.recycle, []);
      emit('recycle-changed', {});
    },
  };

  /* ---------- 应用注册表 ---------- */
  const apps = {};
  const appOrder = [];

  function addStyles(id, cssText) {
    const style = document.createElement('style');
    style.setAttribute('data-app', id);
    style.textContent = cssText;
    document.head.appendChild(style);
  }

  function registerApp(def) {
    if (!def || !def.id) throw new Error('registerApp: missing app id');
    if (def.css) addStyles(def.id, def.css);
    apps[def.id] = Object.assign({
      singleton: true,
      icon: 'window',
      width: 480,
      height: 360,
      resizable: true,
      maximizable: true,
      minimizable: true,
      taskbar: true,
    }, def);
    if (appOrder.indexOf(def.id) === -1) appOrder.push(def.id);
  }

  /* ============================================================
     二、菜单引擎（右键菜单 / 下拉菜单 / 级联子菜单）
     ============================================================ */
  let rootMenu = null;

  function closeAllMenus() {
    if (!rootMenu) return;
    const cur = rootMenu;
    rootMenu = null;
    try { cur.cleanup(); } catch (err) { /* ignore */ }
    if (cur.panel && cur.panel.parentNode) cur.panel.parentNode.removeChild(cur.panel);
    if (cur.ownerBtn) cur.ownerBtn.classList.remove('open');
  }

  function positionSubmenu(itemEl) {
    const sub = itemEl.querySelector(':scope > .menu');
    if (!sub) return;
    sub.style.top = '';
    sub.style.bottom = '';
    sub.classList.remove('flip-left');
    const r = sub.getBoundingClientRect();
    if (r.right > window.innerWidth - 2) sub.classList.add('flip-left');
    const r2 = sub.getBoundingClientRect();
    if (r2.bottom > window.innerHeight - 2) {
      sub.style.top = 'auto';
      sub.style.bottom = '-3px';
    }
  }

  function buildMenuPanel(items, opts) {
    opts = opts || {};
    const panel = el('div', { class: 'menu' + (opts.className ? ' ' + opts.className : ''), role: 'menu' });
    const list = (typeof items === 'function' ? items() : items) || [];
    list.forEach(function (item) {
      if (!item) return;
      if (item.separator) {
        panel.appendChild(el('div', { class: 'menu-sep', role: 'separator' }));
        return;
      }
      const hasIcon = item.icon || item.swatch;
      const itemEl = el('div', {
        class: 'menu-item' + (item.disabled ? ' disabled' : '') + (item.submenu ? ' has-submenu' : '') + (hasIcon ? ' has-icon' : ''),
        role: 'menuitem',
        tabindex: '-1',
        'aria-disabled': item.disabled ? 'true' : null,
      });
      const check = el('span', { class: 'menu-item-check' });
      if (item.checked) {
        check.innerHTML = '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M1.5 5 L4 7.5 L8.5 2.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
      }
      itemEl.appendChild(check);
      if (item.icon) {
        const ic = el('span', { class: 'menu-item-icon' });
        ic.appendChild(iconEl(item.icon, 16));
        itemEl.appendChild(ic);
      } else if (item.swatch) {
        const ic = el('span', { class: 'menu-item-icon' });
        const sw = el('span', { class: 'menu-swatch' });
        sw.style.background = item.swatch;
        ic.appendChild(sw);
        itemEl.appendChild(ic);
      }
      itemEl.appendChild(el('span', { class: 'menu-item-label', html: mnemonicHTML(item.label) }));
      if (item.accel) itemEl.appendChild(el('span', { class: 'menu-item-accel', text: item.accel }));
      if (item.submenu) {
        itemEl.appendChild(el('span', { class: 'menu-item-arrow', 'aria-hidden': 'true' }));
        const subItems = typeof item.submenu === 'function' ? item.submenu() : item.submenu;
        const sub = buildMenuPanel(subItems);
        sub.classList.add('submenu');
        itemEl.appendChild(sub);
      }

      if (!item.disabled) {
        itemEl.addEventListener('pointerenter', function () {
          const parent = itemEl.parentElement;
          if (parent) {
            Array.prototype.forEach.call(parent.children, function (sib) {
              if (sib !== itemEl) sib.classList.remove('submenu-open');
            });
          }
          if (item.submenu) {
            itemEl.classList.add('submenu-open');
            positionSubmenu(itemEl);
          }
        });
        itemEl.addEventListener('click', function (e) {
          e.stopPropagation();
          if (item.submenu) {
            itemEl.classList.add('submenu-open');
            positionSubmenu(itemEl);
            return;
          }
          closeAllMenus();
          if (typeof item.action === 'function') {
            try { item.action(item, e); } catch (err) { console.error(err); }
          }
        });
      } else {
        itemEl.addEventListener('pointerenter', function () {
          const parent = itemEl.parentElement;
          if (parent) {
            Array.prototype.forEach.call(parent.children, function (sib) {
              if (sib !== itemEl) sib.classList.remove('submenu-open');
            });
          }
        });
      }
      panel.appendChild(itemEl);
    });
    return panel;
  }

  function openRootMenu(opts) {
    opts = opts || {};
    closeAllMenus();
    const os = document.getElementById('os');
    if (!os) return null;
    const panel = buildMenuPanel(opts.items, { className: 'menu-root' + (opts.className ? ' ' + opts.className : '') });
    os.appendChild(panel);

    let x = Number(opts.x) || 0;
    let y = Number(opts.y) || 0;
    if (opts.anchorEl) {
      const rect = opts.anchorEl.getBoundingClientRect();
      x = rect.left;
      y = rect.bottom;
    }
    const pr = panel.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    x = Math.max(2, Math.min(x, vw - pr.width - 2));
    y = Math.max(2, Math.min(y, vh - pr.height - 2));
    panel.style.left = Math.round(x) + 'px';
    panel.style.top = Math.round(y) + 'px';

    const onPointerDown = function (e) {
      if (panel.contains(e.target)) return;
      if (opts.anchorEl && opts.anchorEl.contains(e.target)) return;
      if (opts.keepFor && e.target.closest && e.target.closest(opts.keepFor)) return;
      closeAllMenus();
    };
    const onKeyDown = function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeAllMenus();
      }
    };
    const onResize = function () { closeAllMenus(); };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);

    rootMenu = {
      panel: panel,
      ownerBtn: opts.ownerBtn || null,
      ownerBar: opts.ownerBar || null,
      cleanup: function () {
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('resize', onResize);
      },
    };
    if (opts.ownerBtn) opts.ownerBtn.classList.add('open');
    return panel;
  }

  function buildMenuBar(menus) {
    const bar = el('div', { class: 'menubar', role: 'menubar' });
    (menus || []).forEach(function (menuDef) {
      const btn = el('button', { type: 'button', class: 'menubar-item', role: 'menuitem', 'aria-haspopup': 'true' });
      btn.innerHTML = mnemonicHTML(menuDef.label);
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (rootMenu && rootMenu.ownerBtn === btn) { closeAllMenus(); return; }
        openRootMenu({ anchorEl: btn, items: menuDef.items, ownerBtn: btn, ownerBar: bar, keepFor: '.menubar-item' });
      });
      btn.addEventListener('pointerenter', function () {
        if (rootMenu && rootMenu.ownerBar === bar && rootMenu.ownerBtn !== btn) {
          openRootMenu({ anchorEl: btn, items: menuDef.items, ownerBtn: btn, ownerBar: bar, keepFor: '.menubar-item' });
        }
      });
      bar.appendChild(btn);
    });
    return bar;
  }

  /* ============================================================
     三、窗口管理器
     ============================================================ */
  const windows = [];
  let windowSeq = 0;
  let zCounter = 100;
  let activeWindow = null;
  let cascadeIndex = 0;
  const modalStack = [];

  function getLayer() { return document.getElementById('windows-layer'); }

  function notifyResize(win) {
    if (typeof win.onResize === 'function') {
      try { win.onResize(win); } catch (err) { console.error(err); }
    }
  }

  function focusWindow(win) {
    if (!win || win.isClosed) return;
    if (modalStack.length > 0 && !win.isDialog) {
      const top = modalStack[modalStack.length - 1].win;
      if (top && !top.isClosed && top !== win) { focusWindow(top); return; }
      if (top && top !== win) return;
    }
    if (win.isMinimized) {
      win.isMinimized = false;
      win.el.classList.remove('minimized');
      notifyResize(win);
    }
    zCounter += 1;
    win.zIndex = zCounter;
    win.el.style.zIndex = String(zCounter);
    const prev = activeWindow;
    if (prev !== win) {
      if (prev && !prev.isClosed) {
        prev.el.classList.remove('active');
        if (typeof prev.onBlur === 'function') {
          try { prev.onBlur(win); } catch (err) { console.error(err); }
        }
      }
      activeWindow = win;
      windows.forEach(function (w) { w.el.classList.toggle('active', w === win); });
      if (typeof win.onFocus === 'function') {
        try { win.onFocus(win); } catch (err) { console.error(err); }
      }
    }
    updateTaskbarStates();
    emit('focus-window', { win: win });
  }

  function clearActiveWindow() {
    if (!activeWindow) return;
    const prev = activeWindow;
    activeWindow = null;
    prev.el.classList.remove('active');
    windows.forEach(function (w) { w.el.classList.remove('active'); });
    if (typeof prev.onBlur === 'function') {
      try { prev.onBlur(); } catch (err) { console.error(err); }
    }
    updateTaskbarStates();
  }

  function topmostWindowExcept(except) {
    let best = null;
    windows.forEach(function (w) {
      if (w === except || w.isClosed || w.isMinimized) return;
      if (!best || w.zIndex > best.zIndex) best = w;
    });
    return best;
  }

  function applyBounds(win) {
    const b = win.bounds;
    win.el.style.left = Math.round(b.x) + 'px';
    win.el.style.top = Math.round(b.y) + 'px';
    win.el.style.width = Math.round(b.width) + 'px';
    win.el.style.height = Math.round(b.height) + 'px';
  }

  function setWindowPosition(win, x, y) {
    win.bounds.x = x;
    win.bounds.y = y;
    win.el.style.left = Math.round(x) + 'px';
    win.el.style.top = Math.round(y) + 'px';
  }

  function setMaxButtonState(win) {
    if (!win.maxBtn) return;
    const use = win.maxBtn.querySelector('use');
    if (use) use.setAttribute('href', win.isMaximized ? '#i-win-restore' : '#i-win-max');
    win.maxBtn.title = win.isMaximized ? '还原' : '最大化';
    win.maxBtn.setAttribute('aria-label', win.isMaximized ? '还原' : '最大化');
  }

  function maximizeWindow(win) {
    if (!win || win.isClosed || !win.maximizable || win.isMaximized) return;
    win._restore = { x: win.bounds.x, y: win.bounds.y, width: win.bounds.width, height: win.bounds.height };
    win.isMaximized = true;
    win.el.classList.add('maximized');
    setMaxButtonState(win);
    notifyResize(win);
  }

  function restoreWindow(win) {
    if (!win || win.isClosed || !win.isMaximized) return;
    win.isMaximized = false;
    win.el.classList.remove('maximized');
    if (win._restore) {
      win.bounds = { x: win._restore.x, y: win._restore.y, width: win._restore.width, height: win._restore.height };
      win._restore = null;
      applyBounds(win);
    }
    setMaxButtonState(win);
    notifyResize(win);
  }

  function toggleMaximizeWindow(win) {
    if (!win || win.isClosed) return;
    if (win.isMaximized) restoreWindow(win); else maximizeWindow(win);
  }

  function minimizeWindow(win) {
    if (!win || win.isClosed || !win.minimizable || win.isMinimized) return;
    win.isMinimized = true;
    win.el.classList.add('minimized');
    if (activeWindow === win) {
      activeWindow = null;
      win.el.classList.remove('active');
      if (typeof win.onBlur === 'function') {
        try { win.onBlur(); } catch (err) { console.error(err); }
      }
      const next = topmostWindowExcept(win);
      if (next) focusWindow(next); else updateTaskbarStates();
    }
    updateTaskbarStates();
  }

  function closeWindow(win) {
    if (!win || win.isClosed) return;
    win.isClosed = true;
    if (typeof win.onClose === 'function') {
      try { win.onClose(win); } catch (err) { console.error(err); }
    }
    if (win.taskBtn && win.taskBtn.parentNode) win.taskBtn.parentNode.removeChild(win.taskBtn);
    if (win.el.parentNode) win.el.parentNode.removeChild(win.el);
    const idx = windows.indexOf(win);
    if (idx >= 0) windows.splice(idx, 1);
    if (rootMenu) closeAllMenus();
    if (activeWindow === win) {
      activeWindow = null;
      const next = topmostWindowExcept(win);
      if (next) focusWindow(next); else updateTaskbarStates();
    } else {
      updateTaskbarStates();
    }
    emit('window-closed', { win: win });
  }

  function startDrag(win, e) {
    if (e.button !== 0 || win.isMaximized || win.isClosed) return;
    e.preventDefault();
    const layer = getLayer();
    const startX = e.clientX;
    const startY = e.clientY;
    const startL = win.bounds.x;
    const startT = win.bounds.y;
    win.el.classList.add('dragging');
    document.body.classList.add('window-dragging');

    function onMove(ev) {
      const layerW = layer.clientWidth;
      const layerH = layer.clientHeight;
      const titleH = 24;
      let nx = startL + (ev.clientX - startX);
      let ny = startT + (ev.clientY - startY);
      const minVisible = Math.min(80, win.bounds.width);
      const minX = -(win.bounds.width - minVisible);
      const maxX = layerW - minVisible;
      nx = Math.min(Math.max(nx, minX), Math.max(minX, maxX));
      ny = Math.min(Math.max(ny, 0), Math.max(0, layerH - titleH));
      setWindowPosition(win, Math.round(nx), Math.round(ny));
    }
    function onUp() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      win.el.classList.remove('dragging');
      document.body.classList.remove('window-dragging');
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function startResize(win, dir, e) {
    if (e.button !== 0 || !win.resizable || win.isMaximized || win.isClosed) return;
    e.preventDefault();
    e.stopPropagation();
    focusWindow(win);
    const startX = e.clientX;
    const startY = e.clientY;
    const b0 = { x: win.bounds.x, y: win.bounds.y, width: win.bounds.width, height: win.bounds.height };
    const minW = win.minWidth || 160;
    const minH = win.minHeight || 100;
    win.el.classList.add('resizing');
    document.body.classList.add('window-resizing');

    function onMove(ev) {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let x = b0.x;
      let y = b0.y;
      let w = b0.width;
      let h = b0.height;
      if (dir.indexOf('e') !== -1) w = b0.width + dx;
      if (dir.indexOf('s') !== -1) h = b0.height + dy;
      if (dir.indexOf('w') !== -1) { w = b0.width - dx; x = b0.x + dx; }
      if (dir.indexOf('n') !== -1) { h = b0.height - dy; y = b0.y + dy; }
      if (w < minW) {
        if (dir.indexOf('w') !== -1) x -= (minW - w);
        w = minW;
      }
      if (h < minH) {
        if (dir.indexOf('n') !== -1) y -= (minH - h);
        h = minH;
      }
      if (y < 0) {
        if (dir.indexOf('n') !== -1) h += y;
        y = 0;
      }
      win.bounds = { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
      applyBounds(win);
      notifyResize(win);
    }
    function onUp() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      win.el.classList.remove('resizing');
      document.body.classList.remove('window-resizing');
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function updateTaskbarStates() {
    windows.forEach(function (w) {
      if (!w.taskBtn) return;
      const isActive = (w === activeWindow) && !w.isMinimized;
      w.taskBtn.classList.toggle('active', isActive);
      w.taskBtn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  function createWindow(opts) {
    opts = opts || {};
    const layer = getLayer();
    const layerW = layer.clientWidth || window.innerWidth;
    const layerH = layer.clientHeight || Math.max(200, window.innerHeight - 30);
    const isDialog = !!opts.dialog;
    const width = Math.max(120, Math.round(opts.width || 420));
    const height = Math.max(60, Math.round(opts.height || 300));

    let x = opts.x;
    let y = opts.y;
    if (x === undefined || x === null || y === undefined || y === null) {
      const step = 26;
      const baseX = Math.min(120, Math.max(24, Math.round(layerW * 0.12)));
      const baseY = Math.min(48, Math.max(12, Math.round(layerH * 0.06)));
      const offsetIndex = cascadeIndex % 6;
      if (x === undefined || x === null) x = baseX + offsetIndex * step;
      if (y === undefined || y === null) y = baseY + offsetIndex * step;
      cascadeIndex++;
    }
    x = Math.round(x);
    y = Math.round(y);
    if (!isDialog) {
      if (x + width > layerW) x = Math.max(0, layerW - width);
      if (y + height > layerH) y = Math.max(0, layerH - height);
      if (x < 0) x = 0;
      if (y < 0) y = 0;
    }

    const winEl = document.createElement('section');
    winEl.className = 'window' + (isDialog ? ' dialog-window' : '') + (opts.className ? ' ' + opts.className : '');
    winEl.setAttribute('role', isDialog ? 'dialog' : 'window');
    winEl.setAttribute('aria-label', opts.title || '窗口');
    winEl.tabIndex = -1;
    if (opts.appId) winEl.dataset.app = opts.appId;
    winEl.style.left = x + 'px';
    winEl.style.top = y + 'px';
    winEl.style.width = width + 'px';
    winEl.style.height = isDialog ? 'auto' : height + 'px';

    const titleBar = document.createElement('div');
    titleBar.className = 'title-bar';
    if (opts.icon !== null && opts.icon !== undefined) {
      titleBar.appendChild(iconEl(opts.icon, 16, 'title-icon'));
    }
    const titleText = document.createElement('span');
    titleText.className = 'title-text';
    titleText.textContent = opts.title || '';
    titleBar.appendChild(titleText);

    const controls = document.createElement('span');
    controls.className = 'title-bar-controls';

    function makeWinBtn(cls, iconName, label) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'win-btn ' + cls;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.appendChild(iconEl(iconName, 8));
      return b;
    }

    let minBtn = null;
    let maxBtn = null;
    let closeBtn = null;
    if (!isDialog) {
      minBtn = makeWinBtn('win-min', 'win-min', '最小化');
      maxBtn = makeWinBtn('win-max', 'win-max', '最大化');
      if (opts.minimizable === false) minBtn.disabled = true;
      if (opts.maximizable === false) maxBtn.disabled = true;
      controls.appendChild(minBtn);
      controls.appendChild(maxBtn);
    }
    if (opts.closable !== false) {
      closeBtn = makeWinBtn('win-close', 'win-close', '关闭');
      controls.appendChild(closeBtn);
    }
    titleBar.appendChild(controls);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'window-body';

    winEl.appendChild(titleBar);
    winEl.appendChild(bodyEl);

    const canResize = !isDialog && opts.resizable !== false;
    if (!canResize) winEl.classList.add('not-resizable');
    if (canResize) {
      ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].forEach(function (dir) {
        const handle = document.createElement('div');
        handle.className = 'resize-handle ' + dir;
        handle.dataset.dir = dir;
        handle.addEventListener('pointerdown', function (e) { startResize(win, dir, e); });
        winEl.appendChild(handle);
      });
    }

    layer.appendChild(winEl);

    const win = {
      id: ++windowSeq,
      appId: opts.appId || null,
      title: opts.title || '',
      icon: opts.icon === undefined ? 'window' : opts.icon,
      params: opts.params || {},
      el: winEl,
      body: bodyEl,
      titleBar: titleBar,
      titleTextEl: titleText,
      controlsEl: controls,
      minBtn: minBtn,
      maxBtn: maxBtn,
      closeBtn: closeBtn,
      app: null,
      bounds: { x: x, y: y, width: width, height: height },
      minWidth: opts.minWidth || 160,
      minHeight: opts.minHeight || 100,
      resizable: canResize,
      minimizable: !isDialog && opts.minimizable !== false,
      maximizable: !isDialog && opts.maximizable !== false,
      taskbar: !isDialog && opts.taskbar !== false,
      isDialog: isDialog,
      isMaximized: false,
      isMinimized: false,
      isClosed: false,
      zIndex: 0,
      onClose: null,
      onFocus: null,
      onBlur: null,
      onResize: null,
      _restore: null,
      taskBtn: null,
      taskBtnLabel: null,
      setTitle: function (t) {
        win.title = String(t == null ? '' : t);
        titleText.textContent = win.title;
        winEl.setAttribute('aria-label', win.title);
        if (win.taskBtnLabel) win.taskBtnLabel.textContent = win.title;
        if (win.taskBtn) win.taskBtn.title = win.title;
      },
      setIcon: function (name) {
        win.icon = name;
        const old = titleBar.querySelector('.title-icon');
        if (old) old.parentNode.removeChild(old);
        if (name) {
          const ic = iconEl(name, 16, 'title-icon');
          titleBar.insertBefore(ic, titleText);
        }
        if (win.taskBtn) {
          const oldTaskIcon = win.taskBtn.querySelector('.icon');
          if (oldTaskIcon) oldTaskIcon.parentNode.removeChild(oldTaskIcon);
          if (name) win.taskBtn.insertBefore(iconEl(name, 16), win.taskBtnLabel);
        }
      },
      focus: function () { focusWindow(win); },
      minimize: function () { minimizeWindow(win); },
      maximize: function () { maximizeWindow(win); },
      restore: function () { restoreWindow(win); },
      toggleMaximize: function () { toggleMaximizeWindow(win); },
      close: function () { closeWindow(win); },
      isActive: function () { return activeWindow === win; },
    };

    // 任务栏按钮
    if (win.taskbar) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'task-btn';
      btn.dataset.windowId = String(win.id);
      btn.title = win.title;
      btn.appendChild(iconEl(win.icon || 'window', 16));
      const label = document.createElement('span');
      label.className = 'task-btn-label';
      label.textContent = win.title;
      btn.appendChild(label);
      btn.addEventListener('click', function () {
        if (win.isClosed) return;
        if (win.isMinimized) focusWindow(win);
        else if (activeWindow === win) minimizeWindow(win);
        else focusWindow(win);
      });
      const taskbarWindows = document.getElementById('taskbar-windows');
      if (taskbarWindows) taskbarWindows.appendChild(btn);
      win.taskBtn = btn;
      win.taskBtnLabel = label;
    }

    // 事件：任意点击聚焦
    winEl.addEventListener('pointerdown', function () { focusWindow(win); }, true);

    // 标题栏：拖拽 / 双击最大化
    titleBar.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('.win-btn')) return;
      startDrag(win, e);
    });
    titleBar.addEventListener('dblclick', function (e) {
      if (e.target.closest && e.target.closest('.win-btn')) return;
      if (win.maximizable) toggleMaximizeWindow(win);
    });

    if (minBtn) minBtn.addEventListener('click', function (e) { e.stopPropagation(); minimizeWindow(win); });
    if (maxBtn) maxBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleMaximizeWindow(win); });
    if (closeBtn) closeBtn.addEventListener('click', function (e) { e.stopPropagation(); closeWindow(win); });

    windows.push(win);
    if (opts.autoFocus !== false) focusWindow(win);
    return win;
  }

  function launch(appId, params) {
    const def = apps[appId];
    if (!def) { console.warn('[Win95] 未注册的应用: ' + appId); return null; }
    params = params || {};
    let existing = null;
    if (def.singleton) {
      existing = windows.find(function (w) { return w.appId === appId && !w.isClosed; }) || null;
    } else if (appId === 'notepad' && params.docName) {
      existing = windows.find(function (w) {
        return w.appId === 'notepad' && !w.isClosed && w.params && w.params.docName === params.docName;
      }) || null;
    }
    if (!existing && typeof def.findExisting === 'function') {
      try { existing = def.findExisting(params) || null; } catch (err) { existing = null; }
    }
    if (existing) {
      focusWindow(existing);
      if (existing.app && typeof existing.app.onRelaunch === 'function') {
        try { existing.app.onRelaunch(params); } catch (err) { console.error(err); }
      }
      return existing;
    }
    const size = typeof def.getSize === 'function' ? def.getSize(params) : null;
    const win = createWindow({
      appId: def.id,
      title: def.name || def.id,
      icon: def.icon || 'window',
      width: (size && size.width) || def.width || 480,
      height: (size && size.height) || def.height || 360,
      minWidth: def.minWidth,
      minHeight: def.minHeight,
      resizable: def.resizable !== false,
      maximizable: def.maximizable !== false,
      minimizable: def.minimizable !== false,
      taskbar: def.taskbar !== false,
      params: params,
      autoFocus: false,
    });
    try {
      win.app = def.create ? (def.create(win, params) || null) : null;
    } catch (err) {
      console.error('[Win95] 创建应用失败: ' + appId, err);
    }
    focusWindow(win);
    emit('app-launched', { appId: appId, win: win });
    return win;
  }

  function getWindowByApp(appId) {
    let best = null;
    windows.forEach(function (w) {
      if (w.appId === appId && !w.isClosed) {
        if (!best || w.zIndex > best.zIndex) best = w;
      }
    });
    return best;
  }

  /* ============================================================
     四、模态对话框
     ============================================================ */
  function showDialog(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      const wasActive = activeWindow;
      const layer = getLayer();
      const overlay = el('div', { class: 'modal-overlay' });
      layer.appendChild(overlay);
      overlay.style.zIndex = String(++zCounter);

      const width = opts.width || 360;
      const layerW = layer.clientWidth || window.innerWidth;
      const layerH = layer.clientHeight || (window.innerHeight - 30);
      const x = Math.max(4, Math.round((layerW - width) / 2));
      const y = Math.max(10, Math.round(layerH * 0.2));

      const rawButtons = opts.buttons || [{ label: '确定', value: 'ok', default: true }];
      const buttons = rawButtons.map(function (b) { return typeof b === 'string' ? { label: b, value: b } : b; });
      const cancelValue = opts.cancelValue !== undefined ? opts.cancelValue : null;
      const body = el('div', { class: 'dialog-body' });

      if (opts.message !== undefined || opts.messageHTML !== undefined) {
        const row = el('div', { class: 'dialog-message-row' });
        const iconName = opts.icon === false ? null : (typeof opts.icon === 'string' ? opts.icon : 'info');
        if (iconName) {
          const ic = el('span', { class: 'dialog-icon' });
          ic.appendChild(iconEl(iconName, 32));
          row.appendChild(ic);
        }
        const text = el('div', { class: 'dialog-text' });
        if (opts.messageHTML !== undefined) text.innerHTML = opts.messageHTML;
        else text.textContent = opts.message || '';
        row.appendChild(text);
        body.appendChild(row);
      }
      if (opts.content) {
        if (typeof opts.content === 'string') body.insertAdjacentHTML('beforeend', opts.content);
        else body.appendChild(opts.content);
      }
      const btnRow = el('div', { class: 'dialog-buttons' });
      body.appendChild(btnRow);

      const win = createWindow({
        dialog: true,
        title: opts.title || 'Windows',
        icon: opts.titleIcon === undefined ? null : opts.titleIcon,
        width: width,
        height: 120,
        x: x,
        y: y,
        autoFocus: false,
        className: opts.className || '',
      });
      win.body.appendChild(body);
      win.el.style.height = 'auto';

      let resolved = false;
      let defaultBtnEl = null;
      let entry = null;
      let keyHandler = null;

      function cleanup() {
        if (keyHandler) {
          document.removeEventListener('keydown', keyHandler, true);
          keyHandler = null;
        }
        if (entry) {
          const idx = modalStack.indexOf(entry);
          if (idx >= 0) modalStack.splice(idx, 1);
        }
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }

      function finish(buttonValue) {
        if (resolved) return;
        resolved = true;
        let result = buttonValue;
        if (opts.getValue) {
          if (buttonValue === cancelValue) result = cancelValue;
          else {
            try { result = opts.getValue(body); } catch (err) { console.error(err); result = null; }
          }
        }
        cleanup();
        if (!win.isClosed) win.close();
        resolve(result);
        if (!modalStack.length && wasActive && !wasActive.isClosed) focusWindow(wasActive);
      }

      buttons.forEach(function (b) {
        const buttonEl = el('button', { type: 'button', class: 'w95-btn', text: b.label });
        buttonEl.addEventListener('click', function (e) {
          e.stopPropagation();
          finish(b.value !== undefined ? b.value : b.label);
        });
        if (b.default) defaultBtnEl = buttonEl;
        btnRow.appendChild(buttonEl);
      });

      entry = { win: win, resolve: resolve, overlay: overlay, finish: finish };
      modalStack.push(entry);

      win.onClose = function () {
        if (resolved) return;
        resolved = true;
        cleanup();
        resolve(cancelValue);
        if (!modalStack.length && wasActive && !wasActive.isClosed) focusWindow(wasActive);
      };

      keyHandler = function (e) {
        if (e.isComposing) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(cancelValue);
          return;
        }
        if (e.key === 'Enter') {
          const t = e.target;
          if (t && t.tagName === 'TEXTAREA') return;
          if (t && t.tagName === 'BUTTON' && t.closest && t.closest('.dialog-buttons')) return;
          e.preventDefault();
          e.stopPropagation();
          if (defaultBtnEl) defaultBtnEl.click();
          else if (buttons[0]) finish(buttons[0].value !== undefined ? buttons[0].value : buttons[0].label);
        }
      };
      document.addEventListener('keydown', keyHandler, true);

      if (typeof opts.onOpen === 'function') {
        try { opts.onOpen(body, win); } catch (err) { console.error(err); }
      }
      focusWindow(win);
      if (defaultBtnEl) {
        try { defaultBtnEl.focus({ preventScroll: true }); } catch (err) { defaultBtnEl.focus(); }
      }
    });
  }

  /* ============================================================
     五、桌面（壁纸 / 图标 / 右键菜单）
     ============================================================ */
  const DESKTOP_APPS = [
    { key: 'computer', label: '我的电脑', icon: 'computer', appId: 'computer' },
    { key: 'recycle', label: '回收站', icon: 'recycle', appId: 'recycle' },
    { key: 'notepad', label: '记事本', icon: 'notepad', appId: 'notepad' },
    { key: 'calculator', label: '计算器', icon: 'calculator', appId: 'calculator' },
    { key: 'paint', label: '画图', icon: 'paint', appId: 'paint' },
    { key: 'minesweeper', label: '扫雷', icon: 'mine', appId: 'minesweeper' },
    { key: 'dos', label: 'MS-DOS 命令提示符', icon: 'dos', appId: 'dos' },
  ];

  let selectedIconKey = null;
  let currentWallpaper = '#008080';

  function loadWallpaper() {
    const saved = storage.getJSON(STORAGE_KEYS.wallpaper, null);
    const found = WALLPAPERS.find(function (w) { return w.color === saved; });
    return found ? found.color : WALLPAPERS[0].color;
  }

  function setWallpaper(color, persist) {
    const target = String(color || '').toLowerCase();
    const found = WALLPAPERS.find(function (w) { return w.color === target; });
    if (!found) return false;
    currentWallpaper = found.color;
    document.documentElement.style.setProperty('--w95-desktop', found.color);
    const desktop = document.getElementById('desktop');
    if (desktop) desktop.style.backgroundColor = found.color;
    if (persist !== false) storage.setJSON(STORAGE_KEYS.wallpaper, found.color);
    emit('wallpaper-changed', { color: found.color, name: found.name });
    return true;
  }

  function getDesktopItems() {
    const items = DESKTOP_APPS.map(function (d) {
      return { key: 'app:' + d.key, label: d.label, icon: d.icon, appId: d.appId, isDoc: false };
    });
    fs.listDocs().forEach(function (doc) {
      items.push({
        key: 'doc:' + doc.name,
        label: doc.name,
        icon: 'file-text',
        appId: 'notepad',
        isDoc: true,
        docName: doc.name,
      });
    });
    return items;
  }

  function renderDesktopIcons() {
    const container = document.getElementById('desktop-icons');
    if (!container) return;
    container.innerHTML = '';
    const items = getDesktopItems();
    if (selectedIconKey && !items.some(function (it) { return it.key === selectedIconKey; })) {
      selectedIconKey = null;
    }
    items.forEach(function (item) {
      const iconNode = el('div', {
        class: 'desktop-icon' + (selectedIconKey === item.key ? ' selected' : ''),
        role: 'button',
        tabindex: '0',
        'aria-label': item.label,
        dataset: { key: item.key, app: item.appId, doc: item.isDoc ? item.docName : '' },
      });
      const box = el('span', { class: 'icon-box' });
      box.appendChild(iconEl(item.icon, 32));
      iconNode.appendChild(box);
      iconNode.appendChild(el('span', { class: 'icon-label', text: item.label }));
      iconNode.addEventListener('pointerdown', function (e) {
        if (e.button === 0) {
          e.stopPropagation();
          selectDesktopIcon(item.key);
        }
      });
      iconNode.addEventListener('dblclick', function (e) {
        e.stopPropagation();
        openDesktopItem(item);
      });
      iconNode.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          openDesktopItem(item);
        }
      });
      container.appendChild(iconNode);
    });
  }

  function selectDesktopIcon(key) {
    selectedIconKey = key || null;
    const nodes = document.querySelectorAll('#desktop-icons .desktop-icon');
    Array.prototype.forEach.call(nodes, function (node) {
      const on = node.dataset.key === selectedIconKey;
      node.classList.toggle('selected', on);
      if (on) {
        try { node.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    });
  }

  function openDesktopItem(item) {
    if (item.isDoc) launch('notepad', { docName: item.docName });
    else launch(item.appId);
  }

  function refreshDesktop() {
    const container = document.getElementById('desktop-icons');
    if (!container) return;
    container.classList.add('refreshing');
    window.setTimeout(function () {
      renderDesktopIcons();
      container.classList.remove('refreshing');
    }, 120);
  }

  function updateIconLayout() {
    const container = document.getElementById('desktop-icons');
    if (!container) return;
    const layer = getLayer();
    const layerH = (layer && layer.clientHeight) || Math.max(100, window.innerHeight - 30);
    const rows = Math.max(1, Math.floor((layerH - 10) / 74));
    container.style.setProperty('--icon-rows', String(rows));
  }

  function createNewTextDoc() {
    const name = fs.newDocName();
    fs.saveDoc(name, '');
    selectedIconKey = 'doc:' + name;
    renderDesktopIcons();
    return name;
  }

  function wallpaperMenuItems() {
    return WALLPAPERS.map(function (w) {
      return {
        label: w.name + '  ' + w.color.toUpperCase(),
        swatch: w.color,
        checked: currentWallpaper === w.color,
        action: function () { setWallpaper(w.color); },
      };
    });
  }

  function showDesktopContextMenu(x, y) {
    openRootMenu({
      x: x,
      y: y,
      items: [
        { label: '刷新(&R)', action: function () { refreshDesktop(); } },
        { separator: true },
        { label: '更换复古壁纸颜色(&W)', submenu: wallpaperMenuItems },
        { separator: true },
        { label: '新建文本文档(&T)', action: function () { createNewTextDoc(); } },
      ],
    });
  }

  function showIconContextMenu(item, x, y) {
    const items = [{ label: '打开(&O)', action: function () { openDesktopItem(item); } }];
    if (item.isDoc) {
      items.push({ separator: true });
      items.push({
        label: '删除(&D)',
        action: function () {
          fs.deleteDoc(item.docName);
          if (selectedIconKey === item.key) selectedIconKey = null;
          renderDesktopIcons();
        },
      });
    }
    openRootMenu({ x: x, y: y, items: items });
  }

  /* ============================================================
     六、任务栏 / 时钟 / 开始菜单
     ============================================================ */
  let clockTimer = null;

  function updateClockDisplay() {
    const clockEl = document.getElementById('clock');
    if (!clockEl) return;
    const now = clock.now();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    clockEl.textContent = hh + ':' + mm;
    const days = ['日', '一', '二', '三', '四', '五', '六'];
    clockEl.title = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 星期' + days[now.getDay()];
  }

  function decorateStartItems(items) {
    return (items || []).map(function (it) {
      if (!it || it.separator) return it;
      const copy = Object.assign({}, it);
      if (it.submenu) {
        copy.submenu = function () {
          return decorateStartItems(typeof it.submenu === 'function' ? it.submenu() : it.submenu);
        };
      }
      if (it.action) {
        copy.action = function (a, b) {
          closeStartMenu();
          it.action(a, b);
        };
      }
      return copy;
    });
  }

  function buildStartMenuItems() {
    const docs = fs.listDocs();
    const docItems = docs.length
      ? docs.map(function (d) {
          return { label: d.name, icon: 'file-text', action: function () { launch('notepad', { docName: d.name }); } };
        })
      : [{ label: '（空）', disabled: true }];
    return [
      {
        label: '程序(&P)',
        icon: 'folder',
        submenu: [
          { label: '记事本', icon: 'notepad', action: function () { launch('notepad'); } },
          { label: '计算器', icon: 'calculator', action: function () { launch('calculator'); } },
          { label: '画图', icon: 'paint', action: function () { launch('paint'); } },
          { label: '扫雷', icon: 'mine', action: function () { launch('minesweeper'); } },
          { label: 'MS-DOS 命令提示符', icon: 'dos', action: function () { launch('dos'); } },
          { separator: true },
          { label: '我的电脑', icon: 'computer', action: function () { launch('computer'); } },
          { label: '回收站', icon: 'recycle', action: function () { launch('recycle'); } },
        ],
      },
      { label: '文档(&D)', icon: 'docs', submenu: docItems },
      {
        label: '设置(&S)',
        icon: 'cpanel',
        submenu: [
          { label: '显示属性(&D)…', icon: 'computer', action: function () { openDisplayProperties(); } },
        ],
      },
      { label: '帮助(&H)', icon: 'help', action: function () { openAboutWindows(); } },
      { label: '运行(&R)…', icon: 'run', action: function () { openRunDialog(); } },
      { separator: true },
      { label: '关闭系统(&U)…', icon: 'shutdown', action: function () { openShutdownDialog(); } },
    ];
  }

  function openStartMenu() {
    closeAllMenus();
    const list = document.getElementById('start-menu-list');
    const menu = document.getElementById('start-menu');
    const btn = document.getElementById('start-button');
    if (!list || !menu) return;
    list.innerHTML = '';
    const panel = buildMenuPanel(decorateStartItems(buildStartMenuItems()));
    while (panel.firstChild) list.appendChild(panel.firstChild);
    menu.classList.remove('hidden');
    if (btn) {
      btn.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    }
  }

  function closeStartMenu() {
    const menu = document.getElementById('start-menu');
    if (!menu || menu.classList.contains('hidden')) return;
    menu.classList.add('hidden');
    const btn = document.getElementById('start-button');
    if (btn) {
      btn.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    }
  }

  function toggleStartMenu() {
    const menu = document.getElementById('start-menu');
    if (!menu) return;
    if (menu.classList.contains('hidden')) openStartMenu(); else closeStartMenu();
  }

  /* ============================================================
     七、系统对话框：显示属性 / 运行 / 关于 / 关机
     ============================================================ */
  function openDisplayProperties() {
    const previewState = { color: currentWallpaper };
    const content = document.createElement('div');
    content.className = 'display-props';
    const swatches = WALLPAPERS.map(function (w) {
      return '<button type="button" class="display-swatch" data-color="' + w.color + '" title="' + esc(w.name) +
        '" aria-label="' + esc(w.name) + '" style="background:' + w.color + '"></button>';
    }).join('');
    const initialName = (WALLPAPERS.find(function (w) { return w.color === currentWallpaper; }) || WALLPAPERS[0]).name;
    content.innerHTML =
      '<div class="display-preview-wrap">' +
        '<div class="display-monitor">' +
          '<div class="display-screen" style="background:' + currentWallpaper + '"></div>' +
          '<div class="display-stand"></div>' +
        '</div>' +
      '</div>' +
      '<div class="display-controls">' +
        '<div class="display-label">壁纸颜色(&amp;C):</div>' +
        '<div class="display-swatches">' + swatches + '</div>' +
        '<div class="display-name" data-role="name">' + esc(initialName) + '</div>' +
      '</div>';
    Array.prototype.forEach.call(content.querySelectorAll('.display-swatch'), function (sw) {
      if (sw.dataset.color === previewState.color) sw.classList.add('selected');
      sw.addEventListener('click', function () {
        previewState.color = sw.dataset.color;
        Array.prototype.forEach.call(content.querySelectorAll('.display-swatch'), function (s) {
          s.classList.toggle('selected', s === sw);
        });
        const screen = content.querySelector('.display-screen');
        if (screen) screen.style.background = previewState.color;
        const nameEl = content.querySelector('[data-role="name"]');
        const found = WALLPAPERS.find(function (w) { return w.color === previewState.color; });
        if (nameEl && found) nameEl.textContent = found.name;
      });
    });
    return showDialog({
      title: '显示 属性',
      width: 392,
      content: content,
      buttons: [{ label: '确定', value: 'ok', default: true }, { label: '取消', value: null }],
      getValue: function () { return previewState.color; },
    }).then(function (result) {
      if (result && typeof result === 'string') setWallpaper(result);
      return result;
    });
  }

  function resolveCommand(raw) {
    const s = String(raw == null ? '' : raw).trim().replace(/^["']|["']$/g, '');
    const low = s.toLowerCase();
    const map = {
      'notepad': 'notepad', 'notepad.exe': 'notepad', '记事本': 'notepad',
      'calc': 'calculator', 'calc.exe': 'calculator', 'calculator': 'calculator', '计算器': 'calculator',
      'mspaint': 'paint', 'mspaint.exe': 'paint', 'paint': 'paint', '画图': 'paint',
      'winmine': 'minesweeper', 'winmine.exe': 'minesweeper', 'minesweeper': 'minesweeper', '扫雷': 'minesweeper',
      'command': 'dos', 'command.com': 'dos', 'cmd': 'dos', 'cmd.exe': 'dos', 'dos': 'dos',
      'explorer': 'computer', 'explorer.exe': 'computer', 'computer': 'computer', '我的电脑': 'computer',
      'recycle': 'recycle', '回收站': 'recycle',
    };
    if (map[low]) return { type: 'app', appId: map[low] };
    if (fs.exists(s)) return { type: 'doc', name: s };
    return null;
  }

  function runCommand(raw) {
    const res = resolveCommand(raw);
    if (!res) {
      showDialog({
        title: '运行',
        icon: 'error',
        message: 'Windows 找不到文件“' + raw + '”。请确定文件名是否正确后，再试一次。',
        buttons: [{ label: '确定', value: 'ok', default: true }],
      });
      return false;
    }
    if (res.type === 'app') launch(res.appId);
    else launch('notepad', { docName: res.name });
    return true;
  }

  function openRunDialog() {
    const content = document.createElement('div');
    content.className = 'run-dialog';
    content.innerHTML =
      '<div class="run-row">' +
        '<span class="run-icon"></span>' +
        '<div class="run-field-wrap">' +
          '<label class="run-label" for="run-input">请键入程序、文档或 Internet 资源的名称，Windows 将为您打开它。</label>' +
          '<input id="run-input" class="w95-input run-input" type="text" autocomplete="off" spellcheck="false">' +
        '</div>' +
      '</div>';
    content.querySelector('.run-icon').appendChild(iconEl('run', 32));
    return showDialog({
      title: '运行',
      width: 400,
      content: content,
      buttons: [{ label: '确定', value: 'ok', default: true }, { label: '取消', value: null }],
      onOpen: function () {
        window.setTimeout(function () {
          const inp = content.querySelector('#run-input');
          if (inp) inp.focus();
        }, 0);
      },
      getValue: function (body) {
        const inp = body.querySelector('#run-input');
        return inp ? inp.value.trim() : '';
      },
    }).then(function (result) {
      if (typeof result === 'string' && result) runCommand(result);
    });
  }

  function openAboutWindows() {
    const content = document.createElement('div');
    content.className = 'about-box';
    content.innerHTML =
      '<div class="about-banner">' +
        '<span class="about-flag"></span>' +
        '<div class="about-title"><div class="about-microsoft">Microsoft</div><div class="about-product">Windows 95</div></div>' +
      '</div>' +
      '<div class="about-text">' +
        '<div>版本 4.00.950</div>' +
        '<div>版权所有 (C) 1981-1995 Microsoft Corp.</div>' +
        '<div class="about-muted">此产品受美国和国际版权法保护。</div>' +
      '</div>';
    content.querySelector('.about-flag').appendChild(iconEl('winflag', 48));
    return showDialog({
      title: '关于 Windows 95',
      width: 396,
      content: content,
      buttons: [{ label: '确定', value: 'ok', default: true }],
    });
  }

  function enterShutdownScreen(mode) {
    const screen = document.getElementById('shutdown-screen');
    if (!screen) return;
    screen.dataset.mode = mode || 'shutdown';
    screen.classList.remove('hidden');
    closeStartMenu();
  }

  function exitShutdownScreen() {
    const screen = document.getElementById('shutdown-screen');
    if (!screen || screen.classList.contains('hidden')) return;
    const mode = screen.dataset.mode || 'shutdown';
    screen.classList.add('hidden');
    if (mode === 'dos') launch('dos');
    else refreshDesktop();
    updateClockDisplay();
  }

  function openShutdownDialog() {
    const content = document.createElement('div');
    content.className = 'shutdown-dialog';
    content.innerHTML =
      '<div class="shutdown-dialog-title">希望计算机做什么?</div>' +
      '<label class="shutdown-opt"><input type="radio" name="shutdown-action" value="shutdown" checked> 关闭计算机(&amp;S)</label>' +
      '<label class="shutdown-opt"><input type="radio" name="shutdown-action" value="restart"> 重新启动计算机(&amp;R)</label>' +
      '<label class="shutdown-opt"><input type="radio" name="shutdown-action" value="dos"> 重新启动计算机并切换到 MS-DOS 方式(&amp;M)</label>';
    return showDialog({
      title: '关闭 Windows',
      width: 344,
      content: content,
      buttons: [{ label: '是(&Y)', value: 'yes', default: true }, { label: '否(&N)', value: null }],
      getValue: function (body) {
        const checked = body.querySelector('input[name="shutdown-action"]:checked');
        return checked ? checked.value : 'shutdown';
      },
    }).then(function (result) {
      if (result) enterShutdownScreen(result);
    });
  }

  /* ============================================================
     八、视口尺寸变化
     ============================================================ */
  function handleViewportResize() {
    updateIconLayout();
    if (rootMenu) closeAllMenus();
    const layer = getLayer();
    if (!layer) return;
    const layerW = layer.clientWidth;
    const layerH = layer.clientHeight;
    windows.forEach(function (w) {
      if (w.isClosed || w.isDialog) return;
      if (w.isMaximized) { notifyResize(w); return; }
      const b = w.bounds;
      let changed = false;
      if (b.y > layerH - 24) { b.y = Math.max(0, layerH - 24); changed = true; }
      if (b.y < 0) { b.y = 0; changed = true; }
      if (b.x > layerW - 80) { b.x = Math.max(0, layerW - 80); changed = true; }
      if (b.x + b.width < 80) { b.x = Math.max(0, 80 - b.width); changed = true; }
      if (b.width > layerW && b.x < 0) { b.x = 0; changed = true; }
      if (changed) {
        applyBounds(w);
        notifyResize(w);
      }
    });
  }

  /* ============================================================
     九、初始化
     ============================================================ */
  let initialized = false;

  function init() {
    if (initialized) return;
    initialized = true;

    setWallpaper(loadWallpaper(), false);
    renderDesktopIcons();
    updateIconLayout();

    updateClockDisplay();
    if (clockTimer) window.clearInterval(clockTimer);
    clockTimer = window.setInterval(updateClockDisplay, 1000);

    // 关机画面图标与恢复
    const shutdownLogo = document.getElementById('shutdown-logo');
    if (shutdownLogo && !shutdownLogo.firstChild) shutdownLogo.appendChild(iconEl('winflag', 64));
    const shutdownScreen = document.getElementById('shutdown-screen');
    if (shutdownScreen) {
      shutdownScreen.addEventListener('click', exitShutdownScreen);
    }

    // 开始按钮
    const startBtn = document.getElementById('start-button');
    if (startBtn) {
      startBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleStartMenu();
      });
    }

    // 桌面空白区域：清除选择 / 取消激活窗口 / 关闭开始菜单
    const desktop = document.getElementById('desktop');
    if (desktop) {
      desktop.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        if (e.target.closest && e.target.closest('.desktop-icon')) return;
        if (selectedIconKey !== null) selectDesktopIcon(null);
        if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('desktop-icon')) {
          document.activeElement.blur();
        }
        clearActiveWindow();
        closeStartMenu();
      });
    }

    // 右键菜单（桌面 / 桌面图标）
    const os = document.getElementById('os');
    if (os) {
      os.addEventListener('contextmenu', function (e) {
        const target = e.target;
        if (target.closest && target.closest('.window, #taskbar, #start-menu, .menu')) return;
        e.preventDefault();
        const iconNode = target.closest ? target.closest('.desktop-icon') : null;
        if (iconNode) {
          const key = iconNode.dataset.key;
          const item = getDesktopItems().find(function (it) { return it.key === key; });
          if (item) {
            selectDesktopIcon(key);
            showIconContextMenu(item, e.clientX, e.clientY);
          }
          return;
        }
        if (target.closest && target.closest('#desktop')) {
          showDesktopContextMenu(e.clientX, e.clientY);
        }
      });
    }

    // 点击开始菜单/开始按钮之外：关闭开始菜单
    document.addEventListener('pointerdown', function (e) {
      if (!e.target.closest) return;
      if (!e.target.closest('#start-menu') && !e.target.closest('#start-button')) closeStartMenu();
    }, true);

    // 全局按键：Escape / F2 等
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (rootMenu) { closeAllMenus(); return; }
        const startMenu = document.getElementById('start-menu');
        if (startMenu && !startMenu.classList.contains('hidden')) { closeStartMenu(); return; }
        if (shutdownScreen && !shutdownScreen.classList.contains('hidden')) { exitShutdownScreen(); }
      }
    });

    window.addEventListener('resize', handleViewportResize);

    on('docs-changed', function () { renderDesktopIcons(); });
  }

  /* ============================================================
     十、对外接口
     ============================================================ */
  const Win95 = {
    version: '4.00.950',
    registerApp: registerApp,
    launch: launch,
    addStyles: addStyles,
    fs: fs,
    storage: storage,
    clock: clock,
    WALLPAPERS: WALLPAPERS,
    getWallpaper: function () { return currentWallpaper; },
    setWallpaper: setWallpaper,
    el: el,
    iconEl: iconEl,
    mnemonicHTML: mnemonicHTML,
    buildMenuBar: buildMenuBar,
    openMenu: openRootMenu,
    closeMenus: closeAllMenus,
    dialog: showDialog,
    createWindow: createWindow,
    getWindows: function () { return windows.slice(); },
    getWindowByApp: getWindowByApp,
    getActiveWindow: function () { return activeWindow; },
    focusWindow: focusWindow,
    clearActiveWindow: clearActiveWindow,
    on: on,
    emit: emit,
    desktop: {
      refresh: renderDesktopIcons,
      refreshWithBlink: refreshDesktop,
      setWallpaper: setWallpaper,
      openDisplayProperties: openDisplayProperties,
      createNewTextDoc: createNewTextDoc,
      getSelectedIcon: function () { return selectedIconKey; },
    },
    startMenu: { open: openStartMenu, close: closeStartMenu, toggle: toggleStartMenu },
    runCommand: runCommand,
    openDisplayProperties: openDisplayProperties,
    openRunDialog: openRunDialog,
    openAboutWindows: openAboutWindows,
    openShutdownDialog: openShutdownDialog,
  };
  Object.defineProperty(Win95, 'windows', {
    get: function () { return windows.slice(); },
    enumerable: true,
  });
  Object.defineProperty(Win95, 'apps', {
    get: function () { return apps; },
    enumerable: true,
  });
  window.Win95 = Win95;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();