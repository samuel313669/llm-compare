(function (W) {
  "use strict";

  var TASKBAR_HEIGHT = 28;
  var windowsMap = {};
  var windowOrder = [];
  var activeId = null;
  var zCounter = 100;
  var idCounter = 1;
  var cascadeIndex = 0;
  var openMenuBarCleanup = null;

  var windowsLayer = null;
  var tasksContainer = null;
  var startBtn = null;
  var startMenu = null;
  var startItems = null;
  var clockEl = null;
  var clockTimer = null;

  function desktopSize() {
    var desk = document.getElementById("win95-desktop");
    if (desk) {
      return { w: desk.clientWidth || window.innerWidth, h: desk.clientHeight || (window.innerHeight - TASKBAR_HEIGHT) };
    }
    return { w: window.innerWidth, h: Math.max(200, window.innerHeight - TASKBAR_HEIGHT) };
  }

  function clampPosition(left, top, width, height) {
    var size = desktopSize();
    var minVisibleX = Math.min(100, Math.max(48, width * 0.4));
    var minLeft = -(width - minVisibleX);
    var maxLeft = Math.max(0, size.w - minVisibleX);
    var maxTop = Math.max(0, size.h - 24);
    var clampedLeft = Math.max(minLeft, Math.min(maxLeft, left));
    var clampedTop = Math.max(0, Math.min(maxTop, top));
    return { left: Math.round(clampedLeft), top: Math.round(clampedTop) };
  }

  function updateTaskbar() {
    if (!tasksContainer) return;
    tasksContainer.innerHTML = "";
    windowOrder.forEach(function (id) {
      var win = windowsMap[id];
      if (!win) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "win95-btn win95-task-btn";
      btn.dataset.winId = id;
      if (id === activeId && !win.minimized) {
        btn.classList.add("is-active");
      }
      btn.title = win.title;
      btn.innerHTML =
        '<span class="win95-task-btn-icon">' +
        W.icons.get(win.icon) +
        "</span>" +
        '<span class="win95-task-btn-label">' +
        W.escapeHtml(win.title) +
        "</span>";
      btn.addEventListener("click", function () {
        toggleWindowFromTaskbar(id);
      });
      tasksContainer.appendChild(btn);
    });
  }

  function toggleWindowFromTaskbar(id) {
    var win = windowsMap[id];
    if (!win) return;
    closeStartMenu();
    if (win.minimized) {
      win.minimized = false;
      win.el.classList.remove("is-minimized");
      focusWindow(id);
    } else if (activeId === id) {
      minimizeWindow(id);
    } else {
      focusWindow(id);
    }
  }

  function syncActiveClasses() {
    Object.keys(windowsMap).forEach(function (id) {
      var w = windowsMap[id];
      w.el.classList.toggle("is-active", id === activeId && !w.minimized);
    });
    updateTaskbar();
  }

  function focusWindow(id) {
    var win = windowsMap[id];
    if (!win) return;
    if (win.minimized) {
      win.minimized = false;
      win.el.classList.remove("is-minimized");
    }
    zCounter += 1;
    win.zIndex = zCounter;
    win.el.style.zIndex = String(zCounter);
    activeId = id;
    syncActiveClasses();
    if (typeof win.onFocus === "function") win.onFocus();
  }

  function deactivateAll() {
    activeId = null;
    syncActiveClasses();
  }

  function focusTopVisible() {
    var best = null;
    Object.keys(windowsMap).forEach(function (id) {
      var w = windowsMap[id];
      if (w.minimized) return;
      if (!best || w.zIndex > best.zIndex) best = w;
    });
    if (best) {
      activeId = best.id;
      syncActiveClasses();
    } else {
      activeId = null;
      syncActiveClasses();
    }
  }

  function minimizeWindow(id) {
    var win = windowsMap[id];
    if (!win) return;
    win.minimized = true;
    win.el.classList.add("is-minimized");
    if (activeId === id) focusTopVisible();
    else syncActiveClasses();
  }

  function toggleMaximize(id) {
    var win = windowsMap[id];
    if (!win || !win.resizable) return;
    if (!win.maximized) {
      win.restoreRect = {
        left: parseInt(win.el.style.left, 10) || 40,
        top: parseInt(win.el.style.top, 10) || 30,
        width: win.el.offsetWidth,
        height: win.el.offsetHeight,
      };
      win.maximized = true;
      win.el.classList.add("is-maximized");
      win.maxBtn.innerHTML = W.icons.get("btnRestore");
      win.maxBtn.title = "还原";
      win.maxBtn.setAttribute("aria-label", "还原");
    } else {
      win.maximized = false;
      win.el.classList.remove("is-maximized");
      if (win.restoreRect) {
        var clamped = clampPosition(win.restoreRect.left, win.restoreRect.top, win.restoreRect.width, win.restoreRect.height);
        win.el.style.left = clamped.left + "px";
        win.el.style.top = clamped.top + "px";
        win.el.style.width = win.restoreRect.width + "px";
        win.el.style.height = win.restoreRect.height + "px";
      }
      win.maxBtn.innerHTML = W.icons.get("btnMax");
      win.maxBtn.title = "最大化";
      win.maxBtn.setAttribute("aria-label", "最大化");
    }
    focusWindow(id);
  }

  function closeWindow(id, force) {
    var win = windowsMap[id];
    if (!win) return false;
    if (!force && typeof win.onClose === "function") {
      var allow = win.onClose(function closeForce() {
        closeWindow(id, true);
      });
      if (allow === false) return false;
    }
    if (win.el.parentNode) win.el.parentNode.removeChild(win.el);
    delete windowsMap[id];
    var idx = windowOrder.indexOf(id);
    if (idx >= 0) windowOrder.splice(idx, 1);
    if (activeId === id) focusTopVisible();
    else updateTaskbar();
    return true;
  }

  function findWindowByApp(appId) {
    for (var i = 0; i < windowOrder.length; i++) {
      var id = windowOrder[i];
      if (windowsMap[id] && windowsMap[id].appId === appId) return id;
    }
    return null;
  }

  function attachDrag(win, titlebar) {
    titlebar.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      if (e.target.closest("button")) return;
      focusWindow(win.id);
      if (win.maximized) return;

      e.preventDefault();
      var startX = e.clientX;
      var startY = e.clientY;
      var origLeft = parseInt(win.el.style.left, 10) || 0;
      var origTop = parseInt(win.el.style.top, 10) || 0;
      var w = win.el.offsetWidth;
      var h = win.el.offsetHeight;

      function onMove(ev) {
        var next = clampPosition(origLeft + (ev.clientX - startX), origTop + (ev.clientY - startY), w, h);
        win.el.style.left = next.left + "px";
        win.el.style.top = next.top + "px";
      }

      function onUp() {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      }

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });

    titlebar.addEventListener("dblclick", function (e) {
      if (e.target.closest("button")) return;
      if (win.resizable) toggleMaximize(win.id);
    });
  }

  function attachResize(win, handle, dir) {
    handle.addEventListener("mousedown", function (e) {
      if (e.button !== 0 || !win.resizable || win.maximized) return;
      e.preventDefault();
      e.stopPropagation();
      focusWindow(win.id);

      var startX = e.clientX;
      var startY = e.clientY;
      var startW = win.el.offsetWidth;
      var startH = win.el.offsetHeight;
      var size = desktopSize();
      var origLeft = parseInt(win.el.style.left, 10) || 0;
      var origTop = parseInt(win.el.style.top, 10) || 0;

      function onMove(ev) {
        if (dir === "e" || dir === "se") {
          var newW = Math.max(win.minWidth, Math.min(size.w - origLeft + 80, startW + (ev.clientX - startX)));
          win.el.style.width = Math.round(newW) + "px";
        }
        if (dir === "s" || dir === "se") {
          var newH = Math.max(win.minHeight, Math.min(size.h - origTop, startH + (ev.clientY - startY)));
          win.el.style.height = Math.round(newH) + "px";
        }
      }

      function onUp() {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      }

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  }

  function openWindow(opts) {
    var id = "win-" + idCounter++;
    var size = desktopSize();
    var resizable = opts.resizable !== false;
    var width = Math.min(opts.width || 480, Math.max(240, size.w - 30));
    var height = Math.min(opts.height || 340, Math.max(160, size.h - 24));

    var baseLeft = opts.left != null ? opts.left : 112 + (cascadeIndex % 7) * 28;
    var baseTop = opts.top != null ? opts.top : 24 + (cascadeIndex % 7) * 26;
    cascadeIndex += 1;
    var pos = clampPosition(baseLeft, baseTop, width, height);

    var el = document.createElement("div");
    el.id = id;
    el.className = "win95-window" + (resizable ? " is-resizable" : "");
    el.dataset.appId = opts.appId || "generic";
    el.style.left = pos.left + "px";
    el.style.top = pos.top + "px";
    el.style.width = width + "px";
    el.style.height = height + "px";

    var titlebar = document.createElement("div");
    titlebar.className = "win95-titlebar";

    var iconSpan = document.createElement("span");
    iconSpan.className = "win95-titlebar-icon";
    iconSpan.innerHTML = W.icons.get(opts.icon || "exe");

    var titleSpan = document.createElement("span");
    titleSpan.className = "win95-titlebar-title";
    titleSpan.textContent = opts.title || "窗口";

    var controls = document.createElement("div");
    controls.className = "win95-titlebar-controls";

    var minBtn = document.createElement("button");
    minBtn.type = "button";
    minBtn.className = "win95-caption-btn";
    minBtn.dataset.action = "minimize";
    minBtn.title = "最小化";
    minBtn.setAttribute("aria-label", "最小化");
    minBtn.innerHTML = W.icons.get("btnMin");

    var maxBtn = document.createElement("button");
    maxBtn.type = "button";
    maxBtn.className = "win95-caption-btn";
    maxBtn.dataset.action = "maximize";
    maxBtn.title = "最大化";
    maxBtn.setAttribute("aria-label", "最大化");
    maxBtn.innerHTML = W.icons.get("btnMax");
    if (!resizable) maxBtn.disabled = true;

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "win95-caption-btn";
    closeBtn.dataset.action = "close";
    closeBtn.title = "关闭";
    closeBtn.setAttribute("aria-label", "关闭");
    closeBtn.innerHTML = W.icons.get("btnClose");

    controls.appendChild(minBtn);
    controls.appendChild(maxBtn);
    controls.appendChild(closeBtn);
    titlebar.appendChild(iconSpan);
    titlebar.appendChild(titleSpan);
    titlebar.appendChild(controls);

    var body = document.createElement("div");
    body.className = "win95-window-body";

    el.appendChild(titlebar);
    el.appendChild(body);

    var resE = document.createElement("div");
    resE.className = "win95-resize-handle win95-resize-e";
    var resS = document.createElement("div");
    resS.className = "win95-resize-handle win95-resize-s";
    var resSE = document.createElement("div");
    resSE.className = "win95-resize-handle win95-resize-se";
    el.appendChild(resE);
    el.appendChild(resS);
    el.appendChild(resSE);

    var win = {
      id: id,
      appId: opts.appId || "generic",
      title: opts.title || "窗口",
      icon: opts.icon || "exe",
      el: el,
      body: body,
      maxBtn: maxBtn,
      resizable: resizable,
      minWidth: opts.minWidth || 200,
      minHeight: opts.minHeight || 120,
      minimized: false,
      maximized: false,
      restoreRect: null,
      zIndex: 0,
      onClose: null,
      onFocus: null,
      onKeyDown: null,
    };

    windowsMap[id] = win;
    windowOrder.push(id);
    windowsLayer.appendChild(el);

    el.addEventListener("mousedown", function () {
      closeStartMenu();
      if (W.desktop && W.desktop.closeContextMenu) W.desktop.closeContextMenu();
      if (activeId !== id) focusWindow(id);
    });

    minBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      minimizeWindow(id);
    });

    maxBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      toggleMaximize(id);
    });

    closeBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      closeWindow(id, false);
    });

    attachDrag(win, titlebar);
    attachResize(win, resE, "e");
    attachResize(win, resS, "s");
    attachResize(win, resSE, "se");

    var ctx = {
      winId: id,
      winEl: el,
      body: body,
      opts: opts.appOpts || {},
      setTitle: function (t) {
        win.title = String(t);
        titleSpan.textContent = win.title;
        updateTaskbar();
      },
      setIcon: function (iconName) {
        win.icon = iconName;
        iconSpan.innerHTML = W.icons.get(iconName);
        updateTaskbar();
      },
      close: function (force) {
        return closeWindow(id, !!force);
      },
      focus: function () {
        focusWindow(id);
      },
      minimize: function () {
        minimizeWindow(id);
      },
      resizeTo: function (newW, newH) {
        if (win.maximized) return;
        win.el.style.width = Math.round(newW) + "px";
        win.el.style.height = Math.round(newH) + "px";
        var curLeft = parseInt(win.el.style.left, 10) || 0;
        var curTop = parseInt(win.el.style.top, 10) || 0;
        var next = clampPosition(curLeft, curTop, newW, newH);
        win.el.style.left = next.left + "px";
        win.el.style.top = next.top + "px";
      },
      setOnClose: function (fn) {
        win.onClose = fn;
      },
      setOnFocus: function (fn) {
        win.onFocus = fn;
      },
      setOnKeyDown: function (fn) {
        win.onKeyDown = fn;
      },
    };

    focusWindow(id);
    if (typeof opts.render === "function") {
      opts.render(ctx);
    }
    return id;
  }

  function createMenuBar(menus) {
    var bar = document.createElement("div");
    bar.className = "win95-menubar";
    var activeTrigger = null;

    function closeAll() {
      Array.prototype.forEach.call(bar.querySelectorAll(".win95-menu-dropdown"), function (d) {
        d.classList.add("hidden");
      });
      Array.prototype.forEach.call(bar.querySelectorAll(".win95-menu-trigger"), function (t) {
        t.classList.remove("is-open");
      });
      activeTrigger = null;
      if (openMenuBarCleanup === closeAll) openMenuBarCleanup = null;
    }

    function openMenu(wrap, trigger, dropdown) {
      if (openMenuBarCleanup && openMenuBarCleanup !== closeAll) openMenuBarCleanup();
      closeAll();
      dropdown.innerHTML = "";
      var items = typeof wrap._getItems === "function" ? wrap._getItems() : [];
      items.forEach(function (item) {
        if (item.sep) {
          var sep = document.createElement("div");
          sep.className = "win95-menu-sep";
          dropdown.appendChild(sep);
          return;
        }
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "win95-menu-item";
        btn.disabled = !!item.disabled;
        var check = item.checked ? "✓" : "";
        btn.innerHTML =
          '<span class="win95-menu-item-left">' +
          '<span class="win95-menu-item-check">' + check + "</span>" +
          "<span>" + W.escapeHtml(item.label) + "</span>" +
          "</span>" +
          (item.shortcut ? '<span class="win95-menu-item-shortcut">' + W.escapeHtml(item.shortcut) + "</span>" : "");
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          closeAll();
          if (typeof item.onClick === "function") item.onClick();
        });
        dropdown.appendChild(btn);
      });
      dropdown.classList.remove("hidden");
      trigger.classList.add("is-open");
      activeTrigger = trigger;
      openMenuBarCleanup = closeAll;
    }

    menus.forEach(function (menuDef) {
      var wrap = document.createElement("div");
      wrap.style.position = "relative";
      wrap._getItems = typeof menuDef.items === "function" ? menuDef.items : function () { return menuDef.items || []; };

      var trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "win95-menu-trigger";
      trigger.textContent = menuDef.label;

      var dropdown = document.createElement("div");
      dropdown.className = "win95-menu-dropdown hidden";

      trigger.addEventListener("mousedown", function (e) {
        e.stopPropagation();
        if (activeTrigger === trigger) {
          closeAll();
        } else {
          openMenu(wrap, trigger, dropdown);
        }
      });

      trigger.addEventListener("mouseenter", function () {
        if (activeTrigger && activeTrigger !== trigger) {
          openMenu(wrap, trigger, dropdown);
        }
      });

      wrap.appendChild(trigger);
      wrap.appendChild(dropdown);
      bar.appendChild(wrap);
    });

    return bar;
  }

  function closeStartMenu() {
    if (!startMenu || !startBtn) return;
    startMenu.classList.add("hidden");
    startBtn.classList.remove("is-pressed");
    startBtn.setAttribute("aria-expanded", "false");
    Array.prototype.forEach.call(startMenu.querySelectorAll(".is-submenu-open"), function (el) {
      el.classList.remove("is-submenu-open");
    });
  }

  function renderStartMenu() {
    if (!startItems) return;
    startItems.innerHTML = "";

    var programItems = [
      { label: "记事本 (Notepad)", icon: "notepad", onClick: function () { W.launchApp("notepad"); } },
      { label: "计算器 (Calculator)", icon: "calculator", onClick: function () { W.launchApp("calculator"); } },
      { label: "画图 (MS Paint)", icon: "paint", onClick: function () { W.launchApp("paint"); } },
      { label: "扫雷 (Minesweeper)", icon: "minesweeper", onClick: function () { W.launchApp("minesweeper"); } },
      { sep: true },
      { label: "MS-DOS 提示符", icon: "dos", onClick: function () { W.launchApp("dos"); } },
      { label: "我的电脑", icon: "computer", onClick: function () { W.launchApp("mycomputer"); } },
    ];

    var docFiles = W.vfs.listFiles("C:\\DESKTOP");
    var docItems = docFiles.length
      ? docFiles.map(function (f) {
          return {
            label: f.name,
            icon: "textfile",
            onClick: function () {
              W.launchApp("notepad", { dir: "C:\\DESKTOP", file: f.name });
            },
          };
        })
      : [{ label: "（暂无文档）", icon: "textfile", disabled: true }];

    var menuDefs = [
      { label: "程序(P)", icon: "folder", children: programItems },
      { label: "文档(D)", icon: "folderOpen", children: docItems },
      {
        label: "设置(S)",
        icon: "settings",
        children: [
          {
            label: "显示属性 (壁纸)",
            icon: "settings",
            onClick: function () {
              W.dialogs.displayProperties();
            },
          },
          {
            label: "刷新桌面",
            icon: "computer",
            onClick: function () {
              if (W.desktop) W.desktop.refresh();
            },
          },
        ],
      },
      { label: "帮助(H)", icon: "help", onClick: function () { W.dialogs.helpDialog(); } },
      { label: "运行(R)...", icon: "run", onClick: function () { W.dialogs.runDialog(); } },
      { label: "关于 Windows 95", icon: "winflag", onClick: function () { W.dialogs.aboutDialog(); } },
      { sep: true },
      { label: "关机(U)...", icon: "shutdown", onClick: function () { W.dialogs.shutdownDialog(); } },
    ];

    menuDefs.forEach(function (def) {
      if (def.sep) {
        var sep = document.createElement("div");
        sep.className = "win95-menu-sep";
        startItems.appendChild(sep);
        return;
      }
      var row = document.createElement("div");
      row.className = "win95-start-row";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "win95-start-item";
      btn.innerHTML =
        '<span class="win95-start-item-left">' +
        '<span class="win95-start-item-icon">' + W.icons.get(def.icon) + "</span>" +
        "<span>" + W.escapeHtml(def.label) + "</span>" +
        "</span>" +
        (def.children ? '<span style="font-size:10px;">▶</span>' : "");

      if (def.children) {
        var sub = document.createElement("div");
        sub.className = "win95-submenu";
        def.children.forEach(function (child) {
          if (child.sep) {
            var s = document.createElement("div");
            s.className = "win95-menu-sep";
            sub.appendChild(s);
            return;
          }
          var cb = document.createElement("button");
          cb.type = "button";
          cb.className = "win95-start-item";
          cb.disabled = !!child.disabled;
          cb.innerHTML =
            '<span class="win95-start-item-left">' +
            '<span class="win95-start-item-icon">' + W.icons.get(child.icon) + "</span>" +
            "<span>" + W.escapeHtml(child.label) + "</span>" +
            "</span>";
          cb.addEventListener("click", function (e) {
            e.stopPropagation();
            closeStartMenu();
            if (child.onClick) child.onClick();
          });
          sub.appendChild(cb);
        });
        row.appendChild(btn);
        row.appendChild(sub);
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          row.classList.toggle("is-submenu-open");
        });
      } else {
        row.appendChild(btn);
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          closeStartMenu();
          if (def.onClick) def.onClick();
        });
      }

      startItems.appendChild(row);
    });
  }

  function toggleStartMenu() {
    if (!startMenu) return;
    var isHidden = startMenu.classList.contains("hidden");
    if (isHidden) {
      if (W.desktop && W.desktop.closeContextMenu) W.desktop.closeContextMenu();
      renderStartMenu();
      startMenu.classList.remove("hidden");
      startBtn.classList.add("is-pressed");
      startBtn.setAttribute("aria-expanded", "true");
    } else {
      closeStartMenu();
    }
  }

  function updateClock() {
    if (!clockEl) return;
    var now = new Date();
    clockEl.textContent = W.dialogs.formatClock(now);
    clockEl.title = now.getFullYear() + "年" + (now.getMonth() + 1) + "月" + now.getDate() + "日";
  }

  function init() {
    windowsLayer = document.getElementById("win95-windows");
    tasksContainer = document.getElementById("win95-taskbar-tasks");
    startBtn = document.getElementById("win95-start-btn");
    startMenu = document.getElementById("win95-start-menu");
    startItems = document.getElementById("win95-start-items");
    clockEl = document.getElementById("win95-clock");

    startBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      toggleStartMenu();
    });

    clockEl.addEventListener("click", function (e) {
      e.stopPropagation();
      closeStartMenu();
      W.dialogs.toggleClockPopup();
    });

    var speaker = document.getElementById("win95-tray-speaker");
    if (speaker) {
      var muted = false;
      speaker.addEventListener("click", function () {
        muted = !muted;
        speaker.style.opacity = muted ? "0.4" : "1";
        speaker.title = muted ? "音量：已静音（点击恢复）" : "音量：正常（点击静音）";
      });
    }

    document.addEventListener("mousedown", function (e) {
      if (startMenu && !startMenu.classList.contains("hidden") && !startMenu.contains(e.target) && !startBtn.contains(e.target)) {
        closeStartMenu();
      }
      if (openMenuBarCleanup && !e.target.closest(".win95-menubar")) {
        openMenuBarCleanup();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        closeStartMenu();
        if (openMenuBarCleanup) openMenuBarCleanup();
      }
      if (activeId && windowsMap[activeId] && typeof windowsMap[activeId].onKeyDown === "function") {
        windowsMap[activeId].onKeyDown(e);
      }
    });

    window.addEventListener("resize", function () {
      Object.keys(windowsMap).forEach(function (id) {
        var win = windowsMap[id];
        if (!win || win.maximized) return;
        var l = parseInt(win.el.style.left, 10) || 0;
        var t = parseInt(win.el.style.top, 10) || 0;
        var clamped = clampPosition(l, t, win.el.offsetWidth, win.el.offsetHeight);
        win.el.style.left = clamped.left + "px";
        win.el.style.top = clamped.top + "px";
      });
    });

    updateClock();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(updateClock, 1000);
  }

  W.wm = {
    init: init,
    openWindow: openWindow,
    focusWindow: focusWindow,
    deactivateAll: deactivateAll,
    minimizeWindow: minimizeWindow,
    toggleMaximize: toggleMaximize,
    closeWindow: closeWindow,
    findWindowByApp: findWindowByApp,
    getActiveWindowId: function () { return activeId; },
    getWindowInfo: function (id) {
      var w = windowsMap[id];
      if (!w) return null;
      return {
        id: w.id,
        appId: w.appId,
        title: w.title,
        minimized: w.minimized,
        maximized: w.maximized,
        zIndex: w.zIndex,
        active: w.id === activeId && !w.minimized,
        left: parseInt(w.el.style.left, 10) || 0,
        top: parseInt(w.el.style.top, 10) || 0,
        width: w.el.offsetWidth,
        height: w.el.offsetHeight,
      };
    },
    getWindows: function () {
      return windowOrder.map(function (id) { return W.wm.getWindowInfo(id); });
    },
    createMenuBar: createMenuBar,
    closeStartMenu: closeStartMenu,
    toggleStartMenu: toggleStartMenu,
  };
  var appRegistry = {};

  W.registerApp = function (spec) {
    if (!spec || !spec.id) throw new Error("App spec must include id");
    appRegistry[spec.id] = spec;
  };

  W.getRegisteredApps = function () {
    return Object.keys(appRegistry);
  };

  W.launchApp = function (appId, opts) {
    var spec = appRegistry[appId];
    if (!spec) {
      W.dialogs.alert("程序“" + appId + "”尚未安装或不可用。", "Windows 95", "error");
      return null;
    }
    if (spec.singleton) {
      var existing = W.wm.findWindowByApp(spec.id);
      if (existing) {
        W.wm.focusWindow(existing);
        return existing;
      }
    }
    return W.wm.openWindow({
      appId: spec.id,
      title: spec.title,
      icon: spec.icon,
      width: spec.width,
      height: spec.height,
      minWidth: spec.minWidth,
      minHeight: spec.minHeight,
      resizable: spec.resizable,
      appOpts: opts || {},
      render: function (ctx) {
        spec.launch(ctx, opts || {});
      },
    });
  };
})(window.Win95 = window.Win95 || {});
