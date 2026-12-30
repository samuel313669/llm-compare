(function () {
  'use strict';

  const Core = window.MiniSheetCore;
  const {
    FormulaEngine, cellId, parseCellId, colName, formatDisplayValue,
    formatCsvValue, parseCSV, parseDelimited, buildCSV, parseImportedField,
    translateFormula, isError
  } = Core;

  const ROWS = Core.DEFAULT_ROWS;
  const COLS = Core.DEFAULT_COLS;
  const ROW_HEADER_WIDTH = 46;
  const COL_HEADER_HEIGHT = 32;
  const ROW_HEIGHT = 28;
  const DEFAULT_COL_WIDTH = 104;
  const MIN_COL_WIDTH = 56;
  const MAX_COL_WIDTH = 360;
  const STORAGE_KEY = 'minisheet.workbook.v1';
  const DEMO_TITLE = '个人月度收支预算示范表';

  const $ = function (id) { return document.getElementById(id); };
  const gridScroll = $('grid-scroll');
  const sheetGrid = $('sheet-grid');
  const formulaInput = $('formula-input');
  const nameBox = $('name-box');
  const statusRange = $('status-range');
  const statusSummary = $('status-summary');
  const toastEl = $('toast');
  const saveStatusEl = $('save-status');
  const saveTextEl = $('save-text');
  const docTitleEl = $('doc-title');
  const btnUndo = $('btn-undo');
  const btnRedo = $('btn-redo');
  const btnReset = $('btn-reset');
  const btnImport = $('btn-import');
  const btnExport = $('btn-export');
  const fileInput = $('csv-file-input');
  const btnBold = $('btn-bold');
  const btnItalic = $('btn-italic');
  const btnAlignLeft = $('btn-align-left');
  const btnAlignCenter = $('btn-align-center');
  const btnAlignRight = $('btn-align-right');
  const btnClearFormat = $('btn-clear-format');
  const textColorInput = $('text-color-input');
  const fillColorInput = $('fill-color-input');
  const textColorBar = $('text-color-bar');
  const fillColorBar = $('fill-color-bar');
  const numFormatSelect = $('num-format-select');

  const engine = new FormulaEngine({ rows: ROWS, cols: COLS });

  let docTitle = DEMO_TITLE;
  let formats = {};
  let colWidths = new Array(COLS).fill(DEFAULT_COL_WIDTH);
  let colHeaderEls = [];
  let rowHeaderEls = [];
  let cellEls = [];

  const selection = {
    anchor: { r: 0, c: 0 },
    active: { r: 0, c: 0 }
  };

  let editSession = null;
  let editorEl = null;
  let undoStack = [];
  let redoStack = [];
  let internalClipboard = null;
  let pasteHandledSinceKeydown = false;
  let pasteFallbackTimer = null;
  let toastTimer = null;
  let isMouseSelecting = false;
  let isResizingColumn = false;

  /* ------------------------------------------------------------------ */
  /* Utilities                                                           */
  /* ------------------------------------------------------------------ */

  function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function captureState() {
    return {
      title: docTitle,
      cells: engine.snapshotRaw(),
      formats: deepClone(formats),
      colWidths: colWidths.slice()
    };
  }

  function setDocTitle(title) {
    docTitle = (typeof title === 'string' && title.trim()) ? title.trim().slice(0, 80) : DEMO_TITLE;
    docTitleEl.textContent = docTitle;
    const tag = docTitleEl.closest('.doc-tag');
    if (tag) tag.title = docTitle;
  }

  function normalizeFormat(fmt) {
    if (!fmt || typeof fmt !== 'object') return null;
    const out = {};
    if (fmt.bold) out.bold = true;
    if (fmt.italic) out.italic = true;
    if (fmt.align === 'left' || fmt.align === 'center' || fmt.align === 'right') out.align = fmt.align;
    if (typeof fmt.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(fmt.color)) out.color = fmt.color.toLowerCase();
    if (typeof fmt.bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(fmt.bg)) out.bg = fmt.bg.toLowerCase();
    if (fmt.numFmt === 'currency' || fmt.numFmt === 'percent') out.numFmt = fmt.numFmt;
    if (typeof fmt.size === 'number' && Number.isFinite(fmt.size)) {
      const s = Math.round(fmt.size);
      if (s >= 10 && s <= 22) out.size = s;
    }
    return Object.keys(out).length ? out : null;
  }

  function cloneFormats(source) {
    const out = {};
    if (!source || typeof source !== 'object') return out;
    Object.keys(source).forEach(function (key) {
      const norm = normalizeFormat(source[key]);
      if (norm) {
        const parsed = parseCellId(key);
        if (parsed && parsed.row >= 0 && parsed.row < ROWS && parsed.col >= 0 && parsed.col < COLS) {
          out[cellId(parsed.row, parsed.col)] = norm;
        }
      }
    });
    return out;
  }

  function normalizeWidths(source) {
    const out = new Array(COLS).fill(DEFAULT_COL_WIDTH);
    if (Array.isArray(source)) {
      for (let i = 0; i < COLS; i++) {
        const val = source[i];
        if (val === null || val === undefined || val === '') continue;
        const n = Number(val);
        if (Number.isFinite(n)) out[i] = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, Math.round(n)));
      }
    }
    return out;
  }

  function getFormat(id) {
    return formats[id] || {};
  }

  function getRange() {
    const a = selection.anchor;
    const b = selection.active;
    return {
      r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c),
      r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c)
    };
  }

  function isSingleCell() {
    return selection.anchor.r === selection.active.r && selection.anchor.c === selection.active.c;
  }

  function selectionLabel() {
    const range = getRange();
    if (isSingleCell()) return cellId(range.r1, range.c1);
    return cellId(range.r1, range.c1) + ':' + cellId(range.r2, range.c2);
  }

  function showToast(message, kind) {
    toastEl.textContent = message;
    toastEl.classList.toggle('is-error', kind === 'error');
    toastEl.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-visible');
      toastTimer = null;
    }, 2200);
  }

  /* ------------------------------------------------------------------ */
  /* Grid construction + rendering                                       */
  /* ------------------------------------------------------------------ */

  function buildGrid() {
    sheetGrid.textContent = '';
    colHeaderEls = [];
    rowHeaderEls = [];
    cellEls = [];

    const corner = document.createElement('div');
    corner.className = 'corner-header';
    corner.style.gridColumn = '1';
    corner.style.gridRow = '1';
    corner.setAttribute('aria-hidden', 'true');
    corner.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 19 19 5M5 5l14 14"/></svg>';
    sheetGrid.appendChild(corner);

    for (let c = 0; c < COLS; c++) {
      const header = document.createElement('div');
      header.className = 'col-header';
      header.style.gridColumn = String(c + 2);
      header.style.gridRow = '1';
      header.dataset.col = String(c);
      header.textContent = colName(c);
      header.title = '列 ' + colName(c);

      const resizer = document.createElement('span');
      resizer.className = 'col-resizer';
      resizer.dataset.col = String(c);
      resizer.title = '拖动调整列宽';
      header.appendChild(resizer);

      sheetGrid.appendChild(header);
      colHeaderEls.push(header);
    }

    for (let r = 0; r < ROWS; r++) {
      const rowHeader = document.createElement('div');
      rowHeader.className = 'row-header';
      rowHeader.style.gridColumn = '1';
      rowHeader.style.gridRow = String(r + 2);
      rowHeader.dataset.row = String(r);
      rowHeader.textContent = String(r + 1);
      rowHeader.title = '行 ' + (r + 1);
      sheetGrid.appendChild(rowHeader);
      rowHeaderEls.push(rowHeader);

      const rowCells = [];
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.setAttribute('role', 'gridcell');
        cell.dataset.cell = cellId(r, c);
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.style.gridColumn = String(c + 2);
        cell.style.gridRow = String(r + 2);
        sheetGrid.appendChild(cell);
        rowCells.push(cell);
      }
      cellEls.push(rowCells);
    }

    applyGridLayout();
  }

  function applyGridLayout() {
    sheetGrid.style.gridTemplateColumns = ROW_HEADER_WIDTH + 'px ' + colWidths.map(function (w) {
      return w + 'px';
    }).join(' ');
    sheetGrid.style.gridTemplateRows = COL_HEADER_HEIGHT + 'px repeat(' + ROWS + ', ' + ROW_HEIGHT + 'px)';
  }

  function defaultAlign(value) {
    if (isError(value)) return 'right';
    if (typeof value === 'number') return 'right';
    if (typeof value === 'boolean') return 'center';
    return 'left';
  }

  function renderCell(r, c) {
    const cell = cellEls[r][c];
    const id = cellId(r, c);
    const raw = engine.getRaw(id);
    const fmt = getFormat(id);
    const value = raw === '' ? null : engine.getValue(id);
    const text = raw === '' ? '' : formatDisplayValue(value, fmt);

    cell.textContent = text;
    cell.style.fontWeight = fmt.bold ? '700' : '';
    cell.style.fontStyle = fmt.italic ? 'italic' : '';
    cell.style.color = fmt.color || '';
    cell.style.backgroundColor = fmt.bg || '';
    cell.style.fontSize = fmt.size ? fmt.size + 'px' : '';
    cell.style.textAlign = fmt.align || defaultAlign(value);
    cell.classList.toggle('has-error', raw !== '' && isError(value));
  }

  function renderAllCells() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) renderCell(r, c);
    }
  }

  function renderAffected(ids) {
    if (!ids || !ids.length) return;
    for (let i = 0; i < ids.length; i++) {
      const pos = parseCellId(ids[i]);
      if (pos && pos.row >= 0 && pos.row < ROWS && pos.col >= 0 && pos.col < COLS) {
        renderCell(pos.row, pos.col);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Selection, formula bar + status                                     */
  /* ------------------------------------------------------------------ */

  function updateSelectionClasses() {
    const range = getRange();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = cellEls[r][c];
        const inRange = r >= range.r1 && r <= range.r2 && c >= range.c1 && c <= range.c2;
        const active = r === selection.active.r && c === selection.active.c;
        cell.classList.toggle('in-range', inRange);
        cell.classList.toggle('is-active', active);
        if (active) cell.setAttribute('aria-selected', 'true');
        else cell.removeAttribute('aria-selected');
      }
    }
    for (let c = 0; c < COLS; c++) colHeaderEls[c].classList.toggle('is-active', c === selection.active.c);
    for (let r = 0; r < ROWS; r++) rowHeaderEls[r].classList.toggle('is-active', r === selection.active.r);
  }

  function syncFormulaBar() {
    if (editSession && editSession.source === 'cell' && editorEl) {
      formulaInput.value = editorEl.value;
      return;
    }
    if (editSession && editSession.source === 'bar') return;
    formulaInput.value = engine.getRaw(cellId(selection.active.r, selection.active.c));
  }

  function updateNameBox() {
    const label = selectionLabel();
    nameBox.textContent = label;
    nameBox.title = isSingleCell() ? '当前单元格 ' + label : '当前选区 ' + label;
  }

  function updateStatusBar() {
    const range = getRange();
    const total = (range.r2 - range.r1 + 1) * (range.c2 - range.c1 + 1);
    statusRange.textContent = total > 1 ? selectionLabel() + ' · ' + total + ' 格' : selectionLabel();

    const parts = [];
    if (total === 1) {
      const id = cellId(range.r1, range.c1);
      const raw = engine.getRaw(id);
      const value = engine.getValue(id);
      if (raw !== '') {
        if (isError(value)) parts.push('错误 ' + value.code);
        else if (typeof value === 'number') parts.push('数值 ' + formatDisplayValue(value, getFormat(id)));
        else if (typeof value === 'boolean') parts.push('布尔值 ' + (value ? 'TRUE' : 'FALSE'));
        else parts.push('文本');
      }
    } else {
      let sum = 0;
      let numbers = 0;
      let errors = 0;
      for (let r = range.r1; r <= range.r2; r++) {
        for (let c = range.c1; c <= range.c2; c++) {
          const id = cellId(r, c);
          if (engine.getRaw(id) === '') continue;
          const value = engine.getValue(id);
          if (isError(value)) errors++;
          else if (typeof value === 'number') { sum += value; numbers++; }
        }
      }
      if (errors) parts.push('错误 ' + errors + ' 个');
      if (numbers > 0) {
        parts.push('求和 ' + formatDisplayValue(sum, {}));
        parts.push('平均 ' + formatDisplayValue(sum / numbers, {}));
        parts.push('数值 ' + numbers);
      }
      if (!parts.length) parts.push('空选区');
    }
    statusSummary.textContent = parts.join('  ·  ');
  }

  function updateColorIndicators() {
    const fmt = getFormat(cellId(selection.active.r, selection.active.c));
    textColorBar.style.background = fmt.color || textColorInput.value || '#c0392b';
    fillColorBar.style.background = fmt.bg || fillColorInput.value || '#fff1a8';
  }

  function updateFormatState() {
    const activeId = cellId(selection.active.r, selection.active.c);
    const fmt = getFormat(activeId);
    const raw = engine.getRaw(activeId);
    const value = raw === '' ? null : engine.getValue(activeId);

    btnBold.classList.toggle('is-active', !!fmt.bold);
    btnBold.setAttribute('aria-pressed', fmt.bold ? 'true' : 'false');
    btnItalic.classList.toggle('is-active', !!fmt.italic);
    btnItalic.setAttribute('aria-pressed', fmt.italic ? 'true' : 'false');

    const align = fmt.align || defaultAlign(value);
    [btnAlignLeft, btnAlignCenter, btnAlignRight].forEach(function (btn) {
      const on = btn.dataset.align === align;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    numFormatSelect.value = fmt.numFmt || 'general';
    updateColorIndicators();
  }

  function applyFormatting(mutator) {
    const range = getRange();
    const before = captureState();
    let changed = false;

    for (let r = range.r1; r <= range.r2; r++) {
      for (let c = range.c1; c <= range.c2; c++) {
        const id = cellId(r, c);
        const current = formats[id] ? deepClone(formats[id]) : {};
        const returned = mutator(current, id, r, c);
        const next = returned === undefined ? current : returned;
        const norm = normalizeFormat(next);
        const prev = formats[id] || null;
        if (norm) {
          if (JSON.stringify(norm) !== JSON.stringify(prev)) {
            formats[id] = norm;
            changed = true;
          }
        } else if (prev) {
          delete formats[id];
          changed = true;
        }
      }
    }

    if (!changed) return false;
    renderAllCells();
    pushUndo(before);
    persistWorkbook();
    updateSelectionAll(false);
    return true;
  }

  function toggleBold() {
    const fmt = getFormat(cellId(selection.active.r, selection.active.c));
    const target = !fmt.bold;
    applyFormatting(function (f) {
      if (target) f.bold = true; else delete f.bold;
    });
  }

  function toggleItalic() {
    const fmt = getFormat(cellId(selection.active.r, selection.active.c));
    const target = !fmt.italic;
    applyFormatting(function (f) {
      if (target) f.italic = true; else delete f.italic;
    });
  }

  function setAlignment(align) {
    applyFormatting(function (f) { f.align = align; });
  }

  function applyNumberFormat(valueName) {
    applyFormatting(function (f) {
      if (valueName === 'general') delete f.numFmt;
      else f.numFmt = valueName;
    });
  }

  function applyTextColor(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    applyFormatting(function (f) { f.color = hex.toLowerCase(); });
  }

  function applyFillColor(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    applyFormatting(function (f) { f.bg = hex.toLowerCase(); });
  }

  function clearFormatting() {
    applyFormatting(function (f) {
      Object.keys(f).forEach(function (key) { delete f[key]; });
      return f;
    });
  }

  function updateSelectionAll(shouldScroll) {
    updateSelectionClasses();
    syncFormulaBar();
    updateNameBox();
    updateStatusBar();
    updateFormatState();
    if (shouldScroll) scrollCellIntoView(selection.active.r, selection.active.c);
  }

  function scrollCellIntoView(r, c) {
    const cell = cellEls[r][c];
    if (!cell) return;
    const left = cell.offsetLeft;
    const top = cell.offsetTop;
    const right = left + cell.offsetWidth;
    const bottom = top + cell.offsetHeight;
    const viewLeft = gridScroll.scrollLeft + ROW_HEADER_WIDTH;
    const viewTop = gridScroll.scrollTop + COL_HEADER_HEIGHT;
    const viewRight = gridScroll.scrollLeft + gridScroll.clientWidth;
    const viewBottom = gridScroll.scrollTop + gridScroll.clientHeight;

    if (left < viewLeft) gridScroll.scrollLeft = Math.max(0, left - ROW_HEADER_WIDTH);
    else if (right > viewRight) gridScroll.scrollLeft = right - gridScroll.clientWidth;
    if (top < viewTop) gridScroll.scrollTop = Math.max(0, top - COL_HEADER_HEIGHT);
    else if (bottom > viewBottom) gridScroll.scrollTop = bottom - gridScroll.clientHeight;
  }

  /* ------------------------------------------------------------------ */
  /* Navigation                                                          */
  /* ------------------------------------------------------------------ */

  function setActiveCell(r, c) {
    r = Math.max(0, Math.min(ROWS - 1, r));
    c = Math.max(0, Math.min(COLS - 1, c));
    selection.anchor = { r: r, c: c };
    selection.active = { r: r, c: c };
    updateSelectionAll(true);
  }

  function moveBy(dr, dc, extend) {
    let r = selection.active.r + dr;
    let c = selection.active.c + dc;
    if (r < 0) r = 0;
    if (r >= ROWS) r = ROWS - 1;
    if (c < 0) c = 0;
    if (c >= COLS) c = COLS - 1;
    if (!extend) selection.anchor = { r: r, c: c };
    selection.active = { r: r, c: c };
    updateSelectionAll(true);
  }

  function moveTab(delta) {
    let r = selection.active.r;
    let c = selection.active.c + delta;
    if (c >= COLS) { c = 0; r = (r + 1) % ROWS; }
    else if (c < 0) { c = COLS - 1; r = (r - 1 + ROWS) % ROWS; }
    selection.anchor = { r: r, c: c };
    selection.active = { r: r, c: c };
    updateSelectionAll(true);
  }

  function moveFromCell(row, col, direction) {
    let r = row;
    let c = col;
    if (direction === 'down') r = Math.min(ROWS - 1, r + 1);
    else if (direction === 'up') r = Math.max(0, r - 1);
    else if (direction === 'right') {
      c++;
      if (c >= COLS) { c = 0; r = (r + 1) % ROWS; }
    } else if (direction === 'left') {
      c--;
      if (c < 0) { c = COLS - 1; r = (r - 1 + ROWS) % ROWS; }
    }
    selection.anchor = { r: r, c: c };
    selection.active = { r: r, c: c };
    updateSelectionAll(true);
  }

  function clearSelectionContents() {
    const range = getRange();
    const before = captureState();
    const updates = [];
    for (let r = range.r1; r <= range.r2; r++) {
      for (let c = range.c1; c <= range.c2; c++) {
        const id = cellId(r, c);
        if (engine.getRaw(id) !== '') updates.push([id, '']);
      }
    }
    if (!updates.length) return;
    const res = engine.setMany(updates);
    if (!res.changed) return;
    pushUndo(before);
    renderAffected(res.affected);
    persistWorkbook();
    updateSelectionAll(false);
  }

  /* ------------------------------------------------------------------ */
  /* Cell editing                                                        */
  /* ------------------------------------------------------------------ */

  function onEditorInput() {
    if (!editorEl) return;
    formulaInput.value = editorEl.value;
  }

  function onEditorKeydown(e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      commitCellEdit(e.shiftKey ? 'up' : 'down', true);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      commitCellEdit(e.shiftKey ? 'left' : 'right', true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancelCellEdit();
    }
  }

  function onEditorBlur() {
    if (editSession && editSession.source === 'cell') commitCellEdit(null, false);
  }

  function cleanupEditor() {
    editSession = null;
    formulaInput.classList.remove('is-editing');
    if (editorEl) {
      const old = editorEl;
      editorEl = null;
      old.removeEventListener('input', onEditorInput);
      old.removeEventListener('keydown', onEditorKeydown);
      old.removeEventListener('blur', onEditorBlur);
      if (old.parentNode) old.parentNode.removeChild(old);
    }
  }

  function startCellEdit(mode, initialText) {
    if (editSession) return;
    const r = selection.active.r;
    const c = selection.active.c;
    const id = cellId(r, c);
    selection.anchor = { r: r, c: c };

    const originalRaw = engine.getRaw(id);
    const beforeSnapshot = captureState();
    const cell = cellEls[r][c];

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cell-editor';
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', '编辑 ' + id);
    input.value = mode === 'replace' ? (initialText == null ? '' : String(initialText)) : originalRaw;
    input.style.left = cell.offsetLeft + 'px';
    input.style.top = cell.offsetTop + 'px';
    input.style.width = cell.offsetWidth + 'px';
    input.style.height = cell.offsetHeight + 'px';
    input.style.fontWeight = cell.style.fontWeight || '';
    input.style.fontStyle = cell.style.fontStyle || '';
    input.style.fontSize = cell.style.fontSize || '';
    input.style.textAlign = cell.style.textAlign || 'left';
    input.style.color = cell.style.color || '';

    editorEl = input;
    editSession = {
      source: 'cell', row: r, col: c, id: id,
      originalRaw: originalRaw, beforeSnapshot: beforeSnapshot
    };

    sheetGrid.appendChild(input);
    formulaInput.value = input.value;
    updateSelectionClasses();
    updateNameBox();
    updateStatusBar();
    updateFormatState();

    input.addEventListener('input', onEditorInput);
    input.addEventListener('keydown', onEditorKeydown);
    input.addEventListener('blur', onEditorBlur);
    input.focus({ preventScroll: true });
    const end = input.value.length;
    try { input.setSelectionRange(end, end); } catch (err) { /* noop */ }
  }

  function commitCellEdit(moveDirection, refocus) {
    const session = editSession;
    if (!session || session.source !== 'cell') return;
    const value = editorEl ? editorEl.value : session.originalRaw;
    cleanupEditor();

    if (value !== session.originalRaw) {
      const res = engine.setRaw(session.id, value);
      if (res.changed) {
        pushUndo(session.beforeSnapshot);
        renderAffected(res.affected);
        persistWorkbook();
      }
    }

    selection.anchor = { r: session.row, c: session.col };
    selection.active = { r: session.row, c: session.col };

    if (refocus) gridScroll.focus({ preventScroll: true });
    if (moveDirection) moveFromCell(session.row, session.col, moveDirection);
    else updateSelectionAll(false);
  }

  function cancelCellEdit() {
    const session = editSession;
    if (!session || session.source !== 'cell') return;
    cleanupEditor();
    selection.anchor = { r: session.row, c: session.col };
    selection.active = { r: session.row, c: session.col };
    gridScroll.focus({ preventScroll: true });
    updateSelectionAll(false);
  }

  function settlePendingEdit() {
    if (!editSession) return;
    if (editSession.source === 'cell') commitCellEdit(null, false);
    else if (editSession.source === 'bar') finishBarEdit(true, null, false);
  }

  /* ------------------------------------------------------------------ */
  /* Formula bar editing                                                 */
  /* ------------------------------------------------------------------ */

  function onFormulaFocus() {
    if (editSession) return;
    const id = cellId(selection.active.r, selection.active.c);
    editSession = {
      source: 'bar', id: id,
      originalRaw: engine.getRaw(id),
      beforeSnapshot: captureState()
    };
    formulaInput.classList.add('is-editing');
  }

  function onFormulaInput() {
    /* The input already owns its current value. */
  }

  function onFormulaKeydown(e) {
    if (!editSession || editSession.source !== 'bar') return;
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      finishBarEdit(true, e.shiftKey ? 'up' : 'down', true);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      finishBarEdit(true, e.shiftKey ? 'left' : 'right', true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finishBarEdit(false, null, true);
    }
  }

  function onFormulaBlur() {
    if (editSession && editSession.source === 'bar') finishBarEdit(true, null, false);
  }

  function finishBarEdit(commit, moveDirection, refocus) {
    const session = editSession;
    if (!session || session.source !== 'bar') return;
    editSession = null;
    formulaInput.classList.remove('is-editing');

    if (!commit) {
      formulaInput.value = session.originalRaw;
    } else {
      const value = formulaInput.value;
      if (value !== session.originalRaw) {
        const res = engine.setRaw(session.id, value);
        if (res.changed) {
          pushUndo(session.beforeSnapshot);
          renderAffected(res.affected);
          persistWorkbook();
        }
      }
    }

    const pos = parseCellId(session.id) || { row: selection.active.r, col: selection.active.c };
    selection.anchor = { r: pos.row, c: pos.col };
    selection.active = { r: pos.row, c: pos.col };

    if (refocus) gridScroll.focus({ preventScroll: true });
    if (commit && moveDirection) moveFromCell(pos.row, pos.col, moveDirection);
    else updateSelectionAll(false);
  }

  /* ------------------------------------------------------------------ */
  /* Undo / redo                                                         */
  /* ------------------------------------------------------------------ */

  function updateHistoryButtons() {
    btnUndo.disabled = undoStack.length === 0;
    btnRedo.disabled = redoStack.length === 0;
  }

  function pushUndo(before) {
    undoStack.push(before);
    if (undoStack.length > 100) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }

  function restoreState(state) {
    cleanupEditor();
    setDocTitle(state.title || DEMO_TITLE);
    engine.load(state.cells || {});
    formats = cloneFormats(state.formats);
    colWidths = normalizeWidths(state.colWidths);
    applyGridLayout();
    renderAllCells();
    updateSelectionAll(false);
  }

  function undo() {
    if (!undoStack.length) return;
    const current = captureState();
    const previous = undoStack.pop();
    redoStack.push(current);
    restoreState(previous);
    persistWorkbook();
    updateHistoryButtons();
    gridScroll.focus({ preventScroll: true });
  }

  function redo() {
    if (!redoStack.length) return;
    const current = captureState();
    const next = redoStack.pop();
    undoStack.push(current);
    restoreState(next);
    persistWorkbook();
    updateHistoryButtons();
    gridScroll.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------ */
  /* Copy / paste with relative formula translation                      */
  /* ------------------------------------------------------------------ */

  function buildTSV(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        const s = cell === null || cell === undefined ? '' : String(cell);
        return /[\t\r\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join('\t');
    }).join('\r\n');
  }

  function buildCopyPayload() {
    const range = getRange();
    const raw = [];
    const fmt = [];
    const tsvRows = [];
    for (let r = range.r1; r <= range.r2; r++) {
      const rawRow = [];
      const fmtRow = [];
      const textRow = [];
      for (let c = range.c1; c <= range.c2; c++) {
        const id = cellId(r, c);
        const cellRaw = engine.getRaw(id);
        rawRow.push(cellRaw);
        fmtRow.push(formats[id] ? deepClone(formats[id]) : null);
        textRow.push(cellRaw === '' ? '' : formatDisplayValue(engine.getValue(id), getFormat(id)));
      }
      raw.push(rawRow);
      fmt.push(fmtRow);
      tsvRows.push(textRow);
    }
    return {
      custom: {
        v: 1,
        origin: { r: range.r1, c: range.c1 },
        raw: raw,
        fmt: fmt
      },
      tsv: buildTSV(tsvRows)
    };
  }

  function initiateCopy() {
    if (editSession) return;
    internalClipboard = buildCopyPayload();
  }

  function onDocumentCopy(e) {
    if (editSession) return;
    if (document.activeElement !== gridScroll) return;
    const payload = buildCopyPayload();
    internalClipboard = payload;
    if (!e.clipboardData) return;
    e.preventDefault();
    try {
      e.clipboardData.setData('text/plain', payload.tsv);
      e.clipboardData.setData('application/x-minisheet', JSON.stringify(payload.custom));
    } catch (err) { /* clipboard MIME may be restricted */ }
  }

  function schedulePasteFallback() {
    pasteHandledSinceKeydown = false;
    if (pasteFallbackTimer) clearTimeout(pasteFallbackTimer);
    pasteFallbackTimer = setTimeout(function () {
      pasteFallbackTimer = null;
      if (!pasteHandledSinceKeydown && !editSession && document.activeElement === gridScroll) {
        if (internalClipboard) pasteMatrix(internalClipboard.custom.raw, internalClipboard.custom.fmt, internalClipboard.custom.origin);
      }
    }, 90);
  }

  function onDocumentPaste(e) {
    if (editSession) return;
    if (document.activeElement !== gridScroll) return;
    pasteHandledSinceKeydown = true;
    if (pasteFallbackTimer) {
      clearTimeout(pasteFallbackTimer);
      pasteFallbackTimer = null;
    }
    let custom = null;
    let text = '';
    try {
      const cd = e.clipboardData;
      if (cd) {
        const mime = cd.getData('application/x-minisheet');
        if (mime) {
          try { custom = JSON.parse(mime); } catch (err) { custom = null; }
        }
        text = cd.getData('text/plain') || '';
      }
    } catch (err) { /* ignore clipboard access errors */ }

    if (!custom && internalClipboard && text && text === internalClipboard.tsv) {
      custom = internalClipboard.custom;
    }

    if (custom && Array.isArray(custom.raw)) {
      e.preventDefault();
      pasteMatrix(custom.raw, Array.isArray(custom.fmt) ? custom.fmt : null, custom.origin || { r: 0, c: 0 });
      return;
    }
    if (text !== '') {
      e.preventDefault();
      const rows = parseDelimited(text, '\t');
      if (rows.length) {
        const range = getRange();
        pasteMatrix(rows, null, { r: range.r1, c: range.c1 });
      }
      return;
    }
    if (internalClipboard) {
      e.preventDefault();
      pasteMatrix(internalClipboard.custom.raw, internalClipboard.custom.fmt, internalClipboard.custom.origin);
    }
  }

  function pasteMatrix(rawMatrix, fmtMatrix, origin) {
    if (!Array.isArray(rawMatrix) || !rawMatrix.length) return;
    const range = getRange();
    const destR = range.r1;
    const destC = range.c1;
    const dRow = destR - (origin.r || 0);
    const dCol = destC - (origin.c || 0);
    const before = captureState();

    const updates = [];
    const covered = [];
    let height = 0;
    let width = 0;

    for (let i = 0; i < rawMatrix.length; i++) {
      const row = rawMatrix[i] || [];
      for (let j = 0; j < row.length; j++) {
        const rr = destR + i;
        const cc = destC + j;
        if (rr >= ROWS || cc >= COLS) continue;
        const id = cellId(rr, cc);
        let value = row[j] === null || row[j] === undefined ? '' : String(row[j]);
        if (value.charAt(0) === '=') {
          value = translateFormula(value, dRow, dCol, ROWS, COLS);
        }
        updates.push([id, value]);
        if (fmtMatrix) {
          const norm = normalizeFormat(fmtMatrix[i] && fmtMatrix[i][j]);
          if (norm) formats[id] = norm;
          else delete formats[id];
        }
        if (i + 1 > height) height = i + 1;
        if (j + 1 > width) width = j + 1;
      }
    }

    if (!updates.length) return;

    const res = engine.setMany(updates);
    if (fmtMatrix) renderAllCells();
    else renderAffected(res.affected);

    if (res.changed || fmtMatrix) {
      pushUndo(before);
      persistWorkbook();
    }

    selection.anchor = {
      r: Math.min(ROWS - 1, destR + Math.max(0, height - 1)),
      c: Math.min(COLS - 1, destC + Math.max(0, width - 1))
    };
    selection.active = { r: destR, c: destC };
    updateSelectionAll(true);
    gridScroll.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------ */
  /* Local storage persistence + CSV import / export + column resizing   */
  /* ------------------------------------------------------------------ */

  function formatClock(timestamp) {
    const d = new Date(timestamp || Date.now());
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function persistWorkbook() {
    const payload = {
      version: 1,
      title: docTitle,
      cells: engine.snapshotRaw(),
      formats: formats,
      colWidths: colWidths,
      savedAt: Date.now()
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      saveStatusEl.classList.remove('is-saving', 'is-error');
      saveTextEl.textContent = '已保存 ' + formatClock(payload.savedAt);
    } catch (err) {
      saveStatusEl.classList.add('is-error');
      saveTextEl.textContent = '本地保存不可用';
    }
  }

  function loadStoredWorkbook() {
    let text = null;
    try { text = localStorage.getItem(STORAGE_KEY); } catch (err) { return null; }
    if (!text) return null;
    try {
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object' || !data.cells || typeof data.cells !== 'object') return null;
      const cells = {};
      Object.keys(data.cells).forEach(function (key) {
        const pos = parseCellId(key);
        if (!pos || pos.row < 0 || pos.row >= ROWS || pos.col < 0 || pos.col >= COLS) return;
        const val = data.cells[key];
        if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
          const s = String(val);
          if (s !== '') cells[cellId(pos.row, pos.col)] = s;
        }
      });
      return {
        title: (typeof data.title === 'string' && data.title.trim()) ? data.title.trim().slice(0, 80) : DEMO_TITLE,
        cells: cells,
        formats: cloneFormats(data.formats),
        colWidths: normalizeWidths(data.colWidths),
        savedAt: Number.isFinite(Number(data.savedAt)) ? Number(data.savedAt) : null
      };
    } catch (err) {
      return null;
    }
  }

  function loadDemoWorkbook() {
    const demo = createDemoWorkbook();
    engine.load(demo.cells);
    formats = cloneFormats(demo.formats);
    colWidths = normalizeWidths(demo.colWidths);
    setDocTitle(demo.title);
    applyGridLayout();
    renderAllCells();
    selection.anchor = { r: 0, c: 0 };
    selection.active = { r: 0, c: 0 };
    updateHistoryButtons();
    updateSelectionAll(false);
  }

  function resetToDemo() {
    settlePendingEdit();
    const before = captureState();
    loadDemoWorkbook();
    const after = captureState();
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      pushUndo(before);
      persistWorkbook();
      showToast('已恢复示范表，可按 Ctrl+Z 撤销');
    } else {
      updateSelectionAll(false);
      showToast('当前已是示范表');
    }
    gridScroll.focus({ preventScroll: true });
  }

  function getUsedBounds() {
    let maxRow = 0;
    let maxCol = 0;
    let any = false;
    const raw = engine.snapshotRaw();
    Object.keys(raw).forEach(function (key) {
      const pos = parseCellId(key);
      if (!pos) return;
      any = true;
      if (pos.row + 1 > maxRow) maxRow = pos.row + 1;
      if (pos.col + 1 > maxCol) maxCol = pos.col + 1;
    });
    Object.keys(formats).forEach(function (key) {
      const pos = parseCellId(key);
      if (!pos) return;
      any = true;
      if (pos.row + 1 > maxRow) maxRow = pos.row + 1;
      if (pos.col + 1 > maxCol) maxCol = pos.col + 1;
    });
    return any ? { maxRow: maxRow, maxCol: maxCol } : null;
  }

  function buildExportCSV() {
    const bounds = getUsedBounds();
    if (!bounds) return null;
    const matrix = [];
    for (let r = 0; r < bounds.maxRow; r++) {
      const row = [];
      for (let c = 0; c < bounds.maxCol; c++) {
        const id = cellId(r, c);
        row.push(engine.getRaw(id) === '' ? '' : formatCsvValue(engine.getValue(id)));
      }
      matrix.push(row);
    }
    return { csv: buildCSV(matrix), rows: bounds.maxRow, cols: bounds.maxCol };
  }

  function exportCSVFile() {
    const result = buildExportCSV();
    if (!result) {
      showToast('当前工作表为空，没有可导出的内容', 'error');
      return;
    }
    const safeTitle = (docTitle || 'MiniSheet').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'MiniSheet';
    const blob = new Blob(['\uFEFF' + result.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'MiniSheet-' + safeTitle + '.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    showToast('已导出 CSV（' + result.rows + ' 行 × ' + result.cols + ' 列）');
  }

  function importCSVText(text, fileName) {
    const rows = parseCSV(text);
    let maxCols = 0;
    let hasContent = false;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].length > maxCols) maxCols = rows[i].length;
      for (let j = 0; j < rows[i].length; j++) {
        if (rows[i][j] !== '') hasContent = true;
      }
    }
    if (!rows.length || !hasContent) {
      showToast('CSV 文件为空或没有有效内容', 'error');
      return false;
    }

    const truncated = rows.length > ROWS || maxCols > COLS;
    const before = captureState();
    const updates = [];
    for (let r = 0; r < ROWS; r++) {
      const sourceRow = r < rows.length ? rows[r] : [];
      for (let c = 0; c < COLS; c++) {
        const field = c < sourceRow.length ? sourceRow[c] : '';
        updates.push([cellId(r, c), parseImportedField(field)]);
      }
    }
    engine.setMany(updates);
    formats = {};
    colWidths = new Array(COLS).fill(DEFAULT_COL_WIDTH);
    setDocTitle(fileName ? String(fileName).replace(/\.[^.]+$/, '') : '导入的工作表');
    applyGridLayout();
    renderAllCells();
    selection.anchor = { r: 0, c: 0 };
    selection.active = { r: 0, c: 0 };
    pushUndo(before);
    persistWorkbook();
    updateSelectionAll(true);
    showToast('已导入 CSV（' + Math.min(rows.length, ROWS) + ' 行 × ' + Math.min(maxCols, COLS) + ' 列）' + (truncated ? '，超出部分已截断' : ''));
    return true;
  }

  function onImportFileChange() {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    fileInput.value = '';
    file.text().then(function (text) {
      importCSVText(text, file.name);
      gridScroll.focus({ preventScroll: true });
    }).catch(function () {
      showToast('导入失败：无法读取该文件', 'error');
    });
  }

  function onResizerMouseDown(e) {
    if (e.button !== 0) return;
    const handle = e.target.closest('.col-resizer');
    if (!handle) return;
    e.preventDefault();
    e.stopPropagation();
    settlePendingEdit();

    const col = Number(handle.dataset.col);
    if (!Number.isFinite(col) || col < 0 || col >= COLS) return;
    const startX = e.clientX;
    const startWidth = colWidths[col];
    const before = captureState();
    let moved = false;
    const header = colHeaderEls[col];

    isResizingColumn = true;
    handle.classList.add('is-dragging');
    if (header) header.classList.add('is-resizing');
    document.body.classList.add('is-resizing');

    function onMove(ev) {
      const dx = ev.clientX - startX;
      const next = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, Math.round(startWidth + dx)));
      if (next !== colWidths[col]) {
        colWidths[col] = next;
        moved = true;
        applyGridLayout();
      }
    }

    function onUp() {
      isResizingColumn = false;
      handle.classList.remove('is-dragging');
      if (header) header.classList.remove('is-resizing');
      document.body.classList.remove('is-resizing');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (moved && colWidths[col] !== startWidth) {
        pushUndo(before);
        persistWorkbook();
      }
      gridScroll.focus({ preventScroll: true });
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  /* ------------------------------------------------------------------ */
  /* Mouse selection + column resizing + keyboard                        */
  /* ------------------------------------------------------------------ */

  function settleForPointer() {
    if (!editSession) return;
    if (editSession.source === 'cell') commitCellEdit(null, false);
    else if (editSession.source === 'bar') finishBarEdit(true, null, false);
  }

  function onSheetMouseDown(e) {
    if (e.button !== 0) return;
    if (e.target.closest('.col-resizer')) return;

    const cell = e.target.closest('.cell');
    if (cell) {
      e.preventDefault();
      settleForPointer();
      gridScroll.focus({ preventScroll: true });
      const r = Number(cell.dataset.row);
      const c = Number(cell.dataset.col);

      if (e.detail >= 2) {
        selection.anchor = { r: r, c: c };
        selection.active = { r: r, c: c };
        updateSelectionAll(true);
        startCellEdit('edit');
        return;
      }

      if (e.shiftKey) {
        selection.active = { r: r, c: c };
        updateSelectionAll(false);
        return;
      }

      selection.anchor = { r: r, c: c };
      selection.active = { r: r, c: c };
      updateSelectionAll(false);
      startMouseDrag();
      return;
    }

    const corner = e.target.closest('.corner-header');
    if (corner) {
      e.preventDefault();
      settleForPointer();
      gridScroll.focus({ preventScroll: true });
      selection.anchor = { r: ROWS - 1, c: COLS - 1 };
      selection.active = { r: 0, c: 0 };
      updateSelectionAll(true);
      return;
    }

    const colHeader = e.target.closest('.col-header');
    if (colHeader) {
      e.preventDefault();
      settleForPointer();
      gridScroll.focus({ preventScroll: true });
      const c = Number(colHeader.dataset.col);
      selection.anchor = { r: ROWS - 1, c: c };
      selection.active = { r: 0, c: c };
      updateSelectionAll(true);
      return;
    }

    const rowHeader = e.target.closest('.row-header');
    if (rowHeader) {
      e.preventDefault();
      settleForPointer();
      gridScroll.focus({ preventScroll: true });
      const r = Number(rowHeader.dataset.row);
      selection.anchor = { r: r, c: COLS - 1 };
      selection.active = { r: r, c: 0 };
      updateSelectionAll(true);
    }
  }

  function startMouseDrag() {
    isMouseSelecting = true;
    document.body.classList.add('is-selecting');
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
  }

  function autoScrollDuringDrag(e) {
    const rect = gridScroll.getBoundingClientRect();
    const margin = 24;
    if (e.clientX > rect.right - margin && e.clientX < rect.right + 32) gridScroll.scrollLeft += 16;
    else if (e.clientX < rect.left + ROW_HEADER_WIDTH + margin && e.clientX > rect.left - 32) gridScroll.scrollLeft -= 16;
    if (e.clientY > rect.bottom - margin && e.clientY < rect.bottom + 32) gridScroll.scrollTop += 14;
    else if (e.clientY < rect.top + COL_HEADER_HEIGHT + margin && e.clientY > rect.top - 32) gridScroll.scrollTop -= 14;
  }

  function onWindowMouseMove(e) {
    if (!isMouseSelecting) return;
    autoScrollDuringDrag(e);
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const cell = target && target.closest ? target.closest('.cell') : null;
    if (!cell) return;
    const r = Number(cell.dataset.row);
    const c = Number(cell.dataset.col);
    if (r !== selection.active.r || c !== selection.active.c) {
      selection.active = { r: r, c: c };
      updateSelectionAll(false);
    }
  }

  function onWindowMouseUp() {
    if (!isMouseSelecting) return;
    isMouseSelecting = false;
    document.body.classList.remove('is-selecting');
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onWindowMouseUp);
  }

  function onGridKeydown(e) {
    if (editSession) return;
    const key = e.key;
    const mod = e.ctrlKey || e.metaKey;

    if (mod && !e.altKey) {
      const lower = key.toLowerCase();
      if (lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (lower === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (lower === 'b') {
        e.preventDefault();
        toggleBold();
        return;
      }
      if (lower === 'i') {
        e.preventDefault();
        toggleItalic();
        return;
      }
      if (lower === 's') {
        e.preventDefault();
        persistWorkbook();
        showToast('已保存到本机');
        return;
      }
      if (lower === 'a') {
        e.preventDefault();
        selection.anchor = { r: ROWS - 1, c: COLS - 1 };
        selection.active = { r: 0, c: 0 };
        updateSelectionAll(true);
        return;
      }
      if (lower === 'c') {
        initiateCopy();
        return;
      }
      if (lower === 'v') {
        schedulePasteFallback();
        return;
      }
      return;
    }

    if (e.altKey) return;

    switch (key) {
      case 'ArrowUp': e.preventDefault(); moveBy(-1, 0, e.shiftKey); return;
      case 'ArrowDown': e.preventDefault(); moveBy(1, 0, e.shiftKey); return;
      case 'ArrowLeft': e.preventDefault(); moveBy(0, -1, e.shiftKey); return;
      case 'ArrowRight': e.preventDefault(); moveBy(0, 1, e.shiftKey); return;
      case 'Tab': e.preventDefault(); moveTab(e.shiftKey ? -1 : 1); return;
      case 'Enter': e.preventDefault(); moveBy(e.shiftKey ? -1 : 1, 0, false); return;
      case 'F2': e.preventDefault(); startCellEdit('edit'); return;
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        clearSelectionContents();
        return;
      case 'Escape':
        if (!isSingleCell()) {
          e.preventDefault();
          selection.anchor = { r: selection.active.r, c: selection.active.c };
          updateSelectionAll(false);
        }
        return;
      default:
        break;
    }

    if (key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      startCellEdit('replace', key);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Demo workbook                                                       */
  /* ------------------------------------------------------------------ */

  function createDemoWorkbook() {
    const cells = {
      A1: '个人月度收支预算示范表', F1: '单位：元',
      A2: '项目', B2: '预算金额', C2: '实际金额', D2: '差额', E2: '执行率', F2: '状态',
      A3: '收入',
      A9: '支出',
      A15: '支出合计', B15: '=SUM(B10:B14)', C15: '=SUM(C10:C14)', D15: '=B15-C15',
      E15: '=IF(B15=0,0,C15/B15)', F15: '=IF(C15<=B15,"预算内","超支")',
      A17: '月度结余', B17: '=B7-B15', C17: '=C7-C15', D17: '=C17-B17',
      E17: '=IF(B17=0,0,C17/B17)', F17: '=IF(C17>=0,"健康","预警")',
      A19: '关键指标',
      A20: '支出占收入比', B20: '=IF(C7=0,0,C15/C7)',
      C20: '支出平均每项', D20: '=AVERAGE(C10:C14)',
      A21: '最大单笔支出', B21: '=MAX(C10:C14)',
      C21: '最小单笔支出', D21: '=MIN(C10:C14)',
      A22: '消费项数', B22: '=COUNT(C10:C14)',
      C22: '结余率 · ROUND', D22: '=ROUND(C17/C7,3)'
    };

    const incomeRows = [
      [4, '工资收入', 12000, 12500],
      [5, '兼职收入', 1500, 800],
      [6, '理财收益', 300, 420]
    ];
    incomeRows.forEach(function (item) {
      const r = item[0];
      cells['A' + r] = item[1];
      cells['B' + r] = String(item[2]);
      cells['C' + r] = String(item[3]);
      cells['D' + r] = '=C' + r + '-B' + r;
      cells['E' + r] = '=IF(B' + r + '=0,0,C' + r + '/B' + r + ')';
      cells['F' + r] = '=IF(C' + r + '>=B' + r + ',"达标","待提升")';
    });
    cells.A7 = '收入合计';
    cells.B7 = '=SUM(B4:B6)';
    cells.C7 = '=SUM(C4:C6)';
    cells.D7 = '=C7-B7';
    cells.E7 = '=IF(B7=0,0,C7/B7)';
    cells.F7 = '=IF(C7>=B7,"达成","待提升")';

    const expenseRows = [
      [10, '房租', 3500, 3500],
      [11, '餐饮', 1800, 1650],
      [12, '交通', 500, 620],
      [13, '购物娱乐', 800, 760],
      [14, '学习提升', 400, 380]
    ];
    expenseRows.forEach(function (item) {
      const r = item[0];
      cells['A' + r] = item[1];
      cells['B' + r] = String(item[2]);
      cells['C' + r] = String(item[3]);
      cells['D' + r] = '=B' + r + '-C' + r;
      cells['E' + r] = '=IF(B' + r + '=0,0,C' + r + '/B' + r + ')';
      cells['F' + r] = '=IF(C' + r + '<=B' + r + ',"控制良好","超支")';
    });

    const formats = {};
    function style(id, patch) {
      formats[id] = Object.assign({}, formats[id] || {}, patch);
    }
    function styleRect(r1, c1, r2, c2, patch) {
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          style(cellId(r - 1, c - 1), patch);
        }
      }
    }
    function styleDataRow(r, alternate) {
      if (alternate) styleRect(r, 1, r, 6, { bg: '#f8fbf9' });
      style(cellId(r - 1, 0), { align: 'left' });
      [1, 2, 3].forEach(function (c) {
        style(cellId(r - 1, c), { numFmt: 'currency', align: 'right' });
      });
      style(cellId(r - 1, 4), { numFmt: 'percent', align: 'center' });
      style(cellId(r - 1, 5), { align: 'center', color: '#2c5a42' });
    }
    function styleSummaryRow(r, bg, color) {
      styleRect(r, 1, r, 6, { bold: true, bg: bg, color: color });
      style(cellId(r - 1, 0), { align: 'left' });
      [1, 2, 3].forEach(function (c) {
        style(cellId(r - 1, c), { numFmt: 'currency', align: 'right' });
      });
      style(cellId(r - 1, 4), { numFmt: 'percent', align: 'center' });
      style(cellId(r - 1, 5), { align: 'center' });
    }

    // Title band
    styleRect(1, 1, 1, 6, { bg: '#185c3c' });
    style('A1', { bold: true, color: '#ffffff', align: 'left', size: 15 });
    style('F1', { bold: true, italic: true, color: '#d8ede0', align: 'right', size: 11 });

    // Column headers
    styleRect(2, 1, 2, 6, { bold: true, color: '#1d5138', bg: '#e4f0e8', align: 'center' });
    style('A2', { align: 'left' });

    // Section bands
    [3, 9, 19].forEach(function (r) {
      styleRect(r, 1, r, 6, { bold: true, color: '#155c3a', bg: '#eef6f1' });
      style(cellId(r - 1, 0), { align: 'left' });
    });

    // Income rows
    [4, 5, 6].forEach(function (r) { styleDataRow(r, r === 5); });
    // Expense rows
    [10, 11, 12, 13, 14].forEach(function (r) { styleDataRow(r, r === 11 || r === 13); });

    // Totals and balance
    styleSummaryRow(7, '#e6f2ea', '#153f2c');
    styleSummaryRow(15, '#e6f2ea', '#153f2c');
    styleSummaryRow(17, '#fff6dc', '#5a4300');

    // KPI rows
    for (let r = 20; r <= 22; r++) {
      style(cellId(r - 1, 0), { align: 'left', color: '#4b6255' });
      style(cellId(r - 1, 2), { align: 'left', color: '#4b6255' });
      style(cellId(r - 1, 1), { align: 'center', bold: true, color: '#155c3a', bg: '#f0f7f3' });
      style(cellId(r - 1, 3), { align: 'center', bold: true, color: '#155c3a', bg: '#f0f7f3' });
    }
    style('B20', { numFmt: 'percent' });
    style('D20', { numFmt: 'currency' });
    style('B21', { numFmt: 'currency' });
    style('D21', { numFmt: 'currency' });
    style('D22', { numFmt: 'percent' });

    const colWidths = new Array(COLS).fill(104);
    colWidths[0] = 232;  // A
    colWidths[1] = 120;  // B
    colWidths[2] = 124;  // C
    colWidths[3] = 128;  // D
    colWidths[4] = 94;   // E
    colWidths[5] = 112;  // F

    return {
      title: DEMO_TITLE,
      cells: cells,
      formats: formats,
      colWidths: colWidths
    };
  }

  /* ------------------------------------------------------------------ */
  /* Bootstrapping                                                       */
  /* ------------------------------------------------------------------ */

  function init() {
    buildGrid();
    undoStack = [];
    redoStack = [];
    selection.anchor = { r: 0, c: 0 };
    selection.active = { r: 0, c: 0 };

    const stored = loadStoredWorkbook();
    if (stored) {
      cleanupEditor();
      setDocTitle(stored.title);
      engine.load(stored.cells);
      formats = stored.formats;
      colWidths = stored.colWidths;
      applyGridLayout();
      renderAllCells();
      updateHistoryButtons();
      updateSelectionAll(false);
      saveStatusEl.classList.remove('is-saving', 'is-error');
      saveTextEl.textContent = stored.savedAt ? '已保存 ' + formatClock(stored.savedAt) : '已保存在本机';
    } else {
      loadDemoWorkbook();
      persistWorkbook();
    }
    gridScroll.focus({ preventScroll: true });
  }

  function wireToolButton(btn, handler) {
    if (!btn) return;
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      settlePendingEdit();
      handler();
      gridScroll.focus({ preventScroll: true });
    });
  }

  gridScroll.addEventListener('keydown', onGridKeydown);
  sheetGrid.addEventListener('mousedown', onSheetMouseDown);
  sheetGrid.addEventListener('mousedown', onResizerMouseDown);
  formulaInput.addEventListener('focus', onFormulaFocus);
  formulaInput.addEventListener('input', onFormulaInput);
  formulaInput.addEventListener('keydown', onFormulaKeydown);
  formulaInput.addEventListener('blur', onFormulaBlur);
  document.addEventListener('copy', onDocumentCopy);
  document.addEventListener('paste', onDocumentPaste);
  window.addEventListener('blur', onWindowMouseUp);

  wireToolButton(btnUndo, function () { settlePendingEdit(); undo(); });
  wireToolButton(btnRedo, function () { settlePendingEdit(); redo(); });
  wireToolButton(btnBold, toggleBold);
  wireToolButton(btnItalic, toggleItalic);
  wireToolButton(btnAlignLeft, function () { setAlignment('left'); });
  wireToolButton(btnAlignCenter, function () { setAlignment('center'); });
  wireToolButton(btnAlignRight, function () { setAlignment('right'); });
  wireToolButton(btnClearFormat, clearFormatting);
  wireToolButton(btnExport, function () { settlePendingEdit(); exportCSVFile(); });

  btnReset.addEventListener('click', resetToDemo);

  btnImport.addEventListener('mousedown', function (e) { e.preventDefault(); });
  btnImport.addEventListener('click', function () {
    settlePendingEdit();
    gridScroll.focus({ preventScroll: true });
    fileInput.value = '';
    fileInput.click();
  });
  fileInput.addEventListener('change', onImportFileChange);

  textColorInput.addEventListener('input', function () {
    textColorBar.style.background = textColorInput.value;
  });
  textColorInput.addEventListener('change', function () {
    settlePendingEdit();
    applyTextColor(textColorInput.value);
    updateFormatState();
    gridScroll.focus({ preventScroll: true });
  });

  fillColorInput.addEventListener('input', function () {
    fillColorBar.style.background = fillColorInput.value;
  });
  fillColorInput.addEventListener('change', function () {
    settlePendingEdit();
    applyFillColor(fillColorInput.value);
    updateFormatState();
    gridScroll.focus({ preventScroll: true });
  });

  numFormatSelect.addEventListener('change', function () {
    settlePendingEdit();
    applyNumberFormat(numFormatSelect.value);
    updateFormatState();
    gridScroll.focus({ preventScroll: true });
  });

  window.__MINISHEET__ = {
    engine: engine,
    getFormats: function () { return deepClone(formats); },
    getColWidths: function () { return colWidths.slice(); },
    getTitle: function () { return docTitle; },
    getSelection: function () {
      return {
        anchor: { r: selection.anchor.r, c: selection.anchor.c },
        active: { r: selection.active.r, c: selection.active.c }
      };
    },
    isEditing: function () { return !!editSession; }
  };

  init();
})();
