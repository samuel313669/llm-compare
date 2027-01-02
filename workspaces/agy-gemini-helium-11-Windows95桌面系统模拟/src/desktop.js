(function (W) {
  "use strict";

  var SYSTEM_ICONS = [
    { id: "sys-mycomputer", label: "我的电脑", icon: "computer", action: function () { W.launchApp("mycomputer"); } },
    { id: "sys-notepad", label: "记事本", icon: "notepad", action: function () { W.launchApp("notepad"); } },
    { id: "sys-calculator", label: "计算器", icon: "calculator", action: function () { W.launchApp("calculator"); } },
    { id: "sys-paint", label: "画图", icon: "paint", action: function () { W.launchApp("paint"); } },
    { id: "sys-minesweeper", label: "扫雷", icon: "minesweeper", action: function () { W.launchApp("minesweeper"); } },
    { id: "sys-dos", label: "MS-DOS\n提示符", icon: "dos", action: function () { W.launchApp("dos"); } },
    { id: "sys-recycle", label: "回收站", icon: "recycle", action: function () { W.dialogs.recycleBinDialog(); } },
  ];

  var desktopEl = null;
  var iconsEl = null;
  var menusLayer = null;
  var selectedId = null;
  var currentCtxMenu = null;
  var sortOrder = "default";

  function closeContextMenu() {
    if (currentCtxMenu && currentCtxMenu.parentNode) {
      currentCtxMenu.parentNode.removeChild(currentCtxMenu);
    }
    currentCtxMenu = null;
  }

  function selectIcon(id) {
    selectedId = id;
    if (!iconsEl) return;
    Array.prototype.forEach.call(iconsEl.querySelectorAll(".win95-desktop-icon"), function (el) {
      el.classList.toggle("is-selected", el.dataset.iconId === id);
    });
  }

  function renderIcons() {
    if (!iconsEl) return;
    iconsEl.innerHTML = "";

    var docEntries = W.vfs.listFiles("C:\\DESKTOP").map(function (f) {
      return {
        id: "file:" + f.name,
        label: f.name,
        icon: "textfile",
        fileName: f.name,
        isFile: true,
        action: function () {
          W.launchApp("notepad", { dir: "C:\\DESKTOP", file: f.name });
        },
      };
    });

    if (sortOrder === "name") {
      docEntries.sort(function (a, b) { return a.label.localeCompare(b.label, "zh-CN"); });
    }

    var all = SYSTEM_ICONS.concat(docEntries);
    all.forEach(function (entry) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "win95-desktop-icon" + (selectedId === entry.id ? " is-selected" : "");
      btn.dataset.iconId = entry.id;
      if (entry.isFile) btn.dataset.fileName = entry.fileName;
      btn.innerHTML =
        '<span class="win95-desktop-icon-img">' + W.icons.get(entry.icon) + "</span>" +
        '<span class="win95-desktop-icon-label">' + W.escapeHtml(entry.label) + "</span>";

      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        W.wm.closeStartMenu();
        closeContextMenu();
        selectIcon(entry.id);
      });

      btn.addEventListener("dblclick", function (e) {
        e.stopPropagation();
        W.wm.closeStartMenu();
        closeContextMenu();
        selectIcon(entry.id);
        entry.action();
      });

      btn.addEventListener("contextmenu", function (e) {
        e.preventDefault();
        e.stopPropagation();
        W.wm.closeStartMenu();
        selectIcon(entry.id);
        if (entry.isFile) {
          openFileContextMenu(e.clientX, e.clientY, entry.fileName);
        } else {
          openSystemIconContextMenu(e.clientX, e.clientY, entry);
        }
      });

      iconsEl.appendChild(btn);
    });
  }

  function refresh() {
    if (!iconsEl) return;
    iconsEl.classList.add("is-refreshing");
    setTimeout(function () {
      renderIcons();
      iconsEl.classList.remove("is-refreshing");
    }, 110);
  }

  function buildContextMenu(x, y, items) {
    closeContextMenu();
    var menu = document.createElement("div");
    menu.className = "win95-context-menu";
    menu.setAttribute("role", "menu");

    items.forEach(function (item) {
      if (item.sep) {
        var sep = document.createElement("div");
        sep.className = "win95-menu-sep";
        menu.appendChild(sep);
        return;
      }
      var row = document.createElement("div");
      row.className = "win95-ctx-row";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "win95-menu-item";
      btn.disabled = !!item.disabled;
      if (item.id) btn.dataset.menuId = item.id;
      btn.innerHTML =
        '<span class="win95-menu-item-left">' +
        (item.swatch
          ? '<span class="win95-ctx-swatch" style="background:' + item.swatch + '"></span>'
          : '<span class="win95-menu-item-check">' + (item.checked ? "✓" : "") + "</span>") +
        "<span>" + W.escapeHtml(item.label) + "</span>" +
        "</span>" +
        (item.children ? '<span style="font-size:10px;">▶</span>' : "");

      row.appendChild(btn);

      if (item.children) {
        var sub = document.createElement("div");
        sub.className = "win95-submenu";
        if (x + 320 > window.innerWidth) sub.classList.add("is-open-left");
        item.children.forEach(function (child) {
          var cb = document.createElement("button");
          cb.type = "button";
          cb.className = "win95-menu-item";
          if (child.color) cb.dataset.color = child.color;
          if (child.id) cb.dataset.menuId = child.id;
          cb.innerHTML =
            '<span class="win95-menu-item-left">' +
            (child.swatch
              ? '<span class="win95-ctx-swatch" style="background:' + child.swatch + '"></span>'
              : '<span class="win95-menu-item-check">' + (child.checked ? "✓" : "") + "</span>") +
            "<span>" + W.escapeHtml(child.label) + "</span>" +
            "</span>";
          cb.addEventListener("click", function (e) {
            e.stopPropagation();
            closeContextMenu();
            if (child.onClick) child.onClick();
          });
          sub.appendChild(cb);
        });
        row.appendChild(sub);
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          row.classList.toggle("is-submenu-open");
        });
      } else {
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          closeContextMenu();
          if (item.onClick) item.onClick();
        });
      }

      menu.appendChild(row);
    });

    menusLayer.appendChild(menu);
    var rect = menu.getBoundingClientRect();
    var left = Math.min(x, window.innerWidth - rect.width - 4);
    var top = Math.min(y, window.innerHeight - 28 - rect.height - 4);
    menu.style.left = Math.max(2, left) + "px";
    menu.style.top = Math.max(2, top) + "px";
    currentCtxMenu = menu;
  }

  function openDesktopContextMenu(x, y) {
    var currentWp = W.vfs.getWallpaper().toLowerCase();
    var wpChildren = W.vfs.WALLPAPERS.map(function (wp) {
      return {
        label: wp.name + (wp.color.toLowerCase() === currentWp ? " (当前)" : ""),
        swatch: wp.color,
        color: wp.color,
        onClick: function () {
          W.vfs.setWallpaper(wp.color);
        },
      };
    });

    buildContextMenu(x, y, [
      {
        id: "ctx-refresh",
        label: "刷新(E)",
        onClick: refresh,
      },
      {
        id: "ctx-wallpaper",
        label: "更换复古壁纸颜色",
        children: wpChildren,
      },
      {
        id: "ctx-arrange",
        label: "排列图标 (按名称)",
        onClick: function () {
          sortOrder = sortOrder === "name" ? "default" : "name";
          renderIcons();
        },
      },
      { sep: true },
      {
        id: "ctx-new-txt",
        label: "新建文本文档",
        onClick: function () {
          var f = W.vfs.createUniqueTextFile("C:\\DESKTOP", "新建文本文档", "");
          selectIcon("file:" + f.name);
        },
      },
      { sep: true },
      {
        id: "ctx-properties",
        label: "属性(R)",
        onClick: function () {
          W.dialogs.displayProperties();
        },
      },
    ]);
  }

  function openFileContextMenu(x, y, fileName) {
    buildContextMenu(x, y, [
      {
        id: "ctx-open",
        label: "打开(O)",
        onClick: function () {
          W.launchApp("notepad", { dir: "C:\\DESKTOP", file: fileName });
        },
      },
      {
        id: "ctx-rename",
        label: "重命名(M)",
        onClick: function () {
          W.dialogs.prompt("请输入新的文件名：", fileName, "重命名").then(function (newName) {
            if (!newName || newName.trim() === fileName) return;
            var res = W.vfs.renameFile("C:\\DESKTOP", fileName, newName.trim());
            if (!res.ok) W.dialogs.alert(res.error, "重命名失败", "error");
            else selectIcon("file:" + res.file.name);
          });
        },
      },
      {
        id: "ctx-delete",
        label: "删除(D)",
        onClick: function () {
          W.dialogs
            .confirm("确定要删除“" + fileName + "”吗？", "确认文件删除", {
              icon: "warning",
              buttons: [
                { label: "是(Y)", value: true, isDefault: true },
                { label: "否(N)", value: false },
              ],
            })
            .then(function (ok) {
              if (ok) {
                W.vfs.deleteFile("C:\\DESKTOP", fileName);
                selectIcon(null);
              }
            });
        },
      },
    ]);
  }

  function openSystemIconContextMenu(x, y, entry) {
    buildContextMenu(x, y, [
      {
        id: "ctx-open-sys",
        label: "打开(O)",
        onClick: entry.action,
      },
      { sep: true },
      {
        id: "ctx-sys-about",
        label: "关于 Windows 95",
        onClick: function () {
          W.dialogs.aboutDialog();
        },
      },
    ]);
  }

  function init() {
    desktopEl = document.getElementById("win95-desktop");
    iconsEl = document.getElementById("win95-desktop-icons");
    menusLayer = document.getElementById("win95-menus");

    renderIcons();

    desktopEl.addEventListener("mousedown", function (e) {
      if (e.target === desktopEl || e.target === iconsEl) {
        selectIcon(null);
        closeContextMenu();
        W.wm.closeStartMenu();
        W.wm.deactivateAll();
      }
    });

    desktopEl.addEventListener("contextmenu", function (e) {
      if (e.target === desktopEl || e.target === iconsEl) {
        e.preventDefault();
        W.wm.closeStartMenu();
        selectIcon(null);
        openDesktopContextMenu(e.clientX, e.clientY);
      }
    });

    document.addEventListener("mousedown", function (e) {
      if (currentCtxMenu && !currentCtxMenu.contains(e.target)) {
        closeContextMenu();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeContextMenu();
      if (e.key === "F5" && !W.wm.getActiveWindowId()) {
        e.preventDefault();
        refresh();
      }
      if (e.key === "Enter" && selectedId && !W.wm.getActiveWindowId()) {
        var el = iconsEl.querySelector('[data-icon-id="' + CSS.escape(selectedId) + '"]');
        if (el) el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      }
      if (e.key === "Delete" && selectedId && selectedId.indexOf("file:") === 0 && !W.wm.getActiveWindowId()) {
        var fname = selectedId.slice(5);
        W.dialogs
          .confirm("确定要删除“" + fname + "”吗？", "确认文件删除", {
            icon: "warning",
            buttons: [
              { label: "是(Y)", value: true, isDefault: true },
              { label: "否(N)", value: false },
            ],
          })
          .then(function (ok) {
            if (ok) {
              W.vfs.deleteFile("C:\\DESKTOP", fname);
              selectIcon(null);
            }
          });
      }
    });

    W.vfs.onChange(function (type) {
      if (type === "files" || type === "reset") {
        renderIcons();
      }
    });
  }

  W.desktop = {
    init: init,
    refresh: refresh,
    selectIcon: selectIcon,
    closeContextMenu: closeContextMenu,
  };
})(window.Win95 = window.Win95 || {});
