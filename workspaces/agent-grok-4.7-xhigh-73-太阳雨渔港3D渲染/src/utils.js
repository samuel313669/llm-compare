import * as THREE from 'three';

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function hash2(x, y) {
  return hash(x * 12.9898 + y * 78.233);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function saturate(v) {
  return clamp(v, 0, 1);
}

export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = opts.wrap ?? THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d') };
}

export function noiseFill(g, w, h, base, amp, seed = 1) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = hash2(x * 0.37 + seed, y * 0.41 + seed * 1.7);
      const n2 = hash2(x * 0.09 + seed * 3, y * 0.11);
      const v = (n * 0.65 + n2 * 0.35 - 0.5) * amp;
      const i = (y * w + x) * 4;
      d[i] = clamp(base[0] + v, 0, 255);
      d[i + 1] = clamp(base[1] + v, 0, 255);
      d[i + 2] = clamp(base[2] + v * 0.9, 0, 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

export function addMesh(parent, geo, mat, pos, rot, scale) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) {
    if (typeof scale === 'number') m.scale.setScalar(scale);
    else m.scale.set(scale[0], scale[1], scale[2]);
  }
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function box(parent, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), mat, [x, y, z], [rx, ry, rz]);
}

export function cyl(parent, mat, rt, rb, h, x, y, z, seg = 12, rx = 0, ry = 0, rz = 0) {
  return addMesh(parent, new THREE.CylinderGeometry(rt, rb, h, seg), mat, [x, y, z], [rx, ry, rz]);
}

export function sph(parent, mat, r, x, y, z, seg = 12) {
  return addMesh(parent, new THREE.SphereGeometry(r, seg, seg), mat, [x, y, z]);
}

export function disposeOutline(mesh) {
  mesh.raycast = () => {};
}

const outlineMat = new THREE.MeshBasicMaterial({
  color: 0x1c3038,
  side: THREE.BackSide,
});

export function outline(mesh, amount = 1.025) {
  if (!mesh.isMesh || mesh.userData.noOutline) return;
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(amount);
  o.raycast = () => {};
  o.userData.isOutline = true;
  mesh.add(o);
}

export function outlineTree(root, amount = 1.02) {
  root.traverse((obj) => {
    if (obj.isMesh && !obj.userData.noOutline && !obj.userData.isOutline) {
      if (obj.material && obj.material.transparent && obj.material.opacity < 0.85) return;
      outline(obj, amount);
    }
  });
}

export function setShadows(root, cast = true, receive = true) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}
