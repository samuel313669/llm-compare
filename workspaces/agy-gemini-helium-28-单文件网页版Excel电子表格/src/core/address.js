(function (root) {
  'use strict';

  const MS = (root.MiniSheet = root.MiniSheet || {});

  const COL_LABEL_RE = /^[A-Za-z]+$/;
  const CELL_ID_RE = /^(\$?)([A-Za-z]+)(\$?)([1-9]\d*)$/;
  const REF_TOKEN_RE = /^\$?[A-Za-z]+\$?[0-9]+/;
  const PREV_IDENT_CHAR_RE = /[A-Za-z0-9_.$]/;
  const NEXT_BOUNDARY_CHAR_RE = /[A-Za-z0-9_(]/;
  const ERROR_BODY_CHAR_RE = /[A-Za-z0-9_/]/;

  function colIndexToLabel(colIndex) {
    if (typeof colIndex !== 'number' || !Number.isInteger(colIndex) || colIndex < 0) {
      return '';
    }
    let n = colIndex;
    let label = '';
    while (n >= 0) {
      label = String.fromCharCode(65 + (n % 26)) + label;
      n = Math.floor(n / 26) - 1;
    }
    return label;
  }

  function colLabelToIndex(label) {
    if (typeof label !== 'string' || !COL_LABEL_RE.test(label)) {
      return -1;
    }
    const upper = label.toUpperCase();
    let index = 0;
    for (let i = 0; i < upper.length; i++) {
      index = index * 26 + (upper.charCodeAt(i) - 64);
      if (!Number.isSafeInteger(index)) {
        return -1;
      }
    }
    return index - 1;
  }

  function parseCellId(ref) {
    if (typeof ref !== 'string') {
      return null;
    }
    const trimmed = ref.trim();
    const match = CELL_ID_RE.exec(trimmed);
    if (!match) {
      return null;
    }
    const absCol = match[1] === '$';
    const colLabel = match[2].toUpperCase();
    const absRow = match[3] === '$';
    const rowNum = Number(match[4]);
    const col = colLabelToIndex(colLabel);
    if (col < 0 || !Number.isSafeInteger(rowNum) || rowNum < 1) {
      return null;
    }
    const row = rowNum - 1;
    return {
      col,
      row,
      absCol,
      absRow,
      normalized: colLabel + String(rowNum),
    };
  }

  function formatCellId(row, col, absRow = false, absCol = false) {
    if (
      typeof row !== 'number' ||
      !Number.isInteger(row) ||
      row < 0 ||
      typeof col !== 'number' ||
      !Number.isInteger(col) ||
      col < 0
    ) {
      return '';
    }
    const colLabel = colIndexToLabel(col);
    if (!colLabel) {
      return '';
    }
    return (absCol ? '$' : '') + colLabel + (absRow ? '$' : '') + String(row + 1);
  }

  function normalizeRange(r1, c1, r2, c2) {
    return {
      startRow: Math.min(r1, r2),
      startCol: Math.min(c1, c2),
      endRow: Math.max(r1, r2),
      endCol: Math.max(c1, c2),
    };
  }

  function parseRange(rangeStr) {
    if (typeof rangeStr !== 'string') {
      return null;
    }
    const parts = rangeStr.split(':');
    if (parts.length !== 2) {
      return null;
    }
    const p1 = parseCellId(parts[0]);
    const p2 = parseCellId(parts[1]);
    if (!p1 || !p2) {
      return null;
    }
    const norm = normalizeRange(p1.row, p1.col, p2.row, p2.col);
    return {
      startRow: norm.startRow,
      startCol: norm.startCol,
      endRow: norm.endRow,
      endCol: norm.endCol,
      start: p1,
      end: p2,
    };
  }

  function resolveCellCoord(ref) {
    if (typeof ref === 'string') {
      return parseCellId(ref);
    }
    if (
      ref &&
      typeof ref === 'object' &&
      typeof ref.row === 'number' &&
      Number.isInteger(ref.row) &&
      typeof ref.col === 'number' &&
      Number.isInteger(ref.col)
    ) {
      return { row: ref.row, col: ref.col };
    }
    return null;
  }

  function expandRange(startRef, endRef, maxRows, maxCols) {
    const p1 = resolveCellCoord(startRef);
    const p2 = resolveCellCoord(endRef);
    if (!p1 || !p2) {
      return null;
    }
    if (p1.row < 0 || p1.col < 0 || p2.row < 0 || p2.col < 0) {
      return null;
    }
    if (typeof maxRows === 'number' && Number.isFinite(maxRows) && maxRows > 0) {
      if (p1.row >= maxRows || p2.row >= maxRows) {
        return null;
      }
    }
    if (typeof maxCols === 'number' && Number.isFinite(maxCols) && maxCols > 0) {
      if (p1.col >= maxCols || p2.col >= maxCols) {
        return null;
      }
    }
    const norm = normalizeRange(p1.row, p1.col, p2.row, p2.col);
    const cells = [];
    for (let r = norm.startRow; r <= norm.endRow; r++) {
      for (let c = norm.startCol; c <= norm.endCol; c++) {
        cells.push(formatCellId(r, c));
      }
    }
    return cells;
  }

  function formatRangeId(r1, c1, r2, c2) {
    const norm = normalizeRange(r1, c1, r2, c2);
    const start = formatCellId(norm.startRow, norm.startCol);
    const end = formatCellId(norm.endRow, norm.endCol);
    if (!start || !end) {
      return '';
    }
    return start === end ? start : start + ':' + end;
  }

  function isAsciiLetter(ch) {
    const code = ch.charCodeAt(0);
    return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
  }

  function shiftFormulaReferences(formula, rowDelta = 0, colDelta = 0, maxRows, maxCols) {
    if (typeof formula !== 'string' || !formula.startsWith('=')) {
      return formula;
    }
    const dr = typeof rowDelta === 'number' && Number.isFinite(rowDelta) ? rowDelta : 0;
    const dc = typeof colDelta === 'number' && Number.isFinite(colDelta) ? colDelta : 0;
    const len = formula.length;
    let out = '';
    let i = 0;

    while (i < len) {
      const ch = formula[i];

      // Copy double-quoted string literals verbatim (including escaped "").
      if (ch === '"') {
        out += ch;
        i++;
        while (i < len) {
          const strCh = formula[i];
          out += strCh;
          i++;
          if (strCh === '"') {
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

      // Copy error literals (e.g. #CYCLE!, #DIV/0!, #ERROR!, #NAME?, #N/A) verbatim.
      if (ch === '#') {
        out += ch;
        i++;
        while (i < len && ERROR_BODY_CHAR_RE.test(formula[i])) {
          out += formula[i];
          i++;
        }
        if (i < len && (formula[i] === '!' || formula[i] === '?')) {
          out += formula[i];
          i++;
        }
        continue;
      }

      // Inspect potential cell reference tokens starting with '$' or ASCII letter.
      if (ch === '$' || isAsciiLetter(ch)) {
        const prev = i > 0 ? formula[i - 1] : '';
        if (!prev || !PREV_IDENT_CHAR_RE.test(prev)) {
          const match = REF_TOKEN_RE.exec(formula.slice(i));
          if (match) {
            const token = match[0];
            const nextIdx = i + token.length;
            const next = nextIdx < len ? formula[nextIdx] : '';
            if (!next || !NEXT_BOUNDARY_CHAR_RE.test(next)) {
              const parsed = parseCellId(token);
              if (parsed) {
                const newCol = parsed.absCol ? parsed.col : parsed.col + dc;
                const newRow = parsed.absRow ? parsed.row : parsed.row + dr;
                if (
                  newCol < 0 ||
                  newRow < 0 ||
                  (maxCols != null && newCol >= maxCols) ||
                  (maxRows != null && newRow >= maxRows)
                ) {
                  out += '#ERROR!';
                } else {
                  out += formatCellId(newRow, newCol, parsed.absRow, parsed.absCol);
                }
                i = nextIdx;
                continue;
              }
            }
            out += token;
            i = nextIdx;
            continue;
          }
        }
      }

      out += ch;
      i++;
    }

    return out;
  }

  MS.address = {
    colIndexToLabel,
    colLabelToIndex,
    parseCellId,
    formatCellId,
    normalizeRange,
    parseRange,
    expandRange,
    formatRangeId,
    shiftFormulaReferences,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MS.address;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
