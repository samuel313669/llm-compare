(function () {
  window.Win95 = window.Win95 || {};

  const DOS_COLORS = {
    '0': { hex: '#000000', name: '黑色 (Black)' },
    '1': { hex: '#000080', name: '深蓝 (Blue)' },
    '2': { hex: '#008000', name: '深绿 (Green)' },
    '3': { hex: '#008080', name: '湖蓝 (Aqua)' },
    '4': { hex: '#800000', name: '深红 (Red)' },
    '5': { hex: '#800080', name: '深紫 (Purple)' },
    '6': { hex: '#808000', name: '深黄 (Yellow)' },
    '7': { hex: '#c0c0c0', name: '浅灰 (White)' },
    '8': { hex: '#808080', name: '深灰 (Gray)' },
    '9': { hex: '#0000ff', name: '亮蓝 (Light Blue)' },
    'a': { hex: '#00ff00', name: '亮绿 (Light Green)' },
    'b': { hex: '#00ffff', name: '亮青 (Light Aqua)' },
    'c': { hex: '#ff0000', name: '亮红 (Light Red)' },
    'd': { hex: '#ff00ff', name: '亮紫 (Light Purple)' },
    'e': { hex: '#ffff00', name: '亮黄 (Light Yellow)' },
    'f': { hex: '#ffffff', name: '亮白 (Bright White)' }
  };

  const DEFAULT_COLOR_ATTR = '07';
  const MAX_OUTPUT_LINES = 1000;
  const VIRTUAL_DISK_CAPACITY = 536870912; // 512 MB vintage hard drive

  const AUTOCOMPLETE_COMMANDS = [
    'help',
    'dir',
    'cd',
    'chdir',
    'ver',
    'date',
    'time',
    'cls',
    'color',
    'type',
    'echo',
    'mkdir',
    'md',
    'del',
    'erase',
    'rmdir',
    'rd',
    'ren',
    'rename',
    'copy',
    'tree',
    'mem',
    'vol',
    'title',
    'notepad',
    'calc',
    'mspaint',
    'winmine',
    'explorer',
    'exit'
  ];

  const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatNumber(n) {
    return String(Math.max(0, Math.floor(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function getByteSize(text) {
    const str = String(text == null ? '' : text);
    try {
      return new Blob([str]).size;
    } catch (_e) {
      return str.length;
    }
  }

  function formatDisplayPath(normPath) {
    const p = String(normPath || 'C:');
    return p.toUpperCase() === 'C:' ? 'C:\\' : p;
  }

  function formatDosTimestamp(isoStr) {
    const d = isoStr ? new Date(isoStr) : new Date('1995-08-24T09:00:00');
    const valid = !Number.isNaN(d.getTime()) ? d : new Date('1995-08-24T09:00:00');
    const mm = pad2(valid.getMonth() + 1);
    const dd = pad2(valid.getDate());
    const yy = String(valid.getFullYear()).slice(-2);
    let hours = valid.getHours();
    const minutes = pad2(valid.getMinutes());
    const ampm = hours >= 12 ? 'p' : 'a';
    hours = hours % 12;
    if (hours === 0) hours = 12;
    const hh = String(hours).padStart(2, ' ');
    return `${mm}-${dd}-${yy}  ${hh}:${minutes}${ampm}`;
  }

  function stripOuterQuotes(str) {
    const trimmed = String(str || '').trim();
    if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed.slice(1, -1);
    }
    return trimmed;
  }

  function tokenizeArgs(str) {
    const tokens = [];
    const input = String(str || '');
    let i = 0;
    while (i < input.length) {
      while (i < input.length && /\s/.test(input[i])) i++;
      if (i >= input.length) break;
      let token = '';
      let inQuote = false;
      while (i < input.length) {
        const ch = input[i];
        if (ch === '"') {
          inQuote = !inQuote;
          i++;
          continue;
        }
        if (!inQuote && /\s/.test(ch)) {
          break;
        }
        token += ch;
        i++;
      }
      tokens.push(token);
    }
    return tokens;
  }

  function parseCommandLine(rawLine) {
    const trimmed = String(rawLine || '').trim();
    if (!trimmed) return { cmd: '', rest: '', raw: '' };

    if (trimmed === '/?') {
      return { cmd: 'help', rest: '', raw: trimmed };
    }

    // Support <cmd>/? without space (e.g. color/?, dir/?, cd/?, echo/?)
    const helpCompact = trimmed.match(/^([a-zA-Z0-9_.-]+)(\/\?)$/);
    if (helpCompact) {
      return {
        cmd: helpCompact[1].toLowerCase(),
        rest: '/?',
        raw: trimmed
      };
    }

    // Support classic MS-DOS no-space forms: cd.., cd\, cd/, echo.
    const cdCompact = trimmed.match(/^(cd|chdir)(\.\.|\\|\/.*)$/i);
    if (cdCompact) {
      return {
        cmd: cdCompact[1].toLowerCase(),
        rest: cdCompact[2].replace(/\//g, '\\'),
        raw: trimmed
      };
    }

    const echoDot = trimmed.match(/^echo\.(.*)$/i);
    if (echoDot) {
      return {
        cmd: 'echo',
        rest: echoDot[1],
        isEchoDot: true,
        raw: trimmed
      };
    }

    const firstSpace = trimmed.search(/\s/);
    if (firstSpace === -1) {
      return { cmd: trimmed.toLowerCase(), rest: '', raw: trimmed };
    }
    return {
      cmd: trimmed.slice(0, firstSpace).toLowerCase(),
      rest: trimmed.slice(firstSpace + 1),
      raw: trimmed
    };
  }

  function parseRedirection(text) {
    const s = String(text || '');
    let inQuote = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"') {
        inQuote = !inQuote;
        continue;
      }
      if (!inQuote && ch === '>') {
        const isAppend = s[i + 1] === '>';
        const left = s.slice(0, i);
        const right = s.slice(i + (isAppend ? 2 : 1)).trim();
        return {
          hasRedirection: true,
          mode: isAppend ? 'append' : 'overwrite',
          content: left.endsWith(' ') ? left.slice(0, -1) : left,
          target: stripOuterQuotes(right)
        };
      }
    }
    return { hasRedirection: false, content: s };
  }

  function wildcardToRegExp(pattern) {
    const escaped = String(pattern || '').replace(/[.+^${}()|[\]\\]/g, '\\$&');
    const regexStr = '^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$';
    return new RegExp(regexStr, 'i');
  }

  function hasWildcard(str) {
    return /[*?]/.test(String(str || ''));
  }

  function calculateTotalUsedBytes(vfs) {
    let total = 0;
    function walk(dirPath, depth) {
      if (depth > 25) return;
      const entries = vfs.listDir(dirPath);
      for (const entry of entries) {
        if (entry.type === 'dir') {
          walk(entry.path, depth + 1);
        } else {
          total += getByteSize(entry.content || '');
        }
      }
    }
    walk('C:', 0);
    return total;
  }

  function resolveInitialCwd(vfs, requestedCwd) {
    if (requestedCwd) {
      const st = vfs.stat(requestedCwd);
      if (st && st.type === 'dir') return st.path;
    }
    const winDir = vfs.stat('C:\\WINDOWS');
    if (winDir && winDir.type === 'dir') return winDir.path;
    return 'C:';
  }

  function launch(params) {
    const opts = params || {};
    const vfs = window.Win95.vfs;
    const wm = window.Win95.wm;
    if (!vfs || !wm) return null;

    let cwd = resolveInitialCwd(vfs, opts.cwd);
    let currentColorAttr = DEFAULT_COLOR_ATTR;
    const history = [];
    let historyCursor = 0;
    let historyDraft = '';
    let tabState = null;
    let statusTimer = null;
    let skipNextAutoFocus = false;
    let win = null;

    // Build DOM
    const root = document.createElement('div');
    root.className = 'dos-app';

    const toolbar = document.createElement('div');
    toolbar.className = 'dos-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', 'MS-DOS 工具栏');

    const fontWrap = document.createElement('label');
    fontWrap.className = 'dos-font-wrap';
    const fontLabel = document.createElement('span');
    fontLabel.className = 'dos-toolbar-label';
    fontLabel.textContent = '字体:';
    const fontSelect = document.createElement('select');
    fontSelect.className = 'dos-font-select';
    fontSelect.setAttribute('data-dos-font', '');
    fontSelect.setAttribute('aria-label', '终端字体大小');
    [
      { value: '12', label: '8 × 12' },
      { value: '14', label: '10 × 16' },
      { value: '16', label: '12 × 18' }
    ].forEach((opt) => {
      const oEl = document.createElement('option');
      oEl.value = opt.value;
      oEl.textContent = opt.label;
      if (opt.value === '14') oEl.selected = true;
      fontSelect.appendChild(oEl);
    });
    fontWrap.appendChild(fontLabel);
    fontWrap.appendChild(fontSelect);

    const sep = document.createElement('span');
    sep.className = 'dos-toolbar-sep';
    sep.setAttribute('aria-hidden', 'true');

    function makeToolBtn(label, action, title) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dos-tool-btn';
      btn.textContent = label;
      btn.setAttribute('data-dos-action', action);
      btn.title = title;
      return btn;
    }

    const copyBtn = makeToolBtn('复制', 'copy', '复制选中的终端内容');
    const clearBtn = makeToolBtn('清空', 'cls', '清空屏幕 (Ctrl+L)');
    const helpBtn = makeToolBtn('帮助', 'help', '显示所有可用命令');
    const resetColorBtn = makeToolBtn('配色重置', 'reset-color', '恢复默认黑底浅灰字 (color 07)');

    const spacer = document.createElement('span');
    spacer.className = 'dos-toolbar-spacer';

    const statusHint = document.createElement('span');
    statusHint.className = 'dos-toolbar-hint';
    statusHint.setAttribute('data-dos-status', '');
    statusHint.textContent = '配色: 07';

    toolbar.appendChild(fontWrap);
    toolbar.appendChild(sep);
    toolbar.appendChild(copyBtn);
    toolbar.appendChild(clearBtn);
    toolbar.appendChild(helpBtn);
    toolbar.appendChild(resetColorBtn);
    toolbar.appendChild(spacer);
    toolbar.appendChild(statusHint);

    const screenFrame = document.createElement('div');
    screenFrame.className = 'dos-screen-frame';

    const screenEl = document.createElement('div');
    screenEl.className = 'dos-screen';
    screenEl.setAttribute('data-dos-screen', '');
    screenEl.setAttribute('data-dos-color', DEFAULT_COLOR_ATTR);
    screenEl.tabIndex = -1;

    const outputEl = document.createElement('div');
    outputEl.className = 'dos-output';
    outputEl.setAttribute('data-dos-output', '');

    const promptLineEl = document.createElement('div');
    promptLineEl.className = 'dos-prompt-line';

    const promptTextEl = document.createElement('span');
    promptTextEl.className = 'dos-prompt-text';
    promptTextEl.setAttribute('data-dos-prompt', '');

    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.className = 'dos-input';
    inputEl.setAttribute('data-dos-input', '');
    inputEl.setAttribute('autocomplete', 'off');
    inputEl.setAttribute('spellcheck', 'false');
    inputEl.setAttribute('aria-label', 'MS-DOS 命令行输入');

    promptLineEl.appendChild(promptTextEl);
    promptLineEl.appendChild(inputEl);
    screenEl.appendChild(outputEl);
    screenEl.appendChild(promptLineEl);
    screenFrame.appendChild(screenEl);

    root.appendChild(toolbar);
    root.appendChild(screenFrame);

    function setTemporaryStatus(msg, restoreAfterMs) {
      if (statusTimer) {
        clearTimeout(statusTimer);
        statusTimer = null;
      }
      statusHint.textContent = msg;
      if (restoreAfterMs) {
        statusTimer = setTimeout(() => {
          statusTimer = null;
          statusHint.textContent = `配色: ${currentColorAttr.toUpperCase()}`;
        }, restoreAfterMs);
      }
    }

    function applyColorAttr(attr) {
      const norm = String(attr || DEFAULT_COLOR_ATTR).toLowerCase();
      const bg = DOS_COLORS[norm[0]];
      const fg = DOS_COLORS[norm[1]];
      if (!bg || !fg) return false;
      currentColorAttr = norm;
      screenEl.style.backgroundColor = bg.hex;
      screenEl.style.color = fg.hex;
      inputEl.style.color = fg.hex;
      screenEl.setAttribute('data-dos-color', norm);
      setTemporaryStatus(`配色: ${norm.toUpperCase()}`);
      return true;
    }

    function getPromptString() {
      return formatDisplayPath(cwd) + '>';
    }

    function ensureValidCwd() {
      let st = vfs.stat(cwd);
      while ((!st || st.type !== 'dir') && cwd.toUpperCase() !== 'C:') {
        const parent = vfs.parentOf(cwd);
        cwd = parent || 'C:';
        st = vfs.stat(cwd);
      }
      if (st && st.type === 'dir') {
        cwd = st.path;
      } else {
        cwd = 'C:';
      }
      updatePrompt();
    }

    function updatePrompt() {
      promptTextEl.textContent = getPromptString();
    }

    function scrollToBottom() {
      screenEl.scrollTop = screenEl.scrollHeight;
    }

    function appendLine(text, preformatted) {
      const line = document.createElement('div');
      line.className = preformatted ? 'dos-line-pre' : 'dos-line';
      line.textContent = text === '' ? ' ' : String(text);
      outputEl.appendChild(line);
      while (outputEl.childNodes.length > MAX_OUTPUT_LINES) {
        outputEl.removeChild(outputEl.firstChild);
      }
    }

    function appendLines(lines, preformatted) {
      for (const l of lines) {
        appendLine(l, preformatted);
      }
    }

    function clearScreen() {
      outputEl.innerHTML = '';
      scrollToBottom();
    }

    function printBanner() {
      appendLine('Microsoft(R) Windows 95', true);
      appendLine('   (C)Copyright Microsoft Corp 1981-1995.', true);
      appendLine('', false);
    }

    function printColorLegend() {
      appendLines([
        'Sets the default console foreground and background colors.',
        '设置 MS-DOS 终端的背景色与前景色。',
        '',
        'COLOR [attr]   (两位十六进制 <背景><前景>，或单一位 <前景>)',
        '',
        '  0 = 黑色 (Black)          8 = 深灰 (Gray)',
        '  1 = 深蓝 (Blue)           9 = 亮蓝 (Light Blue)',
        '  2 = 深绿 (Green)          A = 亮绿 (Light Green)',
        '  3 = 湖蓝 (Aqua)           B = 亮青 (Light Aqua)',
        '  4 = 深红 (Red)            C = 亮红 (Light Red)',
        '  5 = 深紫 (Purple)         D = 亮紫 (Light Purple)',
        '  6 = 深黄 (Yellow)         E = 亮黄 (Light Yellow)',
        '  7 = 浅灰 (White)          F = 亮白 (Bright White)',
        '',
        '示例: COLOR 0A (黑底亮绿) | COLOR 1F (蓝底亮白) | COLOR F0 (白底黑字) | COLOR (恢复默认 07)'
      ], true);
    }

    function cmdHelp() {
      appendLines([
        'Windows 95 MS-DOS 方式 — 可用命令列表 (Available Commands):',
        '========================================================================',
        'HELP / /?           显示本帮助信息 (List all available commands)',
        'DIR [path]          列出目录中的文件和子目录 (List directory contents)',
        'CD / CHDIR [path]   显示或切换当前目录 (Change working directory)',
        'VER                 显示 Windows 95 版本号 (Display OS version)',
        'DATE                显示当前系统日期 (Display current date)',
        'TIME                显示当前系统时间 (Display current time)',
        'CLS                 清空终端屏幕 (Clear terminal screen, Ctrl+L)',
        'COLOR [attr]        设置前景色/背景色，如 COLOR 0A / COLOR 1F / COLOR',
        'TYPE <file>         读取并显示文本文件内容 (Display file contents)',
        'ECHO [text]         输出文本；支持 > 覆盖写入 / >> 追加写入到文件',
        'MKDIR / MD <dir>    创建新目录 (Create directory)',
        'DEL / ERASE <file>  删除文件，支持通配符 * ? (Delete file)',
        'RMDIR / RD <dir>    删除空目录 (Remove directory, /S 强制删除)',
        'REN <old> <new>     重命名文件或目录 (Rename file or directory)',
        'COPY <src> <dst>    复制文件到指定位置 (Copy file)',
        'TREE [path]         以 ASCII 树状结构显示目录 (Display directory tree)',
        'MEM                 显示 640K 常规内存与扩展内存信息 (Memory summary)',
        'VOL                 显示磁盘卷标与序列号 (Display volume label)',
        'TITLE <text>        修改当前 MS-DOS 窗口标题 (Set window title)',
        'NOTEPAD [file]      启动记事本 (Launch Notepad)',
        'CALC                启动计算器 (Launch Calculator)',
        'MSPAINT [file]      启动画图 (Launch MS Paint)',
        'WINMINE             启动扫雷 (Launch Minesweeper)',
        'EXPLORER [path]     启动我的电脑/资源管理器 (Launch Explorer)',
        'EXIT                关闭 MS-DOS 窗口 (Close MS-DOS Prompt)',
        '========================================================================',
        '快捷键: ↑/↓ 历史命令 | Tab 自动补全 | Ctrl+L 清屏 | Ctrl+C 中断当前行'
      ], true);
    }

    function cmdDir(rest) {
      const tokens = tokenizeArgs(rest);
      let wideMode = false;
      let bareMode = false;
      const pathParts = [];

      for (const tok of tokens) {
        const lower = tok.toLowerCase();
        if (lower === '/?') {
          appendLines([
            'Displays a list of files and subdirectories in a directory.',
            'DIR [path] [/W] [/B]',
            '  /W  宽列表格式 (Wide list format)',
            '  /B  仅显示文件名 (Bare format)'
          ], true);
          return;
        }
        if (lower === '/w') {
          wideMode = true;
        } else if (lower === '/b') {
          bareMode = true;
        } else {
          pathParts.push(tok);
        }
      }

      // Preserve raw unquoted multi-word path when no flags were mixed
      let targetArg = '';
      if (pathParts.length > 0) {
        if (!wideMode && !bareMode) {
          targetArg = stripOuterQuotes(rest);
        } else {
          targetArg = pathParts.join(' ');
        }
      }

      let targetDirPath = cwd;
      let filterRegex = null;
      let singleFileEntry = null;

      if (targetArg) {
        if (hasWildcard(targetArg)) {
          const clean = targetArg.replace(/\//g, '\\');
          const lastSlash = clean.lastIndexOf('\\');
          const dirPart = lastSlash === -1 ? '' : clean.slice(0, lastSlash) || '\\';
          const patternPart = lastSlash === -1 ? clean : clean.slice(lastSlash + 1);
          const dirStat = dirPart ? vfs.stat(dirPart, cwd) : vfs.stat(cwd);
          if (!dirStat || dirStat.type !== 'dir') {
            appendLine('Path not found');
            return;
          }
          targetDirPath = dirStat.path;
          filterRegex = wildcardToRegExp(patternPart || '*');
        } else {
          const st = vfs.stat(targetArg, cwd);
          if (!st) {
            appendLine('File not found');
            return;
          }
          if (st.type === 'dir') {
            targetDirPath = st.path;
          } else {
            singleFileEntry = st;
            targetDirPath = vfs.parentOf(st.path) || 'C:';
          }
        }
      }

      let entries = [];
      if (singleFileEntry) {
        entries = [singleFileEntry];
      } else {
        entries = vfs.listDir(targetDirPath, cwd);
        if (filterRegex) {
          entries = entries.filter((e) => filterRegex.test(e.name));
        }
      }

      if (bareMode) {
        if (entries.length === 0) {
          appendLine('File not found');
          return;
        }
        for (const e of entries) {
          appendLine(e.name, true);
        }
        return;
      }

      appendLine(' Volume in drive C is WIN95', true);
      appendLine(' Volume Serial Number is 1995-0824', true);
      appendLine(` Directory of ${formatDisplayPath(targetDirPath)}`, true);
      appendLine('', true);

      if (filterRegex && entries.length === 0) {
        appendLine('File not found');
        return;
      }

      const displayRows = [];
      const isRoot = targetDirPath.toUpperCase() === 'C:';
      if (!isRoot && !singleFileEntry && !filterRegex) {
        const dirNode = vfs.stat(targetDirPath);
        const ts = dirNode ? dirNode.modified : null;
        displayRows.push({ type: 'dir', name: '.', modified: ts, size: 0 });
        displayRows.push({ type: 'dir', name: '..', modified: ts, size: 0 });
      }
      for (const e of entries) {
        displayRows.push({
          ...e,
          byteSize: e.type === 'file' ? getByteSize(e.content || '') : 0
        });
      }

      let fileCount = 0;
      let dirCount = 0;
      let totalFileBytes = 0;

      if (wideMode) {
        const colWidth = 18;
        const perRow = 3;
        let lineBuf = '';
        displayRows.forEach((row, idx) => {
          if (row.type === 'dir') {
            dirCount += 1;
          } else {
            fileCount += 1;
            totalFileBytes += row.byteSize || 0;
          }
          const cell = row.type === 'dir' ? `[${row.name}]` : row.name;
          lineBuf += cell.padEnd(colWidth, ' ');
          if ((idx + 1) % perRow === 0 || idx === displayRows.length - 1) {
            appendLine(lineBuf.trimEnd(), true);
            lineBuf = '';
          }
        });
      } else {
        for (const row of displayRows) {
          const ts = formatDosTimestamp(row.modified);
          if (row.type === 'dir') {
            dirCount += 1;
            appendLine(`${ts}    <DIR>            ${row.name}`, true);
          } else {
            fileCount += 1;
            totalFileBytes += row.byteSize || 0;
            const sizeStr = formatNumber(row.byteSize).padStart(14, ' ');
            appendLine(`${ts}    ${sizeStr}  ${row.name}`, true);
          }
        }
      }

      const usedBytes = calculateTotalUsedBytes(vfs);
      const freeBytes = Math.max(0, VIRTUAL_DISK_CAPACITY - usedBytes);
      const fileCountStr = String(fileCount).padStart(10, ' ');
      const fileBytesStr = formatNumber(totalFileBytes).padStart(15, ' ');
      const dirCountStr = String(dirCount).padStart(10, ' ');
      const freeBytesStr = formatNumber(freeBytes).padStart(15, ' ');

      appendLine(`${fileCountStr} file(s)${fileBytesStr} bytes`, true);
      appendLine(`${dirCountStr} dir(s) ${freeBytesStr} bytes free`, true);
    }

    function cmdCd(rest) {
      const target = stripOuterQuotes(rest);
      if (!target) {
        appendLine(formatDisplayPath(cwd), true);
        return;
      }
      if (target === '/?') {
        appendLines([
          'Displays the name of or changes the current directory.',
          'CD [path] | CHDIR [path]',
          '  CD ..       返回上一级目录',
          '  CD \\        返回 C:\\ 根目录'
        ], true);
        return;
      }
      const st = vfs.stat(target, cwd);
      if (!st) {
        appendLine('Invalid directory');
        return;
      }
      if (st.type !== 'dir') {
        appendLine('The directory name is invalid.');
        return;
      }
      cwd = st.path;
      updatePrompt();
    }

    function cmdVer() {
      appendLine('', false);
      appendLine('Windows 95. [Version 4.00.950]', true);
      appendLine('', false);
    }

    function cmdDate() {
      const now = new Date();
      const day = DAYS_EN[now.getDay()];
      const mm = pad2(now.getMonth() + 1);
      const dd = pad2(now.getDate());
      const yyyy = now.getFullYear();
      appendLine(`Current date is ${day} ${mm}-${dd}-${yyyy}`, true);
    }

    function cmdTime() {
      const now = new Date();
      const hh = pad2(now.getHours());
      const mm = pad2(now.getMinutes());
      const ss = pad2(now.getSeconds());
      const cs = pad2(Math.floor(now.getMilliseconds() / 10));
      appendLine(`Current time is ${hh}:${mm}:${ss}.${cs}`, true);
    }

    function cmdColor(rest) {
      const arg = stripOuterQuotes(rest).trim();
      if (!arg) {
        applyColorAttr(DEFAULT_COLOR_ATTR);
        return;
      }
      if (arg === '/?') {
        printColorLegend();
        return;
      }

      const lower = arg.toLowerCase();
      let bgCode = '';
      let fgCode = '';

      if (/^[0-9a-f]$/.test(lower)) {
        bgCode = '0';
        fgCode = lower;
      } else if (/^[0-9a-f]{2}$/.test(lower)) {
        bgCode = lower[0];
        fgCode = lower[1];
      } else {
        appendLine(`Invalid color attribute: "${arg}"`);
        appendLine('');
        printColorLegend();
        return;
      }

      if (bgCode === fgCode) {
        appendLine(`Color error: background and foreground cannot both be "${bgCode.toUpperCase()}".`);
        return;
      }

      applyColorAttr(bgCode + fgCode);
    }

    function cmdType(rest) {
      const target = stripOuterQuotes(rest);
      if (!target) {
        appendLine('Required parameter missing. Usage: TYPE <filename>');
        return;
      }
      if (target === '/?') {
        appendLine('Displays the contents of a text file. Usage: TYPE <filename>', true);
        return;
      }
      const st = vfs.stat(target, cwd);
      if (!st) {
        appendLine(`File not found - ${target}`);
        return;
      }
      if (st.type !== 'file') {
        appendLine(`Access denied - ${target}`);
        return;
      }
      const content = vfs.readFile(st.path);
      if (content === null) {
        appendLine(`File not found - ${target}`);
        return;
      }
      const normalized = String(content).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      const lines = normalized.split('\n');
      // Drop a single trailing empty entry caused by final newline
      if (lines.length > 1 && lines[lines.length - 1] === '') {
        lines.pop();
      }
      appendLines(lines, false);
    }

    function cmdEcho(rest, isEchoDot) {
      const redir = parseRedirection(rest);
      if (redir.hasRedirection) {
        if (!redir.target) {
          appendLine('The syntax of the command is incorrect.');
          return;
        }
        const existingStat = vfs.stat(redir.target, cwd);
        if (existingStat && existingStat.type === 'dir') {
          appendLine('Access is denied.');
          return;
        }
        const lineText = isEchoDot ? redir.content.trimStart() : redir.content;
        let nextContent = lineText + '\r\n';
        if (redir.mode === 'append') {
          const prev = vfs.readFile(redir.target, cwd);
          if (prev !== null && prev.length > 0) {
            const sepNewline = prev.endsWith('\n') ? '' : '\r\n';
            nextContent = prev + sepNewline + lineText + '\r\n';
          }
        }
        const written = vfs.writeFile(redir.target, nextContent, { cwd });
        if (!written) {
          appendLine(`Unable to write to file - ${redir.target}`);
        }
        return;
      }

      if (isEchoDot) {
        appendLine(rest, false);
        return;
      }

      const trimmed = String(rest || '').trim();
      if (!trimmed) {
        appendLine('ECHO is on.');
        return;
      }
      if (trimmed === '/?') {
        appendLines([
          'Displays messages, or redirects text to a file.',
          '  ECHO [message]',
          '  ECHO message > filename     (覆盖写入文件)',
          '  ECHO message >> filename    (追加写入文件)'
        ], true);
        return;
      }
      appendLine(rest, false);
    }

    function cmdMkdir(rest) {
      const target = stripOuterQuotes(rest);
      if (!target) {
        appendLine('Required parameter missing. Usage: MKDIR <directory>');
        return;
      }
      if (target === '/?') {
        appendLine('Creates a directory. Usage: MKDIR <directory> (or MD <directory>)', true);
        return;
      }
      const existing = vfs.stat(target, cwd);
      if (existing) {
        appendLine(`A subdirectory or file ${target} already exists.`);
        return;
      }
      const ok = vfs.mkdir(target, cwd);
      if (!ok) {
        appendLine(`Unable to create directory - ${target}`);
      }
    }

    function cmdDel(rest) {
      const target = stripOuterQuotes(rest);
      if (!target) {
        appendLine('Required parameter missing. Usage: DEL <filename>');
        return;
      }
      if (target === '/?') {
        appendLine('Deletes one or more files. Usage: DEL <filename> (or ERASE <filename>)', true);
        return;
      }

      if (hasWildcard(target)) {
        const clean = target.replace(/\//g, '\\');
        const lastSlash = clean.lastIndexOf('\\');
        const dirPart = lastSlash === -1 ? '' : clean.slice(0, lastSlash) || '\\';
        const patternPart = lastSlash === -1 ? clean : clean.slice(lastSlash + 1);
        const dirStat = dirPart ? vfs.stat(dirPart, cwd) : vfs.stat(cwd);
        if (!dirStat || dirStat.type !== 'dir') {
          appendLine('Path not found');
          return;
        }
        const rx = wildcardToRegExp(patternPart);
        const matches = vfs.listDir(dirStat.path).filter((e) => e.type === 'file' && rx.test(e.name));
        if (matches.length === 0) {
          appendLine('File not found');
          return;
        }
        let deleted = 0;
        for (const m of matches) {
          if (vfs.deleteEntry(m.path)) deleted += 1;
        }
        if (deleted === 0) {
          appendLine('Access is denied.');
        }
        return;
      }

      const st = vfs.stat(target, cwd);
      if (!st) {
        appendLine(`Could Not Find ${vfs.normalizePath(target, cwd)}`);
        return;
      }
      if (st.type === 'dir') {
        appendLine('Cannot delete directory with DEL. Use RMDIR/RD to remove directories.');
        return;
      }
      const ok = vfs.deleteEntry(st.path);
      if (!ok) {
        appendLine('Access is denied.');
      }
    }

    function cmdRmdir(rest) {
      const tokens = tokenizeArgs(rest);
      let recursive = false;
      const parts = [];
      for (const t of tokens) {
        const l = t.toLowerCase();
        if (l === '/?') {
          appendLine('Removes a directory. Usage: RMDIR [/S] <directory>', true);
          return;
        }
        if (l === '/s' || l === '/q') {
          if (l === '/s') recursive = true;
        } else {
          parts.push(t);
        }
      }
      const target = (!recursive && !rest.includes('/'))
        ? stripOuterQuotes(rest)
        : parts.join(' ');
      if (!target) {
        appendLine('Required parameter missing. Usage: RMDIR <directory>');
        return;
      }
      const st = vfs.stat(target, cwd);
      if (!st) {
        appendLine('The system cannot find the file specified.');
        return;
      }
      if (st.type !== 'dir') {
        appendLine('The directory name is invalid.');
        return;
      }
      const targetLower = st.path.toLowerCase();
      const cwdLower = cwd.toLowerCase();
      if (cwdLower === targetLower || cwdLower.startsWith(targetLower + '\\')) {
        appendLine('The process cannot access the directory because it is in use.');
        return;
      }
      const children = vfs.listDir(st.path);
      if (children.length > 0 && !recursive) {
        appendLine('The directory is not empty. (Use RMDIR /S to remove non-empty directory)');
        return;
      }
      const ok = vfs.deleteEntry(st.path);
      if (!ok) {
        appendLine('Access is denied.');
      }
    }

    function cmdRen(rest) {
      const tokens = tokenizeArgs(rest);
      if (tokens.length === 1 && tokens[0] === '/?') {
        appendLine('Renames a file or directory. Usage: REN <oldname> <newname>', true);
        return;
      }
      if (tokens.length < 2) {
        appendLine('The syntax of the command is incorrect. Usage: REN <oldname> <newname>');
        return;
      }
      const oldArg = tokens[0];
      const newName = tokens[1];
      const st = vfs.stat(oldArg, cwd);
      if (!st) {
        appendLine('The system cannot find the file specified.');
        return;
      }
      const oldPath = st.path;
      const oldLower = oldPath.toLowerCase();
      const cwdLower = cwd.toLowerCase();
      const renamed = vfs.renameEntry(oldPath, newName);
      if (!renamed) {
        appendLine('A duplicate file name exists, or the file cannot be found.');
        return;
      }
      if (cwdLower === oldLower) {
        cwd = renamed.path;
        updatePrompt();
      } else if (cwdLower.startsWith(oldLower + '\\')) {
        cwd = renamed.path + cwd.slice(oldPath.length);
        updatePrompt();
      }
    }

    function cmdCopy(rest) {
      const tokens = tokenizeArgs(rest);
      if (tokens.length === 1 && tokens[0] === '/?') {
        appendLine('Copies one file to another location. Usage: COPY <source> <destination>', true);
        return;
      }
      if (tokens.length < 2) {
        appendLine('The syntax of the command is incorrect. Usage: COPY <source> <destination>');
        return;
      }
      const srcStat = vfs.stat(tokens[0], cwd);
      if (!srcStat || srcStat.type !== 'file') {
        appendLine('The system cannot find the file specified.');
        return;
      }
      const content = vfs.readFile(srcStat.path);
      let dstNorm = vfs.normalizePath(tokens[1], cwd);
      const dstStat = vfs.stat(dstNorm);
      if (dstStat && dstStat.type === 'dir') {
        dstNorm = dstStat.path + '\\' + srcStat.name;
      }
      if (dstNorm.toLowerCase() === srcStat.path.toLowerCase()) {
        appendLine('The file cannot be copied onto itself.');
        appendLine('        0 file(s) copied.', true);
        return;
      }
      const written = vfs.writeFile(dstNorm, content || '', { mime: srcStat.mime });
      if (written) {
        appendLine('        1 file(s) copied.', true);
      } else {
        appendLine('Access is denied.');
      }
    }

    function cmdTree(rest) {
      const tokens = tokenizeArgs(rest).filter((t) => !/^\/[af]$/i.test(t));
      if (tokens.length === 1 && tokens[0] === '/?') {
        appendLine('Graphically displays the directory structure. Usage: TREE [path]', true);
        return;
      }
      const rawTarget = tokens.length > 0 ? stripOuterQuotes(tokens.join(' ')) : '';
      const rootStat = rawTarget ? vfs.stat(rawTarget, cwd) : vfs.stat(cwd);
      if (!rootStat || rootStat.type !== 'dir') {
        appendLine(`Invalid path - ${rawTarget || cwd}`);
        return;
      }

      appendLine('Folder PATH listing for volume WIN95', true);
      appendLine('Volume serial number is 1995-0824', true);
      appendLine(formatDisplayPath(rootStat.path), true);

      let entryTotal = 0;

      function renderBranch(dirPath, prefix, depth) {
        if (depth > 16) return;
        const children = vfs.listDir(dirPath);
        for (let i = 0; i < children.length; i++) {
          const item = children[i];
          entryTotal += 1;
          const isLast = i === children.length - 1;
          const connector = isLast ? '\\---' : '+---';
          appendLine(prefix + connector + item.name, true);
          if (item.type === 'dir') {
            const nextPrefix = prefix + (isLast ? '    ' : '|   ');
            renderBranch(item.path, nextPrefix, depth + 1);
          }
        }
      }

      renderBranch(rootStat.path, '', 0);
      if (entryTotal === 0) {
        appendLine('No subfolders or files exist', true);
      }
    }

    function cmdMem() {
      appendLines([
        '',
        'Memory Type        Total       Used       Free',
        '----------------  --------   --------   --------',
        'Conventional          640K        54K       586K',
        'Upper                  91K        91K         0K',
        'Reserved              384K       384K         0K',
        'Extended (XMS)     15,269K     2,048K    13,221K',
        '----------------  --------   --------   --------',
        'Total memory       16,384K     2,577K    13,807K',
        '',
        'Total under 1 MB      731K       145K       586K',
        '',
        'Largest executable program size       586K (600,064 bytes)',
        'Largest free upper memory block         0K       (0 bytes)',
        'MS-DOS is resident in the high memory area.',
        ''
      ], true);
    }

    function cmdVol() {
      appendLines([
        '',
        ' Volume in drive C is WIN95',
        ' Volume Serial Number is 1995-0824',
        ''
      ], true);
    }

    function cmdTitle(rest) {
      const next = String(rest || '').trim();
      if (win && typeof win.setTitle === 'function') {
        win.setTitle(next || 'MS-DOS 方式');
      }
    }

    function cmdLaunchApp(appId, displayName, rest, mode) {
      if (typeof window.Win95.launchApp !== 'function') {
        appendLine(`Unable to launch ${displayName}.`);
        return;
      }
      const arg = stripOuterQuotes(rest);
      const launchParams = {};

      if (mode === 'file' && arg) {
        const st = vfs.stat(arg, cwd);
        if (st && st.type === 'dir') {
          appendLine(`Access denied - ${arg} is a directory.`);
          return;
        }
        if (st && st.type === 'file') {
          launchParams.filePath = st.path;
        } else {
          appendLine(`File not found - ${arg} (opening blank ${displayName})`);
        }
      } else if (mode === 'dir') {
        if (arg) {
          const st = vfs.stat(arg, cwd);
          if (!st || st.type !== 'dir') {
            appendLine(`Invalid path - ${arg}`);
            return;
          }
          launchParams.path = st.path;
        } else {
          launchParams.path = 'MY_COMPUTER';
        }
      }

      appendLine(`Starting ${displayName}...`);
      window.Win95.launchApp(appId, launchParams);
    }

    function executeCommand(rawLine, options) {
      const execOpts = options || {};
      ensureValidCwd();
      const lineStr = String(rawLine || '');
      const promptStr = getPromptString();

      if (!execOpts.silentEcho) {
        appendLine(promptStr + lineStr, false);
      }

      const trimmed = lineStr.trim();
      if (trimmed) {
        if (history.length === 0 || history[history.length - 1] !== trimmed) {
          history.push(trimmed);
        }
      }
      historyCursor = history.length;
      historyDraft = '';
      tabState = null;

      if (!trimmed) {
        scrollToBottom();
        return;
      }

      const parsed = parseCommandLine(trimmed);
      const cmd = parsed.cmd;
      const rest = parsed.rest;

      // Drive switch syntax like "C:" or "D:"
      if (/^[a-z]:$/.test(cmd) && !rest.trim()) {
        if (cmd === 'c:') {
          updatePrompt();
        } else {
          appendLine('Invalid drive specification');
        }
        scrollToBottom();
        return;
      }

      switch (cmd) {
        case 'help':
        case '/?':
          cmdHelp();
          break;
        case 'dir':
          cmdDir(rest);
          break;
        case 'cd':
        case 'chdir':
          cmdCd(rest);
          break;
        case 'ver':
          cmdVer();
          break;
        case 'date':
          cmdDate();
          break;
        case 'time':
          cmdTime();
          break;
        case 'cls':
          clearScreen();
          return;
        case 'color':
          cmdColor(rest);
          break;
        case 'type':
          cmdType(rest);
          break;
        case 'echo':
          cmdEcho(rest, parsed.isEchoDot);
          break;
        case 'mkdir':
        case 'md':
          cmdMkdir(rest);
          break;
        case 'del':
        case 'erase':
          cmdDel(rest);
          break;
        case 'rmdir':
        case 'rd':
          cmdRmdir(rest);
          break;
        case 'ren':
        case 'rename':
          cmdRen(rest);
          break;
        case 'copy':
          cmdCopy(rest);
          break;
        case 'tree':
          cmdTree(rest);
          break;
        case 'mem':
          cmdMem();
          break;
        case 'vol':
          cmdVol();
          break;
        case 'title':
          cmdTitle(rest);
          break;
        case 'notepad':
        case 'notepad.exe':
          cmdLaunchApp('notepad', 'Notepad', rest, 'file');
          break;
        case 'calc':
        case 'calc.exe':
        case 'calculator':
          cmdLaunchApp('calculator', 'Calculator', '', 'none');
          break;
        case 'mspaint':
        case 'mspaint.exe':
        case 'paint':
        case 'pbrush':
          cmdLaunchApp('paint', 'MS Paint', rest, 'file');
          break;
        case 'winmine':
        case 'winmine.exe':
        case 'minesweeper':
          cmdLaunchApp('minesweeper', 'Minesweeper', '', 'none');
          break;
        case 'explorer':
        case 'explorer.exe':
          cmdLaunchApp('explorer', 'Windows Explorer', rest, 'dir');
          break;
        case 'exit':
          if (win && typeof win.close === 'function') {
            win.close();
          }
          return;
        default:
          appendLine('Bad command or file name');
          break;
      }

      scrollToBottom();
    }

    function handleTabAutocomplete() {
      const value = inputEl.value;
      if (tabState && tabState.lastValue === value && tabState.candidates.length > 0) {
        tabState.index = (tabState.index + 1) % tabState.candidates.length;
        const nextVal = tabState.prefix + tabState.candidates[tabState.index];
        inputEl.value = nextVal;
        tabState.lastValue = nextVal;
        return;
      }

      const trimmedLeft = value.replace(/^\s+/, '');
      const hasSpace = /\s/.test(trimmedLeft);

      // Complete command name if still on first token
      if (!hasSpace) {
        const lower = trimmedLeft.toLowerCase();
        const leadingSpaces = value.slice(0, value.length - trimmedLeft.length);
        const matches = AUTOCOMPLETE_COMMANDS.filter((c) => c.startsWith(lower));
        if (matches.length === 0) return;
        const nextVal = leadingSpaces + matches[0];
        inputEl.value = nextVal;
        tabState = {
          prefix: leadingSpaces,
          candidates: matches,
          index: 0,
          lastValue: nextVal
        };
        return;
      }

      // Complete file/directory path for the trailing argument
      ensureValidCwd();
      const leadingLen = value.length - trimmedLeft.length;
      const firstSpaceIdx = leadingLen + trimmedLeft.search(/\s/);
      const afterFirst = value.slice(firstSpaceIdx);
      const quoteStart = afterFirst.lastIndexOf('"');
      let splitIdx = -1;
      let isQuoted = false;

      // Count quotes after first space to detect unclosed quote
      let quoteCount = 0;
      for (let i = 0; i < afterFirst.length; i++) {
        if (afterFirst[i] === '"') quoteCount++;
      }
      if (quoteCount % 2 === 1 && quoteStart !== -1) {
        splitIdx = firstSpaceIdx + quoteStart;
        isQuoted = true;
      } else {
        const lastSpace = value.lastIndexOf(' ');
        splitIdx = lastSpace + 1;
      }

      const prefix = value.slice(0, splitIdx);
      const rawFragment = isQuoted ? value.slice(splitIdx + 1) : value.slice(splitIdx);
      const normalizedFrag = rawFragment.replace(/\//g, '\\');
      const lastSlash = normalizedFrag.lastIndexOf('\\');
      const dirPart = lastSlash === -1 ? '' : normalizedFrag.slice(0, lastSlash + 1);
      const namePart = lastSlash === -1 ? normalizedFrag : normalizedFrag.slice(lastSlash + 1);

      let searchDir = cwd;
      if (dirPart) {
        const st = vfs.stat(dirPart, cwd);
        if (!st || st.type !== 'dir') return;
        searchDir = st.path;
      }

      const entries = vfs.listDir(searchDir);
      const nameLower = namePart.toLowerCase();
      const matchedEntries = entries.filter((e) => e.name.toLowerCase().startsWith(nameLower));
      if (matchedEntries.length === 0) return;

      const candidates = matchedEntries.map((entry) => {
        const full = dirPart + entry.name;
        return /\s/.test(full) || isQuoted ? `"${full}"` : full;
      });

      const nextVal = prefix + candidates[0];
      inputEl.value = nextVal;
      tabState = {
        prefix,
        candidates,
        index: 0,
        lastValue: nextVal
      };
    }

    function copyTerminalText() {
      let text = '';
      const sel = window.getSelection();
      if (sel && sel.toString().length > 0 && screenEl.contains(sel.anchorNode)) {
        text = sel.toString();
      } else {
        const lines = [];
        outputEl.querySelectorAll('.dos-line, .dos-line-pre').forEach((el) => {
          lines.push(el.textContent);
        });
        text = lines.join('\n').trim();
      }
      if (!text) {
        setTemporaryStatus('无可复制内容', 1600);
        inputEl.focus();
        return;
      }
      const finishCopy = (ok) => {
        setTemporaryStatus(ok ? '已复制到剪贴板' : '请直接拖选复制', 1800);
        inputEl.focus();
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(
          () => finishCopy(true),
          () => fallbackCopy(text, finishCopy)
        );
      } else {
        fallbackCopy(text, finishCopy);
      }
    }

    function fallbackCopy(text, done) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        done(ok);
      } catch (_e) {
        done(false);
      }
    }

    // Event bindings
    inputEl.addEventListener('input', () => {
      tabState = null;
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const cmdText = inputEl.value;
        inputEl.value = '';
        executeCommand(cmdText);
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        tabState = null;
        if (history.length === 0) return;
        if (historyCursor === history.length) {
          historyDraft = inputEl.value;
        }
        if (historyCursor > 0) {
          historyCursor -= 1;
          inputEl.value = history[historyCursor];
          requestAnimationFrame(() => {
            inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
          });
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        tabState = null;
        if (historyCursor < history.length) {
          historyCursor += 1;
          inputEl.value = historyCursor === history.length ? historyDraft : history[historyCursor];
          requestAnimationFrame(() => {
            inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
          });
        }
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        handleTabAutocomplete();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        tabState = null;
        inputEl.value = '';
        historyCursor = history.length;
        return;
      }

      if (e.ctrlKey && !e.altKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        tabState = null;
        clearScreen();
        return;
      }

      if (e.ctrlKey && !e.altKey && (e.key === 'c' || e.key === 'C')) {
        const hasInputSelection = inputEl.selectionStart !== inputEl.selectionEnd;
        const winSel = window.getSelection();
        const hasScreenSelection = Boolean(winSel && winSel.toString().length > 0);
        if (hasInputSelection || hasScreenSelection) {
          return; // Allow normal copy when text is selected
        }
        e.preventDefault();
        tabState = null;
        appendLine(getPromptString() + inputEl.value + '^C', false);
        inputEl.value = '';
        historyCursor = history.length;
        historyDraft = '';
        scrollToBottom();
      }
    });

    toolbar.addEventListener('mousedown', () => {
      skipNextAutoFocus = true;
      setTimeout(() => {
        skipNextAutoFocus = false;
      }, 0);
    });

    outputEl.addEventListener('mousedown', () => {
      skipNextAutoFocus = true;
      setTimeout(() => {
        skipNextAutoFocus = false;
      }, 0);
    });

    screenEl.addEventListener('click', (e) => {
      if (e.target === inputEl) return;
      const sel = window.getSelection();
      if (sel && sel.toString().length > 0) return;
      inputEl.focus();
    });

    fontSelect.addEventListener('change', () => {
      const size = Number(fontSelect.value) || 14;
      screenEl.style.fontSize = size + 'px';
      scrollToBottom();
      inputEl.focus();
    });

    copyBtn.addEventListener('click', () => {
      copyTerminalText();
    });

    clearBtn.addEventListener('click', () => {
      clearScreen();
      inputEl.focus();
    });

    helpBtn.addEventListener('click', () => {
      executeCommand('help');
      inputEl.focus();
    });

    resetColorBtn.addEventListener('click', () => {
      applyColorAttr(DEFAULT_COLOR_ATTR);
      setTemporaryStatus('已重置默认配色 (07)', 1800);
      inputEl.focus();
    });

    // Initialize visual state & boot banner
    applyColorAttr(DEFAULT_COLOR_ATTR);
    updatePrompt();
    printBanner();

    win = wm.open({
      appId: 'dos',
      title: 'MS-DOS 方式',
      icon: 'dos',
      width: 600,
      height: 390,
      minWidth: 380,
      minHeight: 240,
      resizable: true,
      maximizable: true,
      contentEl: root,
      onFocus() {
        if (skipNextAutoFocus) return;
        const sel = window.getSelection();
        if (!sel || sel.toString().length === 0) {
          if (document.activeElement !== fontSelect) {
            inputEl.focus();
          }
        }
      },
      onClose() {
        if (statusTimer) {
          clearTimeout(statusTimer);
          statusTimer = null;
        }
      }
    });

    setTimeout(() => {
      inputEl.focus();
      scrollToBottom();
    }, 0);

    return win;
  }

  window.Win95.registerApp({
    id: 'dos',
    name: 'MS-DOS 方式',
    icon: 'dos',
    launch
  });
})();
