import * as THREE from 'three';

export function addMesh(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function box(w, h, d) {
  return new THREE.BoxGeometry(w, h, d);
}

export function cyl(rt, rb, h, seg = 12) {
  return new THREE.CylinderGeometry(rt, rb, h, seg);
}

export function dome(r, seg = 16) {
  return new THREE.SphereGeometry(r, seg, seg, 0, Math.PI * 2, 0, Math.PI * 0.5);
}

export function mergeGroup(meshes) {
  const g = new THREE.Group();
  meshes.forEach((m) => g.add(m));
  return g;
}

export function smoothstep(a, b, t) {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

export function lerpVec3(out, a, b, t) {
  out.set(
    THREE.MathUtils.lerp(a.x, b.x, t),
    THREE.MathUtils.lerp(a.y, b.y, t),
    THREE.MathUtils.lerp(a.z, b.z, t),
  );
  return out;
}