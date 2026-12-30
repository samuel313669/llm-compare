import {
  classifyContours, flattenPaths, triangulateGroups, offsetContour, pathBounds, signedArea, polylineLength,
} from "./geom.js";
import { add, sub, mul, norm, cross3, dist, lerp, fbm2, clamp, composeTRS, transformPoint, DEG } from "./math.js";

export function extrudePaths(paths, depth, bevel) {
  const groups = classifyContours(paths);
  const d = Math.max(0.01, depth);
  const bev = Math.max(0, Math.min(bevel, d * 0.45));
  const positions = [];
  const normals = [];
  const indices = [];
  const pushV = (p, n) => { positions.push(p[0], p[1], p[2]); normals.push(n[0], n[1], n[2]); return positions.length / 3 - 1; };

  const zF = d / 2, zB = -d / 2;
  const zFi = zF - bev, zBi = zB + bev;

  for (const g of groups) {
    const outer = signedArea(g.outer) < 0 ? g.outer.slice().reverse() : g.outer.slice();
    const holes = g.holes.map((h) => (signedArea(h) > 0 ? h.slice().reverse() : h.slice()));
    const front = triangulateGroups([{ outer, holes }]);
    const addCap = (z, nz, flip) => {
      const base = positions.length / 3;
      for (let i = 0; i < front.positions.length; i += 2) pushV([front.positions[i], front.positions[i + 1], z], [0, 0, nz]);
      for (let i = 0; i < front.indices.length; i += 3) {
        if (flip) indices.push(base + front.indices[i], base + front.indices[i + 2], base + front.indices[i + 1]);
        else indices.push(base + front.indices[i], base + front.indices[i + 1], base + front.indices[i + 2]);
      }
    };
    const insetOuter = bev > 0.2 ? offsetContour(outer, -bev) : outer;
    const insetHoles = holes.map((h) => (bev > 0.2 ? offsetContour(h, bev) : h));
    if (bev > 0.2) {
      const cap = triangulateGroups([{ outer: insetOuter, holes: insetHoles }]);
      const addInset = (z, nz, flip) => {
        const base = positions.length / 3;
        for (let i = 0; i < cap.positions.length; i += 2) pushV([cap.positions[i], cap.positions[i + 1], z], [0, 0, nz]);
        for (let i = 0; i < cap.indices.length; i += 3) {
          if (flip) indices.push(base + cap.indices[i], base + cap.indices[i + 2], base + cap.indices[i + 1]);
          else indices.push(base + cap.indices[i], base + cap.indices[i + 1], base + cap.indices[i + 2]);
        }
      };
      addInset(zF, 1, false);
      addInset(zB, -1, true);
      addBevelRing(outer, insetOuter, zFi, zF, 1, pushV, indices);
      addBevelRing(outer, insetOuter, zBi, zB, -1, pushV, indices);
      for (const h of holes) {
        const ih = offsetContour(h, bev);
        addBevelRing(h, ih, zFi, zF, 1, pushV, indices, true);
        addBevelRing(h, ih, zBi, zB, -1, pushV, indices, true);
      }
      addWalls(insetOuter, zBi, zFi, pushV, indices, false);
      for (const h of insetHoles) addWalls(h, zBi, zFi, pushV, indices, true);
    } else {
      addCap(zF, 1, false);
      addCap(zB, -1, true);
      addWalls(outer, zB, zF, pushV, indices, false);
      for (const h of holes) addWalls(h, zB, zF, pushV, indices, true);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint32Array(indices),
    depth: d,
  };
}

function addWalls(contour, z0, z1, pushV, indices, hole) {
  const n = contour.length;
  if (n < 2) return;
  for (let i = 0; i < n; i++) {
    const a = contour[i], b = contour[(i + 1) % n];
    let nx = b[1] - a[1], ny = -(b[0] - a[0]);
    const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    if (hole) { nx = -nx; ny = -ny; }
    const i0 = pushV([a[0], a[1], z0], [nx, ny, 0]);
    const i1 = pushV([b[0], b[1], z0], [nx, ny, 0]);
    const i2 = pushV([b[0], b[1], z1], [nx, ny, 0]);
    const i3 = pushV([a[0], a[1], z1], [nx, ny, 0]);
    indices.push(i0, i1, i2, i0, i2, i3);
  }
}

function addBevelRing(src, dst, z0, z1, nz, pushV, indices, hole = false) {
  const n = Math.min(src.length, dst.length);
  for (let i = 0; i < n; i++) {
    const a = src[i], b = src[(i + 1) % n];
    const c = dst[(i + 1) % n], d = dst[i];
    const nrm = norm(cross3([b[0] - a[0], b[1] - a[1], 0], [d[0] - a[0], d[1] - a[1], z1 - z0]));
    if (hole) { nrm[0] *= -1; nrm[1] *= -1; }
    const i0 = pushV([a[0], a[1], z0], nrm);
    const i1 = pushV([b[0], b[1], z0], nrm);
    const i2 = pushV([c[0], c[1], z1], nrm);
    const i3 = pushV([d[0], d[1], z1], nrm);
    indices.push(i0, i1, i2, i0, i2, i3);
  }
}

export function meshFromTriangles2D(paths) {
  const groups = classifyContours(paths);
  const tri = triangulateGroups(groups);
  const positions = [];
  const normals = [];
  for (let i = 0; i < tri.positions.length; i += 2) {
    positions.push(tri.positions[i], tri.positions[i + 1], 0);
    normals.push(0, 0, 1);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: tri.indices, depth: 0 };
}

export function cloneMesh(m) {
  return {
    positions: new Float32Array(m.positions),
    normals: new Float32Array(m.normals),
    indices: new Uint32Array(m.indices),
    depth: m.depth,
  };
}

export function transformMesh(mesh, mat) {
  const out = cloneMesh(mesh);
  for (let i = 0; i < out.positions.length; i += 3) {
    const p = transformPoint(mat, [out.positions[i], out.positions[i + 1], out.positions[i + 2]]);
    out.positions[i] = p[0]; out.positions[i + 1] = p[1]; out.positions[i + 2] = p[2];
    const n = mesh.normals;
    const nn = norm([
      mat[0] * n[i] + mat[4] * n[i + 1] + mat[8] * n[i + 2],
      mat[1] * n[i] + mat[5] * n[i + 1] + mat[9] * n[i + 2],
      mat[2] * n[i] + mat[6] * n[i + 1] + mat[10] * n[i + 2],
    ]);
    out.normals[i] = nn[0]; out.normals[i + 1] = nn[1]; out.normals[i + 2] = nn[2];
  }
  return out;
}

export function recomputeNormals(mesh) {
  const nrm = new Float32Array(mesh.positions.length);
  const idx = mesh.indices, p = mesh.positions;
  for (let i = 0; i < idx.length; i += 3) {
    const ia = idx[i] * 3, ib = idx[i + 1] * 3, ic = idx[i + 2] * 3;
    const ax = p[ia], ay = p[ia + 1], az = p[ia + 2];
    const e1 = [p[ib] - ax, p[ib + 1] - ay, p[ib + 2] - az];
    const e2 = [p[ic] - ax, p[ic + 1] - ay, p[ic + 2] - az];
    const n = cross3(e1, e2);
    for (const k of [ia, ib, ic]) { nrm[k] += n[0]; nrm[k + 1] += n[1]; nrm[k + 2] += n[2]; }
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const L = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
    mesh.normals[i] = nrm[i] / L; mesh.normals[i + 1] = nrm[i + 1] / L; mesh.normals[i + 2] = nrm[i + 2] / L;
  }
}

export function applyBendTwist(mesh, bend, twist) {
  if (Math.abs(bend) < 1e-4 && Math.abs(twist) < 1e-4) return mesh;
  const p = mesh.positions;
  let miny = Infinity, maxy = -Infinity;
  for (let i = 1; i < p.length; i += 3) { miny = Math.min(miny, p[i]); maxy = Math.max(maxy, p[i]); }
  const h = Math.max(1, maxy - miny);
  const b = bend * DEG, tw = twist * DEG;
  for (let i = 0; i < p.length; i += 3) {
    let x = p[i], y = p[i + 1], z = p[i + 2];
    if (Math.abs(tw) > 1e-5) {
      const a = ((y - miny) / h - 0.5) * tw;
      const c = Math.cos(a), s = Math.sin(a);
      const nx = x * c - z * s, nz = x * s + z * c;
      x = nx; z = nz;
    }
    if (Math.abs(b) > 1e-5) {
      const a = ((y - miny) / h - 0.5) * b;
      const c = Math.cos(a), s = Math.sin(a);
      const ny = (y - (miny + maxy) / 2) * c - z * s;
      const nz = (y - (miny + maxy) / 2) * s + z * c;
      y = ny + (miny + maxy) / 2; z = nz;
    }
    p[i] = x; p[i + 1] = y; p[i + 2] = z;
  }
  recomputeNormals(mesh);
  return mesh;
}

export function applyPins(mesh, pins) {
  if (!pins?.length) return mesh;
  const p = mesh.positions;
  const rest = pins.map((pin) => pin.rest);
  for (let i = 0; i < p.length; i += 3) {
    const v = [p[i], p[i + 1], p[i + 2]];
    let wsum = 0;
    const acc = [0, 0, 0];
    let nearest = 0, nd = Infinity;
    pins.forEach((pin, pi) => {
      const d = dist(v, pin.rest) + 1e-4;
      if (d < nd) { nd = d; nearest = pi; }
      const w = 1 / (d * d);
      const r = pin._evalRot || 0, s = (pin._evalScale ?? 100) / 100;
      const dx = v[0] - pin.rest[0], dy = v[1] - pin.rest[1];
      const c = Math.cos(r * DEG), sn = Math.sin(r * DEG);
      const lx = (dx * c - dy * sn) * s, ly = (dx * sn + dy * c) * s;
      const dest = pin._evalPos || pin.rest;
      acc[0] += (dest[0] + lx) * w;
      acc[1] += (dest[1] + ly) * w;
      acc[2] += (dest[2] + (v[2] - pin.rest[2]) * s) * w;
      wsum += w;
    });
    if (wsum > 0) {
      p[i] = acc[0] / wsum; p[i + 1] = acc[1] / wsum; p[i + 2] = acc[2] / wsum;
    }
    void nearest; void rest;
  }
  recomputeNormals(mesh);
  return mesh;
}

export function fieldInfluence(field, p, time) {
  const pos = field._pos || [0, 0, 0];
  const d = dist(p, pos);
  const r = Math.max(1, field._radius ?? 200);
  const fall = Math.pow(clamp(1 - d / r, 0, 1), field._falloff ?? 1.4);
  const str = (field._strength ?? 1) * fall;
  if (field.kind === "noise") {
    const f = field._frequency ?? 0.012;
    const n = fbm2(p[0] * f + time * 0.2, p[1] * f, 3) * 2 - 1;
    const n2 = fbm2(p[0] * f, p[1] * f + 19, 7) * 2 - 1;
    const n3 = fbm2(p[1] * f, p[2] * f, 11) * 2 - 1;
    return { vec: [n * str * 40, n2 * str * 40, n3 * str * 20], mag: str, fall };
  }
  if (field.kind === "vortex") {
    const axis = field._axis || [0, 0, 1];
    const rel = sub(p, pos);
    const tang = norm(cross3(axis, rel));
    return { vec: mul(tang, str * 80), mag: str, fall };
  }
  const dir = d > 1e-4 ? mul(sub(p, pos), 1 / d) : [0, 0, 0];
  return { vec: mul(dir, str * 30), mag: str, fall };
}

export function applyFields(mesh, fields, time) {
  if (!fields?.length) return mesh;
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) {
    let v = [p[i], p[i + 1], p[i + 2]];
    for (const f of fields) {
      const inf = fieldInfluence(f, v, time);
      v = add(v, inf.vec);
    }
    p[i] = v[0]; p[i + 1] = v[1]; p[i + 2] = v[2];
  }
  recomputeNormals(mesh);
  return mesh;
}

export function sampleSurface(mesh, count, rand) {
  const idx = mesh.indices, p = mesh.positions, nrm = mesh.normals;
  const areas = [];
  let total = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ab = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const ac = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const cr = cross3(ab, ac);
    const area = Math.hypot(cr[0], cr[1], cr[2]) * 0.5;
    total += area; areas.push(total);
  }
  const out = [];
  if (!areas.length) return out;
  for (let s = 0; s < count; s++) {
    const r = rand() * total;
    let t = 0;
    while (t < areas.length - 1 && areas[t] < r) t++;
    const i = t * 3;
    const ia = idx[i] * 3, ib = idx[i + 1] * 3, ic = idx[i + 2] * 3;
    let u = rand(), v = rand();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    const pos = [
      p[ia] * w + p[ib] * u + p[ic] * v,
      p[ia + 1] * w + p[ib + 1] * u + p[ic + 1] * v,
      p[ia + 2] * w + p[ib + 2] * u + p[ic + 2] * v,
    ];
    const nor = norm([
      nrm[ia] * w + nrm[ib] * u + nrm[ic] * v,
      nrm[ia + 1] * w + nrm[ib + 1] * u + nrm[ic + 1] * v,
      nrm[ia + 2] * w + nrm[ib + 2] * u + nrm[ic + 2] * v,
    ]);
    out.push({ p: pos, n: nor });
  }
  return out;
}

export function collideMesh(mesh, prev, next, radius = 1) {
  const idx = mesh.indices, p = mesh.positions;
  if (!mesh._bounds) mesh._bounds = meshBounds(mesh);
  const b = mesh._bounds;
  const minx = Math.min(prev[0], next[0]) - radius, maxx = Math.max(prev[0], next[0]) + radius;
  const miny = Math.min(prev[1], next[1]) - radius, maxy = Math.max(prev[1], next[1]) + radius;
  const minz = Math.min(prev[2], next[2]) - radius, maxz = Math.max(prev[2], next[2]) + radius;
  if (maxx < b.min[0] || minx > b.max[0] || maxy < b.min[1] || miny > b.max[1] || maxz < b.min[2] || minz > b.max[2]) return null;
  const dir = sub(next, prev);
  const distMove = Math.hypot(dir[0], dir[1], dir[2]);
  if (distMove < 1e-8) return null;
  const nd = mul(dir, 1 / distMove);
  let best = null;
  for (let i = 0; i < idx.length; i += 3) {
    const a = [p[idx[i] * 3], p[idx[i] * 3 + 1], p[idx[i] * 3 + 2]];
    const b = [p[idx[i + 1] * 3], p[idx[i + 1] * 3 + 1], p[idx[i + 1] * 3 + 2]];
    const c = [p[idx[i + 2] * 3], p[idx[i + 2] * 3 + 1], p[idx[i + 2] * 3 + 2]];
    const hit = rayTri(prev, nd, a, b, c);
    if (hit && hit.t <= distMove + radius && (!best || hit.t < best.t)) {
      const n = norm(cross3(sub(b, a), sub(c, a)));
      best = { t: hit.t, point: hit.point, n };
    }
  }
  return best;
}

function rayTri(orig, dir, a, b, c) {
  const e1 = sub(b, a), e2 = sub(c, a);
  const pvec = cross3(dir, e2);
  const det = e1[0] * pvec[0] + e1[1] * pvec[1] + e1[2] * pvec[2];
  if (Math.abs(det) < 1e-10) return null;
  const inv = 1 / det;
  const tvec = sub(orig, a);
  const u = (tvec[0] * pvec[0] + tvec[1] * pvec[1] + tvec[2] * pvec[2]) * inv;
  if (u < 0 || u > 1) return null;
  const q = cross3(tvec, e1);
  const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) * inv;
  if (v < 0 || u + v > 1) return null;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
  if (t < 0) return null;
  return { t, point: add(orig, mul(dir, t)) };
}

export function meshBounds(mesh) {
  const p = mesh.positions;
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }
  }
  return { min, max };
}

export { pathBounds, flattenPaths, polylineLength, composeTRS };
