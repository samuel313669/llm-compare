MS.Constants = Object.freeze({
  DEFAULT_ROWS: 50,
  DEFAULT_COLS: 26,
  DEFAULT_COL_WIDTH: 104,
  MIN_COL_WIDTH: 44,
  MAX_COL_WIDTH: 420,
  MAX_HISTORY: 100,
  STORAGE_KEY: 'minisheet_workbook_v1',
  ERRORS: Object.freeze({
    CYCLE: '#CYCLE!',
    DIV0: '#DIV/0!',
    ERROR: '#ERROR!',
  }),
});

MS.Utils = (function () {
  const CELL_REF_EXACT_RE = /^(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)$/;
  const CELL_REF_PREFIX_RE = /^(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)/;
  const IDENT_CHAR_RE = /[A-Za-z0-9_]/;
  const PREV_DISALLOWED_RE = /[A-Za-z0-9_.$]/;
  const LETTERS_ONLY_RE = /^[A-Za-z]+$/;

  function colToLetter(col) {
    if (!Number.isInteger(col) || col < 0) return '';
    let n = col;
    let out = '';
    while (n >= 0) {
      out = String.fromCharCode((n % 26) + 65) + out;
      n = Math.floor(n / 26) - 1;
    }
    return out;
  }

  function letterToCol(str) {
    if (typeof str !== 'string' || !LETTERS_ONLY_RE.test(str)) return -1;
    const upper = str.toUpperCase();
    let col = 0;
    for (let i = 0; i < upper.length; i++) {
      col = col * 26 + (upper.charCodeAt(i) - 64);
    }
    return col - 1;
  }

  function toCellId(row, col) {
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) {
      return '';
    }
    return colToLetter(col) + String(row + 1);
  }

  function parseCellId(ref) {
    if (typeof ref !== 'string') return null;
    const trimmed = ref.trim();
    const m = CELL_REF_EXACT_RE.exec(trimmed);
    if (!m) return null;

    const absCol = m[1] === '$';
    const col = letterToCol(m[2]);
    const absRow = m[3] === '$';
    const rowNum = parseInt(m[4], 10);
    if (col < 0 || !Number.isSafeInteger(rowNum) || rowNum < 1) return null;

    const row = rowNum - 1;
    return {
      row,
      col,
      absCol,
      absRow,
      id: colToLetter(col) + String(rowNum),
    };
  }

  function isValidCoord(
    row,
    col,
    maxRows = MS.Constants.DEFAULT_ROWS,
    maxCols = MS.Constants.DEFAULT_COLS
  ) {
    return (
      Number.isInteger(row) &&
      Number.isInteger(col) &&
      row >= 0 &&
      col >= 0 &&
      row < maxRows &&
      col < maxCols
    );
  }

  function normalizeRange(a, b) {
    const end = b || a;
    return {
      startRow: Math.min(a.row, end.row),
      endRow: Math.max(a.row, end.row),
      startCol: Math.min(a.col, end.col),
      endCol: Math.max(a.col, end.col),
    };
  }

  function rangeToLabel(range) {
    if (!range) return '';
    const startRow = Math.min(range.startRow, range.endRow);
    const endRow = Math.max(range.startRow, range.endRow);
    const startCol = Math.min(range.startCol, range.endCol);
    const endCol = Math.max(range.startCol, range.endCol);
    const startId = toCellId(startRow, startCol);
    if (startRow === endRow && startCol === endCol) {
      return startId;
    }
    return startId + ':' + toCellId(endRow, endCol);
  }

  function parseRangeLabel(
    text,
    maxRows = MS.Constants.DEFAULT_ROWS,
    maxCols = MS.Constants.DEFAULT_COLS
  ) {
    if (typeof text !== 'string') return null;
    const trimmed = text.trim();
    if (!trimmed) return null;

    const parts = trimmed.split(':');
    if (parts.length === 1) {
      const cell = parseCellId(parts[0]);
      if (!cell || !isValidCoord(cell.row, cell.col, maxRows, maxCols)) {
        return null;
      }
      return normalizeRange(cell, cell);
    }
    if (parts.length === 2) {
      const a = parseCellId(parts[0]);
      const b = parseCellId(parts[1]);
      if (
        !a ||
        !b ||
        !isValidCoord(a.row, a.col, maxRows, maxCols) ||
        !isValidCoord(b.row, b.col, maxRows, maxCols)
      ) {
        return null;
      }
      return normalizeRange(a, b);
    }
    return null;
  }

  function expandRange(
    startRef,
    endRef,
    maxRows = MS.Constants.DEFAULT_ROWS,
    maxCols = MS.Constants.DEFAULT_COLS
  ) {
    let refA = startRef;
    let refB = endRef;
    let limitRows = maxRows;
    let limitCols = maxCols;

    if (
      typeof startRef === 'string' &&
      startRef.indexOf(':') !== -1 &&
      typeof endRef !== 'string'
    ) {
      const parts = startRef.split(':');
      if (parts.length !== 2) return null;
      refA = parts[0];
      refB = parts[1];
      if (typeof endRef === 'number') {
        limitRows = endRef;
        limitCols =
          typeof maxRows === 'number' ? maxRows : MS.Constants.DEFAULT_COLS;
      }
    }

    const a = typeof refA === 'string' ? parseCellId(refA) : refA;
    const b = typeof refB === 'string' ? parseCellId(refB) : refB;
    if (
      !a ||
      !b ||
      !isValidCoord(a.row, a.col, limitRows, limitCols) ||
      !isValidCoord(b.row, b.col, limitRows, limitCols)
    ) {
      return null;
    }

    const range = normalizeRange(a, b);
    const ids = [];
    for (let r = range.startRow; r <= range.endRow; r++) {
      for (let c = range.startCol; c <= range.endCol; c++) {
        ids.push(toCellId(r, c));
      }
    }
    return ids;
  }

  function shiftFormula(
    formula,
    dRow,
    dCol,
    maxRows = MS.Constants.DEFAULT_ROWS,
    maxCols = MS.Constants.DEFAULT_COLS
  ) {
    if (typeof formula !== 'string' || !formula.startsWith('=')) {
      return formula;
    }
    if (dRow === 0 && dCol === 0) {
      return formula;
    }

    let out = '';
    let i = 0;
    const len = formula.length;

    while (i < len) {
      const ch = formula[i];

      // Preserve double-quoted string literals verbatim (including escaped "").
      if (ch === '"') {
        out += ch;
        i++;
        while (i < len) {
          const sc = formula[i];
          out += sc;
          i++;
          if (sc === '"') {
            if (i < len && formula[i] === '"') {
              out += formula[i];
              i++;
            } else {
              break;
            }
          }
        }
        continue;
      }

      const prevChar = i > 0 ? formula[i - 1] : '';
      const canStartRef =
        (ch === '$' || (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z')) &&
        (prevChar === '' || !PREV_DISALLOWED_RE.test(prevChar));

      if (canStartRef) {
        const match = CELL_REF_PREFIX_RE.exec(formula.slice(i));
        if (match) {
          const endIdx = i + match[0].length;
          const nextChar = endIdx < len ? formula[endIdx] : '';

          if (
            nextChar !== '(' &&
            (nextChar === '' || !IDENT_CHAR_RE.test(nextChar))
          ) {
            const absCol = match[1] === '$';
            const col = letterToCol(match[2]);
            const absRow = match[3] === '$';
            const row = parseInt(match[4], 10) - 1;

            const newCol = absCol ? col : col + dCol;
            const newRow = absRow ? row : row + dRow;

            if (
              newRow < 0 ||
              newCol < 0 ||
              newRow >= maxRows ||
              newCol >= maxCols
            ) {
              out += MS.Constants.ERRORS.ERROR;
            } else {
              out +=
                (absCol ? '$' : '') +
                colToLetter(newCol) +
                (absRow ? '$' : '') +
                String(newRow + 1);
            }
            i = endIdx;
            continue;
          }
        }
      }

      out += ch;
      i++;
    }

    return out;
  }

  function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(n, min, max) {
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function debounce(fn, ms) {
    let timerId = null;
    let lastArgs = null;
    let lastThis = null;

    function debounced() {
      lastArgs = arguments;
      lastThis = this;
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      timerId = setTimeout(function () {
        timerId = null;
        const args = lastArgs;
        const ctx = lastThis;
        lastArgs = null;
        lastThis = null;
        fn.apply(ctx, args);
      }, ms);
    }

    debounced.cancel = function () {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      lastArgs = null;
      lastThis = null;
    };

    debounced.flush = function () {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
        const args = lastArgs;
        const ctx = lastThis;
        lastArgs = null;
        lastThis = null;
        fn.apply(ctx, args);
      }
    };

    return debounced;
  }

  function isStyleEmpty(style) {
    if (!style || typeof style !== 'object') return true;
    const keys = Object.keys(style);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = style[k];
      if (v === undefined || v === null || v === false || v === '') continue;
      if ((k === 'numFmt' || k === 'format') && v === 'general') continue;
      return false;
    }
    return true;
  }

  return {
    colToLetter,
    letterToCol,
    toCellId,
    parseCellId,
    isValidCoord,
    normalizeRange,
    rangeToLabel,
    parseRangeLabel,
    expandRange,
    shiftFormula,
    deepClone,
    escapeHtml,
    clamp,
    debounce,
    isStyleEmpty,
  };
})();
