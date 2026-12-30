// expr.js — Safe recursive-descent expression parser & evaluator (zero eval/Function)
import { clamp, lerp, lerpVec, hashString, noise3 } from './core.js';

function tokenize(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let s = '';
      while (i < n && /[0-9.]/.test(src[i])) s += src[i++];
      if (i < n && (src[i] === 'e' || src[i] === 'E')) {
        s += src[i++];
        if (src[i] === '+' || src[i] === '-') s += src[i++];
        while (i < n && /[0-9]/.test(src[i])) s += src[i++];
      }
      tokens.push({ t: 'num', v: parseFloat(s) });
      continue;
    }
    // Strings
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      let s = '';
      while (i < n && src[i] !== q) {
        if (src[i] === '\\' && i + 1 < n) {
          i++;
          s += src[i] === 'n' ? '\n' : src[i] === 't' ? '\t' : src[i];
        } else {
          s += src[i];
        }
        i++;
      }
      if (i < n) i++;
      tokens.push({ t: 'str', v: s });
      continue;
    }
    // Identifiers (including Unicode for Chinese layer names if referenced unquoted, though usually quoted)
    if (/[a-zA-Z_$]/.test(ch)) {
      let s = '';
      while (i < n && /[a-zA-Z0-9_$]/.test(src[i])) s += src[i++];
      tokens.push({ t: 'id', v: s });
      continue;
    }
    // Multi-char operators
    const tri = src.slice(i, i + 3);
    if (tri === '===' || tri === '!==') { tokens.push({ t: 'op', v: tri }); i += 3; continue; }
    const duo = src.slice(i, i + 2);
    if (['<=', '>=', '==', '!=', '&&', '||'].includes(duo)) { tokens.push({ t: 'op', v: duo }); i += 2; continue; }
    if ('+-*/%<>=!?:.,()[]{}'.includes(ch)) { tokens.push({ t: 'op', v: ch }); i++; continue; }
    throw new Error(`无法识别的字符 "${ch}" (位置 ${i + 1})`);
  }
  return tokens;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }
  peek(offset = 0) { return this.tokens[this.pos + offset] || null; }
  next() { return this.tokens[this.pos++] || null; }
  match(type, val) {
    const tk = this.peek();
    if (tk && tk.t === type && (val === undefined || tk.v === val)) {
      this.pos++;
      return tk;
    }
    return null;
  }
  expect(type, val) {
    const tk = this.next();
    if (!tk || tk.t !== type || (val !== undefined && tk.v !== val)) {
      throw new Error(`语法错误：预期 "${val ?? type}"，实际为 "${tk ? tk.v : '结尾'}"`);
    }
    return tk;
  }
  parseProgram() {
    let last = null;
    while (this.pos < this.tokens.length) {
      if (this.match('op', ';')) continue;
      // Optional `const/let/var x = expr`
      const pk = this.peek();
      if (pk && pk.t === 'id' && (pk.v === 'var' || pk.v === 'let' || pk.v === 'const')) {
        this.next();
        const name = this.expect('id').v;
        this.expect('op', '=');
        const val = this.parseTernary();
        last = { type: 'assign', name, val };
      } else {
        const expr = this.parseTernary();
        if (expr.type === 'id' && this.match('op', '=')) {
          const val = this.parseTernary();
          last = { type: 'assign', name: expr.name, val };
        } else {
          last = expr;
        }
      }
      this.match('op', ';');
      if (this.pos < this.tokens.length && last) {
        if (!this._stmts) this._stmts = [];
        this._stmts.push(last);
        last = null;
      }
    }
    if (this._stmts && this._stmts.length) {
      if (last) this._stmts.push(last);
      return { type: 'block', body: this._stmts };
    }
    return last || { type: 'lit', v: 0 };
  }
  parseTernary() {
    let cond = this.parseOr();
    if (this.match('op', '?')) {
      const a = this.parseTernary();
      this.expect('op', ':');
      const b = this.parseTernary();
      return { type: 'ternary', cond, a, b };
    }
    return cond;
  }
  parseOr() {
    let left = this.parseAnd();
    while (this.match('op', '||')) left = { type: 'bin', op: '||', left, right: this.parseAnd() };
    return left;
  }
  parseAnd() {
    let left = this.parseEq();
    while (this.match('op', '&&')) left = { type: 'bin', op: '&&', left, right: this.parseEq() };
    return left;
  }
  parseEq() {
    let left = this.parseRel();
    while (true) {
      const op = this.match('op', '===') || this.match('op', '!==') || this.match('op', '==') || this.match('op', '!=');
      if (!op) break;
      left = { type: 'bin', op: op.v, left, right: this.parseRel() };
    }
    return left;
  }
  parseRel() {
    let left = this.parseAdd();
    while (true) {
      const op = this.match('op', '<=') || this.match('op', '>=') || this.match('op', '<') || this.match('op', '>');
      if (!op) break;
      left = { type: 'bin', op: op.v, left, right: this.parseAdd() };
    }
    return left;
  }
  parseAdd() {
    let left = this.parseMul();
    while (true) {
      const op = this.match('op', '+') || this.match('op', '-');
      if (!op) break;
      left = { type: 'bin', op: op.v, left, right: this.parseMul() };
    }
    return left;
  }
  parseMul() {
    let left = this.parseUnary();
    while (true) {
      const op = this.match('op', '*') || this.match('op', '/') || this.match('op', '%');
      if (!op) break;
      left = { type: 'bin', op: op.v, left, right: this.parseUnary() };
    }
    return left;
  }
  parseUnary() {
    const op = this.match('op', '-') || this.match('op', '+') || this.match('op', '!');
    if (op) return { type: 'un', op: op.v, arg: this.parseUnary() };
    return this.parsePostfix();
  }
  parsePostfix() {
    let node = this.parsePrimary();
    while (true) {
      if (this.match('op', '.')) {
        const id = this.expect('id').v;
        node = { type: 'member', obj: node, prop: id };
      } else if (this.match('op', '[')) {
        const idx = this.parseTernary();
        this.expect('op', ']');
        node = { type: 'index', obj: node, idx };
      } else if (this.match('op', '(')) {
        const args = [];
        if (!this.match('op', ')')) {
          do {
            args.push(this.parseTernary());
          } while (this.match('op', ','));
          this.expect('op', ')');
        }
        node = { type: 'call', callee: node, args };
      } else {
        break;
      }
    }
    return node;
  }
  parsePrimary() {
    const tk = this.peek();
    if (!tk) throw new Error('表达式意外结束');
    if (tk.t === 'num' || tk.t === 'str') { this.next(); return { type: 'lit', v: tk.v }; }
    if (tk.t === 'id') {
      this.next();
      if (tk.v === 'true') return { type: 'lit', v: true };
      if (tk.v === 'false') return { type: 'lit', v: false };
      if (tk.v === 'null') return { type: 'lit', v: null };
      return { type: 'id', name: tk.v };
    }
    if (this.match('op', '(')) {
      const e = this.parseTernary();
      this.expect('op', ')');
      return e;
    }
    if (this.match('op', '[')) {
      const items = [];
      if (!this.match('op', ']')) {
        do {
          items.push(this.parseTernary());
        } while (this.match('op', ','));
        this.expect('op', ']');
      }
      return { type: 'arr', items };
    }
    throw new Error(`意外符号 "${tk.v}"`);
  }
}

const astCache = new Map();
export function parseExpression(src) {
  const key = String(src || '').trim();
  if (!key) return null;
  if (astCache.has(key)) return astCache.get(key);
  const tokens = tokenize(key);
  const ast = new Parser(tokens).parseProgram();
  if (astCache.size > 400) astCache.clear();
  astCache.set(key, ast);
  return ast;
}

// Vector-aware arithmetic helpers
function toVal(v) {
  if (v && typeof v === 'object' && v.__propRef) return v.evalAt(v.defaultTime);
  if (v && typeof v === 'object' && v.__compVal !== undefined) return v.__compVal;
  return v;
}

function vecBinOp(a, b, fn) {
  a = toVal(a);
  b = toVal(b);
  if (Array.isArray(a) && Array.isArray(b)) {
    const len = Math.max(a.length, b.length);
    const out = new Array(len);
    for (let i = 0; i < len; i++) out[i] = fn(Number(a[i] ?? 0), Number(b[i] ?? 0));
    return out;
  }
  if (Array.isArray(a)) return a.map(x => fn(Number(x), Number(b)));
  if (Array.isArray(b)) return b.map(x => fn(Number(a), Number(x)));
  return fn(Number(a), Number(b));
}

function addVal(a, b) {
  a = toVal(a); b = toVal(b);
  if (typeof a === 'string' || typeof b === 'string') return String(a) + String(b);
  return vecBinOp(a, b, (x, y) => x + y);
}
function subVal(a, b) { return vecBinOp(a, b, (x, y) => x - y); }
function mulVal(a, b) { return vecBinOp(a, b, (x, y) => x * y); }
function divVal(a, b) { return vecBinOp(a, b, (x, y) => y === 0 ? 0 : x / y); }
function modVal(a, b) { return vecBinOp(a, b, (x, y) => y === 0 ? 0 : x % y); }

function makePropRef(comp, layer, propPath, ctx, evaluator) {
  return {
    __propRef: true,
    comp,
    layer,
    propPath,
    defaultTime: ctx.time,
    evalAt(t) {
      return evaluator(comp, layer, propPath, Number(t), ctx);
    },
    valueAtTime(t) {
      return evaluator(comp, layer, propPath, Number(t), ctx);
    },
  };
}

function makeLayerRef(comp, layer, ctx, evaluator) {
  return {
    __layerRef: true,
    name: layer.name,
    layer,
    get transform() {
      const ref = (sub) => makePropRef(comp, layer, `transform.${sub}`, ctx, evaluator);
      return {
        __group: true,
        layer,
        base: 'transform',
        get anchor() { return ref('anchor'); },
        get anchorPoint() { return ref('anchor'); },
        get position() { return ref('position'); },
        get scale() { return ref('scale'); },
        get rotation() { return ref('rotation'); },
        get rotationX() { return ref('rotationX'); },
        get xRotation() { return ref('rotationX'); },
        get rotationY() { return ref('rotationY'); },
        get yRotation() { return ref('rotationY'); },
        get rotationZ() { return ref('rotation'); },
        get zRotation() { return ref('rotation'); },
        get opacity() { return ref('opacity'); },
      };
    },
    get position() { return makePropRef(comp, layer, 'transform.position', ctx, evaluator); },
    get rotation() { return makePropRef(comp, layer, 'transform.rotation', ctx, evaluator); },
    get scale() { return makePropRef(comp, layer, 'transform.scale', ctx, evaluator); },
    get opacity() { return makePropRef(comp, layer, 'transform.opacity', ctx, evaluator); },
    get anchor() { return makePropRef(comp, layer, 'transform.anchor', ctx, evaluator); },
    get data() {
      return makeDynamicGroup(comp, layer, 'data', layer.data, ctx, evaluator);
    },
    effect(nameOrIdx) {
      const fx = typeof nameOrIdx === 'number'
        ? layer.effects[nameOrIdx]
        : layer.effects.find(e => e.type === nameOrIdx || e.name === nameOrIdx);
      if (!fx) return { __empty: true };
      const idx = layer.effects.indexOf(fx);
      return makeDynamicGroup(comp, layer, `effects.${idx}`, fx, ctx, evaluator);
    },
  };
}

function makeDynamicGroup(comp, layer, prefix, obj, ctx, evaluator) {
  return new Proxy({ __group: true, __prefix: prefix, __obj: obj }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop !== 'string') return undefined;
      if (!obj || !(prop in obj)) return 0;
      const val = obj[prop];
      if (val && typeof val === 'object' && 'value' in val && 'keyframes' in val) {
        return makePropRef(comp, layer, `${prefix}.${prop}`, ctx, evaluator);
      }
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        return makeDynamicGroup(comp, layer, `${prefix}.${prop}`, val, ctx, evaluator);
      }
      return val;
    },
  });
}

function evalRangeMap(t, tMin, tMax, vMin, vMax, easeFn) {
  t = Number(toVal(t));
  tMin = Number(toVal(tMin));
  tMax = Number(toVal(tMax));
  const a = toVal(vMin ?? 0);
  const b = toVal(vMax ?? 1);
  if (Math.abs(tMax - tMin) < 1e-8) return t >= tMax ? b : a;
  let u = clamp((t - tMin) / (tMax - tMin), 0, 1);
  u = easeFn(u);
  return lerpVec(a, b, u);
}

// Compute wiggle deterministically
function computeWiggle(freq, amp, octaves, ampMult, t, seedBase, baseVal) {
  const f = Number(toVal(freq)) || 0;
  const a = Number(toVal(amp)) || 0;
  const oct = Math.max(1, Math.min(5, Math.floor(Number(toVal(octaves)) || 1)));
  const mult = Number(toVal(ampMult)) || 0.5;
  const tt = Number(toVal(t));
  if (Array.isArray(baseVal)) {
    return baseVal.map((v, i) => {
      let sum = 0, curA = a, curF = f;
      for (let o = 0; o < oct; o++) {
        sum += noise3(tt * curF, (i + 1) * 17.3, o * 9.7, seedBase) * curA;
        curA *= mult;
        curF *= 2.03;
      }
      return v + sum;
    });
  }
  let sum = 0, curA = a, curF = f;
  for (let o = 0; o < oct; o++) {
    sum += noise3(tt * curF, 3.17, o * 11.3, seedBase) * curA;
    curA *= mult;
    curF *= 2.03;
  }
  return Number(baseVal) + sum;
}

// Evaluate loopOut / loopIn against keyframe evaluator
function evalLoop(mode, numKeyframes, isOut, ctx) {
  const prop = ctx.prop;
  const kfs = prop?.keyframes;
  if (!kfs || kfs.length < 2) return ctx.keyframeValue;
  const sorted = [...kfs].sort((a, b) => a.t - b.t);
  const m = String(toVal(mode || 'cycle')).toLowerCase();
  const n = sorted.length;
  const count = numKeyframes > 0 ? Math.min(n, Math.floor(numKeyframes)) : n;
  if (count < 2) return ctx.keyframeValue;

  const firstIdx = isOut ? n - count : 0;
  const lastIdx = isOut ? n - 1 : count - 1;
  const t0 = sorted[firstIdx].t;
  const t1 = sorted[lastIdx].t;
  const dur = t1 - t0;
  if (dur <= 1e-6) return ctx.keyframeValue;

  const t = ctx.time;
  if (isOut && t <= t1) return ctx.keyframeValue;
  if (!isOut && t >= t0) return ctx.keyframeValue;

  const delta = isOut ? (t - t1) : (t0 - t);
  const cycles = Math.floor(delta / dur);
  const phase = delta % dur;

  let sampleT = t;
  if (m === 'cycle') {
    sampleT = isOut ? (t0 + phase) : (t1 - phase);
    return ctx.evalKeyframeAt(sampleT);
  }
  if (m === 'pingpong') {
    const rev = (cycles % 2) === 0;
    sampleT = isOut ? (rev ? t1 - phase : t0 + phase) : (rev ? t0 + phase : t1 - phase);
    return ctx.evalKeyframeAt(sampleT);
  }
  if (m === 'offset') {
    const v0 = sorted[firstIdx].v;
    const v1 = sorted[lastIdx].v;
    const diff = isOut ? subVal(v1, v0) : subVal(v0, v1);
    sampleT = isOut ? (t0 + phase) : (t1 - phase);
    return addVal(ctx.evalKeyframeAt(sampleT), mulVal(diff, cycles + 1));
  }
  if (m === 'continue') {
    const eps = 0.002;
    const vt = isOut ? ctx.evalKeyframeAt(t1) : ctx.evalKeyframeAt(t0);
    const vp = isOut ? ctx.evalKeyframeAt(t1 - eps) : ctx.evalKeyframeAt(t0 + eps);
    const slope = divVal(subVal(vt, vp), isOut ? eps : -eps);
    return addVal(vt, mulVal(slope, t - (isOut ? t1 : t0)));
  }
  return ctx.keyframeValue;
}

const MATH_FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  abs: Math.abs, sqrt: Math.sqrt, pow: Math.pow,
  min: Math.min, max: Math.max,
  floor: Math.floor, ceil: Math.ceil, round: Math.round,
  exp: Math.exp, log: Math.log, sign: Math.sign,
  PI: Math.PI, E: Math.E,
};

export function evaluateExpression(src, ctx, propEvaluator) {
  const ast = parseExpression(src);
  if (!ast) return ctx.keyframeValue;

  const env = Object.create(null);
  const seedBase = hashString(`${ctx.layer?.id || 'L'}:${ctx.propPath || 'P'}`);

  const builtins = {
    time: ctx.time,
    value: ctx.keyframeValue,
    index: ctx.layerIndex ?? 0,
    Math: MATH_FUNCS,
    thisLayer: makeLayerRef(ctx.comp, ctx.layer, ctx, propEvaluator),
    thisComp: {
      __compRef: true,
      width: ctx.comp?.width || 1280,
      height: ctx.comp?.height || 720,
      duration: ctx.comp?.duration || 15,
      frameDuration: 1 / (ctx.comp?.fps || 30),
      layer(nameOrIdx) {
        const arg = toVal(nameOrIdx);
        let target = null;
        if (typeof arg === 'number') target = ctx.comp?.layers[Math.round(arg)];
        else target = ctx.comp?.layers.find(l => l.name === arg || l.id === arg);
        if (!target) throw new Error(`找不到图层 "${arg}"`);
        return makeLayerRef(ctx.comp, target, ctx, propEvaluator);
      },
    },
    wiggle: (freq = 2, amp = 1, octaves = 1, ampMult = 0.5, t = ctx.time) =>
      computeWiggle(freq, amp, octaves, ampMult, t, seedBase, ctx.keyframeValue),
    linear: (t, a, b, c, d) => {
      if (d === undefined) return evalRangeMap(t, 0, 1, a, b, u => u);
      return evalRangeMap(t, a, b, c, d, u => u);
    },
    ease: (t, a, b, c, d) => {
      if (d === undefined) return evalRangeMap(t, 0, 1, a, b, u => u * u * (3 - 2 * u));
      return evalRangeMap(t, a, b, c, d, u => u * u * (3 - 2 * u));
    },
    easeIn: (t, a, b, c, d) => {
      if (d === undefined) return evalRangeMap(t, 0, 1, a, b, u => u * u);
      return evalRangeMap(t, a, b, c, d, u => u * u);
    },
    easeOut: (t, a, b, c, d) => {
      if (d === undefined) return evalRangeMap(t, 0, 1, a, b, u => 1 - (1 - u) * (1 - u));
      return evalRangeMap(t, a, b, c, d, u => 1 - (1 - u) * (1 - u));
    },
    loopOut: (mode = 'cycle', n = 0) => evalLoop(mode, n, true, ctx),
    loopIn: (mode = 'cycle', n = 0) => evalLoop(mode, n, false, ctx),
    valueAtTime: (t) => ctx.evalFinalAt(Number(toVal(t))),
    clamp: (x, a, b) => clamp(Number(toVal(x)), Number(toVal(a)), Number(toVal(b))),
    lerp: (a, b, t) => lerpVec(toVal(a), toVal(b), Number(toVal(t))),
    degreesToRadians: d => Number(toVal(d)) * Math.PI / 180,
    radiansToDegrees: r => Number(toVal(r)) * 180 / Math.PI,
    length: (a, b) => {
      const va = toVal(a);
      const vb = b !== undefined ? toVal(b) : null;
      if (Array.isArray(va)) {
        if (Array.isArray(vb)) return Math.hypot(...va.map((x, i) => x - (vb[i] ?? 0)));
        return Math.hypot(...va);
      }
      return vb !== null ? Math.abs(va - vb) : Math.abs(va);
    },
    ...MATH_FUNCS,
  };

  function evalNode(node) {
    switch (node.type) {
      case 'lit': return node.v;
      case 'arr': return node.items.map(it => toVal(evalNode(it)));
      case 'id':
        if (node.name in env) return env[node.name];
        if (node.name in builtins) return builtins[node.name];
        throw new Error(`未定义变量 "${node.name}"`);
      case 'assign': {
        const val = toVal(evalNode(node.val));
        env[node.name] = val;
        return val;
      }
      case 'block': {
        let res = 0;
        for (const stmt of node.body) res = evalNode(stmt);
        return res;
      }
      case 'un': {
        const a = toVal(evalNode(node.arg));
        if (node.op === '-') return Array.isArray(a) ? a.map(x => -x) : -Number(a);
        if (node.op === '+') return Array.isArray(a) ? a.map(x => +x) : +Number(a);
        if (node.op === '!') return !a;
        return a;
      }
      case 'bin': {
        if (node.op === '&&') return toVal(evalNode(node.left)) && toVal(evalNode(node.right));
        if (node.op === '||') return toVal(evalNode(node.left)) || toVal(evalNode(node.right));
        const l = evalNode(node.left);
        const r = evalNode(node.right);
        switch (node.op) {
          case '+': return addVal(l, r);
          case '-': return subVal(l, r);
          case '*': return mulVal(l, r);
          case '/': return divVal(l, r);
          case '%': return modVal(l, r);
          case '<': return toVal(l) < toVal(r);
          case '<=': return toVal(l) <= toVal(r);
          case '>': return toVal(l) > toVal(r);
          case '>=': return toVal(l) >= toVal(r);
          case '==': return toVal(l) == toVal(r);
          case '!=': return toVal(l) != toVal(r);
          case '===': return toVal(l) === toVal(r);
          case '!==': return toVal(l) !== toVal(r);
        }
        return 0;
      }
      case 'ternary':
        return toVal(evalNode(node.cond)) ? evalNode(node.a) : evalNode(node.b);
      case 'member': {
        const rawObj = evalNode(node.obj);
        if (rawObj && rawObj.__propRef && node.prop === 'valueAtTime') {
          return (t) => rawObj.valueAtTime(toVal(t));
        }
        if (rawObj && rawObj.__propRef && node.prop === 'value') {
          return rawObj.evalAt(rawObj.defaultTime);
        }
        if (rawObj && rawObj.__compRef) return rawObj[node.prop];
        if (rawObj && rawObj.__layerRef) return rawObj[node.prop];
        if (rawObj && rawObj.__group) return rawObj[node.prop];
        const obj = toVal(rawObj);
        if (obj === MATH_FUNCS) return MATH_FUNCS[node.prop];
        if (Array.isArray(obj)) {
          const map = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3, length: 'length' };
          const idx = map[node.prop];
          if (idx === 'length') return obj.length;
          if (idx !== undefined) return obj[idx] ?? 0;
        }
        if (obj && typeof obj === 'object') return obj[node.prop];
        return 0;
      }
      case 'index': {
        const obj = toVal(evalNode(node.obj));
        const idx = toVal(evalNode(node.idx));
        if (Array.isArray(obj)) return obj[Math.floor(Number(idx))] ?? 0;
        if (obj && typeof obj === 'object') return obj[idx];
        return 0;
      }
      case 'call': {
        let fn;
        let thisArg = null;
        if (node.callee.type === 'member') {
          thisArg = evalNode(node.callee.obj);
          const prop = node.callee.prop;
          if (thisArg && typeof thisArg === 'object' && typeof thisArg[prop] === 'function') {
            fn = thisArg[prop];
          } else if (thisArg === MATH_FUNCS) {
            fn = MATH_FUNCS[prop];
          }
        } else {
          fn = evalNode(node.callee);
        }
        if (typeof fn !== 'function') throw new Error('调用目标不是函数');
        const args = node.args.map(a => toVal(evalNode(a)));
        return fn.apply(thisArg, args);
      }
    }
    return 0;
  }

  return toVal(evalNode(ast));
}
