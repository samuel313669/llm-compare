// Procedural 3D mesh builder with smooth-averaged normals for crack-free anime ink outlines.

import { v3, evalCatmullRom, TAU } from './math.js';

export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.norm = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }

  _pushVert(p, n, u, v, c) {
    const i = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    this.norm.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    this.col.push(c[0], c[1], c[2]);
    return i;
  }

  addQuad(a, b, c, d, color = [1, 1, 1], u0 = 0, v0 = 0, u1 = 1, v1 = 1, customNormal = null) {
    const n = customNormal || v3.normalize(v3.cross(v3.sub(b, a), v3.sub(c, a)));
    const i0 = this._pushVert(a, n, u0, v1, color);
    const i1 = this._pushVert(b, n, u1, v1, color);
    const i2 = this._pushVert(c, n, u1, v0, color);
    const i3 = this._pushVert(d, n, u0, v0, color);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }

  addTri(a, b, c, color = [1, 1, 1], uv0 = [0, 0], uv1 = [1, 0], uv2 = [0.5, 1], customNormal = null) {
    const n = customNormal || v3.normalize(v3.cross(v3.sub(b, a), v3.sub(c, a)));
    const i0 = this._pushVert(a, n, uv0[0], uv0[1], color);
    const i1 = this._pushVert(b, n, uv1[0], uv1[1], color);
    const i2 = this._pushVert(c, n, uv2[0], uv2[1], color);
    this.idx.push(i0, i1, i2);
  }

  addBox(cx, cy, cz, sx, sy, sz, color = [1, 1, 1], { uvScale = 1, topColor = null, bottomColor = null, sideColor = null, faceUVs = false } = {}) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    const sc = sideColor || color;
    const tc = topColor || color;
    const bc = bottomColor || color;
    const uX = faceUVs ? 1 : sx * uvScale;
    const uY = faceUVs ? 1 : sy * uvScale;
    const uZ = faceUVs ? 1 : sz * uvScale;

    // +Z front
    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], sc, 0, 0, uX, uY, [0, 0, 1]);
    // -Z back
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], sc, 0, 0, uX, uY, [0, 0, -1]);
    // +X right
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], sc, 0, 0, uZ, uY, [1, 0, 0]);
    // -X left
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], sc, 0, 0, uZ, uY, [-1, 0, 0]);
    // +Y top
    this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], tc, 0, 0, uX, uZ, [0, 1, 0]);
    // -Y bottom
    this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], bc, 0, 0, uX, uZ, [0, -1, 0]);
  }

  addCylinder(cx, cy, cz, rTop, rBot, h, segs = 12, color = [1, 1, 1], { capTop = true, capBot = true, axis = 'y', rotX = 0, rotZ = 0 } = {}) {
    const hy = h * 0.5;
    const basePts = (r, y) => {
      const arr = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * TAU;
        let x = Math.cos(a) * r;
        let z = Math.sin(a) * r;
        let py = y;
        if (axis === 'x') {
          [x, py] = [py, -x];
        } else if (axis === 'z') {
          [z, py] = [py, -z];
        }
        if (rotX) {
          const c = Math.cos(rotX), s = Math.sin(rotX);
          const ny = py * c - z * s, nz = py * s + z * c;
          py = ny; z = nz;
        }
        if (rotZ) {
          const c = Math.cos(rotZ), s = Math.sin(rotZ);
          const nx = x * c - py * s, ny = x * s + py * c;
          x = nx; py = ny;
        }
        arr.push([cx + x, cy + py, cz + z]);
      }
      return arr;
    };

    const top = basePts(rTop, hy);
    const bot = basePts(rBot, -hy);
    const baseIdx = this.pos.length / 3;
    const slope = (rBot - rTop) / (h || 1);

    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      let nx = Math.cos(a), nz = Math.sin(a), ny = slope;
      if (axis === 'x') { [nx, ny] = [ny, -nx]; }
      else if (axis === 'z') { [nz, ny] = [ny, -nz]; }
      if (rotX) {
        const c = Math.cos(rotX), s = Math.sin(rotX);
        const y2 = ny * c - nz * s, z2 = ny * s + nz * c;
        ny = y2; nz = z2;
      }
      if (rotZ) {
        const c = Math.cos(rotZ), s = Math.sin(rotZ);
        const x2 = nx * c - ny * s, y2 = nx * s + ny * c;
        nx = x2; ny = y2;
      }
      const n = v3.normalize([nx, ny, nz]);
      this._pushVert(bot[i], n, i / segs, 1, color);
      this._pushVert(top[i], n, i / segs, 0, color);
    }
    for (let i = 0; i < segs; i++) {
      const i0 = baseIdx + i * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      this.idx.push(i0, i1, i3, i0, i3, i2);
    }

    const center = (y) => {
      let x = 0, py = y, z = 0;
      if (axis === 'x') { [x, py] = [py, -x]; }
      else if (axis === 'z') { [z, py] = [py, -z]; }
      if (rotX) {
        const c = Math.cos(rotX), s = Math.sin(rotX);
        const y2 = py * c - z * s, z2 = py * s + z * c;
        py = y2; z = z2;
      }
      if (rotZ) {
        const c = Math.cos(rotZ), s = Math.sin(rotZ);
        const x2 = x * c - py * s, y2 = x * s + py * c;
        x = x2; py = y2;
      }
      return [cx + x, cy + py, cz + z];
    };

    if (capTop && rTop > 1e-4) {
      const tc = center(hy);
      const tn = v3.normalize(v3.sub(tc, [cx, cy, cz]));
      const ci = this._pushVert(tc, tn, 0.5, 0.5, color);
      const ringStart = this.pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        this._pushVert(top[i], tn, 0.5 + 0.5 * Math.cos((i / segs) * TAU), 0.5 + 0.5 * Math.sin((i / segs) * TAU), color);
      }
      for (let i = 0; i < segs; i++) {
        this.idx.push(ci, ringStart + i + 1, ringStart + i);
      }
    }
    if (capBot && rBot > 1e-4) {
      const bc = center(-hy);
      const bn = v3.normalize(v3.sub(bc, [cx, cy, cz]));
      const ci = this._pushVert(bc, bn, 0.5, 0.5, color);
      const ringStart = this.pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        this._pushVert(bot[i], bn, 0.5 + 0.5 * Math.cos((i / segs) * TAU), 0.5 + 0.5 * Math.sin((i / segs) * TAU), color);
      }
      for (let i = 0; i < segs; i++) {
        this.idx.push(ci, ringStart + i, ringStart + i + 1);
      }
    }
  }

  addSphere(cx, cy, cz, rx, ry, rz, color = [1, 1, 1], segW = 12, segH = 8, { half = false, upwardBias = 0 } = {}) {
    const startIdx = this.pos.length / 3;
    const maxLat = half ? Math.PI * 0.5 : Math.PI;
    for (let j = 0; j <= segH; j++) {
      const v = j / segH;
      const phi = v * maxLat;
      const sinP = Math.sin(phi), cosP = Math.cos(phi);
      for (let i = 0; i <= segW; i++) {
        const u = i / segW;
        const theta = u * TAU;
        const nx = sinP * Math.cos(theta);
        const ny = cosP;
        const nz = sinP * Math.sin(theta);
        const n = v3.normalize([nx, ny + upwardBias, nz]);
        this._pushVert([cx + nx * rx, cy + ny * ry, cz + nz * rz], n, u, v, color);
      }
    }
    const stride = segW + 1;
    for (let j = 0; j < segH; j++) {
      for (let i = 0; i < segW; i++) {
        const a = startIdx + j * stride + i;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        this.idx.push(a, b, d, a, d, c);
      }
    }
  }

  addTorus(cx, cy, cz, R, r, segU = 18, segV = 8, color = [1, 1, 1], { axis = 'y', stripeColor = null } = {}) {
    const startIdx = this.pos.length / 3;
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const theta = u * TAU;
      const ct = Math.cos(theta), st = Math.sin(theta);
      const col = stripeColor && (Math.floor(u * 4) % 2 === 1) ? stripeColor : color;
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const phi = v * TAU;
        const cp = Math.cos(phi), sp = Math.sin(phi);
        let x = (R + r * cp) * ct;
        let y = r * sp;
        let z = (R + r * cp) * st;
        let nx = cp * ct, ny = sp, nz = cp * st;
        if (axis === 'x') { [x, y] = [y, -x]; [nx, ny] = [ny, -nx]; }
        else if (axis === 'z') { [z, y] = [y, -z]; [nz, ny] = [ny, -nz]; }
        this._pushVert([cx + x, cy + y, cz + z], v3.normalize([nx, ny, nz]), u * 2, v, col);
      }
    }
    const stride = segV + 1;
    for (let i = 0; i < segU; i++) {
      for (let j = 0; j < segV; j++) {
        const a = startIdx + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        this.idx.push(a, c, d, a, d, b);
      }
    }
  }

  addTube(points, radius, segs = 7, color = [1, 1, 1], { steps = 16, uvScale = 1, taper = 0, closed = false } = {}) {
    const sampled = [];
    for (let i = 0; i <= steps; i++) {
      sampled.push(evalCatmullRom(points, i / steps, closed));
    }
    const rings = [];
    let prevUp = [0, 1, 0];
    for (let i = 0; i <= steps; i++) {
      const p = sampled[i];
      const pPrev = sampled[Math.max(0, i - 1)];
      const pNext = sampled[Math.min(steps, i + 1)];
      const t = v3.normalize(v3.sub(pNext, pPrev));
      if (Math.abs(v3.dot(t, prevUp)) > 0.94) prevUp = [1, 0, 0];
      const right = v3.normalize(v3.cross(t, prevUp));
      const up = v3.normalize(v3.cross(right, t));
      prevUp = up;
      const rr = radius * (1 - taper * (i / steps));
      const ring = [];
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dir = [
          right[0] * ca + up[0] * sa,
          right[1] * ca + up[1] * sa,
          right[2] * ca + up[2] * sa,
        ];
        ring.push(this._pushVert(
          [p[0] + dir[0] * rr, p[1] + dir[1] * rr, p[2] + dir[2] * rr],
          dir,
          (i / steps) * uvScale,
          j / segs,
          color
        ));
      }
      rings.push(ring);
    }
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < segs; j++) {
        const a = rings[i][j], b = rings[i][j + 1], c = rings[i + 1][j], d = rings[i + 1][j + 1];
        this.idx.push(a, c, d, a, d, b);
      }
    }
  }

  addBeam(p0, p1, radius, color = [1, 1, 1], segs = 6) {
    this.addTube([p0, v3.lerp(p0, p1, 0.5), p1], radius, segs, color, { steps: 2 });
  }

  addTetrapod(cx, cy, cz, scale = 1.0, rotY = 0, rotX = 0, color = [0.85, 0.88, 0.87]) {
    // Authentic 4-legged tetrahedral concrete wave breaker (テトラポッド)
    const dirs = [
      [0, 1, 0],
      [0.9428, -0.3333, 0],
      [-0.4714, -0.3333, 0.8165],
      [-0.4714, -0.3333, -0.8165],
    ];
    const rot = (p) => {
      let [x, y, z] = p;
      const cy1 = Math.cos(rotY), sy1 = Math.sin(rotY);
      const x1 = x * cy1 + z * sy1, z1 = -x * sy1 + z * cy1;
      const cx1 = Math.cos(rotX), sx1 = Math.sin(rotX);
      const y2 = y * cx1 - z1 * sx1, z2 = y * sx1 + z1 * cx1;
      return [cx + x1 * scale, cy + y2 * scale, cz + z2 * scale];
    };
    const core = rot([0, 0, 0]);
    this.addSphere(core[0], core[1], core[2], 0.24 * scale, 0.24 * scale, 0.24 * scale, color, 8, 6);
    for (const d of dirs) {
      const tip = rot(v3.scale(d, 0.82));
      const mid = rot(v3.scale(d, 0.36));
      this.addTube([core, mid, tip], 0.22 * scale, 7, color, { steps: 3, taper: 0.36 });
      this.addSphere(tip[0], tip[1], tip[2], 0.14 * scale, 0.14 * scale, 0.14 * scale, color, 7, 5);
    }
  }

  addGableRoof(cx, baseY, cz, width, depth, ridgeH, overhang = 0.28, thickness = 0.08, color = [1, 1, 1], trimColor = [0.24, 0.36, 0.44]) {
    const hw = width * 0.5 + overhang;
    const hd = depth * 0.5 + overhang;
    // Two sloped roof slabs along X (ridge along X)
    const pFL = [cx - hw, baseY, cz + hd];
    const pFR = [cx + hw, baseY, cz + hd];
    const pRL = [cx - hw, baseY + ridgeH, cz];
    const pRR = [cx + hw, baseY + ridgeH, cz];
    const pBL = [cx - hw, baseY, cz - hd];
    const pBR = [cx + hw, baseY, cz - hd];

    const nF = v3.normalize([0, hd, ridgeH]);
    const nB = v3.normalize([0, hd, -ridgeH]);
    // Front slope
    this.addQuad(pFL, pFR, pRR, pRL, color, 0, 0, width * 0.5, 1.5, nF);
    this.addQuad(
      [pFR[0], pFR[1] - thickness, pFR[2]],
      [pFL[0], pFL[1] - thickness, pFL[2]],
      [pRL[0], pRL[1] - thickness, pRL[2]],
      [pRR[0], pRR[1] - thickness, pRR[2]],
      trimColor, 0, 0, 1, 1, v3.scale(nF, -1)
    );
    // Back slope
    this.addQuad(pBR, pBL, pRL, pRR, color, 0, 0, width * 0.5, 1.5, nB);
    this.addQuad(
      [pBL[0], pBL[1] - thickness, pBL[2]],
      [pBR[0], pBR[1] - thickness, pBR[2]],
      [pRR[0], pRR[1] - thickness, pRR[2]],
      [pRL[0], pRL[1] - thickness, pRL[2]],
      trimColor, 0, 0, 1, 1, v3.scale(nB, -1)
    );
    // Eaves fascias
    this.addQuad([pFL[0], pFL[1] - thickness, pFL[2]], [pFR[0], pFR[1] - thickness, pFR[2]], pFR, pFL, trimColor);
    this.addQuad([pBR[0], pBR[1] - thickness, pBR[2]], [pBL[0], pBL[1] - thickness, pBL[2]], pBL, pBR, trimColor);
    // Ridge cap
    this.addBox(cx, baseY + ridgeH + 0.04, cz, hw * 2 + 0.04, 0.1, 0.18, trimColor);
    // Gable end triangles + trim boards
    this.addQuad(
      [pRL[0], pRL[1] - thickness, pRL[2]],
      [pFL[0], pFL[1] - thickness, pFL[2]],
      pFL, pRL, trimColor
    );
    this.addQuad(
      [pBL[0], pBL[1] - thickness, pBL[2]],
      [pRL[0], pRL[1] - thickness, pRL[2]],
      pRL, pBL, trimColor
    );
    this.addQuad(
      [pFR[0], pFR[1] - thickness, pFR[2]],
      [pRR[0], pRR[1] - thickness, pRR[2]],
      pRR, pFR, trimColor
    );
    this.addQuad(
      [pRR[0], pRR[1] - thickness, pRR[2]],
      [pBR[0], pBR[1] - thickness, pBR[2]],
      pBR, pRR, trimColor
    );
  }

  merge(other, offset = [0, 0, 0]) {
    const base = this.pos.length / 3;
    for (let i = 0; i < other.pos.length; i += 3) {
      this.pos.push(other.pos[i] + offset[0], other.pos[i + 1] + offset[1], other.pos[i + 2] + offset[2]);
      this.norm.push(other.norm[i], other.norm[i + 1], other.norm[i + 2]);
      this.col.push(other.col[i], other.col[i + 1], other.col[i + 2]);
    }
    for (let i = 0; i < other.uv.length; i++) this.uv.push(other.uv[i]);
    for (let i = 0; i < other.idx.length; i++) this.idx.push(other.idx[i] + base);
  }

  // Computes smooth averaged normals keyed by vertex position for clean crack-free inverted-hull outlines.
  _computeSmoothNormals() {
    const map = new Map();
    const nVerts = this.pos.length / 3;
    for (let i = 0; i < nVerts; i++) {
      const key = `${Math.round(this.pos[i * 3] * 1000)},${Math.round(this.pos[i * 3 + 1] * 1000)},${Math.round(this.pos[i * 3 + 2] * 1000)}`;
      let acc = map.get(key);
      if (!acc) {
        acc = [0, 0, 0];
        map.set(key, acc);
      }
      acc[0] += this.norm[i * 3];
      acc[1] += this.norm[i * 3 + 1];
      acc[2] += this.norm[i * 3 + 2];
    }
    const out = new Float32Array(nVerts * 3);
    for (let i = 0; i < nVerts; i++) {
      const key = `${Math.round(this.pos[i * 3] * 1000)},${Math.round(this.pos[i * 3 + 1] * 1000)},${Math.round(this.pos[i * 3 + 2] * 1000)}`;
      const acc = map.get(key);
      const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
      out[i * 3] = acc[0] / len;
      out[i * 3 + 1] = acc[1] / len;
      out[i * 3 + 2] = acc[2] / len;
    }
    return out;
  }

  build(gl) {
    const smoothNorm = this._computeSmoothNormals();
    const posArr = new Float32Array(this.pos);
    const normArr = new Float32Array(this.norm);
    const uvArr = new Float32Array(this.uv);
    const colArr = new Float32Array(this.col);
    const useUint32 = this.pos.length / 3 > 65535;
    const idxArr = useUint32 ? new Uint32Array(this.idx) : new Uint16Array(this.idx);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const bindBuf = (loc, data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };

    bindBuf(0, posArr, 3);
    bindBuf(1, normArr, 3);
    bindBuf(2, uvArr, 2);
    bindBuf(3, colArr, 3);
    bindBuf(4, smoothNorm, 3);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArr, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return {
      vao,
      count: idxArr.length,
      indexType: useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    };
  }
}

// Helper: create a solid double-sided UV-mapped flat panel facing +Z (oriented via world matrix)
export function buildPanelMesh(gl, w, h, color = [1, 1, 1], doubleSided = false) {
  const m = new MeshBuilder();
  const hw = w * 0.5, hh = h * 0.5;
  m.addQuad([-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0], color, 0, 0, 1, 1, [0, 0, 1]);
  if (doubleSided) {
    m.addQuad([hw, -hh, 0], [-hw, -hh, 0], [-hw, hh, 0], [hw, hh, 0], color, 0, 0, 1, 1, [0, 0, -1]);
  }
  return m.build(gl);
}
