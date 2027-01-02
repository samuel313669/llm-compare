(function () {
  window.Win95 = window.Win95 || {};

  const VFS_STORAGE_KEY = 'win95_vfs_v1';
  const PREFS_STORAGE_KEY = 'win95_prefs_v1';

  const DEFAULT_TIMESTAMP = '1995-08-24T09:00:00.000Z';

  function createDefaultState() {
    return {
      nodes: {
        'c:': {
          path: 'C:',
          name: 'C:',
          type: 'dir',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\desktop': {
          path: 'C:\\Desktop',
          name: 'Desktop',
          type: 'dir',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\windows': {
          path: 'C:\\WINDOWS',
          name: 'WINDOWS',
          type: 'dir',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\my documents': {
          path: 'C:\\My Documents',
          name: 'My Documents',
          type: 'dir',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\program files': {
          path: 'C:\\Program Files',
          name: 'Program Files',
          type: 'dir',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\desktop\\欢迎使用.txt': {
          path: 'C:\\Desktop\\欢迎使用.txt',
          name: '欢迎使用.txt',
          type: 'file',
          mime: 'text/plain',
          content:
            '欢迎来到 Windows 95 复古桌面模拟系统！\r\n' +
            '========================================\r\n\r\n' +
            '你可以体验：\r\n' +
            '1. 双击桌面图标或点击左下角“开始”打开内置程序。\r\n' +
            '2. 右键桌面空白处可刷新、更换复古壁纸颜色或新建文本文档。\r\n' +
            '3. 在记事本中编辑并保存的文件会自动同步到虚拟桌面与浏览器 localStorage。\r\n' +
            '4. 打开 MS-DOS 方式，输入 help、dir、ver、date、cls、color 等真实命令！\r\n',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\readme.txt': {
          path: 'C:\\README.TXT',
          name: 'README.TXT',
          type: 'file',
          mime: 'text/plain',
          content:
            'Microsoft Windows 95 Release Notes\r\n' +
            'Version 4.00.950\r\n\r\n' +
            'All system files are stored in the virtual C: drive (localStorage).\r\n',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\autoexec.bat': {
          path: 'C:\\AUTOEXEC.BAT',
          name: 'AUTOEXEC.BAT',
          type: 'file',
          mime: 'text/plain',
          content:
            '@ECHO OFF\r\n' +
            'PROMPT $P$G\r\n' +
            'SET PATH=C:\\WINDOWS;C:\\WINDOWS\\COMMAND\r\n' +
            'ECHO Windows 95 Virtual Environment Ready.\r\n',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\windows\\win.ini': {
          path: 'C:\\WINDOWS\\WIN.INI',
          name: 'WIN.INI',
          type: 'file',
          mime: 'text/plain',
          content:
            '[windows]\r\n' +
            'load=\r\n' +
            'run=\r\n' +
            '[Desktop]\r\n' +
            'Wallpaper=(None)\r\n' +
            'Color=0 128 128\r\n',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        },
        'c:\\my documents\\备忘录.txt': {
          path: 'C:\\My Documents\\备忘录.txt',
          name: '备忘录.txt',
          type: 'file',
          mime: 'text/plain',
          content: '1995年8月24日：Windows 95 正式发布！\r\n记得试玩一下扫雷和画图。',
          created: DEFAULT_TIMESTAMP,
          modified: DEFAULT_TIMESTAMP
        }
      },
      trash: []
    };
  }

  let state = loadState();
  const listeners = new Set();

  function loadState() {
    try {
      const raw = localStorage.getItem(VFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.nodes && typeof parsed.nodes === 'object') {
          if (!Array.isArray(parsed.trash)) parsed.trash = [];
          return parsed;
        }
      }
    } catch (_err) {
      // Ignore storage read errors and fall back to default state
    }
    return createDefaultState();
  }

  function persist() {
    try {
      localStorage.setItem(VFS_STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore quota or privacy mode errors
    }
    listeners.forEach((cb) => {
      try {
        cb();
      } catch (_e) {
        // Isolate subscriber errors
      }
    });
  }

  function normalizePath(inputPath, cwd) {
    let raw = String(inputPath || '').trim().replace(/\//g, '\\');
    const base = String(cwd || 'C:\\').trim().replace(/\//g, '\\');

    if (!raw || raw === '.') {
      raw = base;
    } else if (/^[a-zA-Z]:/.test(raw)) {
      raw = 'C:' + raw.slice(2);
    } else if (raw.startsWith('\\')) {
      raw = 'C:' + raw;
    } else {
      const cleanBase = base.endsWith('\\') ? base.slice(0, -1) : base;
      raw = cleanBase + '\\' + raw;
    }

    const parts = raw.split('\\');
    const resolved = ['C:'];
    for (let i = 1; i < parts.length; i++) {
      const seg = parts[i];
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        if (resolved.length > 1) resolved.pop();
      } else {
        resolved.push(seg);
      }
    }
    return resolved.join('\\');
  }

  function keyOf(normPath) {
    return normPath.toLowerCase();
  }

  function parentOf(normPath) {
    const idx = normPath.lastIndexOf('\\');
    if (idx === -1) return null;
    return normPath.slice(0, idx);
  }

  function baseNameOf(normPath) {
    const idx = normPath.lastIndexOf('\\');
    return idx === -1 ? normPath : normPath.slice(idx + 1);
  }

  function ensureParentDirs(normPath) {
    const parts = normPath.split('\\');
    let cur = parts[0];
    for (let i = 1; i < parts.length - 1; i++) {
      cur += '\\' + parts[i];
      const k = keyOf(cur);
      if (!state.nodes[k]) {
        const now = new Date().toISOString();
        state.nodes[k] = {
          path: cur,
          name: parts[i],
          type: 'dir',
          created: now,
          modified: now
        };
      }
    }
  }

  const vfs = {
    normalizePath,
    parentOf,
    baseNameOf,

    exists(path, cwd) {
      const norm = normalizePath(path, cwd);
      return Boolean(state.nodes[keyOf(norm)]);
    },

    stat(path, cwd) {
      const norm = normalizePath(path, cwd);
      const node = state.nodes[keyOf(norm)];
      if (!node) return null;
      return {
        ...node,
        size: node.type === 'file' ? new Blob([node.content || '']).size : 0
      };
    },

    listDir(dirPath, cwd) {
      const norm = normalizePath(dirPath || 'C:\\', cwd);
      const dirKey = keyOf(norm);
      const dirNode = state.nodes[dirKey];
      if (!dirNode || dirNode.type !== 'dir') return [];

      const prefix = dirKey + '\\';
      const items = [];
      for (const k of Object.keys(state.nodes)) {
        if (!k.startsWith(prefix)) continue;
        const rest = k.slice(prefix.length);
        if (rest.includes('\\')) continue;
        const n = state.nodes[k];
        items.push({
          ...n,
          size: n.type === 'file' ? (n.content ? n.content.length : 0) : 0
        });
      }

      items.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
        return a.name.localeCompare(b.name, 'zh-CN');
      });
      return items;
    },

    readFile(path, cwd) {
      const norm = normalizePath(path, cwd);
      const node = state.nodes[keyOf(norm)];
      if (!node || node.type !== 'file') return null;
      return node.content || '';
    },

    writeFile(path, content, options) {
      const opts = options || {};
      const norm = normalizePath(path, opts.cwd);
      const k = keyOf(norm);
      if (k === 'c:') return null;
      ensureParentDirs(norm);
      const now = new Date().toISOString();
      const existing = state.nodes[k];
      const name = baseNameOf(norm);
      state.nodes[k] = {
        path: existing ? existing.path : norm,
        name: existing ? existing.name : name,
        type: 'file',
        mime: opts.mime || (existing && existing.mime) || 'text/plain',
        content: String(content == null ? '' : content),
        created: existing ? existing.created : now,
        modified: now
      };
      persist();
      return { ...state.nodes[k] };
    },

    mkdir(dirPath, cwd) {
      const norm = normalizePath(dirPath, cwd);
      const k = keyOf(norm);
      if (state.nodes[k]) return false;
      ensureParentDirs(norm);
      const now = new Date().toISOString();
      state.nodes[k] = {
        path: norm,
        name: baseNameOf(norm),
        type: 'dir',
        created: now,
        modified: now
      };
      persist();
      return true;
    },

    deleteEntry(path, options) {
      const opts = options || {};
      const norm = normalizePath(path, opts.cwd);
      const k = keyOf(norm);
      if (k === 'c:' || k === 'c:\\desktop' || k === 'c:\\windows') return false;
      const target = state.nodes[k];
      if (!target) return false;

      const prefix = k + '\\';
      const toRemove = [k];
      if (target.type === 'dir') {
        for (const other of Object.keys(state.nodes)) {
          if (other.startsWith(prefix)) toRemove.push(other);
        }
      }

      if (opts.toTrash) {
        state.trash.push({
          id: 'trash_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          originalPath: target.path,
          name: target.name,
          type: target.type,
          mime: target.mime || 'text/plain',
          content: target.content || '',
          children: target.type === 'dir'
            ? toRemove.slice(1).map((ck) => ({ ...state.nodes[ck] }))
            : [],
          deletedAt: new Date().toISOString()
        });
      }

      for (const rk of toRemove) {
        delete state.nodes[rk];
      }
      persist();
      return true;
    },

    renameEntry(oldPath, newName, cwd) {
      const cleanName = String(newName || '').trim().replace(/[\\/:*?"<>|]/g, '');
      if (!cleanName) return null;
      const normOld = normalizePath(oldPath, cwd);
      const oldKey = keyOf(normOld);
      if (oldKey === 'c:' || oldKey === 'c:\\desktop' || oldKey === 'c:\\windows') return null;
      const target = state.nodes[oldKey];
      if (!target) return null;

      const parent = parentOf(normOld);
      const normNew = parent + '\\' + cleanName;
      const newKey = keyOf(normNew);
      if (newKey !== oldKey && state.nodes[newKey]) return null;

      const now = new Date().toISOString();
      const updated = {
        ...target,
        path: normNew,
        name: cleanName,
        modified: now
      };
      delete state.nodes[oldKey];
      state.nodes[newKey] = updated;

      if (target.type === 'dir') {
        const oldPrefix = oldKey + '\\';
        const movedChildren = [];
        for (const k of Object.keys(state.nodes)) {
          if (k.startsWith(oldPrefix)) {
            movedChildren.push(state.nodes[k]);
            delete state.nodes[k];
          }
        }
        for (const child of movedChildren) {
          const suffix = child.path.slice(target.path.length);
          const newChildPath = normNew + suffix;
          state.nodes[keyOf(newChildPath)] = {
            ...child,
            path: newChildPath
          };
        }
      }

      persist();
      return { ...updated };
    },

    createUniqueFile(dirPath, baseName, ext, content) {
      const normDir = normalizePath(dirPath || 'C:\\Desktop');
      const suffix = ext ? (ext.startsWith('.') ? ext : '.' + ext) : '';
      let candidate = `${normDir}\\${baseName}${suffix}`;
      let idx = 2;
      while (state.nodes[keyOf(candidate)]) {
        candidate = `${normDir}\\${baseName} (${idx})${suffix}`;
        idx++;
      }
      return vfs.writeFile(candidate, content || '');
    },

    listTrash() {
      return state.trash.map((item) => ({ ...item }));
    },

    restoreTrash(id) {
      const idx = state.trash.findIndex((t) => t.id === id);
      if (idx === -1) return false;
      const item = state.trash[idx];
      let targetPath = item.originalPath;
      if (state.nodes[keyOf(targetPath)]) {
        const p = parentOf(targetPath) || 'C:\\Desktop';
        const dot = item.name.lastIndexOf('.');
        const base = dot > 0 ? item.name.slice(0, dot) : item.name;
        const ext = dot > 0 ? item.name.slice(dot) : '';
        let n = 2;
        while (state.nodes[keyOf(`${p}\\${base} (${n})${ext}`)]) n++;
        targetPath = `${p}\\${base} (${n})${ext}`;
      }
      ensureParentDirs(targetPath);
      const now = new Date().toISOString();
      state.nodes[keyOf(targetPath)] = {
        path: targetPath,
        name: baseNameOf(targetPath),
        type: item.type,
        mime: item.mime || 'text/plain',
        content: item.content || '',
        created: now,
        modified: now
      };
      if (item.type === 'dir' && Array.isArray(item.children)) {
        for (const child of item.children) {
          const rel = child.path.slice(item.originalPath.length);
          const newChildPath = targetPath + rel;
          state.nodes[keyOf(newChildPath)] = { ...child, path: newChildPath };
        }
      }
      state.trash.splice(idx, 1);
      persist();
      return true;
    },

    emptyTrash() {
      state.trash = [];
      persist();
    },

    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    reset() {
      state = createDefaultState();
      persist();
    }
  };

  // Preferences helper backed by localStorage
  function readPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (_e) {
      // ignore
    }
    return {};
  }

  let prefsCache = readPrefs();

  const prefs = {
    get(key, fallback) {
      return Object.prototype.hasOwnProperty.call(prefsCache, key)
        ? prefsCache[key]
        : fallback;
    },
    set(key, value) {
      prefsCache[key] = value;
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefsCache));
      } catch (_e) {
        // ignore
      }
    }
  };

  window.Win95.vfs = vfs;
  window.Win95.prefs = prefs;
})();
