(function (W) {
  "use strict";

  var STORAGE_KEY = "win95_os_vfs_v1";
  var WALLPAPER_KEY = "win95_os_wallpaper_v1";

  var WALLPAPERS = [
    { id: "teal", name: "经典青绿", color: "#008080" },
    { id: "navy", name: "午夜深蓝", color: "#000080" },
    { id: "slate", name: "经典蓝灰", color: "#3A6EA5" },
    { id: "forest", name: "墨绿森林", color: "#004040" },
    { id: "maroon", name: "复古酒红", color: "#800040" },
    { id: "violet", name: "紫罗兰灰", color: "#404080" },
    { id: "charcoal", name: "深炭黑灰", color: "#333333" },
    { id: "black", name: "纯黑夜空", color: "#000000" },
  ];

  var DEFAULT_FILES = {
    "C:\\DESKTOP": {
      "欢迎使用.txt": {
        content: [
          "欢迎使用 Windows 95 网页复古桌面模拟系统！",
          "",
          "快捷操作提示：",
          "1. 单击桌面图标选中，双击打开程序或文本文档。",
          "2. 右键点击桌面空白处可刷新、更换壁纸颜色、新建文本文档。",
          "3. 按住窗口标题栏拖动，点击任意窗口可置顶高亮。",
          "4. 任务栏支持切换/最小化/还原窗口，左下角点击“开始”打开菜单。",
          "5. 在记事本中保存的文件会实时同步到桌面、我的电脑与 MS-DOS 终端！",
          "",
          "内置程序：记事本、计算器、画图、扫雷、MS-DOS 提示符、我的电脑。",
        ].join("\n"),
        mtime: "1995-08-24T09:00:00.000Z",
      },
    },
    "C:\\": {
      "README.TXT": {
        content: [
          "Microsoft(R) Windows 95",
          "版本 4.00.950",
          "",
          "C:\\DESKTOP - 桌面文件夹（所有新建与保存的文本文档存放于此）",
          "C:\\WINDOWS - 系统程序目录",
        ].join("\n"),
        mtime: "1995-08-24T09:00:00.000Z",
      },
      "AUTOEXEC.BAT": {
        content: "@ECHO OFF\nPROMPT $P$G\nPATH C:\\WINDOWS;C:\\WINDOWS\\COMMAND\n",
        mtime: "1995-08-24T09:00:00.000Z",
      },
      "CONFIG.SYS": {
        content: "DEVICE=C:\\WINDOWS\\HIMEM.SYS\nDOS=HIGH,UMB\nFILES=40\n",
        mtime: "1995-08-24T09:00:00.000Z",
      },
    },
    "C:\\WINDOWS": {
      "NOTEPAD.EXE": { content: "[WIN95_APP:notepad]", mtime: "1995-08-24T09:00:00.000Z", system: true },
      "CALC.EXE": { content: "[WIN95_APP:calculator]", mtime: "1995-08-24T09:00:00.000Z", system: true },
      "MSPAINT.EXE": { content: "[WIN95_APP:paint]", mtime: "1995-08-24T09:00:00.000Z", system: true },
      "WINMINE.EXE": { content: "[WIN95_APP:minesweeper]", mtime: "1995-08-24T09:00:00.000Z", system: true },
      "COMMAND.COM": { content: "[WIN95_APP:dos]", mtime: "1995-08-24T09:00:00.000Z", system: true },
    },
  };

  var listeners = [];
  var memoryStore = {};
  var state = null;
  var wallpaper = "#008080";

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_e) {
      return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
    }
  }

  function storageSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_e) {
      memoryStore[key] = val;
    }
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function normalizeDir(dir) {
    if (!dir) return "C:\\DESKTOP";
    var d = String(dir).trim().replace(/\//g, "\\").toUpperCase();
    if (d === "C:" || d === "C:\\") return "C:\\";
    if (d.length > 3 && d.endsWith("\\")) d = d.slice(0, -1);
    return d;
  }

  function sanitizeFilename(name) {
    return String(name || "")
      .trim()
      .replace(/[\\/:*?"<>|]/g, "")
      .slice(0, 64);
  }

  function findActualKey(bucket, name) {
    if (!bucket) return null;
    if (Object.prototype.hasOwnProperty.call(bucket, name)) return name;
    var target = String(name).toLowerCase();
    var keys = Object.keys(bucket);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === target) return keys[i];
    }
    return null;
  }

  function emit(eventType, detail) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](eventType, detail || {});
      } catch (err) {
        if (window.console && window.console.error) {
          window.console.error("VFS listener error:", err);
        }
      }
    }
  }

  function load() {
    var raw = storageGet(STORAGE_KEY);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && parsed["C:\\DESKTOP"]) {
          state = parsed;
          if (!state["C:\\"]) state["C:\\"] = clone(DEFAULT_FILES["C:\\"]);
          if (!state["C:\\WINDOWS"]) state["C:\\WINDOWS"] = clone(DEFAULT_FILES["C:\\WINDOWS"]);
        }
      } catch (_e) {
        state = null;
      }
    }
    if (!state) {
      state = clone(DEFAULT_FILES);
      persist();
    }
    var savedWp = storageGet(WALLPAPER_KEY);
    if (savedWp && /^#[0-9a-fA-F]{3,8}$/.test(savedWp)) {
      wallpaper = savedWp;
    } else {
      wallpaper = "#008080";
    }
  }

  function persist() {
    storageSet(STORAGE_KEY, JSON.stringify(state));
  }

  function ensureLoaded() {
    if (!state) load();
  }

  function applyWallpaperDom(color) {
    document.documentElement.style.setProperty("--w95-desktop-bg", color);
    var desktop = document.getElementById("win95-desktop");
    if (desktop) desktop.style.backgroundColor = color;
  }

  var api = {
    WALLPAPERS: WALLPAPERS,
    normalizeDir: normalizeDir,
    sanitizeFilename: sanitizeFilename,

    init: function () {
      load();
      applyWallpaperDom(wallpaper);
    },

    onChange: function (fn) {
      if (typeof fn === "function") listeners.push(fn);
      return function unsubscribe() {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    },

    listDirs: function () {
      ensureLoaded();
      return Object.keys(state);
    },

    dirExists: function (dir) {
      ensureLoaded();
      return Object.prototype.hasOwnProperty.call(state, normalizeDir(dir));
    },

    listFiles: function (dir) {
      ensureLoaded();
      var key = normalizeDir(dir);
      var bucket = state[key];
      if (!bucket) return [];
      return Object.keys(bucket)
        .sort(function (a, b) {
          return a.localeCompare(b, "zh-CN");
        })
        .map(function (name) {
          var entry = bucket[name];
          return {
            dir: key,
            name: name,
            content: entry.content || "",
            size: new Blob([entry.content || ""]).size,
            mtime: entry.mtime || "1995-08-24T09:00:00.000Z",
            system: !!entry.system,
          };
        });
    },

    getFile: function (dir, name) {
      ensureLoaded();
      var key = normalizeDir(dir);
      var bucket = state[key];
      var actual = findActualKey(bucket, name);
      if (!actual) return null;
      var entry = bucket[actual];
      return {
        dir: key,
        name: actual,
        content: entry.content || "",
        size: new Blob([entry.content || ""]).size,
        mtime: entry.mtime || "1995-08-24T09:00:00.000Z",
        system: !!entry.system,
      };
    },

    writeFile: function (dir, name, content) {
      ensureLoaded();
      var key = normalizeDir(dir);
      if (!state[key]) state[key] = {};
      var clean = sanitizeFilename(name);
      if (!clean) throw new Error("文件名不能为空或包含非法字符");
      var existing = findActualKey(state[key], clean);
      var targetName = existing || clean;
      state[key][targetName] = {
        content: String(content == null ? "" : content),
        mtime: new Date().toISOString(),
        system: false,
      };
      persist();
      emit("files", { action: existing ? "update" : "create", dir: key, name: targetName });
      return api.getFile(key, targetName);
    },

    createUniqueTextFile: function (dir, baseName, initialContent) {
      ensureLoaded();
      var key = normalizeDir(dir || "C:\\DESKTOP");
      if (!state[key]) state[key] = {};
      var base = sanitizeFilename(baseName || "新建文本文档") || "新建文本文档";
      if (base.toLowerCase().endsWith(".txt")) base = base.slice(0, -4);
      var candidate = base + ".txt";
      var n = 2;
      while (findActualKey(state[key], candidate)) {
        candidate = base + " (" + n + ").txt";
        n += 1;
      }
      return api.writeFile(key, candidate, initialContent || "");
    },

    renameFile: function (dir, oldName, newName) {
      ensureLoaded();
      var key = normalizeDir(dir);
      var bucket = state[key];
      var actual = findActualKey(bucket, oldName);
      if (!actual) return { ok: false, error: "找不到原文件" };
      if (bucket[actual].system) return { ok: false, error: "无法重命名系统文件" };
      var clean = sanitizeFilename(newName);
      if (!clean) return { ok: false, error: "无效的文件名" };
      var conflict = findActualKey(bucket, clean);
      if (conflict && conflict !== actual) return { ok: false, error: "同名文件已存在" };
      var entry = bucket[actual];
      delete bucket[actual];
      entry.mtime = new Date().toISOString();
      bucket[clean] = entry;
      persist();
      emit("files", { action: "rename", dir: key, oldName: actual, name: clean });
      return { ok: true, file: api.getFile(key, clean) };
    },

    deleteFile: function (dir, name) {
      ensureLoaded();
      var key = normalizeDir(dir);
      var bucket = state[key];
      var actual = findActualKey(bucket, name);
      if (!actual) return { ok: false, error: "找不到文件" };
      if (bucket[actual].system) return { ok: false, error: "无法删除系统文件" };
      delete bucket[actual];
      persist();
      emit("files", { action: "delete", dir: key, name: actual });
      return { ok: true };
    },

    getWallpaper: function () {
      ensureLoaded();
      return wallpaper;
    },

    setWallpaper: function (color) {
      ensureLoaded();
      if (!/^#[0-9a-fA-F]{3,8}$/.test(String(color || ""))) return false;
      wallpaper = String(color);
      storageSet(WALLPAPER_KEY, wallpaper);
      applyWallpaperDom(wallpaper);
      emit("wallpaper", { color: wallpaper });
      return true;
    },

    resetAll: function () {
      state = clone(DEFAULT_FILES);
      wallpaper = "#008080";
      persist();
      storageSet(WALLPAPER_KEY, wallpaper);
      applyWallpaperDom(wallpaper);
      emit("reset", {});
    },
  };

  W.vfs = api;
})(window.Win95 = window.Win95 || {});
