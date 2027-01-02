// Formula Error Model, Lexer, Recursive-Descent AST Parser & Dependency Extractor.
// Bundled right after src/utils.js inside the MiniSheet IIFE (MS, MS.Constants, MS.Utils exist).

MS.FormulaError = (function () {
  const CODES = Object.freeze({
    CYCLE: '#CYCLE!',
    DIV0: '#DIV/0!',
    ERROR: '#ERROR!',
  });

  function makeError(code = CODES.ERROR) {
    return {
      __isFormulaError: true,
      code: typeof code === 'string' && code.length > 0 ? code : CODES.ERROR,
    };
  }

  function isError(val) {
    return Boolean(
      val && typeof val === 'object' && val.__isFormulaError === true
    );
  }

  return {
    CODES,
    makeError,
    isError,
  };
})();

MS.FormulaParser = (function () {
  const ERROR_CODE = MS.FormulaError.CODES.ERROR;
  const MAX_DEPTH = 128;

  const CELL_REF_PREFIX_RE = /^(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)/;
  const IDENT_PREFIX_RE = /^[A-Za-z_][A-Za-z0-9_]*/;
  const IDENT_CHAR_RE = /[A-Za-z0-9_]/;
  const ERROR_LITERAL_RE = /^#(?:CYCLE!|DIV\/0!|ERROR!)/i;
  const WHITESPACE_RE = /\s/;

  const TWO_CHAR_OPS = new Set(['<=', '>=', '<>', '!=']);
  const SINGLE_CHAR_OPS = new Set(['=', '<', '>', '+', '-', '*', '/', '^', '%', '&']);
  const COMPARISON_OPS = new Set(['=', '<>', '!=', '<', '<=', '>', '>=']);

  function syntaxError() {
    return MS.FormulaError.makeError(ERROR_CODE);
  }

  /**
   * Lex a formula string (with or without leading '=') into an array of tokens ending with EOF.
   */
  function tokenize(formulaStr) {
    if (typeof formulaStr !== 'string') {
      throw syntaxError();
    }

    let src = formulaStr.trim();
    if (src.startsWith('=')) {
      src = src.slice(1).trim();
    }
    if (src.length === 0) {
      throw syntaxError();
    }

    const tokens = [];
    const len = src.length;
    let i = 0;

    while (i < len) {
      const ch = src[i];

      // 1. Skip whitespace
      if (WHITESPACE_RE.test(ch)) {
        i++;
        continue;
      }

      // 2. String literal with Excel-style escaped double quotes ("" -> ")
      if (ch === '"') {
        i++;
        let strVal = '';
        let closed = false;
        while (i < len) {
          const sc = src[i];
          if (sc === '"') {
            if (i + 1 < len && src[i + 1] === '"') {
              strVal += '"';
              i += 2;
            } else {
              closed = true;
              i++;
              break;
            }
          } else {
            strVal += sc;
            i++;
          }
        }
        if (!closed) {
          throw syntaxError();
        }
        tokens.push({ type: 'STRING', value: strVal });
        continue;
      }

      // 3. Error literal (#CYCLE!, #DIV/0!, #ERROR!, case-insensitive)
      if (ch === '#') {
        const errMatch = ERROR_LITERAL_RE.exec(src.slice(i));
        if (!errMatch) {
          throw syntaxError();
        }
        tokens.push({ type: 'ERROR', value: errMatch[0].toUpperCase() });
        i += errMatch[0].length;
        continue;
      }

      // 4. Number literal: integers, decimals (3.14, .5), scientific notation (1e5, 2.5E-3)
      if (
        (ch >= '0' && ch <= '9') ||
        (ch === '.' && i + 1 < len && src[i + 1] >= '0' && src[i + 1] <= '9')
      ) {
        const start = i;
        while (i < len && src[i] >= '0' && src[i] <= '9') {
          i++;
        }
        if (i < len && src[i] === '.') {
          i++;
          while (i < len && src[i] >= '0' && src[i] <= '9') {
            i++;
          }
        }
        if (i < len && (src[i] === 'e' || src[i] === 'E')) {
          let expPos = i + 1;
          if (expPos < len && (src[expPos] === '+' || src[expPos] === '-')) {
            expPos++;
          }
          const digitStart = expPos;
          while (expPos < len && src[expPos] >= '0' && src[expPos] <= '9') {
            expPos++;
          }
          if (expPos === digitStart) {
            throw syntaxError();
          }
          i = expPos;
        }
        // Reject malformed numbers immediately glued to another dot or identifier/dollar (e.g. 1.2.3, 123abc)
        if (
          i < len &&
          (src[i] === '.' || src[i] === '$' || IDENT_CHAR_RE.test(src[i]))
        ) {
          throw syntaxError();
        }
        tokens.push({ type: 'NUMBER', value: src.slice(start, i) });
        continue;
      }

      // 5. Absolute-column cell reference starting with '$' (e.g. $A1, $B$5)
      if (ch === '$') {
        const cellMatch = CELL_REF_PREFIX_RE.exec(src.slice(i));
        if (!cellMatch) {
          throw syntaxError();
        }
        const endIdx = i + cellMatch[0].length;
        const nextChar = endIdx < len ? src[endIdx] : '';
        if (
          nextChar === '(' ||
          (nextChar !== '' && IDENT_CHAR_RE.test(nextChar))
        ) {
          throw syntaxError();
        }
        const parsedCell = MS.Utils.parseCellId(cellMatch[0]);
        if (!parsedCell) {
          throw syntaxError();
        }
        tokens.push({ type: 'CELL', value: parsedCell });
        i = endIdx;
        continue;
      }

      // 6. Cell references, Booleans, Functions, or bare Identifiers
      if (
        (ch >= 'A' && ch <= 'Z') ||
        (ch >= 'a' && ch <= 'z') ||
        ch === '_'
      ) {
        // Check cell reference first (handles mixed absolute row like C$3 as well as A1).
        // Rejected if followed by '(' (e.g. LOG10(...)) or another identifier char (e.g. C3PO).
        if (ch !== '_') {
          const cellMatch = CELL_REF_PREFIX_RE.exec(src.slice(i));
          if (cellMatch) {
            const endIdx = i + cellMatch[0].length;
            const nextChar = endIdx < len ? src[endIdx] : '';
            if (
              nextChar !== '(' &&
              (nextChar === '' || !IDENT_CHAR_RE.test(nextChar))
            ) {
              const parsedCell = MS.Utils.parseCellId(cellMatch[0]);
              if (!parsedCell) {
                throw syntaxError();
              }
              tokens.push({ type: 'CELL', value: parsedCell });
              i = endIdx;
              continue;
            }
          }
        }

        const identMatch = IDENT_PREFIX_RE.exec(src.slice(i));
        if (!identMatch) {
          throw syntaxError();
        }
        const rawIdent = identMatch[0];
        const endIdx = i + rawIdent.length;
        const nextChar = endIdx < len ? src[endIdx] : '';
        const upperIdent = rawIdent.toUpperCase();

        if (nextChar === '(') {
          tokens.push({ type: 'FUNC', value: upperIdent });
        } else if (upperIdent === 'TRUE') {
          tokens.push({ type: 'BOOLEAN', value: true });
        } else if (upperIdent === 'FALSE') {
          tokens.push({ type: 'BOOLEAN', value: false });
        } else {
          tokens.push({ type: 'IDENT', value: rawIdent });
        }
        i = endIdx;
        continue;
      }

      // 7. Two-character operators (checked before single-character operators)
      if (i + 1 < len) {
        const twoChar = src.slice(i, i + 2);
        if (TWO_CHAR_OPS.has(twoChar)) {
          tokens.push({ type: 'OP', value: twoChar });
          i += 2;
          continue;
        }
      }

      // 8. Single-character operators
      if (SINGLE_CHAR_OPS.has(ch)) {
        tokens.push({ type: 'OP', value: ch });
        i++;
        continue;
      }

      // 9. Delimiters / punctuation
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

      // 10. Unrecognized character
      throw syntaxError();
    }

    tokens.push({ type: 'EOF', value: '' });
    return tokens;
  }

  /**
   * Parse a formula string into an AST using recursive descent with a depth guard.
   *
   * Precedence (lowest to highest):
   *   1. Comparison:     =, <>, !=, <, <=, >, >=  (left-associative)
   *   2. Concatenation:  &                         (left-associative)
   *   3. Additive:       +, -                      (left-associative)
   *   4. Multiplicative: *, /                      (left-associative)
   *   5. Unary:          +, -                      (prefix, chainable)
   *   6. Power:          ^                         (right-associative, right parsed by Unary)
   *   7. Postfix:        %                         (postfix, chainable)
   *   8. Primary:        Number, String, Boolean, Error, Call, Cell, Range, (expr)
   */
  function parse(formulaStr) {
    const tokens = tokenize(formulaStr);
    let pos = 0;
    let depth = 0;

    function peek() {
      return tokens[pos];
    }

    function advance() {
      const tok = tokens[pos];
      if (pos < tokens.length - 1) {
        pos++;
      }
      return tok;
    }

    function enterDepth() {
      depth++;
      if (depth > MAX_DEPTH) {
        throw syntaxError();
      }
    }

    function leaveDepth() {
      depth--;
    }

    // 1. Comparison: =, <>, !=, <, <=, >, >=
    function parseComparison() {
      enterDepth();
      try {
        let left = parseConcat();
        while (peek().type === 'OP' && COMPARISON_OPS.has(peek().value)) {
          const op = advance().value;
          const right = parseConcat();
          left = { type: 'Binary', op, left, right };
        }
        return left;
      } finally {
        leaveDepth();
      }
    }

    // 2. Concatenation: &
    function parseConcat() {
      let left = parseAdditive();
      while (peek().type === 'OP' && peek().value === '&') {
        const op = advance().value;
        const right = parseAdditive();
        left = { type: 'Binary', op, left, right };
      }
      return left;
    }

    // 3. Additive: +, -
    function parseAdditive() {
      let left = parseMultiplicative();
      while (
        peek().type === 'OP' &&
        (peek().value === '+' || peek().value === '-')
      ) {
        const op = advance().value;
        const right = parseMultiplicative();
        left = { type: 'Binary', op, left, right };
      }
      return left;
    }

    // 4. Multiplicative: *, /
    function parseMultiplicative() {
      let left = parseUnary();
      while (
        peek().type === 'OP' &&
        (peek().value === '*' || peek().value === '/')
      ) {
        const op = advance().value;
        const right = parseUnary();
        left = { type: 'Binary', op, left, right };
      }
      return left;
    }

    // 5. Unary: +, -
    function parseUnary() {
      if (
        peek().type === 'OP' &&
        (peek().value === '+' || peek().value === '-')
      ) {
        enterDepth();
        try {
          const op = advance().value;
          const operand = parseUnary();
          return { type: 'Unary', op, operand };
        } finally {
          leaveDepth();
        }
      }
      return parsePower();
    }

    // 6. Power: ^ (right-associative; right operand parsed via parseUnary so
    //    2^-3 works, -2^2 parses as -(2^2), and (-2)^2 parses as (-2)^2)
    function parsePower() {
      const left = parsePostfix();
      if (peek().type === 'OP' && peek().value === '^') {
        enterDepth();
        try {
          advance();
          const right = parseUnary();
          return { type: 'Binary', op: '^', left, right };
        } finally {
          leaveDepth();
        }
      }
      return left;
    }

    // 7. Postfix: %
    function parsePostfix() {
      let node = parsePrimary();
      while (peek().type === 'OP' && peek().value === '%') {
        advance();
        node = { type: 'Percent', operand: node };
      }
      return node;
    }

    // 8. Primary
    function parsePrimary() {
      const tok = peek();

      if (tok.type === 'NUMBER') {
        advance();
        const num = Number(tok.value);
        if (!Number.isFinite(num)) {
          throw syntaxError();
        }
        return { type: 'Number', value: num };
      }

      if (tok.type === 'STRING') {
        advance();
        return { type: 'String', value: tok.value };
      }

      if (tok.type === 'BOOLEAN') {
        advance();
        return { type: 'Boolean', value: tok.value };
      }

      if (tok.type === 'ERROR') {
        advance();
        return { type: 'Error', code: tok.value };
      }

      if (tok.type === 'FUNC') {
        const funcName = tok.value;
        advance();
        if (peek().type !== 'LPAREN') {
          throw syntaxError();
        }
        advance(); // consume '('

        const args = [];
        if (peek().type !== 'RPAREN') {
          while (true) {
            // Reject empty arguments like SUM(,1) or SUM(1,,2) or SUM(1,)
            if (peek().type === 'COMMA' || peek().type === 'RPAREN') {
              throw syntaxError();
            }
            args.push(parseComparison());
            if (peek().type === 'COMMA') {
              advance(); // consume ','
              if (peek().type === 'RPAREN' || peek().type === 'COMMA') {
                throw syntaxError();
              }
            } else {
              break;
            }
          }
        }

        if (peek().type !== 'RPAREN') {
          throw syntaxError();
        }
        advance(); // consume ')'
        return { type: 'Call', name: funcName, args };
      }

      if (tok.type === 'CELL') {
        const cell1 = tok.value;
        advance();
        if (peek().type === 'COLON') {
          advance(); // consume ':'
          const nextTok = peek();
          if (nextTok.type !== 'CELL') {
            throw syntaxError();
          }
          const cell2 = nextTok.value;
          advance();
          return {
            type: 'Range',
            start: cell1,
            end: cell2,
          };
        }
        return {
          type: 'Cell',
          id: cell1.id,
          row: cell1.row,
          col: cell1.col,
        };
      }

      if (tok.type === 'LPAREN') {
        advance(); // consume '('
        if (peek().type === 'RPAREN') {
          throw syntaxError();
        }
        const expr = parseComparison();
        if (peek().type !== 'RPAREN') {
          throw syntaxError();
        }
        advance(); // consume ')'
        return expr;
      }

      throw syntaxError();
    }

    const ast = parseComparison();
    if (peek().type !== 'EOF') {
      throw syntaxError();
    }
    return ast;
  }

  /**
   * Traverse an AST iteratively using an explicit stack and extract all referenced
   * cell IDs (expanding ranges via MS.Utils.expandRange).
   */
  function extractDependencies(
    ast,
    maxRows = MS.Constants.DEFAULT_ROWS,
    maxCols = MS.Constants.DEFAULT_COLS
  ) {
    const deps = new Set();
    let outOfBounds = false;

    if (!ast || typeof ast !== 'object') {
      return { deps, outOfBounds };
    }

    const stack = [ast];
    while (stack.length > 0) {
      const node = stack.pop();
      if (!node || typeof node !== 'object') continue;

      switch (node.type) {
        case 'Cell': {
          if (MS.Utils.isValidCoord(node.row, node.col, maxRows, maxCols)) {
            deps.add(node.id);
          } else {
            outOfBounds = true;
          }
          break;
        }
        case 'Range': {
          const expanded = MS.Utils.expandRange(
            node.start.id,
            node.end.id,
            maxRows,
            maxCols
          );
          if (expanded === null) {
            outOfBounds = true;
          } else {
            for (let i = 0; i < expanded.length; i++) {
              deps.add(expanded[i]);
            }
          }
          break;
        }
        case 'Binary': {
          if (node.right) stack.push(node.right);
          if (node.left) stack.push(node.left);
          break;
        }
        case 'Unary':
        case 'Percent': {
          if (node.operand) stack.push(node.operand);
          break;
        }
        case 'Call': {
          if (Array.isArray(node.args)) {
            for (let i = node.args.length - 1; i >= 0; i--) {
              stack.push(node.args[i]);
            }
          }
          break;
        }
        default:
          // Leaf literals: Number, String, Boolean, Error
          break;
      }
    }

    return { deps, outOfBounds };
  }

  return {
    tokenize,
    parse,
    extractDependencies,
  };
})();
