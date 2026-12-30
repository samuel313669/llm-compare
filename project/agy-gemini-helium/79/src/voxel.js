// Exact 0.25m basic voxel & 0.125m fine voxel builder + 3D LocalGrid greedy mesher
// with real 4-neighbor MagicaVoxel-style corner Ambient Occlusion.

export const VOXEL = 0.25;
export const MINI = 0.125;

export function snap(v, step = VOXEL) {
  return Math.round(v / step) * step;
}

// Growable flat vertex buffer (14 floats per vertex: pos3, norm3, col3, ao1, meta4)
export class VoxelMesh {
  constructor(initialVerts = 4096) {
    this.cap = Math.max(256, initialVerts);
    this.data = new Float32Array(this.cap * 14);
    this.count = 0;
  }

  _ensure(extra) {
    const need = this.count + extra;
    if (need <= this.cap) return;
    let nc = this.cap;
    while (nc < need) nc = Math.floor(nc * 1.75) + 1024;
    const nd = new Float32Array(nc * 14);
    nd.set(this.data.subarray(0, this.count * 14));
    this.data = nd;
    this.cap = nc;
  }

  vertex(x, y, z, nx, ny, nz, r, g, b, ao, matType, voxScale, wet, emissive) {
    const o = this.count * 14;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz;
    d[o + 6] = r; d[o + 7] = g; d[o + 8] = b;
    d[o + 9] = ao;
    d[o + 10] = matType; d[o + 11] = voxScale; d[o + 12] = wet; d[o + 13] = emissive;
    this.count++;
  }

  // CCW quad with optional AO-aware diagonal flip (a, b, c, d ordered CCW around normal)
  quad(p0, p1, p2, p3, n, col, ao4, matType = 0, voxScale = VOXEL, wet = 0, emissive = 0) {
    this._ensure(6);
    const [r, g, b] = col;
    const [a0, a1, a2, a3] = ao4;
    const [nx, ny, nz] = n;
    if (a0 + a2 >= a1 + a3) {
      this.vertex(p0[0], p0[1], p0[2], nx, ny, nz, r, g, b, a0, matType, voxScale, wet, emissive);
      this.vertex(p1[0], p1[1], p1[2], nx, ny, nz, r, g, b, a1, matType, voxScale, wet, emissive);
      this.vertex(p2[0], p2[1], p2[2], nx, ny, nz, r, g, b, a2, matType, voxScale, wet, emissive);
      this.vertex(p0[0], p0[1], p0[2], nx, ny, nz, r, g, b, a0, matType, voxScale, wet, emissive);
      this.vertex(p2[0], p2[1], p2[2], nx, ny, nz, r, g, b, a2, matType, voxScale, wet, emissive);
      this.vertex(p3[0], p3[1], p3[2], nx, ny, nz, r, g, b, a3, matType, voxScale, wet, emissive);
    } else {
      this.vertex(p1[0], p1[1], p1[2], nx, ny, nz, r, g, b, a1, matType, voxScale, wet, emissive);
      this.vertex(p2[0], p2[1], p2[2], nx, ny, nz, r, g, b, a2, matType, voxScale, wet, emissive);
      this.vertex(p3[0], p3[1], p3[2], nx, ny, nz, r, g, b, a3, matType, voxScale, wet, emissive);
      this.vertex(p1[0], p1[1], p1[2], nx, ny, nz, r, g, b, a1, matType, voxScale, wet, emissive);
      this.vertex(p3[0], p3[1], p3[2], nx, ny, nz, r, g, b, a3, matType, voxScale, wet, emissive);
      this.vertex(p0[0], p0[1], p0[2], nx, ny, nz, r, g, b, a0, matType, voxScale, wet, emissive);
    }
  }

  // Axis-aligned voxel box snapped cleanly to step (0.25m or 0.125m)
  // faceMask bits: 1=+X, 2=-X, 4=+Y, 8=-Y, 16=+Z, 32=-Z
  box(x0, y0, z0, x1, y1, z1, col, matType = 0, opts = {}) {
    const step = opts.step ?? VOXEL;
    const wet = opts.wet ?? 0;
    const emissive = opts.emissive ?? 0;
    const mask = opts.mask ?? 63;
    const ao = opts.ao ?? 1.0;
    const aoBottom = opts.aoBottom ?? ao * 0.88;
    const aoTop = opts.aoTop ?? ao;
    const noSnap = opts.noSnap ?? false;

    let ax0 = noSnap ? Math.min(x0, x1) : snap(Math.min(x0, x1), step);
    let ax1 = noSnap ? Math.max(x0, x1) : snap(Math.max(x0, x1), step);
    let ay0 = noSnap ? Math.min(y0, y1) : snap(Math.min(y0, y1), step);
    let ay1 = noSnap ? Math.max(y0, y1) : snap(Math.max(y0, y1), step);
    let az0 = noSnap ? Math.min(z0, z1) : snap(Math.min(z0, z1), step);
    let az1 = noSnap ? Math.max(z0, z1) : snap(Math.max(z0, z1), step);

    if (ax1 <= ax0) ax1 = ax0 + step;
    if (ay1 <= ay0) ay1 = ay0 + step;
    if (az1 <= az0) az1 = az0 + step;

    const sideAO = [aoBottom, aoBottom, aoTop, aoTop];
    if (mask & 1) {
      this.quad([ax1, ay0, az1], [ax1, ay0, az0], [ax1, ay1, az0], [ax1, ay1, az1], [1, 0, 0], col, sideAO, matType, step, wet, emissive);
    }
    if (mask & 2) {
      this.quad([ax0, ay0, az0], [ax0, ay0, az1], [ax0, ay1, az1], [ax0, ay1, az0], [-1, 0, 0], col, sideAO, matType, step, wet, emissive);
    }
    if (mask & 4) {
      this.quad([ax0, ay1, az1], [ax1, ay1, az1], [ax1, ay1, az0], [ax0, ay1, az0], [0, 1, 0], col, [aoTop, aoTop, aoTop, aoTop], matType, step, wet, emissive);
    }
    if (mask & 8) {
      this.quad([ax0, ay0, az0], [ax1, ay0, az0], [ax1, ay0, az1], [ax0, ay0, az1], [0, -1, 0], col, [aoBottom, aoBottom, aoBottom, aoBottom], matType, step, wet, emissive);
    }
    if (mask & 16) {
      this.quad([ax0, ay0, az1], [ax1, ay0, az1], [ax1, ay1, az1], [ax0, ay1, az1], [0, 0, 1], col, sideAO, matType, step, wet, emissive);
    }
    if (mask & 32) {
      this.quad([ax1, ay0, az0], [ax0, ay0, az0], [ax0, ay1, az0], [ax1, ay1, az0], [0, 0, -1], col, sideAO, matType, step, wet, emissive);
    }
  }

  // Helper centered box
  cbox(cx, cy, cz, w, h, d, col, matType = 0, opts = {}) {
    this.box(cx - w * 0.5, cy - h * 0.5, cz - d * 0.5, cx + w * 0.5, cy + h * 0.5, cz + d * 0.5, col, matType, opts);
  }

  // Fine 0.125m micro-voxel box
  miniBox(x0, y0, z0, x1, y1, z1, col, matType = 0, opts = {}) {
    this.box(x0, y0, z0, x1, y1, z1, col, matType, { ...opts, step: MINI });
  }

  // Vertical voxel-stepped cylinder/column aligned strictly to grid
  cylinder(cx, y0, cz, radius, height, col, matType = 0, opts = {}) {
    const step = opts.step ?? VOXEL;
    const r = Math.max(step, Math.round(radius / step) * step);
    const layers = opts.layers ?? 1;
    const h = Math.max(step, snap(height, step));
    const yStart = snap(y0, step);
    const lh = h / layers;
    const cells = Math.ceil(r / step);
    for (let j = -cells; j < cells; j++) {
      const zc = cz + (j + 0.5) * step;
      const dz = zc - cz;
      if (Math.abs(dz) > r) continue;
      const span = Math.sqrt(Math.max(0, r * r - dz * dz));
      const xHalf = Math.floor(span / step) * step;
      if (xHalf <= 0) continue;
      if (layers === 1) {
        this.box(cx - xHalf, yStart, cz + j * step, cx + xHalf, yStart + h, cz + (j + 1) * step, col, matType, opts);
      } else {
        for (let k = 0; k < layers; k++) {
          this.box(cx - xHalf, yStart + k * lh, cz + j * step, cx + xHalf, yStart + (k + 1) * lh, cz + (j + 1) * step, col, matType, opts);
        }
      }
    }
  }

  // Efficient coarse-stepped cylinder using run-length X bars (ideal for wide curved pools/decks/domes)
  disc(cx, y0, cz, radius, height, col, matType = 0, opts = {}) {
    const step = opts.barStep ?? (radius > 6 ? 0.5 : VOXEL);
    const r = radius;
    const yStart = snap(y0, VOXEL);
    const yEnd = snap(y0 + height, VOXEL);
    const cells = Math.ceil(r / step);
    for (let j = -cells; j < cells; j++) {
      const z0 = cz + j * step;
      const z1 = z0 + step;
      const dz = (z0 + z1) * 0.5 - cz;
      if (Math.abs(dz) >= r) continue;
      const xHalf = snap(Math.sqrt(r * r - dz * dz), VOXEL);
      if (xHalf < VOXEL) continue;
      this.box(cx - xHalf, yStart, z0, cx + xHalf, yEnd, z1, col, matType, { ...opts, step: VOXEL });
    }
  }

  trim() {
    return this.data.subarray(0, this.count * 14);
  }
}

// 3D Sparse/Dense Voxel Grid with greedy meshing + real 4-neighbor vertex AO.
// Supports up to ~200K voxels per object effortlessly.
const AO_TABLE = [1.0, 0.86, 0.72, 0.58];

export class LocalVoxelGrid {
  constructor(ox, oy, oz, sx, sy, sz, step = VOXEL) {
    this.ox = snap(ox, step);
    this.oy = snap(oy, step);
    this.oz = snap(oz, step);
    this.sx = Math.ceil(sx);
    this.sy = Math.ceil(sy);
    this.sz = Math.ceil(sz);
    this.step = step;
    this.data = new Uint16Array(this.sx * this.sy * this.sz);
    // Palette index 0 = empty; index 1..N = { col:[r,g,b], mat, wet, emissive }
    this.palette = [null];
    this.palMap = new Map();
  }

  mat(col, matType = 0, wet = 0, emissive = 0) {
    const key = `${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)},${matType},${Math.round(wet * 10)},${Math.round(emissive * 10)}`;
    let idx = this.palMap.get(key);
    if (idx !== undefined) return idx;
    idx = this.palette.length;
    this.palette.push({ col, matType, wet, emissive });
    this.palMap.set(key, idx);
    return idx;
  }

  idx(x, y, z) {
    return x + this.sx * (z + this.sz * y);
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.sx && y >= 0 && y < this.sy && z >= 0 && z < this.sz;
  }

  set(x, y, z, id) {
    const xi = x | 0, yi = y | 0, zi = z | 0;
    if (xi < 0 || xi >= this.sx || yi < 0 || yi >= this.sy || zi < 0 || zi >= this.sz) return;
    this.data[xi + this.sx * (zi + this.sz * yi)] = id;
  }

  setWorld(wx, wy, wz, id) {
    this.set(
      Math.round((wx - this.ox) / this.step),
      Math.round((wy - this.oy) / this.step),
      Math.round((wz - this.oz) / this.step),
      id
    );
  }

  get(x, y, z) {
    if (x < 0 || x >= this.sx || y < 0 || y >= this.sy || z < 0 || z >= this.sz) return 0;
    return this.data[x + this.sx * (z + this.sz * y)];
  }

  fillBox(x0, y0, z0, x1, y1, z1, id) {
    const ax0 = Math.max(0, Math.floor(Math.min(x0, x1)));
    const ax1 = Math.min(this.sx - 1, Math.floor(Math.max(x0, x1)));
    const ay0 = Math.max(0, Math.floor(Math.min(y0, y1)));
    const ay1 = Math.min(this.sy - 1, Math.floor(Math.max(y0, y1)));
    const az0 = Math.max(0, Math.floor(Math.min(z0, z1)));
    const az1 = Math.min(this.sz - 1, Math.floor(Math.max(z0, z1)));
    for (let y = ay0; y <= ay1; y++) {
      for (let z = az0; z <= az1; z++) {
        let base = this.sx * (z + this.sz * y);
        for (let x = ax0; x <= ax1; x++) this.data[base + x] = id;
      }
    }
  }

  fillSphere(cx, cy, cz, r, id) {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.sx - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.sy - 1, Math.ceil(cy + r));
    const z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(this.sz - 1, Math.ceil(cz + r));
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let z = z0; z <= z1; z++) {
        const dz = z - cz;
        const dyz = dy * dy + dz * dz;
        if (dyz > r2) continue;
        const base = this.sx * (z + this.sz * y);
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          if (dx * dx + dyz <= r2) this.data[base + x] = id;
        }
      }
    }
  }

  fillEllipsoid(cx, cy, cz, rx, ry, rz, id) {
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(this.sx - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(this.sy - 1, Math.ceil(cy + ry));
    const z0 = Math.max(0, Math.floor(cz - rz)), z1 = Math.min(this.sz - 1, Math.ceil(cz + rz));
    for (let y = y0; y <= y1; y++) {
      const ny = (y - cy) / ry;
      for (let z = z0; z <= z1; z++) {
        const nz = (z - cz) / rz;
        if (ny * ny + nz * nz > 1.0) continue;
        const base = this.sx * (z + this.sz * y);
        for (let x = x0; x <= x1; x++) {
          const nx = (x - cx) / rx;
          if (nx * nx + ny * ny + nz * nz <= 1.0) this.data[base + x] = id;
        }
      }
    }
  }

  // Greedy mesher with per-vertex AO baked right into face keys so AO stays exact!
  emitTo(mesh, isSolidOpaque = null) {
    const dims = [this.sx, this.sy, this.sz];
    const s = this.step;
    const ox = this.ox, oy = this.oy, oz = this.oz;
    const get = (x, y, z) => this.get(x, y, z);
    const solid = isSolidOpaque || ((id) => id !== 0);

    const calcAO = (side1, side2, corner) => {
      if (side1 && side2) return AO_TABLE[3];
      return AO_TABLE[(side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0)];
    };

    // Pack face identity + 4 corner AO levels (2 bits each) into 32-bit int
    const aoIdx = (s1, s2, c) => (s1 && s2 ? 3 : (s1 ? 1 : 0) + (s2 ? 1 : 0) + (c ? 1 : 0));

    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3;
      const v = (d + 2) % 3;
      const x = [0, 0, 0];
      const q = [0, 0, 0];
      q[d] = 1;
      const mask = new Int32Array(dims[u] * dims[v]);

      for (x[d] = -1; x[d] < dims[d];) {
        let n = 0;
        for (x[v] = 0; x[v] < dims[v]; x[v]++) {
          for (x[u] = 0; x[u] < dims[u]; x[u]++) {
            const a = x[d] >= 0 ? get(x[0], x[1], x[2]) : 0;
            const b = x[d] < dims[d] - 1 ? get(x[0] + q[0], x[1] + q[1], x[2] + q[2]) : 0;
            const aVis = a !== 0 && !solid(b);
            const bVis = b !== 0 && !solid(a);
            if (aVis === bVis) {
              mask[n++] = 0;
            } else {
              const id = aVis ? a : b;
              const sign = aVis ? 1 : -1;
              // Neighbor plane for AO sits at slice x[d]+1 (for +d) or x[d] (for -d)
              const ad = [x[0], x[1], x[2]];
              if (sign < 0) {
                // normal points -d, empty cell is at x[d]
              } else {
                // normal points +d, empty cell is at x[d] + 1
                ad[d] += 1;
              }
              const occ = (du, dv) => {
                const p = [ad[0], ad[1], ad[2]];
                p[u] += du; p[v] += dv;
                return solid(get(p[0], p[1], p[2])) ? 1 : 0;
              };
              const a00 = aoIdx(occ(-1, 0), occ(0, -1), occ(-1, -1));
              const a10 = aoIdx(occ(1, 0),  occ(0, -1), occ(1, -1));
              const a11 = aoIdx(occ(1, 0),  occ(0, 1),  occ(1, 1));
              const a01 = aoIdx(occ(-1, 0), occ(0, 1),  occ(-1, 1));
              const key = ((id << 8) | (a00 << 6) | (a10 << 4) | (a11 << 2) | a01) * sign;
              mask[n++] = key;
            }
          }
        }
        x[d]++;
        n = 0;
        for (let j = 0; j < dims[v]; j++) {
          for (let i = 0; i < dims[u];) {
            const key = mask[n];
            if (key !== 0) {
              let w = 1;
              while (i + w < dims[u] && mask[n + w] === key) w++;
              let h = 1;
              let done = false;
              while (j + h < dims[v]) {
                for (let k = 0; k < w; k++) {
                  if (mask[n + k + h * dims[u]] !== key) { done = true; break; }
                }
                if (done) break;
                h++;
              }
              // Emit greedy quad
              const sign = key > 0 ? 1 : -1;
              const ab = key > 0 ? key : -key;
              const id = ab >> 8;
              const a00 = AO_TABLE[(ab >> 6) & 3];
              const a10 = AO_TABLE[(ab >> 4) & 3];
              const a11 = AO_TABLE[(ab >> 2) & 3];
              const a01 = AO_TABLE[ab & 3];
              const pInfo = this.palette[id];

              x[u] = i; x[v] = j;
              const du = [0, 0, 0]; du[u] = w;
              const dv = [0, 0, 0]; dv[v] = h;
              const P = (eu, ev) => [
                ox + (x[0] + eu * du[0] + ev * dv[0]) * s,
                oy + (x[1] + eu * du[1] + ev * dv[1]) * s,
                oz + (x[2] + eu * du[2] + ev * dv[2]) * s,
              ];
              const norm = [0, 0, 0];
              norm[d] = sign;
              if (sign > 0) {
                mesh.quad(P(0, 0), P(1, 0), P(1, 1), P(0, 1), norm, pInfo.col, [a00, a10, a11, a01], pInfo.matType, s, pInfo.wet, pInfo.emissive);
              } else {
                mesh.quad(P(0, 0), P(0, 1), P(1, 1), P(1, 0), norm, pInfo.col, [a00, a01, a11, a10], pInfo.matType, s, pInfo.wet, pInfo.emissive);
              }

              for (let l = 0; l < h; l++) {
                for (let k = 0; k < w; k++) mask[n + k + l * dims[u]] = 0;
              }
              i += w; n += w;
            } else {
              i++; n++;
            }
          }
        }
      }
    }
  }
}

// Helper for building small reusable instanced voxel shapes (swim rings, rafts, mats, clouds)
export function buildVoxelRingMesh(outerR = 0.72, innerR = 0.28, height = 0.36, step = 0.12) {
  const m = new VoxelMesh(2048);
  const cols = Math.ceil(outerR / step);
  for (let ix = -cols; ix < cols; ix++) {
    for (let iz = -cols; iz < cols; iz++) {
      const cx = (ix + 0.5) * step;
      const cz = (iz + 0.5) * step;
      const r = Math.hypot(cx, cz);
      if (r <= outerR && r >= innerR) {
        const mid = (outerR + innerR) * 0.5;
        const t = 1 - Math.abs(r - mid) / ((outerR - innerR) * 0.52);
        const h = Math.max(step, Math.round((height * (0.55 + 0.45 * Math.sqrt(Math.max(0, t)))) / step) * step);
        const stripe = ((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 0.5)) | 0;
        const isWhite = (stripe % 2) === 1;
        m.box(cx - step * 0.5, -h * 0.5, cz - step * 0.5, cx + step * 0.5, h * 0.5, cz + step * 0.5,
          isWhite ? [1, 1, 1] : [0.92, 0.92, 0.92], 1, { noSnap: true, step: MINI });
      }
    }
  }
  return m.trim();
}
