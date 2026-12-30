MS.WorkbookStore = (function () {
  function cleanStyle(style) {
    const out = {};
    if (!style || typeof style !== 'object') return out;
    const keys = Object.keys(style);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = style[k];
      if (v === undefined || v === null || v === false || v === '') continue;
      if ((k === 'numFmt' || k === 'format') && v === 'general') continue;
      out[k] = v;
    }
    return out;
  }

  function stylesEqual(a, b) {
    const sa = a || {};
    const sb = b || {};
    const keysA = Object.keys(sa);
    const keysB = Object.keys(sb);
    if (keysA.length !== keysB.length) return false;
    for (let i = 0; i < keysA.length; i++) {
      const k = keysA[i];
      if (sa[k] !== sb[k]) return false;
    }
    return true;
  }

  function cellSnapshotsEqual(a, b) {
    if (a === null && b === null) return true;
    if (a === null || b === null) return false;
    return a.raw === b.raw && stylesEqual(a.style, b.style);
  }

  function normalizeNewlines(str) {
    return String(str).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }

  function formatCellForTsv(cell) {
    if (!cell) return '';
    let text = '';
    if (cell.error) {
      text = String(cell.error);
    } else if (
      cell.value !== null &&
      cell.value !== undefined &&
      cell.value !== ''
    ) {
      if (typeof cell.value === 'boolean') {
        text = cell.value ? 'TRUE' : 'FALSE';
      } else {
        text = String(cell.value);
      }
    } else if (cell.raw) {
      text = String(cell.raw);
    }
    return text.replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
  }

  class WorkbookStore {
    constructor(options = {}) {
      this.rows = options.rows || MS.Constants.DEFAULT_ROWS;
      this.cols = options.cols || MS.Constants.DEFAULT_COLS;
      this.cells = {};
      this.colWidths = {};
      this.selection = {
        anchor: { row: 0, col: 0 },
        focus: { row: 0, col: 0 },
      };
      this.clipboard = null;
      this.undoStack = [];
      this.redoStack = [];
      this.listeners = new Set();
      this.engine = MS.FormulaEngine.create(this);
    }

    subscribe(fn) {
      if (typeof fn !== 'function') {
        return function () {};
      }
      this.listeners.add(fn);
      const listeners = this.listeners;
      return function unsubscribe() {
        listeners.delete(fn);
      };
    }

    _emit(event) {
      this.listeners.forEach(function (fn) {
        fn(event);
      });
    }

    _cloneSelection(sel) {
      const target = sel || this.selection;
      return {
        anchor: { row: target.anchor.row, col: target.anchor.col },
        focus: { row: target.focus.row, col: target.focus.col },
      };
    }

    _clampCoord(coord) {
      return {
        row: MS.Utils.clamp(coord.row, 0, this.rows - 1),
        col: MS.Utils.clamp(coord.col, 0, this.cols - 1),
      };
    }

    _clampRange(range) {
      const src = range || this.getSelectionRange();
      const r1 = MS.Utils.clamp(
        Math.min(src.startRow, src.endRow),
        0,
        this.rows - 1
      );
      const r2 = MS.Utils.clamp(
        Math.max(src.startRow, src.endRow),
        0,
        this.rows - 1
      );
      const c1 = MS.Utils.clamp(
        Math.min(src.startCol, src.endCol),
        0,
        this.cols - 1
      );
      const c2 = MS.Utils.clamp(
        Math.max(src.startCol, src.endCol),
        0,
        this.cols - 1
      );
      return { startRow: r1, endRow: r2, startCol: c1, endCol: c2 };
    }

    _resolveCellId(id) {
      if (typeof id !== 'string') return null;
      const parsed = MS.Utils.parseCellId(id);
      if (
        !parsed ||
        !MS.Utils.isValidCoord(parsed.row, parsed.col, this.rows, this.cols)
      ) {
        return null;
      }
      return parsed.id;
    }

    _snapshotCell(id) {
      const cell = this.cells[id];
      if (!cell) return null;
      const raw = cell.raw == null ? '' : String(cell.raw);
      const style = cleanStyle(cell.style);
      if (raw === '' && MS.Utils.isStyleEmpty(style)) {
        return null;
      }
      return { raw, style };
    }

    getCell(id) {
      return this.cells[id] || null;
    }

    ensureCell(id) {
      if (!this.cells[id]) {
        this.cells[id] = { raw: '', value: null, error: null, style: {} };
      }
      return this.cells[id];
    }

    pruneCellIfEmpty(id) {
      const cell = this.cells[id];
      if (!cell) return false;
      const raw = cell.raw == null ? '' : String(cell.raw);
      if (raw === '' && MS.Utils.isStyleEmpty(cell.style)) {
        delete this.cells[id];
        return true;
      }
      return false;
    }

    getColWidth(col) {
      return this.colWidths[col] || MS.Constants.DEFAULT_COL_WIDTH;
    }

    getSelectionRange() {
      return MS.Utils.normalizeRange(
        this.selection.anchor,
        this.selection.focus
      );
    }

    getActiveCellId() {
      return MS.Utils.toCellId(
        this.selection.anchor.row,
        this.selection.anchor.col
      );
    }

    setSelection(anchor, focus = anchor) {
      const nextAnchor = this._clampCoord(anchor);
      const nextFocus = this._clampCoord(focus || anchor);
      this.selection = {
        anchor: nextAnchor,
        focus: nextFocus,
      };
      this._emit({
        type: 'selection',
        selection: this._cloneSelection(),
        range: this.getSelectionRange(),
        activeCellId: this.getActiveCellId(),
      });
    }

    moveSelection(dRow, dCol, extend = false) {
      if (extend) {
        const nextFocus = this._clampCoord({
          row: this.selection.focus.row + dRow,
          col: this.selection.focus.col + dCol,
        });
        this.setSelection(this.selection.anchor, nextFocus);
      } else {
        const nextAnchor = this._clampCoord({
          row: this.selection.anchor.row + dRow,
          col: this.selection.anchor.col + dCol,
        });
        this.setSelection(nextAnchor, nextAnchor);
      }
    }

    _commitTransaction(affectedCellMapBefore, affectedCellMapAfter, options = {}) {
      if (options.recordHistory === false) return;

      const entry = {
        beforeCells: MS.Utils.deepClone(affectedCellMapBefore || {}),
        afterCells: MS.Utils.deepClone(affectedCellMapAfter || {}),
        beforeColWidths: MS.Utils.deepClone(options.beforeColWidths || {}),
        afterColWidths: MS.Utils.deepClone(options.afterColWidths || {}),
        beforeSelection: this._cloneSelection(options.beforeSelection),
        afterSelection: this._cloneSelection(options.afterSelection),
        fullRecalc: Boolean(options.fullRecalc),
      };

      this.undoStack.push(entry);
      if (this.undoStack.length > MS.Constants.MAX_HISTORY) {
        this.undoStack.shift();
      }
      this.redoStack.length = 0;

      this._emit({
        type: 'history',
        canUndo: this.canUndo(),
        canRedo: this.canRedo(),
      });
    }

    canUndo() {
      return this.undoStack.length > 0;
    }

    canRedo() {
      return this.redoStack.length > 0;
    }

    _applyHistoryState(cellsMap, colWidthsMap, selectionSnap, fullRecalc) {
      const touchedIds = new Set();
      const rawChangedIds = [];

      const cellIds = Object.keys(cellsMap || {});
      for (let i = 0; i < cellIds.length; i++) {
        const id = cellIds[i];
        const snap = cellsMap[id];
        touchedIds.add(id);

        const existing = this.cells[id];
        const prevRaw = existing ? existing.raw : '';

        if (snap === null || snap === undefined) {
          delete this.cells[id];
          if (prevRaw !== '') {
            rawChangedIds.push(id);
          }
        } else {
          const nextRaw = snap.raw == null ? '' : String(snap.raw);
          const nextStyle = cleanStyle(snap.style);
          if (nextRaw === '' && MS.Utils.isStyleEmpty(nextStyle)) {
            delete this.cells[id];
          } else if (existing) {
            existing.raw = nextRaw;
            existing.style = nextStyle;
            if (nextRaw === '') {
              existing.value = null;
              existing.error = null;
            }
          } else {
            this.cells[id] = {
              raw: nextRaw,
              value: null,
              error: null,
              style: nextStyle,
            };
          }
          if (prevRaw !== nextRaw) {
            rawChangedIds.push(id);
          }
        }
      }

      const affectedCells = new Set(touchedIds);
      if (fullRecalc) {
        const evaluated = this.engine.evaluateAll();
        if (evaluated) {
          evaluated.forEach(function (cid) {
            affectedCells.add(cid);
          });
        }
      } else if (rawChangedIds.length > 0) {
        const recalculated = this.engine.recalculateFrom(rawChangedIds);
        if (recalculated) {
          recalculated.forEach(function (cid) {
            affectedCells.add(cid);
          });
        }
      }

      const changedCols = [];
      const colKeys = Object.keys(colWidthsMap || {});
      for (let i = 0; i < colKeys.length; i++) {
        const col = Number(colKeys[i]);
        const width = colWidthsMap[colKeys[i]];
        if (!Number.isInteger(col) || col < 0 || col >= this.cols) continue;
        if (width === null || width === undefined) {
          delete this.colWidths[col];
        } else {
          this.colWidths[col] = width;
        }
        changedCols.push(col);
      }

      if (selectionSnap && selectionSnap.anchor) {
        this.selection = {
          anchor: this._clampCoord(selectionSnap.anchor),
          focus: this._clampCoord(selectionSnap.focus || selectionSnap.anchor),
        };
      }

      if (affectedCells.size > 0) {
        this._emit({ type: 'cells', affectedCells });
      }
      if (changedCols.length > 0) {
        this._emit({
          type: 'colWidth',
          col: changedCols.length === 1 ? changedCols[0] : null,
          width:
            changedCols.length === 1
              ? this.getColWidth(changedCols[0])
              : null,
          cols: changedCols,
        });
      }
      if (selectionSnap) {
        this._emit({
          type: 'selection',
          selection: this._cloneSelection(),
          range: this.getSelectionRange(),
          activeCellId: this.getActiveCellId(),
        });
      }
      this._emit({
        type: 'history',
        canUndo: this.canUndo(),
        canRedo: this.canRedo(),
      });
    }

    undo() {
      if (!this.canUndo()) return false;
      const entry = this.undoStack.pop();
      this.redoStack.push(entry);
      this._applyHistoryState(
        entry.beforeCells,
        entry.beforeColWidths,
        entry.beforeSelection,
        entry.fullRecalc
      );
      return true;
    }

    redo() {
      if (!this.canRedo()) return false;
      const entry = this.redoStack.pop();
      this.undoStack.push(entry);
      this._applyHistoryState(
        entry.afterCells,
        entry.afterColWidths,
        entry.afterSelection,
        entry.fullRecalc
      );
      return true;
    }

    setCellRaw(id, rawValue, opts = {}) {
      const canonicalId = this._resolveCellId(id);
      if (!canonicalId) return new Set();

      const recordHistory = opts.recordHistory !== false;
      const nextRaw =
        rawValue === null || rawValue === undefined ? '' : String(rawValue);
      const beforeSnap = this._snapshotCell(canonicalId);
      const prevRaw = beforeSnap ? beforeSnap.raw : '';

      if (prevRaw === nextRaw) {
        return new Set();
      }

      const beforeSelection = this._cloneSelection();

      if (nextRaw === '') {
        const existing = this.cells[canonicalId];
        if (existing) {
          existing.raw = '';
          existing.value = null;
          existing.error = null;
          this.pruneCellIfEmpty(canonicalId);
        }
      } else {
        const cell = this.ensureCell(canonicalId);
        cell.raw = nextRaw;
      }

      const affected = new Set();
      const recalculated = this.engine.recalculateFrom([canonicalId]);
      if (recalculated) {
        recalculated.forEach(function (cid) {
          affected.add(cid);
        });
      }
      affected.add(canonicalId);

      const afterSnap = this._snapshotCell(canonicalId);

      if (recordHistory) {
        const beforeMap = {};
        const afterMap = {};
        beforeMap[canonicalId] = beforeSnap;
        afterMap[canonicalId] = afterSnap;
        this._commitTransaction(beforeMap, afterMap, {
          beforeSelection,
          afterSelection: this._cloneSelection(),
        });
      }

      this._emit({ type: 'cells', affectedCells: affected });
      return affected;
    }

    batchUpdateCells(updates, opts = {}) {
      if (!Array.isArray(updates) || updates.length === 0) {
        return new Set();
      }

      const recordHistory = opts.recordHistory !== false;
      const beforeSelection = opts.beforeSelection
        ? this._cloneSelection(opts.beforeSelection)
        : this._cloneSelection();

      const beforeMap = {};
      const order = [];

      for (let i = 0; i < updates.length; i++) {
        const u = updates[i];
        if (!u || !u.id) continue;
        const canonicalId = this._resolveCellId(u.id);
        if (!canonicalId) continue;

        if (!Object.prototype.hasOwnProperty.call(beforeMap, canonicalId)) {
          beforeMap[canonicalId] = this._snapshotCell(canonicalId);
          order.push(canonicalId);
        }

        let cell = this.cells[canonicalId] || null;

        if (Object.prototype.hasOwnProperty.call(u, 'raw') && u.raw !== undefined) {
          const nextRaw = u.raw === null ? '' : String(u.raw);
          if (!cell && nextRaw !== '') {
            cell = this.ensureCell(canonicalId);
          }
          if (cell) {
            cell.raw = nextRaw;
            if (nextRaw === '') {
              cell.value = null;
              cell.error = null;
            }
          }
        }

        if (
          Object.prototype.hasOwnProperty.call(u, 'replaceStyle') &&
          u.replaceStyle !== undefined
        ) {
          const cleaned = cleanStyle(u.replaceStyle);
          if (!cell && !MS.Utils.isStyleEmpty(cleaned)) {
            cell = this.ensureCell(canonicalId);
          }
          if (cell) {
            cell.style = cleaned;
          }
        }

        if (u.stylePatch && typeof u.stylePatch === 'object') {
          const merged = cleanStyle(
            Object.assign({}, cell ? cell.style : {}, u.stylePatch)
          );
          if (!cell && !MS.Utils.isStyleEmpty(merged)) {
            cell = this.ensureCell(canonicalId);
          }
          if (cell) {
            cell.style = merged;
          }
        }

        this.pruneCellIfEmpty(canonicalId);
      }

      const diffBefore = {};
      const diffAfter = {};
      const rawChangedIds = [];
      const changedStyleOrRawIds = [];

      for (let i = 0; i < order.length; i++) {
        const id = order[i];
        const beforeSnap = beforeMap[id];
        const afterSnap = this._snapshotCell(id);
        if (!cellSnapshotsEqual(beforeSnap, afterSnap)) {
          diffBefore[id] = beforeSnap;
          diffAfter[id] = afterSnap;
          changedStyleOrRawIds.push(id);
          const prevRaw = beforeSnap ? beforeSnap.raw : '';
          const nextRaw = afterSnap ? afterSnap.raw : '';
          if (prevRaw !== nextRaw) {
            rawChangedIds.push(id);
          }
        }
      }

      const hasSelectionUpdate = Boolean(
        opts.afterSelection && opts.afterSelection.anchor
      );

      if (changedStyleOrRawIds.length === 0 && !hasSelectionUpdate) {
        return new Set();
      }

      const affected = new Set(changedStyleOrRawIds);
      if (rawChangedIds.length > 0) {
        const recalculated = this.engine.recalculateFrom(rawChangedIds);
        if (recalculated) {
          recalculated.forEach(function (cid) {
            affected.add(cid);
          });
        }
      }

      if (hasSelectionUpdate) {
        this.selection = {
          anchor: this._clampCoord(opts.afterSelection.anchor),
          focus: this._clampCoord(
            opts.afterSelection.focus || opts.afterSelection.anchor
          ),
        };
      }

      if (recordHistory && changedStyleOrRawIds.length > 0) {
        this._commitTransaction(diffBefore, diffAfter, {
          beforeSelection,
          afterSelection: this._cloneSelection(),
        });
      }

      if (affected.size > 0) {
        this._emit({ type: 'cells', affectedCells: affected });
      }
      if (hasSelectionUpdate) {
        this._emit({
          type: 'selection',
          selection: this._cloneSelection(),
          range: this.getSelectionRange(),
          activeCellId: this.getActiveCellId(),
        });
      }

      return affected;
    }

    clearRange(range, opts = {}) {
      const r = this._clampRange(range);
      const updates = [];
      for (let row = r.startRow; row <= r.endRow; row++) {
        for (let col = r.startCol; col <= r.endCol; col++) {
          const id = MS.Utils.toCellId(row, col);
          const cell = this.cells[id];
          if (cell && cell.raw !== '') {
            updates.push({ id, raw: '' });
          }
        }
      }
      return this.batchUpdateCells(updates, opts);
    }

    applyStyleToRange(range, stylePatch, opts = {}) {
      if (!stylePatch || typeof stylePatch !== 'object') {
        return new Set();
      }
      const r = this._clampRange(range);
      const updates = [];
      for (let row = r.startRow; row <= r.endRow; row++) {
        for (let col = r.startCol; col <= r.endCol; col++) {
          updates.push({
            id: MS.Utils.toCellId(row, col),
            stylePatch,
          });
        }
      }
      return this.batchUpdateCells(updates, opts);
    }

    toggleStyleInRange(range, prop, opts = {}) {
      if (!prop) return new Set();
      const activeCell = this.getCell(this.getActiveCellId());
      const current = Boolean(
        activeCell && activeCell.style && activeCell.style[prop]
      );
      const patch = {};
      patch[prop] = !current;
      return this.applyStyleToRange(range, patch, opts);
    }

    clearFormatInRange(range, opts = {}) {
      const r = this._clampRange(range);
      const updates = [];
      for (let row = r.startRow; row <= r.endRow; row++) {
        for (let col = r.startCol; col <= r.endCol; col++) {
          const id = MS.Utils.toCellId(row, col);
          const cell = this.cells[id];
          if (cell && !MS.Utils.isStyleEmpty(cell.style)) {
            updates.push({ id, replaceStyle: {} });
          }
        }
      }
      return this.batchUpdateCells(updates, opts);
    }

    setColWidth(col, width, recordHistory = true) {
      if (!Number.isInteger(col) || col < 0 || col >= this.cols) {
        return MS.Constants.DEFAULT_COL_WIDTH;
      }
      const numeric = Number(width);
      if (!Number.isFinite(numeric)) {
        return this.getColWidth(col);
      }
      const clamped = Math.round(
        MS.Utils.clamp(
          numeric,
          MS.Constants.MIN_COL_WIDTH,
          MS.Constants.MAX_COL_WIDTH
        )
      );

      const beforeStored = Object.prototype.hasOwnProperty.call(
        this.colWidths,
        col
      )
        ? this.colWidths[col]
        : null;
      const beforeEffective = this.getColWidth(col);

      if (beforeEffective === clamped) {
        return clamped;
      }

      if (clamped === MS.Constants.DEFAULT_COL_WIDTH) {
        delete this.colWidths[col];
      } else {
        this.colWidths[col] = clamped;
      }

      const afterStored = Object.prototype.hasOwnProperty.call(
        this.colWidths,
        col
      )
        ? this.colWidths[col]
        : null;

      if (recordHistory) {
        const beforeColWidths = {};
        const afterColWidths = {};
        beforeColWidths[col] = beforeStored;
        afterColWidths[col] = afterStored;
        const sel = this._cloneSelection();
        this._commitTransaction(
          {},
          {},
          {
            beforeColWidths,
            afterColWidths,
            beforeSelection: sel,
            afterSelection: sel,
          }
        );
      }

      this._emit({
        type: 'colWidth',
        col,
        width: clamped,
        cols: [col],
      });
      return clamped;
    }

    commitColWidthResize(col, beforeWidth, afterWidth) {
      if (!Number.isInteger(col) || col < 0 || col >= this.cols) {
        return MS.Constants.DEFAULT_COL_WIDTH;
      }
      const beforeNum = Number(beforeWidth);
      const afterNum = Number(afterWidth);
      if (!Number.isFinite(beforeNum) || !Number.isFinite(afterNum)) {
        return this.getColWidth(col);
      }
      const beforeClamped = Math.round(
        MS.Utils.clamp(
          beforeNum,
          MS.Constants.MIN_COL_WIDTH,
          MS.Constants.MAX_COL_WIDTH
        )
      );
      const afterClamped = Math.round(
        MS.Utils.clamp(
          afterNum,
          MS.Constants.MIN_COL_WIDTH,
          MS.Constants.MAX_COL_WIDTH
        )
      );

      if (afterClamped === MS.Constants.DEFAULT_COL_WIDTH) {
        delete this.colWidths[col];
      } else {
        this.colWidths[col] = afterClamped;
      }

      if (beforeClamped === afterClamped) {
        this._emit({
          type: 'colWidth',
          col,
          width: afterClamped,
          cols: [col],
        });
        return afterClamped;
      }

      const beforeColWidths = {};
      const afterColWidths = {};
      beforeColWidths[col] =
        beforeClamped === MS.Constants.DEFAULT_COL_WIDTH ? null : beforeClamped;
      afterColWidths[col] =
        afterClamped === MS.Constants.DEFAULT_COL_WIDTH ? null : afterClamped;

      const sel = this._cloneSelection();
      this._commitTransaction(
        {},
        {},
        {
          beforeColWidths,
          afterColWidths,
          beforeSelection: sel,
          afterSelection: sel,
        }
      );

      this._emit({
        type: 'colWidth',
        col,
        width: afterClamped,
        cols: [col],
      });
      return afterClamped;
    }

    copySelection(isCut = false) {
      const range = this.getSelectionRange();
      const rows = [];
      const tsvLines = [];

      for (let r = range.startRow; r <= range.endRow; r++) {
        const rowItems = [];
        const tsvCols = [];
        for (let c = range.startCol; c <= range.endCol; c++) {
          const id = MS.Utils.toCellId(r, c);
          const cell = this.getCell(id);
          rowItems.push({
            raw: cell ? cell.raw : '',
            style: cell && cell.style ? cleanStyle(cell.style) : {},
          });
          tsvCols.push(formatCellForTsv(cell));
        }
        rows.push(rowItems);
        tsvLines.push(tsvCols.join('\t'));
      }

      const tsvText = tsvLines.join('\n');
      this.clipboard = {
        range: {
          startRow: range.startRow,
          endRow: range.endRow,
          startCol: range.startCol,
          endCol: range.endCol,
        },
        rows,
        isCut: Boolean(isCut),
        tsvText,
      };

      this._emit({
        type: 'clipboard',
        clipboard: this.clipboard,
      });
      return tsvText;
    }

    clearClipboard() {
      if (this.clipboard !== null) {
        this.clipboard = null;
        this._emit({
          type: 'clipboard',
          clipboard: null,
        });
      }
    }

    pasteAtSelection(externalTsvText = null) {
      const hasExternal =
        typeof externalTsvText === 'string' && externalTsvText.length > 0;
      const useInternal =
        Boolean(this.clipboard) &&
        (!hasExternal ||
          normalizeNewlines(externalTsvText) ===
            normalizeNewlines(this.clipboard.tsvText));

      const sel = this.getSelectionRange();

      if (useInternal) {
        const clip = this.clipboard;
        const srcH = clip.rows.length;
        const srcW = srcH > 0 ? clip.rows[0].length : 0;
        if (srcH === 0 || srcW === 0) return new Set();

        const selH = sel.endRow - sel.startRow + 1;
        const selW = sel.endCol - sel.startCol + 1;

        let destH = srcH;
        let destW = srcW;
        if (
          selH % srcH === 0 &&
          selW % srcW === 0 &&
          (selH > srcH || selW > srcW)
        ) {
          destH = selH;
          destW = selW;
        }

        const endRow = Math.min(this.rows - 1, sel.startRow + destH - 1);
        const endCol = Math.min(this.cols - 1, sel.startCol + destW - 1);

        const updates = [];
        const targetIds = new Set();

        for (let r = sel.startRow; r <= endRow; r++) {
          for (let c = sel.startCol; c <= endCol; c++) {
            const ri = (r - sel.startRow) % srcH;
            const ci = (c - sel.startCol) % srcW;
            const srcItem = clip.rows[ri][ci];
            const srcRow = clip.range.startRow + ri;
            const srcCol = clip.range.startCol + ci;
            const dRow = r - srcRow;
            const dCol = c - srcCol;

            const shiftedRaw = MS.Utils.shiftFormula(
              srcItem.raw,
              dRow,
              dCol,
              this.rows,
              this.cols
            );
            const targetId = MS.Utils.toCellId(r, c);
            targetIds.add(targetId);
            updates.push({
              id: targetId,
              raw: shiftedRaw,
              replaceStyle: cleanStyle(srcItem.style),
            });
          }
        }

        if (clip.isCut) {
          for (let sr = clip.range.startRow; sr <= clip.range.endRow; sr++) {
            for (let sc = clip.range.startCol; sc <= clip.range.endCol; sc++) {
              const srcId = MS.Utils.toCellId(sr, sc);
              if (!targetIds.has(srcId)) {
                updates.push({
                  id: srcId,
                  raw: '',
                  replaceStyle: {},
                });
              }
            }
          }
        }

        const afterSelection = {
          anchor: { row: sel.startRow, col: sel.startCol },
          focus: { row: endRow, col: endCol },
        };

        const affected = this.batchUpdateCells(updates, {
          recordHistory: true,
          afterSelection,
        });

        if (clip.isCut) {
          this.clearClipboard();
        }
        return affected;
      }

      if (hasExternal) {
        const trimmedTrailing = externalTsvText.replace(/\r?\n$/, '');
        const rawLines = trimmedTrailing.split(/\r?\n/);
        const updates = [];
        let maxRow = sel.startRow;
        let maxCol = sel.startCol;

        for (let ri = 0; ri < rawLines.length; ri++) {
          const r = sel.startRow + ri;
          if (r >= this.rows) break;
          const cols = rawLines[ri].split('\t');
          for (let ci = 0; ci < cols.length; ci++) {
            const c = sel.startCol + ci;
            if (c >= this.cols) break;
            updates.push({
              id: MS.Utils.toCellId(r, c),
              raw: cols[ci],
            });
            if (r > maxRow) maxRow = r;
            if (c > maxCol) maxCol = c;
          }
        }

        if (updates.length === 0) return new Set();

        const afterSelection = {
          anchor: { row: sel.startRow, col: sel.startCol },
          focus: { row: maxRow, col: maxCol },
        };

        return this.batchUpdateCells(updates, {
          recordHistory: true,
          afterSelection,
        });
      }

      return new Set();
    }

    toSnapshot() {
      const cellsOut = {};
      const ids = Object.keys(this.cells);
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const snap = this._snapshotCell(id);
        if (!snap) continue;
        if (MS.Utils.isStyleEmpty(snap.style)) {
          cellsOut[id] = { raw: snap.raw };
        } else {
          cellsOut[id] = {
            raw: snap.raw,
            style: MS.Utils.deepClone(snap.style),
          };
        }
      }

      const colWidthsOut = {};
      const colKeys = Object.keys(this.colWidths);
      for (let i = 0; i < colKeys.length; i++) {
        const col = Number(colKeys[i]);
        const w = this.colWidths[colKeys[i]];
        if (
          Number.isInteger(col) &&
          col >= 0 &&
          col < this.cols &&
          Number.isFinite(w) &&
          w !== MS.Constants.DEFAULT_COL_WIDTH
        ) {
          colWidthsOut[col] = w;
        }
      }

      return {
        version: 1,
        rows: this.rows,
        cols: this.cols,
        cells: cellsOut,
        colWidths: colWidthsOut,
      };
    }

    loadSnapshot(snapshot, opts = {}) {
      const recordHistory = Boolean(opts.recordHistory);
      const silent = Boolean(opts.silent);
      let beforeCells = null;
      let beforeColWidths = null;
      let beforeSelection = null;

      if (recordHistory) {
        beforeCells = {};
        const existingIds = Object.keys(this.cells);
        for (let i = 0; i < existingIds.length; i++) {
          const id = existingIds[i];
          const snap = this._snapshotCell(id);
          if (snap) beforeCells[id] = snap;
        }
        beforeColWidths = Object.assign({}, this.colWidths);
        beforeSelection = this._cloneSelection();
      }

      const data = snapshot && typeof snapshot === 'object' ? snapshot : {};
      if (Number.isInteger(data.rows) && data.rows > 0) {
        this.rows = data.rows;
      }
      if (Number.isInteger(data.cols) && data.cols > 0) {
        this.cols = data.cols;
      }

      this.cells = {};
      this.colWidths = {};

      const srcCells =
        data.cells && typeof data.cells === 'object' ? data.cells : {};
      const rawIds = Object.keys(srcCells);
      for (let i = 0; i < rawIds.length; i++) {
        const rawId = rawIds[i];
        const canonicalId = this._resolveCellId(rawId);
        if (!canonicalId) continue;
        const entry = srcCells[rawId];
        if (entry === null || entry === undefined) continue;

        let raw = '';
        let style = {};
        if (typeof entry === 'object') {
          raw = entry.raw == null ? '' : String(entry.raw);
          style = cleanStyle(entry.style);
        } else {
          raw = String(entry);
        }

        if (raw === '' && MS.Utils.isStyleEmpty(style)) continue;
        this.cells[canonicalId] = {
          raw,
          value: null,
          error: null,
          style,
        };
      }

      const srcWidths =
        data.colWidths && typeof data.colWidths === 'object'
          ? data.colWidths
          : {};
      const widthKeys = Object.keys(srcWidths);
      for (let i = 0; i < widthKeys.length; i++) {
        const col = Number(widthKeys[i]);
        const w = Number(srcWidths[widthKeys[i]]);
        if (
          Number.isInteger(col) &&
          col >= 0 &&
          col < this.cols &&
          Number.isFinite(w)
        ) {
          const clamped = Math.round(
            MS.Utils.clamp(
              w,
              MS.Constants.MIN_COL_WIDTH,
              MS.Constants.MAX_COL_WIDTH
            )
          );
          if (clamped !== MS.Constants.DEFAULT_COL_WIDTH) {
            this.colWidths[col] = clamped;
          }
        }
      }

      if (this.clipboard !== null) {
        this.clipboard = null;
        if (!silent) {
          this._emit({ type: 'clipboard', clipboard: null });
        }
      }

      this.selection = {
        anchor: { row: 0, col: 0 },
        focus: { row: 0, col: 0 },
      };

      const evaluated = this.engine.evaluateAll() || new Set();

      if (recordHistory) {
        const unionCellIds = new Set([
          ...Object.keys(beforeCells),
          ...Object.keys(this.cells),
        ]);
        const diffBeforeCells = {};
        const diffAfterCells = {};
        let hasCellDiff = false;

        unionCellIds.forEach((id) => {
          const bSnap = Object.prototype.hasOwnProperty.call(beforeCells, id)
            ? beforeCells[id]
            : null;
          const aSnap = this._snapshotCell(id);
          if (!cellSnapshotsEqual(bSnap, aSnap)) {
            diffBeforeCells[id] = bSnap;
            diffAfterCells[id] = aSnap;
            hasCellDiff = true;
          }
        });

        const unionCols = new Set([
          ...Object.keys(beforeColWidths),
          ...Object.keys(this.colWidths),
        ]);
        const diffBeforeCols = {};
        const diffAfterCols = {};
        let hasColDiff = false;

        unionCols.forEach((colKey) => {
          const bW = Object.prototype.hasOwnProperty.call(
            beforeColWidths,
            colKey
          )
            ? beforeColWidths[colKey]
            : null;
          const aW = Object.prototype.hasOwnProperty.call(
            this.colWidths,
            colKey
          )
            ? this.colWidths[colKey]
            : null;
          if (bW !== aW) {
            diffBeforeCols[colKey] = bW;
            diffAfterCols[colKey] = aW;
            hasColDiff = true;
          }
        });

        if (hasCellDiff || hasColDiff) {
          this._commitTransaction(diffBeforeCells, diffAfterCells, {
            beforeColWidths: diffBeforeCols,
            afterColWidths: diffAfterCols,
            beforeSelection,
            afterSelection: this._cloneSelection(),
            fullRecalc: true,
          });
        }
      } else {
        this.undoStack = [];
        this.redoStack = [];
        if (!silent) {
          this._emit({
            type: 'history',
            canUndo: false,
            canRedo: false,
          });
        }
      }

      if (!silent) {
        this._emit({
          type: 'reset',
          affectedCells: evaluated,
        });
        this._emit({
          type: 'selection',
          selection: this._cloneSelection(),
          range: this.getSelectionRange(),
          activeCellId: this.getActiveCellId(),
        });
      }
    }

    resetEmpty(opts = {}) {
      this.loadSnapshot(
        {
          version: 1,
          rows: this.rows,
          cols: this.cols,
          cells: {},
          colWidths: {},
        },
        opts
      );
    }

    getSelectionStats() {
      const range = this.getSelectionRange();
      let count = 0;
      let numericCount = 0;
      let sum = 0;
      let min = Infinity;
      let max = -Infinity;

      for (let r = range.startRow; r <= range.endRow; r++) {
        for (let c = range.startCol; c <= range.endCol; c++) {
          const cell = this.getCell(MS.Utils.toCellId(r, c));
          if (!cell || cell.raw === '' || cell.raw == null) continue;

          const hasError = Boolean(cell.error);
          const hasValue =
            cell.value !== null &&
            cell.value !== undefined &&
            cell.value !== '';

          if (!hasError && !hasValue) continue;
          count++;

          if (
            !hasError &&
            typeof cell.value === 'number' &&
            Number.isFinite(cell.value)
          ) {
            numericCount++;
            sum += cell.value;
            if (cell.value < min) min = cell.value;
            if (cell.value > max) max = cell.value;
          }
        }
      }

      if (numericCount === 0) {
        return {
          count,
          numericCount: 0,
          sum: null,
          avg: null,
          min: null,
          max: null,
        };
      }

      const normalizedSum = sum === 0 ? 0 : sum;
      const avg = normalizedSum / numericCount;
      return {
        count,
        numericCount,
        sum: normalizedSum,
        avg: avg === 0 ? 0 : avg,
        min: min === 0 ? 0 : min,
        max: max === 0 ? 0 : max,
      };
    }
  }

  return WorkbookStore;
})();
