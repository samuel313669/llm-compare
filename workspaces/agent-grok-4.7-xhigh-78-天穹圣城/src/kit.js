import * as THREE from 'three';

let seed = 78231;
export function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
export function reseed(s) {
  seed = s >>> 0 || 1;
}
export function randRange(a, b) {
  return a + (b - a) * rand();
}
export function pick(arr) {
  return arr[(rand() * arr.length) | 0];
}

export function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
export function noise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, ux), THREE.MathUtils.lerp(c, d, ux), uy);
}
export function fbm(x, y, oct = 5) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * noise2(x * f, y * f);
    a *= 0.5;
    f *= 2.03;
  }
  return v;
}

export function clockPos(hour, dist, y = 0) {
  const th = (hour / 12) * Math.PI * 2;
  return new THREE.Vector3(Math.sin(th) * dist, y, -Math.cos(th) * dist);
}

export function addMesh(parent, geo, mat, pos, rot, scl, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0] ?? pos.x, pos[1] ?? pos.y, pos[2] ?? pos.z);
  if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  if (scl != null) {
    if (typeof scl === 'number') m.scale.setScalar(scl);
    else m.scale.set(scl[0], scl[1], scl[2]);
  }
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function box(parent, mat, w, h, d, x, y, z, ry = 0, shadow = true) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), mat, [x, y, z], [0, ry, 0], null, shadow);
}

export function cyl(parent, mat, rt, rb, h, x, y, z, seg = 12, shadow = true) {
  return addMesh(parent, new THREE.CylinderGeometry(rt, rb, h, seg), mat, [x, y, z], null, null, shadow);
}

export function sph(parent, mat, r, x, y, z, seg = 12, shadow = true) {
  return addMesh(parent, new THREE.SphereGeometry(r, seg, Math.max(8, (seg * 0.7) | 0)), mat, [x, y, z], null, null, shadow);
}

export function cone(parent, mat, r, h, x, y, z, seg = 10, shadow = true) {
  return addMesh(parent, new THREE.ConeGeometry(r, h, seg), mat, [x, y, z], null, null, shadow);
}

export function makeCanvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function stoneTexture() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#efe6d4';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) {
      const g = 210 + Math.random() * 40;
      ctx.fillStyle = `rgba(${g},${g - 8},${g - 22},${0.08 + Math.random() * 0.12})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }
    ctx.strokeStyle = 'rgba(160,140,110,0.18)';
    for (let y = 0; y < s; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y + Math.random() * 3);
      ctx.lineTo(s, y + Math.random() * 3);
      ctx.stroke();
    }
  }, 3);
}

export function rockTexture() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#6d5c4c';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 7) {
      const shade = 80 + ((y * 13) % 40);
      ctx.fillStyle = `rgb(${shade + 20},${shade + 8},${shade - 6})`;
      ctx.fillRect(0, y, s, 5 + (y % 3));
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(30,24,18,${Math.random() * 0.25})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 8 + Math.random() * 18);
    }
  }, 4);
}

export function copperTexture() {
  return makeCanvasTex(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#3f8f78');
    g.addColorStop(0.5, '#2f7a68');
    g.addColorStop(1, '#4aa08a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = `rgba(196,150,70,${0.08 + Math.random() * 0.12})`;
      ctx.beginPath();
      ctx.moveTo(0, Math.random() * s);
      ctx.lineTo(s, Math.random() * s);
      ctx.stroke();
    }
  }, 2);
}

export function woodTexture() {
  return makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 3) {
      ctx.fillStyle = `rgba(${70 + Math.random() * 40},${45 + Math.random() * 20},20,0.35)`;
      ctx.fillRect(x, 0, 2, s);
    }
  }, 2);
}

export function pavingTexture() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#d9cbb3';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(120,100,80,0.45)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= s; y += 32) {
      for (let x = 0; x <= s; x += 32) {
        ctx.strokeRect(x + 1, y + 1, 30, 30);
      }
    }
  }, 8);
}

export const dummy = new THREE.Object3D();
export const tmpV = new THREE.Vector3();
export const tmpV2 = new THREE.Vector3();
export const tmpQ = new THREE.Quaternion();
export const tmpM = new THREE.Matrix4();
export const UP = new THREE.Vector3(0, 1, 0);
