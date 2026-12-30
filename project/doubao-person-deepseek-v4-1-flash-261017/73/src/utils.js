import * as THREE from 'three';

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const fract = (x) => x - Math.floor(x);
export const mod = (x, m) => ((x % m) + m) % m;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 简单 2D 值噪声（用于地形、颜色扰动）
export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
export function valueNoise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}
export function fbm2(x, y, oct = 3) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * valueNoise2(x * f, y * f); f *= 2.03; amp *= 0.5; }
  return v;
}

// Canvas 贴图工厂
export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = opts.anisotropy ?? 8;
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  t.needsUpdate = true;
  return t;
}

export function srgbVec(hex) {
  const c = new THREE.Color(hex); // 转为线性工作空间
  // 取回原始 sRGB 分量（用于自定义 shader 直接输出显示空间颜色）
  const s = c.clone().convertLinearToSRGB();
  return new THREE.Vector3(s.r, s.g, s.b);
}

// 网格工具
export function shadow(m, cast = true, receive = true) {
  m.castShadow = cast; m.receiveShadow = receive; return m;
}
export function mesh(geo, mat, x = 0, y = 0, z = 0, opt = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = opt.cast ?? true;
  m.receiveShadow = opt.receive ?? true;
  if (opt.layer !== undefined) m.layers.set(opt.layer);
  if (opt.name) m.name = opt.name;
  if (opt.order !== undefined) m.renderOrder = opt.order;
  return m;
}
export const boxM = (w, h, d, mat, x, y, z, opt) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, opt);
export const cylM = (rt, rb, h, seg, mat, x, y, z, opt) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, opt);
export function sphM(r, mat, x, y, z, opt, ws = 16, hs = 12) {
  return mesh(new THREE.SphereGeometry(r, ws, hs), mat, x, y, z, opt);
}

export function catenary(a, b, sag, n = 14) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

export function tubeMesh(points, radius, mat, tubular = 28, radial = 5, opt = {}) {
  const curve = new THREE.CatmullRomCurve3(points, opt.closed || false, opt.curveType || 'catmullrom', opt.tension ?? 0.5);
  const geo = new THREE.TubeGeometry(curve, tubular, radius, radial, opt.closed || false);
  return mesh(geo, mat, 0, 0, 0, opt);
}

// 将若干几何体按给定变换合并（减少 draw call）
export function mergeGeos(list) {
  // list: [{geo, matrix?}]
  const arr = [];
  for (const it of list) {
    const g = it.isBufferGeometry ? it : it.geo;
    const gg = g.index ? g.toNonIndexed() : g.clone();
    if (it.matrix) gg.applyMatrix4(it.matrix);
    // 只保留 position/normal/uv
    for (const k of Object.keys(gg.attributes)) {
      if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
    }
    if (!gg.attributes.uv) {
      const n = gg.attributes.position.count;
      gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    arr.push(gg);
  }
  return mergeBufferGeos(arr);
}
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
function mergeBufferGeos(arr) {
  const out = mergeGeometries(arr, false);
  out.computeBoundingSphere();
  return out;
}

export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

// 让对象及其子对象设置图层
export function setLayerDeep(obj, layer) {
  obj.traverse((o) => o.layers.set(layer));
}

export function setShadowDeep(obj, cast = true, receive = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
}

// 极简时间平滑（指数）
export function damp(cur, target, lambda, dt) {
  return lerp(cur, target, 1 - Math.exp(-lambda * dt));
}