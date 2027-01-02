import * as THREE from 'three';

let _grad = null;
export function gradientMap() {
  if (!_grad) {
    // 三渲二明暗：3 级色阶（高调、低对比）
    const data = new Uint8Array([150, 208, 255]);
    const t = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
    t.minFilter = THREE.NearestFilter;
    t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    _grad = t;
  }
  return _grad;
}

const toonCache = new Map();
export function toon(color, opts = {}) {
  const key = opts.cache === false ? null : JSON.stringify([color, opts.map?.uuid || 0, opts.emissive || 0, opts.emissiveIntensity || 0, opts.side || 0, opts.transparent || 0, opts.opacity ?? 1, opts.flatShading || 0, opts.vertexColors || 0, opts.depthWrite ?? 1, opts.alphaTest || 0]);
  if (key && toonCache.has(key)) return toonCache.get(key);
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: gradientMap(),
    ...opts,
  });
  if (key) toonCache.set(key, m);
  return m;
}

export function phong(color, opts = {}) {
  return new THREE.MeshPhongMaterial({
    color,
    specular: 0xffffff,
    shininess: 46,
    ...opts,
  });
}

export function basic(color, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, ...opts });
}

// 透明玻璃（船舱 / 候船室）：保留其后空间的清晰可见
export function glassMat(tint = 0xd9f4f7, opacity = 0.2, opts = {}) {
  return new THREE.MeshPhongMaterial({
    color: tint,
    specular: 0xffffff,
    shininess: 160,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    ...opts,
  });
}

// 带自发光微光的屏幕 / 灯箱材质
export function glowMat(color, intensity = 1, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, ...opts });
}

// Canvas 渐变贴图辅助（径向光晕等）
export function radialSpriteCanvas(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)'));
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}