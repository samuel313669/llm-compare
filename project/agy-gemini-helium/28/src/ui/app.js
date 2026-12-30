(function (root) {
  'use strict';

  const MS = (root.MiniSheet = root.MiniSheet || {});
  const address = MS.address;
  const format = MS.format;
  const csv = MS.csv;
  const sample = MS.sample;
  const Workbook = MS.Workbook;

  const STORAGE_KEY = 'minisheet_v1_state';
  const DEFAULT_ROWS = 50;
  const DEFAULT_COLS = 26;
  const SAVE_DEBOUNCE_MS = 180;

  const TEXT_SWATCHES = [
    '#1e293b', '#475569', '#64748b', '#94a3b8', '#ffffff', '#000000',
    '#0f5132', '#107c41', '#15803d', '#1d4ed8', '#2563eb', '#0369a1',
    '#b91c1c', '#dc2626', '#c2410c', '#b45309', '#7e22ce', '#be185d',
  ];

  const BG_SWATCHES = [
    '#ffffff', '#f8fafc', '#f1f5f9', '#e2e8f0', '#fef9c3', '#fef3c7',
    '#dcfce7', '#edf7f1', '#d8efe2', '#e0f2fe', '#dbeafe', '#ede9fe',
    '#fee2e2', '#ffedd5', '#fce7f3', '#107c41', '#1e293b', '#0f5132',
  ];

  function createApp() {
    const wb = new Workbook({ rows: DEFAULT_ROWS, cols: DEFAULT_COLS });

    // DOM refs
    const els = {
      sheetTitle: document.getElementById('sheet-title'),
      saveStatus: document.getElementById('save-status'),
      saveStatusText: document.getElementById('save-status-text'),
      csvFileInput: document.getElementById('csv-file-input'),
      btnImportCsv: document.getElementById('btn-import-csv'),
      btnExportCsv: document.getElementById('btn-export-csv'),
      btnResetSample: document.getElementById('btn-reset-sample'),
      btnClearSheet: document.getElementById('btn-clear-sheet'),
      btnShortcuts: document.getElementById('btn-shortcuts'),
      btnUndo: document.getElementById('btn-undo'),
      btnRedo: document.getElementById('btn-redo'),
      btnCopy: document.getElementById('btn-copy'),
      btnPaste: document.getElementById('btn-paste'),
      btnBold: document.getElementById('btn-bold'),
      btnItalic: document.getElementById('btn-italic'),
      btnTextColor: document.getElementById('btn-text-color'),
      btnBgColor: document.getElementById('btn-bg-color'),
      textColorBar: document.getElementById('text-color-bar'),
      bgColorBar: document.getElementById('bg-color-bar'),
      btnAlignLeft: document.getElementById('btn-align-left'),
      btnAlignCenter: document.getElementById('btn-align-center'),
      btnAlignRight: document.getElementById('btn-align-right'),
      formatSelect: document.getElementById('format-select'),
      btnClearFormat: document.getElementById('btn-clear-format'),
      nameBox: document.getElementById('name-box'),
      formulaInput: document.getElementById('formula-input'),
      gridViewport: document.getElementById('grid-viewport'),
      gridStage: document.getElementById('grid-stage'),
      sheetTable: document.getElementById('sheet-table'),
      cellEditor: document.getElementById('cell-editor'),
      resizeGuide: document.getElementById('resize-guide'),
      sbMode: document.getElementById('sb-mode'),
      sbMsg: document.getElementById('sb-msg'),
      sbStats: document.getElementById('sb-stats'),
      sbDim: document.getElementById('sb-dim'),
      colorPopover: document.getElementById('color-popover'),
      cpTitle: document.getElementById('cp-title'),
      cpGrid: document.getElementById('cp-grid'),
      cpReset: document.getElementById('cp-reset'),
      cpCustom: document.getElementById('cp-custom'),
      shortcutsPopover: document.getElementById('shortcuts-popover'),
      toast: document.getElementById('toast'),
    };

    // Cached DOM lookup arrays
    const colEls = [];
    const colHeaderEls = [];
    const rowHeaderEls = [];
    const cellEls = []; // cellEls[r][c] = <td>
    const cellTextEls = []; // cellTextEls[r][c] = <div class="cell-text">

    // App state
    const state = {
      anchor: { row: 0, col: 0 },
      active: { row: 0, col: 0 },
      selectionEnd: { row: 0, col: 0 },
      isSelecting: false,
      selectingHeaderType: null, // 'col' | 'row' | null
      editing: null, // { row, col, source: 'cell'|'formula', originalRaw }
      isComposing: false,
      clipboard: null, // { mode: 'copy'|'cut', startRow, startCol, rows: [[{raw, style}]], tsv: '' }
      activeColorTarget: null, // 'color' | 'bg' | null
      resizing: null, // { col, startX, startWidth, currentWidth }
      saveTimer: null,
      toastTimer: null,
      currentSheetName: sample ? sample.SAMPLE_TITLE : 'MiniSheet',
      lastTextColor: '#1e293b',
      lastBgColor: '#fef9c3',
    };

    // Helper functions
    function clampRow(r) {
      return Math.max(0, Math.min(wb.rows - 1, r));
    }

    function clampCol(c) {
      return Math.max(0, Math.min(wb.cols - 1, c));
    }

    function getSelectionRange() {
      return address.normalizeRange(
        state.anchor.row,
        state.anchor.col,
        state.selectionEnd.row,
        state.selectionEnd.col
      );
    }

    function showToast(msg, duration = 2200) {
      if (!els.toast) return;
      els.toast.textContent = msg;
      els.toast.hidden = false;
      clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => {
        els.toast.hidden = true;
      }, duration);
    }

    function setSaveStatus(status, text) {
      if (els.saveStatus) {
        els.saveStatus.dataset.state = status;
      }
      if (els.saveStatusText) {
        els.saveStatusText.textContent = text;
      }
    }

    function saveToStorage(immediate = false) {
      clearTimeout(state.saveTimer);
      state.saveTimer = null;
      const performSave = () => {
        state.saveTimer = null;
        try {
          const payload = {
            ...wb.serialize(),
            meta: {
              title: state.currentSheetName,
              savedAt: Date.now(),
            },
          };
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
          setSaveStatus('saved', '已自动保存');
        } catch (_err) {
          setSaveStatus('error', '本地存储不可用');
        }
      };

      if (immediate) {
        performSave();
      } else {
        setSaveStatus('saving', '保存中…');
        state.saveTimer = setTimeout(performSave, SAVE_DEBOUNCE_MS);
      }
    }

    function loadInitialState() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.cells && typeof parsed.cells === 'object') {
            wb.loadState(parsed, { clearHistory: true });
            state.currentSheetName =
              (parsed.meta && typeof parsed.meta.title === 'string' && parsed.meta.title) ||
              '本地工作表';
            return true;
          }
        }
      } catch (_err) {
        // Fallback to sample sheet
      }
      const sampleState = sample.buildSampleState({ rows: DEFAULT_ROWS, cols: DEFAULT_COLS });
      wb.loadState(sampleState, { clearHistory: true });
      state.currentSheetName = sample.SAMPLE_TITLE;
      return false;
    }

    // Build table skeleton once (26 x 50 = 1,300 cells)
    function buildGridDOM() {
      const table = els.sheetTable;
      table.innerHTML = '';

      const colgroup = document.createElement('colgroup');
      const rowNumCol = document.createElement('col');
      rowNumCol.style.width = '48px';
      colgroup.appendChild(rowNumCol);

      colEls.length = 0;
      for (let c = 0; c < wb.cols; c++) {
        const colEl = document.createElement('col');
        colEl.id = `col-${c}`;
        colEl.style.width = `${wb.getColWidth(c)}px`;
        colgroup.appendChild(colEl);
        colEls.push(colEl);
      }
      table.appendChild(colgroup);

      const thead = document.createElement('thead');
      const headTr = document.createElement('tr');
      const corner = document.createElement('th');
      corner.className = 'corner-header';
      corner.id = 'corner-header';
      corner.title = '全选表格 (Ctrl+A)';
      corner.setAttribute('aria-label', '全选');
      headTr.appendChild(corner);

      colHeaderEls.length = 0;
      for (let c = 0; c < wb.cols; c++) {
        const th = document.createElement('th');
        th.className = 'col-header';
        th.dataset.col = String(c);
        const label = document.createElement('span');
        label.className = 'col-label';
        label.textContent = address.colIndexToLabel(c);
        const handle = document.createElement('div');
        handle.className = 'col-resize-handle';
        handle.dataset.col = String(c);
        handle.title = '拖拽调整列宽，双击自适应';
        th.appendChild(label);
        th.appendChild(handle);
        headTr.appendChild(th);
        colHeaderEls.push(th);
      }
      thead.appendChild(headTr);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      rowHeaderEls.length = 0;
      cellEls.length = 0;
      cellTextEls.length = 0;

      for (let r = 0; r < wb.rows; r++) {
        const tr = document.createElement('tr');
        const rth = document.createElement('th');
        rth.className = 'row-header';
        rth.dataset.row = String(r);
        rth.textContent = String(r + 1);
        tr.appendChild(rth);
        rowHeaderEls.push(rth);

        const rowCells = [];
        const rowTexts = [];
        for (let c = 0; c < wb.cols; c++) {
          const td = document.createElement('td');
          td.className = 'cell';
          td.dataset.row = String(r);
          td.dataset.col = String(c);
          td.setAttribute('role', 'gridcell');
          const textDiv = document.createElement('div');
          textDiv.className = 'cell-text';
          td.appendChild(textDiv);
          tr.appendChild(td);
          rowCells.push(td);
          rowTexts.push(textDiv);
        }
        cellEls.push(rowCells);
        cellTextEls.push(rowTexts);
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      syncTableWidth();

      if (els.sbDim) {
        els.sbDim.textContent = `${wb.cols}列 × ${wb.rows}行`;
      }
    }

    function syncTableWidth() {
      let total = 48;
      for (let c = 0; c < wb.cols; c++) {
        total += wb.getColWidth(c);
      }
      els.sheetTable.style.width = `${total}px`;
      els.gridStage.style.width = `${total}px`;
    }

    function applyColWidthsFromWorkbook() {
      for (let c = 0; c < wb.cols; c++) {
        if (colEls[c]) {
          colEls[c].style.width = `${wb.getColWidth(c)}px`;
        }
      }
      syncTableWidth();
    }

    function renderCell(r, c) {
      const td = cellEls[r] && cellEls[r][c];
      const textEl = cellTextEls[r] && cellTextEls[r][c];
      if (!td || !textEl) return;

      const comp = wb.getComputed(r, c);
      const style = wb.getStyle(r, c);
      const display = wb.getDisplayValue(r, c);

      textEl.textContent = display;

      // Reset dynamic inline style
      td.style.backgroundColor = style.bg || '';
      td.style.color = style.color || '';
      td.style.fontWeight = style.bold ? '700' : '';
      td.style.fontStyle = style.italic ? 'italic' : '';

      if (style.align) {
        td.style.textAlign = style.align;
      } else if (comp.type === 'number') {
        td.style.textAlign = 'right';
      } else if (comp.type === 'bool' || comp.isError) {
        td.style.textAlign = 'center';
      } else {
        td.style.textAlign = 'left';
      }

      td.classList.toggle('is-error', !!comp.isError);
      td.classList.toggle('is-numeric', comp.type === 'number');

      // Seamless banner border blending when neighboring cells share a non-white bg and right neighbor is empty
      if (style.bg && c + 1 < wb.cols) {
        const rightStyle = wb.getStyle(r, c + 1);
        const rightRaw = wb.getRaw(r, c + 1);
        if (rightRaw === '' && rightStyle.bg === style.bg) {
          td.style.borderRightColor = style.bg;
        } else {
          td.style.borderRightColor = '';
        }
      } else {
        td.style.borderRightColor = '';
      }

      // Overflow banner support: left-aligned text overflows over empty right neighbors
      const effectiveAlign = td.style.textAlign;
      const canOverflow =
        display.length > 0 &&
        effectiveAlign === 'left' &&
        !comp.isError &&
        c + 1 < wb.cols &&
        wb.getRaw(r, c + 1) === '';

      if (canOverflow) {
        let spanCols = 1;
        let maxW = wb.getColWidth(c);
        while (c + spanCols < wb.cols && wb.getRaw(r, c + spanCols) === '') {
          maxW += wb.getColWidth(c + spanCols);
          spanCols++;
          if (spanCols > 10) break;
        }
        td.classList.add('can-overflow');
        textEl.style.maxWidth = `${maxW - 4}px`;
      } else {
        td.classList.remove('can-overflow');
        textEl.style.maxWidth = '';
      }
    }

    function renderRowOverflow(r) {
      for (let c = 0; c < wb.cols; c++) {
        renderCell(r, c);
      }
    }

    function renderChangedCells(changedIds) {
      const touchedRows = new Set();
      for (let i = 0; i < changedIds.length; i++) {
        const p = address.parseCellId(changedIds[i]);
        if (p && wb.isInBounds(p.row, p.col)) {
          touchedRows.add(p.row);
        }
      }
      // Refresh affected cells' rows so neighbor overflow stays crisp
      touchedRows.forEach((r) => renderRowOverflow(r));
    }

    function renderAllCells() {
      applyColWidthsFromWorkbook();
      for (let r = 0; r < wb.rows; r++) {
        for (let c = 0; c < wb.cols; c++) {
          renderCell(r, c);
        }
      }
      if (els.sheetTitle) {
        els.sheetTitle.textContent = state.currentSheetName;
      }
    }

    // Track highlighted selection DOM nodes for fast clear
    let prevSelectedNodes = [];
    let prevCopiedNodes = [];

    function updateSelectionVisuals() {
      // Clear previous selection classes
      for (let i = 0; i < prevSelectedNodes.length; i++) {
        prevSelectedNodes[i].classList.remove(
          'is-selected',
          'is-active',
          'is-range-top',
          'is-range-bottom',
          'is-range-left',
          'is-range-right',
          'is-highlighted',
          'is-active-header'
        );
      }
      prevSelectedNodes = [];

      const rng = getSelectionRange();
      const act = state.active;

      for (let r = rng.startRow; r <= rng.endRow; r++) {
        const rh = rowHeaderEls[r];
        if (rh) {
          rh.classList.add('is-highlighted');
          if (r === act.row) rh.classList.add('is-active-header');
          prevSelectedNodes.push(rh);
        }
        for (let c = rng.startCol; c <= rng.endCol; c++) {
          const td = cellEls[r][c];
          td.classList.add('is-selected');
          if (r === rng.startRow) td.classList.add('is-range-top');
          if (r === rng.endRow) td.classList.add('is-range-bottom');
          if (c === rng.startCol) td.classList.add('is-range-left');
          if (c === rng.endCol) td.classList.add('is-range-right');
          if (r === act.row && c === act.col) td.classList.add('is-active');
          prevSelectedNodes.push(td);
        }
      }

      for (let c = rng.startCol; c <= rng.endCol; c++) {
        const ch = colHeaderEls[c];
        if (ch) {
          ch.classList.add('is-highlighted');
          if (c === act.col) ch.classList.add('is-active-header');
          prevSelectedNodes.push(ch);
        }
      }

      syncHeaderUI();
      updateStatusStats(rng);
    }

    function updateCopyVisuals() {
      for (let i = 0; i < prevCopiedNodes.length; i++) {
        prevCopiedNodes[i].classList.remove(
          'is-copied',
          'is-copy-top',
          'is-copy-bottom',
          'is-copy-left',
          'is-copy-right'
        );
      }
      prevCopiedNodes = [];

      const clip = state.clipboard;
      if (!clip || !clip.rows.length) {
        if (els.sbMsg) els.sbMsg.textContent = '';
        return;
      }

      const r1 = clip.startRow;
      const c1 = clip.startCol;
      const r2 = clip.startRow + clip.rows.length - 1;
      const c2 = clip.startCol + clip.rows[0].length - 1;

      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const td = cellEls[r] && cellEls[r][c];
          if (!td) continue;
          td.classList.add('is-copied');
          if (r === r1) td.classList.add('is-copy-top');
          if (r === r2) td.classList.add('is-copy-bottom');
          if (c === c1) td.classList.add('is-copy-left');
          if (c === c2) td.classList.add('is-copy-right');
          prevCopiedNodes.push(td);
        }
      }

      if (els.sbMsg) {
        const label = address.formatRangeId(r1, c1, r2, c2);
        els.sbMsg.textContent = clip.mode === 'cut' ? `已剪切 ${label}` : `已复制 ${label}`;
      }
    }

    function syncHeaderUI() {
      const rng = getSelectionRange();
      const act = state.active;

      if (els.nameBox && document.activeElement !== els.nameBox) {
        if (rng.startRow === rng.endRow && rng.startCol === rng.endCol) {
          els.nameBox.value = address.formatCellId(act.row, act.col);
        } else {
          els.nameBox.value = address.formatRangeId(
            rng.startRow,
            rng.startCol,
            rng.endRow,
            rng.endCol
          );
        }
      }

      if (els.formulaInput && !state.editing) {
        els.formulaInput.value = wb.getRaw(act.row, act.col);
      }

      const style = wb.getStyle(act.row, act.col);
      const comp = wb.getComputed(act.row, act.col);

      els.btnBold.classList.toggle('is-active', !!style.bold);
      els.btnItalic.classList.toggle('is-active', !!style.italic);

      const effectiveAlign =
        style.align || (comp.type === 'number' ? 'right' : comp.type === 'bool' ? 'center' : 'left');
      els.btnAlignLeft.classList.toggle('is-active', effectiveAlign === 'left');
      els.btnAlignCenter.classList.toggle('is-active', effectiveAlign === 'center');
      els.btnAlignRight.classList.toggle('is-active', effectiveAlign === 'right');

      els.formatSelect.value = style.format || 'general';
      els.textColorBar.style.backgroundColor = style.color || state.lastTextColor;
      els.bgColorBar.style.backgroundColor = style.bg || state.lastBgColor;

      els.btnUndo.disabled = !wb.canUndo();
      els.btnRedo.disabled = !wb.canRedo();
    }

    function updateStatusStats(rng) {
      if (!els.sbStats) return;
      const cellCount = (rng.endRow - rng.startRow + 1) * (rng.endCol - rng.startCol + 1);
      if (cellCount <= 1) {
        els.sbStats.innerHTML = '';
        return;
      }

      let nonEmpty = 0;
      let numCount = 0;
      let sum = 0;
      let min = Infinity;
      let max = -Infinity;

      for (let r = rng.startRow; r <= rng.endRow; r++) {
        for (let c = rng.startCol; c <= rng.endCol; c++) {
          const comp = wb.getComputed(r, c);
          if (comp.type !== 'empty') nonEmpty++;
          if (comp.type === 'number' && Number.isFinite(comp.value)) {
            numCount++;
            sum += comp.value;
            if (comp.value < min) min = comp.value;
            if (comp.value > max) max = comp.value;
          }
        }
      }

      if (nonEmpty === 0) {
        els.sbStats.innerHTML = '';
        return;
      }

      const items = [`<span>计数: <strong>${nonEmpty}</strong></span>`];
      if (numCount > 0) {
        items.push(`<span>数值: <strong>${numCount}</strong></span>`);
        items.push(`<span>求和: <strong>${format.formatStatValue(sum)}</strong></span>`);
        items.push(`<span>平均: <strong>${format.formatStatValue(sum / numCount)}</strong></span>`);
        items.push(`<span>最小: <strong>${format.formatStatValue(min)}</strong></span>`);
        items.push(`<span>最大: <strong>${format.formatStatValue(max)}</strong></span>`);
      }
      els.sbStats.innerHTML = items.join('');
    }

    function scrollCellIntoView(row, col) {
      const td = cellEls[row] && cellEls[row][col];
      if (!td) return;
      const vp = els.gridViewport;
      const headerH = 26;
      const headerW = 48;

      const cellLeft = td.offsetLeft;
      const cellTop = td.offsetTop;
      const cellRight = cellLeft + td.offsetWidth;
      const cellBottom = cellTop + td.offsetHeight;

      if (cellLeft - headerW < vp.scrollLeft) {
        vp.scrollLeft = Math.max(0, cellLeft - headerW);
      } else if (cellRight > vp.scrollLeft + vp.clientWidth) {
        vp.scrollLeft = cellRight - vp.clientWidth;
      }

      if (cellTop - headerH < vp.scrollTop) {
        vp.scrollTop = Math.max(0, cellTop - headerH);
      } else if (cellBottom > vp.scrollTop + vp.clientHeight) {
        vp.scrollTop = cellBottom - vp.clientHeight;
      }
    }

    function scrollActiveIntoView() {
      scrollCellIntoView(state.active.row, state.active.col);
    }

    function setSelection(r, c, options) {
      const opts = options || {};
      const row = clampRow(r);
      const col = clampCol(c);
      if (opts.extend) {
        state.active = { row, col };
        state.selectionEnd = { row, col };
      } else {
        state.anchor = { row, col };
        state.active = { row, col };
        state.selectionEnd = { row, col };
      }
      updateSelectionVisuals();
      if (opts.scroll !== false) scrollActiveIntoView();
    }

    // Inline cell editor positioning & lifecycle
    function positionCellEditor(r, c) {
      const td = cellEls[r] && cellEls[r][c];
      if (!td) return;
      const editor = els.cellEditor;
      editor.style.left = `${td.offsetLeft}px`;
      editor.style.top = `${td.offsetTop}px`;
      const baseWidth = Math.max(td.offsetWidth, 88);
      editor.style.minWidth = `${baseWidth}px`;
      editor.style.width = `${baseWidth}px`;
      editor.style.height = `${td.offsetHeight}px`;
    }

    function autoGrowCellEditor() {
      if (!state.editing || state.editing.source !== 'cell') return;
      const editor = els.cellEditor;
      const td = cellEls[state.editing.row][state.editing.col];
      const baseWidth = td.offsetWidth;
      const charEst = editor.value.length * 8.5 + 24;
      const maxWidth = Math.max(baseWidth, Math.min(480, els.gridStage.clientWidth - td.offsetLeft - 8));
      editor.style.width = `${Math.max(baseWidth, Math.min(maxWidth, charEst))}px`;
    }

    function startEditing(initialText, options) {
      const opts = options || {};
      const source = opts.source || 'cell';
      const { row, col } = state.active;
      const originalRaw = wb.getRaw(row, col);

      state.editing = { row, col, source, originalRaw };
      if (els.sbMode) els.sbMode.textContent = '编辑中';

      const val = initialText !== undefined ? initialText : originalRaw;
      els.formulaInput.value = val;

      if (source === 'formula') {
        els.cellEditor.hidden = true;
        if (document.activeElement !== els.formulaInput) {
          els.formulaInput.focus();
        }
        if (opts.selectAll) {
          els.formulaInput.select();
        } else if (opts.caretEnd) {
          const len = val.length;
          els.formulaInput.setSelectionRange(len, len);
        }
      } else {
        scrollActiveIntoView();
        positionCellEditor(row, col);
        els.cellEditor.value = val;
        els.cellEditor.hidden = false;
        autoGrowCellEditor();
        els.cellEditor.focus();
        if (opts.selectAll) {
          els.cellEditor.select();
        } else {
          const len = val.length;
          els.cellEditor.setSelectionRange(len, len);
        }
      }
    }

    function commitEdit(options) {
      if (!state.editing) return;
      const opts = options || {};
      const { row, col, source, originalRaw } = state.editing;
      const nextRaw = source === 'formula' ? els.formulaInput.value : els.cellEditor.value;

      state.editing = null;
      els.cellEditor.hidden = true;
      if (els.sbMode) els.sbMode.textContent = '就绪';

      if (nextRaw !== originalRaw) {
        const res = wb.setCellRaw(row, col, nextRaw);
        renderChangedCells(res.changedIds);
        saveToStorage(false);
      }

      if (opts.moveRow || opts.moveCol) {
        setSelection(row + (opts.moveRow || 0), col + (opts.moveCol || 0));
      } else {
        updateSelectionVisuals();
      }

      if (opts.refocusGrid !== false) {
        els.gridViewport.focus({ preventScroll: true });
      }
    }

    function cancelEdit() {
      if (!state.editing) return;
      const { originalRaw } = state.editing;
      state.editing = null;
      els.cellEditor.hidden = true;
      els.formulaInput.value = originalRaw;
      if (els.sbMode) els.sbMode.textContent = '就绪';
      syncHeaderUI();
      els.gridViewport.focus({ preventScroll: true });
    }

    // Mutations
    function applyStyleToSelection(stylePatch, replace = false) {
      if (state.editing) commitEdit({ refocusGrid: false });
      const rng = getSelectionRange();
      const res = wb.setRangeStyle(
        rng.startRow,
        rng.startCol,
        rng.endRow,
        rng.endCol,
        stylePatch,
        { replace }
      );
      renderChangedCells(res.changedIds);
      syncHeaderUI();
      saveToStorage(false);
      els.gridViewport.focus({ preventScroll: true });
    }

    function toggleStyleFlag(flag) {
      const style = wb.getStyle(state.active.row, state.active.col);
      applyStyleToSelection({ [flag]: style[flag] ? null : true });
    }

    function clearSelectedCells() {
      const rng = getSelectionRange();
      const res = wb.clearRange(rng.startRow, rng.startCol, rng.endRow, rng.endCol);
      if (res.changedIds.length > 0) {
        renderChangedCells(res.changedIds);
        syncHeaderUI();
        updateStatusStats(rng);
        saveToStorage(false);
      }
    }

    function doUndo() {
      if (state.editing) cancelEdit();
      if (wb.undo()) {
        renderAllCells();
        updateSelectionVisuals();
        saveToStorage(false);
        showToast('已撤销');
      }
    }

    function doRedo() {
      if (state.editing) cancelEdit();
      if (wb.redo()) {
        renderAllCells();
        updateSelectionVisuals();
        saveToStorage(false);
        showToast('已重做');
      }
    }

    // Clipboard
    function copySelection(mode = 'copy') {
      if (state.editing) commitEdit({ refocusGrid: false });
      const rng = getSelectionRange();
      const rows = [];
      const tsvLines = [];

      for (let r = rng.startRow; r <= rng.endRow; r++) {
        const rowData = [];
        const tsvCols = [];
        for (let c = rng.startCol; c <= rng.endCol; c++) {
          rowData.push({
            raw: wb.getRaw(r, c),
            style: wb.getStyle(r, c),
          });
          tsvCols.push(wb.getDisplayValue(r, c).replace(/[\r\n\t]/g, ' '));
        }
        rows.push(rowData);
        tsvLines.push(tsvCols.join('\t'));
      }

      const tsv = tsvLines.join('\n');
      state.clipboard = {
        mode,
        startRow: rng.startRow,
        startCol: rng.startCol,
        rows,
        tsv,
      };
      updateCopyVisuals();

      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(tsv).catch(() => {
          // Safe fallback on file:// or denied clipboard permission
        });
      }

      showToast(mode === 'cut' ? '已剪切选区' : '已复制选区');
    }

    function pasteInternalClipboard() {
      const clip = state.clipboard;
      if (!clip || !clip.rows.length) return false;

      const rng = getSelectionRange();
      const srcH = clip.rows.length;
      const srcW = clip.rows[0].length;
      const dstStartR = state.active.row;
      const dstStartC = state.active.col;

      const updates = [];
      const overwritten = new Set();

      // Single copied cell pasted into multi-cell selection fills the entire range
      const isSingleFill =
        clip.mode === 'copy' &&
        srcH === 1 &&
        srcW === 1 &&
        (rng.endRow > rng.startRow || rng.endCol > rng.startCol);

      if (isSingleFill) {
        const cell = clip.rows[0][0];
        for (let r = rng.startRow; r <= rng.endRow; r++) {
          for (let c = rng.startCol; c <= rng.endCol; c++) {
            const shifted = address.shiftFormulaReferences(
              cell.raw,
              r - clip.startRow,
              c - clip.startCol,
              wb.rows,
              wb.cols
            );
            updates.push({ row: r, col: c, raw: shifted, style: cell.style, replaceStyle: true });
          }
        }
      } else {
        for (let dr = 0; dr < srcH; dr++) {
          for (let dc = 0; dc < srcW; dc++) {
            const dstR = dstStartR + dr;
            const dstC = dstStartC + dc;
            if (!wb.isInBounds(dstR, dstC)) continue;
            const cell = clip.rows[dr][dc];
            const srcR = clip.startRow + dr;
            const srcC = clip.startCol + dc;
            const nextRaw =
              clip.mode === 'cut'
                ? cell.raw
                : address.shiftFormulaReferences(
                    cell.raw,
                    dstR - srcR,
                    dstC - srcC,
                    wb.rows,
                    wb.cols
                  );
            updates.push({
              row: dstR,
              col: dstC,
              raw: nextRaw,
              style: cell.style,
              replaceStyle: true,
            });
            overwritten.add(address.formatCellId(dstR, dstC));
          }
        }
      }

      if (clip.mode === 'cut') {
        for (let dr = 0; dr < srcH; dr++) {
          for (let dc = 0; dc < srcW; dc++) {
            const srcR = clip.startRow + dr;
            const srcC = clip.startCol + dc;
            const id = address.formatCellId(srcR, srcC);
            if (!overwritten.has(id)) {
              updates.push({ row: srcR, col: srcC, raw: '', style: {}, replaceStyle: true });
            }
          }
        }
        state.clipboard = null;
      }

      if (updates.length > 0) {
        const res = wb.batchSetCells(updates);
        renderChangedCells(res.changedIds);
        if (!isSingleFill) {
          state.anchor = { row: dstStartR, col: dstStartC };
          state.active = { row: dstStartR, col: dstStartC };
          state.selectionEnd = {
            row: clampRow(dstStartR + srcH - 1),
            col: clampCol(dstStartC + srcW - 1),
          };
        }
        updateSelectionVisuals();
        updateCopyVisuals();
        saveToStorage(false);
        showToast('已粘贴');
      }
      return true;
    }

    function pasteExternalTsv(text) {
      if (!text) return false;
      const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
      const updates = [];
      const baseR = state.active.row;
      const baseC = state.active.col;
      let maxW = 0;

      for (let dr = 0; dr < lines.length; dr++) {
        const cols = lines[dr].split('\t');
        if (cols.length > maxW) maxW = cols.length;
        for (let dc = 0; dc < cols.length; dc++) {
          const r = baseR + dr;
          const c = baseC + dc;
          if (wb.isInBounds(r, c)) {
            updates.push({ row: r, col: c, raw: cols[dc] });
          }
        }
      }
      if (updates.length === 0) return false;
      const res = wb.batchSetCells(updates);
      renderChangedCells(res.changedIds);
      state.anchor = { row: baseR, col: baseC };
      state.active = { row: baseR, col: baseC };
      state.selectionEnd = {
        row: clampRow(baseR + lines.length - 1),
        col: clampCol(baseC + Math.max(0, maxW - 1)),
      };
      updateSelectionVisuals();
      saveToStorage(false);
      showToast('已粘贴文本');
      return true;
    }

    // Color picker popover
    function openColorPopover(target, anchorBtn) {
      if (!els.colorPopover.hidden && state.activeColorTarget === target) {
        closeColorPopover();
        return;
      }
      closeShortcutsPopover();
      state.activeColorTarget = target;
      els.cpTitle.textContent = target === 'color' ? '文字颜色' : '背景高亮色';
      const swatches = target === 'color' ? TEXT_SWATCHES : BG_SWATCHES;
      const currentStyle = wb.getStyle(state.active.row, state.active.col);
      const currentVal = currentStyle[target] || (target === 'color' ? state.lastTextColor : state.lastBgColor);

      els.cpGrid.innerHTML = '';
      for (let i = 0; i < swatches.length; i++) {
        const hex = swatches[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cp-swatch';
        btn.style.backgroundColor = hex;
        btn.title = hex;
        btn.setAttribute('aria-label', hex);
        if (currentVal && currentVal.toLowerCase() === hex.toLowerCase()) {
          btn.classList.add('is-selected');
        }
        btn.addEventListener('click', () => {
          applyPickedColor(target, hex);
        });
        els.cpGrid.appendChild(btn);
      }

      els.cpCustom.value = /^#[0-9a-fA-F]{6}$/.test(currentVal) ? currentVal : '#107c41';

      const rect = anchorBtn.getBoundingClientRect();
      els.colorPopover.style.left = `${Math.min(window.innerWidth - 208, Math.max(8, rect.left))}px`;
      els.colorPopover.style.top = `${rect.bottom + 6}px`;
      els.colorPopover.hidden = false;
    }

    function applyPickedColor(target, hex) {
      if (target === 'color') {
        state.lastTextColor = hex;
      } else {
        state.lastBgColor = hex;
      }
      applyStyleToSelection({ [target]: hex });
      closeColorPopover();
    }

    function closeColorPopover() {
      els.colorPopover.hidden = true;
      state.activeColorTarget = null;
    }

    function toggleShortcutsPopover() {
      closeColorPopover();
      const willShow = els.shortcutsPopover.hidden;
      if (willShow) {
        const rect = els.btnShortcuts.getBoundingClientRect();
        els.shortcutsPopover.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
        els.shortcutsPopover.style.top = `${rect.bottom + 6}px`;
      }
      els.shortcutsPopover.hidden = !willShow;
    }

    function closeShortcutsPopover() {
      els.shortcutsPopover.hidden = true;
    }

    // Column auto-fit measurement
    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    function autoFitColumn(col) {
      measureCtx.font = "12.5px 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif";
      let maxW = 56;
      for (let r = 0; r < wb.rows; r++) {
        const text = wb.getDisplayValue(r, col);
        if (!text) continue;
        // Skip very long banner strings occupying row 1/2 so columns stay balanced
        if (text.length > 26 && col === 0 && r <= 1) continue;
        const style = wb.getStyle(r, col);
        measureCtx.font = `${style.bold ? '700 ' : ''}12.5px 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif`;
        const w = measureCtx.measureText(text).width + 24;
        if (w > maxW) maxW = w;
      }
      const clamped = Math.max(56, Math.min(360, Math.ceil(maxW)));
      if (wb.setColWidth(col, clamped)) {
        colEls[col].style.width = `${clamped}px`;
        renderAllCells();
        updateSelectionVisuals();
        saveToStorage(false);
        showToast(`列 ${address.colIndexToLabel(col)} 宽度已自适应`);
      }
    }

    // CSV export / import
    function handleExportCsv() {
      if (state.editing) commitEdit({ refocusGrid: false });
      const content = csv.exportWorkbook(wb, { bom: true, mode: 'value' });
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${state.currentSheetName || 'minisheet'}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('已导出 CSV 文件');
    }

    function handleImportCsvFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const res = csv.importIntoWorkbook(wb, text, { startRow: 0, startCol: 0, replace: true });
        if (res.rowCount === 0) {
          showToast('CSV 文件为空');
          return;
        }
        state.currentSheetName = file.name.replace(/\.csv$/i, '') || '导入表格';
        renderAllCells();
        setSelection(0, 0);
        saveToStorage(true);
        const suffix = res.truncated ? '（超出网格部分已截断）' : '';
        showToast(`已导入 ${res.rowCount} 行 × ${res.colCount} 列${suffix}`);
      };
      reader.onerror = () => {
        showToast('读取 CSV 文件失败');
      };
      reader.readAsText(file, 'utf-8');
    }

    // Event bindings
    function bindEvents() {
      // Corner select all
      els.sheetTable.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        closeColorPopover();
        closeShortcutsPopover();

        const resizeHandle = e.target.closest('.col-resize-handle');
        if (resizeHandle) {
          e.preventDefault();
          e.stopPropagation();
          if (state.editing) commitEdit({ refocusGrid: false });
          const col = Number(resizeHandle.dataset.col);
          const startWidth = wb.getColWidth(col);
          state.resizing = { col, startX: e.clientX, startWidth, currentWidth: startWidth };
          const guideLeft = colHeaderEls[col].offsetLeft + startWidth;
          els.resizeGuide.style.left = `${guideLeft}px`;
          els.resizeGuide.hidden = false;
          document.body.style.cursor = 'col-resize';
          return;
        }

        const corner = e.target.closest('#corner-header');
        if (corner) {
          e.preventDefault();
          if (state.editing) commitEdit({ refocusGrid: false });
          state.anchor = { row: 0, col: 0 };
          state.active = { row: 0, col: 0 };
          state.selectionEnd = { row: wb.rows - 1, col: wb.cols - 1 };
          updateSelectionVisuals();
          els.gridViewport.focus({ preventScroll: true });
          return;
        }

        const colHdr = e.target.closest('.col-header');
        if (colHdr) {
          e.preventDefault();
          if (state.editing) commitEdit({ refocusGrid: false });
          const col = Number(colHdr.dataset.col);
          state.isSelecting = true;
          state.selectingHeaderType = 'col';
          if (e.shiftKey) {
            state.selectionEnd = { row: wb.rows - 1, col };
          } else {
            state.anchor = { row: 0, col };
            state.active = { row: 0, col };
            state.selectionEnd = { row: wb.rows - 1, col };
          }
          updateSelectionVisuals();
          els.gridViewport.focus({ preventScroll: true });
          return;
        }

        const rowHdr = e.target.closest('.row-header');
        if (rowHdr) {
          e.preventDefault();
          if (state.editing) commitEdit({ refocusGrid: false });
          const row = Number(rowHdr.dataset.row);
          state.isSelecting = true;
          state.selectingHeaderType = 'row';
          if (e.shiftKey) {
            state.selectionEnd = { row, col: wb.cols - 1 };
          } else {
            state.anchor = { row, col: 0 };
            state.active = { row, col: 0 };
            state.selectionEnd = { row, col: wb.cols - 1 };
          }
          updateSelectionVisuals();
          els.gridViewport.focus({ preventScroll: true });
          return;
        }

        const td = e.target.closest('.cell');
        if (td) {
          e.preventDefault();
          if (state.editing) commitEdit({ refocusGrid: false });
          const r = Number(td.dataset.row);
          const c = Number(td.dataset.col);
          state.isSelecting = true;
          state.selectingHeaderType = null;
          if (e.shiftKey) {
            state.selectionEnd = { row: r, col: c };
            updateSelectionVisuals();
          } else {
            setSelection(r, c, { scroll: false });
          }
          els.gridViewport.focus({ preventScroll: true });
        }
      });

      els.sheetTable.addEventListener('dblclick', (e) => {
        const resizeHandle = e.target.closest('.col-resize-handle');
        if (resizeHandle) {
          e.stopPropagation();
          autoFitColumn(Number(resizeHandle.dataset.col));
          return;
        }
        const td = e.target.closest('.cell');
        if (td) {
          const r = Number(td.dataset.row);
          const c = Number(td.dataset.col);
          setSelection(r, c, { scroll: false });
          startEditing(wb.getRaw(r, c), { source: 'cell' });
        }
      });

      document.addEventListener('mousemove', (e) => {
        if (state.resizing) {
          const { col, startX, startWidth } = state.resizing;
          const nextW = Math.max(44, Math.min(600, Math.round(startWidth + (e.clientX - startX))));
          state.resizing.currentWidth = nextW;
          colEls[col].style.width = `${nextW}px`;
          let totalW = 48;
          for (let ci = 0; ci < wb.cols; ci++) {
            totalW += ci === col ? nextW : wb.getColWidth(ci);
          }
          els.sheetTable.style.width = `${totalW}px`;
          els.gridStage.style.width = `${totalW}px`;
          els.resizeGuide.style.left = `${colHeaderEls[col].offsetLeft + nextW}px`;
          return;
        }

        if (!state.isSelecting) return;
        const target = document.elementFromPoint(e.clientX, e.clientY);
        if (!target) return;

        if (state.selectingHeaderType === 'col') {
          const colHdr = target.closest('.col-header');
          if (colHdr) {
            const col = Number(colHdr.dataset.col);
            state.selectionEnd = { row: wb.rows - 1, col };
            updateSelectionVisuals();
          }
        } else if (state.selectingHeaderType === 'row') {
          const rowHdr = target.closest('.row-header');
          if (rowHdr) {
            const row = Number(rowHdr.dataset.row);
            state.selectionEnd = { row, col: wb.cols - 1 };
            updateSelectionVisuals();
          }
        } else {
          const td = target.closest('.cell');
          if (td) {
            const r = Number(td.dataset.row);
            const c = Number(td.dataset.col);
            if (r !== state.selectionEnd.row || c !== state.selectionEnd.col) {
              state.selectionEnd = { row: r, col: c };
              updateSelectionVisuals();
            }
          }
        }
      });

      document.addEventListener('mouseup', () => {
        if (state.resizing) {
          const { col, currentWidth } = state.resizing;
          state.resizing = null;
          els.resizeGuide.hidden = true;
          document.body.style.cursor = '';
          if (wb.setColWidth(col, currentWidth)) {
            renderAllCells();
            updateSelectionVisuals();
            saveToStorage(false);
          }
        }
        state.isSelecting = false;
        state.selectingHeaderType = null;
      });

      // Cell editor events
      els.cellEditor.addEventListener('compositionstart', () => {
        state.isComposing = true;
      });
      els.cellEditor.addEventListener('compositionend', () => {
        state.isComposing = false;
        els.formulaInput.value = els.cellEditor.value;
        autoGrowCellEditor();
      });
      els.cellEditor.addEventListener('input', () => {
        if (state.editing && state.editing.source === 'cell') {
          els.formulaInput.value = els.cellEditor.value;
          autoGrowCellEditor();
        }
      });
      els.cellEditor.addEventListener('keydown', (e) => {
        if (state.isComposing || e.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          commitEdit({ moveRow: e.shiftKey ? -1 : 1 });
        } else if (e.key === 'Tab') {
          e.preventDefault();
          commitEdit({ moveCol: e.shiftKey ? -1 : 1 });
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelEdit();
        }
      });

      // Formula bar events
      els.formulaInput.addEventListener('focus', () => {
        if (!state.editing) {
          startEditing(wb.getRaw(state.active.row, state.active.col), { source: 'formula' });
        }
      });
      els.formulaInput.addEventListener('compositionstart', () => {
        state.isComposing = true;
      });
      els.formulaInput.addEventListener('compositionend', () => {
        state.isComposing = false;
      });
      els.formulaInput.addEventListener('input', () => {
        if (state.editing && state.editing.source === 'cell') {
          els.cellEditor.value = els.formulaInput.value;
          autoGrowCellEditor();
        }
      });
      els.formulaInput.addEventListener('keydown', (e) => {
        if (state.isComposing || e.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          commitEdit({ moveRow: e.shiftKey ? -1 : 1 });
        } else if (e.key === 'Tab') {
          e.preventDefault();
          commitEdit({ moveCol: e.shiftKey ? -1 : 1 });
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelEdit();
        }
      });

      // Name box jump
      els.nameBox.addEventListener('focus', () => {
        if (state.editing) commitEdit({ refocusGrid: false });
        els.nameBox.select();
      });
      els.nameBox.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const raw = els.nameBox.value.trim();
          const rng = address.parseRange(raw);
          if (rng && wb.isInBounds(rng.startRow, rng.startCol) && wb.isInBounds(rng.endRow, rng.endCol)) {
            state.anchor = { row: rng.startRow, col: rng.startCol };
            state.active = { row: rng.startRow, col: rng.startCol };
            state.selectionEnd = { row: rng.endRow, col: rng.endCol };
            updateSelectionVisuals();
            scrollActiveIntoView();
            els.gridViewport.focus({ preventScroll: true });
            return;
          }
          const cell = address.parseCellId(raw);
          if (cell && wb.isInBounds(cell.row, cell.col)) {
            setSelection(cell.row, cell.col);
            els.gridViewport.focus({ preventScroll: true });
            return;
          }
          showToast(`无效单元格地址: ${raw}`);
          els.nameBox.select();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          syncHeaderUI();
          els.gridViewport.focus({ preventScroll: true });
        }
      });
      els.nameBox.addEventListener('blur', () => {
        syncHeaderUI();
      });

      // Main grid keyboard navigation & shortcuts
      els.gridViewport.addEventListener('compositionstart', () => {
        if (!state.editing) {
          startEditing('', { source: 'cell' });
          state.isComposing = true;
        }
      });

      els.gridViewport.addEventListener('keydown', (e) => {
        if (state.editing) return;
        const target = e.target;
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT'
        ) {
          return;
        }

        const mod = e.ctrlKey || e.metaKey;
        const key = e.key;

        // Ctrl/Cmd shortcuts
        if (mod) {
          const lower = key.toLowerCase();
          if (lower === 'z') {
            e.preventDefault();
            if (e.shiftKey) doRedo();
            else doUndo();
            return;
          }
          if (lower === 'y') {
            e.preventDefault();
            doRedo();
            return;
          }
          if (lower === 'c') {
            e.preventDefault();
            copySelection('copy');
            return;
          }
          if (lower === 'x') {
            e.preventDefault();
            copySelection('cut');
            return;
          }
          if (lower === 'v') {
            // If we have an internal clipboard, handle immediately; also allow native paste event fallback
            if (state.clipboard) {
              e.preventDefault();
              pasteInternalClipboard();
            }
            return;
          }
          if (lower === 'b') {
            e.preventDefault();
            toggleStyleFlag('bold');
            return;
          }
          if (lower === 'i') {
            e.preventDefault();
            toggleStyleFlag('italic');
            return;
          }
          if (lower === 'a') {
            e.preventDefault();
            state.anchor = { row: 0, col: 0 };
            state.active = { row: 0, col: 0 };
            state.selectionEnd = { row: wb.rows - 1, col: wb.cols - 1 };
            updateSelectionVisuals();
            return;
          }
          return;
        }

        if (e.altKey) return;

        // Navigation keys
        if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
          e.preventDefault();
          const dr = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
          const dc = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
          if (e.shiftKey) {
            state.selectionEnd = {
              row: clampRow(state.selectionEnd.row + dr),
              col: clampCol(state.selectionEnd.col + dc),
            };
            updateSelectionVisuals();
            scrollCellIntoView(state.selectionEnd.row, state.selectionEnd.col);
          } else {
            setSelection(state.active.row + dr, state.active.col + dc);
          }
          return;
        }

        if (key === 'Tab') {
          e.preventDefault();
          setSelection(state.active.row, state.active.col + (e.shiftKey ? -1 : 1));
          return;
        }

        if (key === 'Enter') {
          e.preventDefault();
          setSelection(state.active.row + (e.shiftKey ? -1 : 1), state.active.col);
          return;
        }

        if (key === 'F2') {
          e.preventDefault();
          startEditing(wb.getRaw(state.active.row, state.active.col), { source: 'cell' });
          return;
        }

        if (key === 'Delete' || key === 'Backspace') {
          e.preventDefault();
          clearSelectedCells();
          return;
        }

        if (key === 'Escape') {
          if (state.clipboard) {
            state.clipboard = null;
            updateCopyVisuals();
          }
          closeColorPopover();
          closeShortcutsPopover();
          return;
        }

        // Direct typing overwrite (printable char)
        if (key.length === 1) {
          e.preventDefault();
          startEditing(key, { source: 'cell' });
          return;
        }

        // IME composition start fallback
        if (key === 'Process' || e.keyCode === 229) {
          startEditing('', { source: 'cell' });
        }
      });

      // Native paste event (handles external TSV/text paste when internal clipboard is empty)
      document.addEventListener('paste', (e) => {
        const activeEl = document.activeElement;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
        ) {
          return;
        }
        if (state.editing) return;
        const text = e.clipboardData && e.clipboardData.getData('text/plain');
        if (state.clipboard && (!text || text === state.clipboard.tsv)) {
          e.preventDefault();
          pasteInternalClipboard();
        } else if (text) {
          e.preventDefault();
          pasteExternalTsv(text);
        }
      });

      // Toolbar actions (prevent mousedown focus steal on buttons)
      const keepFocusButtons = [
        els.btnUndo, els.btnRedo, els.btnCopy, els.btnPaste,
        els.btnBold, els.btnItalic, els.btnTextColor, els.btnBgColor,
        els.btnAlignLeft, els.btnAlignCenter, els.btnAlignRight, els.btnClearFormat,
      ];
      keepFocusButtons.forEach((btn) => {
        if (!btn) return;
        btn.addEventListener('mousedown', (e) => e.preventDefault());
      });

      els.btnUndo.addEventListener('click', doUndo);
      els.btnRedo.addEventListener('click', doRedo);
      els.btnCopy.addEventListener('click', () => {
        copySelection('copy');
        els.gridViewport.focus({ preventScroll: true });
      });
      els.btnPaste.addEventListener('click', () => {
        if (!pasteInternalClipboard()) {
          showToast('剪贴板为空，请先复制单元格 (Ctrl+C)');
        }
        els.gridViewport.focus({ preventScroll: true });
      });
      els.btnBold.addEventListener('click', () => toggleStyleFlag('bold'));
      els.btnItalic.addEventListener('click', () => toggleStyleFlag('italic'));
      els.btnTextColor.addEventListener('click', () => openColorPopover('color', els.btnTextColor));
      els.btnBgColor.addEventListener('click', () => openColorPopover('bg', els.btnBgColor));
      els.btnAlignLeft.addEventListener('click', () => applyStyleToSelection({ align: 'left' }));
      els.btnAlignCenter.addEventListener('click', () => applyStyleToSelection({ align: 'center' }));
      els.btnAlignRight.addEventListener('click', () => applyStyleToSelection({ align: 'right' }));
      els.formatSelect.addEventListener('change', () => {
        const val = els.formatSelect.value;
        applyStyleToSelection({ format: val === 'general' ? null : val });
      });
      els.btnClearFormat.addEventListener('click', () => {
        applyStyleToSelection({}, true);
        showToast('已清除选中区域格式');
      });

      // Color popover controls
      els.cpReset.addEventListener('click', () => {
        if (state.activeColorTarget) {
          applyStyleToSelection({ [state.activeColorTarget]: null });
        }
        closeColorPopover();
      });
      els.cpCustom.addEventListener('input', () => {
        if (state.activeColorTarget) {
          const hex = els.cpCustom.value;
          if (state.activeColorTarget === 'color') state.lastTextColor = hex;
          else state.lastBgColor = hex;
          applyStyleToSelection({ [state.activeColorTarget]: hex });
        }
      });

      // Header actions
      els.btnExportCsv.addEventListener('click', handleExportCsv);
      els.btnImportCsv.addEventListener('click', () => {
        els.csvFileInput.value = '';
        els.csvFileInput.click();
      });
      els.csvFileInput.addEventListener('change', () => {
        const file = els.csvFileInput.files && els.csvFileInput.files[0];
        handleImportCsvFile(file);
      });
      els.btnResetSample.addEventListener('click', () => {
        if (state.editing) cancelEdit();
        wb.pushHistory();
        const sampleState = sample.buildSampleState({ rows: DEFAULT_ROWS, cols: DEFAULT_COLS });
        wb.loadState(sampleState, { preserveStacks: true });
        state.currentSheetName = sample.SAMPLE_TITLE;
        state.clipboard = null;
        renderAllCells();
        updateCopyVisuals();
        setSelection(0, 0);
        saveToStorage(true);
        showToast('已恢复个人月度收支预算示范表（可按 Ctrl+Z 撤销）');
      });
      els.btnClearSheet.addEventListener('click', () => {
        if (state.editing) cancelEdit();
        wb.resetEmpty({ recordHistory: true });
        state.currentSheetName = '未命名表格';
        state.clipboard = null;
        renderAllCells();
        updateCopyVisuals();
        setSelection(0, 0);
        saveToStorage(true);
        showToast('已清空表格（可按 Ctrl+Z 撤销）');
      });
      els.btnShortcuts.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleShortcutsPopover();
      });

      // Close popovers on outside click
      document.addEventListener('click', (e) => {
        if (
          !els.colorPopover.hidden &&
          !els.colorPopover.contains(e.target) &&
          !els.btnTextColor.contains(e.target) &&
          !els.btnBgColor.contains(e.target)
        ) {
          closeColorPopover();
        }
        if (
          !els.shortcutsPopover.hidden &&
          !els.shortcutsPopover.contains(e.target) &&
          !els.btnShortcuts.contains(e.target)
        ) {
          closeShortcutsPopover();
        }
      });

      window.addEventListener('beforeunload', () => {
        if (state.saveTimer !== null) {
          saveToStorage(true);
        }
      });
    }

    // Boot
    loadInitialState();
    buildGridDOM();
    renderAllCells();
    bindEvents();
    setSelection(12, 2, { scroll: false }); // Start gracefully on C13 (dining actual) or A1? Actually C13 invites instant editing, or C5 / A1! Wait: C13 highlights the overspent dining row and immediately shows live numeric input! Let's start on C13!
    els.gridViewport.focus({ preventScroll: true });
    setSaveStatus('saved', '已自动保存');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createApp);
  } else {
    createApp();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
