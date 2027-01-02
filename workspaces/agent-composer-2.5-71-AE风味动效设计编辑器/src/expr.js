import { interpKeys } from "./anim.js";
import { hash32, mulberry32, fbm2, clamp, lerp } from "./math.js";
import { layerByName, findLayer, getByPath } from "./project.js";

export function evalProp(prop, time, ctx) {
  const base = interpKeys(prop, time);
  if (!prop.ee || !prop.e) return { value: base, error: null };
  try {
    const value = runExpression(prop.e, base, time, ctx);
    return { value, error: null };
  } catch (err) {
    return { value: base, error: String(err.message || err) };
  }
}

function runExpression(src, value, time, ctx) {
  const visiting = ctx.visiting || (ctx.visiting = new Set());
  const key = ctx.propKey || "";
  if (key && visiting.has(key)) throw new Error("表达式循环引用: " + key);
  if (key) visiting.add(key);
  try {
    const api = makeApi(value, time, ctx);
    const fn = new Function(...Object.keys(api), `"use strict"; return (${wrap(src)});`);
    let result = fn(...Object.values(api));
    if (result === undefined) result = value;
    return result;
  } finally {
    if (key) visiting.delete(key);
  }
}

function wrap(src) {
  const s = src.trim();
  if (s.includes(";") || s.includes("\n") || s.startsWith("return")) {
    return `(function(){ ${s.includes("return") ? s : "return (" + s + ")"} })()`;
  }
  return s;
}

function makeApi(value, time, ctx) {
  const seed = hash32(ctx.propKey || "p");
  const rand = mulberry32(seed);
  const wiggle = (freq = 2, amp = 10, octaves = 1) => {
    const f = Number(freq) || 0, a = Number(amp) || 0;
    const n = (t) => fbm2(t * f, seed * 0.001, seed, Math.max(1, octaves | 0)) * 2 - 1;
    if (Array.isArray(value)) return value.map((v, i) => v + n(time + i * 17.13) * a);
    return value + n(time) * a;
  };
  const loopOut = (type = "cycle") => {
    const prop = ctx.prop;
    if (!prop?.k?.length) return value;
    const ks = prop.k;
    const t0 = ks[0].t, t1 = ks[ks.length - 1].t;
    const dur = Math.max(1e-6, t1 - t0);
    if (time <= t1) return interpKeys(prop, time);
    const local = time - t1;
    if (type === "pingpong") {
      const cyc = Math.floor(local / dur);
      const u = local - cyc * dur;
      return interpKeys(prop, cyc % 2 === 0 ? t1 - u : t0 + u);
    }
    return interpKeys(prop, t0 + ((local % dur) + dur) % dur);
  };
  const linear = (t, a, b, c, d) => mapRange(t, a, b, c, d, false);
  const ease = (t, a, b, c, d) => mapRange(t, a, b, c, d, true);
  const thisComp = makeCompProxy(ctx);
  const thisLayer = makeLayerProxy(ctx.layer, ctx);
  const thisProperty = {
    valueAtTime: (t) => interpKeys(ctx.prop, t),
    value,
  };
  return {
    time, value, wiggle, loopOut, linear, ease, thisComp, thisLayer, thisProperty,
    Math, Number, Array, String, parseFloat, parseInt, isNaN, Infinity, NaN,
    add: (a, b) => zip(a, b, (x, y) => x + y),
    sub: (a, b) => zip(a, b, (x, y) => x - y),
    mul: (a, b) => zip(a, b, (x, y) => x * y),
    div: (a, b) => zip(a, b, (x, y) => x / y),
    length: (a, b) => (b ? Math.hypot(...zip(a, b, (x, y) => x - y)) : (Array.isArray(a) ? Math.hypot(...a) : Math.abs(a))),
    clamp, rand,
  };
}

function mapRange(t, a, b, c, d, eased) {
  const u0 = (Number(t) - Number(a)) / ((Number(b) - Number(a)) || 1);
  let u = clamp(u0, 0, 1);
  if (eased) u = u * u * (3 - 2 * u);
  if (Array.isArray(c) || Array.isArray(d)) {
    const A = Array.isArray(c) ? c : [c];
    const B = Array.isArray(d) ? d : [d];
    return A.map((x, i) => lerp(x, B[i] ?? B[0], u));
  }
  return lerp(Number(c), Number(d), u);
}

function zip(a, b, fn) {
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => fn(x, b[i]));
  if (Array.isArray(a)) return a.map((x) => fn(x, b));
  if (Array.isArray(b)) return b.map((y) => fn(a, y));
  return fn(a, b);
}

function makeCompProxy(ctx) {
  return {
    layer: (nameOrIndex) => {
      const comp = ctx.comp;
      const layer = typeof nameOrIndex === "number" ? comp.layers[nameOrIndex - 1] : layerByName(comp, nameOrIndex);
      if (!layer) throw new Error("找不到图层: " + nameOrIndex);
      return makeLayerProxy(layer, ctx);
    },
    width: ctx.comp.width,
    height: ctx.comp.height,
    duration: ctx.comp.duration,
    fps: ctx.comp.fps,
  };
}

function makeLayerProxy(layer, ctx) {
  const cacheCtx = (prop, path) => ({
    ...ctx,
    layer,
    prop,
    propKey: `${layer.id}:${path}`,
  });
  const wrapProp = (prop, path) => {
    const get = (t = ctx.time) => {
      const r = evalProp(prop, t, cacheCtx(prop, path));
      if (r.error) throw new Error(r.error);
      return r.value;
    };
    const obj = {
      valueOf: () => get(),
      valueAtTime: (t) => get(t),
    };
    Object.defineProperty(obj, "value", { get: () => get() });
    return new Proxy(obj, {
      get(target, k) {
        if (k in target) return target[k];
        if (k === Symbol.toPrimitive) return () => get();
        const v = get();
        if (k === "0" || k === "x") return Array.isArray(v) ? v[0] : v;
        if (k === "1" || k === "y") return Array.isArray(v) ? v[1] : 0;
        if (k === "2" || k === "z") return Array.isArray(v) ? v[2] : 0;
        return v?.[k];
      },
    });
  };
  const transform = {};
  for (const name of Object.keys(layer.transform || {})) {
    Object.defineProperty(transform, name, { get: () => wrapProp(layer.transform[name], "transform." + name) });
  }
  return {
    name: layer.name,
    index: ctx.comp.layers.indexOf(layer) + 1,
    transform,
    effect: (n) => layer.effects[typeof n === "number" ? n - 1 : layer.effects.findIndex((e) => e.name === n)],
    content: (n) => layer.shapes?.[typeof n === "number" ? n - 1 : 0],
    toString: () => layer.name,
  };
}

export function collectExprErrors(comp, time, evalLayerProp) {
  const errors = [];
  for (const layer of comp.layers) {
    for (const [name, p] of Object.entries(layer.transform || {})) {
      if (p?.ee && p.e) {
        const r = evalLayerProp(layer, p, time, "transform." + name);
        if (r.error) errors.push(`${layer.name}.${name}: ${r.error}`);
      }
    }
  }
  return errors;
}
