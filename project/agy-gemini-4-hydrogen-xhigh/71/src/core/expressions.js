/**
 * Safe, deterministic After-Effects-style Expression Engine.
 * Supports:
 * - time, value, index, thisComp, thisLayer, transform.*, effect(...)(...), material.*, extrude.*
 * - deterministic wiggle(freq, amp, octaves, ampMult, t)
 * - loopOut("cycle" | "pingpong" | "offset" | "continue", numKeyframes)
 * - linear(t, a, b, c, d), ease(t, a, b, c, d), clamp(v, lo, hi)
 * - Cross-layer & same-layer property references + vector indexing [0]/[1]/[2] / .x/.y/.z
 * - valueAtTime(t) with cycle detection and clear Chinese error messages
 */

import { clamp, hashStr, lerp, lerpVec, smoothstep, wiggleNoise } from './math.js';
import { evalKeyframedProperty, sortKeyframes } from './keyframes.js';

// --- Tokenizer ---

function tokenize(code) {
  const tokens = [];
  let i = 0;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '/' && code[i + 1] === '/') {
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(code[i + 1] || ''))) {
      let start = i;
      while (i < n && /[0-9.]/.test(code[i])) i++;
      if ((code[i] === 'e' || code[i] === 'E') && /[0-9+-]/.test(code[i + 1] || '')) {
        i++;
        if (code[i] === '+' || code[i] === '-') i++;
        while (i < n && /[0-9]/.test(code[i])) i++;
      }
      tokens.push({ type: 'num', val: parseFloat(code.slice(start, i)) });
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      let s = '';
      while (i < n && code[i] !== q) {
        if (code[i] === '\\' && i + 1 < n) {
          i++;
          s += code[i++];
        } else {
          s += code[i++];
        }
      }
      if (i >= n) throw new Error('表达式字符串未闭合');
      i++;
      tokens.push({ type: 'str', val: s });
      continue;
    }
    if (/[A-Za-z_$\u4e00-\u9fff]/.test(ch)) {
      let start = i;
      while (i < n && /[A-Za-z0-9_$\u4e00-\u9fff]/.test(code[i])) i++;
      const word = code.slice(start, i);
      tokens.push({ type: 'id', val: word });
      continue;
    }
    const two = code.slice(i, i + 2);
    const three = code.slice(i, i + 3);
    if (three === '===' || three === '!==') {
      tokens.push({ type: 'op', val: three });
      i += 3;
      continue;
    }
    if (['<=', '>=', '==', '!=', '&&', '||', '**'].includes(two)) {
      tokens.push({ type: 'op', val: two });
      i += 2;
      continue;
    }
    if ('+-*/%()[]{},.;?:<>='.includes(ch)) {
      tokens.push({ type: 'punc', val: ch });
      i++;
      continue;
    }
    throw new Error(`无法识别的字符: "${ch}"`);
  }
  return tokens;
}

// --- Recursive Descent AST Parser ---

const astCache = new Map();

function parseExpression(code) {
  const cached = astCache.get(code);
  if (cached) return cached;

  const tokens = tokenize(code);
  let pos = 0;
  const peek = (off = 0) => tokens[pos + off] || null;
  const consume = () => tokens[pos++];
  const match = (type, val) => {
    const t = peek();
    if (t && t.type === type && (val === undefined || t.val === val)) {
      pos++;
      return t;
    }
    return null;
  };
  const expect = (type, val) => {
    const m = match(type, val);
    if (!m) {
      const got = peek();
      throw new Error(`语法错误: 期望 "${val || type}"，实际为 "${got ? got.val : '结束'}"`);
    }
    return m;
  };

  function parseProgram() {
    let last = null;
    while (pos < tokens.length) {
      // Allow optional `let`/`const`/`var` assignment statements
      const t0 = peek();
      if (t0 && t0.type === 'id' && ['let', 'const', 'var'].includes(t0.val)) {
        consume();
        const name = expect('id').val;
        expect('punc', '=');
        const init = parseTernary();
        last = { type: 'assign', name, expr: init };
      } else {
        const expr = parseTernary();
        if (expr.type === 'id' && match('punc', '=')) {
          last = { type: 'assign', name: expr.name, expr: parseTernary() };
        } else {
          last = expr;
        }
      }
      while (match('punc', ';'));
      if (pos < tokens.length) {
        last = { type: 'seq', prev: last, next: parseProgram() };
        break;
      }
    }
    return last || { type: 'num', val: 0 };
  }

  function parseTernary() {
    const cond = parseOr();
    if (match('punc', '?')) {
      const thenExpr = parseTernary();
      expect('punc', ':');
      const elseExpr = parseTernary();
      return { type: 'ternary', cond, thenExpr, elseExpr };
    }
    return cond;
  }

  function parseOr() {
    let left = parseAnd();
    while (match('op', '||')) left = { type: 'bin', op: '||', left, right: parseAnd() };
    return left;
  }

  function parseAnd() {
    let left = parseEq();
    while (match('op', '&&')) left = { type: 'bin', op: '&&', left, right: parseEq() };
    return left;
  }

  function parseEq() {
    let left = parseRel();
    while (true) {
      const op = match('op', '==') || match('op', '!=') || match('op', '===') || match('op', '!==');
      if (!op) break;
      left = { type: 'bin', op: op.val, left, right: parseRel() };
    }
    return left;
  }

  function parseRel() {
    let left = parseAdd();
    while (true) {
      const op = match('punc', '<') || match('punc', '>') || match('op', '<=') || match('op', '>=');
      if (!op) break;
      left = { type: 'bin', op: op.val, left, right: parseAdd() };
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    while (true) {
      const op = match('punc', '+') || match('punc', '-');
      if (!op) break;
      left = { type: 'bin', op: op.val, left, right: parseMul() };
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    while (true) {
      const op = match('punc', '*') || match('punc', '/') || match('punc', '%') || match('op', '**');
      if (!op) break;
      left = { type: 'bin', op: op.val, left, right: parseUnary() };
    }
    return left;
  }

  function parseUnary() {
    const op = match('punc', '-') || match('punc', '+') || match('punc', '!');
    if (op) return { type: 'unary', op: op.val, arg: parseUnary() };
    return parsePostfix();
  }

  function parsePostfix() {
    let node = parsePrimary();
    while (true) {
      if (match('punc', '.')) {
        const prop = expect('id').val;
        node = { type: 'member', obj: node, prop };
      } else if (match('punc', '[')) {
        const idx = parseTernary();
        expect('punc', ']');
        node = { type: 'index', obj: node, idx };
      } else if (match('punc', '(')) {
        const args = [];
        if (!match('punc', ')')) {
          do {
            args.push(parseTernary());
          } while (match('punc', ','));
          expect('punc', ')');
        }
        node = { type: 'call', callee: node, args };
      } else {
        break;
      }
    }
    return node;
  }

  function parsePrimary() {
    const t = peek();
    if (!t) throw new Error('表达式意外结束');
    if (t.type === 'num') { consume(); return { type: 'num', val: t.val }; }
    if (t.type === 'str') { consume(); return { type: 'str', val: t.val }; }
    if (t.type === 'id') {
      consume();
      if (t.val === 'true') return { type: 'bool', val: true };
      if (t.val === 'false') return { type: 'bool', val: false };
      return { type: 'id', name: t.val };
    }
    if (match('punc', '[')) {
      const items = [];
      if (!match('punc', ']')) {
        do {
          items.push(parseTernary());
        } while (match('punc', ','));
        expect('punc', ']');
      }
      return { type: 'arr', items };
    }
    if (match('punc', '(')) {
      const expr = parseTernary();
      expect('punc', ')');
      return expr;
    }
    throw new Error(`意外的符号: "${t.val}"`);
  }

  const ast = parseProgram();
  if (astCache.size > 500) astCache.clear();
  astCache.set(code, ast);
  return ast;
}

// --- Vector-aware arithmetic helpers ---

function vecBinary(op, a, b) {
  const isArrA = Array.isArray(a);
  const isArrB = Array.isArray(b);
  if (isArrA || isArrB) {
    const len = Math.max(isArrA ? a.length : 0, isArrB ? b.length : 0);
    const out = new Array(len);
    for (let i = 0; i < len; i++) {
      const va = isArrA ? (a[i] ?? 0) : a;
      const vb = isArrB ? (b[i] ?? 0) : b;
      out[i] = scalarBinary(op, va, vb);
    }
    return out;
  }
  return scalarBinary(op, a, b);
}

function scalarBinary(op, a, b) {
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return b === 0 ? 0 : a / b;
    case '%': return b === 0 ? 0 : a % b;
    case '**': return Math.pow(a, b);
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    case '>=': return a >= b;
    case '==': return a == b; // eslint-disable-line eqeqeq
    case '===': return a === b;
    case '!=': return a != b; // eslint-disable-line eqeqeq
    case '!==': return a !== b;
    default: return 0;
  }
}

// --- Property Reference Proxy ---

function resolveLayerPropByPath(comp, layer, propPath) {
  if (!layer) return null;
  if (propPath.startsWith('transform.')) {
    const key = propPath.slice('transform.'.length);
    return layer.transform?.[key] || null;
  }
  if (propPath.startsWith('material.')) {
    const key = propPath.slice('material.'.length);
    return layer.mesh3d?.material?.[key] || null;
  }
  if (propPath.startsWith('extrude.')) {
    const key = propPath.slice('extrude.'.length);
    return layer.mesh3d?.extrude?.[key] || null;
  }
  if (propPath.startsWith('text.')) {
    const key = propPath.slice('text.'.length);
    return layer.text?.[key] || null;
  }
  if (propPath.startsWith('camera.')) {
    const key = propPath.slice('camera.'.length);
    return layer.camera?.[key] || null;
  }
  if (propPath.startsWith('light.')) {
    const key = propPath.slice('light.'.length);
    return layer.light?.[key] || null;
  }
  if (propPath.startsWith('field.')) {
    const key = propPath.slice('field.'.length);
    return layer.field?.[key] || null;
  }
  return layer[propPath] || null;
}

/**
 * Evaluates a property (keyframe + optional expression) with full cycle detection!
 */
export function evaluateProperty(comp, layer, propPath, propObj, t, options = {}, visited = new Set()) {
  if (!propObj) return 0;
  const key = `${comp?.id || 'c'}:${layer?.id || 'l'}:${propPath}`;

  // Determine if spatial position
  const evalOpts = {
    isSpatial: options.isSpatial ?? propPath === 'transform.position',
    isShapePath: options.isShapePath ?? propPath.endsWith('.path'),
  };

  const baseEval = evalKeyframedProperty(propObj, t, evalOpts);
  const baseVal = baseEval.value;

  if (!propObj.expression?.enabled || !propObj.expression.code?.trim()) {
    if (propObj.expression) propObj.expression.error = null;
    return baseVal;
  }

  if (visited.has(key)) {
    propObj.expression.error = '循环引用：表达式直接或间接引用了自身';
    return baseVal;
  }

  const nextVisited = new Set(visited);
  nextVisited.add(key);

  try {
    const ast = parseExpression(propObj.expression.code);
    const val = evalAST(ast, {
      comp,
      layer,
      propPath,
      propObj,
      t,
      baseVal,
      evalOpts,
      visited: nextVisited,
      locals: Object.create(null),
    });
    const finalVal = unwrapPropVal(val, t, nextVisited);
    propObj.expression.error = null;
    return coerceResultShape(finalVal, baseVal);
  } catch (err) {
    propObj.expression.error = err?.message || '表达式求值失败';
    return baseVal;
  }
}

function coerceResultShape(val, fallback) {
  if (typeof fallback === 'number') {
    if (Array.isArray(val)) return Number(val[0]) || 0;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }
  if (Array.isArray(fallback)) {
    if (typeof val === 'number') {
      return fallback.map(() => (Number.isFinite(val) ? val : 0));
    }
    if (Array.isArray(val)) {
      return fallback.map((fb, idx) => {
        const n = Number(val[idx]);
        return Number.isFinite(n) ? n : fb;
      });
    }
  }
  return val ?? fallback;
}

class PropRef {
  constructor(comp, layer, propPath, propObj, t, visited) {
    this.comp = comp;
    this.layer = layer;
    this.propPath = propPath;
    this.propObj = propObj;
    this.t = t;
    this.visited = visited;
  }
  evalAt(targetT) {
    return evaluateProperty(this.comp, this.layer, this.propPath, this.propObj, targetT, {}, this.visited);
  }
  get value() {
    return this.evalAt(this.t);
  }
}

function unwrapPropVal(v, t, visited) {
  if (v instanceof PropRef) return v.evalAt(t);
  return v;
}

function makeLayerProxy(comp, targetLayer, t, visited) {
  if (!targetLayer) throw new Error('找不到目标图层');
  const makeGroup = (prefix, keys) => {
    const g = {};
    for (const k of keys) {
      const pObj = resolveLayerPropByPath(comp, targetLayer, `${prefix}.${k}`);
      if (pObj) g[k] = new PropRef(comp, targetLayer, `${prefix}.${k}`, pObj, t, visited);
    }
    return g;
  };
  return {
    __layer: targetLayer,
    name: targetLayer.name,
    index: (comp.layers?.indexOf(targetLayer) ?? 0) + 1,
    inPoint: targetLayer.inPoint ?? 0,
    outPoint: targetLayer.outPoint ?? comp.duration ?? 15,
    transform: makeGroup('transform', ['anchor', 'position', 'scale', 'rotation', 'opacity']),
    material: makeGroup('material', ['baseColor', 'metallic', 'roughness', 'emissiveColor', 'emissiveIntensity', 'opacity']),
    extrude: makeGroup('extrude', ['depth', 'bevelWidth', 'bevelDepth', 'bendAngle', 'twistAngle']),
    camera: makeGroup('camera', ['position', 'target', 'fov', 'focusDistance', 'aperture']),
    light: makeGroup('light', ['color', 'intensity', 'position', 'target']),
    field: makeGroup('field', ['strength', 'radius', 'frequency', 'position']),
    effect: (name) => {
      const eff = (targetLayer.effects || []).find((e) => e.name === name || e.type === name);
      if (!eff) throw new Error(`图层 "${targetLayer.name}" 中未找到效果 "${name}"`);
      return (paramName) => {
        const pObj = eff.params?.[paramName];
        if (!pObj) throw new Error(`效果 "${name}" 中未找到参数 "${paramName}"`);
        return new PropRef(comp, targetLayer, `effect.${eff.id}.${paramName}`, pObj, t, visited);
      };
    },
  };
}

function evalLoopOut(propObj, t, type = 'cycle', numKeyframes = 0, options = {}) {
  const kfs = propObj?.keyframes || [];
  if (kfs.length < 2) return evalKeyframedProperty(propObj, t, options).value;
  sortKeyframes(propObj);
  const last = kfs[kfs.length - 1];
  if (t <= last.time) return evalKeyframedProperty(propObj, t, options).value;

  const startIdx = numKeyframes > 0 ? Math.max(0, kfs.length - 1 - numKeyframes) : 0;
  const first = kfs[startIdx];
  const span = last.time - first.time;
  if (span <= 1e-6) return last.value;

  const elapsed = t - first.time;
  const cycles = Math.floor(elapsed / span);
  const rem = elapsed - cycles * span;
  const mode = String(type || 'cycle').toLowerCase();

  if (mode === 'pingpong') {
    const sampleT = (cycles % 2 === 1) ? (last.time - rem) : (first.time + rem);
    return evalKeyframedProperty(propObj, sampleT, options).value;
  }
  if (mode === 'offset') {
    const base = evalKeyframedProperty(propObj, first.time + rem, options).value;
    const delta = vecBinary('-', last.value, first.value);
    const totalOffset = vecBinary('*', delta, cycles);
    return vecBinary('+', base, totalOffset);
  }
  if (mode === 'continue') {
    const eps = 1e-3;
    const v1 = evalKeyframedProperty(propObj, last.time, options).value;
    const v0 = evalKeyframedProperty(propObj, Math.max(first.time, last.time - eps), options).value;
    const vel = vecBinary('/', vecBinary('-', v1, v0), eps);
    return vecBinary('+', last.value, vecBinary('*', vel, t - last.time));
  }
  // cycle
  return evalKeyframedProperty(propObj, first.time + rem, options).value;
}

function evalAST(node, ctx) {
  switch (node.type) {
    case 'num': return node.val;
    case 'str': return node.val;
    case 'bool': return node.val;
    case 'seq': {
      evalAST(node.prev, ctx);
      return evalAST(node.next, ctx);
    }
    case 'assign': {
      const val = unwrapPropVal(evalAST(node.expr, ctx), ctx.t, ctx.visited);
      ctx.locals[node.name] = val;
      return val;
    }
    case 'arr':
      return node.items.map((it) => unwrapPropVal(evalAST(it, ctx), ctx.t, ctx.visited));
    case 'unary': {
      const v = unwrapPropVal(evalAST(node.arg, ctx), ctx.t, ctx.visited);
      if (node.op === '-') return vecBinary('*', -1, v);
      if (node.op === '!') return !v;
      return v;
    }
    case 'ternary': {
      const c = unwrapPropVal(evalAST(node.cond, ctx), ctx.t, ctx.visited);
      return c ? evalAST(node.thenExpr, ctx) : evalAST(node.elseExpr, ctx);
    }
    case 'bin': {
      if (node.op === '&&') {
        const l = unwrapPropVal(evalAST(node.left, ctx), ctx.t, ctx.visited);
        return l ? unwrapPropVal(evalAST(node.right, ctx), ctx.t, ctx.visited) : l;
      }
      if (node.op === '||') {
        const l = unwrapPropVal(evalAST(node.left, ctx), ctx.t, ctx.visited);
        return l ? l : unwrapPropVal(evalAST(node.right, ctx), ctx.t, ctx.visited);
      }
      const l = unwrapPropVal(evalAST(node.left, ctx), ctx.t, ctx.visited);
      const r = unwrapPropVal(evalAST(node.right, ctx), ctx.t, ctx.visited);
      return vecBinary(node.op, l, r);
    }
    case 'id': {
      const n = node.name;
      if (n in ctx.locals) return ctx.locals[n];
      if (n === 'time') return ctx.t;
      if (n === 'value') return ctx.baseVal;
      if (n === 'index') return (ctx.comp?.layers?.indexOf(ctx.layer) ?? 0) + 1;
      if (n === 'PI') return Math.PI;
      if (n === 'Math') return Math;
      if (n === 'thisLayer') return makeLayerProxy(ctx.comp, ctx.layer, ctx.t, ctx.visited);
      if (n === 'thisComp') {
        return {
          width: ctx.comp?.width || 1920,
          height: ctx.comp?.height || 1080,
          duration: ctx.comp?.duration || 15,
          frameDuration: 1 / (ctx.comp?.fps || 60),
          layer: (nameOrIdx) => {
            if (!ctx.comp?.layers) throw new Error('合成中没有图层');
            let target = null;
            if (typeof nameOrIdx === 'number') {
              target = ctx.comp.layers[nameOrIdx - 1];
            } else {
              target = ctx.comp.layers.find((l) => l.name === nameOrIdx || l.id === nameOrIdx);
            }
            if (!target) throw new Error(`找不到图层 "${nameOrIdx}"`);
            return makeLayerProxy(ctx.comp, target, ctx.t, ctx.visited);
          },
        };
      }
      // Implicit thisLayer shortcuts (transform, material, extrude, camera, light, effect)
      const selfProxy = makeLayerProxy(ctx.comp, ctx.layer, ctx.t, ctx.visited);
      if (n in selfProxy) return selfProxy[n];

      // Built-in functions
      if (n === 'wiggle') {
        return (freq = 2, amp = 10, octaves = 1, ampMult = 0.5, sampleT = ctx.t) => {
          const seedBase = hashStr(`${ctx.layer?.id || 'l'}:${ctx.propPath}`);
          if (Array.isArray(ctx.baseVal)) {
            return ctx.baseVal.map((v, idx) => v + wiggleNoise(sampleT, freq, amp, octaves, ampMult, seedBase + idx * 7919));
          }
          return (Number(ctx.baseVal) || 0) + wiggleNoise(sampleT, freq, amp, octaves, ampMult, seedBase);
        };
      }
      if (n === 'loopOut') {
        return (type = 'cycle', numKeys = 0) => evalLoopOut(ctx.propObj, ctx.t, type, numKeys, ctx.evalOpts);
      }
      if (n === 'linear') {
        return (v, a, b, c, d) => {
          if (b === a) return v < a ? c : d;
          const u = clamp((v - a) / (b - a), 0, 1);
          return lerpVec(c, d, u);
        };
      }
      if (n === 'ease' || n === 'easeIn' || n === 'easeOut') {
        return (v, a, b, c, d) => {
          if (b === a) return v < a ? c : d;
          let u = clamp((v - a) / (b - a), 0, 1);
          if (n === 'ease') u = smoothstep(0, 1, u);
          else if (n === 'easeIn') u = u * u;
          else u = 1 - (1 - u) * (1 - u);
          return lerpVec(c, d, u);
        };
      }
      if (n === 'clamp') {
        return (v, lo, hi) => Array.isArray(v) ? v.map((x, i) => clamp(x, Array.isArray(lo) ? lo[i] : lo, Array.isArray(hi) ? hi[i] : hi)) : clamp(v, lo, hi);
      }
      if (n === 'valueAtTime') {
        return (targetT) => evaluateProperty(ctx.comp, ctx.layer, ctx.propPath, ctx.propObj, targetT, ctx.evalOpts, ctx.visited);
      }
      if (n in Math && typeof Math[n] === 'function') {
        return (...args) => Math[n](...args);
      }
      throw new Error(`未定义的标识符: "${n}"`);
    }
    case 'member': {
      const obj = evalAST(node.obj, ctx);
      if (obj instanceof PropRef) {
        if (node.prop === 'valueAtTime') {
          return (targetT) => obj.evalAt(targetT);
        }
        if (node.prop === 'value') {
          return obj.value;
        }
        const val = obj.value;
        if (Array.isArray(val)) {
          if (node.prop === 'x' || node.prop === 'r') return val[0];
          if (node.prop === 'y' || node.prop === 'g') return val[1];
          if (node.prop === 'z' || node.prop === 'b') return val[2] ?? 0;
          if (node.prop === 'length') return val.length;
        }
        return val?.[node.prop];
      }
      if (Array.isArray(obj)) {
        if (node.prop === 'x' || node.prop === 'r') return obj[0];
        if (node.prop === 'y' || node.prop === 'g') return obj[1];
        if (node.prop === 'z' || node.prop === 'b') return obj[2] ?? 0;
        if (node.prop === 'length') return obj.length;
      }
      if (obj && typeof obj === 'object' && node.prop in obj) {
        const res = obj[node.prop];
        if (typeof res === 'function') return res.bind(obj);
        return res;
      }
      throw new Error(`无法访问属性 ".${node.prop}"`);
    }
    case 'index': {
      const obj = unwrapPropVal(evalAST(node.obj, ctx), ctx.t, ctx.visited);
      const idx = unwrapPropVal(evalAST(node.idx, ctx), ctx.t, ctx.visited);
      if (Array.isArray(obj)) return obj[idx | 0] ?? 0;
      throw new Error('索引访问只能用于向量或数组');
    }
    case 'call': {
      const fn = evalAST(node.callee, ctx);
      if (typeof fn !== 'function') throw new Error('调用目标不是函数');
      const args = node.args.map((a) => unwrapPropVal(evalAST(a, ctx), ctx.t, ctx.visited));
      return fn(...args);
    }
    default:
      return 0;
  }
}

export function sampleExpressionCurve(comp, layer, propPath, propObj, tStart, tEnd, steps = 120) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = lerp(tStart, tEnd, i / steps);
    const val = evaluateProperty(comp, layer, propPath, propObj, t);
    pts.push({ t, val });
  }
  return pts;
}
