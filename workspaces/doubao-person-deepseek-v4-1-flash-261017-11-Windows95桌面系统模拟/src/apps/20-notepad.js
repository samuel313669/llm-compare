/* ============================================================
   App: 记事本 (notepad)
   - 多窗口（每个文档一个窗口）、自由输入、自动换行开关
   - 文件：新建 / 打开 / 保存 / 另存为 / 退出
   - 编辑：撤销 / 剪切 / 复制 / 粘贴 / 删除 / 全选 / 时间日期
   - 保存到虚拟文件系统 fs（localStorage），桌面图标自动同步
   ============================================================ */
(function () {
  'use strict';
  const W = window.Win95;
  const { registerApp, addStyles, el, fs, dialog } = W;

  addStyles('notepad', `
    .notepad-root { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; background: #c0c0c0; }
    .notepad-editor {
      flex: 1 1 auto;
      min-height: 0;
      width: 100%;
      margin: 0;
      padding: 2px 4px;
      border: 0;
      border-radius: 0;
      outline: none;
      resize: none;
      background: #ffffff;
      color: #000000;
      overflow: auto;
      font-family: "Fixedsys", "Courier New", "SimSun", "宋体", monospace;
      font-size: 13px;
      line-height: 1.45;
      white-space: pre;
      overflow-wrap: normal;
      word-break: normal;
      -webkit-user-select: text;
      user-select: text;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
      tab-size: 4;
    }
    .notepad-editor.wrap {
      white-space: pre-wrap;
      overflow-wrap: break-word;
      word-break: break-word;
      overflow-x: hidden;
    }
    .notepad-saveas, .notepad-open { display: flex; flex-direction: column; gap: 8px; min-width: 300px; }
    .notepad-dialog-row { display: flex; align-items: center; gap: 8px; }
    .notepad-dialog-row label { flex: none; }
    .notepad-dialog-row .w95-input { flex: 1 1 auto; min-width: 0; }
    .notepad-open-list {
      height: 128px;
      overflow: auto;
      background: #ffffff;
      padding: 3px;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
    }
    .notepad-open-item {
      display: flex; align-items: center; gap: 5px;
      padding: 2px 4px; line-height: 18px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .notepad-open-item .icon { width: 16px; height: 16px; }
    .notepad-open-item.selected { background: #000080; color: #ffffff; }
    .notepad-open-empty { color: #808080; padding: 4px 6px; }
    .notepad-about { display: flex; align-items: flex-start; gap: 12px; line-height: 1.6; }
    .notepad-about-icon { flex: none; width: 32px; height: 32px; }
    .notepad-about-icon .icon { width: 32px; height: 32px; }
  `);

  function nowStamp() {
    const d = W.clock.now();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' ' +
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function sanitizeFileName(raw) {
    let name = String(raw == null ? '' : raw).trim();
    name = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').replace(/\s+/g, ' ');
    name = name.replace(/^\.+/, '').trim();
    if (!name) return '';
    if (!/\.[^.]+$/.test(name)) name += '.txt';
    return name.slice(0, 80);
  }

  registerApp({
    id: 'notepad',
    name: '记事本',
    icon: 'notepad',
    width: 540,
    height: 420,
    minWidth: 320,
    minHeight: 220,
    singleton: false,
    findExisting: function (params) {
      if (!params || !params.docName) return null;
      return W.getWindows().find(function (w) {
        return w.appId === 'notepad' && !w.isClosed && w.params && w.params.docName === params.docName;
      }) || null;
    },
    create: function (win, params) {
      params = params || {};
      let docName = params.docName || null;
      let dirty = false;
      let wordWrap = false;

      const root = el('div', { class: 'app-root notepad-root' });
      const editor = el('textarea', {
        class: 'notepad-editor',
        wrap: 'off',
        spellcheck: 'false',
        autocomplete: 'off',
        'aria-label': '记事本编辑区',
      });
      editor.value = '';
      root.appendChild(editor);
      win.body.appendChild(root);

      function updateTitle() {
        win.setTitle((docName || '无标题') + ' - 记事本');
      }

      function setDirty(v) {
        dirty = !!v;
      }

      function loadDoc(name, content) {
        docName = name;
        editor.value = String(content == null ? '' : content);
        dirty = false;
        editor.setSelectionRange(0, 0);
        editor.scrollTop = 0;
        editor.scrollLeft = 0;
        updateTitle();
      }

      function newDoc() {
        docName = null;
        editor.value = '';
        dirty = false;
        updateTitle();
        editor.focus();
      }

      function collectSelection() {
        return editor.value.slice(editor.selectionStart || 0, editor.selectionEnd || 0);
      }

      function replaceSelection(text) {
        const start = editor.selectionStart || 0;
        const end = editor.selectionEnd || 0;
        editor.setRangeText(text, start, end, 'end');
        setDirty(true);
      }

      function copySelection() {
        const text = collectSelection();
        if (!text) return false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(function () {});
          }
        } catch (err) { /* ignore */ }
        return true;
      }

      function cutSelection() {
        if (!copySelection()) return;
        replaceSelection('');
      }

      function pasteText() {
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(function (text) {
            if (text) replaceSelection(text);
          }).catch(function () { /* 权限被拒时忽略 */ });
        }
      }

      function deleteSelectionOrNext() {
        const start = editor.selectionStart || 0;
        const end = editor.selectionEnd || 0;
        if (start !== end) {
          replaceSelection('');
        } else if (start < editor.value.length) {
          editor.setRangeText('', start, start + 1, 'end');
          setDirty(true);
        }
      }

      function insertDateTime() {
        replaceSelection(nowStamp());
      }

      function undoEdit() {
        editor.focus();
        let ok = false;
        try { ok = document.execCommand('undo'); } catch (err) { ok = false; }
        if (!ok) {
          /* 没有可撤销的原生历史时静默忽略 */
        }
      }

      function saveAsDialog() {
        const box = el('div', { class: 'notepad-saveas' });
        box.innerHTML =
          '<div class="notepad-dialog-row">' +
            '<label for="notepad-save-name">文件名(&amp;N):</label>' +
            '<input id="notepad-save-name" class="w95-input notepad-save-name" type="text" autocomplete="off" spellcheck="false">' +
          '</div>' +
          '<div class="notepad-open-empty" style="padding:0">文档将保存到桌面（我的文档），可在任何窗口中重新打开。</div>';
        const input = box.querySelector('#notepad-save-name');
        input.value = docName || fs.newDocName();
        return dialog({
          title: '另存为',
          width: 420,
          content: box,
          buttons: [
            { label: '保存(&S)', value: 'save', default: true },
            { label: '取消', value: null },
          ],
          onOpen: function () {
            window.setTimeout(function () {
              input.focus();
              input.select();
            }, 0);
          },
          getValue: function () {
            return sanitizeFileName(input.value);
          },
        }).then(function (result) {
          if (!result) {
            editor.focus();
            return null;
          }
          docName = result;
          fs.saveDoc(docName, editor.value);
          dirty = false;
          updateTitle();
          editor.focus();
          return docName;
        });
      }

      function save() {
        if (!docName) return saveAsDialog();
        fs.saveDoc(docName, editor.value);
        dirty = false;
        updateTitle();
        return docName;
      }

      function openDialog() {
        const box = el('div', { class: 'notepad-open' });
        box.innerHTML =
          '<div>桌面上的文本文档:</div>' +
          '<div class="notepad-open-list" role="listbox" aria-label="文本文档列表"></div>' +
          '<div class="notepad-dialog-row">' +
            '<label for="notepad-open-name">文件名(&amp;N):</label>' +
            '<input id="notepad-open-name" class="w95-input notepad-open-name" type="text" autocomplete="off" spellcheck="false">' +
          '</div>';
        const list = box.querySelector('.notepad-open-list');
        const input = box.querySelector('#notepad-open-name');
        const docs = fs.listDocs();
        if (!docs.length) {
          list.appendChild(el('div', { class: 'notepad-open-empty', text: '（桌面上没有文本文档）' }));
        } else {
          docs.forEach(function (d) {
            const row = el('div', { class: 'notepad-open-item', role: 'option', dataset: { name: d.name } });
            row.appendChild(W.iconEl('file-text', 16));
            row.appendChild(el('span', { text: d.name }));
            row.addEventListener('click', function () {
              Array.prototype.forEach.call(list.querySelectorAll('.notepad-open-item'), function (n) {
                n.classList.toggle('selected', n === row);
              });
              input.value = d.name;
            });
            row.addEventListener('dblclick', function () {
              input.value = d.name;
              const btns = box.closest('.window') ? box.closest('.window').querySelectorAll('.dialog-buttons .w95-btn') : [];
              if (btns.length) btns[0].click();
            });
            list.appendChild(row);
          });
        }
        return dialog({
          title: '打开',
          width: 420,
          content: box,
          buttons: [
            { label: '打开(&O)', value: 'open', default: true },
            { label: '取消', value: null },
          ],
          onOpen: function () {
            window.setTimeout(function () {
              input.focus();
              const first = list.querySelector('.notepad-open-item');
              if (first) first.click();
            }, 0);
          },
          getValue: function () {
            return input.value.trim();
          },
        }).then(function (result) {
          if (!result) {
            editor.focus();
            return false;
          }
          const doc = fs.getDoc(result);
          if (!doc) {
            dialog({
              title: '记事本',
              icon: 'error',
              message: '找不到文件“' + result + '”。请确定文件名和路径是否正确。',
              buttons: [{ label: '确定', value: 'ok', default: true }],
            });
            return false;
          }
          loadDoc(doc.name, doc.content);
          editor.focus();
          return true;
        });
      }

      function toggleWordWrap(force) {
        wordWrap = typeof force === 'boolean' ? force : !wordWrap;
        editor.wrap = wordWrap ? 'soft' : 'off';
        editor.classList.toggle('wrap', wordWrap);
        return wordWrap;
      }

      const menubar = W.buildMenuBar([
        {
          label: '文件(&F)',
          items: [
            { label: '新建(&N)', accel: 'Ctrl+N', action: function () { newDoc(); } },
            { label: '打开(&O)…', accel: 'Ctrl+O', action: function () { openDialog(); } },
            { label: '保存(&S)', accel: 'Ctrl+S', action: function () { save(); } },
            { label: '另存为(&A)…', action: function () { saveAsDialog(); } },
            { separator: true },
            { label: '退出(&X)', action: function () { win.close(); } },
          ],
        },
        {
          label: '编辑(&E)',
          items: [
            { label: '撤消(&U)', accel: 'Ctrl+Z', action: function () { undoEdit(); } },
            { separator: true },
            { label: '剪切(&T)', accel: 'Ctrl+X', action: function () { cutSelection(); } },
            { label: '复制(&C)', accel: 'Ctrl+C', action: function () { copySelection(); } },
            { label: '粘贴(&P)', accel: 'Ctrl+V', action: function () { pasteText(); } },
            { label: '删除(&L)', accel: 'Del', action: function () { deleteSelectionOrNext(); } },
            { separator: true },
            { label: '全选(&A)', accel: 'Ctrl+A', action: function () { editor.focus(); editor.select(); } },
            { label: '时间/日期(&D)', accel: 'F5', action: function () { editor.focus(); insertDateTime(); } },
          ],
        },
        {
          label: '格式(&O)',
          items: function () {
            return [
              { label: '自动换行(&W)', checked: wordWrap, action: function () { toggleWordWrap(); } },
            ];
          },
        },
        {
          label: '帮助(&H)',
          items: [
            {
              label: '关于记事本(&A)',
              action: function () {
                const box = el('div', { class: 'notepad-about' });
                const ic = el('div', { class: 'notepad-about-icon' });
                ic.appendChild(W.iconEl('notepad', 32));
                box.appendChild(ic);
                box.appendChild(el('div', {
                  html: '<b>Microsoft 记事本</b><br>版本 4.00.950<br>版权所有 (C) 1981-1995 Microsoft Corp.<br>' +
                    '<span style="color:#404040">用于编辑纯文本文件的简单文本编辑器。</span>',
                }));
                dialog({
                  title: '关于记事本',
                  width: 360,
                  content: box,
                  buttons: [{ label: '确定', value: 'ok', default: true }],
                });
              },
            },
          ],
        },
      ]);
      root.insertBefore(menubar, editor);

      editor.addEventListener('input', function () { dirty = true; });

      win.el.addEventListener('keydown', function (e) {
        if (e.isComposing) return;
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && !e.altKey) {
          const k = e.key.toLowerCase();
          if (k === 's') { e.preventDefault(); save(); }
          else if (k === 'n') { e.preventDefault(); newDoc(); }
          else if (k === 'o') { e.preventDefault(); openDialog(); }
        } else if (e.key === 'F5') {
          e.preventDefault();
          insertDateTime();
        }
      });

      win.onFocus = function () {
        if (document.activeElement && win.el.contains(document.activeElement) &&
            document.activeElement !== win.el) return;
        window.setTimeout(function () {
          if (!win.isClosed && win.isActive() && (!document.activeElement || !win.el.contains(document.activeElement))) {
            editor.focus();
          }
        }, 0);
      };

      /* 初始内容 */
      if (docName) {
        const rec = fs.getDoc(docName);
        if (rec) loadDoc(rec.name, rec.content);
        else loadDoc(docName, params.content != null ? String(params.content) : '');
      } else {
        if (params.content != null) editor.value = String(params.content);
        updateTitle();
      }
      win.onClose = function () { /* 所有修改在保存时已写入 fs */ };
      window.setTimeout(function () {
        if (!win.isClosed) editor.focus();
      }, 0);

      return {
        win: win,
        editor: editor,
        getText: function () { return editor.value; },
        setText: function (t) { editor.value = String(t == null ? '' : t); dirty = true; },
        getDocName: function () { return docName; },
        isDirty: function () { return dirty; },
        isWordWrap: function () { return wordWrap; },
        toggleWordWrap: toggleWordWrap,
        newDoc: newDoc,
        loadDoc: loadDoc,
        save: save,
        saveAs: saveAsDialog,
        open: openDialog,
        insertDateTime: insertDateTime,
      };
    },
  });
})();