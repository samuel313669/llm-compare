// High-speed Sparse Uniform-Chunked 3D VoxelGrid (16x16x16 chunks)
// - Uniform 16x16x16 chunks store a single scalar material ID (O(1) fill/carve, zero RAM)
// - Boundary chunks expand lazily to Uint8Array(4096)
// - Padded 18x18x18 local staging buffer eliminates Map lookups during greedy meshing
// - Baked 4-neighbor vertex AO + diagonal flip on universal VOXEL_SIZE = 1.0 grid

import { MAT } from './models/palette.js';

const CS = 16;
const CM = 15;
const CS2 = CS * CS;
const CS3 = CS * CS * CS;
const PAD = 18;
const PAD2 = PAD * PAD;

function isOpaqueForAO(mat) {
  return (
    mat !== MAT.AIR &&
    mat !== MAT.GLASS_HOLO &&
    mat !== MAT.GLOW_CYAN &&
    mat !== MAT.GLOW_BLUE &&
    mat !== MAT.GLOW_AMBER &&
    mat !== MAT.GLOW_WHITE
  );
}

function isTranslucentMat(mat) {
  return mat === MAT.GLASS_HOLO;
}

// Reusable scratch buffers for greedy mesher (zero GC pressure)
const _pad = new Uint8Array(PAD * PAD * PAD);
const _mask = new Int32Array(CS2);

export class VoxelGrid {
  constructor() {
    // Value is either integer 1..15 (uniform solid chunk) or Uint8Array(4096)
    this.chunks = new Map();
    this._lastKey = -1;
    this._lastVal = null;
    this.minX = Infinity; this.minY = Infinity; this.minZ = Infinity;
    this.maxX = -Infinity; this.maxY = -Infinity; this.maxZ = -Infinity;
  }

  _chunkKey(cx, cy, cz) {
    return (cx + 512) * 1048576 + (cy + 512) * 1024 + (cz + 512);
  }

  _expandChunk(key, uniformMat) {
    const arr = new Uint8Array(CS3);
    if (uniformMat > 0) arr.fill(uniformMat);
    this.chunks.set(key, arr);
    this._lastKey = key;
    this._lastVal = arr;
    return arr;
  }

  set(x, y, z, mat) {
    const ix = x | 0;
    const iy = y | 0;
    const iz = z | 0;
    const cx = ix >> 4;
    const cy = iy >> 4;
    const cz = iz >> 4;
    const key = this._chunkKey(cx, cy, cz);

    let val = key === this._lastKey ? this._lastVal : this.chunks.get(key);
    if (val === undefined) {
      if (mat === MAT.AIR) return;
      val = this._expandChunk(key, 0);
    } else if (typeof val === 'number') {
      if (val === mat) return;
      val = this._expandChunk(key, val);
    } else {
      this._lastKey = key;
      this._lastVal = val;
    }

    val[((iy & CM) << 8) | ((iz & CM) << 4) | (ix & CM)] = mat;
    if (mat !== MAT.AIR) {
      if (ix < this.minX) this.minX = ix;
      if (iy < this.minY) this.minY = iy;
      if (iz < this.minZ) this.minZ = iz;
      if (ix > this.maxX) this.maxX = ix;
      if (iy > this.maxY) this.maxY = iy;
      if (iz > this.maxZ) this.maxZ = iz;
    }
  }

  get(x, y, z) {
    const ix = x | 0;
    const iy = y | 0;
    const iz = z | 0;
    const key = this._chunkKey(ix >> 4, iy >> 4, iz >> 4);
    const val = key === this._lastKey ? this._lastVal : this.chunks.get(key);
    if (val === undefined) return 0;
    if (typeof val === 'number') return val;
    this._lastKey = key;
    this._lastVal = val;
    return val[((iy & CM) << 8) | ((iz & CM) << 4) | (ix & CM)];
  }

  fillBox(x0, y0, z0, x1, y1, z1, mat) {
    const ax0 = Math.round(Math.min(x0, x1));
    const ay0 = Math.round(Math.min(y0, y1));
    const az0 = Math.round(Math.min(z0, z1));
    const ax1 = Math.round(Math.max(x0, x1));
    const ay1 = Math.round(Math.max(y0, y1));
    const az1 = Math.round(Math.max(z0, z1));
    if (ax0 >= ax1 || ay0 >= ay1 || az0 >= az1) return;

    if (mat !== MAT.AIR) {
      if (ax0 < this.minX) this.minX = ax0;
      if (ay0 < this.minY) this.minY = ay0;
      if (az0 < this.minZ) this.minZ = az0;
      if (ax1 - 1 > this.maxX) this.maxX = ax1 - 1;
      if (ay1 - 1 > this.maxY) this.maxY = ay1 - 1;
      if (az1 - 1 > this.maxZ) this.maxZ = az1 - 1;
    }

    const cx0 = ax0 >> 4, cx1 = (ax1 - 1) >> 4;
    const cy0 = ay0 >> 4, cy1 = (ay1 - 1) >> 4;
    const cz0 = az0 >> 4, cz1 = (az1 - 1) >> 4;

    for (let cy = cy0; cy <= cy1; cy++) {
      const yMin = Math.max(ay0, cy * CS) & CM;
      const yMax = Math.min(ay1 - 1, cy * CS + CM) & CM;
      const fullY = yMin === 0 && yMax === CM;
      for (let cz = cz0; cz <= cz1; cz++) {
        const zMin = Math.max(az0, cz * CS) & CM;
        const zMax = Math.min(az1 - 1, cz * CS + CM) & CM;
        const fullYZ = fullY && zMin === 0 && zMax === CM;
        for (let cx = cx0; cx <= cx1; cx++) {
          const xMin = Math.max(ax0, cx * CS) & CM;
          const xMax = Math.min(ax1 - 1, cx * CS + CM) & CM;
          const key = this._chunkKey(cx, cy, cz);

          if (fullYZ && xMin === 0 && xMax === CM) {
            // Whole 16x16x16 chunk covered!
            if (mat === MAT.AIR) {
              this.chunks.delete(key);
              if (this._lastKey === key) { this._lastKey = -1; this._lastVal = null; }
            } else {
              this.chunks.set(key, mat);
              this._lastKey = key;
              this._lastVal = mat;
            }
            continue;
          }

          let val = this.chunks.get(key);
          if (val === undefined) {
            if (mat === MAT.AIR) continue;
            val = this._expandChunk(key, 0);
          } else if (typeof val === 'number') {
            if (val === mat) continue;
            val = this._expandChunk(key, val);
          }

          for (let ly = yMin; ly <= yMax; ly++) {
            const rowY = ly << 8;
            for (let lz = zMin; lz <= zMax; lz++) {
              const rowYZ = rowY | (lz << 4);
              val.fill(mat, rowYZ + xMin, rowYZ + xMax + 1);
            }
          }
        }
      }
    }
  }

  fillHollowBox(x0, y0, z0, x1, y1, z1, wall, mat) {
    const ax0 = Math.round(Math.min(x0, x1));
    const ay0 = Math.round(Math.min(y0, y1));
    const az0 = Math.round(Math.min(z0, z1));
    const ax1 = Math.round(Math.max(x0, x1));
    const ay1 = Math.round(Math.max(y0, y1));
    const az1 = Math.round(Math.max(z0, z1));
    const w = Math.max(1, wall | 0);
    if (ax1 - ax0 <= w * 2 || ay1 - ay0 <= w * 2 || az1 - az0 <= w * 2) {
      this.fillBox(ax0, ay0, az0, ax1, ay1, az1, mat);
      return;
    }
    this.fillBox(ax0, ay0, az0, ax1, ay0 + w, az1, mat);
    this.fillBox(ax0, ay1 - w, az0, ax1, ay1, az1, mat);
    this.fillBox(ax0, ay0 + w, az0, ax0 + w, ay1 - w, az1, mat);
    this.fillBox(ax1 - w, ay0 + w, az0, ax1, ay1 - w, az1, mat);
    this.fillBox(ax0 + w, ay0 + w, az0, ax1 - w, ay1 - w, az0 + w, mat);
    this.fillBox(ax0 + w, ay0 + w, az1 - w, ax1 - w, ay1 - w, az1, mat);
  }

  fillSymBoxX(x0, y0, z0, x1, y1, z1, mat) {
    this.fillBox(x0, y0, z0, x1, y1, z1, mat);
    this.fillBox(-x1, y0, z0, -x0, y1, z1, mat);
  }

  carveBox(x0, y0, z0, x1, y1, z1) {
    this.fillBox(x0, y0, z0, x1, y1, z1, MAT.AIR);
  }

  carveSymBoxX(x0, y0, z0, x1, y1, z1) {
    this.carveBox(x0, y0, z0, x1, y1, z1);
    this.carveBox(-x1, y0, z0, -x0, y1, z1);
  }

  // Fast scanline cylinder/ring along Z [z0, z1)
  fillRingZ(cx, cy, z0, z1, rOuter, rInner, mat) {
    const iz0 = Math.round(z0), iz1 = Math.round(z1);
    const rO = Math.ceil(rOuter);
    const rO2 = rOuter * rOuter;
    const rI2 = rInner > 0 ? rInner * rInner : -1;
    for (let dy = -rO; dy <= rO; dy++) {
      const remO = rO2 - dy * dy;
      if (remO < 0) continue;
      const spanO = Math.floor(Math.sqrt(remO));
      const remI = rI2 - dy * dy;
      if (remI <= 0) {
        this.fillBox(cx - spanO, cy + dy, iz0, cx + spanO + 1, cy + dy + 1, iz1, mat);
      } else {
        const spanI = Math.ceil(Math.sqrt(remI));
        if (spanO >= spanI) {
          this.fillBox(cx - spanO, cy + dy, iz0, cx - spanI + 1, cy + dy + 1, iz1, mat);
          this.fillBox(cx + spanI, cy + dy, iz0, cx + spanO + 1, cy + dy + 1, iz1, mat);
        }
      }
    }
  }

  // Fast scanline cylinder/ring along Y [y0, y1)
  fillRingY(cx, cz, y0, y1, rOuter, rInner, mat) {
    const iy0 = Math.round(y0), iy1 = Math.round(y1);
    const rO = Math.ceil(rOuter);
    const rO2 = rOuter * rOuter;
    const rI2 = rInner > 0 ? rInner * rInner : -1;
    for (let dz = -rO; dz <= rO; dz++) {
      const remO = rO2 - dz * dz;
      if (remO < 0) continue;
      const spanO = Math.floor(Math.sqrt(remO));
      const remI = rI2 - dz * dz;
      if (remI <= 0) {
        this.fillBox(cx - spanO, iy0, cz + dz, cx + spanO + 1, iy1, cz + dz + 1, mat);
      } else {
        const spanI = Math.ceil(Math.sqrt(remI));
        if (spanO >= spanI) {
          this.fillBox(cx - spanO, iy0, cz + dz, cx - spanI + 1, iy1, cz + dz + 1, mat);
          this.fillBox(cx + spanI, iy0, cz + dz, cx + spanO + 1, iy1, cz + dz + 1, mat);
        }
      }
    }
  }

  _populatePad(cx, cy, cz, selfVal) {
    _pad.fill(0);
    // Fill center 16x16x16
    if (typeof selfVal === 'number') {
      for (let ly = 0; ly < CS; ly++) {
        const py = (ly + 1) * PAD2;
        for (let lz = 0; lz < CS; lz++) {
          const base = py + (lz + 1) * PAD + 1;
          _pad.fill(selfVal, base, base + CS);
        }
      }
    } else {
      for (let ly = 0; ly < CS; ly++) {
        const py = (ly + 1) * PAD2;
        const sy = ly << 8;
        for (let lz = 0; lz < CS; lz++) {
          const base = py + (lz + 1) * PAD + 1;
          const sz = sy | (lz << 4);
          _pad.set(selfVal.subarray(sz, sz + CS), base);
        }
      }
    }

    // Read 26 neighbor chunks at 1-voxel boundary slices (very few chunks)
    for (let dcy = -1; dcy <= 1; dcy++) {
      const yStart = dcy === -1 ? 15 : 0;
      const yEnd = dcy === 1 ? 0 : 15;
      const pyOff = dcy === -1 ? 0 : (dcy === 1 ? 17 : 1);
      for (let dcz = -1; dcz <= 1; dcz++) {
        const zStart = dcz === -1 ? 15 : 0;
        const zEnd = dcz === 1 ? 0 : 15;
        const pzOff = dcz === -1 ? 0 : (dcz === 1 ? 17 : 1);
        for (let dcx = -1; dcx <= 1; dcx++) {
          if (dcx === 0 && dcy === 0 && dcz === 0) continue;
          const nVal = this.chunks.get(this._chunkKey(cx + dcx, cy + dcy, cz + dcz));
          if (nVal === undefined) continue;
          const xStart = dcx === -1 ? 15 : 0;
          const xEnd = dcx === 1 ? 0 : 15;
          const pxOff = dcx === -1 ? 0 : (dcx === 1 ? 17 : 1);

          if (typeof nVal === 'number') {
            for (let ly = yStart; ly <= yEnd; ly++) {
              const py = (dcy === 0 ? ly + 1 : pyOff) * PAD2;
              for (let lz = zStart; lz <= zEnd; lz++) {
                const pz = (dcz === 0 ? lz + 1 : pzOff) * PAD;
                if (dcx === 0) {
                  _pad.fill(nVal, py + pz + 1, py + pz + 17);
                } else {
                  _pad[py + pz + pxOff] = nVal;
                }
              }
            }
          } else {
            for (let ly = yStart; ly <= yEnd; ly++) {
              const py = (dcy === 0 ? ly + 1 : pyOff) * PAD2;
              const sy = ly << 8;
              for (let lz = zStart; lz <= zEnd; lz++) {
                const pz = (dcz === 0 ? lz + 1 : pzOff) * PAD;
                const sz = sy | (lz << 4);
                if (dcx === 0) {
                  _pad.set(nVal.subarray(sz, sz + CS), py + pz + 1);
                } else {
                  _pad[py + pz + pxOff] = nVal[sz | xStart];
                }
              }
            }
          }
        }
      }
    }
  }

  _isSolidSurrounded(cx, cy, cz, selfVal) {
    if (typeof selfVal !== 'number' || isTranslucentMat(selfVal)) return false;
    const nKeys = [
      this._chunkKey(cx + 1, cy, cz),
      this._chunkKey(cx - 1, cy, cz),
      this._chunkKey(cx, cy + 1, cz),
      this._chunkKey(cx, cy - 1, cz),
      this._chunkKey(cx, cy, cz + 1),
      this._chunkKey(cx, cy, cz - 1),
    ];
    for (let i = 0; i < 6; i++) {
      const nv = this.chunks.get(nKeys[i]);
      if (typeof nv !== 'number' || isTranslucentMat(nv)) return false;
    }
    return true;
  }

  buildMesh({ includeTranslucent = true } = {}) {
    const opaquePosNorm = [];
    const opaqueIdx = [];
    const transPosNorm = [];
    const transIdx = [];

    // Axis strides inside 18x18x18 _pad (index = (y+1)*PAD2 + (z+1)*PAD + (x+1))
    const STRIDE = [1, PAD2, PAD]; // x=1, y=324, z=18
    const DIRS = [
      { axis: 0, sgn: 1,  u: 2, v: 1, nx: 1,  ny: 0,  nz: 0 },
      { axis: 0, sgn: -1, u: 2, v: 1, nx: -1, ny: 0,  nz: 0 },
      { axis: 1, sgn: 1,  u: 0, v: 2, nx: 0,  ny: 1,  nz: 0 },
      { axis: 1, sgn: -1, u: 0, v: 2, nx: 0,  ny: -1, nz: 0 },
      { axis: 2, sgn: 1,  u: 0, v: 1, nx: 0,  ny: 0,  nz: 1 },
      { axis: 2, sgn: -1, u: 0, v: 1, nx: 0,  ny: 0,  nz: -1 },
    ];

    const chunkEntries = Array.from(this.chunks.entries());
    chunkEntries.sort((a, b) => a[0] - b[0]);

    // Fast native check: any chunk with zero AIR (and non-translucent) cannot emit internal faces
    const solidNoAir = new Set();
    for (let ci = 0; ci < chunkEntries.length; ci++) {
      const [key, val] = chunkEntries[ci];
      if (typeof val === 'number') {
        if (!isTranslucentMat(val)) solidNoAir.add(key);
      } else if (val.indexOf(0) === -1 && val.indexOf(MAT.GLASS_HOLO) === -1) {
        solidNoAir.add(key);
      }
    }

    const p00 = [0, 0, 0], p10 = [0, 0, 0], p11 = [0, 0, 0], p01 = [0, 0, 0];

    for (let ci = 0; ci < chunkEntries.length; ci++) {
      const [key, chunkVal] = chunkEntries[ci];
      const cz = (key % 1024) - 512;
      const tmp = Math.floor(key / 1024);
      const cy = (tmp % 1024) - 512;
      const cx = Math.floor(tmp / 1024) - 512;

      if (solidNoAir.has(key)) {
        if (
          solidNoAir.has(this._chunkKey(cx + 1, cy, cz)) &&
          solidNoAir.has(this._chunkKey(cx - 1, cy, cz)) &&
          solidNoAir.has(this._chunkKey(cx, cy + 1, cz)) &&
          solidNoAir.has(this._chunkKey(cx, cy - 1, cz)) &&
          solidNoAir.has(this._chunkKey(cx, cy, cz + 1)) &&
          solidNoAir.has(this._chunkKey(cx, cy, cz - 1))
        ) {
          continue;
        }
      }

      this._populatePad(cx, cy, cz, chunkVal);

      const ox = cx * CS;
      const oy = cy * CS;
      const oz = cz * CS;
      const baseCoord = [ox, oy, oz];

      for (let d = 0; d < 6; d++) {
        const dir = DIRS[d];
        const axis = dir.axis;
        const sgn = dir.sgn;
        const uAxis = dir.u;
        const vAxis = dir.v;
        const nx = dir.nx, ny = dir.ny, nz = dir.nz;

        const sA = STRIDE[axis];
        const sU = STRIDE[uAxis];
        const sV = STRIDE[vAxis];
        const nStep = sgn * sA;

        for (let slice = 0; slice < CS; slice++) {
          _mask.fill(0);
          let hasAny = false;
          const aOff = (slice + 1) * sA;

          for (let v = 0; v < CS; v++) {
            const vOff = aOff + (v + 1) * sV;
            for (let u = 0; u < CS; u++) {
              const pIdx = vOff + (u + 1) * sU;
              const mat = _pad[pIdx];
              if (mat === 0) continue;

              const trans = isTranslucentMat(mat);
              if (trans && !includeTranslucent) continue;

              const npIdx = pIdx + nStep;
              const nMat = _pad[npIdx];
              if (nMat !== 0) {
                if (trans || !isTranslucentMat(nMat)) continue;
              }

              let ao00 = 3, ao10 = 3, ao11 = 3, ao01 = 3;
              if (!trans && mat !== MAT.GLOW_CYAN && mat !== MAT.GLOW_BLUE && mat !== MAT.GLOW_AMBER && mat !== MAT.GLOW_WHITE) {
                const sUm = isOpaqueForAO(_pad[npIdx - sU]) ? 1 : 0;
                const sUp = isOpaqueForAO(_pad[npIdx + sU]) ? 1 : 0;
                const sVm = isOpaqueForAO(_pad[npIdx - sV]) ? 1 : 0;
                const sVp = isOpaqueForAO(_pad[npIdx + sV]) ? 1 : 0;

                const c00 = isOpaqueForAO(_pad[npIdx - sU - sV]) ? 1 : 0;
                const c10 = isOpaqueForAO(_pad[npIdx + sU - sV]) ? 1 : 0;
                const c11 = isOpaqueForAO(_pad[npIdx + sU + sV]) ? 1 : 0;
                const c01 = isOpaqueForAO(_pad[npIdx - sU + sV]) ? 1 : 0;

                ao00 = (sUm && sVm) ? 0 : 3 - (sUm + sVm + c00);
                ao10 = (sUp && sVm) ? 0 : 3 - (sUp + sVm + c10);
                ao11 = (sUp && sVp) ? 0 : 3 - (sUp + sVp + c11);
                ao01 = (sUm && sVp) ? 0 : 3 - (sUm + sVp + c01);
              }

              _mask[v * CS + u] =
                ((trans ? 1 : 0) << 16) |
                (mat << 8) |
                (ao00 << 6) |
                (ao10 << 4) |
                (ao11 << 2) |
                ao01;
              hasAny = true;
            }
          }

          if (!hasAny) continue;

          for (let v = 0; v < CS; v++) {
            for (let u = 0; u < CS;) {
              const keyVal = _mask[v * CS + u];
              if (keyVal === 0) {
                u++;
                continue;
              }

              let w = 1;
              while (u + w < CS && _mask[v * CS + u + w] === keyVal) w++;

              let h = 1;
              outer: while (v + h < CS) {
                const row = (v + h) * CS + u;
                for (let k = 0; k < w; k++) {
                  if (_mask[row + k] !== keyVal) break outer;
                }
                h++;
              }

              for (let l = 0; l < h; l++) {
                const row = (v + l) * CS + u;
                for (let k = 0; k < w; k++) _mask[row + k] = 0;
              }

              const trans = (keyVal >>> 16) & 1;
              const mat = (keyVal >>> 8) & 0xff;
              const ao00 = (keyVal >>> 6) & 3;
              const ao10 = (keyVal >>> 4) & 3;
              const ao11 = (keyVal >>> 2) & 3;
              const ao01 = keyVal & 3;

              const planeCoord = baseCoord[axis] + slice + (sgn > 0 ? 1 : 0);
              const u0 = baseCoord[uAxis] + u;
              const v0 = baseCoord[vAxis] + v;
              const u1 = u0 + w;
              const v1 = v0 + h;

              p00[axis] = planeCoord; p00[uAxis] = u0; p00[vAxis] = v0;
              p10[axis] = planeCoord; p10[uAxis] = u1; p10[vAxis] = v0;
              p11[axis] = planeCoord; p11[uAxis] = u1; p11[vAxis] = v1;
              p01[axis] = planeCoord; p01[uAxis] = u0; p01[vAxis] = v1;

              const e1x = p10[0] - p00[0], e1y = p10[1] - p00[1], e1z = p10[2] - p00[2];
              const e2x = p01[0] - p00[0], e2y = p01[1] - p00[1], e2z = p01[2] - p00[2];
              const ccw = (e1y * e2z - e1z * e2y) * nx + (e1z * e2x - e1x * e2z) * ny + (e1x * e2y - e1y * e2x) * nz > 0;

              const verts = trans ? transPosNorm : opaquePosNorm;
              const inds = trans ? transIdx : opaqueIdx;
              const baseV = verts.length / 8;

              verts.push(
                p00[0], p00[1], p00[2], nx, ny, nz, mat, ao00 / 3,
                p10[0], p10[1], p10[2], nx, ny, nz, mat, ao10 / 3,
                p11[0], p11[1], p11[2], nx, ny, nz, mat, ao11 / 3,
                p01[0], p01[1], p01[2], nx, ny, nz, mat, ao01 / 3
              );

              const flipDiag = ao00 + ao11 < ao10 + ao01;
              if (ccw) {
                if (!flipDiag) {
                  inds.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
                } else {
                  inds.push(baseV + 1, baseV + 2, baseV + 3, baseV + 1, baseV + 3, baseV);
                }
              } else {
                if (!flipDiag) {
                  inds.push(baseV, baseV + 2, baseV + 1, baseV, baseV + 3, baseV + 2);
                } else {
                  inds.push(baseV + 1, baseV + 3, baseV + 2, baseV + 1, baseV, baseV + 3);
                }
              }

              u += w;
            }
          }
        }
      }
    }

    return {
      opaque: {
        vertices: new Float32Array(opaquePosNorm),
        indices: new Uint32Array(opaqueIdx),
        indexCount: opaqueIdx.length,
      },
      translucent: {
        vertices: new Float32Array(transPosNorm),
        indices: new Uint32Array(transIdx),
        indexCount: transIdx.length,
      },
      bounds: {
        min: [this.minX, this.minY, this.minZ],
        max: [this.maxX + 1, this.maxY + 1, this.maxZ + 1],
      },
    };
  }
}
