(function (W) {
  "use strict";

  var DEFAULT_CWD = "C:\\WINDOWS";
  var DEFAULT_COLOR = "07";
  var MAX_HISTORY = 100;
  var WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

  var DOS_COLORS = {
    "0": { name: "黑色", hex: "#000000" },
    "1": { name: "蓝色", hex: "#000080" },
    "2": { name: "绿色", hex: "#008000" },
    "3": { name: "青色", hex: "#008080" },
    "4": { name: "红色", hex: "#800000" },
    "5": { name: "紫色", hex: "#800080" },
    "6": { name: "黄色", hex: "#808000" },
    "7": { name: "白灰色", hex: "#c0c0c0" },
    "8": { name: "灰色", hex: "#808080" },
    "9": { name: "亮蓝色", hex: "#0000ff" },
    A: { name: "亮绿色", hex: "#00ff00" },
    B: { name: "亮青色", hex: "#00ffff" },
    C: { name: "亮红色", hex: "#ff0000" },
    D: { name: "亮紫色", hex: "#ff00ff" },
    E: { name: "亮黄色", hex: "#ffff00" },
    F: { name: "亮白色", hex: "#ffffff" },
  };

  var COLOR_KEYS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F"];

  var COMPLETION_COMMANDS = [
    "help",
    "dir",
    "ver",
    "date",
    "time",
    "cls",
    "color",
    "cd",
    "chdir",
    "echo",
    "type",
    "del",
    "erase",
    "tree",
    "whoami",
    "notepad",
    "calc",
    "paint",
    "mspaint",
    "winmine",
    "minesweeper",
    "explorer",
    "exit",
  ];

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatNumber(n) {
    return String(Math.max(0, Math.floor(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function padLeft(str, width) {
    var s = String(str);
    while (s.length < width) s = " " + s;
    return s;
  }

  function visualWidth(str) {
    var s = String(str);
    var w = 0;
    for (var i = 0; i < s.length; i++) {
      w += s.charCodeAt(i) > 127 ? 2 : 1;
    }
    return w;
  }

  function padRightVisual(str, width) {
    var s = String(str);
    var gap = width - visualWidth(s);
    if (gap > 0) {
      for (var i = 0; i < gap; i++) s += " ";
    }
    return s;
  }

  function formatDosDateTime(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date("1995-08-24T09:00:00.000Z");
    return (
      d.getFullYear() +
      "-" +
      pad2(d.getMonth() + 1) +
      "-" +
      pad2(d.getDate()) +
      "  " +
      pad2(d.getHours()) +
      ":" +
      pad2(d.getMinutes())
    );
  }

  function formatCurrentDate(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + WEEKDAYS[d.getDay()];
  }

  function formatCurrentTime(d) {
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  function stripQuotes(str) {
    var s = String(str || "").trim();
    if (s.length >= 2) {
      var first = s.charAt(0);
      var last = s.charAt(s.length - 1);
      if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
        return s.slice(1, -1);
      }
    }
    return s;
  }

  function parentDir(dir) {
    var norm = W.vfs.normalizeDir(dir);
    if (norm === "C:\\") return "C:\\";
    var idx = norm.lastIndexOf("\\");
    if (idx <= 2) return "C:\\";
    return norm.slice(0, idx);
  }

  function getDirectSubdirs(dir) {
    var norm = W.vfs.normalizeDir(dir);
    var prefix = norm === "C:\\" ? "C:\\" : norm + "\\";
    var all = W.vfs.listDirs();
    var result = [];
    for (var i = 0; i < all.length; i++) {
      var d = W.vfs.normalizeDir(all[i]);
      if (d === norm || d.indexOf(prefix) !== 0) continue;
      var rest = d.slice(prefix.length);
      if (rest && rest.indexOf("\\") === -1) {
        result.push({ name: rest, fullPath: d });
      }
    }
    result.sort(function (a, b) {
      return a.name.localeCompare(b.name, "zh-CN");
    });
    return result;
  }

  function resolveDirPath(cwd, rawInput) {
    var cleaned = stripQuotes(rawInput).replace(/\//g, "\\").trim();
    if (!cleaned || cleaned === ".") return W.vfs.normalizeDir(cwd);
    if (cleaned === "\\" || cleaned.toUpperCase() === "C:" || cleaned.toUpperCase() === "C:\\") {
      return "C:\\";
    }
    if (cleaned === "..") return parentDir(cwd);

    var upper = cleaned.toUpperCase();
    if (/^[A-Z]:/.test(upper)) {
      var absCandidate = W.vfs.normalizeDir(upper);
      return absCandidate;
    }

    if (cleaned.charAt(0) === "\\") {
      return W.vfs.normalizeDir("C:" + cleaned);
    }

    var segments = cleaned.split("\\");
    var current = W.vfs.normalizeDir(cwd);
    for (var i = 0; i < segments.length; i++) {
      var seg = segments[i];
      if (!seg || seg === ".") continue;
      if (seg === "..") {
        current = parentDir(current);
      } else {
        current = current === "C:\\" ? "C:\\" + seg.toUpperCase() : current + "\\" + seg.toUpperCase();
      }
    }
    if (W.vfs.dirExists(current)) return current;

    if (segments.length === 1) {
      var rootCandidate = W.vfs.normalizeDir("C:\\" + segments[0]);
      if (W.vfs.dirExists(rootCandidate)) return rootCandidate;
    }
    return current;
  }

  function resolveFileTarget(cwd, rawInput) {
    var cleaned = stripQuotes(rawInput).replace(/\//g, "\\").trim();
    if (!cleaned) return { dir: W.vfs.normalizeDir(cwd), name: "" };

    var lastSlash = cleaned.lastIndexOf("\\");
    if (lastSlash === -1) {
      return { dir: W.vfs.normalizeDir(cwd), name: cleaned };
    }
    var dirPart = lastSlash === 0 ? "\\" : cleaned.slice(0, lastSlash);
    var namePart = cleaned.slice(lastSlash + 1);
    return {
      dir: resolveDirPath(cwd, dirPart),
      name: namePart,
    };
  }

  function findFirstRedirection(text) {
    var inDouble = false;
    var inSingle = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
      } else if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
      } else if (ch === ">" && !inDouble && !inSingle) {
        var isAppend = text.charAt(i + 1) === ">";
        return {
          index: i,
          append: isAppend,
          length: isAppend ? 2 : 1,
        };
      }
    }
    return null;
  }

  function splitLeadingToken(str) {
    var trimmed = String(str || "").trim();
    if (!trimmed) return { cmd: "", rest: "" };
    var match = trimmed.match(/^(\S+)([\s\S]*)$/);
    if (!match) return { cmd: trimmed, rest: "" };
    return { cmd: match[1], rest: match[2].trim() };
  }

  function launchDos(ctx, opts) {
    var initialCwd = opts && opts.cwd && W.vfs.dirExists(opts.cwd)
      ? W.vfs.normalizeDir(opts.cwd)
      : DEFAULT_CWD;

    var cwd = initialCwd;
    var colorCode = DEFAULT_COLOR;
    var history = [];
    var historyIndex = -1;
    var historyDraft = "";
    var tabState = null;

    var appEl = document.createElement("div");
    appEl.className = "w95-dos-app";

    var toolbar = document.createElement("div");
    toolbar.className = "w95-dos-toolbar";

    var fontSelect = document.createElement("select");
    fontSelect.className = "w95-dos-font-select";
    fontSelect.title = "终端字体大小";
    fontSelect.setAttribute("aria-label", "终端字体大小");
    [12, 13, 14, 16].forEach(function (size) {
      var opt = document.createElement("option");
      opt.value = String(size);
      opt.textContent = size + " px";
      if (size === 13) opt.selected = true;
      fontSelect.appendChild(opt);
    });

    var screenEl = document.createElement("div");
    screenEl.className = "w95-dos-screen";
    screenEl.setAttribute("data-role", "dos-screen");
    screenEl.setAttribute("data-cwd", cwd);
    screenEl.setAttribute("data-color", colorCode);

    var outputEl = document.createElement("div");
    outputEl.className = "w95-dos-output";
    outputEl.setAttribute("data-role", "dos-output");

    var inputRow = document.createElement("div");
    inputRow.className = "w95-dos-input-row";

    var promptEl = document.createElement("span");
    promptEl.className = "w95-dos-prompt";
    promptEl.textContent = cwd + ">";

    var inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.className = "w95-dos-input";
    inputEl.setAttribute("data-role", "dos-input");
    inputEl.setAttribute("autocomplete", "off");
    inputEl.setAttribute("spellcheck", "false");
    inputEl.setAttribute("aria-label", "MS-DOS 命令输入");

    inputRow.appendChild(promptEl);
    inputRow.appendChild(inputEl);
    screenEl.appendChild(outputEl);
    screenEl.appendChild(inputRow);

    function focusInput() {
      if (document.body.contains(inputEl)) {
        inputEl.focus();
      }
    }

    function scrollToBottom() {
      screenEl.scrollTop = screenEl.scrollHeight;
    }

    function appendLine(text, className) {
      var line = document.createElement("div");
      line.className = "w95-dos-line" + (className ? " " + className : "");
      line.textContent = text == null ? "" : String(text);
      outputEl.appendChild(line);
      return line;
    }

    function appendBlank() {
      appendLine("");
    }

    function appendNodeLine(node) {
      var line = document.createElement("div");
      line.className = "w95-dos-line";
      line.appendChild(node);
      outputEl.appendChild(line);
      return line;
    }

    function updatePrompt() {
      screenEl.setAttribute("data-cwd", cwd);
      promptEl.textContent = cwd + ">";
    }

    function applyColor(code) {
      var upper = String(code || DEFAULT_COLOR).toUpperCase();
      var bgDef = DOS_COLORS[upper.charAt(0)];
      var fgDef = DOS_COLORS[upper.charAt(1)];
      if (!bgDef || !fgDef) return false;
      colorCode = upper;
      screenEl.style.backgroundColor = bgDef.hex;
      screenEl.style.color = fgDef.hex;
      screenEl.style.caretColor = fgDef.hex;
      screenEl.setAttribute("data-color", colorCode);
      return true;
    }

    function makeToolBtn(label, title, onClick) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "win95-btn w95-dos-tool-btn";
      btn.textContent = label;
      btn.title = title;
      btn.addEventListener("click", function () {
        onClick();
        focusInput();
      });
      return btn;
    }

    var sep1 = document.createElement("div");
    sep1.className = "w95-dos-toolbar-sep";

    toolbar.appendChild(fontSelect);
    toolbar.appendChild(sep1);
    toolbar.appendChild(makeToolBtn("目录", "运行 DIR 命令", function () {
      runCommandLine("dir");
    }));
    toolbar.appendChild(makeToolBtn("目录树", "运行 TREE 命令", function () {
      runCommandLine("tree");
    }));
    toolbar.appendChild(makeToolBtn("清屏", "运行 CLS 清空屏幕", function () {
      runCommandLine("cls");
    }));
    toolbar.appendChild(makeToolBtn("绿屏", "切换黑底亮绿 (0A) 与默认配色 (07)", function () {
      runCommandLine(colorCode === "0A" ? "color 07" : "color 0a");
    }));
    toolbar.appendChild(makeToolBtn("帮助", "运行 HELP 查看命令列表", function () {
      runCommandLine("help");
    }));

    fontSelect.addEventListener("change", function () {
      screenEl.style.fontSize = fontSelect.value + "px";
      scrollToBottom();
      focusInput();
    });

    appEl.appendChild(toolbar);
    appEl.appendChild(screenEl);
    ctx.body.appendChild(appEl);

    function printBanner() {
      appendLine("Microsoft(R) Windows 95");
      appendLine("   (C)Copyright Microsoft Corp 1981-1995.");
      appendBlank();
      appendLine("输入 HELP 查看可用命令列表。");
      appendBlank();
    }

    function printHelp() {
      appendLine("Windows 95 MS-DOS 支持的命令列表：");
      appendBlank();
      var rows = [
        ["HELP", "显示本帮助信息"],
        ["DIR [路径]", "显示指定目录中的子目录和文件列表"],
        ["CD [目录]", "显示或切换当前目录 (支持 .. \\ DESKTOP WINDOWS)"],
        ["TYPE <文件>", "显示指定文本文件的内容"],
        ["ECHO <文本>", "显示文本，支持 > 覆盖或 >> 追加写入文件"],
        ["DEL <文件>", "删除指定非系统文件"],
        ["TREE [路径]", "以 ASCII 树状结构显示目录和文件"],
        ["CLS", "清除屏幕上的所有输出"],
        ["COLOR [xy]", "设置终端背景色和前景色 (COLOR /? 查看色表)"],
        ["VER", "显示 Windows 95 版本号"],
        ["DATE", "显示当前系统日期"],
        ["TIME", "显示当前系统时间"],
        ["WHOAMI", "显示当前登录用户"],
        ["EXIT", "关闭当前 MS-DOS 提示符窗口"],
      ];
      for (var i = 0; i < rows.length; i++) {
        appendLine("  " + padRightVisual(rows[i][0], 14) + rows[i][1]);
      }
      appendBlank();
      appendLine("启动 Windows 图形程序：");
      appendLine("  NOTEPAD [文件]   CALC   PAINT / MSPAINT   WINMINE   EXPLORER");
    }

    function printColorTable() {
      appendLine("设置默认控制台背景色和前景色。");
      appendBlank();
      appendLine("COLOR [xy]");
      appendLine("  x 指定背景色，y 指定前景色；单数字仅更改前景色 (默认黑底)。");
      appendBlank();
      for (var i = 0; i < 8; i++) {
        var leftKey = COLOR_KEYS[i];
        var rightKey = COLOR_KEYS[i + 8];
        var frag = document.createDocumentFragment();
        frag.appendChild(document.createTextNode("    "));
        var leftSwatch = document.createElement("span");
        leftSwatch.className = "w95-dos-color-swatch";
        leftSwatch.style.backgroundColor = DOS_COLORS[leftKey].hex;
        frag.appendChild(leftSwatch);
        frag.appendChild(document.createTextNode(padRightVisual(leftKey + " = " + DOS_COLORS[leftKey].name, 14)));
        var rightSwatch = document.createElement("span");
        rightSwatch.className = "w95-dos-color-swatch";
        rightSwatch.style.backgroundColor = DOS_COLORS[rightKey].hex;
        frag.appendChild(rightSwatch);
        frag.appendChild(document.createTextNode(rightKey + " = " + DOS_COLORS[rightKey].name));
        appendNodeLine(frag);
      }
      appendBlank();
      appendLine("示例：COLOR 0A (黑底亮绿)  COLOR 1F (蓝底亮白)  COLOR (恢复 07)");
    }

    function cmdColor(arg) {
      var trimmed = String(arg || "").trim();
      if (!trimmed) {
        applyColor(DEFAULT_COLOR);
        return;
      }
      if (trimmed === "/?" || trimmed === "?") {
        printColorTable();
        return;
      }
      var upper = trimmed.toUpperCase();
      if (/^[0-9A-F]$/.test(upper)) {
        if (upper === "0") {
          appendLine("前景色和背景色不能相同 (00)。");
          return;
        }
        applyColor("0" + upper);
        return;
      }
      if (/^[0-9A-F]{2}$/.test(upper)) {
        if (upper.charAt(0) === upper.charAt(1)) {
          appendLine("无法将前景色和背景色设置为相同的颜色 (" + upper + ")。");
          return;
        }
        applyColor(upper);
        return;
      }
      appendLine("无效的颜色属性 \"" + trimmed + "\"。请输入 COLOR /? 查看可用颜色代码。");
    }

    function cmdDir(arg) {
      var targetDir = arg ? resolveDirPath(cwd, arg) : cwd;
      if (!W.vfs.dirExists(targetDir)) {
        appendLine("系统找不到指定的路径。");
        return;
      }

      var subdirs = getDirectSubdirs(targetDir);
      var files = W.vfs.listFiles(targetDir);
      var dirEntries = [];
      if (targetDir !== "C:\\") {
        dirEntries.push({ name: ".", date: "1995-08-24  09:00" });
        dirEntries.push({ name: "..", date: "1995-08-24  09:00" });
      }
      for (var i = 0; i < subdirs.length; i++) {
        dirEntries.push({ name: subdirs[i].name, date: "1995-08-24  09:00" });
      }

      appendLine(" 驱动器 C 中的卷是 WIN95");
      appendLine(" 卷的序列号是 1995-0824");
      appendBlank();
      appendLine(" " + targetDir + " 的目录");
      appendBlank();

      var totalBytes = 0;
      for (var d = 0; d < dirEntries.length; d++) {
        appendLine(dirEntries[d].date + "    <DIR>          " + dirEntries[d].name);
      }
      for (var f = 0; f < files.length; f++) {
        var file = files[f];
        totalBytes += file.size;
        appendLine(
          formatDosDateTime(file.mtime) +
            "  " +
            padLeft(formatNumber(file.size), 15) +
            "  " +
            file.name
        );
      }

      appendLine(padLeft(files.length + " 个文件", 20) + "  " + padLeft(formatNumber(totalBytes), 13) + " 字节");
      appendLine(padLeft(dirEntries.length + " 个目录", 20) + "    524,288,000 可用字节");
    }

    function cmdCd(arg) {
      var trimmed = String(arg || "").trim();
      if (!trimmed) {
        appendLine(cwd);
        return;
      }
      var target = resolveDirPath(cwd, trimmed);
      if (!W.vfs.dirExists(target)) {
        appendLine("系统找不到指定的路径。");
        return;
      }
      cwd = target;
      updatePrompt();
    }

    function cmdEcho(rawAfterEcho) {
      if (!rawAfterEcho) {
        appendLine("ECHO 处于打开状态。");
        return;
      }

      var redir = findFirstRedirection(rawAfterEcho);
      if (!redir) {
        appendLine(rawAfterEcho);
        return;
      }

      var textPart = rawAfterEcho.slice(0, redir.index).trim();
      var targetPart = rawAfterEcho.slice(redir.index + redir.length).trim();
      if (!targetPart) {
        appendLine("命令语法不正确。");
        return;
      }

      var target = resolveFileTarget(cwd, targetPart);
      if (!W.vfs.dirExists(target.dir)) {
        appendLine("系统找不到指定的路径。");
        return;
      }

      var cleanName = W.vfs.sanitizeFilename(target.name);
      if (!cleanName) {
        appendLine("文件名、目录名或卷标语法不正确。");
        return;
      }

      var existing = W.vfs.getFile(target.dir, cleanName);
      if (existing && existing.system) {
        appendLine("拒绝访问：无法修改系统文件 \"" + existing.name + "\"。");
        return;
      }

      var nextContent = textPart;
      if (redir.append && existing) {
        var prev = existing.content || "";
        if (prev.length > 0 && !prev.endsWith("\n")) {
          nextContent = prev + "\n" + textPart;
        } else {
          nextContent = prev + textPart;
        }
      }

      try {
        var saved = W.vfs.writeFile(target.dir, cleanName, nextContent);
        appendLine("已写入 " + saved.dir + (saved.dir === "C:\\" ? "" : "\\") + saved.name + " (" + saved.size + " 字节)。");
      } catch (err) {
        appendLine("写入文件失败：" + (err && err.message ? err.message : "未知错误"));
      }
    }

    function cmdType(arg) {
      if (!arg) {
        appendLine("命令语法不正确。");
        return;
      }
      var target = resolveFileTarget(cwd, arg);
      if (!W.vfs.dirExists(target.dir) || !target.name) {
        appendLine("系统找不到指定的文件。");
        return;
      }
      var file = W.vfs.getFile(target.dir, target.name);
      if (!file) {
        appendLine("系统找不到指定的文件 \"" + stripQuotes(arg) + "\"。");
        return;
      }
      var lines = String(file.content || "").replace(/\r\n/g, "\n").split("\n");
      for (var i = 0; i < lines.length; i++) {
        appendLine(lines[i]);
      }
    }

    function cmdDel(arg) {
      if (!arg) {
        appendLine("命令语法不正确。");
        return;
      }
      var target = resolveFileTarget(cwd, arg);
      if (!W.vfs.dirExists(target.dir) || !target.name) {
        appendLine("找不到文件 \"" + stripQuotes(arg) + "\"。");
        return;
      }
      var file = W.vfs.getFile(target.dir, target.name);
      if (!file) {
        appendLine("找不到文件 \"" + stripQuotes(arg) + "\"。");
        return;
      }
      if (file.system) {
        appendLine("拒绝访问：无法删除系统文件 \"" + file.name + "\"。");
        return;
      }
      var res = W.vfs.deleteFile(target.dir, file.name);
      if (res && res.ok) {
        appendLine("已删除 " + file.dir + (file.dir === "C:\\" ? "" : "\\") + file.name);
      } else {
        appendLine("删除失败：" + (res && res.error ? res.error : "未知错误"));
      }
    }

    function cmdTree(arg) {
      var rootDir = arg ? resolveDirPath(cwd, arg) : "C:\\";
      if (!W.vfs.dirExists(rootDir)) {
        appendLine("无效路径 - " + rootDir);
        return;
      }

      appendLine("卷 WIN95 的文件夹 PATH 列表");
      appendLine("卷序列号为 1995-0824");
      appendLine(rootDir);

      function walk(dirPath, prefix) {
        var subdirs = getDirectSubdirs(dirPath);
        var files = W.vfs.listFiles(dirPath);
        var entries = [];
        for (var i = 0; i < subdirs.length; i++) {
          entries.push({ type: "dir", name: subdirs[i].name, fullPath: subdirs[i].fullPath });
        }
        for (var j = 0; j < files.length; j++) {
          entries.push({ type: "file", name: files[j].name });
        }
        for (var k = 0; k < entries.length; k++) {
          var entry = entries[k];
          var isLast = k === entries.length - 1;
          var branch = isLast ? "└── " : "├── ";
          if (entry.type === "dir") {
            appendLine(prefix + branch + entry.name + "\\");
            walk(entry.fullPath, prefix + (isLast ? "    " : "│   "));
          } else {
            appendLine(prefix + branch + entry.name);
          }
        }
      }

      walk(rootDir, "");
    }

    function cmdNotepad(arg) {
      if (!arg) {
        W.launchApp("notepad");
        appendLine("正在启动记事本...");
        return;
      }
      var target = resolveFileTarget(cwd, arg);
      var found = W.vfs.dirExists(target.dir) && target.name ? W.vfs.getFile(target.dir, target.name) : null;
      if (found) {
        W.launchApp("notepad", { dir: found.dir, file: found.name });
        appendLine("正在使用记事本打开 " + found.dir + (found.dir === "C:\\" ? "" : "\\") + found.name + " ...");
      } else {
        appendLine("找不到文件 \"" + stripQuotes(arg) + "\"，正在打开空白记事本...");
        W.launchApp("notepad");
      }
    }

    function executeCommand(rawLine) {
      var trimmed = String(rawLine || "").trim();
      if (!trimmed) return;

      if (/^cd\.\.$/i.test(trimmed)) {
        cmdCd("..");
        return;
      }
      if (/^cd\\$/i.test(trimmed) || /^cd\/$/i.test(trimmed)) {
        cmdCd("\\");
        return;
      }
      if (/^echo\./i.test(trimmed)) {
        var dotRest = trimmed.slice(5);
        if (!dotRest.trim()) {
          appendBlank();
        } else {
          var dotRedir = findFirstRedirection(dotRest);
          if (dotRedir) {
            cmdEcho(dotRest);
          } else {
            appendLine(dotRest);
          }
        }
        return;
      }

      var parts = splitLeadingToken(trimmed);
      var rawCmd = parts.cmd;
      var rest = parts.rest;
      var cmd = rawCmd.toLowerCase().replace(/\.(exe|com)$/, "");

      switch (cmd) {
        case "help":
        case "?":
          printHelp();
          break;
        case "dir":
          cmdDir(rest);
          break;
        case "ver":
          appendLine("Windows 95 [Version 4.00.950]");
          break;
        case "date":
          appendLine("当前日期: " + formatCurrentDate(new Date()));
          break;
        case "time":
          appendLine("当前时间: " + formatCurrentTime(new Date()));
          break;
        case "cls":
          outputEl.textContent = "";
          return;
        case "color":
          cmdColor(rest);
          break;
        case "cd":
        case "chdir":
          cmdCd(rest);
          break;
        case "echo":
          cmdEcho(rest);
          break;
        case "type":
          cmdType(rest);
          break;
        case "del":
        case "erase":
          cmdDel(rest);
          break;
        case "tree":
          cmdTree(rest);
          break;
        case "whoami":
          appendLine("WIN95\\USER");
          break;
        case "notepad":
          cmdNotepad(rest);
          break;
        case "calc":
        case "calculator":
          W.launchApp("calculator");
          appendLine("正在启动计算器...");
          break;
        case "paint":
        case "mspaint":
          W.launchApp("paint");
          appendLine("正在启动画图...");
          break;
        case "winmine":
        case "minesweeper":
          W.launchApp("minesweeper");
          appendLine("正在启动扫雷...");
          break;
        case "explorer":
        case "mycomputer":
          W.launchApp("mycomputer");
          appendLine("正在打开我的电脑...");
          break;
        case "exit":
          ctx.close();
          return;
        default:
          appendLine("'" + rawCmd + "' 不是内部或外部命令，也不是可运行的程序或批处理文件。");
          break;
      }
    }

    function runCommandLine(rawLine) {
      var line = String(rawLine == null ? "" : rawLine);
      var trimmed = line.trim();
      var lowerCmd = splitLeadingToken(trimmed).cmd.toLowerCase().replace(/\.(exe|com)$/, "");

      if (trimmed) {
        if (!history.length || history[history.length - 1] !== trimmed) {
          history.push(trimmed);
          if (history.length > MAX_HISTORY) history.shift();
        }
      }
      historyIndex = -1;
      historyDraft = "";
      tabState = null;

      if (lowerCmd === "cls") {
        outputEl.textContent = "";
        inputEl.value = "";
        scrollToBottom();
        return;
      }

      appendLine(cwd + ">" + line);
      inputEl.value = "";
      if (trimmed) {
        executeCommand(trimmed);
      }
      if (lowerCmd !== "exit") {
        appendBlank();
      }
      scrollToBottom();
    }

    function getCompletionCandidates(value) {
      var leadingSpaceMatch = value.match(/^\s*/);
      var prefixSpace = leadingSpaceMatch ? leadingSpaceMatch[0] : "";
      var body = value.slice(prefixSpace.length);

      var redirMatch = body.match(/^(.*>>?\s*)([^\s]*)$/);
      var tokenStart;
      var token;
      var isCommand = false;
      var dirOnly = false;

      if (redirMatch) {
        tokenStart = prefixSpace + redirMatch[1];
        token = redirMatch[2];
      } else {
        var lastSpace = body.lastIndexOf(" ");
        if (lastSpace === -1) {
          isCommand = true;
          tokenStart = prefixSpace;
          token = body;
        } else {
          var firstCmd = splitLeadingToken(body).cmd.toLowerCase();
          dirOnly = firstCmd === "cd" || firstCmd === "chdir";
          tokenStart = prefixSpace + body.slice(0, lastSpace + 1);
          token = body.slice(lastSpace + 1);
        }
      }

      var lowerToken = stripQuotes(token).toLowerCase();
      var matches = [];

      if (isCommand) {
        for (var i = 0; i < COMPLETION_COMMANDS.length; i++) {
          if (COMPLETION_COMMANDS[i].indexOf(lowerToken) === 0) {
            matches.push(COMPLETION_COMMANDS[i]);
          }
        }
        return { prefix: tokenStart, matches: matches };
      }

      var cleanToken = stripQuotes(token).replace(/\//g, "\\");
      var slashIdx = cleanToken.lastIndexOf("\\");
      var dirPrefixRaw = slashIdx >= 0 ? cleanToken.slice(0, slashIdx + 1) : "";
      var partialName = slashIdx >= 0 ? cleanToken.slice(slashIdx + 1) : cleanToken;
      var searchDir = slashIdx >= 0 ? resolveDirPath(cwd, dirPrefixRaw || "\\") : cwd;
      var lowerPartial = partialName.toLowerCase();

      if (W.vfs.dirExists(searchDir)) {
        var subdirs = getDirectSubdirs(searchDir);
        for (var d = 0; d < subdirs.length; d++) {
          if (subdirs[d].name.toLowerCase().indexOf(lowerPartial) === 0) {
            var dirCand = dirPrefixRaw + subdirs[d].name;
            matches.push(dirCand.indexOf(" ") >= 0 ? '"' + dirCand + '"' : dirCand);
          }
        }
        if (!dirOnly) {
          var files = W.vfs.listFiles(searchDir);
          for (var f = 0; f < files.length; f++) {
            if (files[f].name.toLowerCase().indexOf(lowerPartial) === 0) {
              var fileCand = dirPrefixRaw + files[f].name;
              matches.push(fileCand.indexOf(" ") >= 0 ? '"' + fileCand + '"' : fileCand);
            }
          }
        }
      }

      if (dirOnly && !dirPrefixRaw) {
        var topDirs = getDirectSubdirs("C:\\");
        for (var t = 0; t < topDirs.length; t++) {
          var tn = topDirs[t].name;
          if (tn.toLowerCase().indexOf(lowerPartial) === 0 && matches.indexOf(tn) === -1) {
            matches.push(tn);
          }
        }
      }

      return { prefix: tokenStart, matches: matches };
    }

    inputEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        runCommandLine(inputEl.value);
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        tabState = null;
        if (!history.length) return;
        if (historyIndex === -1) {
          historyDraft = inputEl.value;
          historyIndex = history.length - 1;
        } else if (historyIndex > 0) {
          historyIndex -= 1;
        }
        inputEl.value = history[historyIndex];
        setTimeout(function () {
          inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
        }, 0);
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        tabState = null;
        if (historyIndex === -1) return;
        if (historyIndex < history.length - 1) {
          historyIndex += 1;
          inputEl.value = history[historyIndex];
        } else {
          historyIndex = -1;
          inputEl.value = historyDraft;
        }
        setTimeout(function () {
          inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
        }, 0);
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        if (tabState && inputEl.value === tabState.lastValue) {
          var step = e.shiftKey ? -1 : 1;
          tabState.index = (tabState.index + step + tabState.matches.length) % tabState.matches.length;
        } else {
          var info = getCompletionCandidates(inputEl.value);
          if (!info.matches.length) {
            tabState = null;
            return;
          }
          tabState = {
            prefix: info.prefix,
            matches: info.matches,
            index: e.shiftKey ? info.matches.length - 1 : 0,
            lastValue: "",
          };
        }
        var nextVal = tabState.prefix + tabState.matches[tabState.index];
        tabState.lastValue = nextVal;
        inputEl.value = nextVal;
        return;
      }

      if (e.ctrlKey && !e.altKey && (e.key === "l" || e.key === "L")) {
        e.preventDefault();
        tabState = null;
        outputEl.textContent = "";
        scrollToBottom();
        return;
      }

      if (e.ctrlKey && !e.altKey && (e.key === "c" || e.key === "C")) {
        var sel = window.getSelection ? window.getSelection().toString() : "";
        if (!sel) {
          e.preventDefault();
          tabState = null;
          appendLine(cwd + ">" + inputEl.value + "^C");
          inputEl.value = "";
          historyIndex = -1;
          historyDraft = "";
          scrollToBottom();
        }
        return;
      }

      tabState = null;
    });

    screenEl.addEventListener("mouseup", function () {
      var sel = window.getSelection ? window.getSelection().toString() : "";
      if (!sel) focusInput();
    });

    screenEl.addEventListener("click", function () {
      var sel = window.getSelection ? window.getSelection().toString() : "";
      if (!sel) focusInput();
    });

    ctx.setOnFocus(function () {
      focusInput();
    });

    applyColor(DEFAULT_COLOR);
    printBanner();
    scrollToBottom();
    setTimeout(focusInput, 0);
  }

  W.registerApp({
    id: "dos",
    title: "MS-DOS 提示符",
    icon: "dos",
    width: 600,
    height: 390,
    minWidth: 340,
    minHeight: 200,
    resizable: true,
    singleton: false,
    launch: launchDos,
  });
})(window.Win95 = window.Win95 || {});
