// 表达式引擎：确定性 wiggle、loopOut、linear/ease、跨图层引用、valueAtTime、依赖求值与循环检测

import { clamp, lerp, lerpArray, deepClone, fbm1, hash1 } from './util.js';
import { evalKeyframes, coerceValue, cloneValue } from './property.js';

const compileCache = new Map();

function compileExpression(code) {
  if (compileCache.has(code)) return compileCache.get(code);
  let body = String(code).replace(/\r\n/g, '\n').trim();
  if (!/\breturn\b/.test(body)) {
    // 找到最后一个顶层语句；若它是表达式则补 return，支持单行与多行
    const stmts = splitTopLevelStatements(body);
    const lastStmt = stmts[stmts.length - 1];
    if (lastStmt) {
      let last = lastStmt.text.trim().replace(/;\s*$/, '');
      const isDecl = /^(var|let|const|if|for|while|function|switch|try|do|throw|return|class)\b/.test(last) || last.endsWith('{') || last.endsWith('}');
      if (!isDecl && last.length > 0) {
        const before = body.slice(0, lastStmt.start);
        body = before + 'return (' + last + ');';
      }
    }
  }
  const fn = new Function('scope', `with (scope) {\n  return (function(){\n${body}\n  }).call(scope);\n}`);
  compileCache.set(code, fn);
  return fn;
}

// 按顶层 ; 或换行切分语句（跳过字符串、注释与括号内部）
function splitTopLevelStatements(code) {
  const stmts = [];
  let depth = 0, start = 0, i = 0;
  const n = code.length;
  const push = (end) => {
    const raw = code.slice(start, end);
    if (raw.trim()) {
      const lead = raw.length - raw.trimStart().length;
      stmts.push({ start: start + lead, end, text: raw.trim() });
    }
  };
  while (i < n) {
    const c = code[i];
    if (c === '"' || c === "'" || c === '`') {
      const q = c; i++;
      while (i < n) { if (code[i] === '\\') { i += 2; continue; } if (code[i] === q) { i++; break; } i++; }
      continue;
    }
    if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { i += 2; while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++; i += 2; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (c === ';' || c === '\n')) {
      push(i);
      start = i + 1;
    }
    i++;
  }
  if (start < n) push(n);
  return stmts;
}

export function createEvalEnv() {
  return { cache: new Map(), stack: [], errors: new Map(), evalTime: 0 };
}

export function clearExprCache(env) {
  if (!env) return;
  env.cache.clear(); env.stack.length = 0; env.errors.clear();
}

function cacheKey(prop, localTime) { return prop.id + '@' + localTime.toFixed(6); }

// 求值一个属性（关键帧 + 表达式），localTime 为该属性所属图层的本地时间
export function evaluateProperty(prop, layer, comp, localTime, env) {
  if (!prop) return 0;
  env = env || createEvalEnv();
  const key = cacheKey(prop, localTime);
  if (env.cache.has(key)) return cloneValue(prop.type, env.cache.get(key));
  const base = evalKeyframes(prop, localTime);
  let result = base;
  if (prop.exprEnabled && prop.expr && prop.expr.trim()) {
    if (env.stack.includes(prop.id)) {
      const msg = '表达式循环引用';
      prop._exprError = msg;
      throw new ExprCycleError(msg);
    }
    env.stack.push(prop.id);
    let cycleError = null;
    try {
      const fn = compileExpression(prop.expr);
      const scope = buildScope(prop, layer, comp, localTime, base, env);
      let out = fn(scope);
      if (out && typeof out === 'object' && out.__isRef) out = out.__raw();
      result = finalizeExprResult(prop.type, out, base);
      prop._exprError = null;
    } catch (e) {
      if (e instanceof ExprCycleError) {
        prop._exprError = e.message;
        cycleError = e;
      } else {
        prop._exprError = '表达式错误: ' + (e && e.message ? e.message : String(e));
      }
      result = base;
    } finally {
      env.stack.pop();
    }
    if (cycleError) {
      if (env.stack.length > 0) throw cycleError; // 向上传播到最外层属性
      prop._exprError = '表达式循环引用，已退回关键帧值';
      env.errors.set(prop.id, prop._exprError);
    } else if (env.stack.length === 0 && prop._exprError) {
      env.errors.set(prop.id, prop._exprError);
    }
  } else {
    prop._exprError = null;
  }
  env.cache.set(key, result);
  return cloneValue(prop.type, result);
}

export class ExprCycleError extends Error {
  constructor(msg) { super(msg); this.name = 'ExprCycleError'; }
}

function finalizeExprResult(type, out, fallback) {
  if (out === undefined || out === null) return fallback;
  if (out && out.__isRef) out = out.__raw();
  switch (type) {
    case 'number': {
      if (Array.isArray(out)) return Number(out[0]) || 0;
      const n = Number(out);
      if (!Number.isFinite(n)) throw new Error('结果不是有效数字');
      return n;
    }
    case 'vec2': case 'vec3': {
      let arr;
      if (Array.isArray(out)) arr = out.map(Number);
      else if (typeof out === 'number') arr = type === 'vec2' ? [out, out] : [out, out, out];
      else if (out && typeof out === 'object' && typeof out.length === 'number') arr = Array.from(out, Number);
      else throw new Error('结果不是有效向量');
      const dim = type === 'vec2' ? 2 : 3;
      const res = [];
      for (let i = 0; i < dim; i++) res.push(Number.isFinite(arr[i]) ? arr[i] : (Number.isFinite(arr[0]) ? arr[0] : 0));
      return res;
    }
    case 'color': {
      let arr = Array.isArray(out) ? out.map(Number) : (typeof out === 'number' ? [out, out, out, 1] : null);
      if (!arr) throw new Error('结果不是有效颜色');
      return [arr[0] ?? 0, arr[1] ?? arr[0] ?? 0, arr[2] ?? arr[0] ?? 0, arr[3] ?? 1];
    }
    case 'path': {
      if (out && typeof out === 'object' && Array.isArray(out.vertices)) return out;
      throw new Error('结果不是有效路径');
    }
    default: return out;
  }
}

// ------- 表达式内可用的函数 -------

function dimsOf(type) { return type === 'vec2' ? 2 : (type === 'vec3' ? 3 : (type === 'color' ? 4 : 1)); }

function addOffset(base, offset, type) {
  if (type === 'number') return base + offset;
  const out = base.slice();
  for (let i = 0; i < out.length; i++) out[i] += offset[i] ?? offset[out.length - 1] ?? 0;
  return out;
}

function makeWiggle(prop, baseValue, localTime) {
  const seed = Math.floor(hash1(hashString(prop.id || 'prop') * 100000) * 1e9);
  return function wiggle(freq = 1, amp = 10, octaves = 1, ampMult = 0.5, t = localTime) {
    amp = Number(amp) || 0; freq = Number(freq) || 0;
    if (prop.type === 'number') {
      return baseValue + fbm1(seed, t * freq, Math.max(1, octaves | 0), ampMult) * amp;
    }
    const dim = dimsOf(prop.type);
    const out = [];
    for (let d = 0; d < dim; d++) {
      out.push((baseValue[d] || 0) + fbm1(seed + d * 7919, t * freq, Math.max(1, octaves | 0), ampMult) * amp);
    }
    return out;
  };
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function makeLoop(prop, localTime, baseValue, dir) {
  return function loop(type = 'cycle', numKeyframes = 0) {
    const kfs = prop.keyframes || [];
    const n = kfs.length;
    if (n < 2) return cloneValue(prop.type, baseValue);
    if (dir === 'out' && localTime <= kfs[n - 1].t) return cloneValue(prop.type, baseValue);
    if (dir === 'in' && localTime >= kfs[0].t) return cloneValue(prop.type, baseValue);
    const kk = Math.max(0, numKeyframes | 0);
    let period, startT, tt = localTime;
    if (dir === 'out') {
      const idx = kk === 0 ? 0 : Math.max(0, n - 1 - kk);
      startT = kfs[idx].t;
      period = kfs[n - 1].t - startT;
      if (period <= 0) return cloneValue(prop.type, baseValue);
      const local = localTime - kfs[n - 1].t;
      tt = mapLoopTime(type, local, period, startT, kfs[n - 1].t, 'out');
    } else {
      startT = kfs[0].t;
      const idx = kk === 0 ? n - 1 : Math.min(n - 1, kk);
      period = kfs[idx].t - startT;
      if (period <= 0) return cloneValue(prop.type, baseValue);
      const local = startT - localTime;
      tt = mapLoopTime(type, local, period, startT, kfs[idx].t, 'in');
    }
    return cloneValue(prop.type, evalKeyframes(prop, tt));
  };
}

function mapLoopTime(type, local, period, startT, endT, dir) {
  if (type === 'offset') return dir === 'out' ? endT + local : startT - local;
  if (type === 'pingpong') {
    const m = local % (2 * period);
    if (dir === 'out') return m <= period ? endT - m : startT + (m - period);
    return m <= period ? startT + m : endT - (m - period);
  }
  // cycle
  return type === 'continue' ? (dir === 'out' ? endT + local : startT - local) : startT + (local % period);
}

function makeInterp(t, a, b, c, d, easeMode) {
  t = toNum(t);
  const isArr = Array.isArray(c) || Array.isArray(d);
  if (t <= a) return isArr ? lerpArray(normalizeArr(c), normalizeArr(d), 0) : c;
  if (t >= b) return isArr ? lerpArray(normalizeArr(c), normalizeArr(d), 1) : d;
  let k = b === a ? 1 : (t - a) / (b - a);
  if (easeMode === 'in') k = k * k * k;
  else if (easeMode === 'out') k = 1 - Math.pow(1 - k, 3);
  else if (easeMode === 'both') k = k * k * (3 - 2 * k);
  if (isArr) return lerpArray(normalizeArr(c), normalizeArr(d), k);
  return lerp(toNum(c), toNum(d), k);
}
function normalizeArr(v) { return Array.isArray(v) ? v : [v, v, v, v]; }
function toNum(v) { return typeof v === 'number' ? v : Number(v); }

// ------- 引用对象 -------

function makeRef(getAt, type, curTime, meta = {}) {
  const rawAt = (t) => {
    const v = getAt(t);
    return v && v.__isRef ? v.__raw() : v;
  };
  const cur = () => rawAt(curTime);
  const target = function () {};
  const ref = new Proxy(target, {
    apply() { return cur(); },
    get(t, k) {
      if (k === '__isRef') return true;
      if (k === '__raw') return () => cur();
      if (k === Symbol.toPrimitive) {
        return (hint) => {
          const v = cur();
          if (typeof v === 'number') return v;
          if (hint === 'string') return Array.isArray(v) ? v.join(',') : String(v);
          if (Array.isArray(v)) return v.length ? v[0] : 0;
          return Number(v) || 0;
        };
      }
      if (k === 'valueOf') return () => {
        const v = cur();
        return typeof v === 'number' ? v : (Array.isArray(v) ? v[0] : v);
      };
      if (k === 'toString') return () => {
        const v = cur();
        if (typeof v === 'number') return String(v);
        if (Array.isArray(v)) return v.join(',');
        return String(v);
      };
      if (k === 'toFixed') return (n) => Number(cur()).toFixed(n);
      if (k === 'toPrecision') return (n) => Number(cur()).toPrecision(n);
      if (k === 'valueAtTime') return (tt) => cloneMaybe(rawAt(Number(tt)));
      if (k === 'value') return cloneMaybe(cur());
      if (k === 'velocityAtTime') return (tt) => {
        const dt = 1 / 120; const a = rawAt(Number(tt) - dt), b = rawAt(Number(tt) + dt);
        if (typeof a === 'number') return (b - a) / (2 * dt);
        return a.map((x, i) => (b[i] - x) / (2 * dt));
      };
      if (k === 'propertyIndex' || k === 'matchName' || k === 'name') return meta[k];
      if (k === 'length' || k === 'byteLength') {
        const v = cur();
        if (typeof v === 'string') return v.length;
        if (Array.isArray(v)) return v.length;
        return undefined;
      }
      if (k === Symbol.iterator) return () => {
        const v = cur();
        if (Array.isArray(v)) return v[Symbol.iterator]();
        return [v][Symbol.iterator]();
      };
      const v = cur();
      if (Array.isArray(v) || typeof v === 'string') {
        if (typeof k === 'string' && /^\d+$/.test(k)) return v[Number(k)];
        if (k === 'x' && Array.isArray(v)) return v[0];
        if (k === 'y' && Array.isArray(v)) return v[1];
        if (k === 'z' && Array.isArray(v)) return v[2];
        const fn = v[k];
        if (typeof fn === 'function') return (...args) => fn.apply(v, args);
      }
      if (typeof v === 'number' && typeof k === 'string') {
        const fn = Number.prototype[k];
        if (typeof fn === 'function') return (...args) => fn.apply(v, args);
      }
      return undefined;
    },
    has(t, k) { return k === 'valueAtTime' || k === 'value' || true; }
  });
  return ref;
}

function cloneMaybe(v) {
  if (Array.isArray(v)) return v.map(x => (Array.isArray(x) ? x.slice() : x));
  if (v && typeof v === 'object') return JSON.parse(JSON.stringify(v));
  return v;
}

function makeCompProxy(comp, env, compTimeRef) {
  const compTime = () => compTimeRef.t;
  const resolveLayer = (ref) => {
    if (typeof ref === 'number') {
      const idx = Math.max(1, Math.round(ref)) - 1;
      return comp.layers[idx] || null;
    }
    const s = String(ref);
    return comp.layers.find(l => l.name === s) || comp.layers.find(l => l.id === s) || null;
  };
  return new Proxy({}, {
    get(t, k) {
      switch (k) {
        case 'width': return comp.width;
        case 'height': return comp.height;
        case 'duration': return comp.duration;
        case 'fps': return comp.fps;
        case 'numLayers': return comp.layers.length;
        case 'name': return comp.name;
        case 'resolutionFactor': return [1, 1];
        case 'layer': return (ref) => {
          const l = resolveLayer(ref);
          if (!l) throw new Error(`找不到图层 “${ref}”`);
          return makeLayerProxy(l, comp, env, compTimeRef);
        };
        default: return undefined;
      }
    }
  });
}

function makePropRef(prop, ownerLayer, ownerComp, env, compTime, selfRef = false) {
  const getAt = (t) => {
    if (selfRef) return evalKeyframes(prop, t);
    const local = t; // 属性所在图层的本地时间
    return evaluateProperty(prop, ownerLayer, ownerComp, local, env);
  };
  return makeRef(getAt, prop.type, compTime(), { name: prop.name });
}

function makeTransformProxy(layer, comp, env, compTimeRef) {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'anchorPoint') return makePropRef(layer.transform.anchor, layer, comp, env, compTimeRef);
      if (k === 'position') return makePropRef(layer.transform.position, layer, comp, env, compTimeRef);
      if (k === 'scale') return makePropRef(layer.transform.scale, layer, comp, env, compTimeRef);
      if (k === 'rotation') return makePropRef(layer.transform.rotation, layer, comp, env, compTimeRef);
      if (k === 'rotationX') return makePropRef(layer.transform.rotationX, layer, comp, env, compTimeRef);
      if (k === 'rotationY') return makePropRef(layer.transform.rotationY, layer, comp, env, compTimeRef);
      if (k === 'opacity') return makePropRef(layer.transform.opacity, layer, comp, env, compTimeRef);
      if (k === 'xRotation') return makePropRef(layer.transform.rotationX, layer, comp, env, compTimeRef);
      if (k === 'yRotation') return makePropRef(layer.transform.rotationY, layer, comp, env, compTimeRef);
      if (k === 'zRotation') return makePropRef(layer.transform.rotation, layer, comp, env, compTimeRef);
      return undefined;
    }
  });
}

function makeEffectProxy(effect, layer, comp, env, compTimeRef) {
  const findProp = (name) => {
    if (Array.isArray(effect.params)) {
      if (typeof name === 'number') return effect.params[Math.round(name)] || null;
      const f = effect.params.find(p => p.name === name || p.label === name || p.key === name);
      return f || null;
    }
    return effect.params?.[name] || null;
  };
  const fn = (name) => {
    const p = findProp(name);
    if (!p) throw new Error(`找不到效果参数 “${name}”`);
    return makePropRef(p, layer, comp, env, compTimeRef);
  };
  return new Proxy(fn, {
    get(t, k) {
      if (k === 'param') return fn;
      if (k === 'name') return effect.name || effect.type;
      const p = findProp(k);
      if (p) return makePropRef(p, layer, comp, env, compTimeRef);
      return undefined;
    }
  });
}

function makeLayerProxy(layer, comp, env, compTimeRef) {
  const compTime = () => compTimeRef.t;
  const cache = {};
  return new Proxy({}, {
    get(t, k) {
      if (k === 'name') return layer.name;
      if (k === 'index') return comp.layers.indexOf(layer) + 1;
      if (k === 'inPoint') return layer.inPoint;
      if (k === 'outPoint') return layer.outPoint;
      if (k === 'startTime') return layer.startTime || 0;
      if (k === 'enabled' || k === 'visible') return layer.visible !== false;
      if (k === 'hasVideo') return true;
      if (k === 'width') return layer._bbox?.w ?? comp.width;
      if (k === 'height') return layer._bbox?.h ?? comp.height;
      if (k === 'transform') {
        if (!cache.transform) cache.transform = makeTransformProxy(layer, comp, env, compTime);
        return cache.transform;
      }
      if (k === 'effect') return (name) => {
        const eff = (layer.effects || []).find(e => e.name === name || e.type === name) || (layer.effects || [])[Math.round(name) - 1];
        if (!eff) throw new Error(`找不到效果 “${name}”`);
        return makeEffectProxy(eff, layer, comp, env, compTime);
      };
      if (k === 'content') return (name) => {
        const item = (layer.items || []).find(i => i.name === name);
        if (!item) throw new Error(`找不到内容 “${name}”`);
        return item;
      };
      if (k === 'text') return layer.text;
      if (k === 'source') {
        if (layer.type === 'precomp') {
          const src = (comp._project?._compMap?.get?.(layer.source.compId)) || null;
          return src ? { width: src.width, height: src.height, duration: src.duration, fps: src.fps } : undefined;
        }
        return undefined;
      }
      return undefined;
    }
  });
}

// 注意：表达式中的属性时间语义 —— 访问其他图层的属性时，以“本表达式所在图层本地时间”对应的合成时间读取
function buildScope(prop, layer, comp, localTime, baseValue, env) {
  const compTimeRef = { t: localTime + (layer.startTime || 0) };
  // 表达式属性所属图层若处于预合成中，comp 即该预合成；合成时间与本地时间的换算保持同一坐标系
  const scope = Object.create(null);
  scope.time = localTime;
  scope.value = cloneValue(prop.type, baseValue);
  scope.frameDuration = 1 / (comp?.fps || 30);
  scope.framesToTime = (f) => f / (comp?.fps || 30);
  scope.timeToFrames = (t) => t * (comp?.fps || 30);
  scope.thisComp = makeCompProxy(comp, env, compTimeRef);
  scope.thisLayer = makeLayerProxy(layer, comp, env, compTimeRef);
  scope.thisProperty = makePropRef(prop, layer, comp, env, () => compTimeRef.t, true);
  const selfAtTime = (t) => evalKeyframes(prop, t);
  scope.thisPropertyAt = selfAtTime;
  scope.valueAtTime = (t) => cloneValue(prop.type, evalKeyframes(prop, Number(t)));
  scope.wiggle = makeWiggle(prop, baseValue, localTime);
  scope.loopOut = makeLoop(prop, localTime, baseValue, 'out');
  scope.loopIn = makeLoop(prop, localTime, baseValue, 'in');
  scope.linear = (t, a, b, c, d) => makeInterp(t, a, b, c, d, 'linear');
  scope.ease = (t, a, b, c, d) => makeInterp(t, a, b, c, d, 'both');
  scope.easeIn = (t, a, b, c, d) => makeInterp(t, a, b, c, d, 'in');
  scope.easeOut = (t, a, b, c, d) => makeInterp(t, a, b, c, d, 'out');
  scope.clamp = (v, lo, hi) => (Array.isArray(v) ? v.map(x => clamp(x, lo, hi)) : clamp(v, lo, hi));
  scope.radiansToDegrees = (r) => r * 180 / Math.PI;
  scope.degreesToRadians = (d) => d * Math.PI / 180;
  scope.radians = (d) => d * Math.PI / 180;
  scope.degrees = (r) => r * 180 / Math.PI;
  scope. Math = Math;
  scope.Number = Number; scope.String = String; scope.Boolean = Boolean; scope.Array = Array;
  scope.JSON = JSON; scope.parseInt = parseInt; scope.parseFloat = parseFloat;
  scope.isNaN = isNaN; scope.isFinite = isFinite;
  scope.length = (v) => (Array.isArray(v) ? Math.hypot(...v) : Math.abs(v));
  scope.normalize = (v) => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  scope.add = (a, b) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] ?? b)) : a + b);
  scope.sub = (a, b) => (Array.isArray(a) ? a.map((x, i) => x - (b[i] ?? b)) : a - b);
  scope.mul = (a, b) => (Array.isArray(a) ? a.map((x, i) => x * (b[i] ?? b)) : a * b);
  scope.seedRandom = (s) => { scope.__seed = s; };
  scope.random = () => 0; // 为保证确定性，不使用非确定随机
  return scope;
}

// 用当前环境值快速读取属性（供 UI/渲染使用）
export function evalProp(prop, layer, comp, localTime, env) {
  return evaluateProperty(prop, layer, comp, localTime, env || createEvalEnv());
}

export { coerceValue };