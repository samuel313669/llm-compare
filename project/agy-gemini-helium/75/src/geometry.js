import {
  TAU,
  clamp,
  vec3Add,
  vec3Sub,
  vec3Cross,
  vec3Norm,
  vec3Scale,
  mat4Identity,
  mat4FromTRS,
  transformPoint,
  transformNormal,
  hexToRgb,
} from './math.js';

function rgb(c) {
  if (typeof c === 'string') return hexToRgb(c);
  return c;
}

/**
 * Procedural indexed mesh accumulator supporting cel attributes:
 * - position (vec3)
 * - normal (vec3)
 * - uv (vec2)
 * - color (vec3)
 * - params (vec4): x=outlineWidth, y=specAmount, z=emissive, w=subsurface
 * Grouped cleanly by texture key for minimal draw calls.
 */
export class SceneBuilder {
  constructor() {
    this.groups = new Map();
    this.dynamic = [];
  }

  _group(tex = 'white') {
    let g = this.groups.get(tex);
    if (!g) {
      g = {
        tex,
        pos: [],
        norm: [],
        uv: [],
        col: [],
        params: [],
        idx: [],
      };
      this.groups.set(tex, g);
    }
    return g;
  }

  /** Push raw mesh with optional TRS transform. */
  push(mesh, opts = {}) {
    const g = this._group(opts.tex || 'white');
    const base = g.pos.length / 3;
    const mat = opts.matrix || mat4FromTRS(opts.pos || [0, 0, 0], opts.rot || [0, 0, 0], opts.scale ?? 1);
    const colOverride = opts.color ? rgb(opts.color) : null;
    const tint = opts.tint ? rgb(opts.tint) : null;
    const outline = opts.outline ?? 0.014;
    const spec = opts.spec ?? 0.12;
    const emissive = opts.emissive ?? 0.0;
    const sss = opts.sss ?? 0.0;
    const uvScale = opts.uvScale || [1, 1];
    const uvOff = opts.uvOffset || [0, 0];

    const vCount = mesh.pos.length / 3;
    for (let i = 0; i < vCount; i++) {
      const px = mesh.pos[i * 3];
      const py = mesh.pos[i * 3 + 1];
      const pz = mesh.pos[i * 3 + 2];
      const tp = transformPoint(mat, [px, py, pz]);
      g.pos.push(tp[0], tp[1], tp[2]);

      const nx = mesh.norm[i * 3];
      const ny = mesh.norm[i * 3 + 1];
      const nz = mesh.norm[i * 3 + 2];
      const tn = transformNormal(mat, [nx, ny, nz]);
      g.norm.push(tn[0], tn[1], tn[2]);

      g.uv.push(mesh.uv[i * 2] * uvScale[0] + uvOff[0], mesh.uv[i * 2 + 1] * uvScale[1] + uvOff[1]);

      if (colOverride) {
        g.col.push(colOverride[0], colOverride[1], colOverride[2]);
      } else if (mesh.col) {
        const cr = mesh.col[i * 3];
        const cg = mesh.col[i * 3 + 1];
        const cb = mesh.col[i * 3 + 2];
        if (tint) {
          g.col.push(cr * tint[0], cg * tint[1], cb * tint[2]);
        } else {
          g.col.push(cr, cg, cb);
        }
      } else {
        g.col.push(1, 1, 1);
      }

      if (mesh.params) {
        g.params.push(
          opts.outline ?? mesh.params[i * 4],
          opts.spec ?? mesh.params[i * 4 + 1],
          opts.emissive ?? mesh.params[i * 4 + 2],
          opts.sss ?? mesh.params[i * 4 + 3]
        );
      } else {
        g.params.push(outline, spec, emissive, sss);
      }
    }

    const negDet = (
      mat[0] * (mat[5] * mat[10] - mat[6] * mat[9]) -
      mat[4] * (mat[1] * mat[10] - mat[2] * mat[9]) +
      mat[8] * (mat[1] * mat[6] - mat[2] * mat[5])
    ) < 0;

    for (let i = 0; i < mesh.idx.length; i += 3) {
      if (negDet) {
        g.idx.push(base + mesh.idx[i], base + mesh.idx[i + 2], base + mesh.idx[i + 1]);
      } else {
        g.idx.push(base + mesh.idx[i], base + mesh.idx[i + 1], base + mesh.idx[i + 2]);
      }
    }
    return this;
  }

  /** Build a local sub-mesh group (e.g. for animated props). */
  static createMesh() {
    return new SceneBuilder();
  }

  finalize() {
    const batches = [];
    for (const g of this.groups.values()) {
      if (g.idx.length === 0) continue;
      batches.push({
        tex: g.tex,
        pos: new Float32Array(g.pos),
        norm: new Float32Array(g.norm),
        uv: new Float32Array(g.uv),
        col: new Float32Array(g.col),
        params: new Float32Array(g.params),
        idx: new Uint32Array(g.idx),
      });
    }
    return batches;
  }

  // Convenience shorthands
  box(w, h, d, opts) { return this.push(makeBox(w, h, d, opts?.uvBox), opts); }
  cyl(rt, rb, h, seg = 14, opts) { return this.push(makeCylinder(rt, rb, h, seg, opts?.open), opts); }
  sphere(r, ws = 14, hs = 10, opts) { return this.push(makeSphere(r, ws, hs), opts); }
  cone(r, h, seg = 12, opts) { return this.push(makeCylinder(0, r, h, seg), opts); }
  torus(R, r, tubSeg = 20, radSeg = 8, opts) { return this.push(makeTorus(R, r, tubSeg, radSeg, opts?.arc), opts); }
  plane(w, d, sx = 1, sz = 1, opts) { return this.push(makePlane(w, d, sx, sz), opts); }
  tube(pts, r, seg = 8, closed = false, opts) { return this.push(makeTube(pts, r, seg, closed, opts?.taper), opts); }
  lathe(profile, seg = 16, opts) { return this.push(makeLathe(profile, seg), opts); }
  rock(rx, ry, rz, seed = 1, detail = 1, opts) { return this.push(makeRock(rx, ry, rz, seed, detail), opts); }
}

export function makeBox(w = 1, h = 1, d = 1, uvBox = false) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const faces = [
    // +Z front
    { n: [0, 0, 1], p: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]], u: uvBox ? [w, h] : [1, 1] },
    // -Z back
    { n: [0, 0, -1], p: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]], u: uvBox ? [w, h] : [1, 1] },
    // +X right
    { n: [1, 0, 0], p: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]], u: uvBox ? [d, h] : [1, 1] },
    // -X left
    { n: [-1, 0, 0], p: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]], u: uvBox ? [d, h] : [1, 1] },
    // +Y top
    { n: [0, 1, 0], p: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]], u: uvBox ? [w, d] : [1, 1] },
    // -Y bottom
    { n: [0, -1, 0], p: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]], u: uvBox ? [w, d] : [1, 1] },
  ];
  const pos = [], norm = [], uv = [], idx = [];
  let v = 0;
  for (const f of faces) {
    for (let i = 0; i < 4; i++) {
      pos.push(f.p[i][0], f.p[i][1], f.p[i][2]);
      norm.push(f.n[0], f.n[1], f.n[2]);
    }
    uv.push(0, f.u[1], f.u[0], f.u[1], f.u[0], 0, 0, 0);
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    v += 4;
  }
  return { pos, norm, uv, idx };
}

export function makePlane(w = 1, d = 1, sx = 1, sz = 1) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let iz = 0; iz <= sz; iz++) {
    const vz = iz / sz;
    const z = (vz - 0.5) * d;
    for (let ix = 0; ix <= sx; ix++) {
      const vx = ix / sx;
      const x = (vx - 0.5) * w;
      pos.push(x, 0, z);
      norm.push(0, 1, 0);
      uv.push(vx, vz);
    }
  }
  const stride = sx + 1;
  for (let iz = 0; iz < sz; iz++) {
    for (let ix = 0; ix < sx; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d0 = c + 1;
      idx.push(a, c, b, b, c, d0);
    }
  }
  return { pos, norm, uv, idx };
}

export function makeCylinder(rt = 0.5, rb = 0.5, h = 1, seg = 14, open = false) {
  const pos = [], norm = [], uv = [], idx = [];
  const hh = h * 0.5;
  const slope = (rb - rt) / (h || 1);
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const a = u * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    const n = vec3Norm([ca, slope, sa]);
    pos.push(ca * rt, hh, sa * rt);
    norm.push(n[0], n[1], n[2]);
    uv.push(u, 0);
    pos.push(ca * rb, -hh, sa * rb);
    norm.push(n[0], n[1], n[2]);
    uv.push(u, 1);
  }
  for (let i = 0; i < seg; i++) {
    const k = i * 2;
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  if (!open) {
    if (rt > 1e-5) {
      const c = pos.length / 3;
      pos.push(0, hh, 0);
      norm.push(0, 1, 0);
      uv.push(0.5, 0.5);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * TAU;
        pos.push(Math.cos(a) * rt, hh, Math.sin(a) * rt);
        norm.push(0, 1, 0);
        uv.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
      }
      for (let i = 0; i < seg; i++) idx.push(c, c + i + 2, c + i + 1);
    }
    if (rb > 1e-5) {
      const c = pos.length / 3;
      pos.push(0, -hh, 0);
      norm.push(0, -1, 0);
      uv.push(0.5, 0.5);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * TAU;
        pos.push(Math.cos(a) * rb, -hh, Math.sin(a) * rb);
        norm.push(0, -1, 0);
        uv.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
      }
      for (let i = 0; i < seg; i++) idx.push(c, c + i + 1, c + i + 2);
    }
  }
  return { pos, norm, uv, idx };
}

export function makeSphere(r = 0.5, ws = 16, hs = 12) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let iy = 0; iy <= hs; iy++) {
    const v = iy / hs;
    const phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let ix = 0; ix <= ws; ix++) {
      const u = ix / ws;
      const theta = u * TAU;
      const nx = sp * Math.cos(theta);
      const ny = cp;
      const nz = sp * Math.sin(theta);
      pos.push(nx * r, ny * r, nz * r);
      norm.push(nx, ny, nz);
      uv.push(u, v);
    }
  }
  const st = ws + 1;
  for (let iy = 0; iy < hs; iy++) {
    for (let ix = 0; ix < ws; ix++) {
      const a = iy * st + ix;
      const b = a + 1;
      const c = a + st;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  return { pos, norm, uv, idx };
}

export function makeTorus(R = 1, r = 0.1, tubSeg = 24, radSeg = 10, arc = TAU) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= tubSeg; i++) {
    const u = i / tubSeg;
    const a = u * arc;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= radSeg; j++) {
      const v = j / radSeg;
      const b = v * TAU;
      const cb = Math.cos(b), sb = Math.sin(b);
      const x = (R + r * cb) * ca;
      const y = r * sb;
      const z = (R + r * cb) * sa;
      pos.push(x, y, z);
      norm.push(cb * ca, sb, cb * sa);
      uv.push(u, v);
    }
  }
  const st = radSeg + 1;
  for (let i = 0; i < tubSeg; i++) {
    for (let j = 0; j < radSeg; j++) {
      const a = i * st + j;
      const b = (i + 1) * st + j;
      const c = a + 1;
      const d = b + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { pos, norm, uv, idx };
}

/** Sweep circular profile along 3D polyline with optional radius taper fn(t). */
export function makeTube(points, radius = 0.08, seg = 8, closed = false, taperFn = null) {
  const n = points.length;
  const pos = [], norm = [], uv = [], idx = [];
  let prevUp = [0, 1, 0];
  let accumLen = 0;

  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[i === 0 ? (closed ? n - 1 : 0) : i - 1];
    const next = points[i === n - 1 ? (closed ? 0 : n - 1) : i + 1];
    if (i > 0) accumLen += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    let T = vec3Norm(vec3Sub(next, prev));
    if (Math.abs(T[0] * prevUp[0] + T[1] * prevUp[1] + T[2] * prevUp[2]) > 0.94) {
      prevUp = Math.abs(T[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1];
    }
    const B = vec3Norm(vec3Cross(T, prevUp));
    const N = vec3Norm(vec3Cross(B, T));
    prevUp = N;

    const t = i / Math.max(1, n - 1);
    const r = typeof radius === 'function' ? radius(t) : (taperFn ? radius * taperFn(t) : radius);

    for (let j = 0; j <= seg; j++) {
      const v = j / seg;
      const a = v * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = N[0] * ca + B[0] * sa;
      const ny = N[1] * ca + B[1] * sa;
      const nz = N[2] * ca + B[2] * sa;
      pos.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r);
      norm.push(nx, ny, nz);
      uv.push(v, accumLen * 0.5);
    }
  }

  const st = seg + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * st + j;
      const b = a + st;
      const c = a + 1;
      const d = b + 1;
      idx.push(a, b, c, c, b, d);
    }
  }
  return { pos, norm, uv, idx };
}

/** Revolve 2D [r, y] profile around Y axis. */
export function makeLathe(profile, seg = 16) {
  const pos = [], norm = [], uv = [], idx = [];
  const m = profile.length;
  for (let i = 0; i < m; i++) {
    const [r, y] = profile[i];
    const [rp, yp] = profile[Math.max(0, i - 1)];
    const [rn, yn] = profile[Math.min(m - 1, i + 1)];
    const dr = rn - rp;
    const dy = yn - yp;
    const len = Math.hypot(dr, dy) || 1;
    const nr = dy / len;
    const ny = -dr / len;
    const v = i / Math.max(1, m - 1);
    for (let j = 0; j <= seg; j++) {
      const u = j / seg;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, y, sa * r);
      norm.push(ca * nr, ny, sa * nr);
      uv.push(u, v);
    }
  }
  const st = seg + 1;
  for (let i = 0; i < m - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * st + j;
      const b = a + st;
      const c = a + 1;
      const d = b + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { pos, norm, uv, idx };
}

/** Stylized sculpted faceted/smooth boulder. */
export function makeRock(rx = 0.5, ry = 0.35, rz = 0.45, seed = 1, hs = 7, ws = 10) {
  const m = makeSphere(1, ws, hs);
  for (let i = 0; i < m.pos.length; i += 3) {
    const x = m.pos[i], y = m.pos[i + 1], z = m.pos[i + 2];
    const d1 = Math.sin(x * 3.1 + seed * 1.7) * Math.cos(y * 2.7 - seed * 0.9) * Math.sin(z * 2.9 + seed * 2.3);
    const d2 = Math.cos(x * 5.2 - z * 4.3 + seed * 3.1) * 0.08;
    const s = 1 + d1 * 0.22 + d2;
    let ny = y;
    if (ny < -0.35) ny = -0.35 + (ny + 0.35) * 0.35; // flat-ish bottom
    m.pos[i] = x * rx * s;
    m.pos[i + 1] = ny * ry * s;
    m.pos[i + 2] = z * rz * s;
  }
  recomputeNormals(m);
  return m;
}

export function recomputeNormals(mesh) {
  const n = new Float32Array(mesh.pos.length);
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const ia = mesh.idx[i] * 3, ib = mesh.idx[i + 1] * 3, ic = mesh.idx[i + 2] * 3;
    const ax = mesh.pos[ia], ay = mesh.pos[ia + 1], az = mesh.pos[ia + 2];
    const bx = mesh.pos[ib] - ax, by = mesh.pos[ib + 1] - ay, bz = mesh.pos[ib + 2] - az;
    const cx = mesh.pos[ic] - ax, cy = mesh.pos[ic + 1] - ay, cz = mesh.pos[ic + 2] - az;
    const nx = by * cz - bz * cy;
    const ny = bz * cx - bx * cz;
    const nz = bx * cy - by * cx;
    n[ia] += nx; n[ia + 1] += ny; n[ia + 2] += nz;
    n[ib] += nx; n[ib + 1] += ny; n[ib + 2] += nz;
    n[ic] += nx; n[ic + 1] += ny; n[ic + 2] += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  mesh.norm = Array.from(n);
  return mesh;
}

/**
 * Curved Japanese kawara roof slab with upturned eaves (sori) and optional thickness.
 * Spanning [-w/2, w/2] along X (ridge), [zStart, zEnd] along Z (slope direction).
 */
export function makeCurvedRoofSlope(w, z0, z1, y0, y1, sag = 0.28, thick = 0.12, segX = 10, segZ = 10, holeFn = null) {
  const pos = [], norm = [], uv = [], idx = [];
  const topBase = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const z = z0 + (z1 - z0) * tz;
    // concave curve + slight upward kick near outer eave
    const yBase = y0 + (y1 - y0) * tz - sag * Math.sin(tz * Math.PI);
    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const x = (tx - 0.5) * w;
      const tipLift = Math.pow(Math.abs(tx - 0.5) * 2, 2.6) * tz * 0.14;
      pos.push(x, yBase + tipLift, z);
      norm.push(0, 1, 0);
      uv.push(tx * w * 0.85, tz * Math.abs(z1 - z0) * 1.15);
    }
  }
  const st = segX + 1;
  const botBase = pos.length / 3;
  for (let i = 0; i < botBase; i++) {
    pos.push(pos[i * 3], pos[i * 3 + 1] - thick, pos[i * 3 + 2]);
    norm.push(0, -1, 0);
    uv.push(uv[i * 2], uv[i * 2 + 1]);
  }
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const cx = (((ix + 0.5) / segX) - 0.5) * w;
      const cz = z0 + (z1 - z0) * ((iz + 0.5) / segZ);
      if (holeFn && holeFn(cx, cz)) continue;
      const a = topBase + iz * st + ix;
      const b = a + 1;
      const c = a + st;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
      const ab = botBase + a, bb = botBase + b, cb = botBase + c, db = botBase + d;
      idx.push(ab, bb, cb, bb, db, cb);
    }
  }
  // Stitch perimeter edges
  for (let ix = 0; ix < segX; ix++) {
    // edge z0
    const a = ix, b = ix + 1;
    idx.push(a, b, botBase + a, b, botBase + b, botBase + a);
    // edge z1
    const c = segZ * st + ix, d = c + 1;
    idx.push(c, botBase + c, d, d, botBase + c, botBase + d);
  }
  for (let iz = 0; iz < segZ; iz++) {
    const a = iz * st, c = a + st;
    idx.push(a, botBase + a, c, c, botBase + a, botBase + c);
    const b = iz * st + segX, d = b + st;
    idx.push(b, d, botBase + b, d, botBase + d, botBase + b);
  }
  const mesh = { pos, norm, uv, idx };
  recomputeNormals(mesh);
  return mesh;
}

/**
 * Extrude a 2D closed polygon [{x, z}, ...] vertically from yBot to yTop.
 * Optionally add scallop wave radius in caller.
 */
export function makeExtrudedPoly(pts, yBot, yTop, uvScale = 0.25) {
  const n = pts.length;
  const pos = [], norm = [], uv = [], idx = [];
  // Compute centroid
  let cx = 0, cz = 0;
  for (const p of pts) { cx += p[0]; cz += p[1]; }
  cx /= n; cz /= n;

  // Ensure CCW in XZ (+Y normal means p[i+1]-p[i] cross (0,1,0)) -> actually verify signed area
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const ring = area > 0 ? [...pts].reverse() : pts;

  // Top cap
  const tc = pos.length / 3;
  pos.push(cx, yTop, cz); norm.push(0, 1, 0); uv.push(0.5, 0.5);
  for (let i = 0; i < n; i++) {
    pos.push(ring[i][0], yTop, ring[i][1]);
    norm.push(0, 1, 0);
    uv.push((ring[i][0] - cx) * uvScale + 0.5, (ring[i][1] - cz) * uvScale + 0.5);
  }
  for (let i = 0; i < n; i++) {
    idx.push(tc, tc + 1 + i, tc + 1 + ((i + 1) % n));
  }

  // Bottom cap
  const bc = pos.length / 3;
  pos.push(cx, yBot, cz); norm.push(0, -1, 0); uv.push(0.5, 0.5);
  for (let i = 0; i < n; i++) {
    pos.push(ring[i][0], yBot, ring[i][1]);
    norm.push(0, -1, 0);
    uv.push((ring[i][0] - cx) * uvScale + 0.5, (ring[i][1] - cz) * uvScale + 0.5);
  }
  for (let i = 0; i < n; i++) {
    idx.push(bc, bc + 1 + ((i + 1) % n), bc + 1 + i);
  }

  // Side walls (flat normals per segment for crisp cel edges)
  let uDist = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    // outward normal for CW-in-XZ (after reverse)
    const nx = -dz / len, nz = dx / len;
    const base = pos.length / 3;
    pos.push(a[0], yTop, a[1], b[0], yTop, b[1], b[0], yBot, b[1], a[0], yBot, a[1]);
    for (let k = 0; k < 4; k++) norm.push(nx, 0, nz);
    const u0 = uDist * uvScale, u1 = (uDist + len) * uvScale;
    uv.push(u0, 0, u1, 0, u1, (yTop - yBot) * uvScale, u0, (yTop - yBot) * uvScale);
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    uDist += len;
  }
  return { pos, norm, uv, idx };
}

/** Generate a star-shaped slice polygon (for starfruit / star ornaments). */
export function makeStarPrism(outerR, innerR, height, points = 5) {
  const poly = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU - Math.PI * 0.5;
    const r = i % 2 === 0 ? outerR : innerR;
    poly.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return makeExtrudedPoly(poly, -height * 0.5, height * 0.5, 1.0 / (outerR * 2));
}

/** Terrain height-field mesh over [x0,x1] × [z0,z1] with custom heightFn(x,z) and colorFn(x,z,y). */
export function makeTerrainPatch(x0, x1, z0, z1, segX, segZ, heightFn, colorFn = null, holeFn = null) {
  const pos = [], norm = [], uv = [], col = [], idx = [];
  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const z = z0 + (z1 - z0) * tz;
    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const x = x0 + (x1 - x0) * tx;
      const y = heightFn(x, z);
      pos.push(x, y, z);
      norm.push(0, 1, 0);
      uv.push(tx * (x1 - x0) * 0.25, tz * (z1 - z0) * 0.25);
      if (colorFn) {
        const c = colorFn(x, z, y);
        col.push(c[0], c[1], c[2]);
      } else {
        col.push(1, 1, 1);
      }
    }
  }
  const st = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const cx = x0 + (x1 - x0) * ((ix + 0.5) / segX);
      const cz = z0 + (z1 - z0) * ((iz + 0.5) / segZ);
      if (holeFn && holeFn(cx, cz)) continue;
      const a = iz * st + ix;
      const b = a + 1;
      const c = a + st;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const mesh = { pos, norm, uv, col, idx };
  recomputeNormals(mesh);
  return mesh;
}

/** Generate arched bridge deck + rails between x=-len/2..len/2. */
export function makeArchDeck(len, width, rise, thick, seg = 16) {
  const pos = [], norm = [], uv = [], idx = [];
  const hw = width * 0.5;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = (t - 0.5) * len;
    const y = Math.sin(t * Math.PI) * rise;
    // top row
    pos.push(x, y, -hw, x, y, hw);
    norm.push(0, 1, 0, 0, 1, 0);
    uv.push(t * 2, 0, t * 2, 1);
    // bottom row
    pos.push(x, y - thick, -hw, x, y - thick, hw);
    norm.push(0, -1, 0, 0, -1, 0);
    uv.push(t * 2, 0, t * 2, 1);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 4, b = a + 4;
    // top
    idx.push(a, a + 1, b, b, a + 1, b + 1);
    // bottom
    idx.push(a + 2, b + 2, a + 3, b + 2, b + 3, a + 3);
    // -Z side
    idx.push(a, b, a + 2, b, b + 2, a + 2);
    // +Z side
    idx.push(a + 1, a + 3, b + 1, b + 1, a + 3, b + 3);
  }
  const mesh = { pos, norm, uv, idx };
  recomputeNormals(mesh);
  return mesh;
}

/** Single sculpted vertical wall strip following heightFn(x, z) along polyline [(x,z)...]. */
export function makeScallopedCrust(centerX, centerZ, rInner, rOuter, yBot, yTop, seg, angStart, angEnd, scallopCount = 22) {
  const pos = [], norm = [], uv = [], idx = [];
  const baseIdx = (i) => i * 4;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const a = angStart + (angEnd - angStart) * u;
    const wave = 0.5 + 0.5 * Math.sin(a * scallopCount);
    const ro = rOuter + wave * 0.22;
    const ri = rInner + wave * 0.08;
    const topY = yTop + wave * 0.08;
    const ca = Math.cos(a), sa = Math.sin(a);
    // 0: inner top, 1: outer top, 2: outer bot, 3: inner bot
    pos.push(
      centerX + ca * ri, topY, centerZ + sa * ri,
      centerX + ca * ro, topY, centerZ + sa * ro,
      centerX + ca * (ro - 0.14), yBot, centerZ + sa * (ro - 0.14),
      centerX + ca * (ri - 0.05), yBot, centerZ + sa * (ri - 0.05)
    );
    norm.push(0, 1, 0, 0, 1, 0, ca, -0.2, sa, -ca, -0.2, -sa);
    uv.push(u * 6, 0, u * 6, 0.35, u * 6, 0.95, u * 6, 0.65);
  }
  for (let i = 0; i < seg; i++) {
    const k = baseIdx(i), k2 = baseIdx(i + 1);
    // top lip
    idx.push(k, k2, k + 1, k + 1, k2, k2 + 1);
    // outer wall
    idx.push(k + 1, k2 + 1, k + 2, k + 2, k2 + 1, k2 + 2);
    // inner wall
    idx.push(k + 3, k2 + 3, k, k, k2 + 3, k2);
    // bottom
    idx.push(k + 2, k2 + 2, k + 3, k + 3, k2 + 2, k2 + 3);
  }
  // end caps
  const capEnd = (i, flip) => {
    const k = baseIdx(i);
    if (!flip) idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    else idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  };
  capEnd(0, false);
  capEnd(seg, true);
  const mesh = { pos, norm, uv, idx };
  recomputeNormals(mesh);
  return mesh;
}

/** Single sculpted vertical 3D maple/ginkgo/cluster card for instanced foliage. */
export function makeFoliageCrossMesh() {
  // 2 intersecting curved diamond planes -> reads volumetric from every angle with zero flat billboard edges!
  const pos = [], norm = [], uv = [], idx = [];
  const addQuad = (angle, tilt, yOff = 0) => {
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const base = pos.length / 3;
    const pts = [
      [-0.52, -0.45 + yOff, 0.0],
      [0.52, -0.45 + yOff, 0.0],
      [0.52, 0.52 + yOff, tilt],
      [-0.52, 0.52 + yOff, tilt],
    ];
    for (let i = 0; i < 4; i++) {
      const [px, py, pz] = pts[i];
      const rx = px * ca - pz * sa;
      const rz = px * sa + pz * ca;
      pos.push(rx, py, rz);
      // Soft spherical puff normal biased upward for luscious anime cel foliage!
      const n = vec3Norm([rx * 0.7, 0.65 + (py * 0.6), rz * 0.7]);
      norm.push(n[0], n[1], n[2]);
    }
    uv.push(0, 1, 1, 1, 1, 0, 0, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  addQuad(0, 0.16, 0.0);
  addQuad(Math.PI * 0.5, -0.14, 0.02);
  addQuad(Math.PI * 0.25, 0.24, 0.06);
  return { pos, norm, uv, idx };
}

/**
 * Build a crisp square/rectangular wall panel in the YZ plane (thickness along X)
 * with a clean circular window cutout (marumado) centered at (y=cy, z=cz).
 */
export function makeRoundWindowWall(thick, halfH, halfZ, holeR, seg = 32) {
  const pos = [], norm = [], uv = [], idx = [];
  const hx = thick * 0.5;
  const projectSquare = (a) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    const tx = Math.abs(ca) > 1e-5 ? halfZ / Math.abs(ca) : 1e9;
    const ty = Math.abs(sa) > 1e-5 ? halfH / Math.abs(sa) : 1e9;
    const t = Math.min(tx, ty);
    return [sa * t, ca * t]; // [y, z]
  };
  for (let side = 0; side < 2; side++) {
    const x = side === 0 ? hx : -hx;
    const nx = side === 0 ? 1 : -1;
    const base = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU;
      const iy = Math.sin(a) * holeR;
      const iz = Math.cos(a) * holeR;
      const [oy, oz] = projectSquare(a);
      pos.push(x, iy, iz, x, oy, oz);
      norm.push(nx, 0, 0, nx, 0, 0);
      uv.push(iz / (halfZ * 2) + 0.5, 0.5 - iy / (halfH * 2), oz / (halfZ * 2) + 0.5, 0.5 - oy / (halfH * 2));
    }
    for (let i = 0; i < seg; i++) {
      const k = base + i * 2;
      if (side === 0) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  // Inner circular window reveal rim
  const rBase = pos.length / 3;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * TAU;
    const sy = Math.sin(a), cz = Math.cos(a);
    pos.push(hx, sy * holeR, cz * holeR, -hx, sy * holeR, cz * holeR);
    norm.push(0, -sy, -cz, 0, -sy, -cz);
    uv.push(i / seg, 0, i / seg, 1);
  }
  for (let i = 0; i < seg; i++) {
    const k = rBase + i * 2;
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  return { pos, norm, uv, idx };
}

