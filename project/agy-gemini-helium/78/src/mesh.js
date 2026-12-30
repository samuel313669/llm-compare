// Procedural geometry builder producing interleaved static/dynamic WebGL2 meshes
// Stride = 12 floats: px,py,pz, nx,ny,nz, u,v, cr,cg,cb, ao_mat_wind packed?
// Keep explicit clarity: 14 floats? Actually 12 floats + separate? Wait:
// [px, py, pz, nx, ny, nz, u, v, r, g, b, ao, mat, wind] = 14 floats (56 bytes) — super clean & fast!

import { TAU, clamp, lerp, v3, fbm2D, noise3D, m4 } from './math.js';

export const VERTEX_FLOATS = 14;
export const VERTEX_BYTES = VERTEX_FLOATS * 4;

export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.ao = [];
    this.mat = [];
    this.wind = [];
    this.idx = [];
  }

  get vertexCount() {
    return this.pos.length / 3;
  }

  pushVert(px, py, pz, nx, ny, nz, u, v, col, ao = 1.0, mat = 0, wind = 0.0) {
    const id = this.pos.length / 3;
    this.pos.push(px, py, pz);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(col[0], col[1], col[2]);
    this.ao.push(ao);
    this.mat.push(mat);
    this.wind.push(wind);
    return id;
  }

  pushTri(a, b, c) {
    this.idx.push(a, b, c);
  }

  pushQuad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }

  // Push quad computing flat normal automatically (a,b,c,d in CCW order)
  flatQuad(p0, p1, p2, p3, u0, v0, u1, v1, col, ao = 1.0, mat = 0, wind = 0.0, aoTop = null, aoBot = null) {
    const e1 = v3.sub(p1, p0);
    const e2 = v3.sub(p3, p0);
    const n = v3.norm(v3.cross(e1, e2));
    const aB = aoBot !== null ? aoBot : ao;
    const aT = aoTop !== null ? aoTop : ao;
    const i0 = this.pushVert(p0[0], p0[1], p0[2], n[0], n[1], n[2], u0, v0, col, aB, mat, wind);
    const i1 = this.pushVert(p1[0], p1[1], p1[2], n[0], n[1], n[2], u1, v0, col, aB, mat, wind);
    const i2 = this.pushVert(p2[0], p2[1], p2[2], n[0], n[1], n[2], u1, v1, col, aT, mat, wind);
    const i3 = this.pushVert(p3[0], p3[1], p3[2], n[0], n[1], n[2], u0, v1, col, aT, mat, wind);
    this.pushQuad(i0, i1, i2, i3);
  }

  flatTri(p0, p1, p2, uv0, uv1, uv2, col, ao = 1.0, mat = 0, wind = 0.0) {
    const n = v3.norm(v3.cross(v3.sub(p1, p0), v3.sub(p2, p0)));
    const i0 = this.pushVert(p0[0], p0[1], p0[2], n[0], n[1], n[2], uv0[0], uv0[1], col, ao, mat, wind);
    const i1 = this.pushVert(p1[0], p1[1], p1[2], n[0], n[1], n[2], uv1[0], uv1[1], col, ao, mat, wind);
    const i2 = this.pushVert(p2[0], p2[1], p2[2], n[0], n[1], n[2], uv2[0], uv2[1], col, ao, mat, wind);
    this.pushTri(i0, i1, i2);
  }

  // Merge another MeshBuilder with optional 4x4 transform matrix
  merge(other, mat4 = null) {
    const base = this.vertexCount;
    const count = other.vertexCount;
    for (let i = 0; i < count; i++) {
      let px = other.pos[i * 3], py = other.pos[i * 3 + 1], pz = other.pos[i * 3 + 2];
      let nx = other.nor[i * 3], ny = other.nor[i * 3 + 1], nz = other.nor[i * 3 + 2];
      if (mat4) {
        const tp = m4.transformPoint(mat4, [px, py, pz]);
        px = tp[0]; py = tp[1]; pz = tp[2];
        // Normal transform (approximate using upper 3x3 normalized; works well for uniform/near-uniform scale)
        const tn = m4.transformDir(mat4, [nx, ny, nz]);
        const l = Math.hypot(tn[0], tn[1], tn[2]) || 1;
        nx = tn[0] / l; ny = tn[1] / l; nz = tn[2] / l;
      }
      this.pos.push(px, py, pz);
      this.nor.push(nx, ny, nz);
      this.uv.push(other.uv[i * 2], other.uv[i * 2 + 1]);
      this.col.push(other.col[i * 3], other.col[i * 3 + 1], other.col[i * 3 + 2]);
      this.ao.push(other.ao[i]);
      this.mat.push(other.mat[i]);
      this.wind.push(other.wind[i]);
    }
    for (let i = 0; i < other.idx.length; i++) {
      this.idx.push(base + other.idx[i]);
    }
    return this;
  }

  // Oriented box centered at (cx, cy, cz) with size (sx, sy, sz)
  box(cx, cy, cz, sx, sy, sz, col, mat = 0, opts = {}) {
    const { ry = 0, rx = 0, rz = 0, aoBot = 0.78, aoTop = 1.0, uvScale = 0.25, wind = 0 } = opts;
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const xform = (ry || rx || rz) ? m4.fromTRS(m4.create(), cx, cy, cz, rx, ry, rz) : null;
    const pt = (x, y, z) => xform ? m4.transformPoint(xform, [x, y, z]) : [cx + x, cy + y, cz + z];

    const uX = sx * uvScale, uY = sy * uvScale, uZ = sz * uvScale;
    // +Z front
    this.flatQuad(pt(-hx, -hy, hz), pt(hx, -hy, hz), pt(hx, hy, hz), pt(-hx, hy, hz), 0, 0, uX, uY, col, 1, mat, wind, aoTop, aoBot);
    // -Z back
    this.flatQuad(pt(hx, -hy, -hz), pt(-hx, -hy, -hz), pt(-hx, hy, -hz), pt(hx, hy, -hz), 0, 0, uX, uY, col, 1, mat, wind, aoTop, aoBot);
    // +X right
    this.flatQuad(pt(hx, -hy, hz), pt(hx, -hy, -hz), pt(hx, hy, -hz), pt(hx, hy, hz), 0, 0, uZ, uY, col, 1, mat, wind, aoTop, aoBot);
    // -X left
    this.flatQuad(pt(-hx, -hy, -hz), pt(-hx, -hy, hz), pt(-hx, hy, hz), pt(-hx, hy, -hz), 0, 0, uZ, uY, col, 1, mat, wind, aoTop, aoBot);
    // +Y top
    this.flatQuad(pt(-hx, hy, hz), pt(hx, hy, hz), pt(hx, hy, -hz), pt(-hx, hy, -hz), 0, 0, uX, uZ, col, aoTop, mat, wind);
    // -Y bottom
    this.flatQuad(pt(-hx, -hy, -hz), pt(hx, -hy, -hz), pt(hx, -hy, hz), pt(-hx, -hy, hz), 0, 0, uX, uZ, col, aoBot * 0.85, mat, wind);
  }

  // Box resting on base y0
  boxBase(cx, y0, cz, sx, sy, sz, col, mat = 0, opts = {}) {
    this.box(cx, y0 + sy * 0.5, cz, sx, sy, sz, col, mat, opts);
  }

  // Frustum / Cylinder aligned along Y axis, bottom at y0, top at y0 + h
  frustum(cx, y0, cz, rBot, rTop, h, segs, col, mat = 0, opts = {}) {
    const {
      capTop = true, capBot = true, smooth = true,
      uvU = 2.0, uvV = 1.0, aoBot = 0.78, aoTop = 1.0,
      phase = 0, wind = 0, windTop = null, rx = 0, ry = 0, rz = 0,
    } = opts;
    const xform = (rx || ry || rz) ? m4.fromTRS(m4.create(), cx, y0, cz, rx, ry, rz) : null;
    const P = (x, y, z) => xform ? m4.transformPoint(xform, [x, y, z]) : [cx + x, y0 + y, cz + z];
    const N = (x, y, z) => {
      const n = xform ? m4.transformDir(xform, [x, y, z]) : [x, y, z];
      return v3.norm(n);
    };
    const wT = windTop !== null ? windTop : wind;
    const slope = (rBot - rTop) / (h || 1e-4);

    if (smooth) {
      const base = this.vertexCount;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const ang = phase + t * TAU;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const pb = P(ca * rBot, 0, sa * rBot);
        const pt = P(ca * rTop, h, sa * rTop);
        const nn = N(ca, slope, sa);
        this.pushVert(pb[0], pb[1], pb[2], nn[0], nn[1], nn[2], t * uvU, 0, col, aoBot, mat, wind);
        this.pushVert(pt[0], pt[1], pt[2], nn[0], nn[1], nn[2], t * uvU, uvV, col, aoTop, mat, wT);
      }
      for (let i = 0; i < segs; i++) {
        const a = base + i * 2;
        this.pushQuad(a, a + 1, a + 3, a + 2);
      }
    } else {
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs;
        const a0 = phase + t0 * TAU, a1 = phase + t1 * TAU;
        const p0 = P(Math.cos(a0) * rBot, 0, Math.sin(a0) * rBot);
        const p1 = P(Math.cos(a1) * rBot, 0, Math.sin(a1) * rBot);
        const p2 = P(Math.cos(a1) * rTop, h, Math.sin(a1) * rTop);
        const p3 = P(Math.cos(a0) * rTop, h, Math.sin(a0) * rTop);
        this.flatQuad(p0, p3, p2, p1, t0 * uvU, 0, t1 * uvU, uvV, col, aoTop, mat, wind, aoBot, aoTop);
      }
    }

    if (capTop && rTop > 1e-4) {
      const center = P(0, h, 0);
      const nt = N(0, 1, 0);
      const ci = this.pushVert(center[0], center[1], center[2], nt[0], nt[1], nt[2], 0.5, 0.5, col, aoTop, mat, wT);
      const ring = this.vertexCount;
      for (let i = 0; i <= segs; i++) {
        const a = phase + (i / segs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const p = P(ca * rTop, h, sa * rTop);
        this.pushVert(p[0], p[1], p[2], nt[0], nt[1], nt[2], 0.5 + ca * 0.5, 0.5 + sa * 0.5, col, aoTop, mat, wT);
      }
      for (let i = 0; i < segs; i++) this.pushTri(ci, ring + i + 1, ring + i);
    }

    if (capBot && rBot > 1e-4) {
      const center = P(0, 0, 0);
      const nb = N(0, -1, 0);
      const ci = this.pushVert(center[0], center[1], center[2], nb[0], nb[1], nb[2], 0.5, 0.5, col, aoBot * 0.85, mat, wind);
      const ring = this.vertexCount;
      for (let i = 0; i <= segs; i++) {
        const a = phase + (i / segs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const p = P(ca * rBot, 0, sa * rBot);
        this.pushVert(p[0], p[1], p[2], nb[0], nb[1], nb[2], 0.5 + ca * 0.5, 0.5 + sa * 0.5, col, aoBot * 0.85, mat, wind);
      }
      for (let i = 0; i < segs; i++) this.pushTri(ci, ring + i, ring + i + 1);
    }
  }

  // Ellipsoid / sphere / dome (thetaStart..thetaEnd where 0=north pole, PI=south pole)
  sphere(cx, cy, cz, rx, ry, rz, segsU, segsV, col, mat = 0, opts = {}) {
    const {
      thetaStart = 0, thetaEnd = Math.PI,
      phiStart = 0, phiEnd = TAU,
      ribCount = 0, ribAmp = 0.0,
      aoBot = 0.82, aoTop = 1.0, wind = 0,
      uvScaleU = 2.0, uvScaleV = 1.5,
      invert = false,
    } = opts;
    const base = this.vertexCount;
    for (let v = 0; v <= segsV; v++) {
      const tv = v / segsV;
      const th = lerp(thetaStart, thetaEnd, tv);
      const sth = Math.sin(th), cth = Math.cos(th);
      const ao = lerp(aoTop, aoBot, tv);
      for (let u = 0; u <= segsU; u++) {
        const tu = u / segsU;
        const ph = lerp(phiStart, phiEnd, tu);
        const rib = ribCount > 0 ? 1 + ribAmp * Math.abs(Math.cos(ph * ribCount * 0.5)) * sth : 1;
        const x = Math.cos(ph) * sth * rx * rib;
        const y = cth * ry;
        const z = Math.sin(ph) * sth * rz * rib;
        let n = v3.norm([Math.cos(ph) * sth / (rx || 1), cth / (ry || 1), Math.sin(ph) * sth / (rz || 1)]);
        if (invert) n = [-n[0], -n[1], -n[2]];
        this.pushVert(cx + x, cy + y, cz + z, n[0], n[1], n[2], tu * uvScaleU, tv * uvScaleV, col, ao, mat, wind);
      }
    }
    const stride = segsU + 1;
    for (let v = 0; v < segsV; v++) {
      for (let u = 0; u < segsU; u++) {
        const a = base + v * stride + u;
        const b = a + 1;
        const c = a + stride + 1;
        const d = a + stride;
        if (invert) {
          this.pushQuad(a, b, c, d);
        } else {
          this.pushQuad(a, d, c, b);
        }
      }
    }
  }

  // Sweep a tube along 3D polyline points
  tube(points, radii, segsR, col, mat = 0, opts = {}) {
    const { closed = false, capEnds = true, uvLen = 0.25, ao = 0.92, wind = 0, windFn = null } = opts;
    if (points.length < 2) return;
    const isFn = typeof radii === 'function';
    const n = points.length;
    const tangents = [];
    for (let i = 0; i < n; i++) {
      const pPrev = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const pNext = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      tangents.push(v3.norm(v3.sub(pNext, pPrev)));
    }
    // Parallel transport frame
    let up = Math.abs(tangents[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let right = v3.norm(v3.cross(tangents[0], up));
    up = v3.norm(v3.cross(right, tangents[0]));
    const base = this.vertexCount;
    let dist = 0;
    const ringCount = closed ? n + 1 : n;
    for (let i = 0; i < ringCount; i++) {
      const idx = i % n;
      const p = points[idx];
      if (i > 0) dist += v3.dist(points[(i - 1) % n], p);
      const t = tangents[idx];
      if (i > 0) {
        right = v3.sub(right, v3.scale(t, v3.dot(right, t)));
        if (v3.lenSq(right) < 1e-6) {
          right = Math.abs(t[1]) < 0.9 ? v3.cross(t, [0, 1, 0]) : v3.cross(t, [1, 0, 0]);
        }
        right = v3.norm(right);
        up = v3.norm(v3.cross(right, t));
      }
      const r = isFn ? radii(idx / Math.max(1, n - 1)) : (Array.isArray(radii) ? radii[idx] : radii);
      const w = windFn ? windFn(idx / Math.max(1, n - 1)) : wind;
      for (let j = 0; j <= segsR; j++) {
        const a = (j / segsR) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dir = [
          right[0] * ca + up[0] * sa,
          right[1] * ca + up[1] * sa,
          right[2] * ca + up[2] * sa,
        ];
        this.pushVert(
          p[0] + dir[0] * r, p[1] + dir[1] * r, p[2] + dir[2] * r,
          dir[0], dir[1], dir[2],
          j / segsR, dist * uvLen, col, ao, mat, w
        );
      }
    }
    const stride = segsR + 1;
    for (let i = 0; i < ringCount - 1; i++) {
      for (let j = 0; j < segsR; j++) {
        const a = base + i * stride + j;
        this.pushQuad(a, a + 1, a + stride + 1, a + stride);
      }
    }
    if (capEnds && !closed) {
      const r0 = isFn ? radii(0) : (Array.isArray(radii) ? radii[0] : radii);
      const r1 = isFn ? radii(1) : (Array.isArray(radii) ? radii[n - 1] : radii);
      const c0 = this.pushVert(points[0][0], points[0][1], points[0][2], -tangents[0][0], -tangents[0][1], -tangents[0][2], 0.5, 0.5, col, ao * 0.85, mat, wind);
      for (let j = 0; j < segsR; j++) {
        this.pushTri(c0, base + j + 1, base + j);
      }
      const last = base + (n - 1) * stride;
      const pn = points[n - 1];
      const tn = tangents[n - 1];
      const c1 = this.pushVert(pn[0], pn[1], pn[2], tn[0], tn[1], tn[2], 0.5, 0.5, col, ao * 0.85, mat, wind);
      for (let j = 0; j < segsR; j++) {
        this.pushTri(c1, last + j, last + j + 1);
      }
      void r0; void r1;
    }
  }

  // Torus oriented around Y or custom axis transform
  torus(cx, cy, cz, majorR, minorR, segsU, segsV, col, mat = 0, opts = {}) {
    const { rx = 0, ry = 0, rz = 0, arc = TAU, sx = 1, sy = 1, sz = 1, ao = 0.96 } = opts;
    const xform = m4.fromTRS(m4.create(), cx, cy, cz, rx, ry, rz, sx, sy, sz);
    const pts = [];
    const n = arc >= TAU - 1e-4 ? segsU : segsU + 1;
    for (let i = 0; i < n; i++) {
      const a = (i / segsU) * arc;
      pts.push(m4.transformPoint(xform, [Math.cos(a) * majorR, 0, Math.sin(a) * majorR]));
    }
    this.tube(pts, minorR * (sx + sy + sz) / 3, segsV, col, mat, {
      closed: arc >= TAU - 1e-4,
      capEnds: arc < TAU - 1e-4,
      ao,
    });
  }

  // Gable pitched roof centered at (cx, yBase, cz), ridge running along X axis (or rotate via ry)
  gableRoof(cx, yBase, cz, lenX, lenZ, roofH, col, mat = 5, opts = {}) {
    const { ry = 0, overhang = 0.35, ao = 0.92, wallCol = null, wallMat = 0 } = opts;
    const hx = lenX * 0.5 + overhang;
    const hz = lenZ * 0.5 + overhang;
    const xform = ry ? m4.fromTRS(m4.create(), cx, yBase, cz, 0, ry, 0) : null;
    const P = (x, y, z) => xform ? m4.transformPoint(xform, [x, y, z]) : [cx + x, yBase + y, cz + z];
    const uX = hx * 0.5, uS = Math.hypot(hz, roofH) * 0.55;
    // +Z slope
    this.flatQuad(P(-hx, 0, hz), P(hx, 0, hz), P(hx, roofH, 0), P(-hx, roofH, 0), 0, 0, uX, uS, col, ao, mat, 0, 1.0, 0.8);
    // -Z slope
    this.flatQuad(P(hx, 0, -hz), P(-hx, 0, -hz), P(-hx, roofH, 0), P(hx, roofH, 0), 0, 0, uX, uS, col, ao, mat, 0, 1.0, 0.8);
    // Underside eaves
    const soffit = [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55];
    this.flatQuad(P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), 0, 0, 1, 1, soffit, 0.65, wallMat, 0);
    // Gable ends
    const gCol = wallCol || col;
    const gMat = wallCol ? wallMat : mat;
    const gx = lenX * 0.5, gz = lenZ * 0.5;
    this.flatTri(P(gx, 0, gz), P(gx, 0, -gz), P(gx, roofH, 0), [0, 0], [1, 0], [0.5, 1], gCol, 0.9, gMat);
    this.flatTri(P(-gx, 0, -gz), P(-gx, 0, gz), P(-gx, roofH, 0), [0, 0], [1, 0], [0.5, 1], gCol, 0.9, gMat);
  }

  // Real stone staircase rising from (x0,y0,z0) to (x1,y1,z1) with given width & step count
  stairs(p0, p1, width, steps, col, mat = 0, opts = {}) {
    const { fillUnder = true, parapet = 0, parapetH = 0.95, ryOffset = 0 } = opts;
    const dir = v3.sub(p1, p0);
    const flatLen = Math.hypot(dir[0], dir[2]) || 1e-4;
    const ry = Math.atan2(dir[0], dir[2]) + ryOffset;
    const stepD = flatLen / steps;
    const dy = dir[1] / steps;
    const baseY = Math.min(p0[1], p1[1]);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sx = lerp(p0[0], p1[0], t);
      const sz = lerp(p0[2], p1[2], t);
      const topY = lerp(p0[1], p1[1], (i + 1) / steps);
      const h = fillUnder ? Math.max(0.25, topY - baseY) : Math.max(0.28, Math.abs(dy) + 0.14);
      const cy = fillUnder ? baseY + h * 0.5 : topY - h * 0.5;
      this.box(sx, cy, sz, width, h, stepD + 0.06, col, mat, { ry, aoBot: 0.72, aoTop: 1.0 });
    }
    if (parapet > 0) {
      const side = v3.norm([-dir[2], 0, dir[0]]);
      const len = Math.hypot(dir[0], dir[2]);
      const mid = v3.lerp(p0, p1, 0.5);
      const slope = Math.atan2(-dir[1], len);
      const realLen = Math.hypot(len, dir[1]);
      for (const sgn of [-1, 1]) {
        const px = mid[0] + side[0] * sgn * (width * 0.5 + parapet * 0.5);
        const pz = mid[2] + side[2] * sgn * (width * 0.5 + parapet * 0.5);
        this.box(px, mid[1] + parapetH * 0.5, pz, parapet, parapetH, realLen + 0.3, col, mat, { ry, rx: slope });
      }
    }
  }

  // Hollow stone arch ring (semicircle or gothic pointed arch) in local XY plane facing Z
  arch(cx, cy, cz, innerR, thickness, depth, segs, col, mat = 0, opts = {}) {
    const { ry = 0, pointed = false, voussoirs = true, ao = 0.88 } = opts;
    const xform = m4.fromTRS(m4.create(), cx, cy, cz, 0, ry, 0);
    const P = (x, y, z) => m4.transformPoint(xform, [x, y, z]);
    const archPt = (t, r) => {
      if (!pointed) {
        const a = Math.PI * (1 - t);
        return [Math.cos(a) * r, Math.sin(a) * r];
      }
      // Subtle Gothic lancet profile
      if (t <= 0.5) {
        const u = t * 2;
        const a = lerp(Math.PI, Math.PI * 0.52, u);
        const lift = Math.pow(u, 1.45) * r * 0.32;
        return [lerp(-r, 0, u * 0.92 + (1 - Math.cos(Math.PI * 0.5 * u)) * 0.08), Math.sin(a) * r + lift];
      }
      const u = (t - 0.5) * 2;
      const a = lerp(Math.PI * 0.48, 0, u);
      const lift = Math.pow(1 - u, 1.45) * r * 0.32;
      return [lerp(0, r, u * 0.92 + (1 - Math.sin(Math.PI * 0.5 * (1 - u))) * 0.08), Math.sin(a) * r + lift];
    };
    const hz = depth * 0.5;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const rOut = innerR + thickness + (voussoirs && i % 2 === 0 ? 0.06 : 0);
      const in0 = archPt(t0, innerR), in1 = archPt(t1, innerR);
      const out0 = archPt(t0, rOut), out1 = archPt(t1, rOut);
      const shade = voussoirs ? (i % 2 === 0 ? 1.02 : 0.94) : 1.0;
      const c = [col[0] * shade, col[1] * shade, col[2] * shade];
      // Front face (+Z normal)
      this.flatQuad(P(out0[0], out0[1], hz), P(in0[0], in0[1], hz), P(in1[0], in1[1], hz), P(out1[0], out1[1], hz), 0, 0, 0.5, 0.5, c, ao, mat);
      // Back face (-Z normal)
      this.flatQuad(P(in0[0], in0[1], -hz), P(out0[0], out0[1], -hz), P(out1[0], out1[1], -hz), P(in1[0], in1[1], -hz), 0, 0, 0.5, 0.5, c, ao, mat);
      // Intrados (inner arch soffit pointing radially inward — darker AO!)
      this.flatQuad(P(in0[0], in0[1], hz), P(in0[0], in0[1], -hz), P(in1[0], in1[1], -hz), P(in1[0], in1[1], hz), 0, 0, 0.5, 0.5, c, ao * 0.68, mat);
      // Extrados (outer arch edge pointing radially outward)
      this.flatQuad(P(out0[0], out0[1], -hz), P(out0[0], out0[1], hz), P(out1[0], out1[1], hz), P(out1[0], out1[1], -hz), 0, 0, 0.5, 0.5, c, ao * 1.03, mat);
    }
  }

  // Faceted crystal cluster spire pointing along custom dir or -Y
  crystal(basePos, dir, len, radius, sides, col, mat = 8) {
    const d = v3.norm(dir);
    let right = Math.abs(d[1]) < 0.9 ? v3.cross(d, [0, 1, 0]) : v3.cross(d, [1, 0, 0]);
    right = v3.norm(right);
    const up = v3.norm(v3.cross(right, d));
    const shoulder = len * 0.68;
    const tip = v3.add(basePos, v3.scale(d, len));
    const r0 = radius;
    const r1 = radius * 0.78;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * TAU;
      const a1 = ((i + 1) / sides) * TAU;
      const off0 = v3.add(v3.scale(right, Math.cos(a0)), v3.scale(up, Math.sin(a0)));
      const off1 = v3.add(v3.scale(right, Math.cos(a1)), v3.scale(up, Math.sin(a1)));
      const p0 = v3.add(basePos, v3.scale(off0, r0));
      const p1 = v3.add(basePos, v3.scale(off1, r0));
      const s0 = v3.add(v3.add(basePos, v3.scale(d, shoulder)), v3.scale(off0, r1));
      const s1 = v3.add(v3.add(basePos, v3.scale(d, shoulder)), v3.scale(off1, r1));
      this.flatQuad(p0, p1, s1, s0, 0, 0, 1, 0.7, col, 0.92, mat, 0, 1.0, 0.85);
      this.flatTri(s0, s1, tip, [0, 0.7], [1, 0.7], [0.5, 1.0], col, 1.0, mat);
    }
  }

  // Stratified inverted-cone floating island rock body with ledges, fissures & moss rim
  rockCone(cx, topY, cz, rx, rz, depth, segsU, segsV, seed = 101, opts = {}) {
    const {
      flatTop = true,
      grassCol = [0.40, 0.56, 0.30],
      rockCol = [0.48, 0.44, 0.40],
      mossCol = [0.34, 0.47, 0.28],
      taperPow = 0.78,
      strataAmp = 0.085,
      fissureAmp = 0.14,
      nicheAngle = null,    // Front niche recess direction (radians atan2(x, z))
      nicheYMin = -26,
      nicheYMax = -7,
      nicheWidth = 0.32,
      nicheDepth = 6.0,
      rimWarp = null,       // Optional function(ang) -> radius multiplier
    } = opts;

    const base = this.vertexCount;
    const rings = segsV + 1;
    const cols = segsU + 1;

    // Sample surface radii cleanly for smooth+creased normal pass
    const grid = [];
    for (let v = 0; v < rings; v++) {
      const tv = v / segsV; // 0=top rim, 1=bottom tip
      const y = topY - tv * depth;
      // Inverted cliff profile: steep upper bluff, stepped strata, tapering spire tip
      let taper;
      if (tv < 0.12) {
        taper = 1.0 - (tv / 0.12) * 0.04;
      } else {
        const u = (tv - 0.12) / 0.88;
        taper = 0.96 * Math.pow(Math.max(0, 1 - u), taperPow);
      }
      // Dramatic geological stepped strata shelves
      const strata = 1.0 + strataAmp * Math.sin(tv * 26.0 + seed) * (1 - tv * 0.4)
        + strataAmp * 0.6 * Math.cos(tv * 47.0 + seed * 1.7) * (1 - tv * 0.3);
      const row = [];
      for (let u = 0; u < cols; u++) {
        const tu = u / segsU;
        const ang = tu * TAU;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const fNoise = fbm2D(ca * 2.1 + seed * 0.3, sa * 2.1 + tv * 4.5, 4, seed);
        const crag = 1.0 + (fNoise - 0.5) * 2.0 * fissureAmp * (1 - tv * 0.25);
        const sharp = 1.0 + (noise3D(ca * 4.5, tv * 7.0, sa * 4.5, seed + 19) - 0.5) * 0.13;
        const rw = rimWarp ? rimWarp(ang) : 1.0;
        let rX = rx * rw * taper * strata * crag * sharp;
        let rZ = rz * rw * taper * strata * crag * sharp;

        // Carve recessed Guardian Statue niche or ancient archway alcove into cliff face
        if (nicheAngle !== null && y >= nicheYMin && y <= nicheYMax) {
          let da = Math.atan2(Math.sin(ang - nicheAngle), Math.cos(ang - nicheAngle));
          if (Math.abs(da) < nicheWidth) {
            const hNorm = (y - nicheYMin) / (nicheYMax - nicheYMin);
            const archTop = hNorm > 0.72 ? Math.sqrt(Math.max(0, 1 - Math.pow((hNorm - 0.72) / 0.28, 2))) : 1.0;
            const dFrac = Math.cos((da / nicheWidth) * Math.PI * 0.5);
            const carve = dFrac * dFrac * Math.max(0, archTop) * nicheDepth;
            rX = Math.max(3, rX - carve * 0.92);
            rZ = Math.max(3, rZ - carve);
          }
        }
        if (v === segsV) {
          rX *= 0.05;
          rZ *= 0.05;
        }
        row.push([cx + Math.sin(ang) * rX, y, cz + Math.cos(ang) * rZ, tv, fNoise, ang]);
      }
      grid.push(row);
    }

    // Build cliff mesh with face-weighted normals
    for (let v = 0; v < segsV; v++) {
      for (let u = 0; u < segsU; u++) {
        const p00 = grid[v][u];
        const p10 = grid[v][u + 1];
        const p11 = grid[v + 1][u + 1];
        const p01 = grid[v + 1][u];
        const tvMid = (p00[3] + p01[3]) * 0.5;
        const nNoise = p00[4];
        // Blend moss onto upper cliff strata and darken wet lower strata
        const mossMask = clamp((1.0 - tvMid * 2.55) + (nNoise - 0.52) * 0.9, 0, 1);
        const strataTint = 0.80 + 0.30 * Math.sin(tvMid * 34.0 + seed * 0.7 + nNoise * 2.0);
        const c = [
          lerp(rockCol[0] * strataTint, mossCol[0], mossMask * 0.72),
          lerp(rockCol[1] * strataTint, mossCol[1], mossMask * 0.75),
          lerp(rockCol[2] * strataTint, mossCol[2], mossMask * 0.55),
        ];
        // Cavity AO: recessed shelves and lower underside darken smoothly
        const aoTop = clamp(0.68 + 0.34 * (1 - p00[3] * 0.72) + (nNoise - 0.5) * 0.2, 0.38, 1.0);
        const aoBot = clamp(0.64 + 0.34 * (1 - p01[3] * 0.76) + (p01[4] - 0.5) * 0.2, 0.35, 1.0);
        this.flatQuad(
          [p00[0], p00[1], p00[2]],
          [p01[0], p01[1], p01[2]],
          [p11[0], p11[1], p11[2]],
          [p10[0], p10[1], p10[2]],
          u / segsU * 4.0, p00[3] * 4.0,
          (u + 1) / segsU * 4.0, p01[3] * 4.0,
          c, 1.0, 3, 0, aoBot, aoTop
        );
      }
    }

    if (flatTop) {
      // Grassy / mossy island rim cap
      const ci = this.pushVert(cx, topY, cz, 0, 1, 0, 0.5, 0.5, grassCol, 0.96, 6, 0);
      const ringStart = this.vertexCount;
      for (let u = 0; u <= segsU; u++) {
        const p = grid[0][u];
        this.pushVert(p[0], p[1], p[2], 0, 1, 0, 0.5 + Math.sin(p[5]) * 0.5, 0.5 + Math.cos(p[5]) * 0.5, grassCol, 0.88, 6, 0);
      }
      for (let u = 0; u < segsU; u++) {
        this.pushTri(ci, ringStart + u, ringStart + u + 1);
      }
    }
    void base;
  }

  // Mediterranean cypress tree (tall slender tapered foliage plume + trunk)
  cypress(cx, y0, cz, height = 5.2, radius = 0.65, tint = 0, windPhase = 0) {
    const trunkCol = [0.36, 0.26, 0.19];
    this.frustum(cx, y0, cz, radius * 0.22, radius * 0.14, height * 0.26, 6, trunkCol, 4, { capBot: false, aoBot: 0.65, aoTop: 0.85 });
    const gCol = [
      clamp(0.18 + tint * 0.05, 0.1, 0.4),
      clamp(0.35 + tint * 0.06, 0.2, 0.55),
      clamp(0.20 + tint * 0.03, 0.12, 0.36),
    ];
    const wBase = 0.12 + windPhase * 0.01;
    // Layered tapered crown blobs for crisp stylized silhouette
    this.frustum(cx, y0 + height * 0.20, cz, radius * 0.88, radius * 1.0, height * 0.24, 8, gCol, 6, { capBot: true, wind: 0.08, windTop: 0.28 + wBase, aoBot: 0.62, aoTop: 0.92 });
    this.frustum(cx, y0 + height * 0.40, cz, radius * 0.98, radius * 0.72, height * 0.30, 8, [gCol[0] * 1.08, gCol[1] * 1.1, gCol[2] * 1.02], 6, { capBot: false, wind: 0.28 + wBase, windTop: 0.62, aoBot: 0.75, aoTop: 0.98 });
    this.frustum(cx, y0 + height * 0.68, cz, radius * 0.70, 0.06, height * 0.34, 8, [gCol[0] * 1.18, gCol[1] * 1.2, gCol[2] * 1.05], 6, { capBot: false, capTop: false, wind: 0.62, windTop: 1.0, aoBot: 0.88, aoTop: 1.0 });
  }

  // Olive / broad canopy courtyard tree
  oliveTree(cx, y0, cz, height = 4.2, spread = 2.0, tint = 0, rng = null) {
    const trunkCol = [0.40, 0.31, 0.24];
    this.frustum(cx, y0, cz, 0.36, 0.22, height * 0.56, 7, trunkCol, 4, { capBot: false, aoBot: 0.64, aoTop: 0.88 });
    const leafCol = [
      clamp(0.32 + tint * 0.04, 0.2, 0.5),
      clamp(0.47 + tint * 0.05, 0.3, 0.62),
      clamp(0.29 + tint * 0.04, 0.18, 0.44),
    ];
    const blobs = [
      [0, height * 0.74, 0, spread * 0.68, spread * 0.44, spread * 0.64],
      [spread * 0.42, height * 0.66, spread * 0.24, spread * 0.46, spread * 0.33, spread * 0.44],
      [-spread * 0.40, height * 0.68, -spread * 0.18, spread * 0.48, spread * 0.35, spread * 0.42],
      [spread * 0.14, height * 0.64, -spread * 0.42, spread * 0.42, spread * 0.30, spread * 0.40],
      [-spread * 0.20, height * 0.70, spread * 0.36, spread * 0.40, spread * 0.30, spread * 0.38],
    ];
    for (const [bx, by, bz, rx, ry, rz] of blobs) {
      const s = rng ? 0.92 + rng() * 0.18 : 1.0;
      const c = [leafCol[0] * s, leafCol[1] * s, leafCol[2] * s];
      this.sphere(cx + bx, y0 + by, cz + bz, rx, ry, rz, 8, 5, c, 6, { aoBot: 0.62, aoTop: 1.0, wind: 0.45 });
    }
  }

  // Stylized classical stone statue on a pedestal (optionally holding staff)
  statue(cx, y0, cz, scale = 1.0, ry = 0, opts = {}) {
    const {
      col = [0.89, 0.85, 0.78],
      pedestalH = 1.5,
      staff = false,
      pose = 0,
      mat = 0,
      withPedestal = true,
    } = opts;
    const xform = m4.fromTRS(m4.create(), cx, y0, cz, 0, ry, 0, scale, scale, scale);
    const local = new MeshBuilder();
    let fy = 0;
    if (withPedestal && pedestalH > 0) {
      local.boxBase(0, 0, 0, 1.35, 0.24, 1.35, [col[0] * 0.92, col[1] * 0.92, col[2] * 0.9], mat);
      local.boxBase(0, 0.24, 0, 1.05, pedestalH - 0.46, 1.05, col, mat);
      local.boxBase(0, pedestalH - 0.22, 0, 1.28, 0.22, 1.28, [col[0] * 1.02, col[1] * 1.02, col[2] * 1.0], mat);
      fy = pedestalH;
    }
    // Robe skirt
    local.frustum(0, fy, 0, 0.56, 0.34, 1.48, 9, col, mat, { aoBot: 0.72, aoTop: 0.96 });
    // Torso
    local.frustum(0, fy + 1.38, 0, 0.32, 0.46, 0.95, 9, col, mat, { aoBot: 0.82, aoTop: 1.0 });
    // Shoulders / mantle
    local.sphere(0, fy + 2.30, 0, 0.54, 0.22, 0.34, 8, 4, col, mat);
    // Hooded or crowned head
    local.sphere(0, fy + 2.74, 0.02, 0.24, 0.28, 0.24, 8, 6, col, mat);
    // Cloak down back
    local.boxBase(0, fy + 0.15, -0.28, 0.68, 2.25, 0.16, [col[0] * 0.94, col[1] * 0.94, col[2] * 0.93], mat, { rx: 0.08 });
    // Arms & staff
    if (staff) {
      local.box(0.32, fy + 2.02, 0.28, 0.2, 0.2, 0.62, col, mat, { rx: 0.28, ry: -0.35 });
      local.box(-0.32, fy + 2.02, 0.28, 0.2, 0.2, 0.62, col, mat, { rx: 0.28, ry: 0.35 });
      local.frustum(0, fy + 0.05, 0.64, 0.065, 0.065, 3.15, 7, [0.76, 0.72, 0.62], mat);
      local.sphere(0, fy + 3.25, 0.64, 0.16, 0.22, 0.16, 7, 5, [0.85, 0.70, 0.38], 2);
      // Halo/crown ring
      local.torus(0, fy + 2.86, 0.02, 0.32, 0.045, 14, 6, [0.82, 0.69, 0.40], 2, { rx: Math.PI * 0.04 });
    } else if (pose % 3 === 1) {
      local.box(0.46, fy + 2.38, 0.12, 0.18, 0.85, 0.18, col, mat, { rz: -0.35, rx: 0.25 });
      local.box(-0.46, fy + 1.98, 0.14, 0.18, 0.62, 0.18, col, mat, { rz: 0.2 });
    } else if (pose % 3 === 2) {
      local.box(-0.48, fy + 2.35, 0.14, 0.18, 0.8, 0.18, col, mat, { rz: 0.3, rx: 0.3 });
      local.frustum(0.48, fy + 1.85, 0.25, 0.04, 0.04, 1.45, 6, [0.78, 0.66, 0.40], 2);
    } else {
      local.box(0.44, fy + 1.96, 0.15, 0.18, 0.65, 0.18, col, mat, { rz: -0.18, rx: 0.22 });
      local.box(-0.44, fy + 1.96, 0.15, 0.18, 0.65, 0.18, col, mat, { rz: 0.18, rx: 0.22 });
    }
    this.merge(local, xform);
  }

  // Ornate brass street lamp post with warm glowing lantern
  lampPost(cx, y0, cz, h = 2.6, matIron = 11, matGlow = 10) {
    this.frustum(cx, y0, cz, 0.18, 0.09, 0.42, 6, [0.28, 0.29, 0.30], matIron);
    this.frustum(cx, y0 + 0.42, cz, 0.065, 0.05, h - 0.82, 6, [0.26, 0.27, 0.29], matIron);
    this.frustum(cx, y0 + h - 0.4, cz, 0.16, 0.22, 0.34, 6, [1.0, 0.86, 0.56], matGlow, { aoBot: 1.0, aoTop: 1.0 });
    this.frustum(cx, y0 + h - 0.06, cz, 0.27, 0.03, 0.22, 6, [0.32, 0.28, 0.22], matIron);
  }

  // Fluttering cloth flag/banner attached to pole top (base at polePos, flying toward +X rotated by ry)
  flag(poleX, yBase, poleZ, poleH, width, height, col, ry = 0, opts = {}) {
    const { withPole = true, mat = 7, phase = 0 } = opts;
    if (withPole) {
      this.frustum(poleX, yBase, poleZ, 0.08, 0.055, poleH, 6, [0.68, 0.58, 0.38], 2);
      this.sphere(poleX, yBase + poleH + 0.08, poleZ, 0.11, 0.11, 0.11, 6, 4, [0.88, 0.72, 0.38], 2);
    }
    const segs = 5;
    const xform = m4.fromTRS(m4.create(), poleX, yBase + poleH - height - 0.1, poleZ, 0, ry, 0);
    const P = (x, y, z) => m4.transformPoint(xform, [x, y, z]);
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const taper0 = 1.0 - t0 * 0.45;
      const taper1 = 1.0 - t1 * 0.45;
      const yB0 = height * (1 - taper0) * 0.5;
      const yT0 = height - height * (1 - taper0) * 0.5;
      const yB1 = height * (1 - taper1) * 0.5;
      const yT1 = height - height * (1 - taper1) * 0.5;
      // Store wind factor in wind attr (0 at pole, 1 at trailing edge; offset encoded slightly by fractional phase)
      const w0 = t0;
      const w1 = t1;
      const p0 = P(t0 * width, yB0, 0), p1 = P(t1 * width, yB1, 0);
      const p2 = P(t1 * width, yT1, 0), p3 = P(t0 * width, yT0, 0);
      const n = v3.norm(m4.transformDir(xform, [0, 0, 1]));
      const i0 = this.pushVert(p0[0], p0[1], p0[2], n[0], n[1], n[2], t0, 0, col, 0.96, mat, w0);
      const i1 = this.pushVert(p1[0], p1[1], p1[2], n[0], n[1], n[2], t1, 0, col, 0.96, mat, w1);
      const i2 = this.pushVert(p2[0], p2[1], p2[2], n[0], n[1], n[2], t1, 1, col, 1.0, mat, w1);
      const i3 = this.pushVert(p3[0], p3[1], p3[2], n[0], n[1], n[2], t0, 1, col, 1.0, mat, w0);
      this.pushQuad(i0, i1, i2, i3);
      // Back side for crisp double-sided normals
      const nb = [-n[0], -n[1], -n[2]];
      const j0 = this.pushVert(p0[0], p0[1], p0[2], nb[0], nb[1], nb[2], t0, 0, col, 0.9, mat, w0);
      const j1 = this.pushVert(p1[0], p1[1], p1[2], nb[0], nb[1], nb[2], t1, 0, col, 0.9, mat, w1);
      const j2 = this.pushVert(p2[0], p2[1], p2[2], nb[0], nb[1], nb[2], t1, 1, col, 0.94, mat, w1);
      const j3 = this.pushVert(p3[0], p3[1], p3[2], nb[0], nb[1], nb[2], t0, 1, col, 0.94, mat, w0);
      this.pushQuad(j1, j0, j3, j2);
    }
    void phase;
  }

  // Build packed Float32Array + Uint32Array for WebGL2 buffer upload
  build() {
    const n = this.vertexCount;
    const verts = new Float32Array(n * VERTEX_FLOATS);
    for (let i = 0; i < n; i++) {
      const o = i * VERTEX_FLOATS;
      verts[o + 0] = this.pos[i * 3 + 0];
      verts[o + 1] = this.pos[i * 3 + 1];
      verts[o + 2] = this.pos[i * 3 + 2];
      verts[o + 3] = this.nor[i * 3 + 0];
      verts[o + 4] = this.nor[i * 3 + 1];
      verts[o + 5] = this.nor[i * 3 + 2];
      verts[o + 6] = this.uv[i * 2 + 0];
      verts[o + 7] = this.uv[i * 2 + 1];
      verts[o + 8] = this.col[i * 3 + 0];
      verts[o + 9] = this.col[i * 3 + 1];
      verts[o + 10] = this.col[i * 3 + 2];
      verts[o + 11] = this.ao[i];
      verts[o + 12] = this.mat[i];
      verts[o + 13] = this.wind[i];
    }
    return {
      vertices: verts,
      indices: new Uint32Array(this.idx),
      vertexCount: n,
      indexCount: this.idx.length,
    };
  }
}
