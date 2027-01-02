(function (W) {
  "use strict";

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  W.escapeHtml = escapeHtml;

  function modalContainer() {
    return document.getElementById("win95-modals");
  }

  function createModal(opts) {
    var container = modalContainer();
    var backdrop = document.createElement("div");
    backdrop.className = "win95-modal-backdrop";

    var dialog = document.createElement("div");
    dialog.className = "win95-modal-dialog";
    if (opts.width) dialog.style.width = opts.width + "px";

    var titlebar = document.createElement("div");
    titlebar.className = "win95-titlebar";
    titlebar.style.background = "linear-gradient(90deg, #000080, #1084d0)";
    titlebar.style.color = "#fff";
    var iconHtml = opts.icon ? '<span class="win95-titlebar-icon">' + W.icons.get(opts.icon) + "</span>" : "";
    titlebar.innerHTML =
      iconHtml +
      '<span class="win95-titlebar-title">' +
      escapeHtml(opts.title || "Windows 95") +
      "</span>" +
      '<div class="win95-titlebar-controls">' +
      '<button type="button" class="win95-caption-btn" data-action="close" aria-label="关闭">' +
      W.icons.get("btnClose") +
      "</button>" +
      "</div>";

    var body = document.createElement("div");
    body.className = "win95-modal-body";
    dialog.appendChild(titlebar);
    dialog.appendChild(body);
    backdrop.appendChild(dialog);
    container.appendChild(backdrop);

    var closed = false;
    function close(cb) {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKey);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (cb) cb();
    }

    function onKey(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (opts.onEscape) opts.onEscape(close);
      }
    }
    document.addEventListener("keydown", onKey);

    titlebar.querySelector('[data-action="close"]').addEventListener("click", function () {
      if (opts.onEscape) opts.onEscape(close);
      else close();
    });

    return { body: body, dialog: dialog, backdrop: backdrop, close: close };
  }

  function alertDialog(message, title, iconType) {
    return new Promise(function (resolve) {
      var m = createModal({
        title: title || "Windows 95",
        onEscape: function (close) {
          close(resolve);
        },
      });
      var row = document.createElement("div");
      row.className = "win95-modal-row";
      row.innerHTML =
        '<div class="win95-modal-icon">' +
        W.icons.get(iconType || "info") +
        "</div>" +
        '<div class="win95-modal-text">' +
        escapeHtml(message) +
        "</div>";
      var actions = document.createElement("div");
      actions.className = "win95-modal-actions";
      var ok = document.createElement("button");
      ok.type = "button";
      ok.className = "win95-btn is-default";
      ok.textContent = "确定";
      ok.addEventListener("click", function () {
        m.close(resolve);
      });
      actions.appendChild(ok);
      m.body.appendChild(row);
      m.body.appendChild(actions);
      ok.focus();
    });
  }

  function confirmDialog(message, title, options) {
    var opts = options || {};
    var buttons = opts.buttons || [
      { label: "确定", value: true, isDefault: true },
      { label: "取消", value: false },
    ];
    return new Promise(function (resolve) {
      var cancelVal = opts.cancelValue !== undefined ? opts.cancelValue : false;
      var m = createModal({
        title: title || "确认",
        onEscape: function (close) {
          close(function () {
            resolve(cancelVal);
          });
        },
      });
      var row = document.createElement("div");
      row.className = "win95-modal-row";
      row.innerHTML =
        '<div class="win95-modal-icon">' +
        W.icons.get(opts.icon || "question") +
        "</div>" +
        '<div class="win95-modal-text">' +
        escapeHtml(message) +
        "</div>";
      var actions = document.createElement("div");
      actions.className = "win95-modal-actions";
      var firstBtn = null;
      buttons.forEach(function (b) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "win95-btn" + (b.isDefault ? " is-default" : "");
        btn.textContent = b.label;
        btn.addEventListener("click", function () {
          m.close(function () {
            resolve(b.value);
          });
        });
        actions.appendChild(btn);
        if (!firstBtn || b.isDefault) firstBtn = btn;
      });
      m.body.appendChild(row);
      m.body.appendChild(actions);
      if (firstBtn) firstBtn.focus();
    });
  }

  function promptDialog(message, defaultValue, title) {
    return new Promise(function (resolve) {
      var m = createModal({
        title: title || "输入",
        width: 340,
        onEscape: function (close) {
          close(function () {
            resolve(null);
          });
        },
      });
      var label = document.createElement("div");
      label.className = "win95-modal-text";
      label.textContent = message || "请输入内容：";

      var input = document.createElement("input");
      input.type = "text";
      input.className = "win95-input";
      input.value = defaultValue || "";
      input.style.width = "100%";

      var actions = document.createElement("div");
      actions.className = "win95-modal-actions";
      var ok = document.createElement("button");
      ok.type = "button";
      ok.className = "win95-btn is-default";
      ok.textContent = "确定";
      var cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "win95-btn";
      cancel.textContent = "取消";

      function submit() {
        var val = input.value;
        m.close(function () {
          resolve(val);
        });
      }

      ok.addEventListener("click", submit);
      cancel.addEventListener("click", function () {
        m.close(function () {
          resolve(null);
        });
      });
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      });

      actions.appendChild(ok);
      actions.appendChild(cancel);
      m.body.appendChild(label);
      m.body.appendChild(input);
      m.body.appendChild(actions);
      setTimeout(function () {
        input.focus();
        input.select();
      }, 0);
    });
  }

  function saveFileDialog(opts) {
    var options = opts || {};
    var dir = W.vfs.normalizeDir(options.dir || "C:\\DESKTOP");
    return new Promise(function (resolve) {
      var m = createModal({
        title: options.title || "另存为",
        icon: "notepad",
        width: 380,
        onEscape: function (close) {
          close(function () {
            resolve(null);
          });
        },
      });

      var topRow = document.createElement("div");
      topRow.style.cssText = "display:flex;align-items:center;gap:8px;";
      topRow.innerHTML = '<span>保存位置：</span>';
      var dirSelect = document.createElement("select");
      dirSelect.className = "win95-select";
      dirSelect.style.flex = "1";
      [
        { value: "C:\\DESKTOP", label: "桌面 (C:\\DESKTOP)" },
        { value: "C:\\", label: "本地磁盘 (C:\\)" },
      ].forEach(function (d) {
        var opt = document.createElement("option");
        opt.value = d.value;
        opt.textContent = d.label;
        if (d.value === dir) opt.selected = true;
        dirSelect.appendChild(opt);
      });
      topRow.appendChild(dirSelect);

      var listEl = document.createElement("div");
      listEl.className = "win95-file-list bevel-inset";

      var nameRow = document.createElement("div");
      nameRow.style.cssText = "display:flex;align-items:center;gap:8px;";
      nameRow.innerHTML = '<span>文件名：</span>';
      var input = document.createElement("input");
      input.type = "text";
      input.className = "win95-input";
      input.style.flex = "1";
      input.value = options.defaultName || "新建文本文档.txt";
      nameRow.appendChild(input);

      function renderList() {
        var files = W.vfs.listFiles(dirSelect.value).filter(function (f) {
          return !f.system;
        });
        listEl.innerHTML = "";
        if (!files.length) {
          var empty = document.createElement("div");
          empty.style.cssText = "padding:8px;color:#808080;";
          empty.textContent = "（此目录暂无文件）";
          listEl.appendChild(empty);
          return;
        }
        files.forEach(function (f) {
          var item = document.createElement("div");
          item.className = "win95-file-option";
          item.innerHTML = W.icons.get("textfile") + "<span>" + escapeHtml(f.name) + "</span>";
          item.addEventListener("click", function () {
            Array.prototype.forEach.call(listEl.children, function (c) {
              c.classList.remove("is-selected");
            });
            item.classList.add("is-selected");
            input.value = f.name;
          });
          listEl.appendChild(item);
        });
      }

      dirSelect.addEventListener("change", renderList);
      renderList();

      var actions = document.createElement("div");
      actions.className = "win95-modal-actions";
      var saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "win95-btn is-default";
      saveBtn.textContent = "保存";
      var cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "win95-btn";
      cancelBtn.textContent = "取消";

      function submit() {
        var rawName = W.vfs.sanitizeFilename(input.value);
        if (!rawName) {
          alertDialog("请输入有效的文件名。", "另存为", "warning");
          return;
        }
        if (rawName.indexOf(".") === -1) rawName += ".txt";
        var targetDir = dirSelect.value;
        m.close(function () {
          resolve({ dir: targetDir, name: rawName });
        });
      }

      saveBtn.addEventListener("click", submit);
      cancelBtn.addEventListener("click", function () {
        m.close(function () {
          resolve(null);
        });
      });
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      });

      actions.appendChild(saveBtn);
      actions.appendChild(cancelBtn);

      m.body.appendChild(topRow);
      m.body.appendChild(listEl);
      m.body.appendChild(nameRow);
      m.body.appendChild(actions);

      setTimeout(function () {
        input.focus();
        input.select();
      }, 0);
    });
  }

  function openFileDialog(opts) {
    var options = opts || {};
    var dir = W.vfs.normalizeDir(options.dir || "C:\\DESKTOP");
    return new Promise(function (resolve) {
      var selected = null;
      var m = createModal({
        title: options.title || "打开",
        icon: "folderOpen",
        width: 380,
        onEscape: function (close) {
          close(function () {
            resolve(null);
          });
        },
      });

      var topRow = document.createElement("div");
      topRow.style.cssText = "display:flex;align-items:center;gap:8px;";
      topRow.innerHTML = '<span>查找范围：</span>';
      var dirSelect = document.createElement("select");
      dirSelect.className = "win95-select";
      dirSelect.style.flex = "1";
      [
        { value: "C:\\DESKTOP", label: "桌面 (C:\\DESKTOP)" },
        { value: "C:\\", label: "本地磁盘 (C:\\)" },
      ].forEach(function (d) {
        var opt = document.createElement("option");
        opt.value = d.value;
        opt.textContent = d.label;
        if (d.value === dir) opt.selected = true;
        dirSelect.appendChild(opt);
      });
      topRow.appendChild(dirSelect);

      var listEl = document.createElement("div");
      listEl.className = "win95-file-list bevel-inset";

      var nameRow = document.createElement("div");
      nameRow.style.cssText = "display:flex;align-items:center;gap:8px;";
      nameRow.innerHTML = '<span>文件名：</span>';
      var input = document.createElement("input");
      input.type = "text";
      input.className = "win95-input";
      input.style.flex = "1";
      nameRow.appendChild(input);

      function submit() {
        var chosen = selected || W.vfs.sanitizeFilename(input.value);
        if (!chosen) return;
        var found = W.vfs.getFile(dirSelect.value, chosen);
        if (!found) {
          alertDialog("找不到文件“" + chosen + "”。", "打开", "error");
          return;
        }
        m.close(function () {
          resolve({ dir: dirSelect.value, name: found.name });
        });
      }

      function renderList() {
        selected = null;
        var files = W.vfs.listFiles(dirSelect.value).filter(function (f) {
          return !f.system;
        });
        listEl.innerHTML = "";
        if (!files.length) {
          var empty = document.createElement("div");
          empty.style.cssText = "padding:8px;color:#808080;";
          empty.textContent = "（此目录暂无文件）";
          listEl.appendChild(empty);
          return;
        }
        files.forEach(function (f) {
          var item = document.createElement("div");
          item.className = "win95-file-option";
          item.innerHTML = W.icons.get("textfile") + "<span>" + escapeHtml(f.name) + "</span>";
          item.addEventListener("click", function () {
            Array.prototype.forEach.call(listEl.children, function (c) {
              c.classList.remove("is-selected");
            });
            item.classList.add("is-selected");
            selected = f.name;
            input.value = f.name;
          });
          item.addEventListener("dblclick", function () {
            selected = f.name;
            input.value = f.name;
            submit();
          });
          listEl.appendChild(item);
        });
      }

      dirSelect.addEventListener("change", renderList);
      renderList();

      var actions = document.createElement("div");
      actions.className = "win95-modal-actions";
      var openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "win95-btn is-default";
      openBtn.textContent = "打开";
      var cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "win95-btn";
      cancelBtn.textContent = "取消";

      openBtn.addEventListener("click", submit);
      cancelBtn.addEventListener("click", function () {
        m.close(function () {
          resolve(null);
        });
      });
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      });

      actions.appendChild(openBtn);
      actions.appendChild(cancelBtn);
      m.body.appendChild(topRow);
      m.body.appendChild(listEl);
      m.body.appendChild(nameRow);
      m.body.appendChild(actions);
    });
  }

  function displayProperties() {
    var existing = W.wm.findWindowByApp("display-props");
    if (existing) {
      W.wm.focusWindow(existing);
      return existing;
    }
    var selectedColor = W.vfs.getWallpaper();
    return W.wm.openWindow({
      appId: "display-props",
      title: "显示属性",
      icon: "settings",
      width: 344,
      height: 374,
      resizable: false,
      render: function (ctx) {
        var wrap = document.createElement("div");
        wrap.style.cssText = "padding:10px;display:flex;flex-direction:column;gap:10px;height:100%;";

        var preview = document.createElement("div");
        preview.className = "win95-crt-preview";
        preview.innerHTML =
          '<div class="win95-crt-frame">' +
          '<div class="win95-crt-screen" data-role="preview-screen">' +
          '<div class="win95-crt-mini-win"><div class="win95-crt-mini-bar"></div></div>' +
          '<div class="win95-crt-mini-taskbar"></div>' +
          "</div></div>";
        var screenEl = preview.querySelector('[data-role="preview-screen"]');
        screenEl.style.backgroundColor = selectedColor;

        var label = document.createElement("div");
        label.textContent = "选择桌面复古壁纸颜色：";

        var grid = document.createElement("div");
        grid.className = "win95-wallpaper-grid";

        function refreshSelection() {
          Array.prototype.forEach.call(grid.children, function (btn) {
            btn.classList.toggle("is-selected", btn.dataset.color === selectedColor);
          });
          screenEl.style.backgroundColor = selectedColor;
        }

        W.vfs.WALLPAPERS.forEach(function (wp) {
          var choice = document.createElement("button");
          choice.type = "button";
          choice.className = "win95-wallpaper-choice";
          choice.dataset.color = wp.color;
          choice.innerHTML =
            '<span class="win95-ctx-swatch" style="background:' +
            wp.color +
            '"></span><span>' +
            escapeHtml(wp.name) +
            "</span>";
          choice.addEventListener("click", function () {
            selectedColor = wp.color;
            refreshSelection();
          });
          grid.appendChild(choice);
        });
        refreshSelection();

        var actions = document.createElement("div");
        actions.className = "win95-modal-actions";
        actions.style.marginTop = "auto";
        var ok = document.createElement("button");
        ok.type = "button";
        ok.className = "win95-btn is-default";
        ok.textContent = "确定";
        var apply = document.createElement("button");
        apply.type = "button";
        apply.className = "win95-btn";
        apply.textContent = "应用";
        var cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "win95-btn";
        cancel.textContent = "取消";

        ok.addEventListener("click", function () {
          W.vfs.setWallpaper(selectedColor);
          ctx.close();
        });
        apply.addEventListener("click", function () {
          W.vfs.setWallpaper(selectedColor);
        });
        cancel.addEventListener("click", function () {
          ctx.close();
        });

        actions.appendChild(ok);
        actions.appendChild(apply);
        actions.appendChild(cancel);

        wrap.appendChild(preview);
        wrap.appendChild(label);
        wrap.appendChild(grid);
        wrap.appendChild(actions);
        ctx.body.appendChild(wrap);
      },
    });
  }

  function runDialog() {
    var m = createModal({
      title: "运行",
      icon: "run",
      width: 360,
      onEscape: function (close) {
        close();
      },
    });
    var intro = document.createElement("div");
    intro.className = "win95-modal-row";
    intro.innerHTML =
      '<div class="win95-modal-icon">' +
      W.icons.get("run") +
      "</div>" +
      '<div class="win95-modal-text">请输入程序名（例如 notepad、calc、mspaint、winmine、cmd、explorer）：</div>';

    var row = document.createElement("div");
    row.style.cssText = "display:flex;align-items:center;gap:8px;";
    row.innerHTML = "<span>打开(O):</span>";
    var input = document.createElement("input");
    input.type = "text";
    input.className = "win95-input";
    input.style.flex = "1";
    input.value = "notepad";
    row.appendChild(input);

    var actions = document.createElement("div");
    actions.className = "win95-modal-actions";
    var ok = document.createElement("button");
    ok.type = "button";
    ok.className = "win95-btn is-default";
    ok.textContent = "确定";
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "win95-btn";
    cancel.textContent = "取消";

    function execRun() {
      var cmd = input.value.trim().toLowerCase().replace(/\.exe$/, "").replace(/\.com$/, "");
      var aliases = {
        notepad: "notepad",
        calc: "calculator",
        calculator: "calculator",
        mspaint: "paint",
        paint: "paint",
        winmine: "minesweeper",
        minesweeper: "minesweeper",
        cmd: "dos",
        command: "dos",
        dos: "dos",
        explorer: "mycomputer",
        mycomputer: "mycomputer",
        control: "display-props",
      };
      var target = aliases[cmd];
      if (!target) {
        alertDialog("Windows 找不到“" + input.value.trim() + "”。请确定文件名是否正确后，再试一次。", "运行", "error");
        return;
      }
      m.close();
      if (target === "display-props") displayProperties();
      else W.launchApp(target);
    }

    ok.addEventListener("click", execRun);
    cancel.addEventListener("click", function () {
      m.close();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        execRun();
      }
    });

    actions.appendChild(ok);
    actions.appendChild(cancel);
    m.body.appendChild(intro);
    m.body.appendChild(row);
    m.body.appendChild(actions);
    setTimeout(function () {
      input.focus();
      input.select();
    }, 0);
  }

  function aboutDialog() {
    var existing = W.wm.findWindowByApp("about-win95");
    if (existing) {
      W.wm.focusWindow(existing);
      return existing;
    }
    return W.wm.openWindow({
      appId: "about-win95",
      title: "关于 Windows 95",
      icon: "winflag",
      width: 360,
      height: 230,
      resizable: false,
      render: function (ctx) {
        var fileCount = W.vfs.listFiles("C:\\DESKTOP").length;
        var wrap = document.createElement("div");
        wrap.style.cssText = "padding:14px;display:flex;flex-direction:column;gap:12px;height:100%;";
        wrap.innerHTML =
          '<div class="win95-about-header">' +
          '<div style="width:32px;height:32px;flex-shrink:0;">' + W.icons.get("winflag") + "</div>" +
          '<div><div class="win95-about-title">Microsoft(R) Windows 95</div>' +
          '<div class="win95-about-sub">版本 4.00.950 (纯前端单文件复古模拟版)</div></div>' +
          "</div>" +
          '<div style="font-size:12px;line-height:1.6;">' +
          "桌面文本文档数量：" + fileCount + " 个（已存储于 localStorage）<br>" +
          "内置应用：记事本、计算器、画图、扫雷、MS-DOS 提示符、我的电脑<br>" +
          "图形图标：全部采用内联 SVG 像素绘制，无外部资源依赖。" +
          "</div>";
        var actions = document.createElement("div");
        actions.className = "win95-modal-actions";
        actions.style.marginTop = "auto";
        var ok = document.createElement("button");
        ok.type = "button";
        ok.className = "win95-btn is-default";
        ok.textContent = "确定";
        ok.addEventListener("click", function () {
          ctx.close();
        });
        actions.appendChild(ok);
        wrap.appendChild(actions);
        ctx.body.appendChild(wrap);
      },
    });
  }

  function helpDialog() {
    var existing = W.wm.findWindowByApp("help-win95");
    if (existing) {
      W.wm.focusWindow(existing);
      return existing;
    }
    return W.wm.openWindow({
      appId: "help-win95",
      title: "Windows 95 帮助",
      icon: "help",
      width: 400,
      height: 290,
      resizable: false,
      render: function (ctx) {
        var wrap = document.createElement("div");
        wrap.style.cssText = "padding:12px;display:flex;flex-direction:column;gap:10px;height:100%;";
        wrap.innerHTML =
          '<div class="bevel-inset" style="flex:1;padding:10px;overflow-y:auto;line-height:1.65;user-select:text;">' +
          "<strong>桌面与窗口操作</strong><br>" +
          "• 单击图标选中，双击图标或按 Enter 打开程序/文档。<br>" +
          "• 右键点击桌面空白处可刷新、更换复古壁纸颜色、新建文本文档或打开显示属性。<br>" +
          "• 按住窗口标题栏拖拽移动，点击窗口任意位置立即置顶高亮。<br>" +
          "• 支持最小化到任务栏、最大化/还原（可调整大小窗口支持双击标题栏）及关闭。<br><br>" +
          "<strong>内置应用提示</strong><br>" +
          "• <strong>记事本</strong>：Ctrl+S 保存，F5 插入时间，支持自动换行切换。<br>" +
          "• <strong>计算器</strong>：支持键盘数字与 +-*/ 输入，含记忆键 MC/MR/MS/M+。<br>" +
          "• <strong>画图</strong>：左键设前景色，右键设背景色，支持撤销与清空。<br>" +
          "• <strong>扫雷</strong>：左键翻开，右键插小红旗，笑脸重开，首击必安全。<br>" +
          "• <strong>MS-DOS 提示符</strong>：支持 help、dir、ver、date、cls、color、type、cd、echo、del。" +
          "</div>";
        var actions = document.createElement("div");
        actions.className = "win95-modal-actions";
        var ok = document.createElement("button");
        ok.type = "button";
        ok.className = "win95-btn is-default";
        ok.textContent = "关闭";
        ok.addEventListener("click", function () {
          ctx.close();
        });
        actions.appendChild(ok);
        wrap.appendChild(actions);
        ctx.body.appendChild(wrap);
      },
    });
  }

  function recycleBinDialog() {
    var existing = W.wm.findWindowByApp("recycle-bin");
    if (existing) {
      W.wm.focusWindow(existing);
      return existing;
    }
    return W.wm.openWindow({
      appId: "recycle-bin",
      title: "回收站",
      icon: "recycle",
      width: 380,
      height: 240,
      resizable: true,
      render: function (ctx) {
        var wrap = document.createElement("div");
        wrap.style.cssText = "display:flex;flex-direction:column;height:100%;";
        var list = document.createElement("div");
        list.className = "bevel-inset";
        list.style.cssText = "flex:1;margin:4px;padding:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#404040;";
        list.innerHTML =
          '<div style="width:32px;height:32px;">' + W.icons.get("recycle") + "</div>" +
          "<div>回收站为空。桌面删除的文件将被永久清除。</div>";
        var status = document.createElement("div");
        status.className = "win95-statusbar";
        status.innerHTML = '<div class="win95-status-pane is-flex">0 个对象</div>';
        wrap.appendChild(list);
        wrap.appendChild(status);
        ctx.body.appendChild(wrap);
      },
    });
  }

  function shutdownDialog() {
    var m = createModal({
      title: "关闭 Windows",
      icon: "shutdown",
      width: 340,
      onEscape: function (close) {
        close();
      },
    });

    var row = document.createElement("div");
    row.className = "win95-modal-row";
    row.innerHTML =
      '<div class="win95-modal-icon">' +
      W.icons.get("shutdown") +
      "</div>" +
      '<div style="display:flex;flex-direction:column;gap:8px;padding-top:2px;">' +
      "<div>您要计算机做什么？</div>" +
      '<label style="display:flex;align-items:center;gap:6px;"><input type="radio" name="w95-shut" value="shutdown" checked>关闭计算机(S)</label>' +
      '<label style="display:flex;align-items:center;gap:6px;"><input type="radio" name="w95-shut" value="restart">重新启动计算机(R)</label>' +
      "</div>";

    var actions = document.createElement("div");
    actions.className = "win95-modal-actions";
    var yes = document.createElement("button");
    yes.type = "button";
    yes.className = "win95-btn is-default";
    yes.textContent = "是(Y)";
    var no = document.createElement("button");
    no.type = "button";
    no.className = "win95-btn";
    no.textContent = "否(N)";

    yes.addEventListener("click", function () {
      var mode = row.querySelector('input[name="w95-shut"]:checked').value;
      m.close();
      var overlay = document.getElementById("win95-shutdown-overlay");
      var msg = document.getElementById("win95-shutdown-message");
      var reboot = document.getElementById("win95-reboot-btn");
      if (mode === "restart") {
        msg.textContent = "Windows 95 正在重新启动...";
        reboot.classList.add("hidden");
        overlay.classList.remove("hidden");
        setTimeout(function () {
          overlay.classList.add("hidden");
          reboot.classList.remove("hidden");
        }, 900);
      } else {
        msg.textContent = "现在可以安全地关闭计算机了。";
        reboot.classList.remove("hidden");
        overlay.classList.remove("hidden");
      }
    });

    no.addEventListener("click", function () {
      m.close();
    });

    actions.appendChild(yes);
    actions.appendChild(no);
    m.body.appendChild(row);
    m.body.appendChild(actions);
  }

  var clockPopupEl = null;
  function toggleClockPopup() {
    if (clockPopupEl && clockPopupEl.parentNode) {
      clockPopupEl.parentNode.removeChild(clockPopupEl);
      clockPopupEl = null;
      return;
    }
    var now = new Date();
    var popup = document.createElement("div");
    popup.className = "win95-context-menu";
    popup.style.right = "4px";
    popup.style.bottom = "30px";
    popup.style.left = "auto";
    popup.style.width = "210px";
    popup.style.padding = "8px";

    var weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    var y = now.getFullYear();
    var mo = now.getMonth() + 1;
    var d = now.getDate();
    popup.innerHTML =
      '<div style="font-weight:700;padding-bottom:6px;border-bottom:1px solid #808080;box-shadow:0 1px 0 #fff;margin-bottom:6px;">' +
      y + "年" + mo + "月" + d + "日 " + weekdays[now.getDay()] +
      "</div>" +
      '<div class="bevel-inset" style="padding:8px;text-align:center;font-family:var(--w95-mono);font-size:18px;font-weight:700;color:#000080;">' +
      formatClock(now) +
      "</div>";

    document.getElementById("win95-menus").appendChild(popup);
    clockPopupEl = popup;

    setTimeout(function () {
      function dismiss(e) {
        if (clockPopupEl && !clockPopupEl.contains(e.target) && e.target.id !== "win95-clock") {
          clockPopupEl.parentNode.removeChild(clockPopupEl);
          clockPopupEl = null;
          document.removeEventListener("mousedown", dismiss);
        }
      }
      document.addEventListener("mousedown", dismiss);
    }, 0);
  }

  function formatClock(now) {
    function pad(n) {
      return n < 10 ? "0" + n : String(n);
    }
    return pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
  }

  W.dialogs = {
    alert: alertDialog,
    confirm: confirmDialog,
    prompt: promptDialog,
    saveFileDialog: saveFileDialog,
    openFileDialog: openFileDialog,
    displayProperties: displayProperties,
    runDialog: runDialog,
    aboutDialog: aboutDialog,
    helpDialog: helpDialog,
    recycleBinDialog: recycleBinDialog,
    shutdownDialog: shutdownDialog,
    toggleClockPopup: toggleClockPopup,
    formatClock: formatClock,
  };
})(window.Win95 = window.Win95 || {});
