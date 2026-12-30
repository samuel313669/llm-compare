(function (global) {
  'use strict';

  const DEFAULT_ROWS = 50;
  const DEFAULT_COLS = 26;

  function colName(col) {
    let n = col + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function cellId(row, col) {
    return colName(col) + (row + 1);
  }

  function parseCellId(id) {
    const m = /^([A-Za-z]+)([1-9][0-9]*)$/.exec(String(id == null ? '' : id).trim());
    if (!m) return null;
    let col = 0;
    const letters = m[1].toUpperCase();
    for (let i = 0; i < letters.length; i++) col = col * 26 + (letters.charCodeAt(i) - 64);
    return { row: parseInt(m[2], 10) - 1, col: col - 1 };
  }

  function makeError(code) {
    return Object.freeze({ __msError: true, code: code });
  }

  const ERR = {
    ERROR: makeError('#ERROR!'),
    DIV0: makeError('#DIV/0!'),
    CYCLE: makeError('#CYCLE!'),
    REF: makeError('#REF!')
  };

  function errorValue(code) {
    if (code === '#ERROR!') return ERR.ERROR;
    if (code === '#DIV/0!') return ERR.DIV0;
    if (code === '#CYCLE!') return ERR.CYCLE;
    if (code === '#REF!') return ERR.REF;
    return makeError(code);
  }

  function isError(value) {
    return !!(value && typeof value === 'object' && value.__msError === true);
  }

  function isRange(value) {
    return !!(value && typeof value === 'object' && value.__msRange === true);
  }

  function makeRange(values) {
    return { __msRange: true, values: values };
  }

  const NUMBER_RE = /^[+-]?(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;

  function parseLiteral(raw) {
    const text = String(raw);
    const trimmed = text.trim();
    if (trimmed === '') return null;
    const upper = trimmed.toUpperCase();
    if (upper === 'TRUE') return true;
    if (upper === 'FALSE') return false;
    if (NUMBER_RE.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n)) return n;
    }
    return text;
  }

  /* ------------------------------------------------------------------ */
  /* Formula tokenizer + recursive-descent parser                        */
  /* ------------------------------------------------------------------ */

  function FormulaSyntaxError(message) {
    this.name = 'FormulaSyntaxError';
    this.message = message;
  }
  FormulaSyntaxError.prototype = Object.create(Error.prototype);

  function tokenize(source) {
    const tokens = [];
    const len = source.length;
    let i = 0;
    const isDigit = function (ch) { return ch >= '0' && ch <= '9'; };
    const isAlpha = function (ch) {
      return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
    };
    const cellPattern = /^(\$?)([A-Za-z]{1,3})(\$?)([0-9]+)/;

    while (i < len) {
      const ch = source[i];
      if (/\s/.test(ch)) { i++; continue; }

      if (isDigit(ch) || (ch === '.' && isDigit(source[i + 1]))) {
        const start = i;
        let seenDot = false;
        while (i < len && (isDigit(source[i]) || (!seenDot && source[i] === '.'))) {
          if (source[i] === '.') seenDot = true;
          i++;
        }
        if (i < len && (source[i] === 'e' || source[i] === 'E')) {
          let j = i + 1;
          if (source[j] === '+' || source[j] === '-') j++;
          if (j < len && isDigit(source[j])) {
            i = j;
            while (i < len && isDigit(source[i])) i++;
          }
        }
        const raw = source.slice(start, i);
        const val = Number(raw);
        if (!Number.isFinite(val)) throw new FormulaSyntaxError('Invalid number');
        tokens.push({ type: 'number', value: val, raw: raw });
        continue;
      }

      if (ch === '"') {
        let j = i + 1;
        let val = '';
        let closed = false;
        while (j < len) {
          if (source[j] === '"') {
            if (source[j + 1] === '"') { val += '"'; j += 2; }
            else { closed = true; j++; break; }
          } else {
            val += source[j];
            j++;
          }
        }
        if (!closed) throw new FormulaSyntaxError('Unterminated string literal');
        tokens.push({ type: 'string', value: val });
        i = j;
        continue;
      }

      if (ch === '#') {
        const m = /^#(?:DIV\/0!|CYCLE!|ERROR!|REF!|VALUE!|NAME\?|N\/A)/i.exec(source.slice(i));
        if (!m) throw new FormulaSyntaxError('Invalid error literal');
        tokens.push({ type: 'error', code: m[0].toUpperCase() });
        i += m[0].length;
        continue;
      }

      if (ch === '$' || isAlpha(ch)) {
        const m = cellPattern.exec(source.slice(i));
        if (m) {
          const raw = m[0];
          const end = i + raw.length;
          const next = source[end];
          const boundaryOk = !(next && /[A-Za-z0-9_$]/.test(next));
          const looksLikeCall = next === '(';
          if (boundaryOk && !looksLikeCall) {
            let col = 0;
            const letters = m[2].toUpperCase();
            for (let k = 0; k < letters.length; k++) col = col * 26 + (letters.charCodeAt(k) - 64);
            const row = parseInt(m[4], 10);
            tokens.push({
              type: 'cell', col: col, row: row,
              colAbs: m[1] === '$', rowAbs: m[3] === '$', raw: raw
            });
            i = end;
            continue;
          }
        }
        if (ch === '$') throw new FormulaSyntaxError('Unexpected $');
        let j = i;
        while (j < len && /[A-Za-z0-9_.]/.test(source[j])) j++;
        const rawIdent = source.slice(i, j);
        const upper = rawIdent.toUpperCase();
        if (upper === 'TRUE' || upper === 'FALSE') {
          tokens.push({ type: 'boolean', value: upper === 'TRUE' });
        } else {
          tokens.push({ type: 'ident', name: upper, raw: rawIdent });
        }
        i = j;
        continue;
      }

      const two = source.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '<>') {
        tokens.push({ type: 'op', value: two });
        i += 2;
        continue;
      }
      if ('+-*/^%(),:&<>='.indexOf(ch) !== -1) {
        let type = 'op';
        if (ch === '(') type = 'lparen';
        else if (ch === ')') type = 'rparen';
        else if (ch === ',') type = 'comma';
        else if (ch === ':') type = 'colon';
        tokens.push({ type: type, value: ch });
        i++;
        continue;
      }

      throw new FormulaSyntaxError('Unexpected character: ' + ch);
    }

    tokens.push({ type: 'eof' });
    return tokens;
  }

  function parseFormula(source, rows, cols) {
    rows = rows || DEFAULT_ROWS;
    cols = cols || DEFAULT_COLS;
    try {
      const tokens = tokenize(String(source == null ? '' : source));
      let pos = 0;

      function peek() { return tokens[pos]; }
      function advance() { return tokens[pos++]; }
      function matchType(type) { return peek().type === type; }
      function matchOp(op) { return peek().type === 'op' && peek().value === op; }
      function expect(type, label) {
        if (!matchType(type)) throw new FormulaSyntaxError('Expected ' + label);
        return advance();
      }

      function makeRef(tok) {
        if (tok.col < 1 || tok.col > cols || tok.row < 1 || tok.row > rows) {
          return { type: 'error', code: '#REF!' };
        }
        return { type: 'ref', row: tok.row, col: tok.col, id: cellId(tok.row - 1, tok.col - 1) };
      }

      function parseExpression() { return parseComparison(); }

      function parseComparison() {
        let left = parseConcat();
        while (peek().type === 'op' && ['=', '<>', '<', '>', '<=', '>='].indexOf(peek().value) !== -1) {
          const op = advance().value;
          left = { type: 'binary', op: op, left: left, right: parseConcat() };
        }
        return left;
      }

      function parseConcat() {
        let left = parseAdditive();
        while (matchOp('&')) {
          advance();
          left = { type: 'binary', op: '&', left: left, right: parseAdditive() };
        }
        return left;
      }

      function parseAdditive() {
        let left = parseMultiplicative();
        while (matchOp('+') || matchOp('-')) {
          const op = advance().value;
          left = { type: 'binary', op: op, left: left, right: parseMultiplicative() };
        }
        return left;
      }

      function parseMultiplicative() {
        let left = parseUnary();
        while (matchOp('*') || matchOp('/')) {
          const op = advance().value;
          left = { type: 'binary', op: op, left: left, right: parseUnary() };
        }
        return left;
      }

      function parseUnary() {
        if (matchOp('+') || matchOp('-')) {
          const op = advance().value;
          return { type: 'unary', op: op, arg: parseUnary() };
        }
        return parsePower();
      }

      function parsePower() {
        const left = parsePostfix();
        if (matchOp('^')) {
          advance();
          return { type: 'binary', op: '^', left: left, right: parseUnary() };
        }
        return left;
      }

      function parsePostfix() {
        let node = parsePrimary();
        while (matchOp('%')) {
          advance();
          node = { type: 'percent', arg: node };
        }
        return node;
      }

      function parsePrimary() {
        const tok = peek();
        if (tok.type === 'number') { advance(); return { type: 'number', value: tok.value }; }
        if (tok.type === 'string') { advance(); return { type: 'string', value: tok.value }; }
        if (tok.type === 'boolean') { advance(); return { type: 'boolean', value: tok.value }; }
        if (tok.type === 'error') { advance(); return { type: 'error', code: tok.code }; }

        if (tok.type === 'cell') {
          advance();
          const a = makeRef(tok);
          if (matchType('colon')) {
            advance();
            const bTok = expect('cell', 'cell reference after ":"');
            const b = makeRef(bTok);
            if (a.type === 'error' || b.type === 'error') return { type: 'error', code: '#REF!' };
            return {
              type: 'range',
              r1: Math.min(a.row, b.row), r2: Math.max(a.row, b.row),
              c1: Math.min(a.col, b.col), c2: Math.max(a.col, b.col)
            };
          }
          return a;
        }

        if (tok.type === 'ident') {
          advance();
          if (!matchType('lparen')) throw new FormulaSyntaxError('Identifier must be followed by "("');
          advance();
          const args = [];
          if (!matchType('rparen')) {
            args.push(parseExpression());
            while (matchType('comma')) {
              advance();
              args.push(parseExpression());
            }
          }
          expect('rparen', 'closing parenthesis');
          return { type: 'call', name: tok.name, args: args };
        }

        if (matchType('lparen')) {
          advance();
          const expr = parseExpression();
          expect('rparen', 'closing parenthesis');
          return expr;
        }

        throw new FormulaSyntaxError('Unexpected token');
      }

      const ast = parseExpression();
      if (peek().type !== 'eof') throw new FormulaSyntaxError('Unexpected trailing token');
      return { ok: true, ast: ast };
    } catch (err) {
      return { ok: false, code: '#ERROR!' };
    }
  }

  function collectDeps(ast, rows, cols) {
    rows = rows || DEFAULT_ROWS;
    cols = cols || DEFAULT_COLS;
    const deps = new Set();
    function walk(node) {
      if (!node) return;
      switch (node.type) {
        case 'ref':
          deps.add(node.id);
          break;
        case 'range':
          for (let r = node.r1; r <= node.r2; r++) {
            for (let c = node.c1; c <= node.c2; c++) deps.add(cellId(r - 1, c - 1));
          }
          break;
        case 'unary':
        case 'percent':
          walk(node.arg);
          break;
        case 'binary':
          walk(node.left);
          walk(node.right);
          break;
        case 'call':
          for (let i = 0; i < node.args.length; i++) walk(node.args[i]);
          break;
        default:
          break;
      }
    }
    walk(ast);
    return deps;
  }

  /* ------------------------------------------------------------------ */
  /* Evaluator                                                           */
  /* ------------------------------------------------------------------ */

  function toNumber(value) {
    if (isError(value)) return value;
    if (isRange(value)) return ERR.ERROR;
    if (value === null || value === undefined) return 0;
    if (typeof value === 'number') return Number.isFinite(value) ? value : ERR.ERROR;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return 0;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : ERR.ERROR;
    }
    return ERR.ERROR;
  }

  function stringify(value) {
    if (isRange(value)) return ERR.ERROR;
    if (isError(value)) return value;
    if (value === null || value === undefined) return '';
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (typeof value === 'number') return generalNumberString(value);
    return String(value);
  }

  function compareValues(op, a, b) {
    if (isRange(a) || isRange(b)) return ERR.ERROR;
    if (isError(a)) return a;
    if (isError(b)) return b;
    let x, y;
    const aIsText = typeof a === 'string' || a === null;
    const bIsText = typeof b === 'string' || b === null;
    if ((typeof a === 'string' && (typeof b === 'string' || b === null)) ||
        (typeof b === 'string' && (typeof a === 'string' || a === null))) {
      x = String(a == null ? '' : a).toLowerCase();
      y = String(b == null ? '' : b).toLowerCase();
    } else if (aIsText && bIsText) {
      x = String(a == null ? '' : a).toLowerCase();
      y = String(b == null ? '' : b).toLowerCase();
    } else {
      x = toNumber(a);
      if (isError(x)) return x;
      y = toNumber(b);
      if (isError(y)) return y;
    }
    switch (op) {
      case '=': return x === y;
      case '<>': return x !== y;
      case '<': return x < y;
      case '>': return x > y;
      case '<=': return x <= y;
      case '>=': return x >= y;
      default: return ERR.ERROR;
    }
  }

  function evalBinary(op, left, right) {
    if (isError(left)) return left;
    if (isError(right)) return right;
    if (op === '&') {
      const a = stringify(left);
      if (isError(a)) return a;
      const b = stringify(right);
      if (isError(b)) return b;
      return a + b;
    }
    if (['=', '<>', '<', '>', '<=', '>='].indexOf(op) !== -1) {
      return compareValues(op, left, right);
    }
    const a = toNumber(left);
    if (isError(a)) return a;
    const b = toNumber(right);
    if (isError(b)) return b;
    let result;
    switch (op) {
      case '+': result = a + b; break;
      case '-': result = a - b; break;
      case '*': result = a * b; break;
      case '/':
        if (b === 0) return ERR.DIV0;
        result = a / b;
        break;
      case '^': result = Math.pow(a, b); break;
      default: return ERR.ERROR;
    }
    if (!Number.isFinite(result)) return ERR.ERROR;
    return Object.is(result, -0) ? 0 : result;
  }

  function excelRound(value, digits) {
    if (!Number.isFinite(value) || !Number.isFinite(digits)) return ERR.ERROR;
    const d = Math.trunc(digits);
    if (d > 308) return value;
    if (d < -308) return 0;
    const factor = Math.pow(10, d);
    const sign = value < 0 ? -1 : 1;
    const abs = Math.abs(value);
    const shiftedRaw = abs * factor;
    if (!Number.isFinite(shiftedRaw)) return value;
    if (shiftedRaw === 0) return 0;
    const shifted = Number(shiftedRaw.toPrecision(15));
    const rounded = Math.round(shifted);
    const result = sign * rounded / factor;
    if (!Number.isFinite(result)) return ERR.ERROR;
    return Object.is(result, -0) ? 0 : result;
  }

  function collectNumbers(args) {
    const numbers = [];
    for (let i = 0; i < args.length; i++) {
      const value = args[i];
      if (isError(value)) return value;
      if (isRange(value)) {
        for (let j = 0; j < value.values.length; j++) {
          const item = value.values[j];
          if (isError(item)) return item;
          if (typeof item === 'number' && Number.isFinite(item)) numbers.push(item);
        }
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        numbers.push(value);
      }
    }
    return numbers;
  }

  function evaluateCall(node, engine) {
    const name = String(node.name || '').toUpperCase();

    if (name === 'IF') {
      if (node.args.length < 2 || node.args.length > 3) return ERR.ERROR;
      const cond = evaluateAst(node.args[0], engine);
      if (isError(cond)) return cond;
      if (isRange(cond)) return ERR.ERROR;
      let truthy = false;
      if (cond === null || cond === undefined) truthy = false;
      else if (typeof cond === 'number') truthy = cond !== 0;
      else if (typeof cond === 'boolean') truthy = cond;
      else if (typeof cond === 'string') truthy = cond.length > 0;
      if (truthy) return evaluateAst(node.args[1], engine);
      return node.args.length === 3 ? evaluateAst(node.args[2], engine) : false;
    }

    if (['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'ROUND'].indexOf(name) === -1) {
      return ERR.ERROR;
    }

    const values = [];
    for (let i = 0; i < node.args.length; i++) values.push(evaluateAst(node.args[i], engine));

    if (name === 'ROUND') {
      if (values.length !== 2) return ERR.ERROR;
      const n = toNumber(values[0]);
      if (isError(n)) return n;
      const d = toNumber(values[1]);
      if (isError(d)) return d;
      return excelRound(n, d);
    }

    const numbers = collectNumbers(values);
    if (isError(numbers)) return numbers;

    if (name === 'SUM') {
      let total = 0;
      for (let i = 0; i < numbers.length; i++) total += numbers[i];
      return Number.isFinite(total) ? (Object.is(total, -0) ? 0 : total) : ERR.ERROR;
    }
    if (name === 'AVERAGE') {
      if (numbers.length === 0) return ERR.DIV0;
      let total = 0;
      for (let i = 0; i < numbers.length; i++) total += numbers[i];
      const avg = total / numbers.length;
      return Number.isFinite(avg) ? (Object.is(avg, -0) ? 0 : avg) : ERR.ERROR;
    }
    if (name === 'MIN') {
      if (numbers.length === 0) return 0;
      let result = numbers[0];
      for (let i = 1; i < numbers.length; i++) if (numbers[i] < result) result = numbers[i];
      return result;
    }
    if (name === 'MAX') {
      if (numbers.length === 0) return 0;
      let result = numbers[0];
      for (let i = 1; i < numbers.length; i++) if (numbers[i] > result) result = numbers[i];
      return result;
    }
    if (name === 'COUNT') return numbers.length;

    return ERR.ERROR;
  }

  function evaluateAst(node, engine) {
    if (!node) return ERR.ERROR;
    switch (node.type) {
      case 'number': return node.value;
      case 'string': return node.value;
      case 'boolean': return node.value;
      case 'error': return errorValue(node.code);
      case 'ref': return engine._valueAt(node.id);
      case 'range': {
        const values = [];
        for (let r = node.r1; r <= node.r2; r++) {
          for (let c = node.c1; c <= node.c2; c++) {
            values.push(engine._valueAt(cellId(r - 1, c - 1)));
          }
        }
        return makeRange(values);
      }
      case 'unary': {
        const n = toNumber(evaluateAst(node.arg, engine));
        if (isError(n)) return n;
        const result = node.op === '-' ? -n : n;
        return Object.is(result, -0) ? 0 : result;
      }
      case 'percent': {
        const n = toNumber(evaluateAst(node.arg, engine));
        if (isError(n)) return n;
        return n / 100;
      }
      case 'binary': {
        const left = evaluateAst(node.left, engine);
        if (isError(left)) return left;
        const right = evaluateAst(node.right, engine);
        if (isError(right)) return right;
        return evalBinary(node.op, left, right);
      }
      case 'call': return evaluateCall(node, engine);
      default: return ERR.ERROR;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Display formatting + CSV helpers                                    */
  /* ------------------------------------------------------------------ */

  function generalNumberString(value) {
    if (!Number.isFinite(value)) return '#ERROR!';
    if (Object.is(value, -0)) return '0';
    if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) {
      return value.toExponential(8).replace(/\.?0+e/, 'e');
    }
    const rounded = Number(value.toPrecision(12));
    if (Object.is(rounded, -0)) return '0';
    let text = String(rounded);
    if (/e/i.test(text) && abs >= 1e-6 && abs < 1e15) {
      text = rounded.toFixed(12).replace(/\.?0+$/, '');
    }
    return text;
  }

  function groupedFixed(value, digits) {
    if (!Number.isFinite(value)) return '#ERROR!';
    const fixed = Math.abs(value).toFixed(digits);
    const negative = value < 0 && Number(fixed) !== 0;
    const parts = fixed.split('.');
    const grouped = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (negative ? '-' : '') + grouped + (parts.length > 1 ? '.' + parts[1] : '');
  }

  function formatDisplayValue(value, format) {
    format = format || {};
    if (value === null || value === undefined || value === '') return '';
    if (isError(value)) return value.code;
    if (isRange(value)) return '#ERROR!';
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (typeof value === 'string') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return '#ERROR!';
      const numFmt = format.numFmt || 'general';
      if (numFmt === 'currency') {
        const s = groupedFixed(value, 2);
        if (s === '#ERROR!') return s;
        return s.charAt(0) === '-' ? '-¥' + s.slice(1) : '¥' + s;
      }
      if (numFmt === 'percent') {
        return groupedFixed(value * 100, 2) + '%';
      }
      return generalNumberString(value);
    }
    return String(value);
  }

  function formatCsvValue(value) {
    if (value === null || value === undefined) return '';
    if (isError(value)) return value.code;
    if (isRange(value)) return '#ERROR!';
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (typeof value === 'number') return Number.isFinite(value) ? generalNumberString(value) : '#ERROR!';
    return String(value);
  }

  function parseDelimited(text, delimiter) {
    delimiter = delimiter || ',';
    if (text === null || text === undefined) return [];
    let source = String(text);
    if (source.charCodeAt(0) === 0xFEFF) source = source.slice(1);
    if (source === '') return [];
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && source[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function parseCSV(text) {
    return parseDelimited(text, ',');
  }

  function buildCSV(rows) {
    if (!rows || !rows.length) return '';
    return rows.map(function (row) {
      return row.map(function (cell) {
        const s = cell === null || cell === undefined ? '' : String(cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  function parseImportedField(field) {
    const text = field === null || field === undefined ? '' : String(field);
    if (text === '') return '';
    if (text.charAt(0) === '=') return text;
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text)) {
      return Number.isFinite(Number(text)) ? text : text;
    }
    return text;
  }

  function translateFormula(raw, dRow, dCol, rows, cols) {
    rows = rows || DEFAULT_ROWS;
    cols = cols || DEFAULT_COLS;
    if (typeof raw !== 'string' || raw.charAt(0) !== '=') return raw;
    let out = '=';
    let i = 1;
    const isIdentChar = function (ch) { return !!ch && /[A-Za-z0-9_$]/.test(ch); };
    const refPattern = /^(\$?)([A-Za-z]{1,3})(\$?)([0-9]+)/;

    while (i < raw.length) {
      const ch = raw[i];
      if (ch === '"') {
        let j = i + 1;
        out += '"';
        while (j < raw.length) {
          if (raw[j] === '"') {
            if (raw[j + 1] === '"') { out += '""'; j += 2; }
            else { out += '"'; j++; break; }
          } else {
            out += raw[j];
            j++;
          }
        }
        i = j;
        continue;
      }

      if ((ch === '$' || /[A-Za-z]/.test(ch)) && !isIdentChar(raw[i - 1]) && raw[i - 1] !== '.') {
        const m = refPattern.exec(raw.slice(i));
        if (m) {
          const end = i + m[0].length;
          const next = raw[end];
          const boundaryOk = !(next && /[A-Za-z0-9_$]/.test(next));
          const looksLikeCall = /^\s*\(/.test(raw.slice(end));
          if (boundaryOk && !looksLikeCall) {
            let col = 0;
            const letters = m[2].toUpperCase();
            for (let k = 0; k < letters.length; k++) col = col * 26 + (letters.charCodeAt(k) - 64);
            let row = parseInt(m[4], 10);
            const colAbs = m[1] === '$';
            const rowAbs = m[3] === '$';
            if (!colAbs) col += dCol;
            if (!rowAbs) row += dRow;
            if (col < 1 || col > cols || row < 1 || row > rows) {
              out += '#REF!';
            } else {
              out += (colAbs ? '$' : '') + colName(col - 1) + (rowAbs ? '$' : '') + row;
            }
            i = end;
            continue;
          }
        }
      }

      out += ch;
      i++;
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Formula engine + dependency graph                                   */
  /* ------------------------------------------------------------------ */

  function FormulaEngine(options) {
    options = options || {};
    this.rows = options.rows || DEFAULT_ROWS;
    this.cols = options.cols || DEFAULT_COLS;
    this.raw = new Map();
    this.values = new Map();
    this.asts = new Map();
    this.precedents = new Map();
    this.dependents = new Map();
  }

  FormulaEngine.prototype._normId = function (id) {
    const parsed = parseCellId(id);
    if (!parsed || parsed.row < 0 || parsed.row >= this.rows || parsed.col < 0 || parsed.col >= this.cols) {
      throw new RangeError('Invalid cell id: ' + id);
    }
    return cellId(parsed.row, parsed.col);
  };

  FormulaEngine.prototype._applyRaw = function (id, raw) {
    const text = raw === null || raw === undefined ? '' : String(raw);
    const oldPrec = this.precedents.get(id);
    if (oldPrec) {
      const self = this;
      oldPrec.forEach(function (p) {
        const set = self.dependents.get(p);
        if (set) {
          set.delete(id);
          if (!set.size) self.dependents.delete(p);
        }
      });
      this.precedents.delete(id);
    }
    this.asts.delete(id);

    if (text === '') {
      this.raw.delete(id);
      return;
    }
    this.raw.set(id, text);

    if (text.charAt(0) === '=') {
      const parsed = parseFormula(text.slice(1), this.rows, this.cols);
      this.asts.set(id, parsed);
      if (parsed.ok) {
        const deps = collectDeps(parsed.ast, this.rows, this.cols);
        this.precedents.set(id, deps);
        const self = this;
        deps.forEach(function (p) {
          let set = self.dependents.get(p);
          if (!set) { set = new Set(); self.dependents.set(p, set); }
          set.add(id);
        });
      }
    }
  };

  FormulaEngine.prototype._valueAt = function (id) {
    return this.values.has(id) ? this.values.get(id) : null;
  };

  FormulaEngine.prototype._recalc = function (seedIds) {
    const affected = new Set();
    const queue = [];
    for (let i = 0; i < seedIds.length; i++) {
      if (!affected.has(seedIds[i])) queue.push(seedIds[i]);
    }
    let qHead = 0;
    while (qHead < queue.length) {
      const u = queue[qHead++];
      if (affected.has(u)) continue;
      affected.add(u);
      const deps = this.dependents.get(u);
      if (deps) {
        deps.forEach(function (d) {
          if (!affected.has(d)) queue.push(d);
        });
      }
    }

    /* DFS over the precedent graph: topological order + cycle detection. */
    const state = new Map(); // 1 = visiting, 2 = done
    const stack = [];
    const order = [];
    const cyclic = new Set();
    const self = this;

    function dfs(u) {
      state.set(u, 1);
      stack.push(u);
      const prec = self.precedents.get(u);
      if (prec) {
        prec.forEach(function (p) {
          if (!affected.has(p)) return;
          const st = state.get(p);
          if (st === undefined) {
            dfs(p);
          } else if (st === 1) {
            const start = stack.indexOf(p);
            for (let k = start; k < stack.length; k++) cyclic.add(stack[k]);
          }
        });
      }
      stack.pop();
      state.set(u, 2);
      order.push(u);
    }

    affected.forEach(function (u) {
      if (state.get(u) === undefined) dfs(u);
    });

    /* Anything downstream of a cycle cannot produce a reliable value either. */
    const tainted = new Set(cyclic);
    const tq = [];
    cyclic.forEach(function (u) { tq.push(u); });
    let tHead = 0;
    while (tHead < tq.length) {
      const u = tq[tHead++];
      const deps = this.dependents.get(u);
      if (deps) {
        deps.forEach(function (d) {
          if (affected.has(d) && !tainted.has(d)) {
            tainted.add(d);
            tq.push(d);
          }
        });
      }
    }

    for (let i = 0; i < order.length; i++) {
      const u = order[i];
      if (tainted.has(u)) {
        this.values.set(u, ERR.CYCLE);
        continue;
      }
      const raw = this.raw.get(u);
      if (raw === undefined || raw === '') {
        this.values.delete(u);
        continue;
      }
      if (raw.charAt(0) === '=') {
        const parsed = this.asts.get(u);
        if (!parsed || !parsed.ok) {
          this.values.set(u, ERR.ERROR);
          continue;
        }
        let value;
        try {
          value = evaluateAst(parsed.ast, this);
        } catch (err) {
          value = ERR.ERROR;
        }
        if (isRange(value)) value = ERR.ERROR;
        if (typeof value === 'number' && !Number.isFinite(value)) value = ERR.ERROR;
        if (value === undefined) value = null;
        this.values.set(u, value);
      } else {
        this.values.set(u, parseLiteral(raw));
      }
    }

    return Array.from(affected);
  };

  FormulaEngine.prototype.setRaw = function (id, raw) {
    const norm = this._normId(id);
    const text = raw === null || raw === undefined ? '' : String(raw);
    const previous = this.raw.has(norm) ? this.raw.get(norm) : '';
    if (previous === text) return { changed: false, affected: [] };
    this._applyRaw(norm, text);
    const affected = this._recalc([norm]);
    return { changed: true, affected: affected };
  };

  FormulaEngine.prototype.setMany = function (entries) {
    let list;
    if (entries && !Array.isArray(entries) && typeof entries === 'object' && !(Symbol.iterator in entries)) {
      list = Object.keys(entries).map(function (k) { return [k, entries[k]]; });
    } else {
      list = Array.from(entries || []);
    }
    const seeds = [];
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const rawId = list[i][0];
      const rawVal = list[i][1];
      const id = this._normId(rawId);
      const text = rawVal === null || rawVal === undefined ? '' : String(rawVal);
      const previous = this.raw.has(id) ? this.raw.get(id) : '';
      if (previous === text) continue;
      this._applyRaw(id, text);
      if (!seen.has(id)) { seen.add(id); seeds.push(id); }
    }
    if (!seeds.length) return { changed: false, affected: [] };
    return { changed: true, affected: this._recalc(seeds) };
  };

  FormulaEngine.prototype.load = function (cells) {
    this.raw.clear();
    this.values.clear();
    this.asts.clear();
    this.precedents.clear();
    this.dependents.clear();
    const entries = [];
    if (cells && typeof cells === 'object') {
      if (Array.isArray(cells)) {
        for (let i = 0; i < cells.length; i++) entries.push(cells[i]);
      } else {
        const keys = Object.keys(cells);
        for (let i = 0; i < keys.length; i++) entries.push([keys[i], cells[keys[i]]]);
      }
    }
    for (let i = 0; i < entries.length; i++) {
      let id;
      try { id = this._normId(entries[i][0]); } catch (err) { continue; }
      const val = entries[i][1];
      const text = val === null || val === undefined ? '' : String(val);
      if (text !== '') this._applyRaw(id, text);
    }
    const seeds = Array.from(this.raw.keys());
    if (seeds.length) this._recalc(seeds);
  };

  FormulaEngine.prototype.getRaw = function (id) {
    let norm;
    try { norm = this._normId(id); } catch (err) { return ''; }
    return this.raw.has(norm) ? this.raw.get(norm) : '';
  };

  FormulaEngine.prototype.getValue = function (id) {
    let norm;
    try { norm = this._normId(id); } catch (err) { return null; }
    return this.values.has(norm) ? this.values.get(norm) : null;
  };

  FormulaEngine.prototype.getDisplay = function (id, format) {
    return formatDisplayValue(this.getValue(id), format || {});
  };

  FormulaEngine.prototype.snapshotRaw = function () {
    const out = {};
    this.raw.forEach(function (value, key) { out[key] = value; });
    return out;
  };

  global.MiniSheetCore = {
    DEFAULT_ROWS: DEFAULT_ROWS,
    DEFAULT_COLS: DEFAULT_COLS,
    colName: colName,
    cellId: cellId,
    parseCellId: parseCellId,
    isError: isError,
    isRange: isRange,
    parseFormula: parseFormula,
    collectDeps: collectDeps,
    evaluateAst: evaluateAst,
    FormulaEngine: FormulaEngine,
    excelRound: excelRound,
    generalNumberString: generalNumberString,
    formatDisplayValue: formatDisplayValue,
    formatCsvValue: formatCsvValue,
    parseCSV: parseCSV,
    parseDelimited: parseDelimited,
    buildCSV: buildCSV,
    parseImportedField: parseImportedField,
    translateFormula: translateFormula
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
