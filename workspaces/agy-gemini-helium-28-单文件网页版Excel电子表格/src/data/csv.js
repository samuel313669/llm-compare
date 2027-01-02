(function (root) {
  'use strict';

  const MS = (root.MiniSheet = root.MiniSheet || {});
  const format =
    MS.format || (typeof require === 'function' ? require('./format.js') : null);

  function escapeCsvField(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    const str = String(value);
    if (
      str.includes(',') ||
      str.includes('"') ||
      str.includes('\r') ||
      str.includes('\n')
    ) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function serializeRows(rowsMatrix, options) {
    const opts = options || {};
    const includeBom = opts.bom !== false;
    const rows = Array.isArray(rowsMatrix) ? rowsMatrix : [];
    const body = rows
      .map((row) =>
        Array.isArray(row) ? row.map(escapeCsvField).join(',') : escapeCsvField(row)
      )
      .join('\r\n');
    return includeBom ? '\uFEFF' + body : body;
  }

  function exportWorkbook(workbook, options) {
    const opts = options || {};
    const includeBom = opts.bom !== false;
    const mode = opts.mode === 'formula' ? 'formula' : 'value';

    const bounds = workbook.getNonEmptyBounds();
    const maxRow = bounds.maxRow;
    const maxCol = bounds.maxCol;
    if (maxRow < 0 || maxCol < 0) {
      return includeBom ? '\uFEFF' : '';
    }

    const fmt = MS.format || format;
    const matrix = [];

    for (let r = 0; r <= maxRow; r++) {
      const row = [];
      for (let c = 0; c <= maxCol; c++) {
        if (mode === 'formula') {
          row.push(workbook.getRaw(r, c));
        } else {
          const comp = workbook.getComputed(r, c);
          if (comp.type === 'empty') {
            row.push('');
          } else if (comp.type === 'error' || comp.isError) {
            row.push(comp.error || '');
          } else if (comp.type === 'bool') {
            row.push(comp.value ? 'TRUE' : 'FALSE');
          } else if (comp.type === 'number') {
            row.push(
              fmt && typeof fmt.formatNumberForCsv === 'function'
                ? fmt.formatNumberForCsv(comp.value)
                : String(comp.value)
            );
          } else if (comp.type === 'string') {
            row.push(comp.value);
          } else {
            row.push(comp.value === null || comp.value === undefined ? '' : String(comp.value));
          }
        }
      }
      matrix.push(row);
    }

    return serializeRows(matrix, { bom: includeBom });
  }

  function parseCsv(csvText) {
    if (csvText === null || csvText === undefined) return [];
    let text = String(csvText);
    if (text.length === 0) return [];
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
      if (text.length === 0) return [];
    }

    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    let justClosedQuote = false;
    let atRowStart = true;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];

      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
            justClosedQuote = true;
          }
        } else {
          field += ch;
        }
        continue;
      }

      if (ch === '"' && field.length === 0 && !justClosedQuote) {
        inQuotes = true;
        atRowStart = false;
      } else if (ch === ',') {
        row.push(field);
        field = '';
        justClosedQuote = false;
        atRowStart = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') {
          i++;
        }
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        justClosedQuote = false;
        atRowStart = true;
      } else {
        field += ch;
        justClosedQuote = false;
        atRowStart = false;
      }
    }

    if (!atRowStart) {
      row.push(field);
      rows.push(row);
    }

    return rows;
  }

  function importIntoWorkbook(workbook, csvText, options) {
    const opts = options || {};
    const startRow = Number.isInteger(opts.startRow) ? opts.startRow : 0;
    const startCol = Number.isInteger(opts.startCol) ? opts.startCol : 0;
    const recordHistory = opts.recordHistory !== false;
    const replace = !!opts.replace;

    const rows = parseCsv(csvText);
    if (rows.length === 0) {
      return { rowCount: 0, colCount: 0, truncated: false };
    }

    const updateMap = new Map();
    let truncated = false;

    if (replace) {
      if (workbook.cells && typeof workbook.cells.forEach === 'function') {
        workbook.cells.forEach((_, id) => {
          const match = /^([A-Z]+)(\d+)$/.exec(id);
          if (!match) return;
          let colIdx = 0;
          const letters = match[1];
          for (let i = 0; i < letters.length; i++) {
            colIdx = colIdx * 26 + (letters.charCodeAt(i) - 64);
          }
          colIdx -= 1;
          const rowIdx = Number(match[2]) - 1;
          if (rowIdx >= 0 && rowIdx < workbook.rows && colIdx >= 0 && colIdx < workbook.cols) {
            updateMap.set(rowIdx + ',' + colIdx, {
              row: rowIdx,
              col: colIdx,
              raw: '',
              style: {},
              replaceStyle: true,
            });
          } else {
            truncated = true;
          }
        });
      } else {
        const bounds = workbook.getNonEmptyBounds();
        if (bounds.maxRow >= 0 && bounds.maxCol >= 0) {
          for (let r = 0; r <= bounds.maxRow; r++) {
            for (let c = 0; c <= bounds.maxCol; c++) {
              if (r >= 0 && r < workbook.rows && c >= 0 && c < workbook.cols) {
                updateMap.set(r + ',' + c, {
                  row: r,
                  col: c,
                  raw: '',
                  style: {},
                  replaceStyle: true,
                });
              } else {
                truncated = true;
              }
            }
          }
        }
      }
    }

    let rowCount = 0;
    let colCount = 0;

    for (let r = 0; r < rows.length; r++) {
      const rowArr = Array.isArray(rows[r]) ? rows[r] : [];
      const targetRow = startRow + r;
      const rowInBounds = targetRow >= 0 && targetRow < workbook.rows;

      if (!rowInBounds) {
        for (let c = 0; c < rowArr.length; c++) {
          if (rowArr[c] !== null && rowArr[c] !== undefined && rowArr[c] !== '') {
            truncated = true;
            break;
          }
        }
        continue;
      }

      rowCount++;
      let rowColsInBounds = 0;

      for (let c = 0; c < rowArr.length; c++) {
        const raw =
          rowArr[c] === null || rowArr[c] === undefined ? '' : String(rowArr[c]);
        const targetCol = startCol + c;
        if (targetCol >= 0 && targetCol < workbook.cols) {
          const entry = {
            row: targetRow,
            col: targetCol,
            raw,
          };
          if (replace) {
            entry.style = {};
            entry.replaceStyle = true;
          }
          updateMap.set(targetRow + ',' + targetCol, entry);
          rowColsInBounds++;
        } else if (raw !== '') {
          truncated = true;
        }
      }

      if (rowColsInBounds > colCount) {
        colCount = rowColsInBounds;
      }
    }

    const updates = Array.from(updateMap.values());
    if (updates.length > 0) {
      workbook.batchSetCells(updates, { recordHistory });
    }

    return { rowCount, colCount, truncated };
  }

  MS.csv = {
    escapeCsvField,
    serializeRows,
    exportWorkbook,
    parseCsv,
    importIntoWorkbook,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MS.csv;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
