(function (W) {
  "use strict";

  var ROOT_ID = "MYCOMPUTER";
  var APP_ICON_MAP = {
    notepad: "notepad",
    calculator: "calculator",
    paint: "paint",
    minesweeper: "minesweeper",
    dos: "dos",
    mycomputer: "computer",
  };

  function hasModalOpen() {
    return !!document.querySelector("#win95-modals .win95-modal-backdrop");
  }

  function normalizeViewPath(rawPath) {
    if (!rawPath) return ROOT_ID;
    var p = String(rawPath).trim().replace(/\//g, "\\").toUpperCase();
    if (!p || p === "MYCOMPUTER" || p === "我的电脑") return ROOT_ID;
    if (p === "A:" || p === "A:\\") return "A:\\";
    if (p === "C:" || p === "C:\\") return "C:\\";
    if (p.length > 3 && p.endsWith("\\")) p = p.slice(0, -1);
    if (p === "C:\\DESKTOP" || p === "C:\\WINDOWS") return p;
    return ROOT_ID;
  }

  function parseAppTarget(content) {
    var m = /^\[WIN95_APP:([a-z0-9_-]+)\]/i.exec(String(content || "").trim());
    return m ? m[1].toLowerCase() : null;
  }

  function getFileIconName(file) {
    var target = parseAppTarget(file.content);
    if (target && APP_ICON_MAP[target]) return APP_ICON_MAP[target];
    var lower = String(file.name || "").toLowerCase();
    if (lower.endsWith(".exe") || lower.endsWith(".com")) return "exe";
    return "textfile";
  }

  function getParentPath(path) {
    if (path === ROOT_ID) return null;
    if (path === "A:\\" || path === "C:\\") return ROOT_ID;
    if (path === "C:\\DESKTOP" || path === "C:\\WINDOWS") return "C:\\";
    return ROOT_ID;
  }

  function getViewMeta(path) {
    if (path === "A:\\") {
      return { title: "3.5 英寸软盘 (A:)", address: "A:\\", icon: "floppy", canCreate: false };
    }
    if (path === "C:\\") {
      return { title: "本地磁盘 (C:)", address: "C:\\", icon: "drive", canCreate: true };
    }
    if (path === "C:\\DESKTOP") {
      return { title: "桌面", address: "C:\\DESKTOP", icon: "folderOpen", canCreate: true };
    }
    if (path === "C:\\WINDOWS") {
      return { title: "WINDOWS", address: "C:\\WINDOWS", icon: "folderOpen", canCreate: false };
    }
    return { title: "我的电脑", address: "我的电脑", icon: "computer", canCreate: false };
  }

  W.registerApp({
    id: "mycomputer",
    title: "我的电脑",
    icon: "computer",
    width: 560,
    height: 390,
    minWidth: 320,
    minHeight: 220,
    resizable: true,
    singleton: true,

    launch: function (ctx, opts) {
      var currentPath = normalizeViewPath(opts && opts.path);
      var selectedItemId = null;
      var currentItems = [];
      var ctxMenuEl = null;
      var unsubVfs = null;
      var disposed = false;

      var root = document.createElement("div");
      root.className = "w95-mc-root";

      var toolbar = document.createElement("div");
      toolbar.className = "w95-mc-toolbar";

      var upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "win95-btn w95-mc-tool-btn";
      upBtn.textContent = "↑ 向上";

      var refreshBtn = document.createElement("button");
      refreshBtn.type = "button";
      refreshBtn.className = "win95-btn w95-mc-tool-btn";
      refreshBtn.textContent = "刷新";

      var newFileBtn = document.createElement("button");
      newFileBtn.type = "button";
      newFileBtn.className = "win95-btn w95-mc-tool-btn";
      newFileBtn.textContent = "新建文本文档";

      toolbar.appendChild(upBtn);
      toolbar.appendChild(refreshBtn);
      toolbar.appendChild(newFileBtn);

      var addressbar = document.createElement("div");
      addressbar.className = "w95-mc-addressbar";

      var addressLabel = document.createElement("span");
      addressLabel.className = "w95-mc-address-label";
      addressLabel.textContent = "地址:";

      var addressBox = document.createElement("div");
      addressBox.className = "w95-mc-address-box bevel-inset";

      var addressIcon = document.createElement("span");
      addressIcon.className = "w95-mc-address-icon";

      var addressInput = document.createElement("input");
      addressInput.type = "text";
      addressInput.className = "win95-input w95-mc-address-input";
      addressInput.readOnly = true;
      addressInput.setAttribute("aria-label", "地址");

      addressBox.appendChild(addressIcon);
      addressBox.appendChild(addressInput);
      addressbar.appendChild(addressLabel);
      addressbar.appendChild(addressBox);

      var pane = document.createElement("div");
      pane.className = "w95-mc-pane bevel-inset";

      var statusbar = document.createElement("div");
      statusbar.className = "win95-statusbar";

      var paneCount = document.createElement("div");
      paneCount.className = "win95-status-pane is-flex";

      var paneSpace = document.createElement("div");
      paneSpace.className = "win95-status-pane w95-mc-status-space";

      statusbar.appendChild(paneCount);
      statusbar.appendChild(paneSpace);

      function closeCtxMenu() {
        if (ctxMenuEl && ctxMenuEl.parentNode) {
          ctxMenuEl.parentNode.removeChild(ctxMenuEl);
        }
        ctxMenuEl = null;
      }

      function showCtxMenu(x, y, items) {
        closeCtxMenu();
        if (W.desktop && W.desktop.closeContextMenu) W.desktop.closeContextMenu();
        var menusLayer = document.getElementById("win95-menus") || document.body;
        var menu = document.createElement("div");
        menu.className = "win95-context-menu w95-mc-ctxmenu";
        menu.setAttribute("role", "menu");

        items.forEach(function (item) {
          if (item.sep) {
            var sep = document.createElement("div");
            sep.className = "win95-menu-sep";
            menu.appendChild(sep);
            return;
          }
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "win95-menu-item";
          btn.disabled = !!item.disabled;
          btn.innerHTML =
            '<span class="win95-menu-item-left">' +
            '<span class="win95-menu-item-check"></span>' +
            "<span>" + W.escapeHtml(item.label) + "</span>" +
            "</span>";
          btn.addEventListener("click", function (e) {
            e.stopPropagation();
            closeCtxMenu();
            if (typeof item.onClick === "function") item.onClick();
          });
          menu.appendChild(btn);
        });

        menusLayer.appendChild(menu);
        var rect = menu.getBoundingClientRect();
        var left = Math.min(x, window.innerWidth - rect.width - 4);
        var top = Math.min(y, window.innerHeight - 28 - rect.height - 4);
        menu.style.left = Math.max(2, left) + "px";
        menu.style.top = Math.max(2, top) + "px";
        ctxMenuEl = menu;
      }

      function selectItem(id) {
        selectedItemId = id;
        Array.prototype.forEach.call(pane.querySelectorAll(".w95-mc-item"), function (el) {
          el.classList.toggle("is-selected", el.dataset.itemId === id);
        });
      }

      function findSelectedItem() {
        if (!selectedItemId) return null;
        for (var i = 0; i < currentItems.length; i++) {
          if (currentItems[i].id === selectedItemId) return currentItems[i];
        }
        return null;
      }

      function canCreateHere() {
        return currentPath === "C:\\DESKTOP" || currentPath === "C:\\";
      }

      function navigate(nextPath) {
        closeCtxMenu();
        currentPath = normalizeViewPath(nextPath);
        selectedItemId = null;
        render();
      }

      function goUp() {
        var parent = getParentPath(currentPath);
        if (parent) navigate(parent);
      }

      function createNewTextFile() {
        if (!canCreateHere()) return;
        var created = W.vfs.createUniqueTextFile(currentPath, "新建文本文档", "");
        selectedItemId = "file:" + created.dir + ":" + created.name;
        render();
      }

      function renameVfsFile(file) {
        W.dialogs.prompt("请输入新的文件名：", file.name, "重命名").then(function (newName) {
          if (disposed || !newName || newName.trim() === file.name) return;
          var res = W.vfs.renameFile(file.dir, file.name, newName.trim());
          if (!res.ok) {
            W.dialogs.alert(res.error, "重命名失败", "error");
          } else {
            selectedItemId = "file:" + res.file.dir + ":" + res.file.name;
            render();
          }
        });
      }

      function deleteVfsFile(file) {
        W.dialogs
          .confirm("确定要删除“" + file.name + "”吗？", "确认文件删除", {
            icon: "warning",
            buttons: [
              { label: "是(Y)", value: true, isDefault: true },
              { label: "否(N)", value: false },
            ],
          })
          .then(function (ok) {
            if (disposed || !ok) return;
            var res = W.vfs.deleteFile(file.dir, file.name);
            if (!res.ok) {
              W.dialogs.alert(res.error, "删除失败", "error");
            } else {
              selectedItemId = null;
              render();
            }
          });
      }

      function buildFileItem(file) {
        var appTarget = parseAppTarget(file.content);
        return {
          id: "file:" + file.dir + ":" + file.name,
          label: file.name,
          icon: getFileIconName(file),
          file: file,
          isFile: true,
          open: function () {
            if (appTarget) {
              W.launchApp(appTarget);
            } else {
              W.launchApp("notepad", { dir: file.dir, file: file.name });
            }
          },
        };
      }

      function buildItemsForPath(path) {
        if (path === ROOT_ID) {
          return [
            {
              id: "drive:A",
              label: "3.5 英寸软盘 (A:)",
              icon: "floppy",
              open: function () {
                W.dialogs.alert("A:\\ 无法访问。\n设备未就绪。", "A:\\", "error");
              },
            },
            {
              id: "drive:C",
              label: "本地磁盘 (C:)",
              icon: "drive",
              open: function () {
                navigate("C:\\");
              },
            },
            {
              id: "sys:control",
              label: "控制面板",
              icon: "settings",
              open: function () {
                W.dialogs.displayProperties();
              },
            },
            {
              id: "sys:dos",
              label: "MS-DOS 提示符",
              icon: "dos",
              open: function () {
                W.launchApp("dos");
              },
            },
          ];
        }

        if (path === "A:\\") {
          return [];
        }

        if (path === "C:\\") {
          var folders = [
            {
              id: "dir:C:\\DESKTOP",
              label: "DESKTOP (桌面)",
              icon: "folder",
              open: function () {
                navigate("C:\\DESKTOP");
              },
            },
            {
              id: "dir:C:\\WINDOWS",
              label: "WINDOWS",
              icon: "folder",
              open: function () {
                navigate("C:\\WINDOWS");
              },
            },
          ];
          var rootFiles = W.vfs.listFiles("C:\\").map(buildFileItem);
          return folders.concat(rootFiles);
        }

        if (path === "C:\\DESKTOP" || path === "C:\\WINDOWS") {
          return W.vfs.listFiles(path).map(buildFileItem);
        }

        return [];
      }

      function openItemContextMenu(x, y, item) {
        var menuItems = [
          {
            label: "打开(O)",
            onClick: item.open,
          },
        ];
        if (item.isFile && item.file && !item.file.system) {
          menuItems.push({ sep: true });
          menuItems.push({
            label: "重命名(M)",
            onClick: function () {
              renameVfsFile(item.file);
            },
          });
          menuItems.push({
            label: "删除(D)",
            onClick: function () {
              deleteVfsFile(item.file);
            },
          });
        }
        showCtxMenu(x, y, menuItems);
      }

      function render() {
        if (disposed) return;
        var meta = getViewMeta(currentPath);
        ctx.setTitle(meta.title);
        ctx.setIcon(meta.icon);
        addressIcon.innerHTML = W.icons.get(meta.icon);
        addressInput.value = meta.address;

        upBtn.disabled = !getParentPath(currentPath);
        newFileBtn.disabled = !meta.canCreate;

        currentItems = buildItemsForPath(currentPath);
        pane.innerHTML = "";

        if (currentPath === "A:\\") {
          var notReady = document.createElement("div");
          notReady.className = "w95-mc-empty";
          notReady.innerHTML =
            W.icons.get("floppy") +
            "<div>A:\\ 无法访问。设备未就绪。<br>请插入 3.5 英寸软盘后重试。</div>";
          var backBtn = document.createElement("button");
          backBtn.type = "button";
          backBtn.className = "win95-btn";
          backBtn.textContent = "返回我的电脑";
          backBtn.addEventListener("click", function () {
            navigate(ROOT_ID);
          });
          notReady.appendChild(backBtn);
          pane.appendChild(notReady);
        } else if (!currentItems.length) {
          var empty = document.createElement("div");
          empty.className = "w95-mc-empty";
          empty.textContent = "（此文件夹为空）";
          pane.appendChild(empty);
        } else {
          var grid = document.createElement("div");
          grid.className = "w95-mc-grid";
          currentItems.forEach(function (item) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "w95-mc-item" + (selectedItemId === item.id ? " is-selected" : "");
            btn.dataset.itemId = item.id;
            btn.title = item.label;
            btn.innerHTML =
              '<span class="w95-mc-item-img">' + W.icons.get(item.icon) + "</span>" +
              '<span class="w95-mc-item-label">' + W.escapeHtml(item.label) + "</span>";

            btn.addEventListener("click", function (e) {
              e.stopPropagation();
              closeCtxMenu();
              selectItem(item.id);
            });

            btn.addEventListener("dblclick", function (e) {
              e.stopPropagation();
              closeCtxMenu();
              selectItem(item.id);
              item.open();
            });

            btn.addEventListener("contextmenu", function (e) {
              e.preventDefault();
              e.stopPropagation();
              selectItem(item.id);
              openItemContextMenu(e.clientX, e.clientY, item);
            });

            grid.appendChild(btn);
          });
          pane.appendChild(grid);
        }

        paneCount.textContent = currentItems.length + " 个对象";
        paneSpace.textContent = currentPath === "A:\\" ? "设备未就绪" : "可用空间: 1.24 GB";
      }

      var menubar = W.wm.createMenuBar([
        {
          label: "文件(F)",
          items: function () {
            return [
              {
                label: "新建文本文档",
                disabled: !canCreateHere(),
                onClick: createNewTextFile,
              },
              {
                label: "刷新",
                shortcut: "F5",
                onClick: render,
              },
              { sep: true },
              {
                label: "关闭(C)",
                onClick: function () {
                  ctx.close(false);
                },
              },
            ];
          },
        },
        {
          label: "查看(V)",
          items: function () {
            return [
              {
                label: "刷新(R)",
                shortcut: "F5",
                onClick: render,
              },
            ];
          },
        },
        {
          label: "帮助(H)",
          items: function () {
            return [
              {
                label: "关于 Windows 95",
                onClick: function () {
                  W.dialogs.aboutDialog();
                },
              },
            ];
          },
        },
      ]);

      upBtn.addEventListener("click", goUp);
      refreshBtn.addEventListener("click", render);
      newFileBtn.addEventListener("click", createNewTextFile);

      pane.addEventListener("mousedown", function (e) {
        if (!e.target.closest(".w95-mc-item")) {
          selectItem(null);
          closeCtxMenu();
        }
      });

      pane.addEventListener("contextmenu", function (e) {
        if (e.target.closest(".w95-mc-item")) return;
        e.preventDefault();
        e.stopPropagation();
        selectItem(null);
        var items = [
          {
            label: "刷新(E)",
            onClick: render,
          },
        ];
        if (canCreateHere()) {
          items.push({ sep: true });
          items.push({
            label: "新建文本文档",
            onClick: createNewTextFile,
          });
        }
        showCtxMenu(e.clientX, e.clientY, items);
      });

      function onDocMouseDown(e) {
        if (ctxMenuEl && !ctxMenuEl.contains(e.target)) {
          closeCtxMenu();
        }
      }
      document.addEventListener("mousedown", onDocMouseDown);

      unsubVfs = W.vfs.onChange(function (eventType) {
        if (eventType === "files" || eventType === "reset") {
          render();
        }
      });

      ctx.setOnKeyDown(function (e) {
        if (hasModalOpen()) return;
        if (e.key === "Escape") {
          closeCtxMenu();
          return;
        }
        if (e.key === "F5") {
          e.preventDefault();
          render();
          return;
        }
        if (e.key === "Backspace" && e.target !== addressInput) {
          e.preventDefault();
          goUp();
          return;
        }
        if (e.key === "Enter") {
          var active = findSelectedItem();
          if (active) {
            e.preventDefault();
            active.open();
          }
          return;
        }
        if (e.key === "Delete") {
          var sel = findSelectedItem();
          if (sel && sel.isFile && sel.file && !sel.file.system) {
            e.preventDefault();
            deleteVfsFile(sel.file);
          }
        }
      });

      ctx.setOnClose(function () {
        disposed = true;
        closeCtxMenu();
        document.removeEventListener("mousedown", onDocMouseDown);
        if (typeof unsubVfs === "function") {
          unsubVfs();
          unsubVfs = null;
        }
        return true;
      });

      root.appendChild(menubar);
      root.appendChild(toolbar);
      root.appendChild(addressbar);
      root.appendChild(pane);
      root.appendChild(statusbar);
      ctx.body.appendChild(root);

      render();
    },
  });
})(window.Win95 = window.Win95 || {});
