import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Deterministic random                                                */
/* ------------------------------------------------------------------ */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngRange(rng, a, b) {
  return a + (b - a) * rng();
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

/* ------------------------------------------------------------------ */
/* Canvas texture helpers                                              */
/* ------------------------------------------------------------------ */
export const FONT_KAI = '"KaiTi","STKaiti","FangSong","SimSun","Yu Mincho",serif';
export const FONT_SANS = '"Microsoft YaHei","Yu Gothic","SimHei",sans-serif';

export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = opts.anisotropy ?? 4;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
    if (opts.offset) tex.offset.set(opts.offset[0], opts.offset[1]);
  }
  if (opts.nearest) {
    tex.magFilter = THREE.NearestFilter;
  }
  tex.needsUpdate = true;
  return tex;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function drawText(ctx, text, x, y, o = {}) {
  const size = o.size ?? 32;
  ctx.save();
  ctx.font = `${o.weight ?? ''} ${size}px ${o.font ?? FONT_KAI}`;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = o.baseline ?? 'middle';
  if (o.stroke) {
    ctx.lineWidth = o.strokeWidth ?? 4;
    ctx.strokeStyle = o.stroke;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = o.color ?? '#3a2c22';
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawVerticalText(ctx, text, x, y, o = {}) {
  const size = o.size ?? 30;
  const gap = o.gap ?? size * 1.12;
  const chars = [...text];
  chars.forEach((ch, i) => {
    drawText(ctx, ch, x, y + i * gap, { ...o, size, baseline: 'middle' });
  });
}

export function drawStar(ctx, cx, cy, spikes, outer, inner, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / spikes;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/* Soft radial glow texture (white, alpha falloff) */
let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  _glowTex = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.24)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return _glowTex;
}

/* Vertical gradient strip */
export function gradientTexture(stops, w = 8, h = 128) {
  return canvasTexture(w, h, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, c]) => g.addColorStop(p, c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/* Leaf textures (transparent background) */
export function mapleLeafTexture(colors = ['#e2502b', '#c9382b', '#f07f35']) {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2 + 4;
    const grad = ctx.createLinearGradient(0, 10, 0, 120);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(0.55, colors[1]);
    grad.addColorStop(1, colors[2]);
    ctx.fillStyle = grad;
    // five-lobed maple silhouette
    const lobes = [
      [0, -48, 17, 22, 0],
      [-34, -22, 15, 20, -0.62],
      [34, -22, 15, 20, 0.62],
      [-30, 16, 12, 16, -1.25],
      [30, 16, 12, 16, 1.25],
    ];
    ctx.beginPath();
    ctx.moveTo(cx, cy + 42);
    lobes.forEach(([dx, dy, ww, hh, rot]) => {
      ctx.save();
      ctx.translate(cx + dx, cy + dy);
      ctx.rotate(rot);
      ctx.moveTo(0, hh);
      ctx.quadraticCurveTo(-ww * 0.9, hh * 0.2, -ww * 0.55, -hh * 0.55);
      ctx.lineTo(-ww * 0.2, -hh * 0.35);
      ctx.lineTo(0, -hh);
      ctx.lineTo(ww * 0.2, -hh * 0.35);
      ctx.lineTo(ww * 0.55, -hh * 0.55);
      ctx.quadraticCurveTo(ww * 0.9, hh * 0.2, 0, hh);
      ctx.closePath();
      ctx.restore();
    });
    ctx.fill();
    // stem
    ctx.strokeStyle = '#7a3b22';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 32);
    ctx.quadraticCurveTo(cx + 3, cy + 44, cx - 2, cy + 58);
    ctx.stroke();
    // veins
    ctx.strokeStyle = 'rgba(120,30,20,0.45)';
    ctx.lineWidth = 2;
    lobes.forEach(([dx, dy, ww, hh, rot]) => {
      ctx.save();
      ctx.translate(cx + dx * 0.75 + (dx > 0 ? -6 : dx < 0 ? 6 : 0), cy + dy * 0.75 + (dy > 0 ? -6 : 10));
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -hh * 0.6);
      ctx.stroke();
      ctx.restore();
    });
  });
}

export function ginkgoLeafTexture(colors = ['#f7d45c', '#eab530', '#d99a24']) {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = 86;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(0.6, colors[1]);
    grad.addColorStop(1, colors[2]);
    // fan shape with center notch
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 46, cy - 38);
    ctx.quadraticCurveTo(cx - 50, cy - 66, cx - 16, cy - 62);
    ctx.quadraticCurveTo(cx - 6, cy - 60, cx, cy - 48);
    ctx.quadraticCurveTo(cx + 6, cy - 60, cx + 16, cy - 62);
    ctx.quadraticCurveTo(cx + 50, cy - 66, cx + 46, cy - 38);
    ctx.closePath();
    ctx.fill();
    // veins
    ctx.strokeStyle = 'rgba(160,105,20,0.4)';
    ctx.lineWidth = 1.6;
    for (let i = -5; i <= 5; i++) {
      const a = -Math.PI / 2 + i * 0.13;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 2);
      ctx.lineTo(cx + Math.cos(a) * 54, cy - 2 + Math.sin(a) * 54);
      ctx.stroke();
    }
    // stem
    ctx.strokeStyle = '#a6742a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + 3, cy + 20, cx - 4, cy + 38);
    ctx.stroke();
  });
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */
export function group(parent, name = '') {
  const g = new THREE.Group();
  g.name = name;
  if (parent) parent.add(g);
  return g;
}

function applyTRS(m, parent, o) {
  m.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) {
    m.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  }
  if (o.scale !== undefined && typeof o.scale === 'number') {
    m.scale.setScalar(o.scale);
  }
  m.castShadow = o.cast ?? true;
  m.receiveShadow = o.receive ?? true;
  if (o.name) m.name = o.name;
  if (o.order !== undefined) m.renderOrder = o.order;
  if (parent) parent.add(m);
  return m;
}

export function box(parent, w, h, d, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  return applyTRS(m, parent, { ...o, x, y, z });
}

/* box with y = bottom edge */
export function boxB(parent, w, h, d, mat, x = 0, yBottom = 0, z = 0, o = {}) {
  return box(parent, w, h, d, mat, x, yBottom + h / 2, z, o);
}

/* cylinder with y = bottom edge */
export function cylB(parent, rTop, rBot, h, mat, x = 0, yBottom = 0, z = 0, o = {}) {
  const seg = o.seg ?? 16;
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, o.open ?? false, o.thetaStart ?? 0, o.thetaLength ?? Math.PI * 2);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, x, y: yBottom + h / 2, z });
}

/* cylinder with y = center */
export function cyl(parent, rTop, rBot, h, mat, x = 0, y = 0, z = 0, o = {}) {
  const seg = o.seg ?? 16;
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, o.open ?? false, o.thetaStart ?? 0, o.thetaLength ?? Math.PI * 2);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, x, y, z });
}

export function sph(parent, r, mat, x = 0, y = 0, z = 0, o = {}) {
  const ws = o.ws ?? 16, hs = o.hs ?? 12;
  const geo = new THREE.SphereGeometry(r, ws, hs, o.phiStart ?? 0, o.phiLength ?? Math.PI * 2, o.thetaStart ?? 0, o.thetaLength ?? Math.PI);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, x, y, z });
}

export function cone(parent, r, h, mat, x = 0, yBottom = 0, z = 0, o = {}) {
  const seg = o.seg ?? 14;
  const geo = new THREE.ConeGeometry(r, h, seg, 1, o.open ?? false);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, x, y: yBottom + h / 2, z });
}

export function torus(parent, r, tube, mat, x = 0, y = 0, z = 0, o = {}) {
  const geo = new THREE.TorusGeometry(r, tube, o.rs ?? 8, o.ts ?? 24, o.arc ?? Math.PI * 2);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, x, y, z });
}

/* vertical plane facing +z by default */
export function plane(parent, w, h, mat, x = 0, y = 0, z = 0, o = {}) {
  const geo = new THREE.PlaneGeometry(w, h, o.sx ?? 1, o.sy ?? 1);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, x, y, z });
}

/* horizontal plane facing +y */
export function ground(parent, w, d, mat, x = 0, y = 0, z = 0, o = {}) {
  const geo = new THREE.PlaneGeometry(w, d, o.sx ?? 1, o.sy ?? 1);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, rx: -Math.PI / 2, x, y, z });
}

export function capsule(parent, r, len, mat, x = 0, y = 0, z = 0, o = {}) {
  const geo = new THREE.CapsuleGeometry(r, len, 4, 8);
  const m = new THREE.Mesh(geo, mat);
  return applyTRS(m, parent, { ...o, x, y, z });
}

/* Inverted-hull outline. Adds child so it follows the mesh transform. */
export function addOutline(mesh, thickness = 0.02, material = null) {
  const geo = mesh.geometry;
  if (!geo || !geo.attributes.normal) return null;
  const g2 = geo.clone();
  const pos = g2.attributes.position;
  const nor = g2.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + nor.getX(i) * thickness,
      pos.getY(i) + nor.getY(i) * thickness,
      pos.getZ(i) + nor.getZ(i) * thickness
    );
  }
  pos.needsUpdate = true;
  g2.computeBoundingSphere();
  const mat = material || outlineMaterial();
  const o = new THREE.Mesh(g2, mat);
  o.castShadow = false;
  o.receiveShadow = false;
  o.userData.isOutline = true;
  o.renderOrder = -1;
  mesh.add(o);
  return o;
}

let _outlineMat = null;
function outlineMaterial() {
  if (!_outlineMat) {
    _outlineMat = new THREE.MeshBasicMaterial({ color: 0x2c2336, side: THREE.BackSide, fog: false });
  }
  return _outlineMat;
}

/* Project a world position so helpers can place sprites */
export function v3(x, y, z) { return new THREE.Vector3(x, y, z); }

/* Compose a transform helper */
export function place(obj, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
  obj.position.set(x, y, z);
  obj.rotation.set(rx, ry, rz);
  if (s !== 1) obj.scale.setScalar(s);
  return obj;
}

/* Add mesh with glow sprite */
export function sprite(parent, texture, color, x, y, z, scale = 1, opts = {}) {
  const mat = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity: opts.opacity ?? 1,
    blending: opts.blending ?? THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: opts.depthTest ?? true,
    fog: false,
  });
  const s = new THREE.Sprite(mat);
  s.position.set(x, y, z);
  if (Array.isArray(scale)) s.scale.set(scale[0], scale[1], 1);
  else s.scale.set(scale, scale, 1);
  s.renderOrder = opts.order ?? 5;
  if (parent) parent.add(s);
  return s;
}

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;