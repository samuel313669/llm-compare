(function (root) {
  'use strict';

  const MS = (root.MiniSheet = root.MiniSheet || {});
  const address =
    MS.address || (typeof require === 'function' ? require('./address.js') : null);
  const formula =
    MS.formula || (typeof require === 'function' ? require('./formula.js') : null);

  const MAX_HISTORY = 100;
  const DEFAULT_COL_WIDTH = 104;

  function cloneStyle(style) {
    if (!style || typeof style !== 'object') return {};
    const out = {};
    const keys = Object.keys(style);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (style[k] !== undefined && style[k] !== null && style[k] !== '') {
        out[k] = style[k];
      }
    }
    return out;
  }

  function hasStyleKeys(style) {
    return !!style && Object.keys(style).length > 0;
  }

  function fallbackParseUserInput(raw) {
    if (raw === null || raw === undefined) {
      return { value: null, type: 'empty', suggestedFormat: null };
    }
    const str = String(raw);
    if (str === '') {
      return { value: null, type: 'empty', suggestedFormat: null };
    }
    if (str.startsWith("'")) {
      return { value: str.slice(1), type: 'string', suggestedFormat: null };
    }
    const trimmed = str.trim();
    if (trimmed === '') {
      return { value: str, type: 'string', suggestedFormat: null };
    }
    const upper = trimmed.toUpperCase();
    if (upper === 'TRUE') {
      return { value: true, type: 'bool', suggestedFormat: null };
    }
    if (upper === 'FALSE') {
      return { value: false, type: 'bool', suggestedFormat: null };
    }
    // Percentage literal e.g. "12.5%"
    if (/^[+-]?(\d+\.?\d*|\.\d+)\s*%$/.test(trimmed)) {
      const num = Number(trimmed.slice(0, -1).trim()) / 100;
      if (Number.isFinite(num)) {
        return { value: num === 0 ? 0 : num, type: 'number', suggestedFormat: 'percent' };
      }
    }
    // Currency literal e.g. "¥1,234.56" or "$99.5"
    if (/^[¥$€£]\s*[+-]?\d{1,3}(,\d{3})*(\.\d+)?$|^[+-]?\s*[¥$€£]\s*\d+(\.\d+)?$/.test(trimmed)) {
      const cleaned = trimmed.replace(/[¥$€£,\s]/g, '');
      const num = Number(cleaned);
      if (Number.isFinite(num)) {
        return { value: num === 0 ? 0 : num, type: 'number', suggestedFormat: 'currency' };
      }
    }
    // Plain number (optionally with thousands commas)
    if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isFinite(num)) {
        return { value: num === 0 ? 0 : num, type: 'number', suggestedFormat: null };
      }
    }
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(trimmed)) {
      const num = Number(trimmed.replace(/,/g, ''));
      if (Number.isFinite(num)) {
        return { value: num === 0 ? 0 : num, type: 'number', suggestedFormat: null };
      }
    }
    return { value: str, type: 'string', suggestedFormat: null };
  }

  function inferType(value) {
    if (value === null || value === undefined || value === '') return 'empty';
    if (typeof value === 'boolean') return 'bool';
    if (typeof value === 'number') return 'number';
    return 'string';
  }

  function emptyComputed() {
    return { value: null, isError: false, error: null, type: 'empty' };
  }

  function errorComputed(code) {
    return { value: code, isError: true, error: code, type: 'error' };
  }

  /**
   * Iterative Tarjan SCC algorithm to detect every node participating in
   * a cycle (SCC size > 1 or explicit self-loop u -> u) without recursion
   * stack risk, returning SCCs in reverse topological order (upstream first
   * when edges follow precedents -> dependents? Wait: if adjacency is
   * `precedents`, DFS visits upstream first and emits SCCs in valid
   * evaluation order: dependencies BEFORE dependents!).
   */
  function findSCCsInEvalOrder(nodes, getPrecedentsInSet) {
    let index = 0;
    const indices = new Map();
    const lowlink = new Map();
    const onStack = new Set();
    const tarjanStack = [];
    const sccs = [];

    for (let s = 0; s < nodes.length; s++) {
      const start = nodes[s];
      if (indices.has(start)) continue;

      const callStack = [{ node: start, neighbors: getPrecedentsInSet(start), nextIdx: 0 }];
      indices.set(start, index);
      lowlink.set(start, index);
      index++;
      tarjanStack.push(start);
      onStack.add(start);

      while (callStack.length > 0) {
        const frame = callStack[callStack.length - 1];
        const v = frame.node;

        if (frame.nextIdx < frame.neighbors.length) {
          const w = frame.neighbors[frame.nextIdx++];
          if (!indices.has(w)) {
            indices.set(w, index);
            lowlink.set(w, index);
            index++;
            tarjanStack.push(w);
            onStack.add(w);
            callStack.push({ node: w, neighbors: getPrecedentsInSet(w), nextIdx: 0 });
          } else if (onStack.has(w)) {
            if (indices.get(w) < lowlink.get(v)) {
              lowlink.set(v, indices.get(w));
            }
          }
        } else {
          callStack.pop();
          if (callStack.length > 0) {
            const parent = callStack[callStack.length - 1].node;
            if (lowlink.get(v) < lowlink.get(parent)) {
              lowlink.set(parent, lowlink.get(v));
            }
          }
          if (lowlink.get(v) === indices.get(v)) {
            const comp = [];
            while (true) {
              const w = tarjanStack.pop();
              onStack.delete(w);
              comp.push(w);
              if (w === v) break;
            }
            sccs.push(comp);
          }
        }
      }
    }

    return sccs;
  }

  class Workbook {
    constructor(options) {
      const opts = options || {};
      this.rows = Number.isInteger(opts.rows) && opts.rows > 0 ? opts.rows : 50;
      this.cols = Number.isInteger(opts.cols) && opts.cols > 0 ? opts.cols : 26;
      this.cells = new Map(); // id -> { raw, style }
      this.parsedAsts = new Map(); // id -> { ok, ast?, error? }
      this.computed = new Map(); // id -> { value, isError, error, type }
      this.precedents = new Map(); // id -> Set<upstreamId>
      this.dependents = new Map(); // id -> Set<downstreamId>
      this.colWidths = new Map(); // colIndex -> widthPx
      this.undoStack = [];
      this.redoStack = [];
      this.version = 1;
    }

    isInBounds(row, col) {
      return (
        Number.isInteger(row) &&
        Number.isInteger(col) &&
        row >= 0 &&
        row < this.rows &&
        col >= 0 &&
        col < this.cols
      );
    }

    getCellId(row, col) {
      if (!this.isInBounds(row, col)) return '';
      return address.formatCellId(row, col);
    }

    _resolveId(idOrRow, col) {
      if (typeof idOrRow === 'number') {
        return this.getCellId(idOrRow, col);
      }
      const parsed = address.parseCellId(idOrRow);
      if (!parsed || !this.isInBounds(parsed.row, parsed.col)) return '';
      return parsed.normalized;
    }

    getRaw(idOrRow, col) {
      const id = this._resolveId(idOrRow, col);
      if (!id) return '';
      const entry = this.cells.get(id);
      return entry && typeof entry.raw === 'string' ? entry.raw : '';
    }

    getStyle(idOrRow, col) {
      const id = this._resolveId(idOrRow, col);
      if (!id) return {};
      const entry = this.cells.get(id);
      return entry ? cloneStyle(entry.style) : {};
    }

    getComputed(idOrRow, col) {
      const id = this._resolveId(idOrRow, col);
      if (!id) return emptyComputed();
      const c = this.computed.get(id);
      return c ? { value: c.value, isError: c.isError, error: c.error, type: c.type } : emptyComputed();
    }

    getDisplayValue(idOrRow, col) {
      const id = this._resolveId(idOrRow, col);
      if (!id) return '';
      const comp = this.getComputed(id);
      if (comp.isError) return comp.error || formula.ERRORS.ERROR;
      const fmt = this.getStyle(id).format || 'general';
      if (MS.format && typeof MS.format.formatValue === 'function') {
        return MS.format.formatValue(comp.value, fmt);
      }
      if (comp.value === null || comp.value === undefined) return '';
      if (typeof comp.value === 'boolean') return comp.value ? 'TRUE' : 'FALSE';
      if (typeof comp.value === 'number') {
        const cleaned = Number(comp.value.toPrecision(12));
        return String(cleaned === 0 ? 0 : cleaned);
      }
      return String(comp.value);
    }

    getColWidth(col) {
      if (this.colWidths.has(col)) return this.colWidths.get(col);
      return DEFAULT_COL_WIDTH;
    }

    setColWidth(col, width, options) {
      const opts = options || {};
      if (!Number.isInteger(col) || col < 0 || col >= this.cols) return false;
      const clamped = Math.max(44, Math.min(600, Math.round(Number(width) || DEFAULT_COL_WIDTH)));
      const prev = this.getColWidth(col);
      if (prev === clamped) return false;
      if (opts.recordHistory !== false) {
        this.pushHistory();
      }
      this.colWidths.set(col, clamped);
      return true;
    }

    getPrecedents(idOrRow, col) {
      const id = this._resolveId(idOrRow, col);
      const set = this.precedents.get(id);
      return set ? Array.from(set) : [];
    }

    getDependents(idOrRow, col) {
      const id = this._resolveId(idOrRow, col);
      const set = this.dependents.get(id);
      return set ? Array.from(set) : [];
    }

    _parseInput(raw) {
      if (MS.format && typeof MS.format.parseUserInput === 'function') {
        return MS.format.parseUserInput(raw);
      }
      return fallbackParseUserInput(raw);
    }

    _setCellEntry(id, raw, styleObj) {
      const hasRaw = typeof raw === 'string' && raw !== '';
      const cleanStyle = cloneStyle(styleObj);
      if (!hasRaw && !hasStyleKeys(cleanStyle)) {
        this.cells.delete(id);
      } else {
        this.cells.set(id, { raw: hasRaw ? raw : '', style: cleanStyle });
      }
    }

    _detachPrecedents(id) {
      const oldPrecs = this.precedents.get(id);
      if (!oldPrecs) return;
      oldPrecs.forEach((upId) => {
        const deps = this.dependents.get(upId);
        if (deps) {
          deps.delete(id);
          if (deps.size === 0) this.dependents.delete(upId);
        }
      });
      this.precedents.delete(id);
    }

    _updateCellFormulaGraph(id) {
      this._detachPrecedents(id);
      const entry = this.cells.get(id);
      const raw = entry ? entry.raw : '';

      if (!raw || !raw.startsWith('=')) {
        this.parsedAsts.delete(id);
        return;
      }

      const parsed = formula.parseFormula(raw);
      if (!parsed.ok) {
        this.parsedAsts.set(id, { ok: false, error: parsed.error || formula.ERRORS.ERROR });
        return;
      }

      const precSet = new Set();
      let outOfBoundsError = false;

      for (let i = 0; i < parsed.cellRefs.length; i++) {
        const refId = parsed.cellRefs[i];
        const p = address.parseCellId(refId);
        if (!p || !this.isInBounds(p.row, p.col)) {
          outOfBoundsError = true;
          break;
        }
        precSet.add(p.normalized);
      }

      if (!outOfBoundsError) {
        for (let i = 0; i < parsed.rangeRefs.length; i++) {
          const rng = parsed.rangeRefs[i];
          const expanded = address.expandRange(rng.start, rng.end, this.rows, this.cols);
          if (!expanded) {
            outOfBoundsError = true;
            break;
          }
          for (let j = 0; j < expanded.length; j++) {
            precSet.add(expanded[j]);
          }
        }
      }

      if (outOfBoundsError) {
        this.parsedAsts.set(id, { ok: false, error: formula.ERRORS.ERROR });
        return;
      }

      this.parsedAsts.set(id, { ok: true, ast: parsed.ast });

      if (precSet.size > 0) {
        this.precedents.set(id, precSet);
        precSet.forEach((upId) => {
          let deps = this.dependents.get(upId);
          if (!deps) {
            deps = new Set();
            this.dependents.set(upId, deps);
          }
          deps.add(id);
        });
      }
    }

    _collectAffectedNodes(seedIds) {
      const visited = new Set();
      const queue = [];
      for (let i = 0; i < seedIds.length; i++) {
        const id = seedIds[i];
        if (!visited.has(id)) {
          visited.add(id);
          queue.push(id);
        }
      }
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const deps = this.dependents.get(cur);
        if (!deps) continue;
        deps.forEach((nextId) => {
          if (!visited.has(nextId)) {
            visited.add(nextId);
            queue.push(nextId);
          }
        });
      }
      return queue;
    }

    _recalculateSubgraph(seedIds) {
      if (!seedIds || seedIds.length === 0) return [];
      const affected = this._collectAffectedNodes(seedIds);
      const affectedSet = new Set(affected);

      const getPrecsInSet = (id) => {
        const p = this.precedents.get(id);
        if (!p) return [];
        const list = [];
        p.forEach((upId) => {
          if (affectedSet.has(upId)) list.push(upId);
        });
        return list;
      };

      const sccs = findSCCsInEvalOrder(affected, getPrecsInSet);
      const cycleNodes = new Set();
      const changed = [];

      const getCellValueForEval = (row, col) => {
        if (!this.isInBounds(row, col)) {
          return { value: null, isError: true, error: formula.ERRORS.ERROR };
        }
        const id = address.formatCellId(row, col);
        const comp = this.computed.get(id);
        if (!comp) return { value: null, isError: false, error: null };
        return { value: comp.value, isError: comp.isError, error: comp.error };
      };

      const bounds = { rows: this.rows, cols: this.cols };

      for (let i = 0; i < sccs.length; i++) {
        const comp = sccs[i];
        const isCycle =
          comp.length > 1 ||
          (comp.length === 1 &&
            this.precedents.has(comp[0]) &&
            this.precedents.get(comp[0]).has(comp[0]));

        if (isCycle) {
          for (let j = 0; j < comp.length; j++) {
            const id = comp[j];
            cycleNodes.add(id);
            this.computed.set(id, errorComputed(formula.ERRORS.CYCLE));
            changed.push(id);
          }
          continue;
        }

        const id = comp[0];
        const entry = this.cells.get(id);
        const raw = entry ? entry.raw : '';

        if (!raw) {
          this.computed.delete(id);
          changed.push(id);
          continue;
        }

        if (!raw.startsWith('=')) {
          const parsedInput = this._parseInput(raw);
          if (parsedInput.type === 'empty') {
            this.computed.delete(id);
          } else {
            this.computed.set(id, {
              value: parsedInput.value,
              isError: false,
              error: null,
              type: parsedInput.type || inferType(parsedInput.value),
            });
          }
          changed.push(id);
          continue;
        }

        const astEntry = this.parsedAsts.get(id);
        if (!astEntry || !astEntry.ok) {
          this.computed.set(
            id,
            errorComputed((astEntry && astEntry.error) || formula.ERRORS.ERROR)
          );
          changed.push(id);
          continue;
        }

        const res = formula.evaluateAst(astEntry.ast, getCellValueForEval, bounds);
        if (!res.ok) {
          this.computed.set(id, errorComputed(res.error || formula.ERRORS.ERROR));
        } else {
          this.computed.set(id, {
            value: res.value,
            isError: false,
            error: null,
            type: inferType(res.value),
          });
        }
        changed.push(id);
      }

      return changed;
    }

    recalculateAll() {
      this.precedents.clear();
      this.dependents.clear();
      this.parsedAsts.clear();
      this.computed.clear();

      const allIds = [];
      this.cells.forEach((_, id) => {
        this._updateCellFormulaGraph(id);
        allIds.push(id);
      });
      return this._recalculateSubgraph(allIds);
    }

    setCellRaw(row, col, raw, options) {
      const opts = options || {};
      return this.batchSetCells([{ row, col, raw: raw === null || raw === undefined ? '' : String(raw) }], opts);
    }

    batchSetCells(updates, options) {
      const opts = options || {};
      if (!Array.isArray(updates) || updates.length === 0) {
        return { changedIds: [] };
      }

      if (opts.recordHistory !== false) {
        this.pushHistory();
      }

      const touched = new Set();

      for (let i = 0; i < updates.length; i++) {
        const u = updates[i];
        if (!u || !this.isInBounds(u.row, u.col)) continue;
        const id = address.formatCellId(u.row, u.col);
        const existing = this.cells.get(id);
        let nextRaw = existing ? existing.raw : '';
        let nextStyle = existing ? cloneStyle(existing.style) : {};

        if (u.raw !== undefined) {
          nextRaw = u.raw === null ? '' : String(u.raw);
        }

        if (u.style !== undefined) {
          if (u.replaceStyle) {
            nextStyle = cloneStyle(u.style);
          } else if (u.style && typeof u.style === 'object') {
            const keys = Object.keys(u.style);
            for (let k = 0; k < keys.length; k++) {
              const key = keys[k];
              const val = u.style[key];
              if (val === null || val === undefined || val === '') {
                delete nextStyle[key];
              } else {
                nextStyle[key] = val;
              }
            }
          }
        } else if (u.raw !== undefined && nextRaw && !nextRaw.startsWith('=')) {
          // Auto-assign format for explicit percent/currency inputs when cell has no explicit format
          if (!nextStyle.format || nextStyle.format === 'general') {
            const parsedInput = this._parseInput(nextRaw);
            if (parsedInput.suggestedFormat) {
              nextStyle.format = parsedInput.suggestedFormat;
            }
          }
        }

        this._setCellEntry(id, nextRaw, nextStyle);
        this._updateCellFormulaGraph(id);
        touched.add(id);
      }

      const changedIds = this._recalculateSubgraph(Array.from(touched));
      return { changedIds };
    }

    setRangeStyle(r1, c1, r2, c2, stylePatch, options) {
      const opts = options || {};
      const norm = address.normalizeRange(r1, c1, r2, c2);
      const startRow = Math.max(0, norm.startRow);
      const startCol = Math.max(0, norm.startCol);
      const endRow = Math.min(this.rows - 1, norm.endRow);
      const endCol = Math.min(this.cols - 1, norm.endCol);
      if (startRow > endRow || startCol > endCol) return { changedIds: [] };

      if (opts.recordHistory !== false) {
        this.pushHistory();
      }

      const changedIds = [];
      for (let r = startRow; r <= endRow; r++) {
        for (let c = startCol; c <= endCol; c++) {
          const id = address.formatCellId(r, c);
          const existing = this.cells.get(id);
          const raw = existing ? existing.raw : '';
          let nextStyle = opts.replace ? {} : existing ? cloneStyle(existing.style) : {};
          if (stylePatch && typeof stylePatch === 'object') {
            const keys = Object.keys(stylePatch);
            for (let k = 0; k < keys.length; k++) {
              const key = keys[k];
              const val = stylePatch[key];
              if (val === null || val === undefined || val === '') {
                delete nextStyle[key];
              } else {
                nextStyle[key] = val;
              }
            }
          }
          this._setCellEntry(id, raw, nextStyle);
          changedIds.push(id);
        }
      }
      return { changedIds };
    }

    clearRange(r1, c1, r2, c2, options) {
      const opts = options || {};
      const norm = address.normalizeRange(r1, c1, r2, c2);
      const updates = [];
      for (let r = Math.max(0, norm.startRow); r <= Math.min(this.rows - 1, norm.endRow); r++) {
        for (let c = Math.max(0, norm.startCol); c <= Math.min(this.cols - 1, norm.endCol); c++) {
          const existing = this.cells.get(address.formatCellId(r, c));
          if (existing && existing.raw !== '') {
            updates.push({ row: r, col: c, raw: '' });
          }
        }
      }
      if (updates.length === 0) return { changedIds: [] };
      return this.batchSetCells(updates, { recordHistory: opts.recordHistory !== false });
    }

    getNonEmptyBounds() {
      let maxRow = -1;
      let maxCol = -1;
      this.cells.forEach((entry, id) => {
        if (!entry || entry.raw === '') return;
        const p = address.parseCellId(id);
        if (!p) return;
        if (p.row > maxRow) maxRow = p.row;
        if (p.col > maxCol) maxCol = p.col;
      });
      return { maxRow, maxCol };
    }

    serialize() {
      const cellsObj = {};
      this.cells.forEach((entry, id) => {
        const cleanStyle = cloneStyle(entry.style);
        const rec = {};
        if (entry.raw !== '') rec.raw = entry.raw;
        if (hasStyleKeys(cleanStyle)) rec.style = cleanStyle;
        if (rec.raw !== undefined || rec.style !== undefined) {
          cellsObj[id] = rec;
        }
      });
      const widthsObj = {};
      this.colWidths.forEach((w, col) => {
        widthsObj[String(col)] = w;
      });
      return {
        version: this.version,
        rows: this.rows,
        cols: this.cols,
        cells: cellsObj,
        colWidths: widthsObj,
      };
    }

    _snapshotString() {
      return JSON.stringify(this.serialize());
    }

    pushHistory() {
      const snap = this._snapshotString();
      if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === snap) {
        return;
      }
      this.undoStack.push(snap);
      if (this.undoStack.length > MAX_HISTORY) {
        this.undoStack.shift();
      }
      this.redoStack.length = 0;
    }

    canUndo() {
      return this.undoStack.length > 0;
    }

    canRedo() {
      return this.redoStack.length > 0;
    }

    undo() {
      if (!this.canUndo()) return false;
      this.redoStack.push(this._snapshotString());
      const prev = JSON.parse(this.undoStack.pop());
      this.loadState(prev, { recordHistory: false, preserveStacks: true });
      return true;
    }

    redo() {
      if (!this.canRedo()) return false;
      this.undoStack.push(this._snapshotString());
      const next = JSON.parse(this.redoStack.pop());
      this.loadState(next, { recordHistory: false, preserveStacks: true });
      return true;
    }

    loadState(data, options) {
      const opts = options || {};
      if (!data || typeof data !== 'object') return false;

      if (opts.recordHistory) {
        this.pushHistory();
      }

      if (Number.isInteger(data.rows) && data.rows >= 1) this.rows = data.rows;
      if (Number.isInteger(data.cols) && data.cols >= 1) this.cols = data.cols;

      this.cells.clear();
      this.colWidths.clear();

      if (data.cells && typeof data.cells === 'object') {
        const ids = Object.keys(data.cells);
        for (let i = 0; i < ids.length; i++) {
          const id = ids[i];
          const p = address.parseCellId(id);
          if (!p || !this.isInBounds(p.row, p.col)) continue;
          const rec = data.cells[id];
          if (!rec || typeof rec !== 'object') continue;
          const raw = rec.raw === null || rec.raw === undefined ? '' : String(rec.raw);
          const style = cloneStyle(rec.style);
          this._setCellEntry(p.normalized, raw, style);
        }
      }

      if (data.colWidths && typeof data.colWidths === 'object') {
        const cols = Object.keys(data.colWidths);
        for (let i = 0; i < cols.length; i++) {
          const colIdx = Number(cols[i]);
          const w = Number(data.colWidths[cols[i]]);
          if (Number.isInteger(colIdx) && colIdx >= 0 && colIdx < this.cols && Number.isFinite(w)) {
            this.colWidths.set(colIdx, Math.max(44, Math.min(600, Math.round(w))));
          }
        }
      }

      if (!opts.preserveStacks && opts.clearHistory) {
        this.undoStack.length = 0;
        this.redoStack.length = 0;
      }

      this.recalculateAll();
      return true;
    }

    resetEmpty(options) {
      const opts = options || {};
      if (opts.recordHistory !== false) {
        this.pushHistory();
      }
      this.cells.clear();
      this.colWidths.clear();
      this.recalculateAll();
    }
  }

  MS.Workbook = Workbook;
  MS.DEFAULT_COL_WIDTH = DEFAULT_COL_WIDTH;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Workbook;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
