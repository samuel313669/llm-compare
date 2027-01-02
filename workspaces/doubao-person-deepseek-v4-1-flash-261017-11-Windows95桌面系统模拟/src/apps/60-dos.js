/* ============================================================
   App: MS-DOS 命令提示符 (dos / Command Prompt)
   - 复古黑底等宽命令行
   - 命令：HELP / DIR / VER / DATE / TIME / CLS / COLOR / CD / TYPE
           ECHO / SET / MEM / VOL / EXIT
   - 虚拟目录树（C:\、WINDOWS、SYSTEM、DESKTOP 等），桌面文档可在
     C:\WINDOWS\DESKTOP 中用 DIR / TYPE 访问
   - 命令历史（↑ / ↓）、DATE 可修改系统虚拟时钟
   ============================================================ */
(function () {
  'use strict';
  const W = window.Win95;
  const { registerApp, addStyles, el, fs } = W;

  addStyles('dos', `
    .dos-root {
      --dos-bg: #000000;
      --dos-fg: #c0c0c0;
      flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column;
      background: var(--dos-bg); color: var(--dos-fg);
    }
    .dos-screen {
      flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
      padding: 5px 8px 6px;
      font-family: "Fixedsys", "Courier New", "SimSun", "宋体", monospace;
      font-size: 14px; line-height: 1.38;
      white-space: pre-wrap; word-break: break-word;
      background: var(--dos-bg); color: var(--dos-fg);
      cursor: text; outline: none;
      -webkit-user-select: text; user-select: text;
    }
    .dos-output { min-height: 0; }
    .dos-line { min-height: 1.38em; white-space: pre-wrap; word-break: break-word; }
    .dos-inputline { display: flex; align-items: baseline; white-space: pre-wrap; }
    .dos-prompt { flex: none; white-space: pre; }
    .dos-input {
      flex: 1 1 auto; min-width: 14px; width: 100%;
      margin: 0; padding: 0; border: 0; border-radius: 0; outline: none;
      background: transparent; color: inherit;
      font-family: inherit; font-size: inherit; line-height: inherit;
      caret-color: var(--dos-fg);
      -webkit-user-select: text; user-select: text;
    }
  `);

  const COLOR_MAP = {
    '0': '#000000', '1': '#000080', '2': '#008000', '3': '#008080',
    '4': '#800000', '5': '#800080', '6': '#808000', '7': '#c0c0c0',
    '8': '#808080', '9': '#0000ff', 'a': '#00ff00', 'b': '#00ffff',
    'c': '#ff0000', 'd': '#ff00ff', 'e': '#ffff00', 'f': '#ffffff',
  };

  const AUTOEXEC = '@ECHO OFF\r\nPROMPT $p$g\r\nSET TEMP=C:\\WINDOWS\\TEMP\r\nSET BLASTER=A220 I5 D1 T4\r\nPATH C:\\WINDOWS;C:\\WINDOWS\\COMMAND\r\nLH C:\\WINDOWS\\COMMAND.COM /P /E:2048\r\n';
  const CONFIGSYS = 'DEVICE=C:\\WINDOWS\\HIMEM.SYS\r\nDEVICE=C:\\WINDOWS\\EMM386.EXE NOEMS\r\nDOS=HIGH,UMB\r\nFILES=40\r\nBUFFERS=20\r\nSTACKS=9,256\r\n';

  const FS_TREE = {
    'C:\\': {
      dirs: ['WINDOWS', 'PROGRAM FILES', 'MY DOCUMENTS'],
      files: [
        { name: 'AUTOEXEC.BAT', size: 142, date: '12-19-96', time: ' 9:00a', content: AUTOEXEC },
        { name: 'CONFIG.SYS', size: 108, date: '12-19-96', time: ' 9:00a', content: CONFIGSYS },
        { name: 'COMMAND.COM', size: 93880, date: '07-11-95', time: ' 9:50a', content: null },
      ],
    },
    'C:\\WINDOWS': {
      dirs: ['SYSTEM', 'DESKTOP', 'TEMP'],
      files: [
        { name: 'NOTEPAD.EXE', size: 34304, date: '07-11-95', time: ' 9:50a', content: null },
        { name: 'CALC.EXE', size: 30720, date: '07-11-95', time: ' 9:50a', content: null },
        { name: 'MSPAINT.EXE', size: 134912, date: '07-11-95', time: ' 9:50a', content: null },
        { name: 'WINMINE.EXE', size: 27648, date: '07-11-95', time: ' 9:50a', content: null },
        { name: 'WIN.COM', size: 24576, date: '07-11-95', time: ' 9:50a', content: null },
        { name: 'COMMAND.COM', size: 93880, date: '07-11-95', time: ' 9:50a', content: null },
      ],
    },
    'C:\\WINDOWS\\SYSTEM': {
      dirs: [],
      files: [
        { name: 'SYSTEM.DAT', size: 327680, date: '12-19-96', time: ' 9:00a', content: null },
        { name: 'USER.DAT', size: 65536, date: '12-19-96', time: ' 9:00a', content: null },
        { name: 'HIMEM.SYS', size: 33750, date: '07-11-95', time: ' 9:50a', content: null },
      ],
    },
    'C:\\WINDOWS\\TEMP': { dirs: [], files: [] },
    'C:\\WINDOWS\\DESKTOP': { dirs: [], files: [] },
    'C:\\PROGRAM FILES': {
      dirs: ['ACCESSORIES', 'GAMES'],
      files: [],
    },
    'C:\\PROGRAM FILES\\ACCESSORIES': {
      dirs: [],
      files: [
        { name: 'NOTEPAD.EXE', size: 34304, date: '07-11-95', time: ' 9:50a', content: null },
        { name: 'CALC.EXE', size: 30720, date: '07-11-95', time: ' 9:50a', content: null },
        { name: 'MSPAINT.EXE', size: 134912, date: '07-11-95', time: ' 9:50a', content: null },
      ],
    },
    'C:\\PROGRAM FILES\\GAMES': {
      dirs: [],
      files: [{ name: 'WINMINE.EXE', size: 27648, date: '07-11-95', time: ' 9:50a', content: null }],
    },
    'C:\\MY DOCUMENTS': { dirs: [], files: [] },
  };

  const ENV_VARS = [
    'COMSPEC=C:\\WINDOWS\\COMMAND.COM',
    'PATH=C:\\WINDOWS;C:\\WINDOWS\\COMMAND',
    'PROMPT=$p$g',
    'TEMP=C:\\WINDOWS\\TEMP',
    'winbootdir=C:\\WINDOWS',
    'BLASTER=A220 I5 D1 T4',
  ];

  const HELP_TEXT = [
    'For more information on a specific command, type HELP command-name.',
    'CD       显示或更改当前目录的名称。',
    'CLS      清除屏幕。',
    'COLOR    设置控制台默认的背景色与前景色（如 COLOR 0A）。',
    'DATE     显示或设置日期。',
    'DIR      显示目录中的文件和子目录列表。',
    'ECHO     显示消息。',
    'EXIT     退出 MS-DOS 命令提示符。',
    'MEM      显示内存使用情况。',
    'SET      显示环境变量。',
    'TIME     显示系统时间。',
    'TYPE     显示文本文件的内容。',
    'VER      显示 Windows 版本。',
    'VOL      显示磁盘卷标和序列号。',
  ];

  function commaNum(n) {
    return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function padLeft(s, width) {
    s = String(s);
    while (s.length < width) s = ' ' + s;
    return s;
  }

  function padRight(s, width) {
    s = String(s);
    while (s.length < width) s += ' ';
    return s;
  }

  function formatDosDateTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const yy = String(d.getFullYear() % 100).padStart(2, '0');
    let h = d.getHours();
    const ap = h >= 12 ? 'p' : 'a';
    h = h % 12;
    if (h === 0) h = 12;
    const m = String(d.getMinutes()).padStart(2, '0');
    return { date: mm + '-' + dd + '-' + yy, time: padLeft(h + ':' + m + ap, 8) };
  }

  function resolvePath(cwd, raw) {
    let arg = String(raw || '').trim().replace(/^["']|["']$/g, '').replace(/\//g, '\\');
    if (!arg) return cwd;
    let combined;
    if (/^[a-zA-Z]:/.test(arg)) {
      const rest = arg.slice(2).replace(/^\\+/, '');
      combined = 'C:\\' + rest;
    } else if (arg.charAt(0) === '\\') {
      combined = 'C:\\' + arg.replace(/^\\+/, '');
    } else {
      combined = cwd === 'C:\\' ? 'C:\\' + arg : cwd + '\\' + arg;
    }
    const parts = combined.split('\\');
    const drive = (parts.shift() || 'C:').toUpperCase();
    const stack = [];
    parts.forEach(function (p) {
      if (!p || p === '.') return;
      if (p === '..') { stack.pop(); return; }
      stack.push(p.toUpperCase());
    });
    return drive + '\\' + stack.join('\\');
  }

  function parentDir(p) {
    if (!p || p === 'C:\\') return null;
    const idx = p.lastIndexOf('\\');
    if (idx <= 2) return 'C:\\';
    return p.slice(0, idx);
  }

  function isDir(path) {
    return Object.prototype.hasOwnProperty.call(FS_TREE, path);
  }

  function getListing(path) {
    const base = FS_TREE[path] || { dirs: [], files: [] };
    const dirs = base.dirs.slice();
    const files = base.files.slice();
    if (path === 'C:\\WINDOWS\\DESKTOP') {
      fs.listDocs().forEach(function (d) {
        const dt = formatDosDateTime(d.updated);
        files.push({
          name: d.name,
          size: d.content.length,
          date: dt.date,
          time: dt.time,
          content: d.content,
          isDoc: true,
        });
      });
    }
    return { dirs: dirs, files: files };
  }

  function findFile(path, rawName) {
    const resolved = resolvePath(path, rawName);
    const idx = resolved.lastIndexOf('\\');
    const dir = idx <= 2 ? 'C:\\' : resolved.slice(0, idx);
    const name = resolved.slice(idx + 1);
    if (!isDir(dir)) return { error: 'File not found' };
    const listing = getListing(dir);
    const lower = name.toLowerCase();
    const found = listing.files.find(function (f) { return f.name.toLowerCase() === lower; });
    if (!found) return { error: 'File not found' };
    return { file: found, dir: dir };
  }

  function buildDirOutput(path) {
    const listing = getListing(path);
    const lines = [];
    lines.push(' Volume in drive C is WIN95');
    lines.push(' Volume Serial Number is 1E4F-95A2');
    lines.push('');
    lines.push(' Directory of ' + path);
    lines.push('');
    listing.dirs.forEach(function (name) {
      lines.push(padRight(name, 17) + padLeft('<DIR>', 12) + '  12-19-96   9:00a');
    });
    listing.files.forEach(function (f) {
      lines.push(padRight(f.name, 17) + padLeft(commaNum(f.size), 12) + '  ' + f.date + '   ' + f.time);
    });
    if (!listing.dirs.length && !listing.files.length) {
      lines.push('（此目录为空）');
    }
    lines.push('');
    const totalBytes = listing.files.reduce(function (s, f) { return s + (Number(f.size) || 0); }, 0);
    lines.push(padLeft(commaNum(listing.files.length) + ' file(s)', 25) + padLeft(commaNum(totalBytes) + ' bytes', 17));
    lines.push(padLeft(commaNum(listing.dirs.length) + ' dir(s)', 25) + padLeft('142,336,000 bytes free', 25));
    return lines.join('\n');
  }

  registerApp({
    id: 'dos',
    name: 'MS-DOS 命令提示符',
    icon: 'dos',
    width: 660,
    height: 420,
    minWidth: 360,
    minHeight: 220,
    singleton: true,
    create: function (win) {
      let cwd = 'C:\\';
      let colorAttr = '07';
      let history = [];
      let histIndex = 0;
      let pendingDate = false;
      let pendingTime = false;
      let exitRequested = false;

      const root = el('div', { class: 'app-root dos-root' });
      const screen = el('div', { class: 'dos-screen', tabindex: '-1' });
      const output = el('div', { class: 'dos-output', 'aria-live': 'polite' });
      const inputLine = el('div', { class: 'dos-inputline' });
      const promptEl = el('span', { class: 'dos-prompt' });
      const input = el('input', {
        class: 'dos-input',
        type: 'text',
        autocomplete: 'off',
        spellcheck: 'false',
        'aria-label': '命令输入',
      });
      inputLine.appendChild(promptEl);
      inputLine.appendChild(input);
      screen.appendChild(output);
      screen.appendChild(inputLine);
      root.appendChild(screen);
      win.body.appendChild(root);

      /* ---------- 输出与提示符 ---------- */
      function appendLine(text) {
        const div = document.createElement('div');
        div.className = 'dos-line';
        div.textContent = text;
        output.appendChild(div);
      }

      function printText(text) {
        const s = String(text == null ? '' : text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        s.split('\n').forEach(function (line) { appendLine(line); });
      }

      function scrollBottom() {
        screen.scrollTop = screen.scrollHeight;
      }

      function promptText() {
        if (pendingDate) return 'Enter new date (mm-dd-yy): ';
        if (pendingTime) return 'Enter new time: ';
        if (cwd === 'C:\\') return 'C:\\>';
        return cwd + '>';
      }

      function updatePrompt() {
        promptEl.textContent = promptText();
      }

      function applyColor(attr) {
        const bg = COLOR_MAP[attr.charAt(0)];
        const fg = COLOR_MAP[attr.charAt(1)];
        if (!bg || !fg) return false;
        colorAttr = attr.toLowerCase();
        root.style.setProperty('--dos-bg', bg);
        root.style.setProperty('--dos-fg', fg);
        return true;
      }

      function parseDateInput(raw) {
        const m = /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2}|\d{4})$/.exec(String(raw || '').trim());
        if (!m) return null;
        const month = Number(m[1]);
        const day = Number(m[2]);
        let year = Number(m[3]);
        if (m[3].length === 2) year += year >= 80 ? 1900 : 2000;
        if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1980 || year > 2099) return null;
        const test = new Date(year, month - 1, day);
        if (test.getFullYear() !== year || test.getMonth() !== month - 1 || test.getDate() !== day) return null;
        return { year: year, month: month, day: day };
      }

      function parseTimeInput(raw) {
        const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(String(raw || '').trim());
        if (!m) return null;
        const hh = Number(m[1]);
        const mm = Number(m[2]);
        const ss = m[3] !== undefined ? Number(m[3]) : 0;
        if (hh > 23 || mm > 59 || ss > 59) return null;
        return { hh: hh, mm: mm, ss: ss };
      }

      /* ---------- 命令实现 ---------- */
      function exec(rawInput) {
        const raw = String(rawInput == null ? '' : rawInput);
        const trimmed = raw.trim();

        /* 等待日期 / 时间输入 */
        if (pendingDate) {
          pendingDate = false;
          if (!trimmed) {
            updatePrompt();
            return null;
          }
          const parsed = parseDateInput(trimmed);
          if (!parsed) {
            pendingDate = true;
            updatePrompt();
            return 'Invalid date';
          }
          W.clock.setDateParts(parsed.year, parsed.month, parsed.day);
          updatePrompt();
          return null;
        }
        if (pendingTime) {
          pendingTime = false;
          if (!trimmed) {
            updatePrompt();
            return null;
          }
          const parsed = parseTimeInput(trimmed);
          if (!parsed) {
            pendingTime = true;
            updatePrompt();
            return 'Invalid time';
          }
          /* 仅支持整点分钟设置：基于当前日期调整时钟偏移 */
          const now = W.clock.now();
          const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), parsed.hh, parsed.mm, parsed.ss, 0);
          W.clock.offsetMs = target.getTime() - Date.now();
          updatePrompt();
          return null;
        }

        if (!trimmed) return null;
        const spaceIdx = trimmed.search(/\s/);
        let cmd = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)).toLowerCase();
        if (/^echo\./i.test(trimmed)) cmd = 'echo';
        const rest = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx).trim();
        const args = rest ? rest.split(/\s+/) : [];

        switch (cmd) {
          case 'help':
          case '/?': {
            return HELP_TEXT.join('\n');
          }
          case 'ver': {
            return 'Windows 95. [Version 4.00.950]';
          }
          case 'cls': {
            output.innerHTML = '';
            return null;
          }
          case 'vol': {
            return ' Volume in drive C is WIN95\n Volume Serial Number is 1E4F-95A2';
          }
          case 'dir': {
            let target = cwd;
            if (args.length) {
              const p = resolvePath(cwd, args.join(' '));
              if (!isDir(p)) return 'Invalid directory';
              target = p;
            }
            return buildDirOutput(target);
          }
          case 'cd':
          case 'chdir': {
            if (!rest) return cwd;
            let p = resolvePath(cwd, rest);
            if (p === 'C:\\' && rest === '..') p = 'C:\\';
            if (!isDir(p)) return 'Invalid directory';
            cwd = p;
            updatePrompt();
            return null;
          }
          case 'type': {
            if (!rest) return 'Required parameter missing';
            const found = findFile(cwd, rest);
            if (found.error) return found.error;
            const f = found.file;
            if (f.content === null || f.content === undefined) {
              return '该文件是二进制文件，无法在文本模式下显示。';
            }
            return String(f.content).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          }
          case 'echo': {
            if (/^echo\./i.test(trimmed)) return trimmed.slice(5).replace(/^\s+/, '');
            if (spaceIdx === -1) return 'ECHO is on.';
            if (rest.toLowerCase() === 'off' || rest.toLowerCase() === 'on') return null;
            return rest;
          }
          case 'date': {
            const now = W.clock.now();
            const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            const line = 'Current date is ' + days[now.getDay()] + ' ' +
              String(now.getMonth() + 1).padStart(2, '0') + '-' +
              String(now.getDate()).padStart(2, '0') + '-' + now.getFullYear();
            if (args.length && args[0].toLowerCase() === '/t') return line;
            pendingDate = true;
            updatePrompt();
            return line;
          }
          case 'time': {
            const now = W.clock.now();
            const line = 'Current time is ' +
              String(now.getHours()).padStart(2, '0') + ':' +
              String(now.getMinutes()).padStart(2, '0') + ':' +
              String(now.getSeconds()).padStart(2, '0');
            if (args.length && args[0].toLowerCase() === '/t') return line;
            pendingTime = true;
            updatePrompt();
            return line;
          }
          case 'color': {
            if (!args.length) return 'Current color: ' + colorAttr.toUpperCase();
            const attr = args[0].toLowerCase();
            if (!/^[0-9a-f]{2}$/.test(attr)) {
              return 'Invalid color: 请使用两位十六进制颜色码，例如 COLOR 0A。';
            }
            const old = colorAttr;
            if (!applyColor(attr)) {
              colorAttr = old;
              return 'Invalid color: 请使用两位十六进制颜色码，例如 COLOR 0A。';
            }
            return null;
          }
          case 'set': {
            return ENV_VARS.join('\n');
          }
          case 'mem': {
            return [
              'Memory Type        Total       Used       Free',
              '----------------  --------    --------    --------',
              'Conventional         640K        103K        537K',
              'Upper                155K        155K          0K',
              'Extended (XMS)    64,896K      2,048K     62,848K',
              '----------------  --------    --------    --------',
              'Total memory      65,691K      2,306K     63,385K',
              '',
              'Largest executable program size        537K (549,632 bytes)',
            ].join('\n');
          }
          case 'exit': {
            exitRequested = true;
            window.setTimeout(function () { if (!win.isClosed) win.close(); }, 0);
            return null;
          }
          default: {
            return "'" + (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)) +
              "' 不是内部或外部命令，也不是可运行的程序或批处理文件。";
          }
        }
      }

      /* ---------- 交互 ---------- */
      function submit() {
        const raw = input.value;
        input.value = '';
        const echoedPrompt = promptText();
        appendLine(echoedPrompt + raw);
        if (raw.trim()) {
          history.push(raw);
          histIndex = history.length;
        }
        const result = exec(raw);
        /* exec 返回 null 表示没有输出；返回字符串（含空字符串）则逐行打印 */
        if (result !== null && result !== undefined) printText(result);
        if (exitRequested) return;
        updatePrompt();
        scrollBottom();
        input.focus();
      }

      input.addEventListener('keydown', function (e) {
        if (e.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          submit();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (!history.length) return;
          if (histIndex > 0) histIndex--;
          input.value = history[histIndex] || '';
          window.setTimeout(function () {
            const len = input.value.length;
            try { input.setSelectionRange(len, len); } catch (err) { /* ignore */ }
          }, 0);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (!history.length) return;
          if (histIndex < history.length) histIndex++;
          input.value = histIndex >= history.length ? '' : (history[histIndex] || '');
          window.setTimeout(function () {
            const len = input.value.length;
            try { input.setSelectionRange(len, len); } catch (err) { /* ignore */ }
          }, 0);
        }
      });

      function focusInput() {
        try { input.focus({ preventScroll: true }); } catch (err) { input.focus(); }
      }

      screen.addEventListener('click', function () {
        const sel = window.getSelection ? window.getSelection() : null;
        if (sel && !sel.isCollapsed && String(sel).length > 0) return;
        focusInput();
      });
      win.onFocus = function () {
        window.setTimeout(function () {
          if (!win.isClosed && win.isActive()) focusInput();
        }, 0);
      };
      win.onClose = function () { exitRequested = true; };

      /* ---------- 初始状态 ---------- */
      applyColor('07');
      updatePrompt();
      printText('Microsoft(R) Windows 95');
      printText('   (C)Copyright Microsoft Corp 1981-1995.');
      appendLine('');
      window.setTimeout(function () {
        if (!win.isClosed) { focusInput(); scrollBottom(); }
      }, 0);

      return {
        win: win,
        exec: function (cmd) { return exec(cmd); },
        submit: submit,
        clear: function () { output.innerHTML = ''; },
        getCwd: function () { return cwd; },
        getPrompt: function () { return promptText(); },
        getOutput: function () {
          return Array.prototype.map.call(output.querySelectorAll('.dos-line'), function (n) { return n.textContent; }).join('\n');
        },
        getHistory: function () { return history.slice(); },
        getColor: function () { return colorAttr; },
        isPendingDate: function () { return pendingDate; },
        isPendingTime: function () { return pendingTime; },
        getInput: function () { return input; },
      };
    },
  });
})();