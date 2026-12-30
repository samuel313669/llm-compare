(function () {
  window.Win95 = window.Win95 || {};

  const windows = new Map(); // id -> winRecord
  const windowOrder = []; // creation order for taskbar tabs
  const listeners = new Set();
  let zCounter = 110;
  let winIdCounter = 0;
  let activeWinId = null;
  let cascadeIndex = 0;

  function getLayer() {
    return document.getElementById('windows-layer');
  }

  function getViewportSize() {
    const layer = getLayer();
    if (layer) {
      const r = layer.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return { width: r.width, height: r.height };
      }
    }
    return {
      width: window.innerWidth,
      height: Math.max(200, window.innerHeight - 30)
    };
  }

  function notify() {
    listeners.forEach((cb) => {
      try {
        cb();
      } catch (_e) {
        // isolate subscriber errors
      }
    });
  }

  function clampPosition(x, y, width, height) {
    const vp = getViewportSize();
    const maxX = Math.max(0, vp.width - width);
    const minX = width > vp.width ? vp.width - width : 0;
    const minY = 0;
    const maxY = Math.max(0, vp.height - 28);
    return {
      x: Math.round(Math.max(minX, Math.min(x, maxX))),
      y: Math.round(Math.max(minY, Math.min(y, maxY)))
    };
  }

  function applyRect(rec) {
    if (rec.maximized) return;
    const clamped = clampPosition(rec.x, rec.y, rec.width, rec.height);
    rec.x = clamped.x;
    rec.y = clamped.y;
    rec.el.style.left = rec.x + 'px';
    rec.el.style.top = rec.y + 'px';
    rec.el.style.width = rec.width + 'px';
    rec.el.style.height = rec.height + 'px';
  }

  function updateActiveClasses() {
    windows.forEach((rec) => {
      const isAct = rec.id === activeWinId && !rec.minimized;
      rec.el.classList.toggle('active', isAct);
    });
  }

  function focusTopAvailable(excludeId) {
    let best = null;
    windows.forEach((rec) => {
      if (rec.id === excludeId || rec.minimized) return;
      if (!best || rec.zIndex > best.zIndex) {
        best = rec;
      }
    });
    if (best) {
      focus(best.id);
    } else {
      activeWinId = null;
      updateActiveClasses();
      notify();
    }
  }

  function focus(winId) {
    const rec = windows.get(winId);
    if (!rec) return;
    if (rec.minimized) {
      rec.minimized = false;
      rec.el.classList.remove('minimized');
    }
    zCounter += 1;
    rec.zIndex = zCounter;
    rec.el.style.zIndex = String(rec.zIndex);
    activeWinId = rec.id;
    updateActiveClasses();
    if (document.activeElement && !rec.el.contains(document.activeElement) && document.activeElement.closest && document.activeElement.closest('.desktop')) {
      document.activeElement.blur();
    }
    if (typeof rec.onFocus === 'function') {
      try {
        rec.onFocus(rec.api);
      } catch (_e) {
        // ignore
      }
    }
    notify();
  }

  function minimize(winId) {
    const rec = windows.get(winId);
    if (!rec || rec.minimized) return;
    rec.minimized = true;
    rec.el.classList.add('minimized');
    if (activeWinId === winId) {
      focusTopAvailable(winId);
    } else {
      notify();
    }
  }

  function restore(winId) {
    const rec = windows.get(winId);
    if (!rec) return;
    if (rec.minimized) {
      rec.minimized = false;
      rec.el.classList.remove('minimized');
    }
    focus(winId);
  }

  function toggleMaximize(winId) {
    const rec = windows.get(winId);
    if (!rec || !rec.maximizable) return;
    const maxBtn = rec.el.querySelector('[data-action="maximize"]');

    if (!rec.maximized) {
      rec.prevRect = { x: rec.x, y: rec.y, width: rec.width, height: rec.height };
      rec.maximized = true;
      rec.el.classList.add('maximized');
      if (maxBtn) {
        maxBtn.innerHTML = window.Win95.icons.get('ctrl-restore', 10);
        maxBtn.title = '还原';
      }
    } else {
      rec.maximized = false;
      rec.el.classList.remove('maximized');
      if (rec.prevRect) {
        rec.x = rec.prevRect.x;
        rec.y = rec.prevRect.y;
        rec.width = rec.prevRect.width;
        rec.height = rec.prevRect.height;
      }
      applyRect(rec);
      if (maxBtn) {
        maxBtn.innerHTML = window.Win95.icons.get('ctrl-max', 10);
        maxBtn.title = '最大化';
      }
    }
    focus(winId);
    if (typeof rec.onResize === 'function') {
      try {
        rec.onResize(rec.api);
      } catch (_e) {
        // ignore
      }
    }
    notify();
  }

  function close(winId) {
    const rec = windows.get(winId);
    if (!rec) return;
    if (typeof rec.onBeforeClose === 'function') {
      const allowed = rec.onBeforeClose(rec.api);
      if (allowed === false) return;
    }
    if (typeof rec.onClose === 'function') {
      try {
        rec.onClose(rec.api);
      } catch (_e) {
        // ignore
      }
    }
    rec.el.remove();
    windows.delete(winId);
    const idx = windowOrder.indexOf(winId);
    if (idx !== -1) windowOrder.splice(idx, 1);

    if (activeWinId === winId) {
      focusTopAvailable(winId);
    } else {
      notify();
    }
  }

  function attachDrag(rec, titlebar) {
    titlebar.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('.win95-ctrl-btn')) return;
      focus(rec.id);
      if (rec.maximized) return;

      const startMouseX = e.clientX;
      const startMouseY = e.clientY;
      const origX = rec.x;
      const origY = rec.y;

      const onMove = (me) => {
        const dx = me.clientX - startMouseX;
        const dy = me.clientY - startMouseY;
        const clamped = clampPosition(origX + dx, origY + dy, rec.width, rec.height);
        rec.x = clamped.x;
        rec.y = clamped.y;
        rec.el.style.left = rec.x + 'px';
        rec.el.style.top = rec.y + 'px';
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    titlebar.addEventListener('dblclick', (e) => {
      if (e.target.closest('.win95-ctrl-btn')) return;
      if (rec.maximizable) {
        toggleMaximize(rec.id);
      }
    });
  }

  function attachResizeHandles(rec) {
    const dirs = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
    for (const dir of dirs) {
      const handle = document.createElement('div');
      handle.className = `win95-resize-handle win95-resize-${dir}`;
      handle.dataset.dir = dir;
      handle.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || rec.maximized) return;
        e.preventDefault();
        e.stopPropagation();
        focus(rec.id);

        const vp = getViewportSize();
        const startX = e.clientX;
        const startY = e.clientY;
        const init = { x: rec.x, y: rec.y, w: rec.width, h: rec.height };

        const onMove = (me) => {
          const dx = me.clientX - startX;
          const dy = me.clientY - startY;
          let nextX = init.x;
          let nextY = init.y;
          let nextW = init.w;
          let nextH = init.h;

          if (dir.includes('e')) {
            nextW = Math.max(rec.minWidth, Math.min(vp.width - init.x, init.w + dx));
          }
          if (dir.includes('s')) {
            nextH = Math.max(rec.minHeight, Math.min(vp.height - init.y, init.h + dy));
          }
          if (dir.includes('w')) {
            const proposedW = init.w - dx;
            if (proposedW >= rec.minWidth) {
              nextW = proposedW;
              nextX = init.x + dx;
            } else {
              nextW = rec.minWidth;
              nextX = init.x + (init.w - rec.minWidth);
            }
          }
          if (dir.includes('n')) {
            const proposedH = init.h - dy;
            const proposedY = init.y + dy;
            if (proposedH >= rec.minHeight && proposedY >= 0) {
              nextH = proposedH;
              nextY = proposedY;
            } else if (proposedY < 0) {
              nextY = 0;
              nextH = Math.max(rec.minHeight, init.h + init.y);
            } else {
              nextH = rec.minHeight;
              nextY = init.y + (init.h - rec.minHeight);
            }
          }

          rec.x = Math.round(nextX);
          rec.y = Math.round(nextY);
          rec.width = Math.round(nextW);
          rec.height = Math.round(nextH);
          applyRect(rec);
          if (typeof rec.onResize === 'function') {
            try {
              rec.onResize(rec.api);
            } catch (_e) {
              // ignore
            }
          }
        };

        const onUp = () => {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
        };

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
      rec.el.appendChild(handle);
    }
  }

  function open(options) {
    const o = options || {};

    // Single-instance check
    if (o.singleInstance && o.appId) {
      for (const rec of windows.values()) {
        if (rec.appId === o.appId) {
          focus(rec.id);
          return rec.api;
        }
      }
    }

    const vp = getViewportSize();
    const width = Math.min(o.width || 460, vp.width - 24);
    const height = Math.min(o.height || 340, vp.height - 24);
    const offset = (cascadeIndex % 7) * 26;
    cascadeIndex += 1;

    const defaultX = Math.min(110 + offset, Math.max(12, vp.width - width - 16));
    const defaultY = Math.min(36 + offset, Math.max(8, vp.height - height - 16));

    const id = o.id || `win-${++winIdCounter}`;
    const el = document.createElement('div');
    el.className = 'win95-window';
    el.dataset.winId = id;
    if (o.appId) el.dataset.appId = o.appId;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', o.title || 'Window');

    const titlebar = document.createElement('div');
    titlebar.className = 'win95-titlebar';

    const tbLeft = document.createElement('div');
    tbLeft.className = 'win95-titlebar-left';

    const iconWrap = document.createElement('span');
    iconWrap.className = 'win95-titlebar-icon';
    iconWrap.innerHTML = window.Win95.icons.get(o.icon || 'computer', 16);

    const titleText = document.createElement('span');
    titleText.className = 'win95-titlebar-text';
    titleText.textContent = o.title || 'Windows 95';

    tbLeft.appendChild(iconWrap);
    tbLeft.appendChild(titleText);

    const controls = document.createElement('div');
    controls.className = 'win95-titlebar-controls';

    const minimizable = o.minimizable !== false;
    const maximizable = o.maximizable !== false;
    const resizable = o.resizable !== false;

    if (minimizable) {
      const minBtn = document.createElement('button');
      minBtn.type = 'button';
      minBtn.className = 'win95-ctrl-btn';
      minBtn.dataset.action = 'minimize';
      minBtn.title = '最小化';
      minBtn.innerHTML = window.Win95.icons.get('ctrl-min', 10);
      minBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        minimize(id);
      });
      controls.appendChild(minBtn);
    }

    if (maximizable) {
      const maxBtn = document.createElement('button');
      maxBtn.type = 'button';
      maxBtn.className = 'win95-ctrl-btn';
      maxBtn.dataset.action = 'maximize';
      maxBtn.title = '最大化';
      maxBtn.innerHTML = window.Win95.icons.get('ctrl-max', 10);
      maxBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMaximize(id);
      });
      controls.appendChild(maxBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'win95-ctrl-btn';
    closeBtn.dataset.action = 'close';
    closeBtn.title = '关闭';
    closeBtn.innerHTML = window.Win95.icons.get('ctrl-close', 10);
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      close(id);
    });
    controls.appendChild(closeBtn);

    titlebar.appendChild(tbLeft);
    titlebar.appendChild(controls);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'win95-window-body' + (o.bodyClass ? ' ' + o.bodyClass : '');
    if (o.contentEl) {
      bodyEl.appendChild(o.contentEl);
    }

    el.appendChild(titlebar);
    el.appendChild(bodyEl);

    const rec = {
      id,
      appId: o.appId || 'generic',
      title: o.title || 'Windows 95',
      icon: o.icon || 'computer',
      el,
      bodyEl,
      titleTextEl: titleText,
      iconWrapEl: iconWrap,
      x: typeof o.x === 'number' ? o.x : defaultX,
      y: typeof o.y === 'number' ? o.y : defaultY,
      width,
      height,
      minWidth: o.minWidth || 200,
      minHeight: o.minHeight || 140,
      resizable,
      maximizable,
      minimizable,
      minimized: false,
      maximized: false,
      prevRect: null,
      zIndex: ++zCounter,
      onClose: o.onClose || null,
      onBeforeClose: o.onBeforeClose || null,
      onFocus: o.onFocus || null,
      onResize: o.onResize || null,
      api: null
    };

    rec.api = {
      id: rec.id,
      appId: rec.appId,
      el: rec.el,
      bodyEl: rec.bodyEl,
      setTitle(nextTitle) {
        rec.title = String(nextTitle || '');
        rec.titleTextEl.textContent = rec.title;
        rec.el.setAttribute('aria-label', rec.title);
        notify();
      },
      setIcon(nextIcon) {
        rec.icon = nextIcon;
        rec.iconWrapEl.innerHTML = window.Win95.icons.get(nextIcon, 16);
        notify();
      },
      getTitle() {
        return rec.title;
      },
      focus: () => focus(rec.id),
      minimize: () => minimize(rec.id),
      restore: () => restore(rec.id),
      maximize: () => {
        if (!rec.maximized) toggleMaximize(rec.id);
      },
      toggleMaximize: () => toggleMaximize(rec.id),
      close: () => close(rec.id),
      isActive: () => activeWinId === rec.id && !rec.minimized,
      isMinimized: () => rec.minimized,
      isMaximized: () => rec.maximized,
      setOnClose(fn) {
        rec.onClose = fn;
      },
      setOnBeforeClose(fn) {
        rec.onBeforeClose = fn;
      },
      setOnFocus(fn) {
        rec.onFocus = fn;
      },
      setOnResize(fn) {
        rec.onResize = fn;
      }
    };

    el.addEventListener('mousedown', () => {
      if (window.Win95.desktop && window.Win95.desktop.closeContextMenu) {
        window.Win95.desktop.closeContextMenu();
      }
      if (window.Win95.taskbar && window.Win95.taskbar.toggleStartMenu) {
        window.Win95.taskbar.toggleStartMenu(false);
      }
      focus(id);
    });

    attachDrag(rec, titlebar);
    if (resizable) {
      attachResizeHandles(rec);
    }

    windows.set(id, rec);
    windowOrder.push(id);
    getLayer().appendChild(el);
    applyRect(rec);
    focus(id);

    return rec.api;
  }

  // Reusable authentic Win95 dropdown Menu Bar helper for built-in apps
  function createMenuBar(menuSpecs) {
    const bar = document.createElement('div');
    bar.className = 'win95-menubar';
    let openItem = null;

    function closeAll() {
      if (openItem) {
        openItem.classList.remove('open');
        openItem = null;
      }
    }

    for (const spec of menuSpecs) {
      const item = document.createElement('div');
      item.className = 'win95-menubar-item';
      item.textContent = spec.label;
      if (spec.id) item.dataset.menuId = spec.id;

      const drop = document.createElement('div');
      drop.className = 'win95-menubar-dropdown';

      function rebuildDropdown() {
        drop.innerHTML = '';
        const entries = typeof spec.items === 'function' ? spec.items() : spec.items;
        for (const entry of entries) {
          if (entry.separator) {
            const sep = document.createElement('div');
            sep.className = 'win95-menu-sep';
            drop.appendChild(sep);
            continue;
          }
          const row = document.createElement('div');
          row.className = 'win95-menu-item' + (entry.disabled ? ' disabled' : '');
          if (entry.actionId) row.dataset.action = entry.actionId;
          const checkHtml = entry.checked ? '<span class="win95-menu-check">✓</span>' : '';
          const shortcutHtml = entry.shortcut
            ? `<span style="margin-left:14px;opacity:0.8;">${entry.shortcut}</span>`
            : '';
          row.innerHTML = `${checkHtml}<span>${entry.label}</span>${shortcutHtml}`;
          row.addEventListener('mousedown', (e) => e.stopPropagation());
          row.addEventListener('click', (e) => {
            e.stopPropagation();
            if (entry.disabled) return;
            closeAll();
            if (typeof entry.onClick === 'function') entry.onClick();
          });
          drop.appendChild(row);
        }
      }

      item.appendChild(drop);

      item.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        if (openItem === item) {
          closeAll();
        } else {
          closeAll();
          rebuildDropdown();
          item.classList.add('open');
          openItem = item;
        }
      });

      item.addEventListener('mouseenter', () => {
        if (openItem && openItem !== item) {
          closeAll();
          rebuildDropdown();
          item.classList.add('open');
          openItem = item;
        }
      });

      bar.appendChild(item);
    }

    const onDocDown = (e) => {
      if (openItem && !bar.contains(e.target)) {
        closeAll();
      }
    };
    const onDocKey = (e) => {
      if (e.key === 'Escape') closeAll();
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onDocKey);

    bar._cleanup = () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onDocKey);
    };
    bar._closeAll = closeAll;
    return bar;
  }

  function init() {
    window.addEventListener('resize', () => {
      windows.forEach((rec) => {
        if (!rec.maximized) {
          applyRect(rec);
        }
      });
    });

    // Clicking bare desktop unfocuses active window
    const desk = document.getElementById('desktop');
    if (desk) {
      desk.addEventListener('mousedown', () => {
        if (activeWinId !== null) {
          activeWinId = null;
          updateActiveClasses();
          notify();
        }
      });
    }

    // Alt+F4 closes active window
    document.addEventListener('keydown', (e) => {
      if (e.altKey && e.key === 'F4' && activeWinId) {
        e.preventDefault();
        close(activeWinId);
      }
    });
  }

  window.Win95.ui = window.Win95.ui || {};
  window.Win95.ui.createMenuBar = createMenuBar;

  window.Win95.wm = {
    init,
    open,
    focus,
    minimize,
    restore,
    toggleMaximize,
    close,
    getWindow(id) {
      const rec = windows.get(id);
      return rec ? rec.api : null;
    },
    getActiveWindow() {
      const rec = windows.get(activeWinId);
      return rec && !rec.minimized ? rec.api : null;
    },
    listWindows() {
      return windowOrder
        .map((id) => windows.get(id))
        .filter(Boolean)
        .map((rec) => ({
          id: rec.id,
          appId: rec.appId,
          title: rec.title,
          icon: rec.icon,
          minimized: rec.minimized,
          maximized: rec.maximized,
          active: rec.id === activeWinId && !rec.minimized,
          zIndex: rec.zIndex
        }));
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }
  };
})();
