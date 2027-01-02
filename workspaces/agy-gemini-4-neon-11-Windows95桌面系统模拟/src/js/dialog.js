(function () {
  window.Win95 = window.Win95 || {};

  function getModalLayer() {
    return document.getElementById('modal-layer');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function createModalShell(title, onCancel) {
    const backdrop = document.createElement('div');
    backdrop.className = 'win95-modal-backdrop';

    const win = document.createElement('div');
    win.className = 'win95-dialog-window';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'true');

    const titlebar = document.createElement('div');
    titlebar.className = 'win95-titlebar';
    titlebar.innerHTML = `
      <div class="win95-titlebar-left">
        <span class="win95-titlebar-text">${escapeHtml(title || 'Windows 95')}</span>
      </div>
      <div class="win95-titlebar-controls">
        <button type="button" class="win95-ctrl-btn" data-action="close" title="关闭">
          ${window.Win95.icons.get('ctrl-close', 10)}
        </button>
      </div>
    `;

    const body = document.createElement('div');
    body.className = 'win95-dialog-body';

    win.appendChild(titlebar);
    win.appendChild(body);
    backdrop.appendChild(win);

    function close() {
      document.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
        if (onCancel) onCancel();
      }
    }

    titlebar.querySelector('[data-action="close"]').addEventListener('click', () => {
      close();
      if (onCancel) onCancel();
    });

    document.addEventListener('keydown', onKeyDown, true);
    getModalLayer().appendChild(backdrop);

    return { backdrop, win, body, close };
  }

  const dialog = {
    alert(opts) {
      const o = opts || {};
      return new Promise((resolve) => {
        const shell = createModalShell(o.title || 'Windows 95', () => resolve());
        shell.body.innerHTML = `
          <div class="win95-dialog-row">
            <div class="win95-dialog-icon">${window.Win95.icons.get(o.icon || 'info', 32)}</div>
            <div class="win95-dialog-msg">${escapeHtml(o.message || '')}</div>
          </div>
          <div class="win95-dialog-actions">
            <button type="button" class="win95-btn default-btn" data-ok>确定</button>
          </div>
        `;
        const okBtn = shell.body.querySelector('[data-ok]');
        okBtn.addEventListener('click', () => {
          shell.close();
          resolve();
        });
        setTimeout(() => okBtn.focus(), 0);
      });
    },

    confirm(opts) {
      const o = opts || {};
      return new Promise((resolve) => {
        const shell = createModalShell(o.title || '确认', () => resolve(false));
        shell.body.innerHTML = `
          <div class="win95-dialog-row">
            <div class="win95-dialog-icon">${window.Win95.icons.get(o.icon || 'warning', 32)}</div>
            <div class="win95-dialog-msg">${escapeHtml(o.message || '')}</div>
          </div>
          <div class="win95-dialog-actions">
            <button type="button" class="win95-btn default-btn" data-ok>${escapeHtml(o.okText || '确定')}</button>
            <button type="button" class="win95-btn" data-cancel>${escapeHtml(o.cancelText || '取消')}</button>
          </div>
        `;
        const okBtn = shell.body.querySelector('[data-ok]');
        const cancelBtn = shell.body.querySelector('[data-cancel]');
        okBtn.addEventListener('click', () => {
          shell.close();
          resolve(true);
        });
        cancelBtn.addEventListener('click', () => {
          shell.close();
          resolve(false);
        });
        setTimeout(() => okBtn.focus(), 0);
      });
    },

    prompt(opts) {
      const o = opts || {};
      return new Promise((resolve) => {
        const shell = createModalShell(o.title || '输入', () => resolve(null));
        shell.body.innerHTML = `
          <div class="win95-dialog-row">
            ${o.icon ? `<div class="win95-dialog-icon">${window.Win95.icons.get(o.icon, 32)}</div>` : ''}
            <div class="win95-dialog-msg">${escapeHtml(o.message || '')}</div>
          </div>
          <input type="text" class="win95-field win95-dialog-input" value="${escapeHtml(o.defaultValue || '')}" />
          <div class="win95-dialog-actions">
            <button type="button" class="win95-btn default-btn" data-ok>${escapeHtml(o.okText || '确定')}</button>
            <button type="button" class="win95-btn" data-cancel>${escapeHtml(o.cancelText || '取消')}</button>
          </div>
        `;
        const input = shell.body.querySelector('input');
        const submit = () => {
          const val = input.value;
          shell.close();
          resolve(val);
        };
        shell.body.querySelector('[data-ok]').addEventListener('click', submit);
        shell.body.querySelector('[data-cancel]').addEventListener('click', () => {
          shell.close();
          resolve(null);
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          }
        });
        setTimeout(() => {
          input.focus();
          input.select();
        }, 0);
      });
    },

    filePicker(opts) {
      const o = opts || {};
      const mode = o.mode === 'save' ? 'save' : 'open';
      const vfs = window.Win95.vfs;
      let currentDir = vfs.normalizePath(o.initialDir || 'C:\\Desktop');

      return new Promise((resolve) => {
        const shell = createModalShell(
          o.title || (mode === 'save' ? '另存为' : '打开'),
          () => resolve(null)
        );
        shell.win.style.minWidth = '380px';

        shell.body.innerHTML = `
          <div style="display:flex;align-items:center;gap:6px;">
            <label style="white-space:nowrap;">位置(I):</label>
            <input type="text" class="win95-field" data-dir readonly style="flex:1;height:22px;padding:2px 5px;" />
            <button type="button" class="win95-btn" data-up style="min-width:52px;">向上</button>
          </div>
          <div class="win95-field win95-picker-list" data-list></div>
          <div style="display:flex;align-items:center;gap:6px;">
            <label style="white-space:nowrap;">文件名(N):</label>
            <input type="text" class="win95-field" data-filename style="flex:1;height:22px;padding:2px 5px;" value="${escapeHtml(o.defaultFileName || '')}" />
          </div>
          <div class="win95-dialog-actions">
            <button type="button" class="win95-btn default-btn" data-ok>${mode === 'save' ? '保存(S)' : '打开(O)'}</button>
            <button type="button" class="win95-btn" data-cancel>取消</button>
          </div>
        `;

        const dirInput = shell.body.querySelector('[data-dir]');
        const listEl = shell.body.querySelector('[data-list]');
        const nameInput = shell.body.querySelector('[data-filename]');
        const upBtn = shell.body.querySelector('[data-up]');

        function renderList() {
          dirInput.value = currentDir === 'C:' ? 'C:\\' : currentDir;
          upBtn.disabled = currentDir.toLowerCase() === 'c:';
          listEl.innerHTML = '';
          const entries = vfs.listDir(currentDir);
          for (const entry of entries) {
            if (o.filterExt && entry.type === 'file') {
              const exts = Array.isArray(o.filterExt) ? o.filterExt : [o.filterExt];
              const lower = entry.name.toLowerCase();
              if (!exts.some((ext) => lower.endsWith(ext.toLowerCase()))) continue;
            }
            const row = document.createElement('div');
            row.className = 'win95-picker-item';
            const iconName = entry.type === 'dir'
              ? 'folder'
              : (/\.(png|bmp)$/i.test(entry.name) ? 'imagefile' : 'textfile');
            row.innerHTML = `${window.Win95.icons.get(iconName, 16)}<span>${escapeHtml(entry.name)}</span>`;
            row.addEventListener('click', () => {
              listEl.querySelectorAll('.selected').forEach((el) => el.classList.remove('selected'));
              row.classList.add('selected');
              if (entry.type === 'file') {
                nameInput.value = entry.name;
              }
            });
            row.addEventListener('dblclick', () => {
              if (entry.type === 'dir') {
                currentDir = entry.path;
                renderList();
              } else {
                nameInput.value = entry.name;
                commit();
              }
            });
            listEl.appendChild(row);
          }
        }

        function commit() {
          let fname = nameInput.value.trim();
          if (!fname) return;
          if (mode === 'save' && o.defaultExt && !fname.includes('.')) {
            fname += o.defaultExt.startsWith('.') ? o.defaultExt : '.' + o.defaultExt;
          }
          const full = vfs.normalizePath(fname, currentDir);
          if (mode === 'open') {
            const st = vfs.stat(full);
            if (st && st.type === 'dir') {
              currentDir = st.path;
              nameInput.value = '';
              renderList();
              return;
            }
            if (!st) {
              dialog.alert({ title: '打开', message: `找不到文件“${fname}”。`, icon: 'warning' });
              return;
            }
          }
          shell.close();
          resolve(full);
        }

        upBtn.addEventListener('click', () => {
          const p = vfs.parentOf(currentDir);
          if (p) {
            currentDir = p;
            renderList();
          }
        });
        shell.body.querySelector('[data-ok]').addEventListener('click', commit);
        shell.body.querySelector('[data-cancel]').addEventListener('click', () => {
          shell.close();
          resolve(null);
        });
        nameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          }
        });

        renderList();
        setTimeout(() => {
          nameInput.focus();
          nameInput.select();
        }, 0);
      });
    },

    about(opts) {
      const o = opts || {};
      return new Promise((resolve) => {
        const shell = createModalShell(o.title || '关于 Windows 95', () => resolve());
        const lines = (o.lines || [
          'Microsoft Windows 95 模拟系统',
          '版本 4.00.950（纯 HTML + CSS + 原生 JS）',
          '版权所有 (C) 1995 Classic Retro Edition'
        ])
          .map((l) => `<div>${escapeHtml(l)}</div>`)
          .join('');
        shell.body.innerHTML = `
          <div class="win95-dialog-row">
            <div class="win95-dialog-icon">${window.Win95.icons.get(o.icon || 'win95-flag', 32)}</div>
            <div class="win95-dialog-msg">
              <div style="font-weight:bold;margin-bottom:4px;">${escapeHtml(o.appName || 'Windows 95')}</div>
              ${lines}
            </div>
          </div>
          <div class="win95-dialog-actions">
            <button type="button" class="win95-btn default-btn" data-ok>确定</button>
          </div>
        `;
        const okBtn = shell.body.querySelector('[data-ok]');
        okBtn.addEventListener('click', () => {
          shell.close();
          resolve();
        });
        setTimeout(() => okBtn.focus(), 0);
      });
    }
  };

  window.Win95.dialog = dialog;
})();
