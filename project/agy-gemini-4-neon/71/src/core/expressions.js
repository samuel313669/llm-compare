// AE-style Expression Evaluator
// Supports:
// - time, value, index, width, height, duration
// - Reproducible deterministic wiggle(freq, amp, octaves=1, ampMult=0.5, t=time)
// - loopOut("cycle" | "pingpong" | "offset", numKeyframes=0)
// - linear(t, tMin, tMax, val1, val2), ease(t, tMin, tMax, val1, val2), easeIn, easeOut, clamp
// - Cross-layer & same-layer references: thisComp.layer("name").transform.position, rotation, rotationX/Y, scale, anchor, opacity,
//   effect("name")("param"), material.*, light.*, camera.*, field.*, particle.*, content.*
// - valueAtTime(t) on any property wrapper (evaluates referenced property's final expression+keyframe value at time t)
// - Dependency cycle detection & clear error reporting with automatic fallback to keyframe value

import { clamp, lerp, smoothstep, smoothNoise1D, hashString } from './math.js';
import { evalPropKeyframes, cloneVal, isVecVal } from './animation.js';

// Cache compiled expression functions by source string
const fnCache = new Map();

function compileExpr(code) {
  let fn = fnCache.get(code);
  if (fn) return fn;
  // Support both single-expression (`wiggle(3, 20)`) and multi-statement (`const a = ...; a * 2;`)
  const trimmed = code.trim();
  let body;
  if (!trimmed.includes('\n') && !trimmed.includes(';') && !trimmed.startsWith('return ')) {
    body = `return (${trimmed});`;
  } else {
    // If user wrote statements without explicit `return`, convert final expression statement to return if possible
    if (/\breturn\b/.test(trimmed)) {
      body = trimmed;
    } else {
      const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const last = lines.pop() || 'value';
      const prefix = lines.join('\n');
      body = `${prefix}\nreturn (${last.replace(/;$/, '')});`;
    }
  }
  const argNames = [
    'time', 'value', 'thisComp', 'thisLayer', 'thisProperty',
    'wiggle', 'loopOut', 'loopIn',
    'linear', 'ease', 'easeIn', 'easeOut', 'clamp',
    'add', 'sub', 'mul', 'div', 'length', 'normalize', 'dot', 'cross',
    'degreesToRadians', 'radiansToDegrees', 'Math'
  ];
  fn = new Function(...argNames, `"use strict";\n${body}`);
  if (fnCache.size > 512) fnCache.clear();
  fnCache.set(code, fn);
  return fn;
}

// Vector arithmetic helpers matching AE expression idioms
function vecAdd(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => v + (b[i] || 0));
  if (Array.isArray(a)) return a.map(v => v + b);
  if (Array.isArray(b)) return b.map(v => a + v);
  return a + b;
}
function vecSub(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => v - (b[i] || 0));
  if (Array.isArray(a)) return a.map(v => v - b);
  if (Array.isArray(b)) return b.map(v => a - v);
  return a - b;
}
function vecMul(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => v * (b[i] ?? 1));
  if (Array.isArray(a)) return a.map(v => v * b);
  if (Array.isArray(b)) return b.map(v => a * v);
  return a * b;
}
function vecDiv(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => v / ((b[i] ?? 1) || 1e-6));
  if (Array.isArray(a)) return a.map(v => v / (b || 1e-6));
  return a / (b || 1e-6);
}
function vecLength(a, b) {
  if (b !== undefined) a = vecSub(a, b);
  if (Array.isArray(a)) return Math.hypot(...a);
  return Math.abs(a);
}
function vecNormalize(a) {
  const l = vecLength(a) || 1;
  return Array.isArray(a) ? a.map(v => v / l) : (a >= 0 ? 1 : -1);
}
function vecDot(a, b) {
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) s += a[i] * b[i];
  return s;
}
function vecCross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function interpAny(a, b, u) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.map((v, i) => lerp(v, b[i] ?? v, u));
  }
  return lerp(Number(a) || 0, Number(b) || 0, u);
}

function aeLinear(t, tMin, tMax, v1, v2) {
  if (v1 === undefined) {
    // 3-arg overload: linear(t, v1, v2) with t in [0,1]
    return interpAny(tMin, tMax, clamp(t, 0, 1));
  }
  const u = clamp((t - tMin) / ((tMax - tMin) || 1e-6), 0, 1);
  return interpAny(v1, v2, u);
}

function aeEase(t, tMin, tMax, v1, v2) {
  if (v1 === undefined) {
    const u = smoothstep(0, 1, t);
    return interpAny(tMin, tMax, u);
  }
  const u = smoothstep(tMin, tMax, t);
  return interpAny(v1, v2, u);
}

function aeEaseIn(t, tMin, tMax, v1, v2) {
  if (v1 === undefined) {
    const u = clamp(t, 0, 1);
    return interpAny(tMin, tMax, u * u);
  }
  const u = clamp((t - tMin) / ((tMax - tMin) || 1e-6), 0, 1);
  return interpAny(v1, v2, u * u);
}

function aeEaseOut(t, tMin, tMax, v1, v2) {
  if (v1 === undefined) {
    const u = clamp(t, 0, 1);
    return interpAny(tMin, tMax, 1 - (1 - u) * (1 - u));
  }
  const u = clamp((t - tMin) / ((tMax - tMin) || 1e-6), 0, 1);
  return interpAny(v1, v2, 1 - (1 - u) * (1 - u));
}

// Track expression errors per property key so UI can display clear diagnostics
export const expressionErrors = new Map();

export function clearExpressionErrors() {
  expressionErrors.clear();
}

export function getExpressionError(layerId, propPath) {
  return expressionErrors.get(`${layerId}:${propPath}`) || null;
}

// Wrap an evaluated property value so it behaves like a number/array AND exposes `.value` & `.valueAtTime(t)`
function createPropProxy(comp, layer, prop, propPath, currentTime, evalStack) {
  const val = evaluateProperty(comp, layer, prop, propPath, currentTime, evalStack);
  const api = {
    value: cloneVal(val),
    valueAtTime(tQuery) {
      return evaluateProperty(comp, layer, prop, propPath, Number(tQuery) || 0, evalStack);
    },
    numKeys: prop?.keyframes?.length || 0,
    [Symbol.toPrimitive](hint) {
      if (typeof val === 'number') return val;
      if (Array.isArray(val)) return hint === 'string' ? val.join(',') : (val[0] || 0);
      return Number(val) || 0;
    },
    valueOf() {
      return typeof val === 'number' ? val : (Array.isArray(val) ? val[0] : val);
    },
  };
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) api[i] = val[i];
    api.length = val.length;
    api[Symbol.iterator] = function* () { yield* val; };
  }
  return api;
}

function createLayerProxy(comp, layer, currentTime, evalStack) {
  const makeGroupProxy = (groupObj, groupPrefix) => new Proxy({}, {
    get(_, key) {
      if (typeof key !== 'string') return undefined;
      if (key === 'xPosition' && groupObj.position) {
        const v = evaluateProperty(comp, layer, groupObj.position, `${groupPrefix}.position`, currentTime, evalStack);
        return v[0] || 0;
      }
      if (key === 'yPosition' && groupObj.position) {
        const v = evaluateProperty(comp, layer, groupObj.position, `${groupPrefix}.position`, currentTime, evalStack);
        return v[1] || 0;
      }
      if (key === 'zPosition' && groupObj.position) {
        const v = evaluateProperty(comp, layer, groupObj.position, `${groupPrefix}.position`, currentTime, evalStack);
        return v[2] || 0;
      }
      if (key === 'zRotation' && groupObj.rotation) {
        return createPropProxy(comp, layer, groupObj.rotation, `${groupPrefix}.rotation`, currentTime, evalStack);
      }
      const p = groupObj?.[key];
      if (p && typeof p === 'object' && 'value' in p) {
        return createPropProxy(comp, layer, p, `${groupPrefix}.${key}`, currentTime, evalStack);
      }
      return p;
    }
  });

  const idx = comp.layers.indexOf(layer) + 1;
  return {
    name: layer.name,
    index: idx,
    inPoint: layer.inPoint,
    outPoint: layer.outPoint,
    enabled: layer.visible,
    transform: makeGroupProxy(layer.transform, 'transform'),
    material: layer.material ? makeGroupProxy(layer.material, 'material') : {},
    light: layer.light ? makeGroupProxy(layer.light, 'light') : {},
    camera: layer.camera ? makeGroupProxy(layer.camera, 'camera') : {},
    field: layer.field ? makeGroupProxy(layer.field, 'field') : {},
    extrude: layer.extrude ? makeGroupProxy(layer.extrude, 'extrude') : {},
    particle: layer.particle ? makeGroupProxy(layer.particle, 'particle') : {},
    // Shortcut direct access matching AE
    get position() { return createPropProxy(comp, layer, layer.transform.position, 'transform.position', currentTime, evalStack); },
    get anchorPoint() { return createPropProxy(comp, layer, layer.transform.anchor, 'transform.anchor', currentTime, evalStack); },
    get scale() { return createPropProxy(comp, layer, layer.transform.scale, 'transform.scale', currentTime, evalStack); },
    get rotation() { return createPropProxy(comp, layer, layer.transform.rotation, 'transform.rotation', currentTime, evalStack); },
    get opacity() { return createPropProxy(comp, layer, layer.transform.opacity, 'transform.opacity', currentTime, evalStack); },
    effect(nameOrIdx) {
      const fx = typeof nameOrIdx === 'number'
        ? layer.effects?.[nameOrIdx - 1]
        : layer.effects?.find(e => e.name === nameOrIdx || e.type === nameOrIdx);
      if (!fx) return () => 0;
      const fxFn = (paramName) => {
        const p = fx.params?.[paramName];
        if (p && typeof p === 'object' && 'value' in p) {
          return createPropProxy(comp, layer, p, `effect.${fx.id}.${paramName}`, currentTime, evalStack);
        }
        return p ?? 0;
      };
      return fxFn;
    },
    content(opName) {
      const op = layer.shapeOps?.find(o => o.name === opName || o.type === opName);
      if (!op) return {};
      return makeGroupProxy(op.params, `shapeOp.${op.id}`);
    }
  };
}

function createCompProxy(comp, currentTime, evalStack) {
  return {
    name: comp.name,
    width: comp.width,
    height: comp.height,
    duration: comp.duration,
    frameDuration: 1 / (comp.fps || 30),
    numLayers: comp.layers.length,
    layer(nameOrIdx) {
      let target = null;
      if (typeof nameOrIdx === 'number') {
        target = comp.layers[nameOrIdx - 1] || null;
      } else {
        target = comp.layers.find(l => l.name === nameOrIdx || l.id === nameOrIdx) || null;
      }
      if (!target) throw new Error(`找不到图层 "${nameOrIdx}"`);
      return createLayerProxy(comp, target, currentTime, evalStack);
    }
  };
}

// Coerce expression result to match expected property shape (scalar vs vector of N)
function coerceResult(result, baseVal) {
  if (result && typeof result === 'object' && 'value' in result && !Array.isArray(result)) {
    result = result.value;
  }
  if (typeof baseVal === 'number') {
    const n = Number(result);
    if (!Number.isFinite(n)) throw new Error(`表达式返回值无效: ${String(result)}`);
    return n;
  }
  if (isVecVal(baseVal)) {
    if (typeof result === 'number') {
      if (!Number.isFinite(result)) throw new Error(`表达式返回值无效: ${result}`);
      return baseVal.map(() => result);
    }
    if (Array.isArray(result) || (result && typeof result.length === 'number')) {
      return baseVal.map((bv, i) => {
        const v = Number(result[i] ?? bv);
        if (!Number.isFinite(v)) throw new Error(`向量分量 [${i}] 非有限数值`);
        return v;
      });
    }
    throw new Error('需要向量或数值返回');
  }
  return result;
}

export function evaluateProperty(comp, layer, prop, propPath, t, evalStack = null) {
  if (!prop) return 0;
  const baseVal = evalPropKeyframes(prop, t);
  const expr = prop.expression ? prop.expression.trim() : '';
  const errKey = `${layer?.id || 'comp'}:${propPath}`;

  if (!expr) {
    expressionErrors.delete(errKey);
    return baseVal;
  }

  const stack = evalStack || new Set();
  // Include time quantization in cycle key only if calling same property at exact same time?
  // True cycle check: property A -> property B -> property A (even across time if unbounded!)
  // Allow 1-step time-shifted self/cross lookup up to depth 8, but catch immediate or repeated cycles!
  const cycleKey = `${errKey}@${Math.round(t * 1000)}`;
  if (stack.has(cycleKey) || stack.size > 12) {
    const msg = `检测到表达式循环引用 (${layer?.name}.${propPath})`;
    expressionErrors.set(errKey, msg);
    if (evalStack) throw new Error(msg);
    return baseVal;
  }

  stack.add(cycleKey);
  try {
    const fn = compileExpr(expr);
    const seedBase = hashString(`${comp?.id || 'c'}:${layer?.id || 'l'}:${propPath}`);

    const wiggle = (freq = 2, amp = 10, octaves = 1, ampMult = 0.5, sampleT = t) => {
      const f = Number(freq) || 0;
      const a = Number(amp) || 0;
      const oct = clamp(Math.round(octaves) || 1, 1, 5);
      const mult = Number(ampMult) || 0.5;
      const sampleChannel = (chOffset) => {
        let sum = 0, curAmp = a, curFreq = f;
        for (let o = 0; o < oct; o++) {
          sum += smoothNoise1D(sampleT * curFreq, seedBase + chOffset * 97 + o * 31) * curAmp;
          curAmp *= mult;
          curFreq *= 2.0;
        }
        return sum;
      };
      if (typeof baseVal === 'number') {
        return baseVal + sampleChannel(0);
      }
      if (isVecVal(baseVal)) {
        return baseVal.map((v, i) => v + sampleChannel(i));
      }
      return baseVal;
    };

    const loopOut = (type = 'cycle', numKeyframes = 0) => {
      const kfs = prop.keyframes || [];
      if (!prop.animated || kfs.length < 2) return cloneVal(baseVal);
      const lastIdx = kfs.length - 1;
      const firstIdx = numKeyframes > 0 ? Math.max(0, lastIdx - numKeyframes) : 0;
      const tStart = kfs[firstIdx].t;
      const tEnd = kfs[lastIdx].t;
      const span = tEnd - tStart;
      if (span <= 1e-6 || t <= tEnd) return cloneVal(baseVal);

      const elapsed = t - tEnd;
      const cycles = Math.floor(elapsed / span);
      const rem = elapsed - cycles * span;

      if (type === 'pingpong') {
        const odd = (cycles % 2) === 0; // first repeat after tEnd goes backwards
        const tSample = odd ? (tEnd - rem) : (tStart + rem);
        return evalPropKeyframes(prop, tSample);
      }
      if (type === 'offset') {
        const vFirst = kfs[firstIdx].value;
        const vLast = kfs[lastIdx].value;
        const delta = vecSub(vLast, vFirst);
        const cur = evalPropKeyframes(prop, tStart + rem);
        return vecAdd(cur, vecMul(delta, cycles + 1));
      }
      // Default: 'cycle'
      return evalPropKeyframes(prop, tStart + rem);
    };

    const loopIn = (type = 'cycle', numKeyframes = 0) => {
      const kfs = prop.keyframes || [];
      if (!prop.animated || kfs.length < 2) return cloneVal(baseVal);
      const firstIdx = 0;
      const lastIdx = numKeyframes > 0 ? Math.min(kfs.length - 1, numKeyframes) : kfs.length - 1;
      const tStart = kfs[firstIdx].t;
      const tEnd = kfs[lastIdx].t;
      const span = tEnd - tStart;
      if (span <= 1e-6 || t >= tStart) return cloneVal(baseVal);

      const before = tStart - t;
      const cycles = Math.floor(before / span);
      const rem = before - cycles * span;
      if (type === 'pingpong') {
        const odd = (cycles % 2) === 0;
        const tSample = odd ? (tStart + rem) : (tEnd - rem);
        return evalPropKeyframes(prop, tSample);
      }
      return evalPropKeyframes(prop, tEnd - rem);
    };

    const thisComp = createCompProxy(comp, t, stack);
    const thisLayer = layer ? createLayerProxy(comp, layer, t, stack) : {};
    const thisProperty = {
      value: cloneVal(baseVal),
      numKeys: prop.keyframes?.length || 0,
      valueAtTime(tq) {
        return evalPropKeyframes(prop, Number(tq) || 0);
      }
    };

    const res = fn(
      t, cloneVal(baseVal), thisComp, thisLayer, thisProperty,
      wiggle, loopOut, loopIn,
      aeLinear, aeEase, aeEaseIn, aeEaseOut, clamp,
      vecAdd, vecSub, vecMul, vecDiv, vecLength, vecNormalize, vecDot, vecCross,
      (d) => d * Math.PI / 180, (r) => r * 180 / Math.PI, Math
    );
    const coerced = coerceResult(res, baseVal);
    expressionErrors.delete(errKey);
    return coerced;
  } catch (err) {
    expressionErrors.set(errKey, err?.message || String(err));
    return baseVal;
  } finally {
    stack.delete(cycleKey);
  }
}
