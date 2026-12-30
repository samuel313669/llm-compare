(function () {
  window.Win95 = window.Win95 || {};

  const PREF_WORD_WRAP = 'notepad_wordwrap';
  const OPEN_FILTER_EXTS = ['.txt', '.bat', '.ini', '.log', '.md'];

  function formatLocalDateTime(date) {
    const d = date || new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return (
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
      `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    );
  }

  function launchNotepad(params) {
    const opts = params || {};
    const vfs = window.Win95.vfs;
    const wm = window.Win95.wm;
    const dialog = window.Win95.dialog;
    const prefs = window.Win95.prefs;
    const ui = window.Win95.ui;

    let currentPath = null;
    let savedContent = '';
    let isDirty = false;
    let wordWrap = Boolean(prefs.get(PREF_WORD_WRAP, true));

    const root = document.createElement('div');
    root.className = 'np-root';

    const editorWrap = document.createElement('div');
    editorWrap.className = 'np-editor-wrap';

    const textarea = document.createElement('textarea');
    textarea.className = 'np-textarea';
    textarea.setAttribute('data-np-editor', '');
    textarea.setAttribute('spellcheck', 'false');
    textarea.setAttribute('autocomplete', 'off');
    textarea.setAttribute('autocorrect', 'off');
    textarea.setAttribute('autocapitalize', 'off');
    textarea.setAttribute('aria-label', '记事本编辑区');
    editorWrap.appendChild(textarea);

    const statusBar = document.createElement('div');
    statusBar.className = 'win95-statusbar np-statusbar';

    const statusMsgEl = document.createElement('div');
    statusMsgEl.className = 'win95-status-pane np-status-msg';
    statusMsgEl.setAttribute('data-np-status', '');
    statusMsgEl.textContent = '就绪';

    const posEl = document.createElement('div');
    posEl.className = 'win95-status-pane np-status-pos';
    posEl.setAttribute('data-np-pos', '');
    posEl.textContent = '第 1 行，第 1 列';

    const wrapEl = document.createElement('div');
    wrapEl.className = 'win95-status-pane np-status-wrap';
    wrapEl.setAttribute('data-np-wrap', '');
    wrapEl.title = '点击切换自动换行';

    const charsEl = document.createElement('div');
    charsEl.className = 'win95-status-pane np-status-chars';
    charsEl.setAttribute('data-np-chars', '');
    charsEl.textContent = '0 字';

    statusBar.appendChild(statusMsgEl);
    statusBar.appendChild(posEl);
    statusBar.appendChild(wrapEl);
    statusBar.appendChild(charsEl);

    let win = null;

    function getDisplayName() {
      return currentPath ? vfs.baseNameOf(currentPath) : '无标题';
    }

    function updateTitle() {
      if (!win) return;
      const prefix = isDirty ? '*' : '';
      win.setTitle(`${prefix}${getDisplayName()} - 记事本`);
    }

    function setStatus(text) {
      const msg = String(text || '就绪');
      statusMsgEl.textContent = msg;
      statusMsgEl.title = msg;
    }

    function updateCursorPos() {
      const pos = typeof textarea.selectionStart === 'number' ? textarea.selectionStart : 0;
      const before = textarea.value.slice(0, pos);
      const lines = before.split('\n');
      const line = lines.length;
      const col = lines[lines.length - 1].length + 1;
      posEl.textContent = `第 ${line} 行，第 ${col} 列`;
    }

    function updateCharCount() {
      charsEl.textContent = `${textarea.value.length} 字`;
    }

    function applyWordWrap() {
      if (wordWrap) {
        textarea.setAttribute('wrap', 'soft');
        textarea.classList.add('np-wrap-on');
        textarea.classList.remove('np-wrap-off');
        wrapEl.textContent = '自动换行: 开';
      } else {
        textarea.setAttribute('wrap', 'off');
        textarea.classList.add('np-wrap-off');
        textarea.classList.remove('np-wrap-on');
        wrapEl.textContent = '自动换行: 关';
      }
    }

    function toggleWordWrap() {
      wordWrap = !wordWrap;
      prefs.set(PREF_WORD_WRAP, wordWrap);
      applyWordWrap();
      setStatus(wordWrap ? '已开启自动换行' : '已关闭自动换行');
      textarea.focus();
    }

    function handleContentChanged() {
      const nextDirty = textarea.value !== savedContent;
      if (nextDirty !== isDirty) {
        isDirty = nextDirty;
        updateTitle();
      }
      updateCharCount();
      updateCursorPos();
    }

    function loadFile(filePath) {
      const st = vfs.stat(filePath);
      if (!st || st.type !== 'file') {
        setStatus('打开文件失败');
        dialog.alert({
          title: '记事本',
          message: `找不到或无法读取文件：${filePath}`,
          icon: 'warning'
        });
        return false;
      }
      const content = vfs.readFile(st.path);
      currentPath = st.path;
      textarea.value = content == null ? '' : content;
      savedContent = textarea.value;
      isDirty = false;
      textarea.scrollTop = 0;
      textarea.scrollLeft = 0;
      textarea.setSelectionRange(0, 0);
      updateTitle();
      updateCharCount();
      updateCursorPos();
      setStatus(`已打开 ${currentPath}`);
      return true;
    }

    async function doNew() {
      if (isDirty) {
        const ok = await dialog.confirm({
          title: '记事本',
          message: '当前文档包含未保存的更改，是否放弃更改并新建空白文档？',
          icon: 'warning',
          okText: '是(Y)',
          cancelText: '否(N)'
        });
        if (!ok) {
          textarea.focus();
          return;
        }
      }
      currentPath = null;
      textarea.value = '';
      savedContent = '';
      isDirty = false;
      textarea.scrollTop = 0;
      textarea.scrollLeft = 0;
      textarea.setSelectionRange(0, 0);
      updateTitle();
      updateCharCount();
      updateCursorPos();
      setStatus('就绪');
      textarea.focus();
    }

    async function doOpen() {
      const pickedPath = await dialog.filePicker({
        mode: 'open',
        title: '打开',
        initialDir: 'C:\\Desktop',
        filterExt: OPEN_FILTER_EXTS
      });
      if (!pickedPath) {
        textarea.focus();
        return;
      }
      if (loadFile(pickedPath)) {
        textarea.focus();
      }
    }

    async function doSaveAs() {
      const currentName = currentPath ? vfs.baseNameOf(currentPath) : '';
      const pickedPath = await dialog.filePicker({
        mode: 'save',
        title: '另存为',
        initialDir: 'C:\\Desktop',
        defaultFileName: currentName || '新建文档.txt',
        defaultExt: '.txt'
      });
      if (!pickedPath) {
        textarea.focus();
        return false;
      }
      const existing = vfs.stat(pickedPath);
      if (existing && existing.type === 'dir') {
        await dialog.alert({
          title: '另存为',
          message: `“${pickedPath}”是一个文件夹，请输入有效的文件名。`,
          icon: 'warning'
        });
        textarea.focus();
        return false;
      }
      const saved = vfs.writeFile(pickedPath, textarea.value);
      if (!saved) {
        await dialog.alert({
          title: '保存失败',
          message: `无法将文件保存到：${pickedPath}`,
          icon: 'warning'
        });
        textarea.focus();
        return false;
      }
      currentPath = saved.path;
      savedContent = textarea.value;
      isDirty = false;
      updateTitle();
      setStatus(`已保存到 ${currentPath}`);
      textarea.focus();
      return true;
    }

    async function doSave() {
      if (currentPath) {
        const saved = vfs.writeFile(currentPath, textarea.value);
        if (!saved) {
          await dialog.alert({
            title: '保存失败',
            message: `无法将文件保存到：${currentPath}`,
            icon: 'warning'
          });
          textarea.focus();
          return false;
        }
        currentPath = saved.path;
        savedContent = textarea.value;
        isDirty = false;
        updateTitle();
        setStatus(`已保存到 ${currentPath}`);
        textarea.focus();
        return true;
      }
      return doSaveAs();
    }

    function doSelectAll() {
      textarea.focus();
      textarea.select();
      updateCursorPos();
      setStatus('已全选');
    }

    function doClear() {
      textarea.value = '';
      textarea.focus();
      textarea.setSelectionRange(0, 0);
      handleContentChanged();
      setStatus('已清空内容');
    }

    function insertDateTime() {
      const stamp = formatLocalDateTime(new Date());
      const start = typeof textarea.selectionStart === 'number'
        ? textarea.selectionStart
        : textarea.value.length;
      const end = typeof textarea.selectionEnd === 'number'
        ? textarea.selectionEnd
        : start;
      const before = textarea.value.slice(0, start);
      const after = textarea.value.slice(end);
      textarea.value = before + stamp + after;
      const nextPos = start + stamp.length;
      textarea.focus();
      textarea.setSelectionRange(nextPos, nextPos);
      handleContentChanged();
      setStatus('已插入时间/日期');
    }

    function showAbout() {
      dialog.about({
        title: '关于记事本',
        appName: '记事本 (Notepad)',
        icon: 'notepad',
        lines: [
          'Microsoft Windows 95 记事本',
          '版本 4.00.950',
          '支持虚拟磁盘文件读写、自动换行与快捷键编辑。'
        ]
      });
    }

    const menuBar = ui.createMenuBar([
      {
        id: 'np-file',
        label: '文件(F)',
        items: () => [
          { label: '新建(N)', actionId: 'np-new', shortcut: 'Ctrl+N', onClick: () => doNew() },
          { label: '打开(O)...', actionId: 'np-open', shortcut: 'Ctrl+O', onClick: () => doOpen() },
          { label: '保存(S)', actionId: 'np-save', shortcut: 'Ctrl+S', onClick: () => doSave() },
          { label: '另存为(A)...', actionId: 'np-save-as', onClick: () => doSaveAs() },
          { separator: true },
          { label: '退出(X)', actionId: 'np-exit', onClick: () => { if (win) win.close(); } }
        ]
      },
      {
        id: 'np-edit',
        label: '编辑(E)',
        items: () => [
          { label: '全选(A)', actionId: 'np-select-all', shortcut: 'Ctrl+A', onClick: () => doSelectAll() },
          { label: '清空内容', actionId: 'np-clear', onClick: () => doClear() },
          { separator: true },
          { label: '时间/日期(D)', actionId: 'np-datetime', shortcut: 'F5', onClick: () => insertDateTime() }
        ]
      },
      {
        id: 'np-format',
        label: '格式(O)',
        items: () => [
          {
            label: '自动换行(W)',
            actionId: 'np-wordwrap',
            checked: wordWrap,
            onClick: () => toggleWordWrap()
          }
        ]
      },
      {
        id: 'np-help',
        label: '帮助(H)',
        items: () => [
          { label: '关于记事本(A)', actionId: 'np-about', onClick: () => showAbout() }
        ]
      }
    ]);

    root.appendChild(menuBar);
    root.appendChild(editorWrap);
    root.appendChild(statusBar);

    applyWordWrap();

    textarea.addEventListener('input', handleContentChanged);
    textarea.addEventListener('click', updateCursorPos);
    textarea.addEventListener('keyup', updateCursorPos);
    textarea.addEventListener('mouseup', updateCursorPos);
    textarea.addEventListener('select', updateCursorPos);
    textarea.addEventListener('focus', updateCursorPos);

    function handleShortcutKeyDown(e) {
      if (e.currentTarget === root && e.target === textarea) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey) {
        const key = String(e.key || '').toLowerCase();
        if (key === 's') {
          e.preventDefault();
          e.stopPropagation();
          if (e.shiftKey) {
            doSaveAs();
          } else {
            doSave();
          }
          return;
        }
        if (key === 'o') {
          e.preventDefault();
          e.stopPropagation();
          doOpen();
          return;
        }
        if (key === 'n') {
          e.preventDefault();
          e.stopPropagation();
          doNew();
          return;
        }
      }
      if (e.key === 'F5' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        insertDateTime();
        return;
      }
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === 'PageUp' ||
        e.key === 'PageDown'
      ) {
        setTimeout(updateCursorPos, 0);
      }
    }

    textarea.addEventListener('keydown', handleShortcutKeyDown);
    root.addEventListener('keydown', handleShortcutKeyDown);
    wrapEl.addEventListener('click', toggleWordWrap);

    win = wm.open({
      appId: 'notepad',
      title: '无标题 - 记事本',
      icon: 'notepad',
      width: 520,
      height: 380,
      minWidth: 300,
      minHeight: 220,
      resizable: true,
      maximizable: true,
      contentEl: root,
      onClose() {
        if (menuBar && typeof menuBar._cleanup === 'function') {
          menuBar._cleanup();
        }
      }
    });

    if (opts.filePath) {
      const ok = loadFile(opts.filePath);
      if (ok) {
        setTimeout(() => textarea.focus(), 0);
      }
    } else {
      updateTitle();
      updateCharCount();
      updateCursorPos();
      setStatus('就绪');
      setTimeout(() => textarea.focus(), 0);
    }

    return win;
  }

  window.Win95.registerApp({
    id: 'notepad',
    name: '记事本',
    icon: 'notepad',
    launch: launchNotepad
  });
})();
