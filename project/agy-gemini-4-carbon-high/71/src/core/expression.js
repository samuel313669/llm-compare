// After Effects-style Expression Parser & AST Evaluator
// Supports vector arithmetic, time, value, deterministic wiggle(), loopOut("cycle"|"pingpong"),
// linear(), ease(), cross-layer references thisComp.layer("name")..., vector indexing, valueAtTime(t),
// dependency cycle detection, and Chinese error diagnostics with automatic fallback to keyframed value.

import { clamp, lerp, smoothstep, hashString, fbm3D } from '../math/vecMat.js';
import { evaluateKeyframesOnly, cloneValue } from './animation.js';

const _astCache = new Map();

// ---------------- Tokenizer ----------------
function tokenize(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i + 1 < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || (ch === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      let start = i;
      while (i < n && ((src[i] >= '0' && src[i] <= '9') || src[i] === '.')) i++;
      if (i < n && (src[i] === 'e' || src[i] === 'E')) {
        i++;
        if (src[i] === '+' || src[i] === '-') i++;
        while (i < n && src[i] >= '0' && src[i] <= '9') i++;
      }
      tokens.push({ type: 'num', value: parseFloat(src.slice(start, i)) });
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let s = '';
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\' && i + 1 < n) {
          i++;
          const esc = src[i];
          s += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
        } else {
          s += src[i];
        }
        i++;
      }
      if (i >= n) throw new Error('字符串未闭合');
      i++;
      tokens.push({ type: 'str', value: s });
      continue;
    }
    if (/[a-zA-Z_$\u4e00-\u9fa5]/.test(ch)) {
      let start = i;
      while (i < n && /[a-zA-Z0-9_$\u4e00-\u9fa5]/.test(src[i])) i++;
      const word = src.slice(start, i);
      if (word === 'true' || word === 'false') {
        tokens.push({ type: 'bool', value: word === 'true' });
      } else {
        tokens.push({ type: 'id', value: word });
      }
      continue;
    }

    const three = src.slice(i, i + 3);
    if (three === '===' || three === '!==') {
      tokens.push({ type: 'op', value: three });
      i += 3;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    if ('+-*/%<>!?:=,;.()[]'.includes(ch)) {
      tokens.push({ type: 'punc', value: ch });
      i++;
      continue;
    }
    throw new Error(`无法识别的字符: "${ch}"`);
  }
  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

// ---------------- Recursive-Descent / Pratt Parser ----------------
function parseExpressionProgram(src) {
  const cached = _astCache.get(src);
  if (cached) return cached;

  const tokens = tokenize(src);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const match = (val) => {
    if (tokens[pos].value === val) {
      pos++;
      return true;
    }
    return false;
  };
  const expect = (val, msg) => {
    if (!match(val)) throw new Error(msg || `缺少 "${val}"`);
  };

  function parseProgram() {
    const stmts = [];
    while (peek().type !== 'eof') {
      while (match(';')) { /* skip empty */ }
      if (peek().type === 'eof') break;
      stmts.push(parseStatement());
      match(';');
    }
    return { kind: 'Program', stmts };
  }

  function parseStatement() {
    const t = peek();
    if (t.type === 'id' && (t.value === 'var' || t.value === 'let' || t.value === 'const')) {
      next();
      const nameTok = next();
      if (nameTok.type !== 'id') throw new Error('变量声明缺少标识符');
      let init = { kind: 'Literal', value: 0 };
      if (match('=')) init = parseAssignment();
      return { kind: 'VarDecl', name: nameTok.value, init };
    }
    if (t.type === 'id' && t.value === 'return') {
      next();
      return { kind: 'Return', expr: parseAssignment() };
    }
    return parseAssignment();
  }

  function parseAssignment() {
    if (peek().type === 'id' && tokens[pos + 1]?.value === '=') {
      const name = next().value;
      next(); // '='
      return { kind: 'Assign', name, expr: parseAssignment() };
    }
    return parseTernary();
  }

  function parseTernary() {
    let cond = parseLogicalOr();
    if (match('?')) {
      const consequent = parseAssignment();
      expect(':', '三元表达式缺少 ":"');
      const alternate = parseAssignment();
      return { kind: 'Ternary', cond, consequent, alternate };
    }
    return cond;
  }

  function parseLogicalOr() {
    let left = parseLogicalAnd();
    while (peek().value === '||') {
      next();
      left = { kind: 'Binary', op: '||', left, right: parseLogicalAnd() };
    }
    return left;
  }

  function parseLogicalAnd() {
    let left = parseEquality();
    while (peek().value === '&&') {
      next();
      left = { kind: 'Binary', op: '&&', left, right: parseEquality() };
    }
    return left;
  }

  function parseEquality() {
    let left = parseRelational();
    while (['==', '!=', '===', '!=='].includes(peek().value)) {
      const op = next().value;
      left = { kind: 'Binary', op, left, right: parseRelational() };
    }
    return left;
  }

  function parseRelational() {
    let left = parseAdditive();
    while (['<', '>', '<=', '>='].includes(peek().value)) {
      const op = next().value;
      left = { kind: 'Binary', op, left, right: parseAdditive() };
    }
    return left;
  }

  function parseAdditive() {
    let left = parseMultiplicative();
    while (peek().value === '+' || peek().value === '-') {
      const op = next().value;
      left = { kind: 'Binary', op, left, right: parseMultiplicative() };
    }
    return left;
  }

  function parseMultiplicative() {
    let left = parseUnary();
    while (peek().value === '*' || peek().value === '/' || peek().value === '%') {
      const op = next().value;
      left = { kind: 'Binary', op, left, right: parseUnary() };
    }
    return left;
  }

  function parseUnary() {
    if (peek().value === '-' || peek().value === '+' || peek().value === '!') {
      const op = next().value;
      return { kind: 'Unary', op, arg: parseUnary() };
    }
    return parsePostfix();
  }

  function parsePostfix() {
    let expr = parsePrimary();
    while (true) {
      if (match('.')) {
        const propTok = next();
        if (propTok.type !== 'id') throw new Error('属性访问缺少名称');
        expr = { kind: 'Member', object: expr, property: propTok.value, computed: false };
      } else if (match('[')) {
        const idx = parseAssignment();
        expect(']', '数组下标缺少 "]"');
        expr = { kind: 'Member', object: expr, property: idx, computed: true };
      } else if (match('(')) {
        const args = [];
        if (!match(')')) {
          do {
            args.push(parseAssignment());
          } while (match(','));
          expect(')', '函数调用缺少 ")"');
        }
        expr = { kind: 'Call', callee: expr, args };
      } else {
        break;
      }
    }
    return expr;
  }

  function parsePrimary() {
    const t = peek();
    if (t.type === 'num' || t.type === 'str' || t.type === 'bool') {
      next();
      return { kind: 'Literal', value: t.value };
    }
    if (t.type === 'id') {
      next();
      return { kind: 'Identifier', name: t.value };
    }
    if (match('(')) {
      const e = parseAssignment();
      expect(')', '括号未闭合');
      return e;
    }
    if (match('[')) {
      const elements = [];
      if (!match(']')) {
        do {
          if (peek().value === ']') break;
          elements.push(parseAssignment());
        } while (match(','));
        expect(']', '数组字面量缺少 "]"');
      }
      return { kind: 'Array', elements };
    }
    throw new Error(`意外的语法标记 "${t.value || t.type}"`);
  }

  const ast = parseProgram();
  if (_astCache.size > 512) _astCache.clear();
  _astCache.set(src, ast);
  return ast;
}

// ---------------- Vector-Aware Arithmetic & Property Wrapper Resolution ----------------
function createPropRef(comp, layer, prop, propKey, ctx) {
  return {
    __isPropRef: true,
    comp,
    layer,
    prop,
    propKey,
    ctx
  };
}

function unwrap(v, evalTime) {
  if (v && v.__isPropRef) {
    return evaluateProp(v.prop, evalTime, {
      project: v.ctx.project,
      comp: v.comp,
      layer: v.layer,
      propKey: v.propKey,
      callStack: v.ctx.callStack
    });
  }
  return v;
}

function vecBinaryOp(a, b, op) {
  if (typeof a === 'number' && typeof b === 'number') {
    switch (op) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '/': return Math.abs(b) < 1e-12 ? 0 : a / b;
      case '%': return Math.abs(b) < 1e-12 ? 0 : a % b;
    }
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    const res = new Array(n);
    for (let i = 0; i < n; i++) {
      res[i] = vecBinaryOp(a[i] ?? 0, b[i] ?? 0, op);
    }
    return res;
  }
  if (Array.isArray(a) && typeof b === 'number') {
    return a.map((x) => vecBinaryOp(x, b, op));
  }
  if (typeof a === 'number' && Array.isArray(b)) {
    return b.map((x) => vecBinaryOp(a, x, op));
  }
  if (op === '+' && (typeof a === 'string' || typeof b === 'string')) {
    return String(a) + String(b);
  }
  return 0;
}

function resolveLayerPropMap(comp, layer, ctx) {
  if (!layer) return null;
  const tr = layer.transform || {};
  const transformProxy = {
    __isLayerSection: true,
    anchorPoint: tr.anchorPoint ? createPropRef(comp, layer, tr.anchorPoint, 'transform.anchorPoint', ctx) : [0, 0, 0],
    position: tr.position ? createPropRef(comp, layer, tr.position, 'transform.position', ctx) : [0, 0, 0],
    scale: tr.scale ? createPropRef(comp, layer, tr.scale, 'transform.scale', ctx) : [100, 100, 100],
    rotation: tr.rotationZ ? createPropRef(comp, layer, tr.rotationZ, 'transform.rotationZ', ctx) : [0],
    rotationX: tr.rotationX ? createPropRef(comp, layer, tr.rotationX, 'transform.rotationX', ctx) : 0,
    rotationY: tr.rotationY ? createPropRef(comp, layer, tr.rotationY, 'transform.rotationY', ctx) : 0,
    rotationZ: tr.rotationZ ? createPropRef(comp, layer, tr.rotationZ, 'transform.rotationZ', ctx) : 0,
    opacity: tr.opacity ? createPropRef(comp, layer, tr.opacity, 'transform.opacity', ctx) : 100
  };

  const mat = layer.material || {};
  const materialProxy = {
    __isLayerSection: true,
    baseColor: mat.baseColor ? createPropRef(comp, layer, mat.baseColor, 'material.baseColor', ctx) : [1, 1, 1],
    metallic: mat.metallic ? createPropRef(comp, layer, mat.metallic, 'material.metallic', ctx) : 0.5,
    roughness: mat.roughness ? createPropRef(comp, layer, mat.roughness, 'material.roughness', ctx) : 0.4,
    emissive: mat.emissive ? createPropRef(comp, layer, mat.emissive, 'material.emissive', ctx) : [0, 0, 0],
    emissiveIntensity: mat.emissiveIntensity ? createPropRef(comp, layer, mat.emissiveIntensity, 'material.emissiveIntensity', ctx) : 0
  };

  return {
    __isLayerProxy: true,
    name: layer.name,
    index: comp ? comp.layers.indexOf(layer) + 1 : 1,
    inPoint: layer.inPoint ?? 0,
    outPoint: layer.outPoint ?? (comp?.duration || 15),
    transform: transformProxy,
    material: materialProxy,
    extrudeDepth: layer.extrude?.depth ? createPropRef(comp, layer, layer.extrude.depth, 'extrude.depth', ctx) : 0,
    bevelSize: layer.extrude?.bevel ? createPropRef(comp, layer, layer.extrude.bevel, 'extrude.bevel', ctx) : 0,
    camera: layer.camera ? {
      fov: createPropRef(comp, layer, layer.camera.fov, 'camera.fov', ctx),
      focusDistance: createPropRef(comp, layer, layer.camera.focusDistance, 'camera.focusDistance', ctx),
      aperture: createPropRef(comp, layer, layer.camera.aperture, 'camera.aperture', ctx),
      target: createPropRef(comp, layer, layer.camera.target, 'camera.target', ctx)
    } : null,
    light: layer.light ? {
      intensity: createPropRef(comp, layer, layer.light.intensity, 'light.intensity', ctx),
      color: createPropRef(comp, layer, layer.light.color, 'light.color', ctx)
    } : null,
    effect: (nameOrIdx) => {
      const effects = layer.effects || [];
      let fx = null;
      if (typeof nameOrIdx === 'number') fx = effects[nameOrIdx - 1];
      else fx = effects.find((e) => e.name === nameOrIdx || e.type === nameOrIdx);
      if (!fx) throw new Error(`未找到效果 "${nameOrIdx}"`);
      return (paramName) => {
        const p = fx.params?.[paramName];
        if (!p) throw new Error(`效果 "${fx.name}" 中未找到参数 "${paramName}"`);
        return createPropRef(comp, layer, p, `effect.${fx.id}.${paramName}`, ctx);
      };
    }
  };
}

function deterministicWiggle(baseVal, freq, amp, octaves, ampMult, t, seedStr) {
  const seed = hashString(seedStr) & 0xffff;
  const sample1D = (channelOffset) => {
    let total = 0;
    let a = 1;
    let f = freq;
    let norm = 0;
    const oct = clamp(Math.round(octaves || 2), 1, 6);
    for (let o = 0; o < oct; o++) {
      total += a * fbm3D(t * f, channelOffset * 13.7, o * 5.3, 1, seed + channelOffset * 97 + o * 31);
      norm += a;
      a *= ampMult ?? 0.5;
      f *= 2.0;
    }
    const n = norm > 0 ? total / norm : 0;
    return n * amp;
  };

  if (typeof baseVal === 'number') {
    return baseVal + sample1D(0);
  }
  if (Array.isArray(baseVal)) {
    const ampArr = Array.isArray(amp) ? amp : null;
    return baseVal.map((v, idx) => {
      const chAmp = ampArr ? (ampArr[idx] ?? ampArr[0] ?? 0) : amp;
      const w = chAmp === 0 ? 0 : (sample1D(idx + 1) / (amp || 1)) * chAmp;
      return (typeof v === 'number' ? v : 0) + (amp === 0 && !ampArr ? 0 : w);
    });
  }
  return baseVal;
}

function evalLoopOut(prop, time, mode = 'cycle', numKeyframes = 0) {
  const kfs = prop?.keyframes || [];
  if (!prop.animated || kfs.length < 2) {
    return evaluateKeyframesOnly(prop, time);
  }
  const lastIdx = kfs.length - 1;
  const firstIdx = numKeyframes > 0 ? Math.max(0, lastIdx - Math.round(numKeyframes)) : 0;
  const tStart = kfs[firstIdx].time;
  const tEnd = kfs[lastIdx].time;
  const span = tEnd - tStart;
  if (time <= tEnd || span <= 1e-6) {
    return evaluateKeyframesOnly(prop, time);
  }
  const elapsed = time - tStart;
  const m = String(mode || 'cycle').toLowerCase();
  if (m === 'pingpong') {
    const seg = Math.floor(elapsed / span);
    const rem = elapsed - seg * span;
    const sampleT = seg % 2 === 0 ? tStart + rem : tEnd - rem;
    return evaluateKeyframesOnly(prop, sampleT);
  }
  // Default: "cycle"
  const rem = elapsed - Math.floor(elapsed / span) * span;
  return evaluateKeyframesOnly(prop, tStart + rem);
}

function evalLinearMap(args) {
  let t, tMin, tMax, v1, v2;
  if (args.length === 3) {
    [t, v1, v2] = args;
    tMin = 0; tMax = 1;
  } else {
    [t, tMin, tMax, v1, v2] = args;
  }
  const u = Math.abs(tMax - tMin) < 1e-9 ? (t >= tMax ? 1 : 0) : clamp((t - tMin) / (tMax - tMin), 0, 1);
  if (typeof v1 === 'number' && typeof v2 === 'number') return lerp(v1, v2, u);
  if (Array.isArray(v1) && Array.isArray(v2)) {
    return v1.map((x, i) => lerp(x, v2[i] ?? x, u));
  }
  return v1;
}

function evalEaseMap(args) {
  let t, tMin, tMax, v1, v2;
  if (args.length === 3) {
    [t, v1, v2] = args;
    tMin = 0; tMax = 1;
  } else {
    [t, tMin, tMax, v1, v2] = args;
  }
  const u = smoothstep(tMin, tMax, t);
  if (typeof v1 === 'number' && typeof v2 === 'number') return lerp(v1, v2, u);
  if (Array.isArray(v1) && Array.isArray(v2)) {
    return v1.map((x, i) => lerp(x, v2[i] ?? x, u));
  }
  return v1;
}

// Match dimension of expression return value to property base value
function coerceToPropDimension(result, baseVal) {
  if (typeof baseVal === 'number') {
    if (typeof result === 'number' && Number.isFinite(result)) return result;
    if (Array.isArray(result) && typeof result[0] === 'number' && Number.isFinite(result[0])) return result[0];
    throw new Error('表达式返回值必须为有效数值');
  }
  if (Array.isArray(baseVal)) {
    if (typeof result === 'number' && Number.isFinite(result)) {
      return baseVal.map(() => result);
    }
    if (Array.isArray(result)) {
      return baseVal.map((orig, idx) => {
        const v = result[idx] !== undefined ? Number(result[idx]) : orig;
        if (!Number.isFinite(v)) throw new Error(`表达式返回向量的第 ${idx} 分量无效`);
        return v;
      });
    }
    throw new Error(`表达式返回值维度不匹配（需要 ${baseVal.length} 维向量）`);
  }
  return result;
}

export function evaluateProp(prop, time, context = {}) {
  if (!prop) return 0;
  const baseVal = evaluateKeyframesOnly(prop, time);
  if (!prop.expressionEnabled || !prop.expression || !prop.expression.trim()) {
    prop.expressionError = null;
    return baseVal;
  }

  const comp = context.comp || null;
  const layer = context.layer || null;
  const project = context.project || null;
  const propKey = context.propKey || 'prop';
  const nodeId = `${comp?.id || 'c'}:${layer?.id || 'l'}:${propKey}`;
  const callStack = context.callStack || [];

  // Dependency cycle detection (A -> B -> A)
  // Note: allow self valueAtTime at a different timestamp up to depth 8, block exact (nodeId@time) or deep cycles
  const timedKey = `${nodeId}@${time.toFixed(5)}`;
  const samePropCount = callStack.filter((k) => k.startsWith(nodeId + '@')).length;
  if (callStack.includes(timedKey) || samePropCount > 8) {
    prop.expressionError = `检测到循环依赖引用 (${layer?.name || '图层'}.${propKey})，已自动退回关键帧值`;
    return baseVal;
  }

  const nextCtx = {
    project,
    comp,
    layer,
    propKey,
    callStack: [...callStack, timedKey]
  };

  try {
    const ast = parseExpressionProgram(prop.expression);
    const thisLayerProxy = resolveLayerPropMap(comp, layer, nextCtx);
    const thisCompProxy = {
      name: comp?.name || '',
      width: comp?.width || 1280,
      height: comp?.height || 720,
      duration: comp?.duration || 15,
      fps: comp?.fps || 30,
      frameDuration: 1 / (comp?.fps || 30),
      numLayers: comp?.layers?.length || 0,
      layer: (nameOrIndex) => {
        if (!comp) throw new Error('当前上下文无所属合成');
        let target = null;
        if (typeof nameOrIndex === 'number') {
          target = comp.layers[Math.round(nameOrIndex) - 1] || null;
        } else {
          target = comp.layers.find((l) => l.name === String(nameOrIndex) || l.id === String(nameOrIndex)) || null;
        }
        if (!target) throw new Error(`合成中找不到图层 "${nameOrIndex}"`);
        return resolveLayerPropMap(comp, target, nextCtx);
      }
    };

    const compLookup = (compName) => {
      if (!project) throw new Error('无法跨合成访问工程');
      const c = project.comps.find((item) => item.name === String(compName) || item.id === String(compName));
      if (!c) throw new Error(`工程中找不到合成 "${compName}"`);
      return {
        name: c.name,
        width: c.width,
        height: c.height,
        duration: c.duration,
        fps: c.fps,
        layer: (nameOrIndex) => {
          let target = null;
          if (typeof nameOrIndex === 'number') target = c.layers[Math.round(nameOrIndex) - 1] || null;
          else target = c.layers.find((l) => l.name === String(nameOrIndex) || l.id === String(nameOrIndex)) || null;
          if (!target) throw new Error(`合成 "${c.name}" 中找不到图层 "${nameOrIndex}"`);
          return resolveLayerPropMap(c, target, nextCtx);
        }
      };
    };

    const env = new Map();
    env.set('time', time);
    env.set('value', cloneValue(baseVal));
    env.set('index', thisLayerProxy?.index || 1);
    env.set('fps', comp?.fps || 30);
    env.set('width', comp?.width || 1280);
    env.set('height', comp?.height || 720);
    env.set('thisLayer', thisLayerProxy);
    env.set('thisComp', thisCompProxy);
    env.set('transform', thisLayerProxy?.transform || {});
    env.set('material', thisLayerProxy?.material || {});
    env.set('Math', Math);
    env.set('PI', Math.PI);
    env.set('sin', Math.sin);
    env.set('cos', Math.cos);
    env.set('abs', Math.abs);
    env.set('min', Math.min);
    env.set('max', Math.max);
    env.set('pow', Math.pow);
    env.set('sqrt', Math.sqrt);
    env.set('floor', Math.floor);
    env.set('ceil', Math.ceil);
    env.set('round', Math.round);
    env.set('clamp', (v, a, b) => {
      if (Array.isArray(v)) return v.map((x, idx) => clamp(x, Array.isArray(a) ? a[idx] : a, Array.isArray(b) ? b[idx] : b));
      return clamp(v, a, b);
    });
    env.set('degreesToRadians', (d) => (d * Math.PI) / 180);
    env.set('radiansToDegrees', (r) => (r * 180) / Math.PI);
    env.set('length', (a, b) => {
      if (b === undefined && Array.isArray(a)) return Math.hypot(...a);
      if (Array.isArray(a) && Array.isArray(b)) return Math.hypot(...a.map((x, i) => x - (b[i] || 0)));
      return Math.abs((a || 0) - (b || 0));
    });
    env.set('comp', compLookup);
    env.set('wiggle', (freq = 1, amp = 10, octaves = 2, ampMult = 0.5, tSample = time) =>
      deterministicWiggle(baseVal, Number(freq) || 0, amp, octaves, ampMult, Number(tSample), nodeId)
    );
    env.set('loopOut', (mode = 'cycle', numKf = 0) => evalLoopOut(prop, time, mode, numKf));
    env.set('linear', (...args) => evalLinearMap(args));
    env.set('ease', (...args) => evalEaseMap(args));
    env.set('easeIn', (...args) => evalEaseMap(args));
    env.set('easeOut', (...args) => evalEaseMap(args));
    env.set('valueAtTime', (tSample) => evaluateKeyframesOnly(prop, Number(tSample) || 0));

    let returned = false;
    let returnVal = baseVal;

    function evalNode(node) {
      switch (node.kind) {
        case 'Program': {
          let last = baseVal;
          for (const st of node.stmts) {
            last = evalNode(st);
            if (returned) return returnVal;
          }
          return last;
        }
        case 'VarDecl': {
          const val = unwrap(evalNode(node.init), time);
          env.set(node.name, val);
          return val;
        }
        case 'Assign': {
          const val = unwrap(evalNode(node.expr), time);
          env.set(node.name, val);
          return val;
        }
        case 'Return': {
          returnVal = unwrap(evalNode(node.expr), time);
          returned = true;
          return returnVal;
        }
        case 'Literal':
          return node.value;
        case 'Identifier': {
          if (env.has(node.name)) return env.get(node.name);
          throw new Error(`未定义的变量或属性 "${node.name}"`);
        }
        case 'Array':
          return node.elements.map((el) => unwrap(evalNode(el), time));
        case 'Unary': {
          const v = unwrap(evalNode(node.arg), time);
          if (node.op === '-') return Array.isArray(v) ? v.map((x) => -x) : -v;
          if (node.op === '+') return Array.isArray(v) ? v.map((x) => +x) : +v;
          if (node.op === '!') return !v;
          return v;
        }
        case 'Binary': {
          if (node.op === '&&') {
            const l = unwrap(evalNode(node.left), time);
            return l ? unwrap(evalNode(node.right), time) : l;
          }
          if (node.op === '||') {
            const l = unwrap(evalNode(node.left), time);
            return l ? l : unwrap(evalNode(node.right), time);
          }
          const l = unwrap(evalNode(node.left), time);
          const r = unwrap(evalNode(node.right), time);
          switch (node.op) {
            case '+':
            case '-':
            case '*':
            case '/':
            case '%':
              return vecBinaryOp(l, r, node.op);
            case '==':
            case '===':
              return l === r;
            case '!=':
            case '!==':
              return l !== r;
            case '<': return l < r;
            case '>': return l > r;
            case '<=': return l <= r;
            case '>=': return l >= r;
          }
          return 0;
        }
        case 'Ternary': {
          const c = unwrap(evalNode(node.cond), time);
          return c ? evalNode(node.consequent) : evalNode(node.alternate);
        }
        case 'Member': {
          const obj = evalNode(node.object);
          if (obj === null || obj === undefined) {
            throw new Error('试图访问空对象的属性');
          }
          const propName = node.computed ? unwrap(evalNode(node.property), time) : node.property;

          // Support .valueAtTime(t), .wiggle(...), .value, and vector components [0..2] / .x .y .z on PropRef
          if (obj.__isPropRef) {
            if (propName === 'valueAtTime') {
              return (tSample) =>
                evaluateProp(obj.prop, Number(tSample) || 0, {
                  project: obj.ctx.project,
                  comp: obj.comp,
                  layer: obj.layer,
                  propKey: obj.propKey,
                  callStack: obj.ctx.callStack
                });
            }
            if (propName === 'value') {
              return unwrap(obj, time);
            }
            if (propName === 'wiggle') {
              const curV = unwrap(obj, time);
              return (freq = 1, amp = 10, oct = 2, mult = 0.5, tS = time) =>
                deterministicWiggle(curV, freq, amp, oct, mult, tS, `${obj.layer?.id}:${obj.propKey}`);
            }
            const resolved = unwrap(obj, time);
            if (Array.isArray(resolved)) {
              if (typeof propName === 'number') return resolved[propName] ?? 0;
              if (propName === 'x' || propName === 'r') return resolved[0] ?? 0;
              if (propName === 'y' || propName === 'g') return resolved[1] ?? 0;
              if (propName === 'z' || propName === 'b') return resolved[2] ?? 0;
              if (propName === 'length') return resolved.length;
            }
            return resolved?.[propName];
          }

          if (Array.isArray(obj)) {
            if (propName === 'x' || propName === 'r') return obj[0] ?? 0;
            if (propName === 'y' || propName === 'g') return obj[1] ?? 0;
            if (propName === 'z' || propName === 'b') return obj[2] ?? 0;
          }
          const member = obj[propName];
          if (typeof member === 'function') return member.bind(obj);
          return member;
        }
        case 'Call': {
          const fn = evalNode(node.callee);
          if (typeof fn !== 'function') {
            throw new Error('调用目标不是函数');
          }
          const args = node.args.map((a) => unwrap(evalNode(a), time));
          return fn(...args);
        }
      }
      return baseVal;
    }

    const rawOut = unwrap(evalNode(ast), time);
    const finalVal = coerceToPropDimension(rawOut, baseVal);
    prop.expressionError = null;
    return finalVal;
  } catch (err) {
    prop.expressionError = `表达式错误: ${err?.message || String(err)}（已退回关键帧值）`;
    return baseVal;
  }
}
