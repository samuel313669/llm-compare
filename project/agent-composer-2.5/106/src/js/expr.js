/* ============================================================
   安全公式引擎：词法分析 → 递归下降解析 → AST 校验 → 沙箱求值
   —— 全程零 eval / new Function，只支持白名单函数与字段引用
   支持：
     算术：+ - * / % 与一元正负号、括号
     比较：== != > >= < <= && || !
     函数：SUM / AVG / COUNT / MAX / MIN / ROUND / ABS / DIFF_DAYS / IF
     引用：全局字段 key、子表列 subtable.column（行公式内可直接写列名）
   ============================================================ */
class ExprError extends Error {
  constructor(message, pos = 0) {
    super(message);
    this.name = 'ExprError';
    this.pos = pos;
  }
}

const FORMULA_FUNCS = [
  { name: 'SUM', syntax: 'SUM(子表.列名)', desc: '对子表某一列求和' },
  { name: 'AVG', syntax: 'AVG(子表.列名)', desc: '对子表某一列求平均值' },
  { name: 'COUNT', syntax: 'COUNT(子表.列名)', desc: '统计非空单元格数量' },
  { name: 'MAX', syntax: 'MAX(a, b, ...)', desc: '取最大值，支持多个参数' },
  { name: 'MIN', syntax: 'MIN(a, b, ...)', desc: '取最小值，支持多个参数' },
  { name: 'ROUND', syntax: 'ROUND(数值, 小数位)', desc: '四舍五入到指定小数位' },
  { name: 'ABS', syntax: 'ABS(数值)', desc: '取绝对值' },
  { name: 'DIFF_DAYS', syntax: 'DIFF_DAYS(开始日期, 结束日期)', desc: '计算两个日期相差的天数' },
  { name: 'IF', syntax: 'IF(条件, 成立值, 否则值)', desc: '条件判断表达式' }
];

const EXPR_FUNC_ARITY = {
  SUM: [1, 1], AVG: [1, 1], COUNT: [1, 1],
  MAX: [1, 20], MIN: [1, 20],
  ROUND: [1, 2], ABS: [1, 1], DIFF_DAYS: [2, 2], IF: [3, 3]
};

function exprTokenLabel(t) {
  if (!t) return '结束';
  if (t.type === 'eof') return '表达式结尾';
  if (t.type === 'num') return `数字 ${t.value}`;
  if (t.type === 'str') return `字符串 "${t.value}"`;
  if (t.type === 'func') return `函数 ${t.raw}`;
  if (t.type === 'ref') return `字段 ${t.path.join('.')}`;
  if (t.type === 'op') return `“${t.value}”`;
  return String(t.value);
}

function tokenizeExpr(src) {
  const tokens = [];
  let i = 0;
  const len = src.length;
  while (i < len) {
    const ch = src[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i;
      while (j < len && /[0-9.]/.test(src[j])) j += 1;
      const raw = src.slice(i, j);
      if (!/^\d+(\.\d+)?$/.test(raw)) throw new ExprError(`位置 ${i + 1}：数字格式不正确 “${raw}”`, i);
      tokens.push({ type: 'num', value: Number(raw), pos: i });
      i = j;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      let str = '';
      while (j < len && src[j] !== quote) {
        if (src[j] === '\\' && j + 1 < len) { str += src[j + 1]; j += 2; }
        else { str += src[j]; j += 1; }
      }
      if (j >= len) throw new ExprError(`位置 ${i + 1}：字符串缺少结束引号`, i);
      tokens.push({ type: 'str', value: str, pos: i });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_\u4e00-\u9fa5]/.test(ch)) {
      let j = i;
      while (j < len && /[A-Za-z0-9_\u4e00-\u9fa5]/.test(src[j])) j += 1;
      const name = src.slice(i, j);
      const path = [name];
      let k = j;
      while (src[k] === '.' && /[A-Za-z_\u4e00-\u9fa5]/.test(src[k + 1] || '')) {
        let m = k + 1;
        while (m < len && /[A-Za-z0-9_\u4e00-\u9fa5]/.test(src[m])) m += 1;
        path.push(src.slice(k + 1, m));
        k = m;
      }
      if (path.length > 2) throw new ExprError(`位置 ${i + 1}：字段引用层级过深（最多两级，如 expenses.subtotal）`, i);
      const isCall = path.length === 1 && src[k] === '(';
      if (isCall) {
        tokens.push({ type: 'func', name: name.toUpperCase(), raw: name, pos: i });
      } else {
        tokens.push({ type: 'ref', path, pos: i });
      }
      i = k;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '==' || two === '!=' || two === '&&' || two === '||') {
      tokens.push({ type: 'op', value: two, pos: i });
      i += 2;
      continue;
    }
    if ('+-*/%()<>,!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch, pos: i });
      i += 1;
      continue;
    }
    if (ch === '=') {
      tokens.push({ type: 'op', value: '==', pos: i });
      i += 1;
      continue;
    }
    throw new ExprError(`位置 ${i + 1}：无法识别的字符 “${ch}”`, i);
  }
  tokens.push({ type: 'eof', pos: len });
  return tokens;
}

function parseExprToAst(src) {
  const tokens = tokenizeExpr(src);
  let idx = 0;
  const peek = () => tokens[idx];
  const advance = () => tokens[idx++];

  function expectOp(val) {
    const t = peek();
    if (t.type === 'op' && t.value === val) { advance(); return t; }
    throw new ExprError(`位置 ${t.pos + 1}：此处应为 “${val}”，但遇到 ${exprTokenLabel(t)}`, t.pos);
  }

  function parseOr() {
    let left = parseAnd();
    while (peek().type === 'op' && peek().value === '||') {
      advance();
      left = { type: 'logical', op: '||', left, right: parseAnd() };
    }
    return left;
  }

  function parseAnd() {
    let left = parseComparison();
    while (peek().type === 'op' && peek().value === '&&') {
      advance();
      left = { type: 'logical', op: '&&', left, right: parseComparison() };
    }
    return left;
  }

  function parseComparison() {
    let left = parseAdd();
    while (peek().type === 'op' && ['==', '!=', '>', '>=', '<', '<='].includes(peek().value)) {
      const op = advance().value;
      left = { type: 'binary', op, left, right: parseAdd() };
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = advance().value;
      left = { type: 'binary', op, left, right: parseMul() };
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    while (peek().type === 'op' && ['*', '/', '%'].includes(peek().value)) {
      const op = advance().value;
      left = { type: 'binary', op, left, right: parseUnary() };
    }
    return left;
  }

  function parseUnary() {
    const t = peek();
    if (t.type === 'op' && (t.value === '-' || t.value === '+' || t.value === '!')) {
      advance();
      return { type: 'unary', op: t.value, arg: parseUnary(), pos: t.pos };
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const t = peek();
    if (t.type === 'num') { advance(); return { type: 'num', value: t.value, pos: t.pos }; }
    if (t.type === 'str') { advance(); return { type: 'str', value: t.value, pos: t.pos }; }
    if (t.type === 'func') {
      advance();
      expectOp('(');
      const args = [];
      if (!(peek().type === 'op' && peek().value === ')')) {
        args.push(parseOr());
        while (peek().type === 'op' && peek().value === ',') {
          advance();
          args.push(parseOr());
        }
      }
      expectOp(')');
      return { type: 'call', name: t.name, raw: t.raw, args, pos: t.pos };
    }
    if (t.type === 'ref') {
      advance();
      if (t.path.length === 1) {
        const low = t.path[0].toLowerCase();
        if (low === 'true') return { type: 'bool', value: true, pos: t.pos };
        if (low === 'false') return { type: 'bool', value: false, pos: t.pos };
      }
      return { type: 'ref', path: t.path, pos: t.pos };
    }
    if (t.type === 'op' && t.value === '(') {
      advance();
      const inner = parseOr();
      expectOp(')');
      return inner;
    }
    throw new ExprError(`位置 ${t.pos + 1}：无法解析的 ${exprTokenLabel(t)}`, t.pos);
  }

  const ast = parseOr();
  const tail = peek();
  if (tail.type !== 'eof') {
    throw new ExprError(`位置 ${tail.pos + 1}：多余的内容 ${exprTokenLabel(tail)}`, tail.pos);
  }
  return ast;
}

function buildExprScope(schema, rowSubtableKey) {
  const fields = {};
  for (const f of schema.fields || []) {
    if (f.type !== 'section') fields[f.key] = f;
  }
  let rowSubtable = null;
  if (rowSubtableKey) {
    const sub = fields[rowSubtableKey];
    if (sub && sub.type === 'subtable') rowSubtable = sub;
  }
  return { fields, rowSubtable };
}

function compileExpr(src, scope) {
  try {
    const text = String(src ?? '');
    if (!text.trim()) return { ok: false, error: '公式不能为空' };
    const ast = parseExprToAst(text);
    const deps = [];
    validateExprAst(ast, scope, deps);
    return { ok: true, ast, deps };
  } catch (e) {
    if (e instanceof ExprError) return { ok: false, error: e.message };
    return { ok: false, error: '公式解析失败：' + (e && e.message ? e.message : String(e)) };
  }
}

function validateExprAst(node, scope, deps) {
  const addDep = (dep) => {
    const key = dep.kind === 'column' ? `col:${dep.subtable}.${dep.column}` : `field:${dep.key}`;
    if (!deps.some((d) => (d.kind === 'column' ? `col:${d.subtable}.${d.column}` : `field:${d.key}`) === key)) {
      deps.push(dep);
    }
  };
  if (!node) return;
  if (node.type === 'ref') {
    const path = node.path;
    if (path.length === 1) {
      const name = path[0];
      if (scope.rowSubtable && scope.rowSubtable.columns.some((c) => c.key === name)) {
        addDep({ kind: 'column', subtable: scope.rowSubtable.key, column: name });
        return;
      }
      const f = scope.fields[name];
      if (f) {
        if (f.type === 'subtable') {
          throw new ExprError(`位置 ${node.pos + 1}：子表 “${name}” 不能直接参与计算，请使用 SUM(${name}.列名) 等聚合函数`, node.pos);
        }
        addDep({ kind: 'field', key: name });
        return;
      }
      throw new ExprError(`位置 ${node.pos + 1}：未知字段 “${name}”`, node.pos);
    }
    if (path.length === 2) {
      const subKey = path[0];
      const colKey = path[1];
      const sub = scope.fields[subKey];
      if (!sub || sub.type !== 'subtable') {
        throw new ExprError(`位置 ${node.pos + 1}：未知子表 “${subKey}”`, node.pos);
      }
      if (!sub.columns.some((c) => c.key === colKey)) {
        throw new ExprError(`位置 ${node.pos + 1}：子表「${sub.label}」中不存在列 “${colKey}”`, node.pos);
      }
      addDep({ kind: 'column', subtable: subKey, column: colKey });
      return;
    }
    throw new ExprError(`位置 ${node.pos + 1}：字段引用层级过深`, node.pos);
  }
  if (node.type === 'call') {
    const arity = EXPR_FUNC_ARITY[node.name];
    if (!arity) throw new ExprError(`位置 ${node.pos + 1}：不支持的函数 “${node.raw}”`, node.pos);
    if (node.args.length < arity[0] || node.args.length > arity[1]) {
      const range = arity[0] === arity[1] ? `${arity[0]} 个` : `${arity[0]}~${arity[1]} 个`;
      throw new ExprError(`函数 ${node.name} 需要 ${range}参数，当前为 ${node.args.length} 个`, node.pos);
    }
    node.args.forEach((a) => validateExprAst(a, scope, deps));
    return;
  }
  if (node.type === 'unary') { validateExprAst(node.arg, scope, deps); return; }
  if (node.type === 'binary' || node.type === 'logical') {
    validateExprAst(node.left, scope, deps);
    validateExprAst(node.right, scope, deps);
  }
}

function exprIsBlank(v) {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function exprBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') {
    const low = v.trim().toLowerCase();
    return !(low === '' || low === 'false' || low === '0');
  }
  if (Array.isArray(v)) return v.length > 0;
  return !!v;
}

function exprLooseEqual(a, b) {
  if (typeof a === 'boolean' || typeof b === 'boolean') return exprBool(a) === exprBool(b);
  if (typeof a === 'string' && typeof b === 'string') return a === b;
  if (exprIsBlank(a) && exprIsBlank(b)) return true;
  if (exprIsBlank(a) || exprIsBlank(b)) return false;
  return toNum(a) === toNum(b);
}

function exprCompare(a, b) {
  const aNum = typeof a === 'number' || (typeof a === 'string' && a.trim() !== '' && Number.isFinite(Number(a)));
  const bNum = typeof b === 'number' || (typeof b === 'string' && b.trim() !== '' && Number.isFinite(Number(b)));
  if (aNum && bNum) {
    const x = toNum(a);
    const y = toNum(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

function parseDateOnly(v) {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const ts = Date.UTC(y, mo - 1, d);
  const dt = new Date(ts);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return ts;
}

function exprNumericList(values) {
  const out = [];
  for (const v of values) {
    if (exprIsBlank(v)) continue;
    if (typeof v === 'boolean') { out.push(v ? 1 : 0); continue; }
    const n = Number(v);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

function collectAggValues(args, ctx) {
  const list = [];
  for (const arg of args) {
    if (arg.type === 'ref') {
      if (arg.path.length === 2) {
        const rows = ctx.values[arg.path[0]];
        if (Array.isArray(rows)) {
          for (const row of rows) list.push(row ? row[arg.path[1]] : '');
        }
        continue;
      }
      const name = arg.path[0];
      if (ctx.rowDef && ctx.rowDef.columns.some((c) => c.key === name)) {
        list.push(ctx.row ? ctx.row[name] : '');
        continue;
      }
      const v = ctx.values[name];
      if (Array.isArray(v)) { list.push(...v); continue; }
      list.push(v);
      continue;
    }
    const v = evalExprAst(arg, ctx);
    if (Array.isArray(v)) list.push(...v);
    else list.push(v);
  }
  return list;
}

function evalExprCall(node, ctx) {
  const name = node.name;
  const args = node.args;
  if (name === 'IF') {
    return exprBool(evalExprAst(args[0], ctx)) ? evalExprAst(args[1], ctx) : evalExprAst(args[2], ctx);
  }
  if (name === 'DIFF_DAYS') {
    const a = parseDateOnly(evalExprAst(args[0], ctx));
    const b = parseDateOnly(evalExprAst(args[1], ctx));
    if (a === null || b === null) return 0;
    return Math.round((b - a) / 86400000);
  }
  if (name === 'ROUND') {
    const n = toNum(evalExprAst(args[0], ctx));
    let digits = args.length > 1 ? Math.round(toNum(evalExprAst(args[1], ctx))) : 0;
    digits = Math.max(0, Math.min(8, digits));
    const factor = Math.pow(10, digits);
    return Math.round((n + Number.EPSILON) * factor) / factor;
  }
  if (name === 'ABS') return Math.abs(toNum(evalExprAst(args[0], ctx)));
  const rawList = collectAggValues(args, ctx);
  if (name === 'COUNT') return rawList.filter((v) => !exprIsBlank(v)).length;
  const nums = exprNumericList(rawList);
  if (name === 'SUM') return nums.reduce((a, b) => a + b, 0);
  if (name === 'AVG') return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
  if (name === 'MAX') return nums.length ? Math.max(...nums) : 0;
  if (name === 'MIN') return nums.length ? Math.min(...nums) : 0;
  return 0;
}

function resolveExprRef(node, ctx) {
  const path = node.path;
  if (path.length === 1) {
    const name = path[0];
    if (ctx.rowDef && ctx.rowDef.columns.some((c) => c.key === name)) {
      return ctx.row ? ctx.row[name] : '';
    }
    return ctx.values[name];
  }
  return { __columnRef: true, subtable: path[0], column: path[1] };
}

function evalExprAst(node, ctx) {
  switch (node.type) {
    case 'num': return node.value;
    case 'str': return node.value;
    case 'bool': return node.value;
    case 'ref': {
      const v = resolveExprRef(node, ctx);
      if (v && typeof v === 'object' && v.__columnRef) {
        const rows = ctx.values[v.subtable];
        return Array.isArray(rows) ? rows.map((r) => (r ? r[v.column] : '')) : [];
      }
      return v;
    }
    case 'unary': {
      const v = evalExprAst(node.arg, ctx);
      if (node.op === '-') return -toNum(v);
      if (node.op === '+') return toNum(v);
      if (node.op === '!') return !exprBool(v);
      return 0;
    }
    case 'logical': {
      const l = exprBool(evalExprAst(node.left, ctx));
      if (node.op === '&&') return l ? exprBool(evalExprAst(node.right, ctx)) : false;
      return l ? true : exprBool(evalExprAst(node.right, ctx));
    }
    case 'binary': {
      const a = evalExprAst(node.left, ctx);
      const b = evalExprAst(node.right, ctx);
      switch (node.op) {
        case '+': return toNum(a) + toNum(b);
        case '-': return toNum(a) - toNum(b);
        case '*': return toNum(a) * toNum(b);
        case '/': { const d = toNum(b); return d === 0 ? 0 : toNum(a) / d; }
        case '%': { const d = toNum(b); return d === 0 ? 0 : toNum(a) % d; }
        case '==': return exprLooseEqual(a, b);
        case '!=': return !exprLooseEqual(a, b);
        case '<': return exprCompare(a, b) < 0;
        case '<=': return exprCompare(a, b) <= 0;
        case '>': return exprCompare(a, b) > 0;
        case '>=': return exprCompare(a, b) >= 0;
        default: return 0;
      }
    }
    case 'call': return evalExprCall(node, ctx);
    default: return 0;
  }
}

function evaluateCompiledExpr(compiled, values, rowDef = null, row = null) {
  const ctx = { values: values || {}, rowDef, row };
  return sanitizeNumber(evalExprAst(compiled.ast, ctx));
}

function describeDep(dep) {
  return dep.kind === 'column' ? `${dep.subtable}.${dep.column}` : dep.key;
}

/** 供规则 / Schema 校验：检测公式循环依赖，返回环路径数组或 null */
function findFormulaCycle(targetKey, edges) {
  const visiting = new Set();
  const visited = new Set();
  const stack = [];
  function dfs(node) {
    if (visiting.has(node)) {
      const i = stack.indexOf(node);
      return stack.slice(i).concat(node);
    }
    if (visited.has(node)) return null;
    visiting.add(node);
    stack.push(node);
    const next = edges[node] || [];
    for (const nxt of next) {
      const cyc = dfs(nxt);
      if (cyc) return cyc;
    }
    stack.pop();
    visiting.delete(node);
    visited.add(node);
    return null;
  }
  return dfs(targetKey);
}