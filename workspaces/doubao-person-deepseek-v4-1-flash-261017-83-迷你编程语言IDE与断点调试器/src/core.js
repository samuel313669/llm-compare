/* MiniScript Lab · Language Core (Lexer → Parser → Compiler → Bytecode VM) */
(function (global) {
  'use strict';

  const KEYWORDS = new Set([
    'let', 'fn', 'if', 'else', 'while', 'for', 'return', 'break', 'continue',
    'true', 'false', 'null'
  ]);

  class MiniScriptError extends Error {
    constructor(message, line, col, phase, extra) {
      super(message);
      this.name = 'MiniScriptError';
      this.message = message;
      this.line = line;
      this.col = col;
      this.phase = phase || '语法';
      if (extra) Object.assign(this, extra);
    }
  }

  function describeToken(tok) {
    if (!tok || tok.type === 'eof') return '文件结尾';
    if (tok.type === 'string') return '字符串 ' + JSON.stringify(tok.value);
    if (tok.type === 'number') return '数字 ' + tok.raw;
    if (tok.type === 'ident') return '标识符 "' + tok.value + '"';
    if (tok.type === 'keyword') return '关键字 "' + tok.value + '"';
    return '"' + tok.value + '"';
  }

  /* ======================================================================
   * ① Lexer — 精确行列号的词法分析器
   * ==================================================================== */
  class Lexer {
    constructor(source) {
      this.source = String(source == null ? '' : source);
      this.len = this.source.length;
      this.pos = 0;
      this.line = 1;
      this.col = 1;
      this.tokens = [];
    }

    error(message, line, col) {
      throw new MiniScriptError(message, line == null ? this.line : line, col == null ? this.col : col, '词法');
    }

    mark() {
      return { pos: this.pos, line: this.line, col: this.col };
    }

    advance() {
      const ch = this.source[this.pos];
      if (ch === '\r') {
        if (this.source[this.pos + 1] === '\n') this.pos += 1;
        this.pos += 1;
        this.line += 1;
        this.col = 1;
        return '\n';
      }
      if (ch === '\n') {
        this.pos += 1;
        this.line += 1;
        this.col = 1;
        return '\n';
      }
      this.pos += 1;
      this.col += 1;
      return ch;
    }

    peek(offset) {
      return this.source[this.pos + (offset || 0)];
    }

    pushToken(type, value, start, raw) {
      this.tokens.push({
        type,
        value,
        raw: raw == null ? this.source.slice(start.pos, this.pos) : raw,
        line: start.line,
        col: start.col,
        endLine: this.line,
        endCol: this.col,
        start: start.pos,
        end: this.pos
      });
    }

    skipWhitespaceAndComments() {
      while (this.pos < this.len) {
        const ch = this.peek();
        if (ch === ' ' || ch === '\t' || ch === '\v' || ch === '\f' || ch === '\n' || ch === '\r' || ch === '\uFEFF') {
          this.advance();
          continue;
        }
        if (ch === '#' || (ch === '/' && this.peek(1) === '/')) {
          while (this.pos < this.len && this.peek() !== '\n' && this.peek() !== '\r') this.advance();
          continue;
        }
        if (ch === '/' && this.peek(1) === '*') {
          const start = this.mark();
          this.advance();
          this.advance();
          let closed = false;
          while (this.pos < this.len) {
            if (this.peek() === '*' && this.peek(1) === '/') {
              this.advance();
              this.advance();
              closed = true;
              break;
            }
            this.advance();
          }
          if (!closed) this.error('块注释缺少结束标记 "*/"', start.line, start.col);
          continue;
        }
        break;
      }
    }

    readString() {
      const start = this.mark();
      const quote = this.advance();
      let value = '';
      while (this.pos < this.len) {
        const ch = this.peek();
        if (ch === quote) {
          this.advance();
          this.pushToken('string', value, start);
          return;
        }
        if (ch === '\n' || ch === '\r') {
          this.error('字符串缺少结束引号 ' + quote, start.line, start.col);
        }
        if (ch === '\\') {
          const escLine = this.line;
          const escCol = this.col;
          this.advance();
          if (this.pos >= this.len) this.error('字符串缺少结束引号 ' + quote, start.line, start.col);
          const esc = this.advance();
          if (esc === 'n') value += '\n';
          else if (esc === 't') value += '\t';
          else if (esc === 'r') value += '\r';
          else if (esc === '0') value += '\0';
          else if (esc === '\\') value += '\\';
          else if (esc === '"') value += '"';
          else if (esc === "'") value += "'";
          else if (esc === '\n') value += '\n';
          else if (esc === 'u') {
            let hex = '';
            for (let i = 0; i < 4; i++) {
              const h = this.peek();
              if (h == null || !/[0-9a-fA-F]/.test(h)) this.error('无效的 Unicode 转义序列，期望 4 位十六进制数', escLine, escCol);
              hex += this.advance();
            }
            value += String.fromCharCode(parseInt(hex, 16));
          } else {
            this.error('未知的转义序列 "\\' + esc + '"', escLine, escCol);
          }
          continue;
        }
        value += this.advance();
      }
      this.error('字符串缺少结束引号 ' + quote, start.line, start.col);
    }

    readNumber() {
      const start = this.mark();
      while (this.pos < this.len && /[0-9]/.test(this.peek())) this.advance();
      if (this.peek() === '.' && this.peek(1) != null && /[0-9]/.test(this.peek(1))) {
        this.advance();
        while (this.pos < this.len && /[0-9]/.test(this.peek())) this.advance();
      }
      if (this.peek() === 'e' || this.peek() === 'E') {
        const eLine = this.line;
        const eCol = this.col;
        this.advance();
        if (this.peek() === '+' || this.peek() === '-') this.advance();
        if (this.peek() == null || !/[0-9]/.test(this.peek())) this.error('科学计数法缺少指数部分', eLine, eCol);
        while (this.pos < this.len && /[0-9]/.test(this.peek())) this.advance();
      }
      const raw = this.source.slice(start.pos, this.pos);
      const value = Number(raw);
      if (!Number.isFinite(value)) this.error('无效的数字 ' + raw, start.line, start.col);
      this.pushToken('number', value, start, raw);
    }

    readIdentifier() {
      const start = this.mark();
      while (this.pos < this.len && /[A-Za-z0-9_$]/.test(this.peek())) this.advance();
      const word = this.source.slice(start.pos, this.pos);
      this.pushToken(KEYWORDS.has(word) ? 'keyword' : 'ident', word, start, word);
    }

    tokenize() {
      const twoCharOps = new Set(['==', '!=', '<=', '>=', '&&', '||']);
      const oneCharOps = new Set(['+', '-', '*', '/', '%', '<', '>', '=', '!']);
      const punct = new Set(['(', ')', '{', '}', '[', ']', ',', ';', ':', '.']);
      while (true) {
        this.skipWhitespaceAndComments();
        if (this.pos >= this.len) break;
        const start = this.mark();
        const ch = this.peek();
        if (ch === '"' || ch === "'") {
          this.readString();
          continue;
        }
        if (/[0-9]/.test(ch)) {
          this.readNumber();
          continue;
        }
        if (/[A-Za-z_$]/.test(ch)) {
          this.readIdentifier();
          continue;
        }
        const pair = ch + (this.peek(1) || '');
        if (twoCharOps.has(pair)) {
          this.advance();
          this.advance();
          this.pushToken('op', pair, start, pair);
          continue;
        }
        if (oneCharOps.has(ch)) {
          this.advance();
          this.pushToken('op', ch, start, ch);
          continue;
        }
        if (punct.has(ch)) {
          this.advance();
          this.pushToken('punct', ch, start, ch);
          continue;
        }
        this.error('无法识别的字符 "' + ch + '"', start.line, start.col);
      }
      this.pushToken('eof', '<eof>', this.mark(), '');
      return this.tokens;
    }
  }

  function lex(source) {
    return new Lexer(source).tokenize();
  }

  /* ======================================================================
   * ② Parser — 递归下降语法分析器 → AST
   * ==================================================================== */
  class Parser {
    constructor(tokens) {
      this.tokens = tokens;
      this.i = 0;
    }

    peek(offset) {
      const idx = Math.min(this.i + (offset || 0), this.tokens.length - 1);
      return this.tokens[idx];
    }

    prev() {
      return this.tokens[Math.max(0, this.i - 1)];
    }

    check(type, value) {
      const t = this.peek();
      if (t.type !== type) return false;
      return value == null ? true : t.value === value;
    }

    checkAny(list) {
      const t = this.peek();
      for (const item of list) {
        if (Array.isArray(item)) {
          if (t.type === item[0] && t.value === item[1]) return true;
        } else if (t.type === item) {
          return true;
        }
      }
      return false;
    }

    advance() {
      const t = this.peek();
      if (this.i < this.tokens.length - 1) this.i += 1;
      return t;
    }

    match(type, value) {
      if (this.check(type, value)) return this.advance();
      return null;
    }

    errorAt(tok, message) {
      throw new MiniScriptError(message, tok.line, tok.col, '语法');
    }

    consume(type, value, message) {
      if (this.check(type, value)) return this.advance();
      const t = this.peek();
      this.errorAt(t, (message || ('期望 ' + (value != null ? '"' + value + '"' : type))) + '，实际得到 ' + describeToken(t));
    }

    finishNode(node, startTok) {
      const endTok = this.prev();
      node.line = startTok.line;
      node.col = startTok.col;
      node.start = startTok.start;
      node.end = endTok ? endTok.end : startTok.end;
      node.endLine = endTok ? endTok.endLine : startTok.endLine;
      node.endCol = endTok ? endTok.endCol : startTok.endCol;
      return node;
    }

    parseProgram() {
      const startTok = this.peek();
      const body = [];
      while (!this.check('eof')) {
        const stmt = this.parseStatement();
        if (stmt) body.push(stmt);
      }
      return this.finishNode({ type: 'Program', body }, startTok);
    }

    parseStatement() {
      const t = this.peek();
      if (t.type === 'keyword') {
        if (t.value === 'let') return this.parseVarDecl(true);
        if (t.value === 'fn') return this.parseFunctionDecl();
        if (t.value === 'if') return this.parseIf();
        if (t.value === 'while') return this.parseWhile();
        if (t.value === 'for') return this.parseFor();
        if (t.value === 'return') return this.parseReturn();
        if (t.value === 'break') return this.parseBreakOrContinue('BreakStmt');
        if (t.value === 'continue') return this.parseBreakOrContinue('ContinueStmt');
      }
      if (this.check('punct', '{')) return this.parseBlock();
      if (this.match('punct', ';')) return null;
      return this.parseExprStatement();
    }

    parseBlock() {
      const startTok = this.consume('punct', '{', '期望 "{" 开始代码块');
      const body = [];
      while (!this.check('punct', '}')) {
        if (this.check('eof')) this.errorAt(this.peek(), '期望 "}" 结束代码块，实际得到 文件结尾');
        const stmt = this.parseStatement();
        if (stmt) body.push(stmt);
      }
      this.consume('punct', '}', '期望 "}" 结束代码块');
      return this.finishNode({ type: 'BlockStmt', body }, startTok);
    }

    parseVarDecl(consumeSemi) {
      const startTok = this.consume('keyword', 'let', '期望 "let"');
      const nameTok = this.consume('ident', null, '期望变量名');
      let init = null;
      if (this.match('op', '=')) {
        if (this.checkAny(['eof', ['punct', ';'], ['punct', '}'], ['punct', ')']])) {
          this.errorAt(this.peek(), '赋值号 "=" 后缺少表达式');
        }
        init = this.parseExpression();
      }
      if (consumeSemi) this.match('punct', ';');
      return this.finishNode({ type: 'VarDecl', name: nameTok.value, nameToken: nameTok, init }, startTok);
    }

    parseFunctionParts(kind) {
      const startTok = this.consume('keyword', 'fn', '期望 "fn"');
      let name = null;
      let nameTok = null;
      if (kind === 'FunctionDecl') {
        nameTok = this.consume('ident', null, '期望函数名');
        name = nameTok.value;
      } else if (this.check('ident')) {
        nameTok = this.advance();
        name = nameTok.value;
      }
      this.consume('punct', '(', '期望 "(" 开始参数列表');
      const params = [];
      if (!this.check('punct', ')')) {
        while (true) {
          const p = this.consume('ident', null, '期望参数名');
          params.push(p.value);
          if (this.match('punct', ',')) {
            if (this.check('punct', ')')) break;
            continue;
          }
          break;
        }
      }
      this.consume('punct', ')', '期望 ")" 结束参数列表');
      const body = this.parseBlock();
      return this.finishNode({ type: kind, name, nameToken: nameTok, params, body }, startTok);
    }

    parseFunctionDecl() {
      return this.parseFunctionParts('FunctionDecl');
    }

    parseIf() {
      const startTok = this.consume('keyword', 'if', '期望 "if"');
      this.consume('punct', '(', '期望 "(" 开始 if 条件');
      const test = this.parseExpression();
      this.consume('punct', ')', '期望 ")" 结束 if 条件');
      const consequent = this.parseStatement();
      if (!consequent) this.errorAt(this.peek(), 'if 语句缺少分支体');
      let alternate = null;
      if (this.match('keyword', 'else')) {
        if (this.check('keyword', 'if')) alternate = this.parseIf();
        else {
          alternate = this.parseStatement();
          if (!alternate) this.errorAt(this.peek(), 'else 语句缺少分支体');
        }
      }
      return this.finishNode({ type: 'IfStmt', test, consequent, alternate }, startTok);
    }

    parseWhile() {
      const startTok = this.consume('keyword', 'while', '期望 "while"');
      this.consume('punct', '(', '期望 "(" 开始 while 条件');
      const test = this.parseExpression();
      this.consume('punct', ')', '期望 ")" 结束 while 条件');
      const body = this.parseStatement();
      if (!body) this.errorAt(this.peek(), 'while 循环缺少循环体');
      return this.finishNode({ type: 'WhileStmt', test, body }, startTok);
    }

    parseFor() {
      const startTok = this.consume('keyword', 'for', '期望 "for"');
      this.consume('punct', '(', '期望 "(" 开始 for 头部');
      let init = null;
      if (!this.check('punct', ';')) {
        if (this.check('keyword', 'let')) init = this.parseVarDecl(false);
        else init = this.parseExpression();
      }
      this.consume('punct', ';', 'for 头部第一段后期望 ";"');
      let test = null;
      if (!this.check('punct', ';')) test = this.parseExpression();
      this.consume('punct', ';', 'for 头部第二段后期望 ";"');
      let update = null;
      if (!this.check('punct', ')')) update = this.parseExpression();
      this.consume('punct', ')', '期望 ")" 结束 for 头部');
      const body = this.parseStatement();
      if (!body) this.errorAt(this.peek(), 'for 循环缺少循环体');
      return this.finishNode({ type: 'ForStmt', init, test, update, body }, startTok);
    }

    parseReturn() {
      const startTok = this.consume('keyword', 'return', '期望 "return"');
      let argument = null;
      if (!this.checkAny(['eof', ['punct', ';'], ['punct', '}']])) {
        argument = this.parseExpression();
      }
      this.match('punct', ';');
      return this.finishNode({ type: 'ReturnStmt', argument }, startTok);
    }

    parseBreakOrContinue(type) {
      const word = type === 'BreakStmt' ? 'break' : 'continue';
      const startTok = this.consume('keyword', word, '期望 "' + word + '"');
      this.match('punct', ';');
      return this.finishNode({ type }, startTok);
    }

    parseExprStatement() {
      const startTok = this.peek();
      const expression = this.parseExpression();
      this.match('punct', ';');
      return this.finishNode({ type: 'ExprStmt', expression }, startTok);
    }

    parseExpression() {
      return this.parseAssignment();
    }

    parseAssignment() {
      const left = this.parseOr();
      const opTok = this.match('op', '=');
      if (opTok) {
        if (left.type !== 'Identifier' && left.type !== 'MemberExpr' && left.type !== 'IndexExpr') {
          this.errorAt(opTok, '赋值左侧必须是变量、属性或下标');
        }
        if (this.checkAny(['eof', ['punct', ';'], ['punct', '}'], ['punct', ')'], ['punct', ',']])) {
          this.errorAt(this.peek(), '赋值号 "=" 后缺少表达式');
        }
        const value = this.parseAssignment();
        return this.finishNode({ type: 'AssignmentExpr', target: left, value, operator: '=' }, left);
      }
      return left;
    }

    parseBinaryLevel(level, next, ops) {
      let left = next.call(this);
      while (this.peek().type === 'op' && ops.indexOf(this.peek().value) !== -1) {
        const opTok = this.advance();
        const right = next.call(this);
        left = this.finishNode({ type: 'BinaryExpr', operator: opTok.value, left, right }, left);
      }
      return left;
    }

    parseOr() {
      return this.parseBinaryLevel(0, this.parseAnd, ['||']);
    }

    parseAnd() {
      return this.parseBinaryLevel(0, this.parseEquality, ['&&']);
    }

    parseEquality() {
      return this.parseBinaryLevel(0, this.parseComparison, ['==', '!=']);
    }

    parseComparison() {
      return this.parseBinaryLevel(0, this.parseTerm, ['<', '<=', '>', '>=']);
    }

    parseTerm() {
      return this.parseBinaryLevel(0, this.parseFactor, ['+', '-']);
    }

    parseFactor() {
      return this.parseBinaryLevel(0, this.parseUnary, ['*', '/', '%']);
    }

    parseUnary() {
      const t = this.peek();
      if (t.type === 'op' && (t.value === '!' || t.value === '-' || t.value === '+')) {
        this.advance();
        const argument = this.parseUnary();
        return this.finishNode({ type: 'UnaryExpr', operator: t.value, argument }, t);
      }
      return this.parsePostfix();
    }

    parsePostfix() {
      let expr = this.parsePrimary();
      while (true) {
        if (this.match('punct', '.')) {
          const propTok = this.consume('ident', null, '期望属性名');
          expr = this.finishNode({ type: 'MemberExpr', object: expr, property: propTok.value, propertyToken: propTok }, expr);
          continue;
        }
        if (this.match('punct', '[')) {
          const index = this.parseExpression();
          this.consume('punct', ']', '期望 "]" 结束下标表达式');
          expr = this.finishNode({ type: 'IndexExpr', object: expr, index }, expr);
          continue;
        }
        if (this.match('punct', '(')) {
          const args = [];
          if (!this.check('punct', ')')) {
            while (true) {
              args.push(this.parseExpression());
              if (this.match('punct', ',')) {
                if (this.check('punct', ')')) break;
                continue;
              }
              break;
            }
          }
          this.consume('punct', ')', '期望 ")" 结束参数列表');
          expr = this.finishNode({ type: 'CallExpr', callee: expr, args }, expr);
          continue;
        }
        break;
      }
      return expr;
    }

    parsePrimary() {
      const t = this.peek();
      if (t.type === 'number' || t.type === 'string') {
        this.advance();
        return this.finishNode({ type: 'Literal', value: t.value, literalType: t.type }, t);
      }
      if (t.type === 'keyword') {
        if (t.value === 'true' || t.value === 'false') {
          this.advance();
          return this.finishNode({ type: 'Literal', value: t.value === 'true', literalType: 'boolean' }, t);
        }
        if (t.value === 'null') {
          this.advance();
          return this.finishNode({ type: 'Literal', value: null, literalType: 'null' }, t);
        }
        if (t.value === 'fn') return this.parseFunctionParts('FunctionExpr');
      }
      if (t.type === 'ident') {
        this.advance();
        return this.finishNode({ type: 'Identifier', name: t.value }, t);
      }
      if (this.match('punct', '(')) {
        const inner = this.parseExpression();
        this.consume('punct', ')', '期望 ")" 结束括号表达式');
        return inner;
      }
      if (this.match('punct', '[')) {
        const elements = [];
        if (!this.check('punct', ']')) {
          while (true) {
            elements.push(this.parseExpression());
            if (this.match('punct', ',')) {
              if (this.check('punct', ']')) break;
              continue;
            }
            break;
          }
        }
        this.consume('punct', ']', '期望 "]" 结束数组字面量');
        return this.finishNode({ type: 'ArrayExpr', elements }, t);
      }
      if (this.match('punct', '{')) {
        const properties = [];
        if (!this.check('punct', '}')) {
          while (true) {
            const keyTok = this.peek();
            if (keyTok.type !== 'ident' && keyTok.type !== 'string' && keyTok.type !== 'keyword') {
              this.errorAt(keyTok, '对象属性名期望标识符或字符串，实际得到 ' + describeToken(keyTok));
            }
            this.advance();
            this.consume('punct', ':', '对象属性名后期望 ":"');
            const value = this.parseExpression();
            properties.push({ key: String(keyTok.value), keyToken: keyTok, value });
            if (this.match('punct', ',')) {
              if (this.check('punct', '}')) break;
              continue;
            }
            break;
          }
        }
        this.consume('punct', '}', '期望 "}" 结束对象字面量');
        return this.finishNode({ type: 'ObjectExpr', properties }, t);
      }
      this.errorAt(t, '意外的标记 ' + describeToken(t) + '，期望表达式');
    }
  }

  function parse(source) {
    const tokens = lex(source);
    const parser = new Parser(tokens);
    const ast = parser.parseProgram();
    return { ast, tokens };
  }

  const AST_CHILD_FIELDS = {
    Program: ['body'],
    BlockStmt: ['body'],
    VarDecl: ['init'],
    FunctionDecl: ['body'],
    FunctionExpr: ['body'],
    IfStmt: ['test', 'consequent', 'alternate'],
    WhileStmt: ['test', 'body'],
    ForStmt: ['init', 'test', 'update', 'body'],
    ReturnStmt: ['argument'],
    ExprStmt: ['expression'],
    BinaryExpr: ['left', 'right'],
    UnaryExpr: ['argument'],
    AssignmentExpr: ['target', 'value'],
    CallExpr: ['callee', 'args'],
    MemberExpr: ['object'],
    IndexExpr: ['object', 'index'],
    ArrayExpr: ['elements'],
    ObjectExpr: ['properties']
  };

  function countAstNodes(node) {
    if (!node || typeof node !== 'object') return 0;
    let count = 1;
    if (node.type === 'ObjectExpr') {
      for (const p of node.properties) count += countAstNodes(p.value);
      return count;
    }
    if (node.type === 'CallExpr') {
      count += countAstNodes(node.callee);
      for (const a of node.args) count += countAstNodes(a);
      return count;
    }
    const fields = AST_CHILD_FIELDS[node.type] || [];
    for (const f of fields) {
      const child = node[f];
      if (Array.isArray(child)) {
        for (const c of child) count += countAstNodes(c);
      } else if (child && typeof child === 'object') {
        count += countAstNodes(child);
      }
    }
    return count;
  }

  function countFunctions(ast) {
    let n = 0;
    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'FunctionDecl' || node.type === 'FunctionExpr') n += 1;
      if (node.type === 'ObjectExpr') {
        for (const p of node.properties) walk(p.value);
        return;
      }
      if (node.type === 'CallExpr') {
        walk(node.callee);
        for (const a of node.args) walk(a);
        return;
      }
      const fields = AST_CHILD_FIELDS[node.type] || [];
      for (const f of fields) {
        const child = node[f];
        if (Array.isArray(child)) for (const c of child) walk(c);
        else walk(child);
      }
    }
    walk(ast);
    return n;
  }

  /* ======================================================================
   * ③ Compiler — AST → 带行号映射的线性字节码
   * ==================================================================== */
  const OPCODES = [
    'LOAD_CONST', 'LOAD_VAR', 'STORE_VAR', 'DEFINE_VAR',
    'MAKE_FUNCTION', 'CALL', 'RETURN', 'HALT', 'POP',
    'ENTER_SCOPE', 'EXIT_SCOPE',
    'BUILD_ARRAY', 'BUILD_OBJECT',
    'GET_PROP', 'SET_PROP', 'GET_INDEX', 'SET_INDEX',
    'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'NEG', 'POS', 'NOT',
    'EQ', 'NEQ', 'LT', 'LTE', 'GT', 'GTE',
    'JUMP', 'JUMP_IF_FALSE', 'JUMP_IF_TRUE', 'JUMP_IF_FALSE_KEEP', 'JUMP_IF_TRUE_KEEP'
  ];

  const BINARY_OPCODE = {
    '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV', '%': 'MOD',
    '==': 'EQ', '!=': 'NEQ', '<': 'LT', '<=': 'LTE', '>': 'GT', '>=': 'GTE'
  };

  function padIp(n, width) {
    let s = String(n);
    while (s.length < (width || 4)) s = '0' + s;
    return s;
  }

  function computeLineEntries(code) {
    const entries = new Array(code.instructions.length);
    for (let i = 0; i < code.instructions.length; i++) {
      entries[i] = i === 0 || code.instructions[i].line !== code.instructions[i - 1].line;
    }
    code.lineEntries = entries;
    return entries;
  }

  class Compiler {
    constructor(ast) {
      this.ast = ast;
      this.codes = [];
      this.code = null;
      this.scopes = [];
      this.loopStack = [];
      this.functionDepth = 0;
    }

    fail(node, message) {
      const line = node && node.line != null ? node.line : 1;
      const col = node && node.col != null ? node.col : 1;
      throw new MiniScriptError(message, line, col, '编译');
    }

    createCode(name, params, id) {
      return {
        id,
        name,
        params: params ? params.slice() : [],
        instructions: [],
        constants: [],
        lineMap: [],
        functions: [],
        lineEntries: [],
        registry: null
      };
    }

    emit(op, arg, line, col) {
      const ip = this.code.instructions.length;
      const instr = { op, arg: arg === undefined ? null : arg, line, col };
      this.code.instructions.push(instr);
      this.code.lineMap.push({ ip, line, col });
      return ip;
    }

    addConstant(value) {
      const consts = this.code.constants;
      for (let i = 0; i < consts.length; i++) {
        if (consts[i] === value) return i;
      }
      consts.push(value);
      return consts.length - 1;
    }

    currentScopeDepth() {
      return this.scopes.length - 1;
    }

    declare(name, node) {
      const scope = this.scopes[this.scopes.length - 1];
      if (scope.has(name)) this.fail(node, '当前作用域已声明变量 "' + name + '"');
      scope.add(name);
    }

    compileProgram() {
      const root = this.createCode('<main>', [], 0);
      this.codes.push(root);
      this.code = root;
      this.scopes = [new Set()];
      this.loopStack = [];
      this.functionDepth = 0;
      for (const stmt of this.ast.body) this.compileStatement(stmt);
      const lastLine = this.ast.endLine || 1;
      const lastCol = this.ast.endCol || 1;
      this.emit('HALT', null, lastLine, lastCol);
      root.registry = this.codes;
      for (const c of this.codes) {
        c.registry = this.codes;
        computeLineEntries(c);
      }
      return root;
    }

    compileFunctionNode(node, displayName) {
      const name = displayName || node.name || '<匿名函数@L' + node.line + '>';
      const fnCode = this.createCode(name, node.params, this.codes.length);
      this.codes.push(fnCode);

      const outer = {
        code: this.code,
        scopes: this.scopes,
        loopStack: this.loopStack,
        functionDepth: this.functionDepth
      };
      this.code = fnCode;
      this.scopes = [new Set()];
      this.loopStack = [];
      this.functionDepth += 1;

      for (const p of node.params) {
        if (this.scopes[0].has(p)) this.fail(node, '函数参数名 "' + p + '" 重复');
        this.scopes[0].add(p);
      }
      for (const stmt of node.body.body) this.compileStatement(stmt);
      const last = fnCode.instructions[fnCode.instructions.length - 1];
      if (!last || last.op !== 'RETURN') {
        this.emit('LOAD_CONST', this.addConstant(null), node.body.endLine, node.body.endCol);
        this.emit('RETURN', null, node.body.endLine, node.body.endCol);
      }

      this.code = outer.code;
      this.scopes = outer.scopes;
      this.loopStack = outer.loopStack;
      this.functionDepth = outer.functionDepth;
      return fnCode;
    }

    compileStatement(node) {
      switch (node.type) {
        case 'VarDecl': return this.compileVarDecl(node);
        case 'FunctionDecl': return this.compileFunctionDecl(node);
        case 'BlockStmt': return this.compileBlock(node);
        case 'IfStmt': return this.compileIf(node);
        case 'WhileStmt': return this.compileWhile(node);
        case 'ForStmt': return this.compileFor(node);
        case 'ReturnStmt': return this.compileReturn(node);
        case 'BreakStmt': return this.compileLoopJump(node, 'break');
        case 'ContinueStmt': return this.compileLoopJump(node, 'continue');
        case 'ExprStmt':
          this.compileExpr(node.expression);
          this.emit('POP', null, node.line, node.col);
          return;
        default:
          this.fail(node, '不支持的语句类型 ' + node.type);
      }
    }

    compileVarDecl(node) {
      this.declare(node.name, node.nameToken || node);
      if (node.init) this.compileExpr(node.init);
      else this.emit('LOAD_CONST', this.addConstant(null), node.line, node.col);
      this.emit('DEFINE_VAR', node.name, node.line, node.col);
    }

    compileFunctionDecl(node) {
      this.declare(node.name, node.nameToken || node);
      const fnCode = this.compileFunctionNode(node, node.name);
      this.code.functions.push(fnCode.id);
      this.emit('MAKE_FUNCTION', fnCode.id, node.line, node.col);
      this.emit('DEFINE_VAR', node.name, node.line, node.col);
    }

    compileBlock(node) {
      this.emit('ENTER_SCOPE', null, node.line, node.col);
      this.scopes.push(new Set());
      for (const stmt of node.body) this.compileStatement(stmt);
      const endLoc = this.code.instructions[this.code.instructions.length - 1] || node;
      this.emit('EXIT_SCOPE', null, endLoc.line, endLoc.col);
      this.scopes.pop();
    }

    compileIf(node) {
      this.compileExpr(node.test);
      const falseJump = this.emit('JUMP_IF_FALSE', null, node.line, node.col);
      this.compileStatement(node.consequent);
      if (node.alternate) {
        const endJump = this.emit('JUMP', null, node.line, node.col);
        this.code.instructions[falseJump].arg = this.code.instructions.length;
        this.compileStatement(node.alternate);
        this.code.instructions[endJump].arg = this.code.instructions.length;
      } else {
        this.code.instructions[falseJump].arg = this.code.instructions.length;
      }
    }

    emitScopeExits(targetDepth, node) {
      let depth = this.currentScopeDepth();
      while (depth > targetDepth) {
        this.emit('EXIT_SCOPE', null, node.line, node.col);
        depth -= 1;
      }
    }

    compileWhile(node) {
      const start = this.code.instructions.length;
      this.compileExpr(node.test);
      const falseJump = this.emit('JUMP_IF_FALSE', null, node.line, node.col);
      const loop = { scopeDepth: this.currentScopeDepth(), breakJumps: [], continueJumps: [] };
      this.loopStack.push(loop);
      this.compileStatement(node.body);
      this.loopStack.pop();
      this.emit('JUMP', start, node.line, node.col);
      const end = this.code.instructions.length;
      this.code.instructions[falseJump].arg = end;
      for (const j of loop.breakJumps) this.code.instructions[j].arg = end;
      for (const j of loop.continueJumps) this.code.instructions[j].arg = start;
    }

    compileFor(node) {
      this.emit('ENTER_SCOPE', null, node.line, node.col);
      this.scopes.push(new Set());
      if (node.init) {
        if (node.init.type === 'VarDecl') this.compileVarDecl(node.init);
        else {
          this.compileExpr(node.init);
          this.emit('POP', null, node.init.line, node.init.col);
        }
      }
      const start = this.code.instructions.length;
      let falseJump = null;
      if (node.test) {
        this.compileExpr(node.test);
        falseJump = this.emit('JUMP_IF_FALSE', null, node.test.line, node.test.col);
      }
      const loop = { scopeDepth: this.currentScopeDepth(), breakJumps: [], continueJumps: [] };
      this.loopStack.push(loop);
      this.compileStatement(node.body);
      this.loopStack.pop();

      const continueTarget = this.code.instructions.length;
      for (const j of loop.continueJumps) this.code.instructions[j].arg = continueTarget;
      if (node.update) {
        this.compileExpr(node.update);
        this.emit('POP', null, node.update.line, node.update.col);
      }
      this.emit('JUMP', start, node.line, node.col);
      const end = this.code.instructions.length;
      if (falseJump != null) this.code.instructions[falseJump].arg = end;
      for (const j of loop.breakJumps) this.code.instructions[j].arg = end;
      const locNode = node.body || node;
      const locInstr = this.code.instructions[this.code.instructions.length - 1] || locNode;
      this.emit('EXIT_SCOPE', null, locInstr.line, locInstr.col);
      this.scopes.pop();
    }

    compileReturn(node) {
      if (this.functionDepth === 0) this.fail(node, '"return" 只能出现在函数内部');
      if (node.argument) this.compileExpr(node.argument);
      else this.emit('LOAD_CONST', this.addConstant(null), node.line, node.col);
      this.emit('RETURN', null, node.line, node.col);
    }

    compileLoopJump(node, word) {
      if (!this.loopStack.length) this.fail(node, '"' + word + '" 只能出现在循环内部');
      const loop = this.loopStack[this.loopStack.length - 1];
      this.emitScopeExits(loop.scopeDepth, node);
      const jump = this.emit('JUMP', null, node.line, node.col);
      if (word === 'break') loop.breakJumps.push(jump);
      else loop.continueJumps.push(jump);
    }

    compileExpr(node) {
      switch (node.type) {
        case 'Literal': {
          const idx = this.addConstant(node.value);
          this.emit('LOAD_CONST', idx, node.line, node.col);
          return;
        }
        case 'Identifier':
          this.emit('LOAD_VAR', node.name, node.line, node.col);
          return;
        case 'FunctionExpr': {
          const fnCode = this.compileFunctionNode(node, node.name || null);
          this.code.functions.push(fnCode.id);
          this.emit('MAKE_FUNCTION', fnCode.id, node.line, node.col);
          return;
        }
        case 'ArrayExpr':
          for (const el of node.elements) this.compileExpr(el);
          this.emit('BUILD_ARRAY', node.elements.length, node.line, node.col);
          return;
        case 'ObjectExpr':
          for (const prop of node.properties) this.compileExpr(prop.value);
          this.emit('BUILD_OBJECT', node.properties.map(p => p.key), node.line, node.col);
          return;
        case 'UnaryExpr':
          this.compileExpr(node.argument);
          if (node.operator === '!') this.emit('NOT', null, node.line, node.col);
          else if (node.operator === '-') this.emit('NEG', null, node.line, node.col);
          else this.emit('POS', null, node.line, node.col);
          return;
        case 'BinaryExpr': {
          if (node.operator === '&&') {
            this.compileExpr(node.left);
            const jump = this.emit('JUMP_IF_FALSE_KEEP', null, node.line, node.col);
            this.compileExpr(node.right);
            this.code.instructions[jump].arg = this.code.instructions.length;
            return;
          }
          if (node.operator === '||') {
            this.compileExpr(node.left);
            const jump = this.emit('JUMP_IF_TRUE_KEEP', null, node.line, node.col);
            this.compileExpr(node.right);
            this.code.instructions[jump].arg = this.code.instructions.length;
            return;
          }
          this.compileExpr(node.left);
          this.compileExpr(node.right);
          const op = BINARY_OPCODE[node.operator];
          if (!op) this.fail(node, '不支持的运算符 "' + node.operator + '"');
          this.emit(op, null, node.line, node.col);
          return;
        }
        case 'AssignmentExpr': {
          const target = node.target;
          if (target.type === 'Identifier') {
            this.compileExpr(node.value);
            this.emit('STORE_VAR', target.name, node.line, node.col);
            return;
          }
          if (target.type === 'MemberExpr') {
            this.compileExpr(target.object);
            this.compileExpr(node.value);
            this.emit('SET_PROP', target.property, node.line, node.col);
            return;
          }
          if (target.type === 'IndexExpr') {
            this.compileExpr(target.object);
            this.compileExpr(target.index);
            this.compileExpr(node.value);
            this.emit('SET_INDEX', null, node.line, node.col);
            return;
          }
          this.fail(node, '赋值目标无效');
          return;
        }
        case 'MemberExpr':
          this.compileExpr(node.object);
          this.emit('GET_PROP', node.property, node.line, node.col);
          return;
        case 'IndexExpr':
          this.compileExpr(node.object);
          this.compileExpr(node.index);
          this.emit('GET_INDEX', null, node.line, node.col);
          return;
        case 'CallExpr':
          this.compileExpr(node.callee);
          for (const arg of node.args) this.compileExpr(arg);
          this.emit('CALL', node.args.length, node.line, node.col);
          return;
        default:
          this.fail(node, '不支持的表达式类型 ' + node.type);
      }
    }
  }

  function compile(source) {
    const parsed = parse(source);
    const compiler = new Compiler(parsed.ast);
    const code = compiler.compileProgram();
    return {
      ast: parsed.ast,
      tokens: parsed.tokens,
      code,
      codes: code.registry
    };
  }

  function formatConstant(value) {
    if (typeof value === 'string') return JSON.stringify(value);
    if (value === null) return 'null';
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    return String(value);
  }

  function formatInstruction(code, ip, codes) {
    const ins = code.instructions[ip];
    let argText = '';
    const a = ins.arg;
    switch (ins.op) {
      case 'LOAD_CONST':
        argText = '#' + a + ' ' + formatConstant(code.constants[a]);
        break;
      case 'LOAD_VAR':
      case 'STORE_VAR':
      case 'DEFINE_VAR':
      case 'GET_PROP':
      case 'SET_PROP':
        argText = String(a);
        break;
      case 'JUMP':
      case 'JUMP_IF_FALSE':
      case 'JUMP_IF_TRUE':
      case 'JUMP_IF_FALSE_KEEP':
      case 'JUMP_IF_TRUE_KEEP':
        argText = '→ ' + padIp(a);
        break;
      case 'CALL':
      case 'BUILD_ARRAY':
      case 'POP':
        argText = String(a);
        break;
      case 'MAKE_FUNCTION': {
        const target = codes && codes[a];
        argText = 'fn#' + a + (target ? ' ' + target.name : '');
        break;
      }
      case 'BUILD_OBJECT':
        argText = '{' + a.join(', ') + '}';
        break;
      default:
        argText = a == null ? '' : String(a);
    }
    return { ip, op: ins.op, argText, arg: a, line: ins.line, col: ins.col };
  }

  function disassemble(code, codes) {
    const out = [];
    for (let i = 0; i < code.instructions.length; i++) out.push(formatInstruction(code, i, codes || code.registry));
    return out;
  }

  /* ======================================================================
   * ④ 栈式环境帧字节码虚拟机 + 标准库 + Turtle 场景记录器
   * ==================================================================== */
  class Env {
    constructor(parent, kind, label) {
      this.parent = parent || null;
      this.kind = kind || 'block';
      this.label = label || kind || 'scope';
      this.vars = new Map();
    }
  }

  function isTruthy(value) {
    if (value === null || value === undefined || value === false) return false;
    if (typeof value === 'number') return value !== 0 && !Number.isNaN(value);
    if (typeof value === 'string') return value.length > 0;
    return true;
  }

  function typeName(value) {
    if (value === null || value === undefined) return 'null';
    if (typeof value === 'number') return Number.isInteger(value) ? '整数' : '浮点';
    if (typeof value === 'boolean') return '布尔';
    if (typeof value === 'string') return '字符串';
    if (Array.isArray(value)) return '数组';
    if (typeof value === 'object' && value.__msType) {
      if (value.__msType === 'function') return '函数';
      if (value.__msType === 'builtin' || value.__msType === 'bound') return '内建';
    }
    if (typeof value === 'object') return '对象';
    return typeof value;
  }

  function formatNumber(value) {
    if (Number.isNaN(value)) return 'NaN';
    if (value === Infinity) return 'Infinity';
    if (value === -Infinity) return '-Infinity';
    if (Object.is(value, -0)) return '0';
    if (Number.isInteger(value)) return String(value);
    return String(parseFloat(value.toPrecision(12)));
  }

  function formatValue(value, options) {
    const opts = options || {};
    const inspect = !!opts.inspect;
    const seen = new Set();
    function fmt(val, nested) {
      if (val === null || val === undefined) return 'null';
      if (typeof val === 'number') return formatNumber(val);
      if (typeof val === 'boolean') return val ? 'true' : 'false';
      if (typeof val === 'string') return (nested || inspect) ? JSON.stringify(val) : val;
      if (Array.isArray(val)) {
        if (seen.has(val)) return '[…]';
        seen.add(val);
        const parts = val.map((item) => fmt(item, true));
        seen.delete(val);
        return '[' + parts.join(', ') + ']';
      }
      if (val && typeof val === 'object' && val.__msType) {
        if (val.__msType === 'function') return '<fn ' + val.name + '>';
        if (val.__msType === 'builtin') return '<builtin ' + val.name + '>';
        if (val.__msType === 'bound') return '<array.' + val.method + '>';
      }
      if (typeof val === 'object') {
        if (seen.has(val)) return '{…}';
        seen.add(val);
        const keys = Object.keys(val);
        const parts = keys.map((k) => {
          const keyText = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
          return keyText + ': ' + fmt(val[k], true);
        });
        seen.delete(val);
        return '{' + parts.join(', ') + '}';
      }
      return String(val);
    }
    let text = fmt(value, false);
    const maxLength = opts.maxLength == null ? 180 : opts.maxLength;
    if (maxLength > 0 && text.length > maxLength) text = text.slice(0, maxLength - 1) + '…';
    return text;
  }

  function rawString(value) {
    return typeof value === 'string' ? value : formatValue(value, { inspect: false });
  }

  class Scene {
    constructor(width, height) {
      this.width = width || 800;
      this.height = height || 600;
      this.generation = 0;
      this.revision = 0;
      this.ops = [];
      this.turtle = { x: 400, y: 300, angle: 0, color: '#5eead4', width: 2 };
    }

    resetTurtle() {
      this.turtle = {
        x: this.width / 2,
        y: this.height / 2,
        angle: 0,
        color: '#5eead4',
        width: 2
      };
    }

    clear() {
      this.ops = [];
      this.resetTurtle();
      this.generation += 1;
      this.revision += 1;
    }

    addOp(op) {
      const item = Object.assign({
        color: this.turtle.color,
        width: this.turtle.width
      }, op);
      this.ops.push(item);
      this.revision += 1;
      return item;
    }

    move(x, y) {
      this.turtle.x = x;
      this.turtle.y = y;
      this.revision += 1;
    }

    turn(deg) {
      this.turtle.angle = this.turtle.angle + deg;
      this.revision += 1;
    }

    forward(dist) {
      const rad = this.turtle.angle * Math.PI / 180;
      const nx = this.turtle.x + Math.sin(rad) * dist;
      const ny = this.turtle.y - Math.cos(rad) * dist;
      this.addOp({ type: 'line', x1: this.turtle.x, y1: this.turtle.y, x2: nx, y2: ny });
      this.turtle.x = nx;
      this.turtle.y = ny;
      return { x: nx, y: ny };
    }

    back(dist) {
      const rad = this.turtle.angle * Math.PI / 180;
      this.turtle.x = this.turtle.x - Math.sin(rad) * dist;
      this.turtle.y = this.turtle.y + Math.cos(rad) * dist;
      this.revision += 1;
    }

    line(x1, y1, x2, y2) {
      this.addOp({ type: 'line', x1, y1, x2, y2 });
    }

    circle(x, y, r, fill) {
      this.addOp({ type: 'circle', x, y, r, fill: !!fill });
    }

    rect(x, y, w, h, fill) {
      this.addOp({ type: 'rect', x, y, w, h, fill: !!fill });
    }

    text(x, y, msg) {
      this.addOp({ type: 'text', x, y, text: msg });
    }
  }

  function builtinNumber(vm, fnName, value, pos) {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      vm.runtimeError('函数 "' + fnName + '" 的第 ' + pos + ' 个参数必须是数字');
    }
    return value;
  }

  const BUILTIN_DEFS = {
    print: {
      fn(vm, args) {
        vm.write('log', args.map((v) => formatValue(v, { inspect: false })).join(' '));
        return null;
      }
    },
    sin: { fn(vm, args) { return Math.sin(builtinNumber(vm, 'sin', args[0], 1)); } },
    cos: { fn(vm, args) { return Math.cos(builtinNumber(vm, 'cos', args[0], 1)); } },
    sqrt: {
      fn(vm, args) {
        const x = builtinNumber(vm, 'sqrt', args[0], 1);
        if (x < 0) vm.runtimeError('函数 "sqrt" 的参数不能为负数');
        return Math.sqrt(x);
      }
    },
    floor: { fn(vm, args) { return Math.floor(builtinNumber(vm, 'floor', args[0], 1)); } },
    abs: { fn(vm, args) { return Math.abs(builtinNumber(vm, 'abs', args[0], 1)); } },
    random: { fn(vm) { return vm.rng(); } },
    clear: { fn(vm) { vm.scene.clear(); return null; } },
    color: {
      fn(vm, args) {
        if (typeof args[0] !== 'string' || !args[0].trim()) {
          vm.runtimeError('函数 "color" 需要颜色字符串，例如 "#5eead4"');
        }
        vm.scene.turtle.color = args[0];
        vm.scene.revision += 1;
        return null;
      }
    },
    width: {
      fn(vm, args) {
        const w = builtinNumber(vm, 'width', args[0], 1);
        if (w <= 0) vm.runtimeError('函数 "width" 的线宽必须大于 0');
        vm.scene.turtle.width = w;
        vm.scene.revision += 1;
        return null;
      }
    },
    move: {
      fn(vm, args) {
        const x = builtinNumber(vm, 'move', args[0], 1);
        const y = builtinNumber(vm, 'move', args[1], 2);
        vm.scene.move(x, y);
        return null;
      }
    },
    turn: {
      fn(vm, args) {
        const deg = builtinNumber(vm, 'turn', args[0], 1);
        vm.scene.turn(deg);
        return null;
      }
    },
    forward: {
      fn(vm, args) {
        const d = builtinNumber(vm, 'forward', args[0], 1);
        vm.scene.forward(d);
        return null;
      }
    },
    back: {
      fn(vm, args) {
        const d = builtinNumber(vm, 'back', args[0], 1);
        vm.scene.back(d);
        return null;
      }
    },
    line: {
      fn(vm, args) {
        vm.scene.line(
          builtinNumber(vm, 'line', args[0], 1),
          builtinNumber(vm, 'line', args[1], 2),
          builtinNumber(vm, 'line', args[2], 3),
          builtinNumber(vm, 'line', args[3], 4)
        );
        return null;
      }
    },
    circle: {
      fn(vm, args) {
        const x = builtinNumber(vm, 'circle', args[0], 1);
        const y = builtinNumber(vm, 'circle', args[1], 2);
        const r = builtinNumber(vm, 'circle', args[2], 3);
        if (r < 0) vm.runtimeError('函数 "circle" 的半径不能为负数');
        vm.scene.circle(x, y, r, isTruthy(args[3]));
        return null;
      }
    },
    rect: {
      fn(vm, args) {
        const x = builtinNumber(vm, 'rect', args[0], 1);
        const y = builtinNumber(vm, 'rect', args[1], 2);
        const w = builtinNumber(vm, 'rect', args[2], 3);
        const h = builtinNumber(vm, 'rect', args[3], 4);
        vm.scene.rect(x, y, w, h, isTruthy(args[4]));
        return null;
      }
    },
    text: {
      fn(vm, args) {
        const x = builtinNumber(vm, 'text', args[0], 1);
        const y = builtinNumber(vm, 'text', args[1], 2);
        vm.scene.text(x, y, rawString(args[2]));
        return null;
      }
    }
  };

  const BUILTIN_NAMES = Object.keys(BUILTIN_DEFS);

  function createBuiltins() {
    const map = new Map();
    for (const name of BUILTIN_NAMES) {
      map.set(name, { __msType: 'builtin', name, def: BUILTIN_DEFS[name] });
    }
    return map;
  }

  function lookupEnv(env, name) {
    let cur = env;
    while (cur) {
      if (cur.vars.has(name)) return { env: cur, value: cur.vars.get(name) };
      cur = cur.parent;
    }
    return null;
  }

  class VM {
    constructor(root, options) {
      if (!root || !Array.isArray(root.instructions)) throw new Error('VM 需要一个已编译的代码对象');
      const opts = options || {};
      this.root = root;
      this.codes = root.registry || [root];
      this.maxSteps = opts.maxSteps || 300000;
      this.maxFrames = opts.maxFrames || 160;
      this.rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
      this.scene = new Scene(opts.sceneWidth || 800, opts.sceneHeight || 600);
      this.output = [];
      this.builtins = createBuiltins(this);
      this.globalEnv = new Env(null, 'global', 'global');
      this.frames = [];
      this.frameCounter = 1;
      this.steps = 0;
      this.halted = false;
      this.finished = false;
      this.failed = false;
      this.error = null;
      this.result = null;
      this.finishReason = null;
      this._current = { line: 1, col: 1 };
      this._lastError = null;
      const firstLine = root.instructions.length ? root.instructions[0].line : 1;
      this.lastLocation = { line: firstLine, col: 1, ip: 0, codeName: '<main>', codeId: root.id || 0 };
      this.frames.push({
        id: this.frameCounter++,
        code: root,
        ip: 0,
        stack: [],
        env: this.globalEnv,
        scopeRoot: this.globalEnv,
        closureEnv: null,
        name: '<main>',
        args: [],
        argNames: [],
        lastLine: firstLine,
        lastCol: 1
      });
      this.startedAt = Date.now();
      this.finishedAt = null;
    }

    write(kind, text) {
      this.output.push({ kind, text, index: this.output.length });
      if (this.output.length > 4000) this.output.splice(0, this.output.length - 4000);
    }

    runtimeError(message, line, col) {
      throw new MiniScriptError(
        message,
        line == null ? this._current.line : line,
        col == null ? this._current.col : col,
        '运行时'
      );
    }

    pushFunctionFrame(fnValue, args, callInstr) {
      if (this.frames.length >= this.maxFrames) {
        this.runtimeError('调用栈溢出：递归深度超过 ' + this.maxFrames + ' 层');
      }
      const code = fnValue.code;
      const scopeRoot = new Env(fnValue.closureEnv, 'function', fnValue.name);
      const argNames = code.params.slice();
      const actualArgs = [];
      for (let i = 0; i < argNames.length; i++) {
        const v = i < args.length ? args[i] : null;
        actualArgs.push(v);
        scopeRoot.vars.set(argNames[i], v);
      }
      const firstLine = code.instructions.length ? code.instructions[0].line : callInstr.line;
      this.frames.push({
        id: this.frameCounter++,
        code,
        ip: 0,
        stack: [],
        env: scopeRoot,
        scopeRoot,
        closureEnv: fnValue.closureEnv,
        name: code.name,
        args: actualArgs,
        argNames,
        lastLine: firstLine,
        lastCol: 1
      });
    }

    callValue(callee, args, frame) {
      if (!callee || typeof callee !== 'object' || !callee.__msType) {
        this.runtimeError('值 ' + formatValue(callee, { inspect: true }) + ' 不是可调用的函数');
      }
      if (callee.__msType === 'function') {
        this.pushFunctionFrame(callee, args, this._current);
        return;
      }
      if (callee.__msType === 'builtin') {
        const result = callee.def.fn(this, args);
        frame.stack.push(result === undefined ? null : result);
        return;
      }
      if (callee.__msType === 'bound') {
        const target = callee.target;
        if (callee.method === 'push') {
          for (const item of args) target.push(item);
          frame.stack.push(target.length);
          return;
        }
        if (callee.method === 'pop') {
          frame.stack.push(target.length ? target.pop() : null);
          return;
        }
        this.runtimeError('不支持的内建方法 "' + callee.method + '"');
      }
      this.runtimeError('值 ' + formatValue(callee, { inspect: true }) + ' 不是可调用的函数');
    }

    getProp(obj, name) {
      if (obj === null || obj === undefined) this.runtimeError('无法读取 null 的属性 "' + name + '"');
      if (Array.isArray(obj)) {
        if (name === 'length') return obj.length;
        if (name === 'push' || name === 'pop') {
          return { __msType: 'bound', target: obj, method: name };
        }
        return null;
      }
      if (typeof obj === 'string') {
        if (name === 'length') return obj.length;
        return null;
      }
      if (typeof obj === 'object') {
        if (obj.__msType) return null;
        return Object.prototype.hasOwnProperty.call(obj, name) ? obj[name] : null;
      }
      this.runtimeError('类型 "' + typeName(obj) + '" 不支持属性访问');
    }

    setProp(obj, name, value) {
      if (obj === null || obj === undefined) this.runtimeError('无法给 null 设置属性 "' + name + '"');
      if (Array.isArray(obj)) this.runtimeError('不能给数组设置属性 "' + name + '"');
      if (typeof obj === 'string') this.runtimeError('不能给字符串设置属性 "' + name + '"');
      if (typeof obj === 'object') {
        if (obj.__msType) this.runtimeError('不能修改内建对象或函数的属性 "' + name + '"');
        obj[name] = value;
        return;
      }
      this.runtimeError('类型 "' + typeName(obj) + '" 不支持属性赋值');
    }

    getIndex(obj, index) {
      if (Array.isArray(obj)) {
        if (!Number.isInteger(index)) this.runtimeError('数组下标必须是整数，实际为 ' + formatValue(index, { inspect: true }));
        if (index < 0 || index >= obj.length) {
          this.runtimeError('数组下标 ' + index + ' 越界（有效范围 0..' + (obj.length - 1) + '）');
        }
        return obj[index];
      }
      if (typeof obj === 'string') {
        if (!Number.isInteger(index)) this.runtimeError('字符串下标必须是整数，实际为 ' + formatValue(index, { inspect: true }));
        if (index < 0 || index >= obj.length) {
          this.runtimeError('字符串下标 ' + index + ' 越界（长度 ' + obj.length + '）');
        }
        return obj[index];
      }
      if (obj === null || obj === undefined) this.runtimeError('无法对 null 进行下标访问');
      if (typeof obj === 'object' && !obj.__msType) {
        const key = rawString(index);
        return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : null;
      }
      this.runtimeError('类型 "' + typeName(obj) + '" 不支持下标访问');
    }

    setIndex(obj, index, value) {
      if (Array.isArray(obj)) {
        if (!Number.isInteger(index)) this.runtimeError('数组下标必须是整数，实际为 ' + formatValue(index, { inspect: true }));
        if (index < 0 || index > obj.length) {
          this.runtimeError('数组下标 ' + index + ' 越界（有效范围 0..' + obj.length + '）');
        }
        obj[index] = value;
        return;
      }
      if (obj === null || obj === undefined) this.runtimeError('无法对 null 进行下标赋值');
      if (typeof obj === 'string') this.runtimeError('字符串不支持下标赋值');
      if (typeof obj === 'object' && !obj.__msType) {
        obj[rawString(index)] = value;
        return;
      }
      this.runtimeError('类型 "' + typeName(obj) + '" 不支持下标赋值');
    }

    finish(value, instr, frame) {
      this.result = value === undefined ? null : value;
      this.halted = true;
      this.finished = true;
      this.finishedAt = Date.now();
      this.finishReason = instr && instr.op === 'RETURN' && frame && frame.name !== '<main>' ? 'return' : 'halt';
      this.lastLocation = {
        line: instr ? instr.line : 1,
        col: instr ? instr.col : 1,
        ip: Math.max(0, instr ? frame.ip - 1 : 0),
        codeName: frame ? frame.name : '<main>',
        codeId: frame ? frame.code.id : 0
      };
      this.frames = [];
    }

    fail(err) {
      let e = err;
      if (!(err instanceof MiniScriptError)) {
        e = new MiniScriptError(
          '内部错误：' + (err && err.message ? err.message : String(err)),
          this._current.line,
          this._current.col,
          '运行时'
        );
      } else if (e.phase !== '运行时') {
        e.phase = '运行时';
      }
      const stackTrace = [];
      for (let i = this.frames.length - 1; i >= 0; i--) {
        const f = this.frames[i];
        const isTop = i === this.frames.length - 1;
        stackTrace.push({
          name: f.name,
          line: isTop ? e.line : (f.lastLine || e.line),
          col: isTop ? e.col : (f.lastCol || e.col)
        });
      }
      this.error = {
        phase: e.phase,
        message: e.message,
        line: e.line,
        col: e.col,
        stackTrace
      };
      this._lastError = e;
      this.halted = true;
      this.finished = true;
      this.failed = true;
      this.finishedAt = Date.now();
    }

    step() {
      if (this.halted) return false;
      if (!this.frames.length) {
        this.halted = true;
        this.finished = true;
        return false;
      }
      const frame = this.frames[this.frames.length - 1];
      const instr = frame.code.instructions[frame.ip];
      if (!instr) {
        this._current = { line: frame.lastLine || 1, col: frame.lastCol || 1 };
        this.fail(new MiniScriptError('指令指针越界：IP=' + frame.ip, this._current.line, this._current.col, '运行时'));
        return false;
      }
      if (this.steps >= this.maxSteps) {
        this._current = { line: instr.line, col: instr.col };
        this.fail(new MiniScriptError(
          '执行步数超过上限 ' + this.maxSteps + '，已自动终止（可能存在死循环）',
          instr.line,
          instr.col,
          '运行时'
        ));
        return false;
      }
      this._current = { line: instr.line, col: instr.col };
      frame.lastLine = instr.line;
      frame.lastCol = instr.col;
      frame.ip += 1;
      this.steps += 1;
      try {
        this.exec(instr, frame);
      } catch (err) {
        this.fail(err);
        return false;
      }
      return !this.halted;
    }

    exec(instr, frame) {
      const op = instr.op;
      const arg = instr.arg;
      const stack = frame.stack;
      const code = frame.code;
      switch (op) {
        case 'LOAD_CONST':
          stack.push(code.constants[arg]);
          return;
        case 'LOAD_VAR': {
          const found = lookupEnv(frame.env, arg);
          if (found) {
            stack.push(found.value);
            return;
          }
          if (this.builtins.has(arg)) {
            stack.push(this.builtins.get(arg));
            return;
          }
          this.runtimeError('变量 "' + arg + '" 未定义');
          return;
        }
        case 'STORE_VAR': {
          const found = lookupEnv(frame.env, arg);
          if (!found) this.runtimeError('不能给未定义的变量 "' + arg + '" 赋值');
          found.env.vars.set(arg, stack[stack.length - 1]);
          return;
        }
        case 'DEFINE_VAR': {
          const value = stack.pop();
          frame.env.vars.set(arg, value === undefined ? null : value);
          return;
        }
        case 'POP':
          stack.pop();
          return;
        case 'MAKE_FUNCTION': {
          const fnCode = this.codes[arg];
          if (!fnCode) this.runtimeError('无效的函数编号 fn#' + arg);
          stack.push({ __msType: 'function', name: fnCode.name, code: fnCode, closureEnv: frame.env });
          return;
        }
        case 'CALL': {
          const argc = arg;
          const args = argc > 0 ? stack.splice(stack.length - argc, argc) : [];
          const callee = stack.pop();
          this.callValue(callee, args, frame);
          return;
        }
        case 'RETURN': {
          const value = stack.length ? stack.pop() : null;
          const popped = this.frames.pop();
          if (!this.frames.length) {
            this.finish(value, instr, popped);
            return;
          }
          this.frames[this.frames.length - 1].stack.push(value);
          return;
        }
        case 'HALT':
          this.finish(null, instr, frame);
          return;
        case 'ENTER_SCOPE':
          frame.env = new Env(frame.env, 'block', 'scope');
          return;
        case 'EXIT_SCOPE':
          if (!frame.env || frame.env === frame.scopeRoot || !frame.env.parent) {
            this.runtimeError('作用域栈不一致');
          }
          frame.env = frame.env.parent;
          return;
        case 'BUILD_ARRAY': {
          const items = arg > 0 ? stack.splice(stack.length - arg, arg) : [];
          stack.push(items);
          return;
        }
        case 'BUILD_OBJECT': {
          const keys = arg;
          const n = keys.length;
          const values = n > 0 ? stack.splice(stack.length - n, n) : [];
          const obj = Object.create(null);
          for (let i = 0; i < n; i++) obj[keys[i]] = values[i];
          stack.push(obj);
          return;
        }
        case 'GET_PROP': {
          const obj = stack.pop();
          stack.push(this.getProp(obj, arg));
          return;
        }
        case 'SET_PROP': {
          const value = stack.pop();
          const obj = stack.pop();
          this.setProp(obj, arg, value);
          stack.push(value);
          return;
        }
        case 'GET_INDEX': {
          const index = stack.pop();
          const obj = stack.pop();
          stack.push(this.getIndex(obj, index));
          return;
        }
        case 'SET_INDEX': {
          const value = stack.pop();
          const index = stack.pop();
          const obj = stack.pop();
          this.setIndex(obj, index, value);
          stack.push(value);
          return;
        }
        case 'ADD': {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a === 'number' && typeof b === 'number') stack.push(a + b);
          else if (typeof a === 'string' || typeof b === 'string') stack.push(rawString(a) + rawString(b));
          else this.runtimeError('运算符 "+" 需要两个数字或至少一个字符串');
          return;
        }
        case 'SUB': case 'MUL': case 'DIV': case 'MOD': {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a !== 'number' || typeof b !== 'number') {
            const sym = op === 'SUB' ? '-' : op === 'MUL' ? '*' : op === 'DIV' ? '/' : '%';
            this.runtimeError('运算符 "' + sym + '" 需要两个数字');
          }
          if ((op === 'DIV' || op === 'MOD') && b === 0) {
            this.runtimeError(op === 'DIV' ? '除数不能为 0' : '取模运算的除数不能为 0');
          }
          if (op === 'SUB') stack.push(a - b);
          else if (op === 'MUL') stack.push(a * b);
          else if (op === 'DIV') stack.push(a / b);
          else stack.push(a % b);
          return;
        }
        case 'NEG': case 'POS': {
          const a = stack.pop();
          if (typeof a !== 'number') this.runtimeError('一元运算符 "' + (op === 'NEG' ? '-' : '+') + '" 需要数字');
          stack.push(op === 'NEG' ? -a : a);
          return;
        }
        case 'NOT':
          stack.push(!isTruthy(stack.pop()));
          return;
        case 'EQ': case 'NEQ': case 'LT': case 'LTE': case 'GT': case 'GTE': {
          const b = stack.pop();
          const a = stack.pop();
          if (op === 'EQ') { stack.push(a === b); return; }
          if (op === 'NEQ') { stack.push(a !== b); return; }
          const ok = (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string');
          if (!ok) {
            const sym = op === 'LT' ? '<' : op === 'LTE' ? '<=' : op === 'GT' ? '>' : '>=';
            this.runtimeError('运算符 "' + sym + '" 需要两个数字或两个字符串');
          }
          if (op === 'LT') stack.push(a < b);
          else if (op === 'LTE') stack.push(a <= b);
          else if (op === 'GT') stack.push(a > b);
          else stack.push(a >= b);
          return;
        }
        case 'JUMP':
          frame.ip = arg;
          return;
        case 'JUMP_IF_FALSE': {
          const cond = stack.pop();
          if (!isTruthy(cond)) frame.ip = arg;
          return;
        }
        case 'JUMP_IF_TRUE': {
          const cond = stack.pop();
          if (isTruthy(cond)) frame.ip = arg;
          return;
        }
        case 'JUMP_IF_FALSE_KEEP': {
          if (!isTruthy(stack[stack.length - 1])) frame.ip = arg;
          else stack.pop();
          return;
        }
        case 'JUMP_IF_TRUE_KEEP': {
          if (isTruthy(stack[stack.length - 1])) frame.ip = arg;
          else stack.pop();
          return;
        }
        default:
          this.runtimeError('未知操作码 ' + op);
      }
    }

    getLocation() {
      if (this.frames.length) {
        const f = this.frames[this.frames.length - 1];
        const idx = Math.min(f.ip, Math.max(0, f.code.instructions.length - 1));
        const ins = f.code.instructions[idx];
        return {
          line: ins ? ins.line : f.lastLine,
          col: ins ? ins.col : f.lastCol,
          ip: idx,
          codeName: f.name,
          frameDepth: this.frames.length
        };
      }
      return Object.assign({}, this.lastLocation);
    }
  }

  function createVM(code, options) {
    return new VM(code, options);
  }

  function runToCompletion(input, options) {
    let vm;
    if (typeof input === 'string') {
      const compiled = compile(input);
      vm = new VM(compiled.code, options);
    } else if (input instanceof VM) {
      vm = input;
    } else {
      vm = new VM(input, options);
    }
    while (vm.step()) { /* execute until halt, error, or step limit */ }
    return vm;
  }

  function collectBindingsInChain(start, stopAt, outMap, limit) {
    let env = start;
    let guard = 0;
    while (env && guard < (limit || 64)) {
      for (const [name, value] of env.vars.entries()) {
        if (!outMap.has(name)) {
          outMap.set(name, {
            name,
            value,
            envKind: env.kind,
            envLabel: env.label
          });
        }
      }
      if (env === stopAt) break;
      env = env.parent;
      guard += 1;
    }
  }

  function getFrameBindings(frame, vm) {
    if (!frame) return { locals: [], closure: [], global: [] };
    const localMap = new Map();
    if (frame.scopeRoot && frame.scopeRoot.kind !== 'global') {
      collectBindingsInChain(frame.env, frame.scopeRoot, localMap);
    }
    const localList = Array.from(localMap.values()).reverse();

    const closureMap = new Map();
    if (frame.scopeRoot && frame.scopeRoot.kind !== 'global') {
      let env = frame.scopeRoot.parent;
      let guard = 0;
      while (env && env.kind !== 'global' && guard < 64) {
        for (const [name, value] of env.vars.entries()) {
          if (!closureMap.has(name)) {
            closureMap.set(name, {
              name,
              value,
              envKind: env.kind,
              envLabel: env.label
            });
          }
        }
        env = env.parent;
        guard += 1;
      }
    }
    const closureList = Array.from(closureMap.values()).reverse();
    const globalList = [];
    if (vm && vm.globalEnv) {
      for (const [name, value] of vm.globalEnv.vars.entries()) {
        globalList.push({ name, value, envKind: 'global', envLabel: 'global' });
      }
    }
    return { locals: localList, closure: closureList, global: globalList };
  }

  const EXAMPLES = [
    {
      id: 'fractal',
      name: '分形树 × 螺旋',
      badge: '递归绘图',
      description: '递归分形树与彩色渐开螺旋，实时 Turtle 绘制',
      code: `// ① 递归分形树 × 彩色螺旋
clear();

// 星点背景：填充圆演示
for (let i = 0; i < 42; i = i + 1) {
  let sx = (i * 197 + 43) % 780 + 10;
  let sy = (i * 89 + 31) % 390 + 12;
  color("hsl(" + (190 + (i * 13) % 95) + ", 90%, 76%)");
  circle(sx, sy, 1.1 + (i % 4) * 0.55, true);
}

// 彩色渐开螺旋
move(126, 130);
for (let i = 0; i < 108; i = i + 1) {
  color("hsl(" + (168 + i * 2.35) + ", 94%, 66%)");
  width(2.6);
  forward(2 + i * 0.72);
  turn(29);
}

// 递归分形树：7 层，每层缩至 0.69，左右旋转 27°
let palette = [142, 154, 166, 178, 190, 202, 214];
move(400, 588);
turn(108); // 108 × 29° = 3132°，再转 108° 归零重新朝上

fn branch(len, depth) {
  if (depth <= 0) {
    return;
  }
  width(0.5 + depth * 0.62);
  color("hsl(" + palette[depth - 1] + ", 84%, " + (48 + (7 - depth) * 4) + "%)");
  forward(len);
  turn(-27);
  branch(len * 0.69, depth - 1);
  turn(54);
  branch(len * 0.69, depth - 1);
  turn(-27);
  back(len);
}

branch(150, 7);
color("#d8f7ff");
width(1);
text(26, 526, "RECURSIVE TREE  ·  DEPTH 7  ·  127 NODES");
print("分形树完成：深度", 7, "，节点", 127, "，彩色螺旋 108 段");`
    },
    {
      id: 'closure',
      name: '闭包 × 斐波那契',
      badge: '调用栈演示',
      description: '闭包捕获环境帧，对比递归与迭代斐波那契',
      code: `// ② 闭包装配计数器 × 递归斐波那契
fn makeCounter(start, label) {
  let count = start;
  let tags = [label];
  tags.push("counter");
  fn step(by) {
    count = count + by;
    return label + ":" + count;
  }
  return step;
}

let a = makeCounter(10, "A");
let b = makeCounter(100, "B");
print("闭包 A →", a(1), "|", a(5), "|", a(10));
print("闭包 B →", b(2), "|", b(8));
print("两个闭包持有各自独立的环境帧");

let calls = 0;
fn fib(n) {
  calls = calls + 1;
  if (n <= 1) {
    return n;
  }
  return fib(n - 1) + fib(n - 2);
}
let f10 = fib(10);
print("递归 fib(10) =", f10, "，调用次数 =", calls);

fn fibLoop(n) {
  if (n < 2) {
    return n;
  }
  let p = 0;
  let q = 1;
  for (let i = 2; i <= n; i = i + 1) {
    let next = p + q;
    p = q;
    q = next;
  }
  return q;
}
print("迭代 fib(10) =", fibLoop(10), "，递归与迭代结果一致");

let config = { name: "MiniScript", runtime: "bytecode", capture: true };
print("运行配置:", config);`
    },
    {
      id: 'quicksort',
      name: '快速排序 × 统计',
      badge: '数组与对象',
      description: '递归 QuickSort、数组成员操作与性能统计输出',
      code: `// ③ 数组快速排序 × 性能统计
let stats = { comparisons: 0, swaps: 0, calls: 0 };
let source = [64, 34, 25, 12, 22, 11, 90, 47, 8, 73, 5, 58, 31, 19, 42];

fn swap(arr, i, j) {
  let tmp = arr[i];
  arr[i] = arr[j];
  arr[j] = tmp;
  stats.swaps = stats.swaps + 1;
}

fn partition(arr, low, high) {
  let pivot = arr[high];
  let i = low - 1;
  for (let j = low; j < high; j = j + 1) {
    stats.comparisons = stats.comparisons + 1;
    if (arr[j] <= pivot) {
      i = i + 1;
      swap(arr, i, j);
    }
  }
  swap(arr, i + 1, high);
  return i + 1;
}

fn quickSort(arr, low, high) {
  stats.calls = stats.calls + 1;
  if (low >= high) {
    return;
  }
  let p = partition(arr, low, high);
  quickSort(arr, low, p - 1);
  quickSort(arr, p + 1, high);
}

let data = [];
for (let i = 0; i < source.length; i = i + 1) {
  data.push(source[i]);
}
quickSort(data, 0, data.length - 1);
print("原始数组:", source);
print("排序结果:", data);

fn isSorted(arr) {
  for (let i = 1; i < arr.length; i = i + 1) {
    if (arr[i - 1] > arr[i]) {
      return false;
    }
  }
  return true;
}
print("校验有序:", isSorted(data), "| 长度:", data.length);

// 120 个随机数的压力测试
let bench = [];
for (let i = 0; i < 120; i = i + 1) {
  bench.push(floor(random() * 10000));
}
stats.comparisons = 0;
stats.swaps = 0;
stats.calls = 0;
quickSort(bench, 0, bench.length - 1);
print("压力测试 120 项 → 有序:", isSorted(bench));
print("统计对象:", stats);
print("比较", stats.comparisons, "次 · 交换", stats.swaps, "次 · 递归", stats.calls, "次");`
    }
  ];

  const Core = {
    MiniScriptError,
    Lexer,
    Parser,
    KEYWORDS,
    lex,
    parse,
    describeToken,
    AST_CHILD_FIELDS,
    countAstNodes,
    countFunctions,
    OPCODES,
    Compiler,
    compile,
    formatConstant,
    formatInstruction,
    disassemble,
    padIp,
    Env,
    Scene,
    VM,
    BUILTIN_NAMES,
    createVM,
    runToCompletion,
    formatValue,
    formatNumber,
    typeName,
    isTruthy,
    getFrameBindings,
    EXAMPLES
  };

  global.MiniScriptCore = Core;
})(typeof globalThis !== 'undefined' ? globalThis : this);