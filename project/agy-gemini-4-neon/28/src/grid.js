// Interactive Spreadsheet Grid UI Controller for MiniSheet.
(function () {
  const ERROR_TOOLTIPS = {
    '#CYCLE!': '循环引用错误：公式存在直接或间接自引用',
    '#DIV/0!': '除零错误：分母不能为 0',
    '#ERROR!': '公式语法或引用错误',
    '#REF!': '无效的单元格引用',
    '#NAME?': '无法识别的函数名或名称',
    '#VALUE!': '值类型错误：参数或运算数无效',
  };

  const DEFAULT_HINT = '双击或按 F2 编辑 · Enter 确认 · Ctrl+Z 撤销';
  const FORMULA_REF_TRIGGER_RE = /[=(,+\-*\/<>:&^]\s*$/;
  const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

  const STAT_FORMATTER = new Intl.NumberFormat('zh-CN', {
    maximumFractionDigits: 4,
  });

  function formatStatNumber(num) {
    if (typeof num !== 'number' || !Number.isFinite(num)) return '0';
    // Guard against IEEE-754 display noise like 0.30000000000000004
    const cleaned = Math.abs(num) < 1e-12 ? 0 : Number(num.toPrecision(12));
    return STAT_FORMATTER.format(cleaned);
  }

  class GridUI {
    constructor(store) {
      this.store = store;

      this.el = {
        app: document.getElementById('app'),
        saveStatus: document.getElementById('save-status'),
        btnDemo: document.getElementById('btn-demo'),
        btnClearSheet: document.getElementById('btn-clear-sheet'),
        btnImportCsv: document.getElementById('btn-import-csv'),
        btnExportCsv: document.getElementById('btn-export-csv'),
        csvFileInput: document.getElementById('csv-file-input'),
        btnHelp: document.getElementById('btn-help'),

        toolbar: document.getElementById('toolbar'),
        btnUndo: document.getElementById('btn-undo'),
        btnRedo: document.getElementById('btn-redo'),
        btnBold: document.getElementById('btn-bold'),
        btnItalic: document.getElementById('btn-italic'),
        btnAlignLeft: document.getElementById('btn-align-left'),
        btnAlignCenter: document.getElementById('btn-align-center'),
        btnAlignRight: document.getElementById('btn-align-right'),

        btnTextColor: document.getElementById('btn-text-color'),
        textColorBar: document.getElementById('text-color-bar'),
        inputTextColor: document.getElementById('input-text-color'),
        paletteTextColor: document.getElementById('palette-text-color'),

        btnBgColor: document.getElementById('btn-bg-color'),
        bgColorBar: document.getElementById('bg-color-bar'),
        inputBgColor: document.getElementById('input-bg-color'),
        paletteBgColor: document.getElementById('palette-bg-color'),

        selectNumFmt: document.getElementById('select-numfmt'),
        btnFmtCurrency: document.getElementById('btn-fmt-currency'),
        btnFmtPercent: document.getElementById('btn-fmt-percent'),
        btnClearFormat: document.getElementById('btn-clear-format'),

        formulaBar: document.getElementById('formula-bar'),
        nameBox: document.getElementById('name-box'),
        formulaInput: document.getElementById('formula-input'),

        gridContainer: document.getElementById('grid-container'),
        table: document.getElementById('sheet-table'),
        colgroup: document.getElementById('sheet-colgroup'),
        thead: document.getElementById('sheet-thead'),
        tbody: document.getElementById('sheet-tbody'),
        cellEditor: document.getElementById('cell-editor'),

        statusBar: document.getElementById('status-bar'),
        statusMode: document.getElementById('status-mode'),
        statusHint: document.getElementById('status-hint'),
        statusStats: document.getElementById('status-stats'),

        helpModal: document.getElementById('help-modal'),
        btnCloseHelp: document.getElementById('btn-close-help'),
        toastContainer: document.getElementById('toast-container'),
      };

      // Fast DOM lookup caches
      this.cellEls = new Map();
      this.colHeaderEls = [];
      this.rowHeaderEls = [];
      this.colEls = [];

      // Incremental selection & clipboard highlight trackers
      this.prevSelectedIds = [];
      this.prevActiveCols = [];
      this.prevActiveRows = [];
      this.prevClipboardIds = [];

      // Interaction states
      this.editing = null;
      this.isComposing = false;
      this.isDraggingSelection = false;
      this.dragMode = null; // 'cell' | 'col' | 'row' | null
      this.formulaRefDrag = null;
      this.resizing = null;
      this.lastCopiedTsv = null;
      this.lastTextColor = '#1e293b';
      this.lastBgColor = '#fef08a';
      this.hintTimer = null;
      this._measureCtx = null;

      if (this.el.gridContainer && !this.el.gridContainer.hasAttribute('tabindex')) {
        this.el.gridContainer.setAttribute('tabindex', '0');
      }

      this.renderGridStructure();
      this.bindEvents();
      this.subscribeToStore();

      // Initial full sync
      this.renderAllCells();
      this.renderAllColWidths();
      this.renderSelection({ scrollIntoView: false });
      this.renderClipboard();
      this.syncToolbarState();
      this.renderStatusStats();
      this.focusGrid();
    }

    // =========================================================================
    // 1. Grid DOM Structure Rendering
    // =========================================================================

    renderGridStructure() {
      const { rows, cols } = this.store;
      const { colToLetter, toCellId } = MS.Utils;

      this.cellEls.clear();
      this.colHeaderEls = new Array(cols);
      this.rowHeaderEls = new Array(rows);
      this.colEls = new Array(cols);
      this.prevSelectedIds = [];
      this.prevActiveCols = [];
      this.prevActiveRows = [];
      this.prevClipboardIds = [];

      // <colgroup>
      const colFrag = document.createDocumentFragment();
      const rowHeaderCol = document.createElement('col');
      rowHeaderCol.className = 'row-header-col';
      rowHeaderCol.style.width = '48px';
      colFrag.appendChild(rowHeaderCol);

      for (let c = 0; c < cols; c++) {
        const colEl = document.createElement('col');
        colEl.dataset.col = String(c);
        colEl.style.width = `${this.store.getColWidth(c)}px`;
        this.colEls[c] = colEl;
        colFrag.appendChild(colEl);
      }
      this.el.colgroup.textContent = '';
      this.el.colgroup.appendChild(colFrag);

      // <thead>
      const headTr = document.createElement('tr');
      const cornerTh = document.createElement('th');
      cornerTh.className = 'corner-header';
      cornerTh.title = '全选 (Ctrl+A)';
      cornerTh.setAttribute('aria-label', '全选');
      headTr.appendChild(cornerTh);

      for (let c = 0; c < cols; c++) {
        const th = document.createElement('th');
        th.className = 'col-header';
        th.dataset.col = String(c);

        const label = document.createElement('span');
        label.className = 'col-header-label';
        label.textContent = colToLetter(c);

        const handle = document.createElement('div');
        handle.className = 'col-resize-handle';
        handle.dataset.col = String(c);
        handle.title = '拖拽调整列宽，双击自动适应';

        th.appendChild(label);
        th.appendChild(handle);
        this.colHeaderEls[c] = th;
        headTr.appendChild(th);
      }
      this.el.thead.textContent = '';
      this.el.thead.appendChild(headTr);

      // <tbody>
      const bodyFrag = document.createDocumentFragment();
      for (let r = 0; r < rows; r++) {
        const tr = document.createElement('tr');
        tr.dataset.row = String(r);

        const rowTh = document.createElement('th');
        rowTh.className = 'row-header';
        rowTh.dataset.row = String(r);
        rowTh.textContent = String(r + 1);
        this.rowHeaderEls[r] = rowTh;
        tr.appendChild(rowTh);

        for (let c = 0; c < cols; c++) {
          const id = toCellId(r, c);
          const td = document.createElement('td');
          td.className = 'grid-cell';
          td.dataset.row = String(r);
          td.dataset.col = String(c);
          td.dataset.id = id;
          this.cellEls.set(id, td);
          tr.appendChild(td);
        }

        bodyFrag.appendChild(tr);
      }
      this.el.tbody.textContent = '';
      this.el.tbody.appendChild(bodyFrag);

      this.updateTableWidth();
    }

    updateTableWidth() {
      if (!this.el.table) return;
      let total = 48;
      for (let c = 0; c < this.store.cols; c++) {
        total += this.store.getColWidth(c);
      }
      this.el.table.style.width = `${total}px`;
    }

    renderColWidth(col) {
      const colEl = this.colEls[col];
      if (!colEl) return;
      colEl.style.width = `${this.store.getColWidth(col)}px`;
      this.updateTableWidth();
    }

    renderAllColWidths() {
      for (let c = 0; c < this.store.cols; c++) {
        const colEl = this.colEls[c];
        if (colEl) {
          colEl.style.width = `${this.store.getColWidth(c)}px`;
        }
      }
      this.updateTableWidth();
    }

    // =========================================================================
    // 2. Cell Rendering
    // =========================================================================

    renderCell(id) {
      const td = this.cellEls.get(id);
      if (!td) return;

      const cell = this.store.getCell(id);
      const formatted = MS.Format.formatCellDisplay(cell);
      MS.Format.applyStyleToCellEl(td, cell, formatted);

      td.textContent = formatted.text;

      if (formatted.isError) {
        td.title =
          ERROR_TOOLTIPS[formatted.errorCode] ||
          ERROR_TOOLTIPS[formatted.text] ||
          '公式计算错误';
      } else {
        td.title = '';
      }
    }

    renderAllCells() {
      for (const id of this.cellEls.keys()) {
        this.renderCell(id);
      }
    }

    // =========================================================================
    // 3. Selection, Sticky Header Highlighting, Formula Bar & Toolbar Sync
    // =========================================================================

    renderSelection(opts = {}) {
      const { scrollIntoView = true } = opts;
      const { toCellId, rangeToLabel } = MS.Utils;

      // Clear only previously highlighted elements for 60fps cursor movement
      for (let i = 0; i < this.prevSelectedIds.length; i++) {
        const td = this.cellEls.get(this.prevSelectedIds[i]);
        if (td) {
          td.classList.remove(
            'cell-active',
            'cell-selected',
            'sel-top',
            'sel-bottom',
            'sel-left',
            'sel-right'
          );
        }
      }
      for (let i = 0; i < this.prevActiveCols.length; i++) {
        const th = this.colHeaderEls[this.prevActiveCols[i]];
        if (th) th.classList.remove('header-active');
      }
      for (let i = 0; i < this.prevActiveRows.length; i++) {
        const th = this.rowHeaderEls[this.prevActiveRows[i]];
        if (th) th.classList.remove('header-active');
      }

      this.prevSelectedIds = [];
      this.prevActiveCols = [];
      this.prevActiveRows = [];

      const range = this.store.getSelectionRange();
      const activeId = this.store.getActiveCellId();
      const focus = this.store.selection && this.store.selection.focus
        ? this.store.selection.focus
        : { row: range.startRow, col: range.startCol };

      for (let r = range.startRow; r <= range.endRow; r++) {
        for (let c = range.startCol; c <= range.endCol; c++) {
          const id = toCellId(r, c);
          const td = this.cellEls.get(id);
          if (!td) continue;

          td.classList.add('cell-selected');
          if (id === activeId) td.classList.add('cell-active');
          if (r === range.startRow) td.classList.add('sel-top');
          if (r === range.endRow) td.classList.add('sel-bottom');
          if (c === range.startCol) td.classList.add('sel-left');
          if (c === range.endCol) td.classList.add('sel-right');
          this.prevSelectedIds.push(id);
        }
      }

      for (let c = range.startCol; c <= range.endCol; c++) {
        const th = this.colHeaderEls[c];
        if (th) {
          th.classList.add('header-active');
          this.prevActiveCols.push(c);
        }
      }
      for (let r = range.startRow; r <= range.endRow; r++) {
        const th = this.rowHeaderEls[r];
        if (th) {
          th.classList.add('header-active');
          this.prevActiveRows.push(r);
        }
      }

      if (scrollIntoView) {
        this.ensureCellVisible(focus.row, focus.col);
      }

      if (this.el.nameBox && document.activeElement !== this.el.nameBox) {
        this.el.nameBox.value = rangeToLabel(range);
      }

      if (this.el.formulaInput && !this.editing) {
        const activeCell = this.store.getCell(activeId);
        this.el.formulaInput.value =
          activeCell && activeCell.raw != null ? String(activeCell.raw) : '';
      }

      this.syncToolbarState();
      this.renderStatusStats();
    }

    ensureCellVisible(row, col) {
      const container = this.el.gridContainer;
      if (!container) return;

      const id = MS.Utils.toCellId(row, col);
      const td = this.cellEls.get(id);
      if (!td) return;

      const containerRect = container.getBoundingClientRect();
      const tdRect = td.getBoundingClientRect();
      const headerHeight = this.el.thead ? this.el.thead.offsetHeight : 28;
      const cornerEl = this.el.thead && this.el.thead.querySelector('.corner-header');
      const rowHeaderWidth = cornerEl ? cornerEl.offsetWidth : 48;

      const visibleTop = containerRect.top + container.clientTop + headerHeight;
      const visibleBottom = containerRect.top + container.clientTop + container.clientHeight;
      const visibleLeft = containerRect.left + container.clientLeft + rowHeaderWidth;
      const visibleRight = containerRect.left + container.clientLeft + container.clientWidth;

      if (tdRect.top < visibleTop) {
        container.scrollTop -= visibleTop - tdRect.top;
      } else if (tdRect.bottom > visibleBottom) {
        container.scrollTop += tdRect.bottom - visibleBottom;
      }

      if (tdRect.left < visibleLeft) {
        container.scrollLeft -= visibleLeft - tdRect.left;
      } else if (tdRect.right > visibleRight) {
        container.scrollLeft += tdRect.right - visibleRight;
      }
    }

    syncToolbarState() {
      const activeId = this.store.getActiveCellId();
      const cell = this.store.getCell(activeId);
      const style = (cell && cell.style) || {};

      if (this.el.btnUndo) {
        this.el.btnUndo.disabled = !this.store.canUndo();
      }
      if (this.el.btnRedo) {
        this.el.btnRedo.disabled = !this.store.canRedo();
      }

      const isBold = Boolean(style.bold);
      const isItalic = Boolean(style.italic);
      if (this.el.btnBold) {
        this.el.btnBold.classList.toggle('active', isBold);
        this.el.btnBold.setAttribute('aria-pressed', String(isBold));
      }
      if (this.el.btnItalic) {
        this.el.btnItalic.classList.toggle('active', isItalic);
        this.el.btnItalic.setAttribute('aria-pressed', String(isItalic));
      }

      const align = style.align || '';
      const alignMap = [
        [this.el.btnAlignLeft, 'left'],
        [this.el.btnAlignCenter, 'center'],
        [this.el.btnAlignRight, 'right'],
      ];
      for (const [btn, value] of alignMap) {
        if (!btn) continue;
        const active = align === value;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      }

      const textColor = style.color || this.lastTextColor;
      if (this.el.textColorBar) {
        this.el.textColorBar.style.backgroundColor = textColor;
      }
      if (this.el.inputTextColor && HEX_COLOR_RE.test(textColor)) {
        this.el.inputTextColor.value = textColor;
      }

      const bgColor = style.bg || this.lastBgColor;
      if (this.el.bgColorBar) {
        this.el.bgColorBar.style.backgroundColor = bgColor;
      }
      if (this.el.inputBgColor && HEX_COLOR_RE.test(bgColor)) {
        this.el.inputBgColor.value = bgColor;
      }

      const numFmt = style.numFmt || 'general';
      if (this.el.selectNumFmt) {
        this.el.selectNumFmt.value = numFmt;
      }
      if (this.el.btnFmtCurrency) {
        const isCurr = numFmt === 'currency';
        this.el.btnFmtCurrency.classList.toggle('active', isCurr);
        this.el.btnFmtCurrency.setAttribute('aria-pressed', String(isCurr));
      }
      if (this.el.btnFmtPercent) {
        const isPct = numFmt === 'percent';
        this.el.btnFmtPercent.classList.toggle('active', isPct);
        this.el.btnFmtPercent.setAttribute('aria-pressed', String(isPct));
      }
    }

    renderStatusStats() {
      if (!this.el.statusStats || typeof this.store.getSelectionStats !== 'function') {
        return;
      }

      const range = this.store.getSelectionRange();
      const totalSelected =
        (range.endRow - range.startRow + 1) * (range.endCol - range.startCol + 1);
      const stats = this.store.getSelectionStats() || {};

      const count = stats.count != null ? stats.count : (stats.nonEmptyCount || 0);
      const numericCount =
        stats.numericCount != null ? stats.numericCount : (stats.numberCount || 0);
      const sum = stats.sum;
      const avg = stats.avg != null ? stats.avg : stats.average;

      if (numericCount > 0 && typeof sum === 'number' && Number.isFinite(sum)) {
        const items = [
          ['计数:', String(count)],
          ['求和:', formatStatNumber(sum)],
        ];
        if (typeof avg === 'number' && Number.isFinite(avg)) {
          items.push(['平均:', formatStatNumber(avg)]);
        }
        this.renderStatItems(items);
      } else if (totalSelected > 1 && count > 0) {
        this.renderStatItems([['计数:', String(count)]]);
      } else {
        this.el.statusStats.textContent = '';
      }
    }

    renderStatItems(items) {
      const el = this.el.statusStats;
      el.textContent = '';
      for (let i = 0; i < items.length; i++) {
        if (i > 0) {
          const sep = document.createElement('span');
          sep.className = 'stat-sep';
          sep.textContent = ' | ';
          el.appendChild(sep);
        }
        const wrap = document.createElement('span');
        wrap.className = 'stat-item';
        const label = document.createElement('span');
        label.className = 'stat-label';
        label.textContent = items[i][0] + ' ';
        const value = document.createElement('span');
        value.className = 'stat-value';
        value.textContent = items[i][1];
        wrap.appendChild(label);
        wrap.appendChild(value);
        el.appendChild(wrap);
      }
    }

    // =========================================================================
    // 4. Clipboard Marquee
    // =========================================================================

    renderClipboard() {
      for (let i = 0; i < this.prevClipboardIds.length; i++) {
        const td = this.cellEls.get(this.prevClipboardIds[i]);
        if (td) {
          td.classList.remove(
            'copy-top',
            'copy-bottom',
            'copy-left',
            'copy-right',
            'cut-source'
          );
        }
      }
      this.prevClipboardIds = [];

      const cb = this.store.clipboard;
      if (!cb) return;

      const range = cb.range || (typeof cb.startRow === 'number' ? cb : null);
      if (!range) return;

      const { toCellId } = MS.Utils;
      for (let r = range.startRow; r <= range.endRow; r++) {
        for (let c = range.startCol; c <= range.endCol; c++) {
          const id = toCellId(r, c);
          const td = this.cellEls.get(id);
          if (!td) continue;

          if (r === range.startRow) td.classList.add('copy-top');
          if (r === range.endRow) td.classList.add('copy-bottom');
          if (c === range.startCol) td.classList.add('copy-left');
          if (c === range.endCol) td.classList.add('copy-right');
          if (cb.isCut) td.classList.add('cut-source');
          this.prevClipboardIds.push(id);
        }
      }
    }

    // =========================================================================
    // 5. Inline Cell Editing & Formula Bar Sync
    // =========================================================================

    positionCellEditor(td) {
      const container = this.el.gridContainer;
      const editor = this.el.cellEditor;
      if (!container || !editor || !td) return;

      const containerRect = container.getBoundingClientRect();
      const tdRect = td.getBoundingClientRect();

      const left =
        tdRect.left - containerRect.left - container.clientLeft + container.scrollLeft;
      const top =
        tdRect.top - containerRect.top - container.clientTop + container.scrollTop;
      const baseWidth = Math.max(tdRect.width, 120);
      const height = tdRect.height;

      editor.dataset.baseWidth = String(baseWidth);
      editor.style.left = `${left}px`;
      editor.style.top = `${top}px`;
      editor.style.minWidth = `${baseWidth}px`;
      editor.style.width = `${baseWidth}px`;
      editor.style.height = `${height}px`;
    }

    adjustCellEditorWidth() {
      const editor = this.el.cellEditor;
      if (!editor || editor.hidden) return;
      const baseWidth = Number(editor.dataset.baseWidth) || 120;
      const textWidth = this.measureTextWidth(editor.value, false) + 28;
      const targetWidth = MS.Utils.clamp(Math.ceil(textWidth), baseWidth, 460);
      editor.style.width = `${targetWidth}px`;
    }

    startEditing(id, opts = {}) {
      const { mode = 'edit', initialChar = '', source = 'cell' } = opts;
      const coord = MS.Utils.parseCellId(id);
      if (!coord) return;

      const td = this.cellEls.get(id);
      if (!td) return;

      this.closeColorPopovers();
      this.ensureCellVisible(coord.row, coord.col);

      const cell = this.store.getCell(id);
      const initialRaw = cell && cell.raw != null ? String(cell.raw) : '';
      const startValue = mode === 'replace' ? initialChar : initialRaw;

      this.editing = {
        id,
        row: coord.row,
        col: coord.col,
        initialRaw,
        source,
      };

      const editor = this.el.cellEditor;
      editor.value = startValue;
      editor.hidden = false;
      editor.classList.add('active');
      this.positionCellEditor(td);
      this.adjustCellEditorWidth();

      if (this.el.formulaInput) {
        this.el.formulaInput.value = startValue;
      }

      this.setMode('编辑中', true);

      if (source === 'cell') {
        editor.focus({ preventScroll: true });
        const len = startValue.length;
        try {
          editor.setSelectionRange(len, len);
        } catch (_) {
          // Ignore selection range errors on unsupported inputs
        }
      }
    }

    commitEditing(moveDelta = null) {
      if (!this.editing) return;

      const { id, source } = this.editing;
      const value =
        source === 'formula' && this.el.formulaInput
          ? this.el.formulaInput.value
          : this.el.cellEditor.value;

      this.editing = null;
      this.formulaRefDrag = null;
      this.isComposing = false;

      if (this.el.cellEditor) {
        this.el.cellEditor.hidden = true;
        this.el.cellEditor.classList.remove('active');
      }

      this.setMode('就绪', false);

      this.store.setCellRaw(id, value);

      if (moveDelta) {
        this.store.moveSelection(moveDelta.dRow, moveDelta.dCol, false);
      } else {
        // Ensure formula bar reflects stored active raw value even when unchanged
        const activeId = this.store.getActiveCellId();
        const activeCell = this.store.getCell(activeId);
        if (this.el.formulaInput) {
          this.el.formulaInput.value =
            activeCell && activeCell.raw != null ? String(activeCell.raw) : '';
        }
      }

      this.focusGrid();
    }

    cancelEditing() {
      if (!this.editing) return;

      this.editing = null;
      this.formulaRefDrag = null;
      this.isComposing = false;

      if (this.el.cellEditor) {
        this.el.cellEditor.hidden = true;
        this.el.cellEditor.classList.remove('active');
      }

      const activeId = this.store.getActiveCellId();
      const activeCell = this.store.getCell(activeId);
      if (this.el.formulaInput) {
        this.el.formulaInput.value =
          activeCell && activeCell.raw != null ? String(activeCell.raw) : '';
      }

      this.setMode('就绪', false);
      this.focusGrid();
    }

    tryInsertFormulaRefOnClick(e, row, col, clickedId) {
      if (!this.editing) return false;

      const activeInput =
        this.editing.source === 'formula' && this.el.formulaInput
          ? this.el.formulaInput
          : this.el.cellEditor;
      if (!activeInput) return false;

      const val = activeInput.value;
      if (!val.startsWith('=')) return false;

      const selStart =
        typeof activeInput.selectionStart === 'number'
          ? activeInput.selectionStart
          : val.length;
      const selEnd =
        typeof activeInput.selectionEnd === 'number'
          ? activeInput.selectionEnd
          : val.length;
      const beforeCaret = val.slice(0, selStart);

      if (!FORMULA_REF_TRIGGER_RE.test(beforeCaret)) {
        return false;
      }

      e.preventDefault();
      const nextVal = val.slice(0, selStart) + clickedId + val.slice(selEnd);
      const nextPos = selStart + clickedId.length;

      this.el.cellEditor.value = nextVal;
      if (this.el.formulaInput) {
        this.el.formulaInput.value = nextVal;
      }
      this.adjustCellEditorWidth();

      activeInput.focus({ preventScroll: true });
      try {
        activeInput.setSelectionRange(nextPos, nextPos);
      } catch (_) {
        // Ignore
      }

      this.formulaRefDrag = {
        startRow: row,
        startCol: col,
        insertStart: selStart,
        insertEnd: nextPos,
        inputEl: activeInput,
      };
      return true;
    }

    // =========================================================================
    // 6. Store Subscription
    // =========================================================================

    subscribeToStore() {
      this.store.subscribe((arg1, arg2) => {
        const type = typeof arg1 === 'string' ? arg1 : arg1 && arg1.type;
        const detail = typeof arg1 === 'string' ? arg2 || {} : arg1 || {};

        switch (type) {
          case 'cells': {
            const ids = detail.affectedCells || detail.ids || detail.changedIds;
            if (ids && typeof ids[Symbol.iterator] === 'function') {
              for (const id of ids) {
                this.renderCell(id);
              }
            } else {
              this.renderAllCells();
            }
            if (!this.editing && this.el.formulaInput) {
              const activeCell = this.store.getCell(this.store.getActiveCellId());
              this.el.formulaInput.value =
                activeCell && activeCell.raw != null ? String(activeCell.raw) : '';
            }
            this.syncToolbarState();
            this.renderStatusStats();
            break;
          }
          case 'selection': {
            this.renderSelection();
            break;
          }
          case 'clipboard': {
            this.renderClipboard();
            break;
          }
          case 'colWidth': {
            if (typeof detail.col === 'number') {
              this.renderColWidth(detail.col);
            } else if (Array.isArray(detail.cols) && detail.cols.length > 0) {
              for (let i = 0; i < detail.cols.length; i++) {
                this.renderColWidth(detail.cols[i]);
              }
            } else {
              this.renderAllColWidths();
            }
            this.syncToolbarState();
            break;
          }
          case 'history': {
            this.syncToolbarState();
            break;
          }
          case 'reset':
          case 'load':
          default: {
            if (
              this.colHeaderEls.length !== this.store.cols ||
              this.rowHeaderEls.length !== this.store.rows
            ) {
              this.renderGridStructure();
            }
            this.renderAllCells();
            this.renderAllColWidths();
            this.renderSelection({ scrollIntoView: false });
            this.renderClipboard();
            this.syncToolbarState();
            this.renderStatusStats();
            break;
          }
        }
      });
    }

    // =========================================================================
    // 7. Event Binding (Mouse, Keyboard, Resize, Toolbar, File, Modal)
    // =========================================================================

    bindEvents() {
      this.bindGridMouseEvents();
      this.bindEditorAndFormulaEvents();
      this.bindNameBoxEvents();
      this.bindKeyboardAndClipboardEvents();
      this.bindToolbarEvents();
      this.bindHeaderActionEvents();
      this.bindModalEvents();
    }

    bindGridMouseEvents() {
      const table = this.el.table;

      table.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;

        // 1. Column resize handle
        const resizeHandle = e.target.closest('.col-resize-handle');
        if (resizeHandle) {
          e.preventDefault();
          e.stopPropagation();
          if (this.editing) this.commitEditing();
          this.closeColorPopovers();

          const col = Number(resizeHandle.dataset.col);
          const beforeWidth = this.store.getColWidth(col);
          this.resizing = {
            col,
            startX: e.clientX,
            beforeWidth,
            currentWidth: beforeWidth,
            handle: resizeHandle,
          };
          resizeHandle.classList.add('resizing');
          document.body.classList.add('col-resizing');
          return;
        }

        // 2. Corner header -> select all
        const cornerTh = e.target.closest('.corner-header');
        if (cornerTh) {
          e.preventDefault();
          if (this.editing) this.commitEditing();
          this.closeColorPopovers();
          this.store.setSelection(
            { row: 0, col: 0 },
            { row: this.store.rows - 1, col: this.store.cols - 1 }
          );
          this.focusGrid();
          return;
        }

        // 3. Column header -> select entire column(s)
        const colTh = e.target.closest('th.col-header');
        if (colTh) {
          e.preventDefault();
          if (this.editing) this.commitEditing();
          this.closeColorPopovers();
          const col = Number(colTh.dataset.col);
          if (e.shiftKey) {
            const anchorCol = this.store.selection.anchor.col;
            this.store.setSelection(
              { row: 0, col: anchorCol },
              { row: this.store.rows - 1, col }
            );
          } else {
            this.store.setSelection(
              { row: 0, col },
              { row: this.store.rows - 1, col }
            );
            this.dragMode = 'col';
            this.isDraggingSelection = true;
          }
          this.focusGrid();
          return;
        }

        // 4. Row header -> select entire row(s)
        const rowTh = e.target.closest('th.row-header');
        if (rowTh) {
          e.preventDefault();
          if (this.editing) this.commitEditing();
          this.closeColorPopovers();
          const row = Number(rowTh.dataset.row);
          if (e.shiftKey) {
            const anchorRow = this.store.selection.anchor.row;
            this.store.setSelection(
              { row: anchorRow, col: 0 },
              { row, col: this.store.cols - 1 }
            );
          } else {
            this.store.setSelection(
              { row, col: 0 },
              { row, col: this.store.cols - 1 }
            );
            this.dragMode = 'row';
            this.isDraggingSelection = true;
          }
          this.focusGrid();
          return;
        }

        // 5. Data cell
        const td = e.target.closest('td.grid-cell');
        if (!td) return;

        const row = Number(td.dataset.row);
        const col = Number(td.dataset.col);
        const clickedId = td.dataset.id;

        if (this.editing) {
          if (this.tryInsertFormulaRefOnClick(e, row, col, clickedId)) {
            return;
          }
          this.commitEditing();
        }

        e.preventDefault();
        this.closeColorPopovers();

        if (e.shiftKey) {
          this.store.setSelection(this.store.selection.anchor, { row, col });
        } else {
          this.store.setSelection({ row, col }, { row, col });
          this.dragMode = 'cell';
          this.isDraggingSelection = true;
        }
        this.focusGrid();
      });

      // Double-click on resize handle (auto-fit) or data cell (inline edit)
      table.addEventListener('dblclick', (e) => {
        const resizeHandle = e.target.closest('.col-resize-handle');
        if (resizeHandle) {
          e.preventDefault();
          e.stopPropagation();
          this.autoFitColumn(Number(resizeHandle.dataset.col));
          return;
        }

        const td = e.target.closest('td.grid-cell');
        if (!td) return;

        const row = Number(td.dataset.row);
        const col = Number(td.dataset.col);
        const id = td.dataset.id;

        if (this.store.getActiveCellId() !== id) {
          this.store.setSelection({ row, col }, { row, col });
        }
        this.startEditing(id, { mode: 'edit', source: 'cell' });
      });

      // Global mousemove for column resize, formula ref drag, and box selection
      document.addEventListener('mousemove', (e) => {
        if (this.resizing) {
          const delta = e.clientX - this.resizing.startX;
          const newWidth = MS.Utils.clamp(
            Math.round(this.resizing.beforeWidth + delta),
            MS.Constants.MIN_COL_WIDTH,
            MS.Constants.MAX_COL_WIDTH
          );
          if (newWidth !== this.resizing.currentWidth) {
            this.resizing.currentWidth = newWidth;
            this.store.setColWidth(this.resizing.col, newWidth, false);
            this.renderColWidth(this.resizing.col);
          }
          return;
        }

        if (this.formulaRefDrag) {
          const td = e.target.closest && e.target.closest('td.grid-cell');
          if (!td) return;
          const row = Number(td.dataset.row);
          const col = Number(td.dataset.col);
          const refRange = MS.Utils.normalizeRange(
            { row: this.formulaRefDrag.startRow, col: this.formulaRefDrag.startCol },
            { row, col }
          );
          const refText = MS.Utils.rangeToLabel(refRange);
          const { insertStart, insertEnd, inputEl } = this.formulaRefDrag;
          const val = inputEl.value;
          const nextVal = val.slice(0, insertStart) + refText + val.slice(insertEnd);
          const nextEnd = insertStart + refText.length;

          this.el.cellEditor.value = nextVal;
          if (this.el.formulaInput) {
            this.el.formulaInput.value = nextVal;
          }
          this.adjustCellEditorWidth();
          this.formulaRefDrag.insertEnd = nextEnd;
          try {
            inputEl.setSelectionRange(nextEnd, nextEnd);
          } catch (_) {
            // Ignore
          }
          return;
        }

        if (!this.dragMode) return;

        if (this.dragMode === 'cell') {
          const td = e.target.closest && e.target.closest('td.grid-cell');
          if (!td) return;
          const row = Number(td.dataset.row);
          const col = Number(td.dataset.col);
          const curFocus = this.store.selection.focus;
          if (curFocus.row !== row || curFocus.col !== col) {
            this.store.setSelection(this.store.selection.anchor, { row, col });
          }
        } else if (this.dragMode === 'col') {
          const targetEl =
            e.target.closest && e.target.closest('th.col-header, td.grid-cell');
          if (!targetEl || targetEl.dataset.col == null) return;
          const col = Number(targetEl.dataset.col);
          const anchorCol = this.store.selection.anchor.col;
          if (this.store.selection.focus.col !== col) {
            this.store.setSelection(
              { row: 0, col: anchorCol },
              { row: this.store.rows - 1, col }
            );
          }
        } else if (this.dragMode === 'row') {
          const targetEl =
            e.target.closest && e.target.closest('th.row-header, td.grid-cell');
          if (!targetEl || targetEl.dataset.row == null) return;
          const row = Number(targetEl.dataset.row);
          const anchorRow = this.store.selection.anchor.row;
          if (this.store.selection.focus.row !== row) {
            this.store.setSelection(
              { row: anchorRow, col: 0 },
              { row, col: this.store.cols - 1 }
            );
          }
        }
      });

      // Global mouseup
      document.addEventListener('mouseup', () => {
        if (this.resizing) {
          const { col, beforeWidth, currentWidth, handle } = this.resizing;
          handle.classList.remove('resizing');
          document.body.classList.remove('col-resizing');
          this.resizing = null;
          if (currentWidth !== beforeWidth) {
            this.store.commitColWidthResize(col, beforeWidth, currentWidth);
          }
          return;
        }

        if (this.formulaRefDrag) {
          const { inputEl, insertEnd } = this.formulaRefDrag;
          this.formulaRefDrag = null;
          if (inputEl) {
            inputEl.focus({ preventScroll: true });
            try {
              inputEl.setSelectionRange(insertEnd, insertEnd);
            } catch (_) {
              // Ignore
            }
          }
          return;
        }

        if (this.dragMode) {
          this.dragMode = null;
          this.isDraggingSelection = false;
          if (!this.editing) {
            this.focusGrid();
          }
        }
      });

      // Click outside editor/formula-bar commits cleanly; click outside color popover closes it
      document.addEventListener('mousedown', (e) => {
        if (!e.target.closest('.color-control')) {
          this.closeColorPopovers();
        }

        if (this.editing) {
          const isEditor = e.target === this.el.cellEditor;
          const isFormula = e.target === this.el.formulaInput;
          const isGridCell = Boolean(e.target.closest('td.grid-cell'));
          if (!isEditor && !isFormula && !isGridCell) {
            this.commitEditing();
          }
        }
      });
    }

    bindEditorAndFormulaEvents() {
      const editor = this.el.cellEditor;
      const formulaInput = this.el.formulaInput;

      const handleEditKeydown = (e) => {
        if (this.isComposing || e.isComposing || e.keyCode === 229) return;

        if (e.key === 'Enter') {
          e.preventDefault();
          this.commitEditing({ dRow: e.shiftKey ? -1 : 1, dCol: 0 });
        } else if (e.key === 'Tab') {
          e.preventDefault();
          this.commitEditing({ dRow: 0, dCol: e.shiftKey ? -1 : 1 });
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.cancelEditing();
        }
      };

      if (editor) {
        editor.addEventListener('compositionstart', () => {
          this.isComposing = true;
        });
        editor.addEventListener('compositionend', () => {
          this.isComposing = false;
          if (this.editing && formulaInput) {
            formulaInput.value = editor.value;
            this.adjustCellEditorWidth();
          }
        });
        editor.addEventListener('focus', () => {
          if (this.editing) {
            this.editing.source = 'cell';
          }
        });
        editor.addEventListener('input', () => {
          if (this.editing && formulaInput) {
            formulaInput.value = editor.value;
          }
          this.adjustCellEditorWidth();
        });
        editor.addEventListener('keydown', handleEditKeydown);
      }

      if (formulaInput) {
        formulaInput.addEventListener('compositionstart', () => {
          this.isComposing = true;
        });
        formulaInput.addEventListener('compositionend', () => {
          this.isComposing = false;
          if (this.editing && editor) {
            editor.value = formulaInput.value;
            this.adjustCellEditorWidth();
          }
        });
        formulaInput.addEventListener('focus', () => {
          if (!this.editing) {
            this.startEditing(this.store.getActiveCellId(), {
              mode: 'edit',
              source: 'formula',
            });
          } else {
            this.editing.source = 'formula';
          }
        });
        formulaInput.addEventListener('input', () => {
          if (!this.editing) {
            const val = formulaInput.value;
            this.startEditing(this.store.getActiveCellId(), {
              mode: 'edit',
              source: 'formula',
            });
            formulaInput.value = val;
          }
          if (editor) {
            editor.value = formulaInput.value;
            this.adjustCellEditorWidth();
          }
        });
        formulaInput.addEventListener('keydown', handleEditKeydown);
      }
    }

    bindNameBoxEvents() {
      const nameBox = this.el.nameBox;
      if (!nameBox) return;

      nameBox.addEventListener('focus', () => {
        nameBox.select();
      });

      nameBox.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const raw = nameBox.value.trim().toUpperCase();
          const parsed = MS.Utils.parseRangeLabel(
            raw,
            this.store.rows,
            this.store.cols
          );
          if (parsed) {
            if (parsed.anchor && parsed.focus) {
              this.store.setSelection(parsed.anchor, parsed.focus);
            } else if (typeof parsed.startRow === 'number') {
              this.store.setSelection(
                { row: parsed.startRow, col: parsed.startCol },
                { row: parsed.endRow, col: parsed.endCol }
              );
            } else if (typeof parsed.row === 'number') {
              this.store.setSelection(
                { row: parsed.row, col: parsed.col },
                { row: parsed.row, col: parsed.col }
              );
            }
          } else {
            nameBox.value = MS.Utils.rangeToLabel(this.store.getSelectionRange());
            this.showToast('无效的单元格地址或区域（例如 B4 或 A1:D5）', 'error');
          }
          this.focusGrid();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          nameBox.value = MS.Utils.rangeToLabel(this.store.getSelectionRange());
          this.focusGrid();
        }
      });

      nameBox.addEventListener('blur', () => {
        nameBox.value = MS.Utils.rangeToLabel(this.store.getSelectionRange());
      });
    }

    bindKeyboardAndClipboardEvents() {
      document.addEventListener('keydown', (e) => {
        // Handle Help Modal Escape first
        if (this.isHelpModalOpen()) {
          if (e.key === 'Escape') {
            e.preventDefault();
            this.setHelpModalOpen(false);
          }
          return;
        }

        // Ignore if currently editing or typing in another input/select/textarea
        if (this.editing) return;
        const target = e.target;
        const tag = target && target.tagName ? target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          return;
        }

        const ctrlOrMeta = e.ctrlKey || e.metaKey;
        const keyLower = e.key.toLowerCase();

        // Modifier shortcuts
        if (ctrlOrMeta && !e.altKey) {
          if (keyLower === 'z') {
            e.preventDefault();
            if (e.shiftKey) {
              this.store.redo();
            } else {
              this.store.undo();
            }
            return;
          }
          if (keyLower === 'y') {
            e.preventDefault();
            this.store.redo();
            return;
          }
          if (keyLower === 'c') {
            e.preventDefault();
            const tsv = this.store.copySelection(false);
            this.lastCopiedTsv = typeof tsv === 'string' ? tsv : null;
            this.writeSystemClipboard(tsv);
            this.setHint('已复制选区，按 Ctrl+V 粘贴（公式将自动相对偏移）');
            return;
          }
          if (keyLower === 'x') {
            e.preventDefault();
            const tsv = this.store.copySelection(true);
            this.lastCopiedTsv = typeof tsv === 'string' ? tsv : null;
            this.writeSystemClipboard(tsv);
            this.setHint('已剪切选区，按 Ctrl+V 粘贴');
            return;
          }
          if (keyLower === 'v') {
            if (this.store.clipboard) {
              e.preventDefault();
              this.store.pasteAtSelection();
              this.setHint('已粘贴选区');
            }
            // If no internal clipboard, let native paste event fire for external OS text
            return;
          }
          if (keyLower === 'b') {
            e.preventDefault();
            this.store.toggleStyleInRange(this.store.getSelectionRange(), 'bold');
            return;
          }
          if (keyLower === 'i') {
            e.preventDefault();
            this.store.toggleStyleInRange(this.store.getSelectionRange(), 'italic');
            return;
          }
          if (keyLower === 'a') {
            e.preventDefault();
            this.store.setSelection(
              { row: 0, col: 0 },
              { row: this.store.rows - 1, col: this.store.cols - 1 }
            );
            return;
          }
          if (e.key === 'Home') {
            e.preventDefault();
            this.store.setSelection({ row: 0, col: 0 }, { row: 0, col: 0 });
            return;
          }
          return;
        }

        // If focus is on a button, let Space / Enter click the button naturally
        if (tag === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) {
          return;
        }

        // Navigation & editing keys
        switch (e.key) {
          case 'ArrowUp':
            e.preventDefault();
            this.store.moveSelection(-1, 0, e.shiftKey);
            return;
          case 'ArrowDown':
            e.preventDefault();
            this.store.moveSelection(1, 0, e.shiftKey);
            return;
          case 'ArrowLeft':
            e.preventDefault();
            this.store.moveSelection(0, -1, e.shiftKey);
            return;
          case 'ArrowRight':
            e.preventDefault();
            this.store.moveSelection(0, 1, e.shiftKey);
            return;
          case 'Tab':
            e.preventDefault();
            this.store.moveSelection(0, e.shiftKey ? -1 : 1, false);
            return;
          case 'Enter':
            e.preventDefault();
            this.store.moveSelection(e.shiftKey ? -1 : 1, 0, false);
            return;
          case 'Home': {
            e.preventDefault();
            const r = this.store.selection.anchor.row;
            this.store.setSelection({ row: r, col: 0 }, { row: r, col: 0 });
            return;
          }
          case 'F2':
            e.preventDefault();
            this.startEditing(this.store.getActiveCellId(), {
              mode: 'edit',
              source: 'cell',
            });
            return;
          case 'Delete':
          case 'Backspace':
            e.preventDefault();
            this.store.clearRange(this.store.getSelectionRange());
            return;
          case 'Escape':
            this.closeColorPopovers();
            this.store.clearClipboard();
            return;
          default:
            break;
        }

        // IME direct Chinese composition start on focused grid
        if ((e.key === 'Process' || e.keyCode === 229) && !e.altKey) {
          this.startEditing(this.store.getActiveCellId(), {
            mode: 'replace',
            initialChar: '',
            source: 'cell',
          });
          return;
        }

        // Direct typing overwrite for printable characters
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.startEditing(this.store.getActiveCellId(), {
            mode: 'replace',
            initialChar: e.key,
            source: 'cell',
          });
        }
      });

      // Handle external OS paste (e.g. from Excel / Notepad) when not editing
      document.addEventListener('paste', (e) => {
        if (this.editing || this.isHelpModalOpen()) return;
        const target = e.target;
        const tag = target && target.tagName ? target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
        if (this.store.clipboard && (!text || text === this.lastCopiedTsv)) {
          e.preventDefault();
          this.store.pasteAtSelection();
          this.setHint('已粘贴选区');
        } else if (text) {
          e.preventDefault();
          this.store.pasteAtSelection(text);
          this.setHint('已从剪贴板粘贴文本');
        }
      });
    }

    bindToolbarEvents() {
      const bindBtn = (el, handler) => {
        if (!el) return;
        el.addEventListener('click', (e) => {
          e.preventDefault();
          handler(e);
        });
      };

      bindBtn(this.el.btnUndo, () => {
        this.store.undo();
        this.focusGrid();
      });

      bindBtn(this.el.btnRedo, () => {
        this.store.redo();
        this.focusGrid();
      });

      bindBtn(this.el.btnBold, () => {
        this.store.toggleStyleInRange(this.store.getSelectionRange(), 'bold');
        this.focusGrid();
      });

      bindBtn(this.el.btnItalic, () => {
        this.store.toggleStyleInRange(this.store.getSelectionRange(), 'italic');
        this.focusGrid();
      });

      bindBtn(this.el.btnAlignLeft, () => {
        this.store.applyStyleToRange(this.store.getSelectionRange(), { align: 'left' });
        this.focusGrid();
      });

      bindBtn(this.el.btnAlignCenter, () => {
        this.store.applyStyleToRange(this.store.getSelectionRange(), { align: 'center' });
        this.focusGrid();
      });

      bindBtn(this.el.btnAlignRight, () => {
        this.store.applyStyleToRange(this.store.getSelectionRange(), { align: 'right' });
        this.focusGrid();
      });

      // Text color popover
      bindBtn(this.el.btnTextColor, () => {
        const willOpen = this.el.paletteTextColor
          ? this.el.paletteTextColor.hidden
          : false;
        this.closeColorPopovers();
        if (willOpen) {
          const activeCell = this.store.getCell(this.store.getActiveCellId());
          const curColor = (activeCell && activeCell.style && activeCell.style.color) || '';
          this.highlightActiveSwatch(this.el.paletteTextColor, curColor);
        }
        this.setPopoverOpen(this.el.paletteTextColor, this.el.btnTextColor, willOpen);
      });

      if (this.el.paletteTextColor) {
        this.el.paletteTextColor.addEventListener('click', (e) => {
          const swatch = e.target.closest('[data-color]');
          if (!swatch) return;
          const color = swatch.dataset.color || '';
          if (color) this.lastTextColor = color;
          this.store.applyStyleToRange(this.store.getSelectionRange(), {
            color: color || null,
          });
          this.closeColorPopovers();
          this.focusGrid();
        });
      }

      if (this.el.inputTextColor) {
        this.el.inputTextColor.addEventListener('input', (e) => {
          const color = e.target.value;
          if (!color) return;
          this.lastTextColor = color;
          this.store.applyStyleToRange(this.store.getSelectionRange(), { color });
        });
        this.el.inputTextColor.addEventListener('change', () => {
          this.closeColorPopovers();
          this.focusGrid();
        });
      }

      // Background color popover
      bindBtn(this.el.btnBgColor, () => {
        const willOpen = this.el.paletteBgColor
          ? this.el.paletteBgColor.hidden
          : false;
        this.closeColorPopovers();
        if (willOpen) {
          const activeCell = this.store.getCell(this.store.getActiveCellId());
          const curBg = (activeCell && activeCell.style && activeCell.style.bg) || '';
          this.highlightActiveSwatch(this.el.paletteBgColor, curBg);
        }
        this.setPopoverOpen(this.el.paletteBgColor, this.el.btnBgColor, willOpen);
      });

      if (this.el.paletteBgColor) {
        this.el.paletteBgColor.addEventListener('click', (e) => {
          const swatch = e.target.closest('[data-color]');
          if (!swatch) return;
          const bg = swatch.dataset.color || '';
          if (bg) this.lastBgColor = bg;
          this.store.applyStyleToRange(this.store.getSelectionRange(), {
            bg: bg || null,
          });
          this.closeColorPopovers();
          this.focusGrid();
        });
      }

      if (this.el.inputBgColor) {
        this.el.inputBgColor.addEventListener('input', (e) => {
          const bg = e.target.value;
          if (!bg) return;
          this.lastBgColor = bg;
          this.store.applyStyleToRange(this.store.getSelectionRange(), { bg });
        });
        this.el.inputBgColor.addEventListener('change', () => {
          this.closeColorPopovers();
          this.focusGrid();
        });
      }

      // Number format controls
      if (this.el.selectNumFmt) {
        this.el.selectNumFmt.addEventListener('change', (e) => {
          this.store.applyStyleToRange(this.store.getSelectionRange(), {
            numFmt: e.target.value,
          });
          this.focusGrid();
        });
      }

      bindBtn(this.el.btnFmtCurrency, () => {
        const activeCell = this.store.getCell(this.store.getActiveCellId());
        const curFmt = activeCell && activeCell.style && activeCell.style.numFmt;
        const nextFmt = curFmt === 'currency' ? 'general' : 'currency';
        this.store.applyStyleToRange(this.store.getSelectionRange(), {
          numFmt: nextFmt,
        });
        this.focusGrid();
      });

      bindBtn(this.el.btnFmtPercent, () => {
        const activeCell = this.store.getCell(this.store.getActiveCellId());
        const curFmt = activeCell && activeCell.style && activeCell.style.numFmt;
        const nextFmt = curFmt === 'percent' ? 'general' : 'percent';
        this.store.applyStyleToRange(this.store.getSelectionRange(), {
          numFmt: nextFmt,
        });
        this.focusGrid();
      });

      bindBtn(this.el.btnClearFormat, () => {
        this.store.clearFormatInRange(this.store.getSelectionRange());
        this.focusGrid();
      });
    }

    bindHeaderActionEvents() {
      if (this.el.btnDemo) {
        this.el.btnDemo.addEventListener('click', () => {
          if (this.editing) this.commitEditing();
          if (MS.Demo && typeof MS.Demo.createBudgetDemo === 'function') {
            this.store.loadSnapshot(MS.Demo.createBudgetDemo(), { recordHistory: true });
            if (this.el.gridContainer) {
              this.el.gridContainer.scrollTop = 0;
              this.el.gridContainer.scrollLeft = 0;
            }
            this.showToast('已加载「个人月度收支预算示范表」', 'success');
          } else {
            this.showToast('示范表模块尚未加载', 'info');
          }
          this.focusGrid();
        });
      }

      if (this.el.btnClearSheet) {
        this.el.btnClearSheet.addEventListener('click', () => {
          if (this.editing) this.commitEditing();
          this.store.resetEmpty({ recordHistory: true });
          if (this.el.gridContainer) {
            this.el.gridContainer.scrollTop = 0;
            this.el.gridContainer.scrollLeft = 0;
          }
          this.showToast('已新建空白工作表', 'info');
          this.focusGrid();
        });
      }

      if (this.el.btnExportCsv) {
        this.el.btnExportCsv.addEventListener('click', () => {
          if (this.editing) this.commitEditing();
          if (MS.CSV && typeof MS.CSV.exportCSV === 'function') {
            try {
              const csvText = MS.CSV.exportCSV(this.store);
              const dateTag = new Date().toISOString().slice(0, 10);
              MS.CSV.triggerDownload(csvText, `minisheet-${dateTag}.csv`);
              this.showToast('CSV 文件已导出', 'success');
            } catch (err) {
              this.showToast('导出 CSV 失败：' + (err && err.message ? err.message : '未知错误'), 'error');
            }
          } else {
            this.showToast('CSV 导出模块尚未加载', 'info');
          }
          this.focusGrid();
        });
      }

      if (this.el.btnImportCsv && this.el.csvFileInput) {
        this.el.btnImportCsv.addEventListener('click', () => {
          if (this.editing) this.commitEditing();
          if (!MS.CSV || typeof MS.CSV.importCSVText !== 'function') {
            this.showToast('CSV 导入模块尚未加载', 'info');
            return;
          }
          this.el.csvFileInput.value = '';
          this.el.csvFileInput.click();
        });

        this.el.csvFileInput.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;

          const reader = new FileReader();
          reader.onload = () => {
            try {
              const rawText = String(reader.result || '').replace(/^\uFEFF/, '');
              MS.CSV.importCSVText(this.store, rawText);
              if (this.el.gridContainer) {
                this.el.gridContainer.scrollTop = 0;
                this.el.gridContainer.scrollLeft = 0;
              }
              this.showToast(`已成功导入「${file.name}」`, 'success');
            } catch (err) {
              this.showToast('导入 CSV 失败：' + (err && err.message ? err.message : '格式错误'), 'error');
            } finally {
              this.el.csvFileInput.value = '';
              this.focusGrid();
            }
          };
          reader.onerror = () => {
            this.showToast('读取文件失败，请重试', 'error');
            this.el.csvFileInput.value = '';
          };
          reader.readAsText(file, 'utf-8');
        });
      }
    }

    bindModalEvents() {
      if (this.el.btnHelp) {
        this.el.btnHelp.addEventListener('click', () => {
          if (this.editing) this.commitEditing();
          this.closeColorPopovers();
          this.setHelpModalOpen(true);
        });
      }

      if (this.el.btnCloseHelp) {
        this.el.btnCloseHelp.addEventListener('click', () => {
          this.setHelpModalOpen(false);
        });
      }

      if (this.el.helpModal) {
        this.el.helpModal.addEventListener('click', (e) => {
          if (e.target === this.el.helpModal) {
            this.setHelpModalOpen(false);
          }
        });
      }
    }

    // =========================================================================
    // 8. Column Auto-Fit & Helpers
    // =========================================================================

    measureTextWidth(text, isBold) {
      if (!text) return 0;
      if (!this._measureCtx) {
        const canvas = document.createElement('canvas');
        this._measureCtx = canvas.getContext('2d');
      }
      if (!this._measureCtx) {
        return text.length * 10;
      }
      const weight = isBold ? '700' : '400';
      this._measureCtx.font = `${weight} 13px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
      return this._measureCtx.measureText(String(text)).width;
    }

    autoFitColumn(col) {
      const { toCellId, colToLetter, clamp } = MS.Utils;
      let maxW = this.measureTextWidth(colToLetter(col), true);

      for (let r = 0; r < this.store.rows; r++) {
        const id = toCellId(r, col);
        const cell = this.store.getCell(id);
        if (!cell) continue;
        const formatted = MS.Format.formatCellDisplay(cell);
        if (!formatted.text) continue;
        const isBold = Boolean(cell.style && cell.style.bold);
        const w = this.measureTextWidth(formatted.text, isBold);
        if (w > maxW) maxW = w;
      }

      const targetWidth = clamp(Math.ceil(maxW + 24), 64, 320);
      const beforeWidth = this.store.getColWidth(col);
      if (targetWidth !== beforeWidth) {
        this.store.setColWidth(col, targetWidth, false);
        this.renderColWidth(col);
        this.store.commitColWidthResize(col, beforeWidth, targetWidth);
      }
    }

    highlightActiveSwatch(paletteEl, activeColor) {
      if (!paletteEl) return;
      const normalized = (activeColor || '').toLowerCase();
      const swatches = paletteEl.querySelectorAll('.swatch-btn[data-color]');
      for (let i = 0; i < swatches.length; i++) {
        const sw = swatches[i];
        const swColor = (sw.dataset.color || '').toLowerCase();
        sw.classList.toggle('active', Boolean(normalized) && swColor === normalized);
      }
    }

    setPopoverOpen(popover, triggerBtn, open) {
      if (!popover) return;
      popover.hidden = !open;
      popover.classList.toggle('open', open);
      if (triggerBtn) {
        triggerBtn.setAttribute('aria-expanded', String(open));
      }
    }

    closeColorPopovers() {
      this.setPopoverOpen(this.el.paletteTextColor, this.el.btnTextColor, false);
      this.setPopoverOpen(this.el.paletteBgColor, this.el.btnBgColor, false);
    }

    isHelpModalOpen() {
      return Boolean(this.el.helpModal && !this.el.helpModal.hidden);
    }

    setHelpModalOpen(open) {
      if (!this.el.helpModal) return;
      this.el.helpModal.hidden = !open;
      this.el.helpModal.classList.toggle('open', open);
      if (!open) {
        this.focusGrid();
      } else if (this.el.btnCloseHelp) {
        this.el.btnCloseHelp.focus({ preventScroll: true });
      }
    }

    focusGrid() {
      if (this.el.gridContainer) {
        this.el.gridContainer.focus({ preventScroll: true });
      }
    }

    setMode(text, isEditing) {
      if (!this.el.statusMode) return;
      this.el.statusMode.textContent = text;
      this.el.statusMode.classList.toggle('is-editing', Boolean(isEditing));
    }

    setHint(text, durationMs = 3000) {
      if (!this.el.statusHint) return;
      this.el.statusHint.textContent = text;
      if (this.hintTimer) {
        clearTimeout(this.hintTimer);
      }
      if (durationMs > 0) {
        this.hintTimer = setTimeout(() => {
          if (this.el.statusHint) {
            this.el.statusHint.textContent = DEFAULT_HINT;
          }
          this.hintTimer = null;
        }, durationMs);
      }
    }

    writeSystemClipboard(text) {
      if (
        typeof text === 'string' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
    }

    showToast(message, type = 'info') {
      const container = this.el.toastContainer;
      if (!container) return;

      while (container.children.length >= 3) {
        container.removeChild(container.firstChild);
      }

      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      toast.setAttribute('role', 'status');
      toast.textContent = message;
      container.appendChild(toast);

      setTimeout(() => {
        toast.classList.add('toast-hide');
        setTimeout(() => {
          if (toast.parentNode === container) {
            container.removeChild(toast);
          }
        }, 220);
      }, 2400);
    }
  }

  MS.GridUI = GridUI;
})();
