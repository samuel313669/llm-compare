// Application bootstrap for MiniSheet.
(function () {
  function initMiniSheet() {
    const store = new MS.WorkbookStore();
    const saveStatusEl = document.getElementById('save-status');

    function setSaveStatus(text, stateClass) {
      if (!saveStatusEl) return;
      saveStatusEl.textContent = text;
      saveStatusEl.classList.remove('is-saving', 'is-saved', 'is-error');
      if (stateClass) {
        saveStatusEl.classList.add(stateClass);
      }
    }

    // Load persisted workbook from localStorage, or fall back to built-in budget demo
    let loadedSaved = false;
    if (MS.Storage && typeof MS.Storage.load === 'function') {
      try {
        const saved = MS.Storage.load();
        if (saved && typeof saved === 'object') {
          store.loadSnapshot(saved, { recordHistory: false, silent: true });
          loadedSaved = true;
          setSaveStatus('已从本地恢复', 'is-saved');
        }
      } catch (_) {
        // Ignore corrupted or unavailable storage and fall back to demo
      }
    }

    if (!loadedSaved && MS.Demo && typeof MS.Demo.createBudgetDemo === 'function') {
      try {
        const demoSnapshot = MS.Demo.createBudgetDemo();
        if (demoSnapshot) {
          store.loadSnapshot(demoSnapshot, { recordHistory: false, silent: true });
          setSaveStatus('示范表已就绪', 'is-saved');
        }
      } catch (_) {
        // Ignore demo init error if partially loaded
      }
    }

    const ui = new MS.GridUI(store);

    // Debounced auto-save to localStorage on data/layout/reset changes
    let hasPendingSave = false;
    const performSave = () => {
      hasPendingSave = false;
      if (!MS.Storage || typeof MS.Storage.save !== 'function') return;
      try {
        const ok = MS.Storage.save(store.toSnapshot());
        if (ok === false) {
          setSaveStatus('本地存储空间不足', 'is-error');
        } else {
          setSaveStatus('已自动保存', 'is-saved');
        }
      } catch (_) {
        setSaveStatus('自动保存不可用', 'is-error');
      }
    };

    const scheduleAutoSave =
      MS.Utils && typeof MS.Utils.debounce === 'function'
        ? MS.Utils.debounce(performSave, 260)
        : (() => {
            let timer = null;
            return () => {
              clearTimeout(timer);
              timer = setTimeout(performSave, 260);
            };
          })();

    store.subscribe((arg1) => {
      const type = typeof arg1 === 'string' ? arg1 : arg1 && arg1.type;
      if (type === 'cells' || type === 'colWidth' || type === 'reset') {
        if (MS.Storage && typeof MS.Storage.save === 'function') {
          hasPendingSave = true;
          setSaveStatus('正在保存...', 'is-saving');
          scheduleAutoSave();
        }
      }
    });

    window.addEventListener('beforeunload', () => {
      if (hasPendingSave) {
        performSave();
      }
    });

    // Expose clean handle for automated verification and debugging
    window.__MINISHEET__ = { store, ui, MS };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMiniSheet);
  } else {
    initMiniSheet();
  }
})();
