(function (root) {
  'use strict';

  const MS = (root.MiniSheet = root.MiniSheet || {});
  const address =
    MS.address || (typeof require === 'function' ? require('./address.js') : null);

  const ERRORS = Object.freeze({
    CYCLE: '#CYCLE!',
    DIV0: '#DIV/0!',
    ERROR: '#ERROR!',
  });

  const ERROR_SET = new Set(Object.values(ERRORS));
  const MAX_DEPTH = 200;

  class FormulaError extends Error {
    constructor(code) {
      const normalized = ERROR_SET.has(code) ? code : ERRORS.ERROR;
      super(normalized);
      this.name = 'FormulaError';
      this.code = normalized;
    }
  }

  function normalizeZero(n) {
    return n === 0 ? 0 : n;
  }

  function ensureFinite(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      throw new FormulaError(ERRORS.ERROR);
    }
    return normalizeZero(n);
  }

  function shiftDecimal(num, expShift) {
    if (num === 0 || expShift === 0) return num;
    const parts = num.toString().split(/[eE]/);
    const mantissa = parts[0];
    const baseExp = parts.length > 1 ? parseInt(parts[1], 10) : 0;
    return Number(mantissa + 'e' + (baseExp + expShift));
  }

  function roundToDigits(value, digits) {
    const num = Number(value);
    if (!Number.isFinite(num)) return num;
    const d = digits === undefined ? 0 : Math.trunc(Number(digits) || 0);
    if (num === 0) return 0;
    const sign = num < 0 ? -1 : 1;
    const abs = Math.abs(num);
    if (d === 0) {
      return normalizeZero(sign * Math.round(abs));
    }
    const shifted = shiftDecimal(abs, d);
    if (!Number.isFinite(shifted)) {
      return normalizeZero(num);
    }
    const rounded = shiftDecimal(Math.round(shifted), -d);
    if (!Number.isFinite(rounded)) {
      return normalizeZero(num);
    }
    return normalizeZero(sign * rounded);
  }

  const PLAIN_NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
  const PERCENT_NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*%$/;

  function toNumber(val) {
    if (val instanceof FormulaError) {
      throw val;
    }
    if (typeof val === 'number') {
      return ensureFinite(val);
    }
    if (typeof val === 'boolean') {
      return val ? 1 : 0;
    }
    if (val === null || val === undefined || val === '') {
      return 0;
    }
    if (typeof val === 'string') {
      const s = val.trim();
      if (s === '') return 0;
      if (PERCENT_NUMBER_RE.test(s)) {
        const prefix = s.slice(0, -1).trim();
        return ensureFinite(Number(prefix) / 100);
      }
      if (PLAIN_NUMBER_RE.test(s)) {
        return ensureFinite(Number(s));
      }
      throw new FormulaError(ERRORS.ERROR);
    }
    throw new FormulaError(ERRORS.ERROR);
  }

  function isTruthy(val) {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val !== 0;
    if (val === null || val === undefined || val === '') return false;
    if (typeof val === 'string') {
      const upper = val.trim().toUpperCase();
      if (upper === '' || upper === 'FALSE') return false;
      return true;
    }
    return Boolean(val);
  }

  function valueToString(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val === 'number') return String(normalizeZero(val));
    return String(val);
  }

  function approxEqual(a, b) {
    if (a === b) return true;
    const diff = Math.abs(a - b);
    const scale = Math.max(1, Math.abs(a), Math.abs(b));
    return diff <= 1e-12 * scale;
  }

  function typeRank(val) {
    if (typeof val === 'number') return 0;
    if (typeof val === 'string') return 1;
    if (typeof val === 'boolean') return 2;
    return -1;
  }

  function compareValues(rawLeft, rawRight) {
    const left = rawLeft === undefined ? null : rawLeft;
    const right = rawRight === undefined ? null : rawRight;

    if (left === null && right === null) return 0;
    if (left === null) {
      if (typeof right === 'number') {
        return approxEqual(0, right) ? 0 : 0 < right ? -1 : 1;
      }
      if (typeof right === 'string') {
        return right === '' ? 0 : -1;
      }
      if (typeof right === 'boolean') {
        return right ? -1 : 0;
      }
    }
    if (right === null) {
      return -compareValues(right, left);
    }

    const tl = typeof left;
    const tr = typeof right;

    if (tl === 'number' && tr === 'number') {
      if (approxEqual(left, right)) return 0;
      return left < right ? -1 : 1;
    }
    if (tl === 'string' && tr === 'string') {
      const al = left.toLowerCase();
      const bl = right.toLowerCase();
      if (al === bl) return 0;
      return al < bl ? -1 : 1;
    }
    if (tl === 'boolean' && tr === 'boolean') {
      if (left === right) return 0;
      return left ? 1 : -1;
    }

    const rl = typeRank(left);
    const rr = typeRank(right);
    return rl < rr ? -1 : 1;
  }

  function isDigit(ch) {
    return ch >= '0' && ch <= '9';
  }

  function isIdentStart(ch) {
    return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || ch === '_';
  }

  function isIdentPart(ch) {
    return isIdentStart(ch) || isDigit(ch);
  }

  function isErrorChar(ch) {
    return (
      (ch >= 'A' && ch <= 'Z') ||
      (ch >= 'a' && ch <= 'z') ||
      isDigit(ch) ||
      ch === '_' ||
      ch === '/' ||
      ch === '!'
    );
  }

  function tokenize(expr) {
    if (typeof expr !== 'string') {
      return { ok: false, error: ERRORS.ERROR };
    }

    const tokens = [];
    const len = expr.length;
    let i = 0;

    while (i < len) {
      const ch = expr[i];

      // Whitespace
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        i++;
        continue;
      }

      // Numbers: integer, decimal (.5, 12.34, 12.), scientific (1e5, 2.5E-3)
      if (isDigit(ch) || (ch === '.' && i + 1 < len && isDigit(expr[i + 1]))) {
        const start = i;
        while (i < len && isDigit(expr[i])) i++;
        if (i < len && expr[i] === '.') {
          i++;
          while (i < len && isDigit(expr[i])) i++;
          if (i < len && expr[i] === '.') {
            return { ok: false, error: ERRORS.ERROR };
          }
        }
        if (i < len && (expr[i] === 'e' || expr[i] === 'E')) {
          i++;
          if (i < len && (expr[i] === '+' || expr[i] === '-')) i++;
          const expDigitsStart = i;
          while (i < len && isDigit(expr[i])) i++;
          if (i === expDigitsStart) {
            return { ok: false, error: ERRORS.ERROR };
          }
        }
        if (
          i < len &&
          (expr[i] === '.' || expr[i] === '$' || isIdentStart(expr[i]))
        ) {
          return { ok: false, error: ERRORS.ERROR };
        }
        const num = Number(expr.slice(start, i));
        if (!Number.isFinite(num)) {
          return { ok: false, error: ERRORS.ERROR };
        }
        tokens.push({ type: 'NUMBER', value: normalizeZero(num) });
        continue;
      }

      // String literal with "" escape
      if (ch === '"') {
        i++;
        let str = '';
        let closed = false;
        while (i < len) {
          const c = expr[i];
          if (c === '"') {
            if (i + 1 < len && expr[i + 1] === '"') {
              str += '"';
              i += 2;
            } else {
              i++;
              closed = true;
              break;
            }
          } else {
            str += c;
            i++;
          }
        }
        if (!closed) {
          return { ok: false, error: ERRORS.ERROR };
        }
        tokens.push({ type: 'STRING', value: str });
        continue;
      }

      // Error literals: #CYCLE!, #DIV/0!, #ERROR!
      if (ch === '#') {
        const start = i;
        i++;
        while (i < len && isErrorChar(expr[i])) {
          const c = expr[i];
          i++;
          if (c === '!') break;
        }
        const upper = expr.slice(start, i).toUpperCase();
        if (!ERROR_SET.has(upper)) {
          return { ok: false, error: ERRORS.ERROR };
        }
        tokens.push({ type: 'ERROR_LIT', value: upper });
        continue;
      }

      // Two-char operators
      if (i + 1 < len) {
        const two = expr.slice(i, i + 2);
        if (two === '<>' || two === '!=' || two === '<=' || two === '>=') {
          tokens.push({ type: 'OP', value: two });
          i += 2;
          continue;
        }
      }

      // Single-char operators
      if (
        ch === '+' ||
        ch === '-' ||
        ch === '*' ||
        ch === '/' ||
        ch === '^' ||
        ch === '&' ||
        ch === '=' ||
        ch === '<' ||
        ch === '>'
      ) {
        tokens.push({ type: 'OP', value: ch });
        i++;
        continue;
      }

      // Punctuation
      if (ch === '(') {
        tokens.push({ type: 'LPAREN', value: '(' });
        i++;
        continue;
      }
      if (ch === ')') {
        tokens.push({ type: 'RPAREN', value: ')' });
        i++;
        continue;
      }
      if (ch === ',') {
        tokens.push({ type: 'COMMA', value: ',' });
        i++;
        continue;
      }
      if (ch === ':') {
        tokens.push({ type: 'COLON', value: ':' });
        i++;
        continue;
      }
      if (ch === '%') {
        tokens.push({ type: 'PERCENT', value: '%' });
        i++;
        continue;
      }

      // Absolute-column reference starting with $
      if (ch === '$') {
        const start = i;
        i++;
        while (i < len && (isIdentPart(expr[i]) || expr[i] === '$')) {
          i++;
        }
        const raw = expr.slice(start, i);
        if (i < len && expr[i] === '(') {
          return { ok: false, error: ERRORS.ERROR };
        }
        const parsed = address && address.parseCellId ? address.parseCellId(raw) : null;
        if (!parsed) {
          return { ok: false, error: ERRORS.ERROR };
        }
        tokens.push({ type: 'REF', ref: parsed });
        continue;
      }

      // Identifiers, booleans, cell references (including mixed like A$1)
      if (isIdentStart(ch)) {
        const start = i;
        i++;
        while (i < len && isIdentPart(expr[i])) i++;
        if (i < len && expr[i] === '$') {
          let j = i + 1;
          while (j < len && isDigit(expr[j])) j++;
          if (j > i + 1) {
            i = j;
          }
        }
        const raw = expr.slice(start, i);
        const upper = raw.toUpperCase();

        if (i < len && expr[i] === '(') {
          tokens.push({ type: 'IDENT', value: upper });
          continue;
        }
        if (upper === 'TRUE' || upper === 'FALSE') {
          tokens.push({ type: 'BOOL', value: upper === 'TRUE' });
          continue;
        }
        const parsed = address && address.parseCellId ? address.parseCellId(raw) : null;
        if (parsed) {
          tokens.push({ type: 'REF', ref: parsed });
          continue;
        }
        tokens.push({ type: 'IDENT', value: upper });
        continue;
      }

      // Unknown character
      return { ok: false, error: ERRORS.ERROR };
    }

    tokens.push({ type: 'EOF' });
    return { ok: true, tokens };
  }

  function parseFormula(formulaStr) {
    if (typeof formulaStr !== 'string') {
      return { ok: false, error: ERRORS.ERROR };
    }

    const body = formulaStr.startsWith('=') ? formulaStr.slice(1) : formulaStr;
    if (body.trim() === '') {
      return { ok: false, error: ERRORS.ERROR };
    }

    const lex = tokenize(body);
    if (!lex.ok) {
      return { ok: false, error: lex.error || ERRORS.ERROR };
    }

    const tokens = lex.tokens;
    let pos = 0;
    let depth = 0;
    const cellRefSet = new Set();
    const cellRefs = [];
    const rangeRefs = [];

    function peek() {
      return tokens[pos];
    }

    function consume() {
      return tokens[pos++];
    }

    function matchOp(opSet) {
      const tok = peek();
      if (tok.type === 'OP' && opSet.has(tok.value)) {
        pos++;
        return tok.value;
      }
      return null;
    }

    function enter() {
      depth++;
      if (depth > MAX_DEPTH) {
        throw new FormulaError(ERRORS.ERROR);
      }
    }

    function exit() {
      depth--;
    }

    const CMP_OPS = new Set(['=', '<>', '!=', '<', '<=', '>', '>=']);
    const ADD_OPS = new Set(['+', '-']);
    const MUL_OPS = new Set(['*', '/']);
    const CONCAT_OPS = new Set(['&']);
    const POW_OPS = new Set(['^']);

    function parseExpression() {
      enter();
      try {
        return parseComparison();
      } finally {
        exit();
      }
    }

    function parseComparison() {
      let node = parseConcat();
      let op;
      while ((op = matchOp(CMP_OPS)) !== null) {
        const right = parseConcat();
        node = { type: 'Binary', op, left: node, right };
      }
      return node;
    }

    function parseConcat() {
      let node = parseAddSub();
      let op;
      while ((op = matchOp(CONCAT_OPS)) !== null) {
        const right = parseAddSub();
        node = { type: 'Binary', op, left: node, right };
      }
      return node;
    }

    function parseAddSub() {
      let node = parseMulDiv();
      let op;
      while ((op = matchOp(ADD_OPS)) !== null) {
        const right = parseMulDiv();
        node = { type: 'Binary', op, left: node, right };
      }
      return node;
    }

    function parseMulDiv() {
      let node = parseUnary();
      let op;
      while ((op = matchOp(MUL_OPS)) !== null) {
        const right = parseUnary();
        node = { type: 'Binary', op, left: node, right };
      }
      return node;
    }

    function parseUnary() {
      const op = matchOp(ADD_OPS);
      if (op !== null) {
        enter();
        try {
          const operand = parseUnary();
          return { type: 'Unary', op, operand };
        } finally {
          exit();
        }
      }
      return parsePower();
    }

    function parsePower() {
      let node = parsePostfix();
      if (matchOp(POW_OPS) !== null) {
        enter();
        try {
          const right = parseUnary();
          node = { type: 'Binary', op: '^', left: node, right };
        } finally {
          exit();
        }
      }
      return node;
    }

    function parsePostfix() {
      let node = parsePrimary();
      while (peek().type === 'PERCENT') {
        consume();
        node = { type: 'Percent', operand: node };
      }
      return node;
    }

    function parsePrimary() {
      const tok = peek();

      if (tok.type === 'NUMBER') {
        consume();
        return { type: 'Number', value: tok.value };
      }
      if (tok.type === 'STRING') {
        consume();
        return { type: 'String', value: tok.value };
      }
      if (tok.type === 'BOOL') {
        consume();
        return { type: 'Bool', value: tok.value };
      }
      if (tok.type === 'ERROR_LIT') {
        consume();
        return { type: 'ErrorLit', value: tok.value };
      }

      if (tok.type === 'REF') {
        consume();
        const startRef = tok.ref;
        if (peek().type === 'COLON') {
          consume();
          const endTok = peek();
          if (endTok.type !== 'REF') {
            throw new FormulaError(ERRORS.ERROR);
          }
          consume();
          const endRef = endTok.ref;
          const start = { row: startRef.row, col: startRef.col };
          const end = { row: endRef.row, col: endRef.col };
          rangeRefs.push({ start, end });
          return {
            type: 'Range',
            start: { row: startRef.row, col: startRef.col, normalized: startRef.normalized },
            end: { row: endRef.row, col: endRef.col, normalized: endRef.normalized },
          };
        }
        if (!cellRefSet.has(startRef.normalized)) {
          cellRefSet.add(startRef.normalized);
          cellRefs.push(startRef.normalized);
        }
        return {
          type: 'Ref',
          row: startRef.row,
          col: startRef.col,
          normalized: startRef.normalized,
        };
      }

      if (tok.type === 'IDENT') {
        consume();
        if (peek().type !== 'LPAREN') {
          throw new FormulaError(ERRORS.ERROR);
        }
        consume(); // '('
        const args = [];
        if (peek().type !== 'RPAREN') {
          while (true) {
            const cur = peek();
            if (cur.type === 'COMMA' || cur.type === 'RPAREN' || cur.type === 'EOF') {
              throw new FormulaError(ERRORS.ERROR);
            }
            args.push(parseExpression());
            const sep = peek();
            if (sep.type === 'COMMA') {
              consume();
              continue;
            }
            if (sep.type === 'RPAREN') {
              consume();
              break;
            }
            throw new FormulaError(ERRORS.ERROR);
          }
        } else {
          consume(); // ')'
        }
        return { type: 'Call', name: tok.value, args };
      }

      if (tok.type === 'LPAREN') {
        consume();
        const inner = parseExpression();
        if (peek().type !== 'RPAREN') {
          throw new FormulaError(ERRORS.ERROR);
        }
        consume();
        return inner;
      }

      throw new FormulaError(ERRORS.ERROR);
    }

    try {
      const ast = parseExpression();
      if (peek().type !== 'EOF') {
        return { ok: false, error: ERRORS.ERROR };
      }
      return { ok: true, ast, cellRefs, rangeRefs };
    } catch (err) {
      if (err instanceof FormulaError) {
        return { ok: false, error: err.code };
      }
      return { ok: false, error: ERRORS.ERROR };
    }
  }

  function normalizeRangeCoords(start, end) {
    if (address && typeof address.normalizeRange === 'function') {
      return address.normalizeRange(start.row, start.col, end.row, end.col);
    }
    return {
      startRow: Math.min(start.row, end.row),
      startCol: Math.min(start.col, end.col),
      endRow: Math.max(start.row, end.row),
      endCol: Math.max(start.col, end.col),
    };
  }

  function checkBounds(row, col, bounds) {
    if (!bounds) return;
    if (Number.isFinite(bounds.rows) && (row < 0 || row >= bounds.rows)) {
      throw new FormulaError(ERRORS.ERROR);
    }
    if (Number.isFinite(bounds.cols) && (col < 0 || col >= bounds.cols)) {
      throw new FormulaError(ERRORS.ERROR);
    }
  }

  function collectNumericValues(args, ctx) {
    const nums = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg.type === 'Range') {
        const norm = normalizeRangeCoords(arg.start, arg.end);
        checkBounds(norm.startRow, norm.startCol, ctx.bounds);
        checkBounds(norm.endRow, norm.endCol, ctx.bounds);
        for (let r = norm.startRow; r <= norm.endRow; r++) {
          for (let c = norm.startCol; c <= norm.endCol; c++) {
            const val = ctx.readCell(r, c);
            if (typeof val === 'number' && Number.isFinite(val)) {
              nums.push(normalizeZero(val));
            }
          }
        }
      } else {
        const val = ctx.evalNode(arg);
        if (val === null || val === undefined) {
          continue;
        }
        if (typeof val === 'number') {
          nums.push(ensureFinite(val));
        } else if (typeof val === 'boolean') {
          nums.push(val ? 1 : 0);
        } else if (typeof val === 'string') {
          if (val.trim() === '') {
            continue;
          }
          nums.push(toNumber(val));
        } else {
          throw new FormulaError(ERRORS.ERROR);
        }
      }
    }
    return nums;
  }

  const FUNCTIONS = {
    SUM(args, ctx) {
      if (args.length < 1) throw new FormulaError(ERRORS.ERROR);
      const nums = collectNumericValues(args, ctx);
      let total = 0;
      for (let i = 0; i < nums.length; i++) {
        total += nums[i];
      }
      return ensureFinite(total);
    },

    AVERAGE(args, ctx) {
      if (args.length < 1) throw new FormulaError(ERRORS.ERROR);
      const nums = collectNumericValues(args, ctx);
      if (nums.length === 0) throw new FormulaError(ERRORS.DIV0);
      let total = 0;
      for (let i = 0; i < nums.length; i++) {
        total += nums[i];
      }
      return ensureFinite(total / nums.length);
    },

    MIN(args, ctx) {
      if (args.length < 1) throw new FormulaError(ERRORS.ERROR);
      const nums = collectNumericValues(args, ctx);
      if (nums.length === 0) return 0;
      let minVal = nums[0];
      for (let i = 1; i < nums.length; i++) {
        if (nums[i] < minVal) minVal = nums[i];
      }
      return normalizeZero(minVal);
    },

    MAX(args, ctx) {
      if (args.length < 1) throw new FormulaError(ERRORS.ERROR);
      const nums = collectNumericValues(args, ctx);
      if (nums.length === 0) return 0;
      let maxVal = nums[0];
      for (let i = 1; i < nums.length; i++) {
        if (nums[i] > maxVal) maxVal = nums[i];
      }
      return normalizeZero(maxVal);
    },

    COUNT(args, ctx) {
      if (args.length < 1) throw new FormulaError(ERRORS.ERROR);
      return collectNumericValues(args, ctx).length;
    },

    ROUND(args, ctx) {
      if (args.length < 1 || args.length > 2) {
        throw new FormulaError(ERRORS.ERROR);
      }
      const num = toNumber(ctx.evalNode(args[0]));
      const digits = args.length === 2 ? Math.trunc(toNumber(ctx.evalNode(args[1]))) : 0;
      return ensureFinite(roundToDigits(num, digits));
    },

    IF(args, ctx) {
      if (args.length < 2 || args.length > 3) {
        throw new FormulaError(ERRORS.ERROR);
      }
      const cond = ctx.evalNode(args[0]);
      if (isTruthy(cond)) {
        return ctx.evalNode(args[1]);
      }
      if (args.length === 3) {
        return ctx.evalNode(args[2]);
      }
      return false;
    },
  };

  function evaluateAst(ast, getCellValue, bounds) {
    if (!ast || typeof ast !== 'object') {
      return { ok: false, error: ERRORS.ERROR };
    }

    let depth = 0;

    function readCell(row, col) {
      checkBounds(row, col, bounds);
      if (typeof getCellValue !== 'function') return null;
      const cell = getCellValue(row, col);
      if (
        cell !== null &&
        typeof cell === 'object' &&
        ('value' in cell || 'isError' in cell || 'error' in cell)
      ) {
        if (cell.isError) {
          throw new FormulaError(cell.error || ERRORS.ERROR);
        }
        return cell.value === undefined ? null : cell.value;
      }
      return cell === undefined ? null : cell;
    }

    const ctx = {
      bounds: bounds || null,
      readCell,
      evalNode,
    };

    function evalNode(node) {
      depth++;
      if (depth > MAX_DEPTH) {
        depth--;
        throw new FormulaError(ERRORS.ERROR);
      }
      try {
        switch (node.type) {
          case 'Number':
            return ensureFinite(node.value);

          case 'String':
            return node.value;

          case 'Bool':
            return Boolean(node.value);

          case 'ErrorLit':
            throw new FormulaError(node.value);

          case 'Ref':
            return readCell(node.row, node.col);

          case 'Range':
            throw new FormulaError(ERRORS.ERROR);

          case 'Percent': {
            const val = toNumber(evalNode(node.operand));
            return ensureFinite(val / 100);
          }

          case 'Unary': {
            const val = toNumber(evalNode(node.operand));
            return node.op === '-' ? ensureFinite(-val) : ensureFinite(val);
          }

          case 'Binary': {
            const leftRaw = evalNode(node.left);
            const rightRaw = evalNode(node.right);
            const op = node.op;

            if (op === '&') {
              return valueToString(leftRaw) + valueToString(rightRaw);
            }

            if (
              op === '=' ||
              op === '<>' ||
              op === '!=' ||
              op === '<' ||
              op === '<=' ||
              op === '>' ||
              op === '>='
            ) {
              const cmp = compareValues(leftRaw, rightRaw);
              switch (op) {
                case '=':
                  return cmp === 0;
                case '<>':
                case '!=':
                  return cmp !== 0;
                case '<':
                  return cmp < 0;
                case '<=':
                  return cmp <= 0;
                case '>':
                  return cmp > 0;
                case '>=':
                  return cmp >= 0;
              }
            }

            const left = toNumber(leftRaw);
            const right = toNumber(rightRaw);

            switch (op) {
              case '+':
                return ensureFinite(left + right);
              case '-':
                return ensureFinite(left - right);
              case '*':
                return ensureFinite(left * right);
              case '/':
                if (right === 0) throw new FormulaError(ERRORS.DIV0);
                return ensureFinite(left / right);
              case '^':
                return ensureFinite(Math.pow(left, right));
              default:
                throw new FormulaError(ERRORS.ERROR);
            }
          }

          case 'Call': {
            if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, node.name)) {
              throw new FormulaError(ERRORS.ERROR);
            }
            const fn = FUNCTIONS[node.name];
            if (typeof fn !== 'function') {
              throw new FormulaError(ERRORS.ERROR);
            }
            return fn(node.args, ctx);
          }

          default:
            throw new FormulaError(ERRORS.ERROR);
        }
      } finally {
        depth--;
      }
    }

    try {
      const value = evalNode(ast);
      if (typeof value === 'number') {
        return { ok: true, value: ensureFinite(value) };
      }
      return { ok: true, value: value === undefined ? null : value };
    } catch (err) {
      if (err instanceof FormulaError) {
        return { ok: false, error: err.code };
      }
      return { ok: false, error: ERRORS.ERROR };
    }
  }

  function evaluateFormula(formulaStr, getCellValue, bounds) {
    const parsed = parseFormula(formulaStr);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error || ERRORS.ERROR };
    }
    return evaluateAst(parsed.ast, getCellValue, bounds);
  }

  function extractDependencies(formulaStr, maxRows, maxCols) {
    const parsed = parseFormula(formulaStr);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error || ERRORS.ERROR };
    }

    const depSet = new Set();
    const checkMax = Number.isFinite(maxRows) && Number.isFinite(maxCols);

    for (let i = 0; i < parsed.cellRefs.length; i++) {
      const refId = parsed.cellRefs[i];
      if (checkMax && address && typeof address.parseCellId === 'function') {
        const p = address.parseCellId(refId);
        if (!p || p.row < 0 || p.row >= maxRows || p.col < 0 || p.col >= maxCols) {
          return { ok: false, error: ERRORS.ERROR };
        }
      }
      depSet.add(refId);
    }

    for (let i = 0; i < parsed.rangeRefs.length; i++) {
      const rng = parsed.rangeRefs[i];
      if (!address || typeof address.expandRange !== 'function') {
        return { ok: false, error: ERRORS.ERROR };
      }
      const expanded = address.expandRange(rng.start, rng.end, maxRows, maxCols);
      if (!expanded) {
        return { ok: false, error: ERRORS.ERROR };
      }
      for (let j = 0; j < expanded.length; j++) {
        depSet.add(expanded[j]);
      }
    }

    return { ok: true, cellIds: Array.from(depSet) };
  }

  MS.formula = {
    ERRORS,
    tokenize,
    parseFormula,
    evaluateAst,
    evaluateFormula,
    extractDependencies,
    roundToDigits,
    FUNCTIONS,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MS.formula;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
