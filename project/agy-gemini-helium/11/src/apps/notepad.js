(function (W) {
  "use strict";

  function formatPath(dir, name) {
    if (!dir) return "无标题";
    if (!name) return dir;
    return dir.endsWith("\\") ? dir + name : dir + "\\" + name;
  }

  function hasModalOpen() {
    return !!document.querySelector("#win95-modals .win95-modal-backdrop");
  }

  function formatTimestamp() {
    var d = new Date();
    try {
      return d.toLocaleString("zh-CN", { hour12: false });
    } catch (_e) {
      return d.toLocaleString();
    }
  }

  W.registerApp({
    id: "notepad",
    title: "无标题 - 记事本",
    icon: "notepad",
    width: 540,
    height: 390,
    minWidth: 260,
    minHeight: 190,
    resizable: true,
    singleton: false,

    launch: function (ctx, opts) {
      var curDir = null;
      var curName = null;
      var lastSavedContent = "";
      var dirty = false;
      var wordWrap = true;
      var toastMessage = "";
      var toastTimer = null;
      var closingPromptOpen = false;
      var unsubVfs = null;
      var disposed = false;

      var root = document.createElement("div");
      root.className = "w95-notepad-root";

      var editorWrap = document.createElement("div");
      editorWrap.className = "w95-notepad-editor bevel-inset";

      var textarea = document.createElement("textarea");
      textarea.className = "w95-notepad-textarea";
      textarea.setAttribute("spellcheck", "false");
      textarea.setAttribute("wrap", "soft");
      textarea.setAttribute("data-word-wrap", "true");
      textarea.setAttribute("aria-label", "记事本编辑区");
      editorWrap.appendChild(textarea);

      var statusbar = document.createElement("div");
      statusbar.className = "win95-statusbar";

      var panePath = document.createElement("div");
      panePath.className = "win95-status-pane is-flex";

      var panePos = document.createElement("div");
      panePos.className = "win95-status-pane w95-notepad-status-pos";

      var paneWrap = document.createElement("div");
      paneWrap.className = "win95-status-pane w95-notepad-status-wrap";

      statusbar.appendChild(panePath);
      statusbar.appendChild(panePos);
      statusbar.appendChild(paneWrap);

      function updateTitle() {
        var displayName = curName || "无标题";
        ctx.setTitle((dirty ? "* " : "") + displayName + " - 记事本");
      }

      function updateStatusBar() {
        if (toastMessage) {
          panePath.textContent = toastMessage;
          panePath.title = toastMessage;
        } else {
          var pathText = curDir && curName ? formatPath(curDir, curName) : "无标题";
          panePath.textContent = pathText;
          panePath.title = pathText;
        }

        var caret = typeof textarea.selectionStart === "number" ? textarea.selectionStart : 0;
        var before = textarea.value.slice(0, caret);
        var lines = before.split("\n");
        var lineNum = lines.length;
        var colNum = lines[lines.length - 1].length + 1;
        panePos.textContent = "第 " + lineNum + " 行，第 " + colNum + " 列";

        paneWrap.textContent = wordWrap ? "自动换行" : "无换行";
      }

      function showToast(msg) {
        if (toastTimer) {
          clearTimeout(toastTimer);
          toastTimer = null;
        }
        toastMessage = msg;
        updateStatusBar();
        toastTimer = setTimeout(function () {
          toastTimer = null;
          toastMessage = "";
          if (!disposed) updateStatusBar();
        }, 2800);
      }

      function setWordWrap(enabled) {
        wordWrap = !!enabled;
        textarea.setAttribute("wrap", wordWrap ? "soft" : "off");
        textarea.setAttribute("data-word-wrap", wordWrap ? "true" : "false");
        textarea.classList.toggle("is-nowrap", !wordWrap);
        updateStatusBar();
      }

      function syncDirty() {
        var nextDirty = textarea.value !== lastSavedContent;
        if (nextDirty !== dirty) {
          dirty = nextDirty;
          updateTitle();
        }
      }

      function insertAtCursor(text) {
        textarea.focus();
        var usedExec = false;
        try {
          if (typeof document.execCommand === "function") {
            usedExec = document.execCommand("insertText", false, text);
          }
        } catch (_e) {
          usedExec = false;
        }
        if (!usedExec) {
          var start = typeof textarea.selectionStart === "number" ? textarea.selectionStart : textarea.value.length;
          var end = typeof textarea.selectionEnd === "number" ? textarea.selectionEnd : start;
          var val = textarea.value;
          textarea.value = val.slice(0, start) + text + val.slice(end);
          textarea.selectionStart = textarea.selectionEnd = start + text.length;
        }
        syncDirty();
        updateStatusBar();
      }

      function writeDocument(dir, name) {
        try {
          var saved = W.vfs.writeFile(dir, name, textarea.value);
          curDir = saved.dir;
          curName = saved.name;
          lastSavedContent = textarea.value;
          dirty = false;
          updateTitle();
          showToast("已保存到 " + formatPath(curDir, curName));
          return true;
        } catch (err) {
          W.dialogs.alert(
            "保存文件失败：" + (err && err.message ? err.message : "未知错误"),
            "记事本",
            "error"
          );
          return false;
        }
      }

      function doSaveAs() {
        return W.dialogs
          .saveFileDialog({
            dir: curDir || "C:\\DESKTOP",
            defaultName: curName || "新建文本文档.txt",
            title: "另存为",
          })
          .then(function (res) {
            if (!res) return false;
            return writeDocument(res.dir, res.name);
          });
      }

      function doSave() {
        if (curDir && curName) {
          return Promise.resolve(writeDocument(curDir, curName));
        }
        return doSaveAs();
      }

      function confirmDiscard() {
        if (!dirty) return Promise.resolve(true);
        var label = curName || "无标题";
        return W.dialogs
          .confirm("文件“" + label + "”的文字已经改变。\n\n想保存文件吗？", "记事本", {
            icon: "warning",
            buttons: [
              { label: "是(Y)", value: "save", isDefault: true },
              { label: "否(N)", value: "discard" },
              { label: "取消", value: "cancel" },
            ],
            cancelValue: "cancel",
          })
          .then(function (choice) {
            if (choice === "save") return doSave();
            if (choice === "discard") return true;
            return false;
          });
      }

      function loadFile(dir, name) {
        var normDir = W.vfs.normalizeDir(dir || "C:\\DESKTOP");
        var entry = W.vfs.getFile(normDir, name);
        if (!entry) {
          W.dialogs.alert("找不到文件“" + name + "”。", "记事本", "error");
          return false;
        }
        curDir = entry.dir;
        curName = entry.name;
        lastSavedContent = entry.content;
        textarea.value = entry.content;
        textarea.selectionStart = textarea.selectionEnd = 0;
        textarea.scrollTop = 0;
        textarea.scrollLeft = 0;
        dirty = false;
        toastMessage = "";
        if (toastTimer) {
          clearTimeout(toastTimer);
          toastTimer = null;
        }
        updateTitle();
        updateStatusBar();
        return true;
      }

      function doNew() {
        return confirmDiscard().then(function (ok) {
          if (!ok || disposed) return;
          curDir = null;
          curName = null;
          lastSavedContent = "";
          textarea.value = "";
          dirty = false;
          toastMessage = "";
          if (toastTimer) {
            clearTimeout(toastTimer);
            toastTimer = null;
          }
          updateTitle();
          updateStatusBar();
          textarea.focus();
        });
      }

      function doOpen() {
        return confirmDiscard().then(function (ok) {
          if (!ok || disposed) return;
          return W.dialogs
            .openFileDialog({ dir: curDir || "C:\\DESKTOP", title: "打开" })
            .then(function (res) {
              if (!res || disposed) return;
              loadFile(res.dir, res.name);
              textarea.focus();
            });
        });
      }

      function runEditCommand(cmd) {
        textarea.focus();
        if (cmd === "paste") {
          if (window.navigator && window.navigator.clipboard && typeof window.navigator.clipboard.readText === "function") {
            window.navigator.clipboard
              .readText()
              .then(function (txt) {
                if (!disposed && typeof txt === "string") {
                  insertAtCursor(txt);
                }
              })
              .catch(function () {
                try {
                  document.execCommand("paste");
                } catch (_e) {
                  // Clipboard access denied by browser
                }
                syncDirty();
                updateStatusBar();
              });
            return;
          }
        }
        try {
          document.execCommand(cmd);
        } catch (_e) {
          // Command unsupported in current browser context
        }
        syncDirty();
        updateStatusBar();
      }

      var menubar = W.wm.createMenuBar([
        {
          label: "文件(F)",
          items: function () {
            return [
              { label: "新建(N)", shortcut: "Ctrl+N", onClick: doNew },
              { label: "打开(O)...", shortcut: "Ctrl+O", onClick: doOpen },
              { label: "保存(S)", shortcut: "Ctrl+S", onClick: doSave },
              { label: "另存为(A)...", onClick: doSaveAs },
              { sep: true },
              { label: "退出(X)", onClick: function () { ctx.close(false); } },
            ];
          },
        },
        {
          label: "编辑(E)",
          items: function () {
            return [
              { label: "撤销(U)", shortcut: "Ctrl+Z", onClick: function () { runEditCommand("undo"); } },
              { sep: true },
              { label: "剪切(T)", shortcut: "Ctrl+X", onClick: function () { runEditCommand("cut"); } },
              { label: "复制(C)", shortcut: "Ctrl+C", onClick: function () { runEditCommand("copy"); } },
              { label: "粘贴(P)", shortcut: "Ctrl+V", onClick: function () { runEditCommand("paste"); } },
              {
                label: "全选(A)",
                shortcut: "Ctrl+A",
                onClick: function () {
                  textarea.focus();
                  textarea.select();
                  updateStatusBar();
                },
              },
              {
                label: "时间/日期(D)",
                shortcut: "F5",
                onClick: function () {
                  insertAtCursor(formatTimestamp());
                },
              },
            ];
          },
        },
        {
          label: "格式(O)",
          items: function () {
            return [
              {
                label: "自动换行(W)",
                checked: wordWrap,
                onClick: function () {
                  setWordWrap(!wordWrap);
                  textarea.focus();
                },
              },
            ];
          },
        },
        {
          label: "帮助(H)",
          items: function () {
            return [
              {
                label: "关于记事本(A)",
                onClick: function () {
                  W.dialogs.alert(
                    "记事本 (Notepad)\n\nMicrosoft(R) Windows 95 纯文本编辑器。\n支持 Ctrl+S 保存、F5 插入时间/日期、自动换行切换。\n所有保存的文件将实时同步至桌面、我的电脑与 MS-DOS。",
                    "关于记事本",
                    "notepad"
                  );
                },
              },
            ];
          },
        },
      ]);

      textarea.addEventListener("input", function () {
        syncDirty();
        updateStatusBar();
      });
      textarea.addEventListener("click", updateStatusBar);
      textarea.addEventListener("keyup", updateStatusBar);
      textarea.addEventListener("select", updateStatusBar);
      textarea.addEventListener("mouseup", updateStatusBar);
      textarea.addEventListener("focus", updateStatusBar);

      root.appendChild(menubar);
      root.appendChild(editorWrap);
      root.appendChild(statusbar);
      ctx.body.appendChild(root);

      function cleanup() {
        disposed = true;
        if (toastTimer) {
          clearTimeout(toastTimer);
          toastTimer = null;
        }
        if (typeof unsubVfs === "function") {
          unsubVfs();
          unsubVfs = null;
        }
      }

      unsubVfs = W.vfs.onChange(function (eventType, detail) {
        if (disposed || !curDir || !curName) return;
        if (eventType === "reset") {
          curDir = null;
          curName = null;
          dirty = true;
          updateTitle();
          showToast("文件系统已重置，请重新保存当前内容");
          return;
        }
        if (eventType !== "files" || !detail) return;
        if (detail.dir !== curDir) return;

        if (detail.action === "rename" && detail.oldName && detail.oldName.toLowerCase() === curName.toLowerCase()) {
          curName = detail.name;
          updateTitle();
          updateStatusBar();
        } else if (detail.action === "delete" && detail.name && detail.name.toLowerCase() === curName.toLowerCase()) {
          curDir = null;
          curName = null;
          dirty = true;
          updateTitle();
          showToast("原文件已被外部删除，保存将创建新文件");
        } else if (detail.action === "update" && detail.name && detail.name.toLowerCase() === curName.toLowerCase()) {
          if (!dirty) {
            var latest = W.vfs.getFile(curDir, curName);
            if (latest && latest.content !== textarea.value) {
              textarea.value = latest.content;
              lastSavedContent = latest.content;
              updateStatusBar();
            }
          }
        }
      });

      ctx.setOnFocus(function () {
        if (!hasModalOpen()) textarea.focus();
      });

      ctx.setOnKeyDown(function (e) {
        if (hasModalOpen()) return;

        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
          var key = String(e.key || "").toLowerCase();
          if (key === "s") {
            e.preventDefault();
            doSave();
            return;
          }
          if (key === "o") {
            e.preventDefault();
            doOpen();
            return;
          }
          if (key === "n") {
            e.preventDefault();
            doNew();
            return;
          }
          if (key === "a" && e.target !== textarea) {
            e.preventDefault();
            textarea.focus();
            textarea.select();
            updateStatusBar();
            return;
          }
        }

        if (e.key === "F5" && !e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          insertAtCursor(formatTimestamp());
          return;
        }

        if (e.key === "Tab" && e.target === textarea && !e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          insertAtCursor("  ");
        }
      });

      ctx.setOnClose(function (closeForce) {
        if (!dirty) {
          cleanup();
          return true;
        }
        if (closingPromptOpen) return false;
        closingPromptOpen = true;
        confirmDiscard().then(function (ok) {
          closingPromptOpen = false;
          if (ok && !disposed) {
            cleanup();
            closeForce();
          }
        });
        return false;
      });

      if (opts && opts.file) {
        var opened = loadFile(opts.dir || "C:\\DESKTOP", opts.file);
        if (!opened) {
          updateTitle();
          updateStatusBar();
        }
      } else {
        updateTitle();
        updateStatusBar();
      }

      setTimeout(function () {
        if (!disposed && !hasModalOpen()) textarea.focus();
      }, 0);
    },
  });
})(window.Win95 = window.Win95 || {});
