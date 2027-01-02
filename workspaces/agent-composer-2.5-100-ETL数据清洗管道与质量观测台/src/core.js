/* ==========================================================================
   DataPipe Studio · Core (deterministic dirty data, CSV, operators, DQ)
   ========================================================================== */
(function () {
  'use strict';

  const NODE_W = 146;
  const NODE_H = 92;

  const TYPES = {
    source: { kind: 'SOURCE', label: '数据源', desc: '读取内置脏数据表或上传的 CSV', color: '#0f8f71' },
    dedup: { kind: 'DEDUPLICATE', label: '主键去重', desc: '按单键或组合键保留首条 / 末条', color: '#c88223' },
    fill: { kind: 'FILL / NULLS', label: '缺失值处理', desc: '逐字段删除空行或均值 / 中位数 / 默认值回填', color: '#367fc0' },
    clean: { kind: 'FORMAT & CLEAN', label: '列清洗标准化', desc: '去空格、统一大小写、脏日期归一化为 ISO', color: '#168787' },
    filter: { kind: 'FILTER', label: '多条件过滤', desc: '可视化组合 AND / OR 行过滤表达式', color: '#c25b4b' },
    derive: { kind: 'DERIVE COLUMN', label: '派生公式列', desc: '安全表达式引擎派生净额、分档等新列', color: '#735fc8' },
    join: { kind: 'JOIN', label: '多表关联', desc: '按业务键执行真实 LEFT / INNER JOIN', color: '#a44e8a' },
    group: { kind: 'GROUP BY', label: '分组聚合', desc: '按维度和月份分组，执行真实聚合计算', color: '#667a2f' },
    dq: { kind: 'DQ ASSERT', label: '质量断言门禁', desc: '逐条扫描全表，输出 PASS / FAIL 质量审计', color: '#0d8b6d' }
  };

  const CRITICAL_FIELDS = ['order_id', 'customer_name', 'amount', 'status', 'order_date', 'region_code'];

  const DQ_DEFS = [
    { key: 'uniqueOrderId', label: '订单主键唯一率 = 100%', short: '主键唯一', desc: 'order_id 不得出现重复记录' },
    { key: 'amountPositive', label: 'amount > 0 通过率 = 100%', short: '金额为正', desc: '每一行金额必须为大于 0 的数值' },
    { key: 'noMissing', label: '关键字段缺失率 = 0%', short: '关键字段完整', desc: 'order_id / customer_name / amount / status / order_date / region_code 均不可为空' },
    { key: 'isoDate', label: '日期符合 ISO 格式（YYYY-MM-DD）', short: '日期 ISO 规范', desc: 'order_date 必须符合 YYYY-MM-DD 且是真实日期' },
    { key: 'amountMax', label: '大额风控：amount ≤ 50,000', short: '大额风控阈值', desc: '拦截超大额异常订单；开启后故障对照场景的 DQ 门禁将变红 FAIL' },
    { key: 'regionMatched', label: '区域维表匹配率 = 100%', short: '区域维表匹配', desc: 'region_code 必须全部命中 dim_regions 维度表' }
  ];

  const FILL_MODES = [
    { value: 'ignore', label: '不处理' },
    { value: 'drop', label: '删除空行' },
    { value: 'default', label: '默认值填充' },
    { value: 'mean', label: '数值均值' },
    { value: 'median', label: '数值中位数' }
  ];

  const FILTER_OPS = [
    { value: '>', label: '>' }, { value: '>=', label: '≥' },
    { value: '<', label: '<' }, { value: '<=', label: '≤' },
    { value: '==', label: '=' }, { value: '!=', label: '≠' },
    { value: 'contains', label: '包含' }, { value: 'not_contains', label: '不包含' },
    { value: 'is_empty', label: '为空' }, { value: 'not_empty', label: '非空' }
  ];

  const AGG_FNS = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'];

  /* ------------------------------ small helpers ------------------------------ */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a += 0x6D2B79F5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function round(n, d) { const f = Math.pow(10, d == null ? 2 : d); return Math.round((Number(n) + Number.EPSILON) * f) / f; }
  function uid(prefix) { return prefix + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function normKey(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function isMissingVal(v) {
    if (v === null || v === undefined) return true;
    if (typeof v === 'string') {
      const s = v.trim().toLowerCase();
      return s === '' || s === 'null' || s === 'n/a' || s === 'na';
    }
    return false;
  }
  function toNum(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v === null || v === undefined) return NaN;
    const s = String(v).trim().replace(/,/g, '');
    if (s === '') return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }
  function isNumericLike(v) {
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'boolean') return true;
    if (v === null || v === undefined) return false;
    return String(v).trim() !== '' && Number.isFinite(toNum(v));
  }
  function padValue(v) { return v === null || v === undefined ? 'NULL' : String(v); }

  function normalizeDateValue(value) {
    if (isMissingVal(value)) return null;
    const s = String(value).trim();
    let y, mo, d, m;
    if ((m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/))) {
      y = +m[1]; mo = +m[2]; d = +m[3];
    } else if ((m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/))) {
      mo = +m[1]; d = +m[2]; y = +m[3];
    } else if ((m = s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/))) {
      y = +m[1]; mo = +m[2]; d = +m[3];
    } else {
      return null;
    }
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return `${y}-${pad2(mo)}-${pad2(d)}`;
  }
  function isIsoDate(value) {
    if (isMissingVal(value)) return false;
    const s = String(value).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const norm = normalizeDateValue(s);
    return norm === s;
  }

  /* ------------------------------ CSV, hand-written ------------------------------ */
  function parseCSV(text) {
    if (typeof text !== 'string') throw new Error('CSV 内容必须为文本');
    text = text.replace(/^\uFEFF/, '');
    if (!text.trim()) throw new Error('CSV 文件为空');
    const rawRows = [];
    let row = [], field = '', inQuotes = false, quoteStartLine = 1, line = 1;
    let i = 0;
    const len = text.length;
    while (i < len) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        if (ch === '\r' && text[i + 1] === '\n') { field += '\n'; i += 2; line++; continue; }
        if (ch === '\n' || ch === '\r') line++;
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; quoteStartLine = line; i++; continue; }
      if (ch === ',') { row.push(field); field = ''; i++; continue; }
      if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i += 2; else i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') rawRows.push(row);
        row = []; line++; continue;
      }
      field += ch; i++;
    }
    if (inQuotes) throw new Error(`第 ${quoteStartLine} 行存在未闭合的引号`);
    if (field !== '' || row.length > 0) { row.push(field); rawRows.push(row); }
    const rowsNonEmpty = rawRows.filter(r => r.some(c => String(c).trim() !== ''));
    if (rowsNonEmpty.length === 0) throw new Error('CSV 中没有可读取的表头与数据');
    const used = new Map();
    const columns = rowsNonEmpty[0].map((h, idx) => {
      let name = String(h).trim() || `column_${idx + 1}`;
      if (used.has(name)) { const n = used.get(name) + 1; used.set(name, n); name = `${name}_${n}`; }
      else used.set(name, 1);
      return name;
    });
    if (columns.length === 0) throw new Error('CSV 表头为空');
    const data = [];
    for (let r = 1; r < rowsNonEmpty.length; r++) {
      const cells = rowsNonEmpty[r];
      const obj = {};
      for (let c = 0; c < columns.length; c++) obj[columns[c]] = c < cells.length ? cells[c].trim() : '';
      data.push(obj);
    }
    if (data.length === 0) throw new Error('CSV 至少需要一行数据');
    return { columns, rows: data, rowCount: data.length };
  }

  function serializeCSV(columns, rows) {
    const esc = (v) => {
      if (v === null || v === undefined) return '';
      const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [columns.map(esc).join(',')];
    for (const row of rows) lines.push(columns.map(c => esc(row[c])).join(','));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  /* ------------------------------ safe expression engine ------------------------------ */
  const FUNCTIONS = {
    IF: (args, scope, ev) => {
      if (args.length !== 3) throw new Error('IF 需要 3 个参数：IF(条件, 真值, 假值)');
      return truthy(ev(args[0], scope)) ? ev(args[1], scope) : ev(args[2], scope);
    },
    COALESCE: (args, scope, ev) => {
      for (const a of args) { const v = ev(a, scope); if (!isMissingVal(v)) return v; }
      return null;
    },
    ROUND: (args, scope, ev) => {
      const n = toNum(ev(args[0], scope)), d = args.length > 1 ? toNum(ev(args[1], scope)) : 0;
      if (!Number.isFinite(n)) throw new Error('ROUND 的第 1 个参数不是数值');
      const digits = Number.isFinite(d) ? Math.max(0, Math.min(8, Math.trunc(d))) : 0;
      return round(n, digits);
    },
    ABS: (a, s, ev) => { const n = toNum(ev(a[0], s)); if (!Number.isFinite(n)) throw new Error('ABS 需要数值'); return Math.abs(n); },
    FLOOR: (a, s, ev) => { const n = toNum(ev(a[0], s)); if (!Number.isFinite(n)) throw new Error('FLOOR 需要数值'); return Math.floor(n); },
    CEIL: (a, s, ev) => { const n = toNum(ev(a[0], s)); if (!Number.isFinite(n)) throw new Error('CEIL 需要数值'); return Math.ceil(n); },
    SQRT: (a, s, ev) => { const n = toNum(ev(a[0], s)); if (!Number.isFinite(n) || n < 0) throw new Error('SQRT 需要非负数值'); return Math.sqrt(n); },
    POWER: (a, s, ev) => { const n = toNum(ev(a[0], s)), p = toNum(ev(a[1], s)); if (!Number.isFinite(n) || !Number.isFinite(p)) throw new Error('POWER 需要数值'); return Math.pow(n, p); },
    MIN: (a, s, ev) => { const ns = a.map(x => toNum(ev(x, s))); if (!ns.length || ns.some(n => !Number.isFinite(n))) throw new Error('MIN 需要数值参数'); return Math.min(...ns); },
    MAX: (a, s, ev) => { const ns = a.map(x => toNum(ev(x, s))); if (!ns.length || ns.some(n => !Number.isFinite(n))) throw new Error('MAX 需要数值参数'); return Math.max(...ns); },
    SAFE_DIVIDE: (a, s, ev) => { const n = toNum(ev(a[0], s)), d = toNum(ev(a[1], s)); if (!Number.isFinite(n) || !Number.isFinite(d)) throw new Error('SAFE_DIVIDE 需要数值参数'); if (d === 0) return a.length > 2 ? ev(a[2], s) : 0; return round(n / d, 6); },
    CONCAT: (a, s, ev) => a.map(x => { const v = ev(x, s); return v == null ? '' : String(v); }).join(''),
    LOWER: (a, s, ev) => { const v = ev(a[0], s); return v == null ? null : String(v).toLowerCase(); },
    UPPER: (a, s, ev) => { const v = ev(a[0], s); return v == null ? null : String(v).toUpperCase(); },
    TRIM: (a, s, ev) => { const v = ev(a[0], s); return v == null ? null : String(v).trim(); },
    LEN: (a, s, ev) => { const v = ev(a[0], s); return v == null ? 0 : String(v).length; }
  };

  function tokenizeExpr(src) {
    const tokens = [];
    let i = 0;
    const len = src.length;
    while (i < len) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let j = i;
        while (j < len && /[0-9.]/.test(src[j])) j++;
        const raw = src.slice(i, j);
        if ((raw.match(/\./g) || []).length > 1) throw new Error(`数值格式错误：${raw}`);
        tokens.push({ t: 'num', v: Number(raw), pos: i });
        i = j; continue;
      }
      if (ch === '"' || ch === "'") {
        const quote = ch; let j = i + 1, s = '';
        while (j < len && src[j] !== quote) {
          if (src[j] === '\\' && j + 1 < len) {
            const n = src[j + 1];
            s += n === 'n' ? '\n' : n === 't' ? '\t' : n; j += 2;
          } else { s += src[j]; j++; }
        }
        if (j >= len) throw new Error('字符串字面量缺少结束引号');
        tokens.push({ t: 'str', v: s, pos: i }); i = j + 1; continue;
      }
      if (/[A-Za-z_\u4e00-\u9fa5]/.test(ch)) {
        let j = i + 1;
        while (j < len && /[\w\u4e00-\u9fa5]/.test(src[j])) j++;
        const word = src.slice(i, j), up = word.toUpperCase();
        if (up === 'AND') tokens.push({ t: 'op', v: '&&', pos: i });
        else if (up === 'OR') tokens.push({ t: 'op', v: '||', pos: i });
        else if (up === 'NOT') tokens.push({ t: 'op', v: '!', pos: i });
        else tokens.push({ t: 'id', v: word, pos: i });
        i = j; continue;
      }
      const two = src.slice(i, i + 2);
      if (['>=', '<=', '==', '!=', '<>', '&&', '||'].includes(two)) {
        tokens.push({ t: 'op', v: two === '<>' ? '!=' : two, pos: i }); i += 2; continue;
      }
      if ('+-*/%(),<>!'.includes(ch)) { tokens.push({ t: 'op', v: ch, pos: i }); i++; continue; }
      throw new Error(`第 ${i + 1} 个字符无法识别：${ch}`);
    }
    tokens.push({ t: 'eof', pos: len });
    return tokens;
  }

  function parseExpr(src) {
    if (!String(src || '').trim()) throw new Error('表达式不能为空');
    const tokens = tokenizeExpr(String(src));
    let p = 0;
    const peek = () => tokens[p];
    const take = () => tokens[p++];
    const isOp = (...vs) => peek().t === 'op' && vs.includes(peek().v);
    const matchOp = (...vs) => { if (isOp(...vs)) return take().v; return null; };
    const expectOp = (v) => {
      if (!isOp(v)) throw new Error(`此处需要 “${v}”`);
      return take().v;
    };
    function parseOr() {
      let left = parseAnd();
      while (matchOp('||')) left = { type: 'binary', op: '||', left, right: parseAnd() };
      return left;
    }
    function parseAnd() {
      let left = parseCompare();
      while (matchOp('&&')) left = { type: 'binary', op: '&&', left, right: parseCompare() };
      return left;
    }
    function parseCompare() {
      let left = parseAdd();
      while (isOp('>', '>=', '<', '<=', '==', '!=')) {
        const op = take().v;
        left = { type: 'binary', op, left, right: parseAdd() };
      }
      return left;
    }
    function parseAdd() {
      let left = parseMul();
      while (isOp('+', '-')) {
        const op = take().v;
        left = { type: 'binary', op, left, right: parseMul() };
      }
      return left;
    }
    function parseMul() {
      let left = parseUnary();
      while (isOp('*', '/', '%')) {
        const op = take().v;
        left = { type: 'binary', op, left, right: parseUnary() };
      }
      return left;
    }
    function parseUnary() {
      if (isOp('!', '-', '+')) {
        const op = take().v;
        return { type: 'unary', op, arg: parseUnary() };
      }
      return parsePrimary();
    }
    function parsePrimary() {
      const t = take();
      if (!t || t.t === 'eof') throw new Error('表达式不完整');
      if (t.t === 'num' || t.t === 'str') return { type: 'literal', value: t.v };
      if (t.t === 'id') {
        if (isOp('(')) {
          take();
          const args = [];
          if (!isOp(')')) {
            do {
              args.push(parseOr());
              if (isOp(',')) take();
              else break;
            } while (true);
          }
          expectOp(')');
          return { type: 'call', name: t.v, args };
        }
        return { type: 'variable', name: t.v };
      }
      if (t.t === 'op' && t.v === '(') {
        const node = parseOr();
        expectOp(')');
        return node;
      }
      throw new Error(`意外的符号 “${t.v}”`);
    }
    const ast = parseOr();
    if (peek().t !== 'eof') throw new Error(`多余的内容 “${peek().v}”`);
    validateAst(ast);
    return ast;
  }

  function validateAst(node) {
    if (node.type === 'call') {
      const fn = node.name.toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, fn)) throw new Error(`不支持的函数 ${node.name}()`);
      node.name = fn;
      node.args.forEach(validateAst);
    } else if (node.type === 'binary') {
      validateAst(node.left); validateAst(node.right);
    } else if (node.type === 'unary') validateAst(node.arg);
  }

  function truthy(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
    if (typeof v === 'string') return v.trim() !== '';
    return true;
  }
  function getVar(scope, name) {
    if (Object.prototype.hasOwnProperty.call(scope, name)) return scope[name];
    const lower = name.toLowerCase();
    for (const k of Object.keys(scope)) if (k.toLowerCase() === lower) return scope[k];
    throw new Error(`未知字段 ${name}`);
  }
  function evalAst(ast, scope) {
    switch (ast.type) {
      case 'literal': return ast.value;
      case 'variable': return getVar(scope, ast.name);
      case 'unary': {
        const v = evalAst(ast.arg, scope);
        if (ast.op === '!') return !truthy(v);
        const n = toNum(v);
        if (!Number.isFinite(n)) throw new Error('一元运算需要数值');
        return ast.op === '-' ? -n : n;
      }
      case 'call': {
        const fn = FUNCTIONS[ast.name];
        if (!fn) throw new Error(`不支持的函数 ${ast.name}()`);
        return fn(ast.args, scope, evalAst);
      }
      case 'binary': {
        const op = ast.op;
        if (op === '&&') return truthy(evalAst(ast.left, scope)) && truthy(evalAst(ast.right, scope));
        if (op === '||') return truthy(evalAst(ast.left, scope)) || truthy(evalAst(ast.right, scope));
        const a = evalAst(ast.left, scope), b = evalAst(ast.right, scope);
        if (op === '==') {
          if (a == null && b == null) return true;
          if (isNumericLike(a) && isNumericLike(b)) return toNum(a) === toNum(b);
          return String(a == null ? '' : a).trim() === String(b == null ? '' : b).trim();
        }
        if (op === '!=') {
          if (a == null && b == null) return false;
          if (isNumericLike(a) && isNumericLike(b)) return toNum(a) !== toNum(b);
          return String(a == null ? '' : a).trim() !== String(b == null ? '' : b).trim();
        }
        if (['>', '>=', '<', '<='].includes(op)) {
          let cmp;
          if (isNumericLike(a) && isNumericLike(b)) cmp = toNum(a) - toNum(b);
          else cmp = String(a == null ? '' : a).localeCompare(String(b == null ? '' : b), 'zh-CN');
          if (op === '>') return cmp > 0;
          if (op === '>=') return cmp >= 0;
          if (op === '<') return cmp < 0;
          return cmp <= 0;
        }
        if (op === '+') {
          if (typeof a === 'string' && !isNumericLike(a) || typeof b === 'string' && !isNumericLike(b)) {
            return String(a == null ? '' : a) + String(b == null ? '' : b);
          }
          const x = toNum(a), y = toNum(b);
          if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('算术运算需要数值');
          return x + y;
        }
        const x = toNum(a), y = toNum(b);
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('算术运算需要数值');
        if (op === '-') return x - y;
        if (op === '*') return x * y;
        if (op === '/') { if (y === 0) throw new Error('除数不能为 0'); return x / y; }
        if (op === '%') { if (y === 0) throw new Error('取模除数不能为 0'); return x % y; }
        throw new Error(`未知运算符 ${op}`);
      }
      default: throw new Error('表达式节点无效');
    }
  }
  function evaluateExpr(expr, scope) { return evalAst(parseExpr(expr), scope); }

  /* ------------------------------ built-in dirty source ------------------------------ */
  const REGION_DEFS = [
    { region_code: 'EC', region_name: '华东', cost_factor: 1.08, warehouse: '上海仓', cities: ['上海', '杭州', '南京', '苏州'] },
    { region_code: 'NC', region_name: '华北', cost_factor: 1.03, warehouse: '北京仓', cities: ['北京', '天津', '石家庄'] },
    { region_code: 'SC', region_name: '华南', cost_factor: 1.12, warehouse: '广州仓', cities: ['广州', '深圳', '厦门', '佛山'] },
    { region_code: 'SW', region_name: '西南', cost_factor: 0.96, warehouse: '成都仓', cities: ['成都', '重庆', '昆明'] },
    { region_code: 'CC', region_name: '华中', cost_factor: 1.00, warehouse: '武汉仓', cities: ['武汉', '长沙', '郑州'] },
    { region_code: 'NW', region_name: '西北', cost_factor: 1.05, warehouse: '西安仓', cities: ['西安', '兰州', '乌鲁木齐'] },
    { region_code: 'NE', region_name: '东北', cost_factor: 1.10, warehouse: '沈阳仓', cities: ['沈阳', '大连', '哈尔滨'] },
    { region_code: 'HK', region_name: '港澳台', cost_factor: 1.18, warehouse: '深圳仓', cities: ['香港', '澳门'] }
  ];

  const CUSTOMER_NAMES = [
    '林晓雯', '陈思远', '周予安', '沈佳宁', '顾明哲', '许知夏', '陆景行', '宋雨桐',
    '苏亦辰', '唐可欣', '梁嘉木', '温书瑶', '江叙白', '程安然', '赵嘉禾', '叶清和',
    '何知微', '徐星野', '高若溪', '谢景初', '韩念慈', '秦子衿', '方以宁', '孟星河',
    '罗予希', '白清欢', '杜明远', '邵云舒', '贺锦年', '余晚晴', '袁知秋', '蒋南乔',
    '莫言川', '姜禾', '黎初晴', '季明澈'
  ];

  const CATEGORIES = ['数码电器', '家居生活', '服饰鞋包', '美妆个护', '食品生鲜', '运动户外', '图书文娱'];
  const STATUS_SLOTS = (function () {
    const arr = [];
    for (let i = 0; i < 28; i++) arr.push('paid');
    for (let i = 0; i < 5; i++) arr.push('PAID');
    for (let i = 0; i < 3; i++) arr.push('Paid');
    for (let i = 0; i < 2; i++) arr.push('cancelled');
    for (let i = 0; i < 2; i++) arr.push('refunded');
    return arr;
  })();

  function generateDemoTables() {
    const rng = mulberry32(20260503);
    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
    const regionByCode = new Map(REGION_DEFS.map(r => [r.region_code, r]));
    const dimRows = REGION_DEFS.map(r => ({
      region_code: r.region_code, region_name: r.region_name,
      cost_factor: r.cost_factor, warehouse: r.warehouse
    }));

    const base = [];
    for (let i = 0; i < 288; i++) {
      const region = REGION_DEFS[Math.floor(rng() * REGION_DEFS.length)];
      let date;
      if (i === 0 || i === 1 || i === 2) date = new Date(2026, 4, 3);
      else {
        date = new Date(2026, 0, 5);
        date.setDate(date.getDate() + Math.floor(rng() * 176));
      }
      const y = date.getFullYear(), mo = date.getMonth() + 1, d = date.getDate();
      const f = i % 10;
      let dateStr;
      if (i === 0) dateStr = '2026/05/03';
      else if (i === 1) dateStr = '2026-5-3';
      else if (i === 2) dateStr = '05-03-2026';
      else if (f <= 3) dateStr = `${y}-${pad2(mo)}-${pad2(d)}`;
      else if (f <= 5) dateStr = f === 4 ? `${y}/${pad2(mo)}/${pad2(d)}` : `${y}/${mo}/${d}`;
      else if (f <= 7) dateStr = `${y}-${mo}-${d}`;
      else if (f === 8) dateStr = `${pad2(mo)}-${pad2(d)}-${y}`;
      else dateStr = `${y}年${mo}月${d}日`;

      const city = i === 0 ? '上海' : i === 1 ? '杭州' : i === 2 ? '广州' : region.cities[Math.floor(rng() * region.cities.length)];
      const customer = i === 0 ? '林晓雯' : i === 1 ? '陈思远' : i === 2 ? '周予安' : CUSTOMER_NAMES[Math.floor(rng() * CUSTOMER_NAMES.length)];
      const status = i === 0 ? 'PAID' : i === 1 ? 'Paid' : i === 2 ? 'paid' : STATUS_SLOTS[Math.floor(rng() * STATUS_SLOTS.length)];
      const amount = round(36 + rng() * 1180 + (rng() < 0.08 ? rng() * 4200 : 0), 2);
      const discount = i === 0 ? 0.1 : [0, 0, 0.05, 0.1, 0.15, 0.2][Math.floor(rng() * 6)];
      const category = i === 0 ? '数码电器' : i === 1 ? '家居生活' : i === 2 ? '运动户外' : CATEGORIES[Math.floor(rng() * CATEGORIES.length)];
      base.push({
        order_id: `ORD-${10001 + i}`,
        customer_name: customer,
        region_code: region.region_code,
        city,
        category,
        amount,
        discount,
        status,
        order_date: dateStr
      });
    }

    // Realistic whitespace (rows 0-2 are deliberately rich showcase rows)
    base[0].customer_name = ' 林晓雯 ';
    base[0].city = '上海 ';
    base[1].city = '  杭州';
    base[1].status = '  Paid ';
    base[2].customer_name = '周予安  ';
    for (let i = 3; i < base.length; i++) {
      const r = base[i];
      if (i % 9 === 0) r.customer_name = ' ' + r.customer_name + ' ';
      if (i % 11 === 1) r.city = r.city + '  ';
      if (i % 13 === 4) r.status = ' ' + r.status + ' ';
      if (i % 17 === 2) r.region_code = r.region_code + ' ';
    }

    // Missing values are deliberately placed after generation, never in showcase rows.
    const missing = {
      customer_name: [10, 33, 68, 111, 150, 193, 230, 272],
      amount: [15, 52, 89, 126, 169, 216, 261],
      status: [24, 77, 137, 204],
      order_date: [35, 96, 152, 211],
      city: [18, 57, 94, 135, 178, 219, 255],
      discount: [8, 44, 82, 124, 163, 208, 251],
      region_code: [59, 229]
    };
    Object.keys(missing).forEach(col => missing[col].forEach(i => { base[i][col] = null; }));

    // Negative amounts (all presented as paid, so amount > 0 must catch them).
    [12, 47, 81, 119, 158, 197, 243].forEach((i, k) => {
      base[i].amount = -round(65 + rng() * 860, 2);
      base[i].status = k % 2 === 0 ? 'paid' : 'PAID';
    });

    // Huge suspicious amounts survive amount > 0 and are caught by the contrast gate.
    [107, 238].forEach((i, k) => {
      base[i].amount = k === 0 ? 128800.00 : 96888.88;
      base[i].status = k === 0 ? 'paid' : 'Paid';
    });

    // Two valid paid orders intentionally carry no region so LEFT JOIN reports unmatched rows.
    [59, 229].forEach(i => { base[i].status = 'paid'; base[i].order_date = '2026-04-18'; });

    // Twelve duplicate order rows.
    const dupIndexes = [4, 23, 45, 72, 98, 130, 160, 185, 214, 248, 264, 281];
    const head = base.slice(0, 4);
    const tail = base.slice(4).concat(dupIndexes.map(i => Object.assign({}, base[i])));
    shuffle(tail);
    const rawRows = head.concat(tail);

    return {
      raw_orders: {
        name: 'raw_orders', label: '原始订单表', source: 'builtin', fileName: 'raw_orders_demo.csv',
        columns: ['order_id', 'customer_name', 'region_code', 'city', 'category', 'amount', 'discount', 'status', 'order_date'],
        rows: rawRows,
        note: '300 行内置脏数据：重复订单、缺失值、负数 / 超大额、混杂日期、首尾空格、大小写不统一'
      },
      dim_regions: {
        name: 'dim_regions', label: '区域成本维度表', source: 'builtin', fileName: 'dim_regions_demo.csv',
        columns: ['region_code', 'region_name', 'cost_factor', 'warehouse'],
        rows: dimRows,
        note: '8 个区域、成本系数与仓配中心'
      }
    };
  }

  /* ------------------------------ operator helpers ------------------------------ */
  function blankMeta(status) { return { changes: {}, rowStatus: status || 'kept', dqFlags: {} }; }
  function mergeChange(meta, col, before, after, kind, label) {
    const prev = meta.changes[col];
    if (prev) {
      prev.after = after;
      const labels = prev.label.split(' · ');
      if (!labels.includes(label)) prev.label = labels.concat(label).join(' · ');
      if (!prev.kind.split('+').includes(kind)) prev.kind = prev.kind + '+' + kind;
    } else {
      meta.changes[col] = { before: before === undefined ? null : before, after: after === undefined ? null : after, kind, label };
    }
  }

  function numericMedian(arr) {
    if (!arr.length) return NaN;
    const s = arr.slice().sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function defaultFillRules(columns) {
    const presets = {
      order_id: { mode: 'drop', value: '' },
      customer_name: { mode: 'default', value: '未知客户' },
      amount: { mode: 'median', value: '' },
      discount: { mode: 'mean', value: '' },
      status: { mode: 'default', value: 'unknown' },
      order_date: { mode: 'drop', value: '' },
      city: { mode: 'default', value: '未知城市' },
      region_code: { mode: 'default', value: 'UNASSIGNED' },
      category: { mode: 'default', value: '未分类' },
      region_name: { mode: 'default', value: '未知区域' },
      cost_factor: { mode: 'mean', value: '' },
      warehouse: { mode: 'default', value: '未知仓' }
    };
    const out = {};
    columns.forEach(c => {
      out[c] = presets[c] ? Object.assign({}, presets[c]) : { mode: 'ignore', value: '' };
    });
    return out;
  }

  function defaultAssertions() {
    return { uniqueOrderId: true, amountPositive: true, noMissing: true, isoDate: true, amountMax: false, regionMatched: false };
  }

  function makeConfig(type, cols, tableName) {
    const c = Array.isArray(cols) && cols.length ? cols : ['order_id', 'customer_name', 'amount', 'status', 'order_date'];
    const has = (x) => c.includes(x);
    switch (type) {
      case 'source': return { table: tableName || 'raw_orders' };
      case 'dedup': return { keys: [has('order_id') ? 'order_id' : c[0]], keep: 'first' };
      case 'fill': return { rules: defaultFillRules(c) };
      case 'clean': return { trim: true, unifyCase: true, caseField: has('status') ? 'status' : (c.find(x => /status|state/i.test(x)) || c[0]), caseMode: 'lower', normalizeDates: true, dateField: has('order_date') ? 'order_date' : (c.find(x => /date/i.test(x)) || c[0]) };
      case 'filter':
        return {
          logic: 'AND',
          conditions: has('amount')
            ? [{ field: 'amount', op: '>', value: '0' }, { field: 'status', op: '==', value: 'paid' }].filter(x => x.field === 'amount' || has(x.field))
            : [{ field: c[0], op: '==', value: '' }]
        };
      case 'derive':
        return {
          columns: has('amount') ? [
            { name: 'net_amount', expr: 'ROUND(amount * (1 - discount), 2)' },
            { name: 'amount_tier', expr: "IF(amount >= 500, '高客单', IF(amount >= 150, '中客单', '低客单'))" }
          ] : [{ name: 'derived_col', expr: has('cost_factor') ? 'ROUND(cost_factor * 100, 2)' : '1' }]
        };
      case 'join': {
        const leftKey = has('region_code') ? 'region_code' : c[0];
        const rightTable = tableName === 'dim_regions' ? 'raw_orders' : 'dim_regions';
        return { rightTable, leftKey, rightKey: 'region_code', type: 'left' };
      }
      case 'group': {
        const gb = has('region_code') ? ['region_code'] : [c[0]];
        return {
          groupBy: gb,
          aggs: has('order_id') && has('amount') ? [
            { fn: 'COUNT', field: 'order_id', alias: 'order_count' },
            { fn: 'SUM', field: 'amount', alias: 'total_amount' },
            { fn: 'AVG', field: 'amount', alias: 'avg_amount' }
          ] : [{ fn: 'COUNT', field: c[0], alias: 'row_count' }]
        };
      }
      case 'dq': return { assertions: defaultAssertions() };
      default: return {};
    }
  }

  function makeDefaultPipeline() {
    const rawCols = ['order_id', 'customer_name', 'region_code', 'city', 'category', 'amount', 'discount', 'status', 'order_date'];
    const defs = [
      ['src', 'source', '原始订单', { table: 'raw_orders' }],
      ['dedup', 'dedup', '订单去重', { keys: ['order_id'], keep: 'first' }],
      ['fill', 'fill', '缺失值回填', { rules: defaultFillRules(rawCols) }],
      ['clean', 'clean', '清洗标准化', { trim: true, unifyCase: true, caseField: 'status', caseMode: 'lower', normalizeDates: true, dateField: 'order_date' }],
      ['filter', 'filter', '有效订单过滤', { logic: 'AND', conditions: [{ field: 'amount', op: '>', value: '0' }, { field: 'status', op: '==', value: 'paid' }] }],
      ['join', 'join', '区域维表关联', { rightTable: 'dim_regions', leftKey: 'region_code', rightKey: 'region_code', type: 'left' }],
      ['dq', 'dq', '质量门禁', { assertions: defaultAssertions() }]
    ];
    const nodes = defs.map((d, i) => ({
      id: d[0], type: d[1], name: d[2], x: 28 + i * 170, y: 96, config: clone(d[3])
    }));
    const edges = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push({ id: `e_${nodes[i].id}_${nodes[i + 1].id}`, from: nodes[i].id, to: nodes[i + 1].id });
    }
    return { nodes, edges };
  }

  /* ------------------------------ operators ------------------------------ */
  function execDedup(input, cfg) {
    const cols = input.columns;
    let keys = (cfg.keys || []).filter(k => cols.includes(k));
    if (!keys.length) keys = [cols[0]];
    const keep = cfg.keep === 'last' ? 'last' : 'first';
    const rows = input.rows, keyAtIndex = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) keyAtIndex[i] = keys.map(k => normKey(rows[i][k])).join('\u241F');
    let chosen;
    if (keep === 'last') {
      const lastIdx = new Map();
      keyAtIndex.forEach((k, i) => lastIdx.set(k, i));
      chosen = [];
      for (let i = 0; i < rows.length; i++) if (lastIdx.get(keyAtIndex[i]) === i) chosen.push(i);
    } else {
      const seen = new Set(); chosen = [];
      for (let i = 0; i < rows.length; i++) {
        if (!seen.has(keyAtIndex[i])) { seen.add(keyAtIndex[i]); chosen.push(i); }
      }
    }
    const countMap = new Map();
    keyAtIndex.forEach(k => countMap.set(k, (countMap.get(k) || 0) + 1));
    let dupGroups = 0;
    countMap.forEach(v => { if (v > 1) dupGroups++; });
    return {
      columns: cols.slice(),
      rows: chosen.map(i => Object.assign({}, rows[i])),
      metas: chosen.map(() => blankMeta('kept')),
      stats: { keys, keep, duplicateGroups: dupGroups, removed: rows.length - chosen.length }
    };
  }

  function execFill(input, cfg) {
    const cols = input.columns;
    const rules = cfg.rules || {};
    const statsMap = {};
    cols.forEach(col => {
      const r = rules[col];
      if (!r || !['mean', 'median'].includes(r.mode)) return;
      const nums = input.rows.map(row => row[col]).filter(v => !isMissingVal(v)).map(toNum).filter(Number.isFinite);
      if (!nums.length) { statsMap[col] = null; return; }
      if (r.mode === 'mean') statsMap[col] = round(nums.reduce((a, b) => a + b, 0) / nums.length, 2);
      else statsMap[col] = round(numericMedian(nums), 2);
    });
    const outRows = [], metas = [], byColumn = {};
    let dropped = 0, filled = 0, unresolved = 0;
    for (const src of input.rows) {
      const row = Object.assign({}, src);
      const meta = blankMeta('kept');
      let dropRow = false;
      for (const col of cols) {
        const rule = rules[col];
        if (!rule || rule.mode === 'ignore') continue;
        if (!isMissingVal(row[col])) continue;
        if (rule.mode === 'drop') { dropRow = true; dropped++; break; }
        let filledValue = null, label = '';
        if (rule.mode === 'default') {
          filledValue = rule.value == null ? '' : String(rule.value);
          label = '默认值填充';
        } else if (rule.mode === 'mean' || rule.mode === 'median') {
          if (statsMap[col] === null || statsMap[col] === undefined) { unresolved++; continue; }
          filledValue = statsMap[col];
          label = rule.mode === 'mean' ? '均值填充' : '中位数填充';
        } else continue;
        mergeChange(meta, col, row[col], filledValue, 'fill', label);
        row[col] = filledValue;
        filled++; byColumn[col] = (byColumn[col] || 0) + 1;
      }
      if (!dropRow) {
        if (Object.keys(meta.changes).length) meta.rowStatus = 'modified';
        outRows.push(row); metas.push(meta);
      }
    }
    return {
      columns: cols.slice(), rows: outRows, metas,
      stats: { filled, dropped, unresolved, byColumn, computed: statsMap, rules: clone(rules) }
    };
  }

  function execClean(input, cfg) {
    const cols = input.columns;
    const rows = [], metas = [];
    let trimmed = 0, cased = 0, dates = 0, totalChanged = 0, invalidDates = 0;
    const doTrim = cfg.trim !== false;
    const doCase = cfg.unifyCase !== false && cfg.caseField && cols.includes(cfg.caseField);
    const doDate = cfg.normalizeDates !== false && cfg.dateField && cols.includes(cfg.dateField);
    for (const src of input.rows) {
      const row = Object.assign({}, src);
      const meta = blankMeta('kept');
      if (doTrim) {
        for (const col of cols) {
          if (typeof row[col] !== 'string') continue;
          const before = row[col], after = before.trim();
          if (after !== before) { mergeChange(meta, col, before, after, 'trim', '去除首尾空格'); row[col] = after; trimmed++; }
        }
      }
      if (doCase && typeof row[cfg.caseField] === 'string' && row[cfg.caseField] !== '') {
        const before = row[cfg.caseField];
        let after = before;
        if (cfg.caseMode === 'upper') after = before.toUpperCase();
        else if (cfg.caseMode === 'title') after = before.replace(/\b\w/g, s => s.toUpperCase()).replace(/\s+/g, ' ');
        else after = before.toLowerCase();
        if (after !== before) {
          mergeChange(meta, cfg.caseField, before, after, 'case', cfg.caseMode === 'upper' ? '统一大写' : cfg.caseMode === 'title' ? '统一词首大写' : '统一小写');
          row[cfg.caseField] = after; cased++;
        }
      }
      if (doDate) {
        const field = cfg.dateField;
        if (!isMissingVal(row[field])) {
          const before = row[field];
          const iso = normalizeDateValue(before);
          if (iso && iso !== before) {
            mergeChange(meta, field, before, iso, 'date', '日期标准化 YYYY-MM-DD');
            row[field] = iso; dates++;
          } else if (!iso) invalidDates++;
        }
      }
      const n = Object.keys(meta.changes).length;
      if (n) { meta.rowStatus = 'modified'; totalChanged += n; }
      rows.push(row); metas.push(meta);
    }
    return {
      columns: cols.slice(), rows, metas,
      stats: { trimmed, cased, datesNormalized: dates, invalidDates, changedCells: totalChanged }
    };
  }

  function evalFilterCondition(row, cond) {
    const v = row[cond.field];
    const op = cond.op || '==';
    const target = cond.value;
    if (op === 'is_empty') return isMissingVal(v);
    if (op === 'not_empty') return !isMissingVal(v);
    if (isMissingVal(v)) return false;
    if (['>', '>=', '<', '<='].includes(op)) {
      const a = toNum(v), b = toNum(target);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      if (op === '>') return a > b;
      if (op === '>=') return a >= b;
      if (op === '<') return a < b;
      return a <= b;
    }
    if (op === 'contains') return String(v).toLowerCase().includes(String(target == null ? '' : target).toLowerCase());
    if (op === 'not_contains') return !String(v).toLowerCase().includes(String(target == null ? '' : target).toLowerCase());
    if (op === '!=') {
      if (isNumericLike(v) && isNumericLike(target)) return toNum(v) !== toNum(target);
      return String(v).trim() !== String(target == null ? '' : target).trim();
    }
    if (isNumericLike(v) && isNumericLike(target)) return toNum(v) === toNum(target);
    return String(v).trim() === String(target == null ? '' : target).trim();
  }

  function execFilter(input, cfg) {
    const conditions = (cfg.conditions || []).filter(c => c && c.field && input.columns.includes(c.field));
    const logic = cfg.logic === 'OR' ? 'OR' : 'AND';
    const rows = [], metas = [], perCond = conditions.map(() => 0);
    let dropped = 0;
    for (const row of input.rows) {
      let pass = conditions.length === 0 ? true : logic === 'AND';
      conditions.forEach((cond, idx) => {
        const r = evalFilterCondition(row, cond);
        if (r) perCond[idx]++;
        if (logic === 'AND') pass = pass && r; else pass = pass || r;
      });
      if (pass) { rows.push(Object.assign({}, row)); metas.push(blankMeta('kept')); }
      else dropped++;
    }
    return {
      columns: input.columns.slice(), rows, metas,
      stats: { kept: rows.length, dropped, logic, conditions: clone(conditions), perCondition: perCond }
    };
  }

  function execDerive(input, cfg) {
    const specs = (cfg.columns || []).filter(c => c && String(c.name || '').trim() !== '');
    const outCols = input.columns.slice();
    const compiled = [], errorDetails = [], newCols = [];
    specs.forEach((spec, idx) => {
      const name = String(spec.name || '').trim();
      if (!/^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(name) || name.startsWith('__')) {
        const err = `第 ${idx + 1} 个派生列名「${name}」不合法`;
        errorDetails.push({ name, expr: spec.expr, error: err, index: idx });
        compiled.push({ name: null, ast: null, error: err, index: idx }); return;
      }
      if (!outCols.includes(name)) { outCols.push(name); newCols.push(name); }
      try {
        compiled.push({ name, ast: parseExpr(spec.expr), error: null, index: idx, expr: spec.expr });
      } catch (e) {
        const err = `「${name}」公式错误：${e.message}`;
        errorDetails.push({ name, expr: spec.expr, error: err, index: idx });
        compiled.push({ name, ast: null, error: err, index: idx, expr: spec.expr });
      }
    });
    const rows = [], metas = [];
    let errors = 0;
    for (const src of input.rows) {
      const row = Object.assign({}, src);
      const meta = blankMeta('kept');
      for (const c of compiled) {
        if (c.error) {
          if (c.name) row[c.name] = null;
          errors++; continue;
        }
        try {
          const val = evalAst(c.ast, row);
          const normalized = typeof val === 'number' ? (Number.isFinite(val) ? round(val, 8) : null) : (val === undefined ? null : val);
          const existed = Object.prototype.hasOwnProperty.call(row, c.name);
          const before = existed ? row[c.name] : '∅';
          if (!existed || before !== normalized) {
            mergeChange(meta, c.name, before, normalized, 'derive', '公式派生');
          }
          row[c.name] = normalized;
        } catch (e) {
          errors++;
          if (!errorDetails.some(d => d.index === c.index)) {
            errorDetails.push({ name: c.name, expr: c.expr, error: `「${c.name}」计算失败：${e.message}`, index: c.index });
          }
          row[c.name] = null;
        }
      }
      if (Object.keys(meta.changes).length) meta.rowStatus = 'modified';
      rows.push(row); metas.push(meta);
    }
    return {
      columns: outCols, rows, metas,
      stats: { derivedColumns: newCols, specs: clone(specs), errors, errorDetails, expressions: compiled.map(c => ({ name: c.name, expr: c.expr, error: c.error })) }
    };
  }

  function execJoin(input, cfg, tables) {
    const table = tables[cfg.rightTable];
    if (!table) {
      return {
        columns: input.columns.slice(), rows: input.rows.map(r => Object.assign({}, r)), metas: input.rows.map(() => blankMeta('kept')),
        stats: { error: `维表 ${cfg.rightTable || '未选择'} 不存在`, matchedLeftRows: 0, unmatchedLeft: 0, rightMatches: 0, joinType: cfg.type || 'left' }
      };
    }
    const leftCols = input.columns, rightCols = table.columns;
    const leftKey = leftCols.includes(cfg.leftKey) ? cfg.leftKey : leftCols[0];
    const rightKey = rightCols.includes(cfg.rightKey) ? cfg.rightKey : rightCols[0];
    const joinType = cfg.type === 'inner' ? 'inner' : 'left';
    const map = new Map();
    for (const r of table.rows) {
      const k = normKey(r[rightKey]);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    const addedCols = [];
    rightCols.forEach(c => {
      if (c === rightKey) return;
      let name = leftCols.includes(c) ? `${c}_right` : c;
      if (leftCols.includes(name) || addedCols.includes(name)) name = `${name}_2`;
      addedCols.push(name);
    });
    const outCols = leftCols.concat(addedCols);
    const rows = [], metas = [];
    let matchedLeftRows = 0, unmatchedLeft = 0, rightMatches = 0;
    for (const l of input.rows) {
      const matches = map.get(normKey(l[leftKey])) || [];
      if (matches.length) {
        matchedLeftRows++;
        for (const r of matches) {
          rightMatches++;
          const row = Object.assign({}, l);
          const meta = blankMeta('joined');
          addedCols.forEach((col, idx) => {
            const rCol = rightCols.filter(c => c !== rightKey)[idx];
            const val = r[rCol] === undefined ? null : r[rCol];
            row[col] = val;
            mergeChange(meta, col, '∅', val, 'join', '维表关联');
          });
          rows.push(row); metas.push(meta);
        }
      } else {
        unmatchedLeft++;
        if (joinType === 'left') {
          const row = Object.assign({}, l);
          const meta = blankMeta('unmatched');
          addedCols.forEach((col, idx) => {
            row[col] = null;
            mergeChange(meta, col, '∅', null, 'unmatched', '未匹配维表');
          });
          rows.push(row); metas.push(meta);
        }
      }
    }
    return {
      columns: outCols, rows, metas,
      stats: {
        rightTable: cfg.rightTable, joinType, leftKey, rightKey, addedColumns: addedCols,
        matchedLeftRows, unmatchedLeft, rightMatches, rightRowCount: table.rows.length
      }
    };
  }

  function groupValueFor(row, key) {
    if (key.endsWith('::month')) {
      const src = key.slice(0, -7);
      const iso = normalizeDateValue(row[src]);
      return iso ? iso.slice(0, 7) : (isMissingVal(row[src]) ? 'NULL' : String(row[src]));
    }
    return row[key];
  }

  function execGroup(input, cfg) {
    const cand = cfg.groupBy || [];
    const groupKeys = [];
    const groupCols = [];
    cand.forEach(k => {
      if (k.endsWith('::month')) {
        const src = k.slice(0, -7);
        if (input.columns.includes(src)) { groupKeys.push(k); groupCols.push(`${src}_month`); }
      } else if (input.columns.includes(k) && !groupKeys.includes(k)) {
        groupKeys.push(k); groupCols.push(k);
      }
    });
    if (!groupKeys.length && input.columns.length) { groupKeys.push(input.columns[0]); groupCols.push(input.columns[0]); }
    let aggs = (cfg.aggs || []).filter(a => a && AGG_FNS.includes(String(a.fn || '').toUpperCase()));
    if (!aggs.length) aggs = [{ fn: 'COUNT', field: input.columns[0] || '*', alias: 'row_count' }];
    const cleanAggs = aggs.map((a, idx) => {
      const fn = String(a.fn).toUpperCase();
      const field = a.field && input.columns.includes(a.field) ? a.field : (input.columns[0] || '*');
      let alias = String(a.alias || '').trim() || `${fn.toLowerCase()}_${field}`;
      return { fn, field, alias, idx };
    });
    const usedAliases = new Set(groupCols);
    cleanAggs.forEach(a => {
      let alias = a.alias;
      if (!/^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(alias)) alias = `agg_${a.idx + 1}`;
      let base = alias, n = 2;
      while (usedAliases.has(alias)) alias = `${base}_${n++}`;
      usedAliases.add(alias); a.alias = alias;
    });
    const groups = new Map();
    for (const row of input.rows) {
      const vals = groupKeys.map(k => groupValueFor(row, k));
      const sig = JSON.stringify(vals);
      if (!groups.has(sig)) groups.set(sig, { keyVals: vals, rows: [] });
      groups.get(sig).rows.push(row);
    }
    const rows = [], metas = [];
    for (const g of groups.values()) {
      const row = {}, meta = blankMeta('aggregate');
      groupCols.forEach((c, i) => { row[c] = g.keyVals[i] === undefined ? null : g.keyVals[i]; });
      for (const a of cleanAggs) {
        let val = null;
        if (a.fn === 'COUNT') {
          val = a.field === '*' ? g.rows.length : g.rows.reduce((acc, r) => acc + (isMissingVal(r[a.field]) ? 0 : 1), 0);
        } else {
          const rawVals = g.rows.map(r => r[a.field]).filter(v => !isMissingVal(v));
          const nums = rawVals.map(toNum).filter(Number.isFinite);
          if (a.fn === 'SUM') val = nums.length ? round(nums.reduce((x, y) => x + y, 0), 2) : null;
          else if (a.fn === 'AVG') val = nums.length ? round(nums.reduce((x, y) => x + y, 0) / nums.length, 2) : null;
          else if (a.fn === 'MIN') val = nums.length ? Math.min(...nums) : (rawVals.length ? rawVals.slice().sort()[0] : null);
          else if (a.fn === 'MAX') val = nums.length ? Math.max(...nums) : (rawVals.length ? rawVals.slice().sort().slice(-1)[0] : null);
        }
        row[a.alias] = val;
        mergeChange(meta, a.alias, '—', val, 'group', `${a.fn} 聚合`);
      }
      rows.push(row); metas.push(meta);
    }
    return {
      columns: groupCols.concat(cleanAggs.map(a => a.alias)), rows, metas,
      stats: { groupKeys, groupCols, aggs: cleanAggs.map(a => ({ fn: a.fn, field: a.field, alias: a.alias })), groups: rows.length, inputRows: input.rows.length }
    };
  }

  function evaluateDQ(rows, tables, assertionsCfg) {
    const flagsByRow = [];
    for (let i = 0; i < rows.length; i++) flagsByRow.push({});
    const total = rows.length;
    const enabledCfg = assertionsCfg || {};
    const results = [];
    const defsByKey = {};
    DQ_DEFS.forEach(d => { defsByKey[d.key] = d; });

    function addFlag(i, col, reason) {
      if (!col) return;
      if (!flagsByRow[i][col]) flagsByRow[i][col] = reason;
    }
    function finish(key, valid, extra, flagger) {
      const def = defsByKey[key];
      const passRate = total ? (valid / total) * 100 : 0;
      const failed = total - valid;
      const enabled = enabledCfg[key] !== false && Object.prototype.hasOwnProperty.call(enabledCfg, key) ? !!enabledCfg[key] : false;
      return Object.assign({
        key, label: def.label, short: def.short, desc: def.desc,
        enabled, valid, total, failed, passRate: round(passRate, 2),
        passed: enabled ? (total > 0 && failed === 0) : null
      }, extra || {});
    }

    // 1. order_id uniqueness
    {
      const seen = new Set(); let valid = 0;
      const idCol = 'order_id';
      rows.forEach((row, i) => {
        const k = normKey(row[idCol]);
        if (k !== '' && !seen.has(k)) { seen.add(k); valid++; }
        else { addFlag(i, idCol, k === '' ? '主键缺失' : `重复主键 ${k}`); }
      });
      results.push(finish('uniqueOrderId', valid, { unique: seen.size, duplicates: total - seen.size, passRate: total ? round(seen.size / total * 100, 2) : 0 }, null));
    }
    // 2. amount > 0
    {
      let valid = 0;
      rows.forEach((row, i) => {
        const n = toNum(row.amount);
        if (Number.isFinite(n) && n > 0) valid++;
        else addFlag(i, 'amount', Number.isFinite(n) ? `金额需大于 0（当前 ${row.amount}）` : '金额缺失或非数值');
      });
      results.push(finish('amountPositive', valid));
    }
    // 3. critical fields non-missing
    {
      let valid = 0; const present = CRITICAL_FIELDS.filter(c => rows.length === 0 || Object.prototype.hasOwnProperty.call(rows[0], c) || true);
      rows.forEach((row, i) => {
        let ok = true;
        CRITICAL_FIELDS.forEach(col => {
          if (isMissingVal(row[col])) { ok = false; addFlag(i, col, '关键字段缺失'); }
        });
        if (ok) valid++;
      });
      results.push(finish('noMissing', valid, { missingRate: total ? round((total - valid) / total * 100, 2) : 0 }));
    }
    // 4. ISO date
    {
      let valid = 0;
      rows.forEach((row, i) => {
        if (isIsoDate(row.order_date)) valid++;
        else addFlag(i, 'order_date', isMissingVal(row.order_date) ? '日期缺失' : `日期非 ISO：${row.order_date}`);
      });
      results.push(finish('isoDate', valid));
    }
    // 5. amount cap
    {
      let valid = 0;
      rows.forEach((row, i) => {
        const n = toNum(row.amount);
        if (Number.isFinite(n) && n <= 50000) valid++;
        else addFlag(i, 'amount', Number.isFinite(n) ? `超出大额阈值 50,000（${row.amount}）` : '金额缺失或非数值');
      });
      results.push(finish('amountMax', valid, { threshold: 50000 }));
    }
    // 6. region lookup
    {
      const dim = tables && tables.dim_regions;
      const dimCols = dim ? dim.columns : [];
      const codeKey = dimCols.includes('region_code') ? 'region_code' : (dimCols[0] || 'region_code');
      const codes = new Set((dim ? dim.rows : []).map(r => normKey(r[codeKey])));
      let valid = 0;
      rows.forEach((row, i) => {
        const code = normKey(row.region_code);
        if (code !== '' && codes.has(code)) valid++;
        else addFlag(i, 'region_code', `未匹配 dim_regions（${row.region_code == null ? 'NULL' : row.region_code}）`);
      });
      results.push(finish('regionMatched', valid, { dimCount: codes.size }));
    }
    const enabledAll = results.filter(r => r.enabled);
    const failedAll = enabledAll.filter(r => r.passed === false);
    const overallPass = enabledAll.length > 0 && failedAll.length === 0;
    const minPassRate = enabledAll.length ? Math.min(...enabledAll.map(r => r.passRate)) : 0;
    return {
      assertions: results, enabledCount: enabledAll.length, passedCount: enabledAll.length - failedAll.length,
      failedCount: failedAll.length, overallPass, minPassRate: round(minPassRate, 2), rowsFlagged: flagsByRow
    };
  }

  /* ------------------------------ quality health ------------------------------ */
  function analyzeQuality(rows, columns) {
    const total = rows.length;
    const crit = CRITICAL_FIELDS.filter(c => columns.includes(c));
    let missingCells = 0, invalidAmount = 0, badDate = 0, nonPaid = 0, huge = 0;
    const issueRows = new Set();
    const ids = new Set();
    let dupExtras = 0;
    rows.forEach((row, i) => {
      crit.forEach(c => { if (isMissingVal(row[c])) { missingCells++; issueRows.add(i); } });
      if (columns.includes('order_id')) {
        const k = normKey(row.order_id);
        if (k !== '') { if (ids.has(k)) { dupExtras++; issueRows.add(i); } else ids.add(k); }
      }
      if (columns.includes('amount') && !isMissingVal(row.amount)) {
        const n = toNum(row.amount);
        if (!Number.isFinite(n) || n <= 0) { invalidAmount++; issueRows.add(i); }
        else if (n > 50000) { huge++; }
      }
      if (columns.includes('order_date') && !isMissingVal(row.order_date) && !isIsoDate(row.order_date)) {
        badDate++; issueRows.add(i);
      }
      if (columns.includes('status') && !isMissingVal(row.status) && String(row.status).trim().toLowerCase() !== 'paid') {
        nonPaid++; issueRows.add(i);
      }
    });
    const issues = missingCells + dupExtras + invalidAmount + badDate + nonPaid;
    const breakdown = { missingCells, duplicateRows: dupExtras, invalidAmount, badDate, nonPaid, hugeAmounts: huge, issueRows: issueRows.size };
    return {
      total, issues, breakdown,
      level: issues === 0 ? 'good' : 'bad',
      label: issues === 0 ? 'OK' : `${issues} 异常`,
      details: issues === 0
        ? (huge ? `核心清洗规则通过（仍有 ${huge} 笔大额待风控复核）` : '核心质量检查全部通过')
        : `缺失 ${missingCells} · 重复 ${dupExtras} · 异常金额 ${invalidAmount} · 脏日期 ${badDate} · 非 paid ${nonPaid}`
    };
  }

  /* ------------------------------ topological pipeline runner ------------------------------ */
  function topoSort(state) {
    const nodes = state.nodes, edges = state.edges;
    const indeg = new Map(), out = new Map();
    nodes.forEach(n => { indeg.set(n.id, 0); out.set(n.id, []); });
    edges.forEach(e => {
      if (!indeg.has(e.from) || !indeg.has(e.to)) return;
      indeg.set(e.to, indeg.get(e.to) + 1);
      out.get(e.from).push(e.to);
    });
    const queue = nodes.filter(n => indeg.get(n.id) === 0).map(n => n.id);
    const order = [];
    while (queue.length) {
      const id = queue.shift(); order.push(id);
      for (const to of out.get(id)) {
        indeg.set(to, indeg.get(to) - 1);
        if (indeg.get(to) === 0) queue.push(to);
      }
    }
    return { order, hasCycle: order.length !== nodes.length };
  }

  function runPipeline(state) {
    const t0 = performance.now();
    const topo = topoSort(state);
    const results = {};
    const nodeById = new Map(state.nodes.map(n => [n.id, n]));
    if (topo.hasCycle) return { results, order: topo.order, hasCycle: true, totalMs: performance.now() - t0, validEdges: false };

    for (const id of topo.order) {
      const node = nodeById.get(id);
      const t1 = performance.now();
      const incoming = state.edges.find(e => e.to === id);
      const upstream = incoming ? results[incoming.from] : null;
      const baseInput = upstream ? {
        columns: upstream.columns.slice(),
        rows: upstream.rows.map(r => Object.assign({}, r)),
        inputColumns: upstream.columns.slice()
      } : { columns: [], rows: [], inputColumns: [] };
      let out = null, healthOverride = null, dq = null, inputCols = baseInput.columns, inputRows = baseInput.rows.length;
      let specialLabel = null;

      if (node.type === 'source') {
        const table = state.tables[node.config.table];
        if (!table) {
          out = { columns: ['error'], rows: [{ error: `数据源 ${node.config.table || '未选择'} 不存在` }], metas: [blankMeta('kept')], stats: { error: 'missing table' } };
        } else {
          inputCols = table.columns.slice(); inputRows = table.rows.length;
          out = {
            columns: table.columns.slice(),
            rows: table.rows.map(r => Object.assign({}, r)),
            metas: table.rows.map(() => blankMeta('source')),
            stats: { table: node.config.table, tableSource: table.source, fileName: table.fileName, label: table.label }
          };
        }
      } else if (!incoming && node.type !== 'source') {
        out = { columns: [], rows: [], metas: [], stats: { emptyInput: true } };
        healthOverride = { level: 'warn', label: '未连接', details: '当前节点没有上游输入连线', breakdown: { issueRows: 0 } };
      } else if (node.type === 'dedup') out = execDedup(baseInput, node.config);
      else if (node.type === 'fill') out = execFill(baseInput, node.config);
      else if (node.type === 'clean') out = execClean(baseInput, node.config);
      else if (node.type === 'filter') out = execFilter(baseInput, node.config);
      else if (node.type === 'derive') out = execDerive(baseInput, node.config);
      else if (node.type === 'join') out = execJoin(baseInput, node.config, state.tables);
      else if (node.type === 'group') out = execGroup(baseInput, node.config);
      else if (node.type === 'dq') {
        out = { columns: inputCols.slice(), rows: baseInput.rows.map(r => Object.assign({}, r)), metas: baseInput.rows.map((_, i) => ({ changes: {}, rowStatus: 'kept', dqFlags: {} })), stats: {} };
        dq = evaluateDQ(out.rows, state.tables, node.config.assertions);
        dq.rowsFlagged.forEach((f, i) => { if (out.metas[i]) out.metas[i].dqFlags = f; });
        out.stats = { assertions: dq.assertions, enabledCount: dq.enabledCount, passedCount: dq.passedCount, failedCount: dq.failedCount, overallPass: dq.overallPass, minPassRate: dq.minPassRate };
        if (dq.enabledCount === 0) healthOverride = { level: 'warn', label: '未配置', details: '尚未启用任何数据质量断言', breakdown: { issueRows: 0 } };
        else healthOverride = {
          level: dq.overallPass ? 'good' : 'bad', label: dq.overallPass ? 'PASS' : 'FAIL',
          details: `${dq.passedCount}/${dq.enabledCount} 条断言通过 · 最弱通过率 ${dq.minPassRate}%`,
          breakdown: { issueRows: dq.assertions.find(a => a.enabled && a.passed === false)?.failed || 0 }
        };
      } else out = { columns: inputCols.slice(), rows: baseInput.rows.map(r => Object.assign({}, r)), metas: baseInput.rows.map(() => blankMeta('kept')), stats: {} };

      const inputColumnsForDiff = inputCols;
      if (!healthOverride) {
        const quality = analyzeQuality(out.rows, out.columns);
        if (node.type === 'join' && out.stats && out.stats.unmatchedLeft > 0 && quality.issues === 0) {
          healthOverride = { level: 'warn', label: `${out.stats.unmatchedLeft} 未匹配`, details: `LEFT JOIN 后仍有 ${out.stats.unmatchedLeft} 行未命中右侧维表`, breakdown: quality.breakdown };
        } else healthOverride = quality;
      }
      const outRows = out.rows.length;
      const rootRows = node.type === 'source' ? outRows : (upstream ? upstream.rootRows : inputRows);
      const addedCols = out.columns.filter(c => !inputColumnsForDiff.includes(c));
      let changesCount = 0;
      (out.metas || []).forEach(m => { changesCount += Object.keys(m.changes || {}).length; });
      const durationMs = performance.now() - t1;
      results[id] = {
        id, type: node.type, name: node.name,
        columns: out.columns,
        rows: out.rows,
        metas: out.metas || [],
        inputColumns: inputColumnsForDiff,
        inputRows,
        outputRows: outRows,
        rootRows,
        delta: outRows - inputRows,
        stepRetention: inputRows ? round(outRows / inputRows * 100, 1) : 0,
        retention: rootRows ? round(outRows / rootRows * 100, 1) : 0,
        health: healthOverride,
        dq,
        stats: out.stats || {},
        durationMs,
        changesCount,
        addedColumns: addedCols,
        upstreamId: incoming ? incoming.from : null,
        tableKey: node.type === 'source' ? node.config.table : null
      };
    }

    const activeTerminals = topo.order.filter(id => !state.edges.some(e => e.from === id));
    const dqTerminal = activeTerminals.find(id => nodeById.get(id).type === 'dq');
    const anyDq = topo.order.find(id => nodeById.get(id).type === 'dq');
    const finalNodeId = dqTerminal || activeTerminals[activeTerminals.length - 1] || anyDq || topo.order[topo.order.length - 1] || null;
    const totalMs = performance.now() - t0;
    return { results, order: topo.order, hasCycle: false, totalMs, finalNodeId, terminals: activeTerminals };
  }

  function getFinalOutput(run) {
    if (!run || !run.results) return null;
    return run.finalNodeId ? run.results[run.finalNodeId] : null;
  }

  /* ------------------------------ graph edit validation ------------------------------ */
  function wouldCreateCycle(nodes, edges, from, to) {
    if (from === to) return true;
    // Does `to` already reach `from`? Adding from -> to would close a cycle.
    const adj = new Map(nodes.map(n => [n.id, []]));
    edges.forEach(e => { if (adj.has(e.from)) adj.get(e.from).push(e.to); });
    const stack = [to], seen = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (cur === from) return true;
      if (seen.has(cur)) continue;
      seen.add(cur);
      (adj.get(cur) || []).forEach(x => stack.push(x));
    }
    return false;
  }

  function connectEdge(state, from, to, options) {
    const opts = options || {};
    const fn = state.nodes.find(n => n.id === from), tn = state.nodes.find(n => n.id === to);
    if (!fn || !tn) return { ok: false, error: '节点不存在' };
    if (from === to) return { ok: false, error: '不能将节点连接到自身' };
    if (tn.type === 'source') return { ok: false, error: 'Source 数据源节点不能有上游输入' };
    if (!opts.allowMultipleOut && state.edges.some(e => e.from === from && e.to === to)) return { ok: false, error: '这两个节点之间已经存在连线' };
    if (wouldCreateCycle(state.nodes, state.edges, from, to)) return { ok: false, error: '检测到环路：该连线会形成循环依赖，已阻止' };
    // Replace existing incoming edge(s) so every non-source node has exactly one upstream.
    state.edges = state.edges.filter(e => e.to !== to);
    const edge = { id: uid('edge'), from, to };
    state.edges.push(edge);
    return { ok: true, edge };
  }

  function createNode(state, type, upstreamNodeId) {
    const selected = state.nodes.find(n => n.id === upstreamNodeId);
    const upRes = selected && state.run && state.run.results[selected.id];
    let cols = upRes ? upRes.columns : null;
    let tableName = null;
    if (type === 'source') { cols = state.tables.raw_orders.columns; tableName = 'raw_orders'; }
    else if (selected && selected.type === 'source') { tableName = selected.config.table; if (state.tables[tableName]) cols = state.tables[tableName].columns; }
    else if (selected) {
      const tn = state.nodes.find(n => n.id === selected.id);
      if (tn && tn.type === 'join') tableName = tn.config.rightTable;
    }
    const node = {
      id: uid(type), type, name: TYPES[type].label, x: 40, y: 96,
      config: makeConfig(type, cols, tableName)
    };
    state.nodes.push(node);
    let insertedBetween = null, connected = false;
    if (selected && type !== 'source') {
      const outEdge = state.edges.find(e => e.from === selected.id);
      if (outEdge) {
        const targetId = outEdge.to;
        const res = connectEdge(state, selected.id, node.id, { allowMultipleOut: false });
        if (res.ok) {
          const res2 = connectEdge(state, node.id, targetId, { allowMultipleOut: false });
          if (res2.ok) { insertedBetween = targetId; connected = true; }
        }
      } else {
        const res = connectEdge(state, selected.id, node.id, { allowMultipleOut: false });
        connected = res.ok;
      }
    }
    return { node, connected, insertedBetween };
  }

  function deleteNodeFromState(state, nodeId) {
    const node = state.nodes.find(n => n.id === nodeId);
    if (!node) return { ok: false };
    const incoming = state.edges.find(e => e.to === nodeId);
    const outgoing = state.edges.filter(e => e.from === nodeId);
    state.nodes = state.nodes.filter(n => n.id !== nodeId);
    state.edges = state.edges.filter(e => e.from !== nodeId && e.to !== nodeId);
    let bridged = 0;
    if (incoming && outgoing.length) {
      for (const oe of outgoing) {
        if (oe.to === incoming.from) continue;
        const r = connectEdge(state, incoming.from, oe.to, { allowMultipleOut: false });
        if (r.ok) bridged++;
      }
    }
    return { ok: true, bridged };
  }

  function autoLayout(state) {
    const topo = topoSort(state);
    const nodeById = new Map(state.nodes.map(n => [n.id, n]));
    const level = new Map();
    const incoming = new Map(state.nodes.map(n => [n.id, []]));
    state.edges.forEach(e => { if (incoming.has(e.to)) incoming.get(e.to).push(e.from); });
    const visiting = new Set();
    function calc(id) {
      if (level.has(id)) return level.get(id);
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const inc = incoming.get(id) || [];
      const lv = inc.length ? Math.max(...inc.map(p => calc(p) + 1)) : 0;
      visiting.delete(id); level.set(id, lv); return lv;
    }
    state.nodes.forEach(n => calc(n.id));
    const byLevel = new Map();
    topo.order.forEach(id => {
      const lv = level.get(id) || 0;
      if (!byLevel.has(lv)) byLevel.set(lv, []);
      byLevel.get(lv).push(id);
    });
    // Nodes in a cycle (should not occur) still get sensible positions.
    state.nodes.forEach(n => { if (!level.has(n.id)) { level.set(n.id, 0); if (!byLevel.has(0)) byLevel.set(0, []); byLevel.get(0).push(n.id); } });
    let maxCount = 1;
    byLevel.forEach(arr => { maxCount = Math.max(maxCount, arr.length); });
    const centerY = 118;
    const maxLevel = Math.max(...Array.from(level.values()), 0);
    byLevel.forEach((ids, lv) => {
      ids.forEach((id, idx) => {
        const n = nodeById.get(id);
        n.x = 28 + lv * 170;
        n.y = Math.round(centerY + (idx - (ids.length - 1) / 2) * 118);
      });
    });
    return { maxLevel, maxCount };
  }

  /* ------------------------------ exports ------------------------------ */
  const Core = {
    NODE_W, NODE_H, TYPES, DQ_DEFS, CRITICAL_FIELDS, FILL_MODES, FILTER_OPS, AGG_FNS,
    pad2, round, clone, normKey, isMissingVal, toNum, isNumericLike, padValue, uid,
    normalizeDateValue, isIsoDate,
    parseCSV, serializeCSV,
    tokenizeExpr, parseExpr, evalAst, evaluateExpr, FUNCTIONS,
    generateDemoTables, makeDefaultPipeline, makeConfig, defaultFillRules, defaultAssertions,
    execDedup, execFill, execClean, execFilter, execDerive, execJoin, execGroup, evaluateDQ, analyzeQuality,
    topoSort, runPipeline, getFinalOutput, wouldCreateCycle, connectEdge, createNode, deleteNodeFromState, autoLayout
  };

  if (typeof window !== 'undefined') window.DataPipeCore = Core;
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
})();