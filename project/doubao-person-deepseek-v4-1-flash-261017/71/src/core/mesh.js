// 三维网格：三角化、挤出实体（前后面 / 侧壁 / 倒角 / 法线）、图钉 / 弯曲 / 扭转 / 场变形

import { flattenContour, polygonArea } from './bezier.js';
import { classifyRings, triangulateGeo } from './geometry.js';
import { clamp, lerp, DEG, smoothstep } from './util.js';

export function computeBounds(positions) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  if (!isFinite(x0)) return { x: 0, y: 0, z: 0, w: 0, h: 0, d: 0, cx: 0, cy: 0, cz: 0 };
  return { x: x0, y: y0, z: z0, w: x1 - x0, h: y1 - y0, d: z1 - z0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, cz: (z0 + z1) / 2 };
}

export function flatMeshFromContours(contours) {
  const { positions, indices } = triangulateGeo(contours);
  const n = positions.length / 2;
  const pos = new Float32Array(n * 3), norm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = positions[i * 2]; pos[i * 3 + 1] = positions[i * 2 + 1]; pos[i * 3 + 2] = 0; norm[i * 3 + 2] = 1; }
  return { positions: pos, normals: norm, indices: new Uint32Array(indices), bounds: computeBounds(pos) };
}

function normalizeRings(contours, tol = 0.4) {
  const flat = contours.map(c => ({ c, pts: flattenContour(c, tol) })).filter(o => o.pts.length >= 3);
  const rings = flat.map(o => o.pts);
  const infos = classifyRings(rings);
  return infos.map(info => {
    let pts = info.pts.map(p => [p[0], p[1]]);
    const wantPositive = info.depth % 2 === 0;
    if ((info.area > 0) !== wantPositive) pts = pts.reverse();
    return { pts, area: Math.abs(info.area), hole: !wantPositive };
  });
}

// 沿左法线偏移多边形环（外环正面积向内收缩，孔洞负面积向外扩张）
export function insetRings(rings, dist) {
  if (Math.abs(dist) < 1e-6) return rings.map(r => r.pts.map(p => [p[0], p[1]]));
  return rings.map(r => {
    const pts = r.pts;
    const n = pts.length;
    const out = [];
    const sign = polygonArea(pts) > 0 ? 1 : -1; // 外环 +1：左法线指向内部（收缩）；孔洞 -1：左法线指向孔内（扩张孔洞）
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
      const d1 = [cur[0] - prev[0], cur[1] - prev[1]];
      const d2 = [next[0] - cur[0], next[1] - cur[1]];
      const l1 = Math.hypot(d1[0], d1[1]) || 1, l2 = Math.hypot(d2[0], d2[1]) || 1;
      // 左法线（数学坐标）
      const n1 = [-d1[1] / l1, d1[0] / l1];
      const n2 = [-d2[1] / l2, d2[0] / l2];
      let mx = n1[0] + n2[0], my = n1[1] + n2[1];
      const ml = Math.hypot(mx, my);
      if (ml < 1e-6) { mx = n1[0]; my = n1[1]; } else { mx /= ml; my /= ml; }
      const dot = Math.max(0.35, mx * n1[0] + my * n1[1]);
      const len = Math.min(dist / dot, dist * 3.2);
      out.push([cur[0] + mx * len * sign, cur[1] + my * len * sign]);
    }
    return out;
  });
}

class MeshBuilder {
  constructor() { this.positions = []; this.normals = []; this.indices = []; }
  addVertex(x, y, z, nx, ny, nz) {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z); this.normals.push(nx, ny, nz);
    return idx;
  }
  addTriangle(a, b, c) { this.indices.push(a, b, c); }
  addQuadFlat(p0, p1, p2, p3) {
    // 逆时针 p0,p1,p2,p3（从外侧看）；计算面法线
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const a = this.addVertex(p0[0], p0[1], p0[2], nx, ny, nz);
    const b = this.addVertex(p1[0], p1[1], p1[2], nx, ny, nz);
    const c = this.addVertex(p2[0], p2[1], p2[2], nx, ny, nz);
    const d = this.addVertex(p3[0], p3[1], p3[2], nx, ny, nz);
    this.addTriangle(a, b, c); this.addTriangle(a, c, d);
  }
  finish() {
    const positions = new Float32Array(this.positions);
    const normals = new Float32Array(this.normals);
    for (let i = 0; i < normals.length; i += 3) {
      const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
      if (l < 1e-8) { normals[i] = 0; normals[i + 1] = 0; normals[i + 2] = 1; }
      else if (Math.abs(l - 1) > 1e-4) { normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l; }
    }
    return { positions, normals, indices: new Uint32Array(this.indices), bounds: computeBounds(positions) };
  }
}

// 轮廓环 -> 实体挤出。depth 以 z=0 为中心；bevel 为倒角深度，bevelSize 为倒角在轮廓平面内收进的距离
export function extrudeContours(contours, depth = 60, bevel = 0, bevelSize = 0) {
  const d = Math.max(0.02, Number(depth) || 0.02);
  const rings = normalizeRings(contours || [], 0.45);
  if (!rings.length) return { positions: new Float32Array(0), normals: new Float32Array(0), indices: new Uint32Array(0), bounds: computeBounds([]) };
  const zf = d / 2, zb = -d / 2;
  let b = clamp(Number(bevel) || 0, 0, d * 0.45);
  let bs = Math.max(0, Number(bevelSize) || 0);
  if (b < 0.01 || bs < 0.01) { b = 0; bs = 0; }
  const bld = new MeshBuilder();

  const capRings = b > 0 ? insetRings(rings, bs) : rings.map(r => r.pts.map(p => [p[0], p[1]]));
  const outerRings = rings.map(r => r.pts.map(p => [p[0], p[1]]));

  // ---- 前后端面 ----
  const capContours = (rr) => rr.flatMap(r => [ { closed: true, vertices: r.map(p => ({ v: [p[0], p[1]], in: [0, 0], out: [0, 0] })) } ]);
  const addCap = (rr, z, normalZ) => {
    const { positions, indices } = triangulateGeo(capContours(rr), 1e-4);
    const base = bld.positions.length / 3;
    for (let i = 0; i < positions.length; i += 2) {
      bld.positions.push(positions[i], positions[i + 1], z);
      bld.normals.push(0, 0, normalZ);
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = base + indices[i], b2 = base + indices[i + 1], c = base + indices[i + 2];
      if (normalZ > 0) bld.indices.push(a, b2, c); else bld.indices.push(a, c, b2);
    }
  };
  addCap(capRings, zf, 1);
  addCap(capRings, zb, -1);

  // ---- 侧壁 / 倒角条带 ----
  // 环沿边方向 p_i -> p_{i+1}，外侧法线为右法线 (dy, -dx)（配合归一化绕向：外环正面积、孔洞负面积）
  const addStrip = (ringA, zA, ringB, zB, opts) => {
    const { outwardNormal } = opts;
    const n = ringA.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a0 = ringA[i], a1 = ringA[j], b0 = ringB[i], b1 = ringB[j];
      // 每条边独立法线：取边方向 + z 分量
      const dx = a1[0] - a0[0], dy = a1[1] - a0[1];
      const l = Math.hypot(dx, dy);
      if (l < 1e-9) continue; // 退化边（重复点）不生成零面积面片
      let nx = dy / l, ny = -dx / l; // 右侧法线 (dy, -dx)/l
      let nz = outwardNormal.z || 0;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const p0 = [a0[0], a0[1], zA], p1 = [a1[0], a1[1], zA], p2 = [b1[0], b1[1], zB], p3 = [b0[0], b0[1], zB];
      const i0 = bld.addVertex(p0[0], p0[1], p0[2], nx, ny, nz);
      const i1 = bld.addVertex(p1[0], p1[1], p1[2], nx, ny, nz);
      const i2 = bld.addVertex(p2[0], p2[1], p2[2], nx, ny, nz);
      const i3 = bld.addVertex(p3[0], p3[1], p3[2], nx, ny, nz);
      if (outwardNormal.flip) { bld.addTriangle(i0, i2, i1); bld.addTriangle(i0, i3, i2); }
      else { bld.addTriangle(i0, i1, i2); bld.addTriangle(i0, i2, i3); }
    }
  };

  if (b > 0) {
    // 前倒角：cap(zf) -> outer(zf - b)，法线向外并偏向 +z
    for (let r = 0; r < rings.length; r++) {
      addStrip(capRings[r], zf, outerRings[r], zf - b, { outwardNormal: { z: bs / b, flip: false } });
    }
    // 侧壁
    for (let r = 0; r < rings.length; r++) addStrip(outerRings[r], zf - b, outerRings[r], zb + b, { outwardNormal: { z: 0, flip: false } });
    // 后倒角：outer(zb + b) -> cap(zb)，法线向外并偏向 -z
    for (let r = 0; r < rings.length; r++) addStrip(outerRings[r], zb + b, capRings[r], zb, { outwardNormal: { z: -bs / b, flip: false } });
  } else {
    for (let r = 0; r < rings.length; r++) addStrip(outerRings[r], zf, outerRings[r], zb, { outwardNormal: { z: 0, flip: false } });
  }
  return bld.finish();
}

// 通用几何变换
export function transformMesh(mesh, { translate = [0, 0, 0], rotate = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const rx = (rotate[0] || 0) * DEG, ry = (rotate[1] || 0) * DEG, rz = (rotate[2] || 0) * DEG;
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const sxv = scale[0] ?? 1, syv = scale[1] ?? 1, szv = scale[2] ?? 1;
  const rot = (x, y, z) => {
    // Rz * Ry * Rx（与变换矩阵一致：先 X 再 Y 再 Z）
    let y1 = y * cx - z * sx, z1 = y * sx + z * cx, x1 = x;
    let x2 = x1 * cy + z1 * sy, z2 = -x1 * sy + z1 * cy;
    let x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
    return [x3, y3, z2];
  };
  const pos = new Float32Array(mesh.positions.length);
  const nor = new Float32Array(mesh.normals.length);
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i] * sxv, y = mesh.positions[i + 1] * syv, z = mesh.positions[i + 2] * szv;
    const p = rot(x, y, z);
    pos[i] = p[0] + translate[0]; pos[i + 1] = p[1] + translate[1]; pos[i + 2] = p[2] + translate[2];
    // 法线：近似按同样旋转（非均匀缩放时用 1/s 校正）
    const nRaw = [mesh.normals[i] / (sxv || 1), mesh.normals[i + 1] / (syv || 1), mesh.normals[i + 2] / (szv || 1)];
    const nn = rot(nRaw[0], nRaw[1], nRaw[2]);
    const l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
    nor[i] = nn[0] / l; nor[i + 1] = nn[1] / l; nor[i + 2] = nn[2] / l;
  }
  return { positions: pos, normals: nor, indices: mesh.indices, bounds: computeBounds(pos) };
}

export function mergeMeshes(meshes) {
  let totalV = 0, totalI = 0;
  for (const m of meshes) { totalV += m.positions.length; totalI += m.indices.length; }
  const pos = new Float32Array(totalV), nor = new Float32Array(totalV), idx = new Uint32Array(totalI);
  let vo = 0, io = 0, vBase = 0;
  for (const m of meshes) {
    pos.set(m.positions, vo); nor.set(m.normals, vo);
    for (let i = 0; i < m.indices.length; i++) idx[io + i] = m.indices[i] + vBase;
    vo += m.positions.length; io += m.indices.length; vBase += m.positions.length / 3;
  }
  return { positions: pos, normals: nor, indices: idx, bounds: computeBounds(pos) };
}

export function computeVertexNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    normals[a] += nx; normals[a + 1] += ny; normals[a + 2] += nz;
    normals[b] += nx; normals[b + 1] += ny; normals[b + 2] += nz;
    normals[c] += nx; normals[c + 1] += ny; normals[c + 2] += nz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (l > 1e-8) { normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l; }
    else { normals[i] = 0; normals[i + 1] = 0; normals[i + 2] = 1; }
  }
  return normals;
}

// 顶点变形：图钉（位置/旋转/缩放，多个融合不撕裂）、弯曲、扭转、场驱动
export function deformMesh(mesh, opts = {}) {
  const { pins = [], bendDeg = 0, twistDeg = 0, fieldFn = null } = opts;
  const positions = new Float32Array(mesh.positions);
  const bounds0 = mesh.bounds || computeBounds(positions);
  const ymid = bounds0.cy, H = Math.max(bounds0.h, 1);
  const pinList = pins.filter(p => p && p.enabled !== false);
  const hasPins = pinList.length > 0;
  const theta = (Number(bendDeg) || 0) * DEG;
  const twist = (Number(twistDeg) || 0) * DEG;
  const hasBend = Math.abs(theta) > 1e-6;
  const hasTwist = Math.abs(twist) > 1e-6;

  for (let i = 0; i < positions.length; i += 3) {
    let x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (hasPins) {
      let dx = 0, dy = 0, sumW = 0;
      for (const pin of pinList) {
        const px = pin.position?.[0] ?? 0, py = pin.position?.[1] ?? 0;
        const radius = Math.max(1, pin.radius ?? 180);
        const d = Math.hypot(x - px, y - py);
        if (d >= radius) continue;
        const t = 1 - d / radius;
        const w = smoothstep(0, 1, t);
        const a = (pin.rotation || 0) * DEG;
        const s = (pin.scale ?? 100) / 100;
        const co = Math.cos(a) * s, si = Math.sin(a) * s;
        const rx = x - px, ry = y - py;
        const qx = px + rx * co - ry * si, qy = py + rx * si + ry * co;
        dx += w * (qx - x); dy += w * (qy - y); sumW += w;
      }
      if (sumW > 1e-9) {
        const norm = sumW > 1 ? sumW : 1;
        x += dx / norm; y += dy / norm;
      }
    }
    if (hasBend) {
      const R = H / theta;
      const u = y - ymid;
      const phi = u / R;
      const ny = ymid + (R - z) * Math.sin(phi);
      const nz = R - (R - z) * Math.cos(phi);
      y = ny; z = nz;
    }
    if (hasTwist) {
      const a = ((y - ymid) / H) * twist;
      const co = Math.cos(a), si = Math.sin(a);
      const nx = x * co - z * si;
      const nz = x * si + z * co;
      x = nx; z = nz;
    }
    if (fieldFn) {
      const f = fieldFn([x, y, z]);
      if (f) { x += f[0] || 0; y += f[1] || 0; z += f[2] || 0; }
    }
    positions[i] = x; positions[i + 1] = y; positions[i + 2] = z;
  }
  const anyChange = hasPins || hasBend || hasTwist || !!fieldFn;
  const normals = anyChange ? computeVertexNormals(positions, mesh.indices) : mesh.normals;
  return { positions, normals, indices: mesh.indices, bounds: computeBounds(positions) };
}

// 基础实体
export function boxMesh(sx = 100, sy = 100, sz = 100) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const b = new MeshBuilder();
  // 8 个角
  const P = (x, y, z) => [x * hx, y * hy, z * hz];
  b.addQuadFlat(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1));     // +z
  b.addQuadFlat(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)); // -z
  b.addQuadFlat(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)); // -x
  b.addQuadFlat(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1));     // +x
  b.addQuadFlat(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1));     // +y
  b.addQuadFlat(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)); // -y
  // 修正面法线：以面顶点叉积为准（b.addQuadFlat 自动计算，绕向已按外法线排列）
  return b.finish();
}

export function cylinderMesh(radius = 50, height = 160, segments = 24, axis = 'y') {
  const b = new MeshBuilder();
  const h = height / 2, n = Math.max(6, Math.round(segments));
  const p = (a, y, r = radius) => {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    return axis === 'z' ? [x, y, -y * 0 + Math.sin(a) * r] : [x, y, z];
  };
  if (axis === 'y') {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const nx0 = c0, nz0 = s0, nx1 = c1, nz1 = s1;
      const i0 = b.addVertex(c0 * radius, -h, s0 * radius, nx0, 0, nz0);
      const i1 = b.addVertex(c1 * radius, -h, s1 * radius, nx1, 0, nz1);
      const i2 = b.addVertex(c1 * radius, h, s1 * radius, nx1, 0, nz1);
      const i3 = b.addVertex(c0 * radius, h, s0 * radius, nx0, 0, nz0);
      b.addTriangle(i0, i1, i2); b.addTriangle(i0, i2, i3);
    }
    // caps
    for (const sy of [-1, 1]) {
      const center = b.addVertex(0, sy * h, 0, 0, sy, 0);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        const v0 = b.addVertex(Math.cos(a0) * radius, sy * h, Math.sin(a0) * radius, 0, sy, 0);
        const v1 = b.addVertex(Math.cos(a1) * radius, sy * h, Math.sin(a1) * radius, 0, sy, 0);
        if (sy > 0) b.addTriangle(center, v1, v0); else b.addTriangle(center, v0, v1);
      }
    }
  } else {
    // axis = z（沿 z 轴的圆柱，用于车削类零件）
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const i0 = b.addVertex(c0 * radius, s0 * radius, -h, c0, s0, 0);
      const i1 = b.addVertex(c1 * radius, s1 * radius, -h, c1, s1, 0);
      const i2 = b.addVertex(c1 * radius, s1 * radius, h, c1, s1, 0);
      const i3 = b.addVertex(c0 * radius, s0 * radius, h, c0, s0, 0);
      b.addTriangle(i0, i2, i1); b.addTriangle(i0, i3, i2);
    }
    for (const sz of [-1, 1]) {
      const center = b.addVertex(0, 0, sz * h, 0, 0, sz);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        const v0 = b.addVertex(Math.cos(a0) * radius, Math.sin(a0) * radius, sz * h, 0, 0, sz);
        const v1 = b.addVertex(Math.cos(a1) * radius, Math.sin(a1) * radius, sz * h, 0, 0, sz);
        if (sz > 0) b.addTriangle(center, v0, v1); else b.addTriangle(center, v1, v0);
      }
    }
  }
  void p;
  return b.finish();
}

export { lerp };