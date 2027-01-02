/**
 * Arduino-subset compiler and cooperative VM.
 * Pure ES module. User code is never passed to eval() or Function().
 * delay() / delayMicroseconds() yield to the scheduler instead of blocking.
 */

const BUDGET_OPS = 2000;
const MAX_CALL_DEPTH = 64;

const TYPE_WORDS = new Set([
  'void', 'bool', 'boolean', 'char', 'byte', 'int', 'long', 'float', 'double',
  'unsigned', 'String', 'Servo',
]);

const KEYWORDS = new Set([
  ...TYPE_WORDS,
  'if', 'else', 'for', 'while', 'do', 'break', 'continue', 'return',
  'true', 'false', 'const', 'static', 'volatile',
]);

const ASSIGN_OPS = new Set([
  '=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=',
]);

const CONSTANTS = {
  HIGH: 1,
  LOW: 0,
  INPUT: 0,
  OUTPUT: 1,
  INPUT_PULLUP: 2,
  LED_BUILTIN: 13,
  PI: Math.PI,
  A0: 14,
  A1: 15,
  A2: 16,
  A3: 17,
  A4: 18,
  A5: 19,
};

class BreakSignal {
  constructor(line) { this.line = line; }
}
class ContinueSignal {
  constructor(line) { this.line = line; }
}
class ReturnSignal {
  constructor(value, line) {
    this.value = value;
    this.line = line;
  }
}

class RuntimeError extends Error {
  constructor(message, line) {
    super(message);
    this.name = 'RuntimeError';
    this.line = line ?? 1;
  }
}

function isDigit(ch) { return ch >= '0' && ch <= '9'; }
function isHex(ch) {
  return isDigit(ch) || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F');
}
function isIdentStart(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}
function isIdentPart(ch) { return isIdentStart(ch) || isDigit(ch); }

function unescapeChar(ch) {
  switch (ch) {
    case 'n': return '\n';
    case 't': return '\t';
    case 'r': return '\r';
    case '0': return '\0';
    case '\\': return '\\';
    case "'": return "'";
    case '"': return '"';
    default: return ch ?? '';
  }
}

function stripComments(source) {
  const src = String(source ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    const nx = src[i + 1];
    if (ch === '/' && nx === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && nx === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n';
        i += 1;
      }
      if (i < n) i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      out += ch;
      i += 1;
      while (i < n) {
        const c = src[i];
        out += c;
        if (c === '\\' && i + 1 < n) {
          out += src[i + 1];
          i += 2;
          continue;
        }
        i += 1;
        if (c === q) break;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function preprocess(source) {
  const cleaned = stripComments(source);
  const lines = cleaned.split('\n');
  const macros = new Map();
  const errors = [];
  const out = [];

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed.startsWith('#')) {
      out.push(raw);
      continue;
    }
    const directive = trimmed.slice(1).trim();
    if (directive.startsWith('include')) {
      out.push('');
      continue;
    }
    if (directive.startsWith('define')) {
      const rest = directive.slice(6).trim();
      const m = rest.match(/^([A-Za-z_]\w*)(?:\s+(.*))?$/);
      if (!m) {
        errors.push({ line: lineNo, message: '无效的 #define 指令' });
        out.push('');
        continue;
      }
      macros.set(m[1], { value: (m[2] ?? '').trim(), line: lineNo });
      out.push('');
      continue;
    }
    out.push('');
  }

  return { source: out.join('\n'), macros, errors };
}

function tokenizeRaw(source) {
  const tokens = [];
  const errors = [];
  const src = source;
  const n = src.length;
  let i = 0;
  let line = 1;

  while (i < n) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\f' || ch === '\v') {
      i += 1;
      continue;
    }
    if (ch === '\n') {
      line += 1;
      i += 1;
      continue;
    }

    if (ch === '"') {
      const startLine = line;
      i += 1;
      let s = '';
      let closed = false;
      while (i < n) {
        const c = src[i];
        if (c === '"') {
          i += 1;
          closed = true;
          break;
        }
        if (c === '\n') {
          errors.push({ line: startLine, message: '字符串未闭合' });
          break;
        }
        if (c === '\\') {
          i += 1;
          s += unescapeChar(src[i]);
          i += 1;
          continue;
        }
        s += c;
        i += 1;
      }
      if (!closed && i >= n) errors.push({ line: startLine, message: '字符串未闭合' });
      tokens.push({ type: 'STRING', value: s, line: startLine });
      continue;
    }

    if (ch === "'") {
      const startLine = line;
      i += 1;
      let code = 0;
      if (i < n && src[i] === '\\') {
        i += 1;
        code = unescapeChar(src[i] ?? '').charCodeAt(0) || 0;
        i += 1;
      } else if (i < n && src[i] !== "'") {
        code = src[i].charCodeAt(0);
        i += 1;
      }
      if (src[i] === "'") i += 1;
      else errors.push({ line: startLine, message: '字符字面量未闭合' });
      tokens.push({ type: 'CHAR', value: code & 0xff, line: startLine });
      continue;
    }

    if (isDigit(ch) || (ch === '.' && isDigit(src[i + 1]))) {
      const start = i;
      const startLine = line;
      let isFloat = false;
      if (ch === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
        i += 2;
        while (i < n && isHex(src[i])) i += 1;
        tokens.push({
          type: 'NUMBER',
          value: parseInt(src.slice(start, i), 16),
          intLike: true,
          line: startLine,
        });
        continue;
      }
      if (ch === '0' && (src[i + 1] === 'b' || src[i + 1] === 'B')) {
        i += 2;
        while (i < n && (src[i] === '0' || src[i] === '1')) i += 1;
        tokens.push({
          type: 'NUMBER',
          value: parseInt(src.slice(start + 2, i) || '0', 2),
          intLike: true,
          line: startLine,
        });
        continue;
      }
      while (i < n && isDigit(src[i])) i += 1;
      if (src[i] === '.') {
        isFloat = true;
        i += 1;
        while (i < n && isDigit(src[i])) i += 1;
      }
      if (src[i] === 'e' || src[i] === 'E') {
        isFloat = true;
        i += 1;
        if (src[i] === '+' || src[i] === '-') i += 1;
        while (i < n && isDigit(src[i])) i += 1;
      }
      if (/[fFlLuU]/.test(src[i] ?? '')) {
        const suf = src[i];
        i += 1;
        if ((suf === 'u' || suf === 'U') && /[lL]/.test(src[i] ?? '')) i += 1;
        if ((suf === 'l' || suf === 'L') && /[uU]/.test(src[i] ?? '')) i += 1;
      }
      const text = src.slice(start, i).replace(/[fFlLuU]+$/g, '');
      tokens.push({
        type: 'NUMBER',
        value: isFloat ? parseFloat(text) : parseInt(text, 10),
        intLike: !isFloat,
        line: startLine,
      });
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < n && isIdentPart(src[i])) i += 1;
      const ident = src.slice(start, i);
      tokens.push({
        type: KEYWORDS.has(ident) ? 'KEYWORD' : 'IDENT',
        value: ident,
        line,
      });
      continue;
    }

    const three = src.slice(i, i + 3);
    if (three === '<<=' || three === '>>=') {
      tokens.push({ type: 'OP', value: three, line });
      i += 3;
      continue;
    }
    const two = src.slice(i, i + 2);
    const twoOps = [
      '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '++', '--',
      '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
    ];
    if (twoOps.includes(two)) {
      tokens.push({ type: 'OP', value: two, line });
      i += 2;
      continue;
    }
    if ('+-*/%=<>!&|^~?:'.includes(ch)) {
      tokens.push({ type: 'OP', value: ch, line });
      i += 1;
      continue;
    }
    if ('()[]{},;.'.includes(ch)) {
      tokens.push({ type: 'PUNCT', value: ch, line });
      i += 1;
      continue;
    }

    errors.push({ line, message: `无法识别的字符 '${ch}'` });
    i += 1;
  }

  tokens.push({ type: 'EOF', value: '', line });
  return { tokens, errors };
}

function expandMacros(tokens, macros, errors) {
  if (!macros.size) return tokens;
  const out = [];
  const expanding = new Set();

  const expandIdent = (name, line, dest) => {
    if (!macros.has(name)) {
      dest.push({ type: KEYWORDS.has(name) ? 'KEYWORD' : 'IDENT', value: name, line });
      return;
    }
    if (expanding.has(name)) {
      errors.push({ line, message: `宏 ${name} 循环展开` });
      dest.push({ type: 'IDENT', value: name, line });
      return;
    }
    expanding.add(name);
    const body = macros.get(name).value;
    if (body) {
      const inner = tokenizeRaw(body);
      for (const t of inner.tokens) {
        if (t.type === 'EOF') continue;
        if (t.type === 'IDENT' || t.type === 'KEYWORD') expandIdent(t.value, line, dest);
        else dest.push({ ...t, line });
      }
    }
    expanding.delete(name);
  };

  for (const t of tokens) {
    if ((t.type === 'IDENT' || t.type === 'KEYWORD') && macros.has(t.value)) {
      expandIdent(t.value, t.line, out);
    } else {
      out.push(t);
    }
  }
  return out;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.i = 0;
    this.errors = [];
  }

  peek(k = 0) {
    return this.tokens[Math.min(this.i + k, this.tokens.length - 1)];
  }

  get line() {
    return this.peek().line;
  }

  at(type, value) {
    const t = this.peek();
    if (t.type !== type) return false;
    if (value !== undefined && t.value !== value) return false;
    return true;
  }

  eat(type, value) {
    if (!this.at(type, value)) return null;
    const t = this.peek();
    this.i += 1;
    return t;
  }

  expect(type, value, message) {
    const t = this.eat(type, value);
    if (t) return t;
    const got = this.peek();
    this.errors.push({
      line: got.line,
      message: message || `期望 ${value ?? type}，实际为 '${got.value || got.type}'`,
    });
    return { type, value, line: got.line, missing: true };
  }

  skipStorage() {
    while (this.at('KEYWORD', 'const') || this.at('KEYWORD', 'static') || this.at('KEYWORD', 'volatile')) {
      this.i += 1;
    }
  }

  isTypeStart() {
    this.skipStorage();
    const t = this.peek();
    if (t.type === 'KEYWORD' && TYPE_WORDS.has(t.value)) return true;
    if (t.type === 'IDENT' && t.value === 'Servo') return true;
    return false;
  }

  parseType() {
    this.skipStorage();
    let unsigned = false;
    if (this.eat('KEYWORD', 'unsigned')) unsigned = true;
    const t = this.peek();
    let name = unsigned ? 'int' : '';
    if ((t.type === 'KEYWORD' && TYPE_WORDS.has(t.value) && t.value !== 'unsigned') || (t.type === 'IDENT' && t.value === 'Servo')) {
      name = t.value;
      this.i += 1;
    } else if (!unsigned) {
      this.errors.push({ line: this.line, message: '缺少类型名' });
      name = 'int';
    }
    if (name === 'boolean') name = 'bool';
    if (unsigned) {
      if (name === 'long') name = 'ulong';
      else if (name === 'char') name = 'byte';
      else name = 'uint';
    }
    return name;
  }

  parseProgram() {
    const functions = [];
    const globals = [];
    while (this.peek().type !== 'EOF') {
      if (!this.isTypeStart()) {
        this.errors.push({ line: this.line, message: `意外的记号 '${this.peek().value}'` });
        this.i += 1;
        continue;
      }
      const typeLine = this.line;
      const type = this.parseType();
      if (!this.at('IDENT')) {
        this.errors.push({ line: this.line, message: '类型后缺少标识符' });
        this.i += 1;
        continue;
      }
      const nameTok = this.expect('IDENT');
      if (this.at('PUNCT', '(')) functions.push(this.parseFunction(type, nameTok, typeLine));
      else globals.push(...this.parseDeclarators(type, nameTok, true));
    }
    return { type: 'Program', functions, globals, line: 1 };
  }

  parseFunction(returnType, nameTok, line) {
    this.expect('PUNCT', '(', '函数声明缺少 (');
    const params = [];
    if (!this.at('PUNCT', ')')) {
      while (this.peek().type !== 'EOF') {
        const pType = this.parseType();
        const pName = this.expect('IDENT', undefined, '参数缺少名称');
        let array = false;
        if (this.eat('PUNCT', '[')) {
          this.expect('PUNCT', ']', '参数数组缺少 ]');
          array = true;
        }
        params.push({ type: pType, name: pName.value, array, line: pName.line });
        if (this.eat('PUNCT', ',')) continue;
        break;
      }
    }
    this.expect('PUNCT', ')', '函数声明缺少 )');
    const body = this.parseBlock();
    return { type: 'Function', name: nameTok.value, returnType, params, body, line };
  }

  parseDeclarators(type, firstNameTok, needSemi) {
    const decls = [];
    let nameTok = firstNameTok;
    while (true) {
      decls.push(this.parseOneDeclarator(type, nameTok));
      if (this.eat('PUNCT', ',')) {
        nameTok = this.expect('IDENT', undefined, '声明缺少标识符');
        continue;
      }
      break;
    }
    if (needSemi) this.expect('PUNCT', ';', '声明后缺少分号');
    return decls;
  }

  parseOneDeclarator(type, nameTok) {
    let arraySize = null;
    let isArray = false;
    if (this.eat('PUNCT', '[')) {
      isArray = true;
      if (!this.at('PUNCT', ']')) arraySize = this.parseExpression();
      this.expect('PUNCT', ']', '数组声明缺少 ]');
    }
    let init = null;
    if (this.eat('OP', '=')) init = this.parseInitializer();
    return {
      type: 'VarDecl',
      varType: type,
      name: nameTok.value,
      isArray,
      arraySize,
      init,
      line: nameTok.line,
    };
  }

  parseInitializer() {
    if (this.eat('PUNCT', '{')) {
      const items = [];
      if (!this.at('PUNCT', '}')) {
        while (this.peek().type !== 'EOF') {
          items.push(this.parseExpression());
          if (this.eat('PUNCT', ',')) {
            if (this.at('PUNCT', '}')) break;
            continue;
          }
          break;
        }
      }
      this.expect('PUNCT', '}', '初始化列表缺少 }');
      return { type: 'InitList', items, line: this.line };
    }
    return this.parseExpression();
  }

  parseBlock() {
    const line = this.line;
    this.expect('PUNCT', '{', '缺少 {');
    const body = [];
    while (this.peek().type !== 'EOF' && !this.at('PUNCT', '}')) {
      const before = this.i;
      const stmt = this.parseStatement();
      if (stmt) body.push(stmt);
      if (this.i === before) this.i += 1;
    }
    this.expect('PUNCT', '}', '缺少 }');
    return { type: 'Block', body, line };
  }

  parseStatement() {
    const t = this.peek();
    if (this.at('PUNCT', '{')) return this.parseBlock();
    if (this.at('PUNCT', ';')) {
      this.i += 1;
      return { type: 'Empty', line: t.line };
    }
    if (this.at('KEYWORD', 'if')) return this.parseIf();
    if (this.at('KEYWORD', 'for')) return this.parseFor();
    if (this.at('KEYWORD', 'while')) return this.parseWhile();
    if (this.at('KEYWORD', 'do')) return this.parseDo();
    if (this.at('KEYWORD', 'break')) {
      this.i += 1;
      this.expect('PUNCT', ';', 'break 后缺少分号');
      return { type: 'Break', line: t.line };
    }
    if (this.at('KEYWORD', 'continue')) {
      this.i += 1;
      this.expect('PUNCT', ';', 'continue 后缺少分号');
      return { type: 'Continue', line: t.line };
    }
    if (this.at('KEYWORD', 'return')) {
      this.i += 1;
      let arg = null;
      if (!this.at('PUNCT', ';')) arg = this.parseExpression();
      this.expect('PUNCT', ';', 'return 后缺少分号');
      return { type: 'Return', arg, line: t.line };
    }
    if (this.isTypeStart()) {
      const type = this.parseType();
      const nameTok = this.expect('IDENT', undefined, '声明缺少标识符');
      const decls = this.parseDeclarators(type, nameTok, true);
      return { type: 'DeclStmt', decls, line: t.line };
    }
    const expr = this.parseExpression();
    if (!this.eat('PUNCT', ';')) {
      this.errors.push({ line: t.line, message: '语句后缺少分号' });
      while (this.peek().type !== 'EOF' && !this.at('PUNCT', ';') && !this.at('PUNCT', '}')) this.i += 1;
      this.eat('PUNCT', ';');
    }
    return { type: 'ExprStmt', expr, line: t.line };
  }

  parseIf() {
    const line = this.line;
    this.expect('KEYWORD', 'if');
    this.expect('PUNCT', '(', 'if 后缺少 (');
    const cond = this.parseExpression();
    this.expect('PUNCT', ')', 'if 条件缺少 )');
    const then = this.parseStatement();
    let alt = null;
    if (this.eat('KEYWORD', 'else')) alt = this.parseStatement();
    return { type: 'If', cond, then, alt, line };
  }

  parseFor() {
    const line = this.line;
    this.expect('KEYWORD', 'for');
    this.expect('PUNCT', '(', 'for 后缺少 (');
    let init = null;
    if (this.at('PUNCT', ';')) {
      this.i += 1;
    } else if (this.isTypeStart()) {
      const type = this.parseType();
      const nameTok = this.expect('IDENT', undefined, 'for 声明缺少标识符');
      const decls = this.parseDeclarators(type, nameTok, true);
      init = { type: 'DeclStmt', decls, line };
    } else {
      const expr = this.parseExpression();
      this.expect('PUNCT', ';', 'for 初始化后缺少分号');
      init = { type: 'ExprStmt', expr, line };
    }
    let cond = null;
    if (!this.at('PUNCT', ';')) cond = this.parseExpression();
    this.expect('PUNCT', ';', 'for 条件后缺少分号');
    let update = null;
    if (!this.at('PUNCT', ')')) update = this.parseExpression();
    this.expect('PUNCT', ')', 'for 缺少 )');
    const body = this.parseStatement();
    return { type: 'For', init, cond, update, body, line };
  }

  parseWhile() {
    const line = this.line;
    this.expect('KEYWORD', 'while');
    this.expect('PUNCT', '(', 'while 后缺少 (');
    const cond = this.parseExpression();
    this.expect('PUNCT', ')', 'while 缺少 )');
    const body = this.parseStatement();
    return { type: 'While', cond, body, line };
  }

  parseDo() {
    const line = this.line;
    this.expect('KEYWORD', 'do');
    const body = this.parseStatement();
    this.expect('KEYWORD', 'while', 'do 后缺少 while');
    this.expect('PUNCT', '(', 'do-while 缺少 (');
    const cond = this.parseExpression();
    this.expect('PUNCT', ')', 'do-while 缺少 )');
    this.expect('PUNCT', ';', 'do-while 后缺少分号');
    return { type: 'DoWhile', body, cond, line };
  }

  parseExpression() {
    return this.parseAssignment();
  }

  parseAssignment() {
    const left = this.parseTernary();
    const t = this.peek();
    if (t.type === 'OP' && ASSIGN_OPS.has(t.value)) {
      this.i += 1;
      const right = this.parseAssignment();
      return { type: 'Assign', op: t.value, left, right, line: t.line };
    }
    return left;
  }

  parseTernary() {
    const cond = this.parseLogicalOr();
    if (this.eat('OP', '?')) {
      const then = this.parseExpression();
      this.expect('OP', ':', '三元运算符缺少 :');
      const alt = this.parseTernary();
      return { type: 'Ternary', cond, then, alt, line: cond.line };
    }
    return cond;
  }

  parseBinary(next, ops) {
    let left = next.call(this);
    while (this.peek().type === 'OP' && ops.includes(this.peek().value)) {
      const op = this.peek();
      this.i += 1;
      const right = next.call(this);
      left = { type: 'Binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  parseLogicalOr() { return this.parseBinary(this.parseLogicalAnd, ['||']); }
  parseLogicalAnd() { return this.parseBinary(this.parseBitOr, ['&&']); }
  parseBitOr() { return this.parseBinary(this.parseBitXor, ['|']); }
  parseBitXor() { return this.parseBinary(this.parseBitAnd, ['^']); }
  parseBitAnd() { return this.parseBinary(this.parseEquality, ['&']); }
  parseEquality() { return this.parseBinary(this.parseRelational, ['==', '!=']); }
  parseRelational() { return this.parseBinary(this.parseShift, ['<', '>', '<=', '>=']); }
  parseShift() { return this.parseBinary(this.parseAdd, ['<<', '>>']); }
  parseAdd() { return this.parseBinary(this.parseMul, ['+', '-']); }
  parseMul() { return this.parseBinary(this.parseUnary, ['*', '/', '%']); }

  parseUnary() {
    const t = this.peek();
    if (t.type === 'OP' && ['+', '-', '!', '~', '++', '--'].includes(t.value)) {
      this.i += 1;
      const arg = this.parseUnary();
      return { type: 'Unary', op: t.value, arg, prefix: true, line: t.line };
    }
    if (this.at('PUNCT', '(') && this.isTypeStartAt(1)) {
      const line = this.line;
      this.i += 1;
      const castType = this.parseType();
      this.expect('PUNCT', ')', '类型转换缺少 )');
      const arg = this.parseUnary();
      return { type: 'Cast', castType, arg, line };
    }
    return this.parsePostfix();
  }

  isTypeStartAt(k) {
    const t = this.peek(k);
    return (t.type === 'KEYWORD' && TYPE_WORDS.has(t.value)) || (t.type === 'IDENT' && t.value === 'Servo');
  }

  parsePostfix() {
    let expr = this.parsePrimary();
    while (true) {
      if (this.eat('PUNCT', '(')) {
        const args = [];
        if (!this.at('PUNCT', ')')) {
          while (this.peek().type !== 'EOF') {
            args.push(this.parseExpression());
            if (this.eat('PUNCT', ',')) continue;
            break;
          }
        }
        this.expect('PUNCT', ')', '调用缺少 )');
        expr = { type: 'Call', callee: expr, args, line: expr.line };
        continue;
      }
      if (this.eat('PUNCT', '[')) {
        const index = this.parseExpression();
        this.expect('PUNCT', ']', '下标缺少 ]');
        expr = { type: 'Index', object: expr, index, line: expr.line };
        continue;
      }
      if (this.eat('PUNCT', '.')) {
        const prop = this.expect('IDENT', undefined, '成员访问缺少名称');
        expr = { type: 'Member', object: expr, property: prop.value, line: expr.line };
        continue;
      }
      if (this.at('OP', '++') || this.at('OP', '--')) {
        const op = this.peek();
        this.i += 1;
        expr = { type: 'Unary', op: op.value, arg: expr, prefix: false, line: op.line };
        continue;
      }
      break;
    }
    return expr;
  }

  parsePrimary() {
    const t = this.peek();
    if (t.type === 'NUMBER') {
      this.i += 1;
      return { type: 'Literal', value: t.value, intLike: t.intLike, line: t.line };
    }
    if (t.type === 'STRING') {
      this.i += 1;
      return { type: 'Literal', value: t.value, string: true, line: t.line };
    }
    if (t.type === 'CHAR') {
      this.i += 1;
      return { type: 'Literal', value: t.value, intLike: true, char: true, line: t.line };
    }
    if (t.type === 'KEYWORD' && (t.value === 'true' || t.value === 'false')) {
      this.i += 1;
      return { type: 'Literal', value: t.value === 'true' ? 1 : 0, intLike: true, line: t.line };
    }
    if (t.type === 'IDENT') {
      this.i += 1;
      return { type: 'Ident', name: t.value, line: t.line };
    }
    if (this.eat('PUNCT', '(')) {
      const expr = this.parseExpression();
      this.expect('PUNCT', ')', '缺少 )');
      return expr;
    }
    this.errors.push({ line: t.line, message: `意外的表达式记号 '${t.value || t.type}'` });
    if (t.type !== 'EOF') this.i += 1;
    return { type: 'Literal', value: 0, intLike: true, line: t.line };
  }
}

function validateAst(ast) {
  const errors = [];
  const names = new Set((ast.functions || []).map((f) => f.name));
  if (!names.has('setup')) errors.push({ line: 1, message: '缺少 setup() 函数' });
  if (!names.has('loop')) errors.push({ line: 1, message: '缺少 loop() 函数' });
  const seen = new Set();
  for (const fn of ast.functions || []) {
    if (seen.has(fn.name)) errors.push({ line: fn.line, message: `函数 ${fn.name} 重复定义` });
    seen.add(fn.name);
  }
  return errors;
}

function uniqueErrors(errors) {
  const uniq = [];
  const key = new Set();
  for (const e of errors) {
    const k = `${e.line}:${e.message}`;
    if (key.has(k)) continue;
    key.add(k);
    uniq.push(e);
  }
  uniq.sort((a, b) => a.line - b.line);
  return uniq;
}

export function compileArduino(source) {
  try {
    const pre = preprocess(source);
    const lexed = tokenizeRaw(pre.source);
    const tokens = expandMacros(lexed.tokens, pre.macros, lexed.errors);
    const parser = new Parser(tokens);
    const ast = parser.parseProgram();
    const errors = uniqueErrors([
      ...pre.errors,
      ...lexed.errors,
      ...parser.errors,
      ...validateAst(ast),
    ]);
    return { ok: errors.length === 0, ast, errors };
  } catch (err) {
    return {
      ok: false,
      ast: null,
      errors: [{ line: err.line || 1, message: err.message || '编译失败' }],
    };
  }
}

function defaultValue(type) {
  if (type === 'String') return '';
  if (type === 'Servo') return { __kind: 'Servo', name: '', pin: -1, angle: 0, attached: false };
  return 0;
}

function toInt(v) {
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n | 0 : 0;
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (!Number.isFinite(Number(v))) return 0;
  return Number(v) | 0;
}
function toInt16(v) { return (toInt(v) << 16) >> 16; }
function toInt32(v) { return toInt(v); }
function toUint32(v) { return toInt(v) >>> 0; }
function toNumber(v) {
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v && typeof v === 'object') return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function truthy(v) {
  if (v == null) return false;
  if (typeof v === 'string') return v.length > 0;
  if (typeof v === 'object') return true;
  return Number(v) !== 0;
}
function isStringVal(v) { return typeof v === 'string'; }

function coerce(type, value) {
  if (type === 'String') return value == null ? '' : String(value);
  if (type === 'Servo') {
    if (value && typeof value === 'object' && value.__kind === 'Servo') return value;
    return defaultValue('Servo');
  }
  if (type === 'bool') return truthy(value) ? 1 : 0;
  if (type === 'char' || type === 'byte') return toInt(value) & 0xff;
  if (type === 'int') return toInt16(value);
  if (type === 'uint') return toInt(value) & 0xffff;
  if (type === 'long') return toInt32(value);
  if (type === 'ulong') return toUint32(value);
  if (type === 'float' || type === 'double') return Number(value) || 0;
  if (typeof value === 'string') return value;
  return value;
}

class Env {
  constructor(parent = null) {
    this.parent = parent;
    this.vars = new Map();
  }
  define(name, slot) { this.vars.set(name, slot); }
  lookup(name) {
    let e = this;
    while (e) {
      if (e.vars.has(name)) return e.vars.get(name);
      e = e.parent;
    }
    return null;
  }
}

function makeSlot(type, value, extra = {}) {
  return { type, value, ...extra };
}

export class ArduinoVM {
  constructor(compiled, host = {}) {
    if (compiled && compiled.ast === undefined && compiled.functions) {
      this.compiled = { ok: true, ast: compiled, errors: [] };
    } else {
      this.compiled = compiled || { ok: false, ast: null, errors: [{ line: 1, message: '未编译' }] };
    }
    this.host = host || {};
    this.speed = 1;
    this.reset();
  }

  reset() {
    this.running = false;
    this.paused = false;
    this.phase = 'idle';
    this.line = 0;
    this.simMicros = 0;
    this.error = null;
    this._waitUntil = 0;
    this._waiting = false;
    this._gen = null;
    this._callDepth = 0;
    this.globals = new Env();
    this.functions = new Map();
    this.serialOut = '';
    if (this.compiled?.ast?.functions) {
      for (const fn of this.compiled.ast.functions) this.functions.set(fn.name, fn);
    }
  }

  start() {
    if (this.error) return;
    if (!this.compiled?.ok) {
      const err = this.compiled?.errors?.[0] || { line: 1, message: '编译失败' };
      this._fail(err.line, err.message);
      return;
    }
    this.running = true;
    this.paused = false;
    if (this.phase === 'idle') this._boot();
  }

  pause() {
    if (this.running) this.paused = true;
  }

  resume() {
    if (!this.error) {
      this.paused = false;
      if (this.phase !== 'idle') this.running = true;
    }
  }

  setSpeed(x) {
    const n = Number(x);
    if (!Number.isFinite(n)) return;
    this.speed = Math.min(4, Math.max(0.25, n));
  }

  getState() {
    return {
      running: this.running,
      paused: this.paused,
      phase: this.phase,
      line: this.line,
      simMillis: this.simMicros / 1000,
      error: this.error,
    };
  }

  millis() { return Math.floor(this.simMicros / 1000); }
  micros() { return Math.floor(this.simMicros); }

  step() {
    if (this.error) return this.getState();
    if (!this.compiled?.ok) {
      this.start();
      return this.getState();
    }
    if (this.phase === 'idle') {
      this.running = true;
      this.paused = false;
      this._boot();
    }
    if (this._waiting) {
      this.simMicros = Math.max(this.simMicros, this._waitUntil);
      this._waiting = false;
      this._waitUntil = 0;
      return this.getState();
    }
    this._runInternal({ maxOps: BUDGET_OPS, stopAfterStmt: true, remainUs: 0 });
    return this.getState();
  }

  tick(realDtMs) {
    if (!this.running || this.paused || this.error) return this.getState();
    if (this.phase === 'idle') this._boot();
    const dt = Number(realDtMs);
    const real = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    this._runInternal({
      maxOps: BUDGET_OPS,
      stopAfterStmt: false,
      remainUs: real * this.speed * 1000,
    });
    return this.getState();
  }

  _boot() {
    this.globals = new Env();
    this._initBuiltins();
    try {
      for (const decl of this.compiled.ast.globals || []) this._defineVar(this.globals, decl);
    } catch (err) {
      this._handleRuntime(err);
      return;
    }
    this.phase = 'setup';
    this._gen = this._mainGen();
    this._waiting = false;
    this._waitUntil = 0;
  }

  _initBuiltins() {
    for (const [k, v] of Object.entries(CONSTANTS)) {
      this.globals.define(k, makeSlot(Number.isInteger(v) ? 'int' : 'double', v, { constant: true }));
    }
    this.globals.define('Serial', makeSlot('Serial', { __kind: 'Serial' }, { constant: true }));
  }

  *_mainGen() {
    this.phase = 'setup';
    yield* this._callUser('setup', [], 1);
    this.phase = 'loop';
    while (this.running && !this.error) {
      yield { kind: 'op', line: this.line };
      yield* this._callUser('loop', [], 1);
    }
    this.phase = 'idle';
    this.running = false;
  }

  _runInternal({ maxOps, stopAfterStmt, remainUs }) {
    if (!this._gen) return;
    let remain = remainUs;
    let ops = 0;
    let stmts = 0;

    const consumeWait = () => {
      if (!this._waiting) return 'run';
      const left = this._waitUntil - this.simMicros;
      if (left <= 1e-9) {
        this._waiting = false;
        this._waitUntil = 0;
        return 'run';
      }
      if (remain <= 0) return 'block';
      if (remain < left) {
        this.simMicros += remain;
        remain = 0;
        return 'block';
      }
      this.simMicros = this._waitUntil;
      remain -= left;
      this._waiting = false;
      this._waitUntil = 0;
      return 'run';
    };

    try {
      while (ops < maxOps && this.running && !this.error) {
        if (this.paused && !stopAfterStmt) break;
        const waitState = consumeWait();
        if (waitState === 'block') break;

        const result = this._gen.next();
        ops += 1;
        if (result.done) {
          this.running = false;
          this.phase = 'idle';
          break;
        }
        const ev = result.value;
        if (!ev) continue;
        if (ev.line) this.line = ev.line;
        if (ev.kind === 'delay') {
          const us = Math.max(0, ev.us || 0);
          if (us > 0) {
            this._waiting = true;
            this._waitUntil = this.simMicros + us;
          }
          if (stopAfterStmt) break;
          continue;
        }
        if (ev.kind === 'stmt') {
          stmts += 1;
          if (stopAfterStmt && stmts > 1) break;
        }
      }
    } catch (err) {
      this._handleRuntime(err);
    }

    if (!stopAfterStmt && remain > 0 && !this.error) {
      if (this._waiting) {
        const left = this._waitUntil - this.simMicros;
        if (remain < left) this.simMicros += remain;
        else {
          this.simMicros += remain;
          this._waiting = false;
          this._waitUntil = 0;
        }
      } else {
        this.simMicros += remain;
      }
    }
  }

  _handleRuntime(err) {
    if (err instanceof BreakSignal) {
      this._fail(err.line, 'break 不在循环内');
      return;
    }
    if (err instanceof ContinueSignal) {
      this._fail(err.line, 'continue 不在循环内');
      return;
    }
    if (err instanceof ReturnSignal) {
      this._fail(err.line, 'return 不在函数内');
      return;
    }
    this._fail(err?.line || this.line || 1, err?.message || String(err));
  }

  _fail(line, message) {
    this.error = { line, message };
    this.running = false;
    this.paused = false;
    this.line = line;
    try {
      this.host.onError?.(this.error);
    } catch {
      /* host error handler must not crash the VM */
    }
  }

  _defineVar(env, decl) {
    if (decl.varType === 'void') throw new RuntimeError('不能声明 void 变量', decl.line);
    if (decl.isArray) {
      let size = 0;
      if (decl.arraySize) size = Math.max(0, toInt(this._evalSync(decl.arraySize, env)));
      const arr = [];
      if (decl.init && decl.init.type === 'InitList') {
        for (const item of decl.init.items) arr.push(coerce(decl.varType, this._evalSync(item, env)));
        if (!decl.arraySize) size = arr.length;
      }
      while (arr.length < size) arr.push(defaultValue(decl.varType));
      if (decl.varType === 'Servo') {
        for (let i = 0; i < arr.length; i += 1) {
          arr[i] = { __kind: 'Servo', name: `${decl.name}[${i}]`, pin: -1, angle: 0, attached: false };
        }
      }
      env.define(decl.name, makeSlot(decl.varType, arr, { array: true }));
      return;
    }
    let value = defaultValue(decl.varType);
    if (decl.varType === 'Servo') {
      value = { __kind: 'Servo', name: decl.name, pin: -1, angle: 0, attached: false };
    }
    if (decl.init) {
      if (decl.init.type === 'InitList') {
        value = coerce(decl.varType, this._evalSync(decl.init.items[0] ?? { type: 'Literal', value: 0, line: decl.line }, env));
      } else {
        value = coerce(decl.varType, this._evalSync(decl.init, env));
      }
    }
    env.define(decl.name, makeSlot(decl.varType, value));
  }

  _evalSync(node, env) {
    const gen = this._eval(node, env);
    let r = gen.next();
    while (!r.done) {
      if (r.value && r.value.kind === 'delay') throw new RuntimeError('此处不能调用 delay', node.line);
      r = gen.next();
    }
    return r.value;
  }

  *_callUser(name, args, line) {
    const fn = this.functions.get(name);
    if (!fn) throw new RuntimeError(`未定义的函数 ${name}`, line);
    if (this._callDepth >= MAX_CALL_DEPTH) throw new RuntimeError('调用栈溢出', line);
    this._callDepth += 1;
    const env = new Env(this.globals);
    for (let i = 0; i < fn.params.length; i += 1) {
      const p = fn.params[i];
      const raw = i < args.length ? args[i] : defaultValue(p.type);
      env.define(p.name, makeSlot(p.type, coerce(p.type, raw)));
    }
    let ret = 0;
    try {
      yield* this._execBlock(fn.body, env);
    } catch (err) {
      if (err instanceof ReturnSignal) ret = err.value;
      else throw err;
    } finally {
      this._callDepth -= 1;
    }
    return ret;
  }

  *_execBlock(block, env) {
    const inner = new Env(env);
    for (const stmt of block.body) yield* this._execStmt(stmt, inner);
  }

  *_execStmt(stmt, env) {
    if (!stmt) return;
    this.line = stmt.line || this.line;
    if (stmt.type !== 'Block' && stmt.type !== 'Empty') yield { kind: 'stmt', line: stmt.line };
    switch (stmt.type) {
      case 'Empty':
        return;
      case 'Block':
        yield* this._execBlock(stmt, env);
        return;
      case 'DeclStmt':
        for (const d of stmt.decls) this._defineVar(env, d);
        return;
      case 'ExprStmt':
        yield* this._eval(stmt.expr, env);
        return;
      case 'If': {
        const c = yield* this._eval(stmt.cond, env);
        if (truthy(c)) yield* this._execStmt(stmt.then, env);
        else if (stmt.alt) yield* this._execStmt(stmt.alt, env);
        return;
      }
      case 'While': {
        while (true) {
          yield { kind: 'op', line: stmt.line };
          const c = yield* this._eval(stmt.cond, env);
          if (!truthy(c)) break;
          try {
            yield* this._execStmt(stmt.body, env);
          } catch (err) {
            if (err instanceof ContinueSignal) continue;
            if (err instanceof BreakSignal) break;
            throw err;
          }
        }
        return;
      }
      case 'DoWhile': {
        while (true) {
          yield { kind: 'op', line: stmt.line };
          try {
            yield* this._execStmt(stmt.body, env);
          } catch (err) {
            if (err instanceof BreakSignal) break;
            if (!(err instanceof ContinueSignal)) throw err;
          }
          const c = yield* this._eval(stmt.cond, env);
          if (!truthy(c)) break;
        }
        return;
      }
      case 'For': {
        const loopEnv = new Env(env);
        if (stmt.init) yield* this._execStmt(stmt.init, loopEnv);
        while (true) {
          yield { kind: 'op', line: stmt.line };
          if (stmt.cond) {
            const c = yield* this._eval(stmt.cond, loopEnv);
            if (!truthy(c)) break;
          }
          try {
            yield* this._execStmt(stmt.body, loopEnv);
          } catch (err) {
            if (err instanceof BreakSignal) break;
            if (!(err instanceof ContinueSignal)) throw err;
          }
          if (stmt.update) yield* this._eval(stmt.update, loopEnv);
        }
        return;
      }
      case 'Break':
        throw new BreakSignal(stmt.line);
      case 'Continue':
        throw new ContinueSignal(stmt.line);
      case 'Return': {
        let v = 0;
        if (stmt.arg) v = yield* this._eval(stmt.arg, env);
        throw new ReturnSignal(v, stmt.line);
      }
      default:
        throw new RuntimeError(`未知语句 ${stmt.type}`, stmt.line);
    }
  }

  *_eval(node, env) {
    if (!node) return 0;
    this.line = node.line || this.line;
    yield { kind: 'op', line: node.line };
    switch (node.type) {
      case 'Literal':
        return node.value;
      case 'Ident':
        return this._readIdent(node.name, env, node.line);
      case 'Cast': {
        const v = yield* this._eval(node.arg, env);
        return coerce(node.castType, v);
      }
      case 'Unary':
        return yield* this._evalUnary(node, env);
      case 'Binary':
        return yield* this._evalBinary(node, env);
      case 'Ternary': {
        const c = yield* this._eval(node.cond, env);
        if (truthy(c)) return yield* this._eval(node.then, env);
        return yield* this._eval(node.alt, env);
      }
      case 'Assign':
        return yield* this._evalAssign(node, env);
      case 'Index': {
        const lv = this._resolveLValue(node, env);
        return lv.get();
      }
      case 'Member': {
        const obj = yield* this._eval(node.object, env);
        if (obj && obj.__kind === 'Servo' && node.property === 'read') return obj.angle;
        throw new RuntimeError(`无法读取成员 ${node.property}`, node.line);
      }
      case 'Call':
        return yield* this._evalCall(node, env);
      default:
        throw new RuntimeError(`未知表达式 ${node.type}`, node.line);
    }
  }

  _readIdent(name, env, line) {
    const slot = env.lookup(name);
    if (!slot) throw new RuntimeError(`未定义的标识符 ${name}`, line);
    return slot.value;
  }

  *_evalUnary(node, env) {
    const op = node.op;
    if (op === '++' || op === '--') {
      const lv = this._resolveLValue(node.arg, env);
      if (lv.slot.constant) throw new RuntimeError('不能修改常量', node.line);
      const old = toNumber(lv.get());
      const next = op === '++' ? old + 1 : old - 1;
      lv.set(coerce(lv.slot.type, next));
      return node.prefix ? lv.get() : old;
    }
    const v = yield* this._eval(node.arg, env);
    if (op === '+') return toNumber(v);
    if (op === '-') return -toNumber(v);
    if (op === '!') return truthy(v) ? 0 : 1;
    if (op === '~') return ~toInt32(v);
    throw new RuntimeError(`未知一元运算符 ${op}`, node.line);
  }

  _isFloaty(node, env, value) {
    if (!node) return !Number.isInteger(toNumber(value));
    if (node.type === 'Literal') return node.intLike === false;
    if (node.type === 'Ident') {
      const slot = env.lookup(node.name);
      if (slot && (slot.type === 'float' || slot.type === 'double')) return true;
    }
    if (node.type === 'Cast') return node.castType === 'float' || node.castType === 'double';
    if (node.type === 'Unary') return this._isFloaty(node.arg || node.expr, env, value);
    if (node.type === 'Binary') return this._isFloaty(node.left, env, null) || this._isFloaty(node.right, env, null);
    if (node.type === 'Call') {
      const callee = node.callee;
      const name = callee && (callee.name || callee.property);
      if (['sin', 'cos', 'sqrt', 'pow', 'map'].includes(name)) return true;
    }
    if (node.type === 'Ternary') return this._isFloaty(node.then, env, null) || this._isFloaty(node.alt, env, null);
    return value != null && !Number.isInteger(toNumber(value));
  }

  *_evalBinary(node, env) {
    const op = node.op;
    if (op === '&&') {
      const l = yield* this._eval(node.left, env);
      if (!truthy(l)) return 0;
      const r = yield* this._eval(node.right, env);
      return truthy(r) ? 1 : 0;
    }
    if (op === '||') {
      const l = yield* this._eval(node.left, env);
      if (truthy(l)) return 1;
      const r = yield* this._eval(node.right, env);
      return truthy(r) ? 1 : 0;
    }
    const l = yield* this._eval(node.left, env);
    const r = yield* this._eval(node.right, env);
    if ((op === '==' || op === '!=') && (isStringVal(l) || isStringVal(r))) {
      const eq = String(l) === String(r);
      return op === '==' ? (eq ? 1 : 0) : (eq ? 0 : 1);
    }
    if (op === '+' && (isStringVal(l) || isStringVal(r))) return String(l) + String(r);
    const ln = toNumber(l);
    const rn = toNumber(r);
    const bothInt = !this._isFloaty(node.left, env, l) && !this._isFloaty(node.right, env, r)
      && Number.isInteger(ln) && Number.isInteger(rn) && !isStringVal(l) && !isStringVal(r);
    switch (op) {
      case '+': return ln + rn;
      case '-': return ln - rn;
      case '*': return ln * rn;
      case '/':
        if (rn === 0) return bothInt ? 0 : ln / rn;
        return bothInt ? Math.trunc(ln / rn) : ln / rn;
      case '%':
        if (rn === 0) return 0;
        return Math.trunc(ln) % Math.trunc(rn);
      case '==': return (l === r || ln === rn) ? 1 : 0;
      case '!=': return (l === r || ln === rn) ? 0 : 1;
      case '<': return ln < rn ? 1 : 0;
      case '>': return ln > rn ? 1 : 0;
      case '<=': return ln <= rn ? 1 : 0;
      case '>=': return ln >= rn ? 1 : 0;
      case '&': return toInt32(ln) & toInt32(rn);
      case '|': return toInt32(ln) | toInt32(rn);
      case '^': return toInt32(ln) ^ toInt32(rn);
      case '<<': return toInt32(ln) << (toInt32(rn) & 31);
      case '>>': return toInt32(ln) >> (toInt32(rn) & 31);
      default:
        throw new RuntimeError(`未知运算符 ${op}`, node.line);
    }
  }

  *_evalAssign(node, env) {
    const lv = this._resolveLValue(node.left, env);
    if (lv.slot.constant) throw new RuntimeError('不能修改常量', node.line);
    const rhs = yield* this._eval(node.right, env);
    let value = rhs;
    if (node.op !== '=') {
      const cur = lv.get();
      value = yield* this._evalBinary({
        type: 'Binary',
        op: node.op.slice(0, -1),
        left: { type: 'Literal', value: cur, line: node.line },
        right: { type: 'Literal', value: rhs, line: node.line },
        line: node.line,
      }, env);
    }
    const stored = coerce(lv.slot.type, value);
    lv.set(stored);
    return stored;
  }

  _resolveLValue(node, env) {
    if (node.type === 'Ident') {
      const slot = env.lookup(node.name);
      if (!slot) throw new RuntimeError(`未定义的标识符 ${node.name}`, node.line);
      return {
        slot,
        get: () => slot.value,
        set: (v) => { slot.value = v; },
      };
    }
    if (node.type === 'Index') {
      if (node.object.type !== 'Ident') throw new RuntimeError('无效的数组下标目标', node.line);
      const slot = env.lookup(node.object.name);
      if (!slot || !slot.array) throw new RuntimeError('对非数组使用下标', node.line);
      const idx = toInt(this._evalSync(node.index, env));
      if (idx < 0 || idx >= slot.value.length) throw new RuntimeError('数组下标越界', node.line);
      return {
        slot,
        get: () => slot.value[idx],
        set: (v) => { slot.value[idx] = coerce(slot.type, v); },
      };
    }
    throw new RuntimeError('无效的左值', node.line);
  }

  *_evalCall(node, env) {
    const callee = node.callee;
    const args = [];
    if (callee.type === 'Member') {
      const obj = yield* this._eval(callee.object, env);
      for (const a of node.args) args.push(yield* this._eval(a, env));
      return yield* this._callMember(obj, callee.property, args, node.line);
    }
    if (callee.type === 'Ident') {
      const name = callee.name;
      if (this.functions.has(name)) {
        for (const a of node.args) args.push(yield* this._eval(a, env));
        return yield* this._callUser(name, args, node.line);
      }
      for (const a of node.args) args.push(yield* this._eval(a, env));
      return yield* this._callBuiltin(name, args, node.line);
    }
    throw new RuntimeError('无效的函数调用', node.line);
  }

  *_callMember(obj, method, args, line) {
    if (obj && obj.__kind === 'Serial') return this._serialCall(method, args, line);
    if (obj && obj.__kind === 'Servo') {
      if (method === 'attach') {
        const pin = toInt(args[0]);
        obj.pin = pin;
        obj.attached = true;
        this._hostCall('pinMode', pin, CONSTANTS.OUTPUT);
        this._hostServoAttach(obj.name, pin);
        return 1;
      }
      if (method === 'write') {
        let angle = toNumber(args[0]);
        if (angle < 0) angle = 0;
        if (angle > 180) angle = 180;
        obj.angle = angle;
        this._hostServoWrite(obj.name, angle);
        return 0;
      }
      if (method === 'read') return obj.angle;
      if (method === 'attached') return obj.attached ? 1 : 0;
      if (method === 'detach') {
        obj.attached = false;
        return 0;
      }
      if (method === 'writeMicroseconds') {
        const us = toNumber(args[0]);
        const angle = Math.max(0, Math.min(180, ((us - 544) * 180) / (2400 - 544)));
        obj.angle = angle;
        this._hostServoWrite(obj.name, angle);
        return 0;
      }
      throw new RuntimeError(`Servo 不支持方法 ${method}`, line);
    }
    if (typeof obj === 'string') {
      if (method === 'length') return obj.length;
      if (method === 'charAt') return (obj.charAt(toInt(args[0])) || '\0').charCodeAt(0);
    }
    throw new RuntimeError(`无法调用方法 ${method}`, line);
  }

  _serialCall(method, args, line) {
    if (method === 'begin') {
      this._hostCall('serialBegin', toInt(args[0] ?? 9600));
      return 0;
    }
    if (method === 'print' || method === 'println') {
      const text = this._formatPrint(args);
      const chunk = method === 'println' ? `${text}\n` : text;
      this.serialOut += chunk;
      this._hostCall('serialWrite', chunk);
      return chunk.length;
    }
    if (method === 'available') {
      const n = this._hostCall('serialAvailable');
      return n == null ? 0 : toInt(n);
    }
    if (method === 'read') {
      const b = this._hostCall('serialReadByte');
      if (b == null) return -1;
      return toInt(b);
    }
    if (method === 'readStringUntil') {
      const term = args.length ? this._asChar(args[0]) : '\n';
      let out = '';
      while (true) {
        const avail = toInt(this._hostCall('serialAvailable') ?? 0);
        if (avail <= 0) break;
        const b = toInt(this._hostCall('serialReadByte') ?? -1);
        if (b < 0) break;
        const ch = String.fromCharCode(b & 0xff);
        if (ch === term) break;
        out += ch;
      }
      return out;
    }
    if (method === 'write') {
      if (typeof args[0] === 'string') {
        this.serialOut += args[0];
        this._hostCall('serialWrite', args[0]);
        return args[0].length;
      }
      const ch = String.fromCharCode(toInt(args[0]) & 0xff);
      this.serialOut += ch;
      this._hostCall('serialWrite', ch);
      return 1;
    }
    if (method === 'flush') return 0;
    throw new RuntimeError(`Serial 不支持方法 ${method}`, line);
  }

  _asChar(v) {
    if (typeof v === 'string') return v.charAt(0) || '\0';
    return String.fromCharCode(toInt(v) & 0xff);
  }

  _formatPrint(args) {
    if (!args.length) return '';
    const v = args[0];
    const digits = args.length > 1 ? toInt(args[1]) : null;
    if (typeof v === 'string') return v;
    if (typeof v === 'object') return '';
    const n = toNumber(v);
    if (digits != null) return n.toFixed(Math.max(0, digits));
    if (!Number.isInteger(n)) return n.toFixed(2);
    return String(n);
  }

  *_callBuiltin(name, args, line) {
    switch (name) {
      case 'pinMode':
        this._hostCall('pinMode', toInt(args[0]), toInt(args[1]));
        return 0;
      case 'digitalWrite':
        this._hostCall('digitalWrite', toInt(args[0]), truthy(args[1]) ? 1 : 0);
        return 0;
      case 'digitalRead': {
        const v = this._hostCall('digitalRead', toInt(args[0]));
        return v ? 1 : 0;
      }
      case 'analogWrite':
        this._hostCall('analogWrite', toInt(args[0]), toInt(args[1]));
        return 0;
      case 'analogRead': {
        const v = this._hostCall('analogRead', toInt(args[0]));
        return v == null ? 0 : toInt(v);
      }
      case 'delay': {
        const ms = Math.max(0, toNumber(args[0]));
        yield { kind: 'delay', us: ms * 1000, line };
        return 0;
      }
      case 'delayMicroseconds': {
        const us = Math.max(0, toNumber(args[0]));
        yield { kind: 'delay', us, line };
        return 0;
      }
      case 'millis':
        return this.millis();
      case 'micros':
        return this.micros();
      case 'tone':
        if (args.length >= 3) this._hostCall('tone', toInt(args[0]), toNumber(args[1]), toNumber(args[2]));
        else this._hostCall('tone', toInt(args[0]), toNumber(args[1]));
        return 0;
      case 'noTone':
        this._hostCall('noTone', toInt(args[0]));
        return 0;
      case 'pulseIn': {
        const pin = toInt(args[0]);
        const level = toInt(args[1]);
        const timeout = args.length >= 3 ? toNumber(args[2]) : 1000000;
        const v = this._hostCall('pulseIn', pin, level, timeout);
        return v == null ? 0 : toNumber(v);
      }
      case 'map': {
        const x = toNumber(args[0]);
        const inMin = toNumber(args[1]);
        const inMax = toNumber(args[2]);
        const outMin = toNumber(args[3]);
        const outMax = toNumber(args[4]);
        if (inMax === inMin) return outMin;
        return ((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin;
      }
      case 'constrain': {
        const x = toNumber(args[0]);
        const a = toNumber(args[1]);
        const b = toNumber(args[2]);
        return Math.min(Math.max(x, a), b);
      }
      case 'abs': return Math.abs(toNumber(args[0]));
      case 'min': return Math.min(toNumber(args[0]), toNumber(args[1]));
      case 'max': return Math.max(toNumber(args[0]), toNumber(args[1]));
      case 'sin': return Math.sin(toNumber(args[0]));
      case 'cos': return Math.cos(toNumber(args[0]));
      case 'sqrt': return Math.sqrt(toNumber(args[0]));
      case 'pow': return Math.pow(toNumber(args[0]), toNumber(args[1]));
      case 'round': return Math.round(toNumber(args[0]));
      default:
        throw new RuntimeError(`未定义的函数 ${name}`, line);
    }
  }

  _hostCall(name, ...args) {
    const fn = this.host?.[name];
    if (typeof fn === 'function') return fn.apply(this.host, args);
    return undefined;
  }

  _hostServoAttach(name, pin) {
    if (typeof this.host.onServoAttach === 'function') this.host.onServoAttach(name, pin);
    else if (typeof this.host.servoAttach === 'function') this.host.servoAttach(name, pin);
  }

  _hostServoWrite(name, angle) {
    if (typeof this.host.onServoWrite === 'function') this.host.onServoWrite(name, angle);
    else if (typeof this.host.servoWrite === 'function') this.host.servoWrite(name, angle);
  }
}

export default { compileArduino, ArduinoVM };
