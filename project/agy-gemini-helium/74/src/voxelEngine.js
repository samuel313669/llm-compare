/**
 * Sparse-chunk integer voxel volume (unit voxel size = 1.0) + AO-aware greedy mesher.
 * Keeps every solid, hollow alcove, bevel, weapon, shuttle, asteroid & interior chamber
 * on the EXACT same 1.0-unit voxel grid while staying compact and fast to compile.
 */

import { isTranslucentMat } from './materials.js';

const CS = 16;          // Chunk edge size (16x16x16 = 4096 bytes)
const CS_MASK = CS - 1;
const CS_SHIFT = 4;

function chunkKey(cx, cy, cz) {
  // Bias signed chunk coordinates safely into [-256..255] per axis (fits cleanly in 27 bits)
  return ((cx + 256) & 511) | (((cy + 256) & 511) << 9) | (((cz + 256) & 511) << 18);
}

export class VoxelVolume {
  constructor(options = {}) {
    this.mirrorX = !!options.mirrorX; // If true, x >= 0 authored and mirrored across x=0 at mesh time (negative half uses -x-1)
    this.chunks = new Map();
    this.minX = 1e9; this.minY = 1e9; this.minZ = 1e9;
    this.maxX = -1e9; this.maxY = -1e9; this.maxZ = -1e9;
    this._lastKey = -1;
    this._lastChunk = null;
  }

  _getOrCreateChunk(cx, cy, cz) {
    const key = chunkKey(cx, cy, cz);
    if (key === this._lastKey) return this._lastChunk;
    let c = this.chunks.get(key);
    if (!c) {
      c = new Uint8Array(CS * CS * CS);
      this.chunks.set(key, c);
    }
    this._lastKey = key;
    this._lastChunk = c;
    return c;
  }

  _getChunk(cx, cy, cz) {
    const key = chunkKey(cx, cy, cz);
    if (key === this._lastKey) return this._lastChunk;
    const c = this.chunks.get(key) || null;
    if (c) {
      this._lastKey = key;
      this._lastChunk = c;
    }
    return c;
  }

  set(x, y, z, mat) {
    x |= 0; y |= 0; z |= 0;
    if (this.mirrorX && x < 0) return;
    const cx = x >> CS_SHIFT;
    const cy = y >> CS_SHIFT;
    const cz = z >> CS_SHIFT;
    if (mat === 0) {
      const c = this.chunks.get(chunkKey(cx, cy, cz));
      if (!c) return;
      c[(x & CS_MASK) | ((y & CS_MASK) << 4) | ((z & CS_MASK) << 8)] = 0;
      return;
    }
    const c = this._getOrCreateChunk(cx, cy, cz);
    c[(x & CS_MASK) | ((y & CS_MASK) << 4) | ((z & CS_MASK) << 8)] = mat;
    if (x < this.minX) this.minX = x;
    if (y < this.minY) this.minY = y;
    if (z < this.minZ) this.minZ = z;
    if (x > this.maxX) this.maxX = x;
    if (y > this.maxY) this.maxY = y;
    if (z > this.maxZ) this.maxZ = z;
  }

  get(x, y, z) {
    x |= 0; y |= 0; z |= 0;
    if (this.mirrorX && x < 0) {
      x = -x - 1;
    }
    const c = this.chunks.get(chunkKey(x >> CS_SHIFT, y >> CS_SHIFT, z >> CS_SHIFT));
    if (!c) return 0;
    return c[(x & CS_MASK) | ((y & CS_MASK) << 4) | ((z & CS_MASK) << 8)];
  }

  fillBox(x0, y0, z0, x1, y1, z1, mat) {
    let lx0 = Math.floor(Math.min(x0, x1));
    let lx1 = Math.floor(Math.max(x0, x1));
    let ly0 = Math.floor(Math.min(y0, y1));
    let ly1 = Math.floor(Math.max(y0, y1));
    let lz0 = Math.floor(Math.min(z0, z1));
    let lz1 = Math.floor(Math.max(z0, z1));
    if (this.mirrorX) {
      if (lx1 < 0) return;
      if (lx0 < 0) lx0 = 0;
    }
    if (mat !== 0) {
      if (lx0 < this.minX) this.minX = lx0;
      if (ly0 < this.minY) this.minY = ly0;
      if (lz0 < this.minZ) this.minZ = lz0;
      if (lx1 > this.maxX) this.maxX = lx1;
      if (ly1 > this.maxY) this.maxY = ly1;
      if (lz1 > this.maxZ) this.maxZ = lz1;
    }

    const cx0 = lx0 >> CS_SHIFT, cx1 = lx1 >> CS_SHIFT;
    const cy0 = ly0 >> CS_SHIFT, cy1 = ly1 >> CS_SHIFT;
    const cz0 = lz0 >> CS_SHIFT, cz1 = lz1 >> CS_SHIFT;

    for (let cz = cz0; cz <= cz1; cz++) {
      const bz = cz << CS_SHIFT;
      const sz0 = Math.max(lz0, bz) - bz;
      const sz1 = Math.min(lz1, bz + CS_MASK) - bz;
      for (let cy = cy0; cy <= cy1; cy++) {
        const by = cy << CS_SHIFT;
        const sy0 = Math.max(ly0, by) - by;
        const sy1 = Math.min(ly1, by + CS_MASK) - by;
        for (let cx = cx0; cx <= cx1; cx++) {
          const bx = cx << CS_SHIFT;
          const sx0 = Math.max(lx0, bx) - bx;
          const sx1 = Math.min(lx1, bx + CS_MASK) - bx;
          const key = chunkKey(cx, cy, cz);
          let c = this.chunks.get(key);
          if (!c) {
            if (mat === 0) continue;
            c = new Uint8Array(CS * CS * CS);
            this.chunks.set(key, c);
          }
          if (sx0 === 0 && sx1 === CS_MASK && sy0 === 0 && sy1 === CS_MASK && sz0 === 0 && sz1 === CS_MASK) {
            c.fill(mat);
          } else {
            for (let z = sz0; z <= sz1; z++) {
              const zOff = z << 8;
              for (let y = sy0; y <= sy1; y++) {
                const start = zOff + (y << 4) + sx0;
                c.fill(mat, start, start + (sx1 - sx0 + 1));
              }
            }
          }
        }
      }
    }
    this._lastKey = -1;
    this._lastChunk = null;
  }

  /**
   * Fill only the shell walls of an axis-aligned box with given thickness (super memory efficient for giant halls/hulls!).
   */
  fillShellBox(x0, y0, z0, x1, y1, z1, mat, thick = 2, skipFaces = null) {
    const lx0 = Math.floor(Math.min(x0, x1)), lx1 = Math.floor(Math.max(x0, x1));
    const ly0 = Math.floor(Math.min(y0, y1)), ly1 = Math.floor(Math.max(y0, y1));
    const lz0 = Math.floor(Math.min(z0, z1)), lz1 = Math.floor(Math.max(z0, z1));
    const t = Math.max(1, thick | 0);
    if (!skipFaces?.px) this.fillBox(lx1 - t + 1, ly0, lz0, lx1, ly1, lz1, mat);
    if (!skipFaces?.nx) this.fillBox(lx0, ly0, lz0, lx0 + t - 1, ly1, lz1, mat);
    if (!skipFaces?.py) this.fillBox(lx0, ly1 - t + 1, lz0, lx1, ly1, lz1, mat);
    if (!skipFaces?.ny) this.fillBox(lx0, ly0, lz0, lx1, ly0 + t - 1, lz1, mat);
    if (!skipFaces?.pz) this.fillBox(lx0, ly0, lz1 - t + 1, lx1, ly1, lz1, mat);
    if (!skipFaces?.nz) this.fillBox(lx0, ly0, lz0, lx1, ly1, lz0 + t - 1, mat);
  }

  fillCylZ(cx, cy, z0, z1, rOut, rIn, mat) {
    const lz0 = Math.floor(Math.min(z0, z1)), lz1 = Math.floor(Math.max(z0, z1));
    const ro = Math.ceil(rOut);
    const ro2 = rOut * rOut;
    const ri2 = rIn > 0 ? rIn * rIn : -1;
    const xStart = this.mirrorX ? Math.max(0, Math.floor(cx - ro)) : Math.floor(cx - ro);
    const xEnd = Math.floor(cx + ro);
    for (let y = Math.floor(cy - ro); y <= Math.floor(cy + ro); y++) {
      const dy = y - cy;
      for (let x = xStart; x <= xEnd; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dy * dy;
        if (d2 <= ro2 && d2 >= ri2) {
          this.fillBox(x, y, lz0, x, y, lz1, mat);
        }
      }
    }
  }

  fillCylY(cx, cz, y0, y1, rOut, rIn, mat) {
    const ly0 = Math.floor(Math.min(y0, y1)), ly1 = Math.floor(Math.max(y0, y1));
    const ro = Math.ceil(rOut);
    const ro2 = rOut * rOut;
    const ri2 = rIn > 0 ? rIn * rIn : -1;
    const xStart = this.mirrorX ? Math.max(0, Math.floor(cx - ro)) : Math.floor(cx - ro);
    const xEnd = Math.floor(cx + ro);
    for (let z = Math.floor(cz - ro); z <= Math.floor(cz + ro); z++) {
      const dz = z - cz;
      for (let x = xStart; x <= xEnd; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dz * dz;
        if (d2 <= ro2 && d2 >= ri2) {
          this.fillBox(x, ly0, z, x, ly1, z, mat);
        }
      }
    }
  }

  fillOctRingY(cx, cz, y0, y1, rOut, rIn, mat) {
    // Crisp chamfered octagonal ring — fits our architectural motif
    const ly0 = Math.floor(Math.min(y0, y1)), ly1 = Math.floor(Math.max(y0, y1));
    const ro = Math.ceil(rOut);
    const xStart = this.mirrorX ? Math.max(0, Math.floor(cx - ro)) : Math.floor(cx - ro);
    const xEnd = Math.floor(cx + ro);
    for (let z = Math.floor(cz - ro); z <= Math.floor(cz + ro); z++) {
      const az = Math.abs(z - cz);
      for (let x = xStart; x <= xEnd; x++) {
        const ax = Math.abs(x - cx);
        const oct = Math.max(ax, az, (ax + az) * 0.72);
        if (oct <= rOut && oct >= rIn) {
          this.fillBox(x, ly0, z, x, ly1, z, mat);
        }
      }
    }
  }

  /**
   * AO-aware greedy mesher.
   * Vertex stride: 8 floats = pos(3) + normal(3) + matId(1) + ao(1)
   * Returns { opaque: { vertices, indices }, translucent: { vertices, indices }, stats }
   */
  mesh(options = {}) {
    const computeAO = options.ao !== false;
    const mirror = this.mirrorX;
    const opV = [];
    const opI = [];
    const trV = [];
    const trI = [];

    // Helper: fast solid check with direct chunk fast-path!
    const getFast = (chData, bx, by, bz, x, y, z) => {
      const lx = x - bx, ly = y - by, lz = z - bz;
      if (lx >= 0 && lx < CS && ly >= 0 && ly < CS && lz >= 0 && lz < CS) {
        return chData[lx | (ly << 4) | (lz << 8)];
      }
      return this.get(x, y, z);
    };

    const isSolidOpaqueFast = (chData, bx, by, bz, x, y, z) => {
      const m = getFast(chData, bx, by, bz, x, y, z);
      return m !== 0 && m !== 16 && m !== 17 && m !== 18;
    };

    const emitQuad = (isTrans, p0, p1, p2, p3, nx, ny, nz, mat, ao0, ao1, ao2, ao3) => {
      const vs = isTrans ? trV : opV;
      const is = isTrans ? trI : opI;
      const base = vs.length / 8;

      vs.push(
        p0[0], p0[1], p0[2], nx, ny, nz, mat, ao0,
        p1[0], p1[1], p1[2], nx, ny, nz, mat, ao1,
        p2[0], p2[1], p2[2], nx, ny, nz, mat, ao2,
        p3[0], p3[1], p3[2], nx, ny, nz, mat, ao3
      );

      // Flip diagonal to eliminate AO interpolation anisotropy
      if (ao0 + ao2 > ao1 + ao3) {
        is.push(base, base + 1, base + 2, base, base + 2, base + 3);
      } else {
        is.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      }

      if (mirror) {
        const mb = vs.length / 8;
        const mnx = -nx;
        vs.push(
          -p0[0], p0[1], p0[2], mnx, ny, nz, mat, ao0,
          -p1[0], p1[1], p1[2], mnx, ny, nz, mat, ao1,
          -p2[0], p2[1], p2[2], mnx, ny, nz, mat, ao2,
          -p3[0], p3[1], p3[2], mnx, ny, nz, mat, ao3
        );
        if (ao0 + ao2 > ao1 + ao3) {
          is.push(mb, mb + 2, mb + 1, mb, mb + 3, mb + 2);
        } else {
          is.push(mb + 1, mb + 3, mb + 2, mb + 1, mb, mb + 3);
        }
      }
    };

    const mask = new Int32Array(CS * CS);
    const maskAO = new Uint8Array(CS * CS);

    const chunkEntries = [];
    for (const [key, data] of this.chunks.entries()) {
      const cx = (key & 511) - 256;
      const cy = ((key >> 9) & 511) - 256;
      const cz = ((key >> 18) & 511) - 256;
      chunkEntries.push({ cx, cy, cz, bx: cx << CS_SHIFT, by: cy << CS_SHIFT, bz: cz << CS_SHIFT, data });
    }

    const faces = [
      { d: 0, s:  1, u: 2, v: 1 }, // +X
      { d: 0, s: -1, u: 2, v: 1 }, // -X
      { d: 1, s:  1, u: 0, v: 2 }, // +Y
      { d: 1, s: -1, u: 0, v: 2 }, // -Y
      { d: 2, s:  1, u: 0, v: 1 }, // +Z
      { d: 2, s: -1, u: 0, v: 1 }, // -Z
    ];

    const cPos = [0, 0, 0];
    const nPos = [0, 0, 0];
    const p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0], p3 = [0, 0, 0];
    const du = [0, 0, 0], dv = [0, 0, 0];
    const aoLut = [1.0, 0.78, 0.56, 0.34];

    for (let ce = 0; ce < chunkEntries.length; ce++) {
      const ch = chunkEntries[ce];
      const { bx, by, bz, data } = ch;

      for (let fi = 0; fi < 6; fi++) {
        const { d, s, u, v } = faces[fi];
        const nx = d === 0 ? s : 0;
        const ny = d === 1 ? s : 0;
        const nz = d === 2 ? s : 0;
        du[0] = 0; du[1] = 0; du[2] = 0; du[u] = 1;
        dv[0] = 0; dv[1] = 0; dv[2] = 0; dv[v] = 1;

        for (let slice = 0; slice < CS; slice++) {
          let any = false;
          for (let iv = 0; iv < CS; iv++) {
            const rowOff = iv * CS;
            for (let iu = 0; iu < CS; iu++) {
              const li = rowOff + iu;
              const lx = d === 0 ? slice : u === 0 ? iu : iv;
              const ly = d === 1 ? slice : u === 1 ? iu : iv;
              const lz = d === 2 ? slice : u === 2 ? iu : iv;
              const mat = data[lx | (ly << 4) | (lz << 8)];
              if (mat === 0) {
                mask[li] = 0;
                continue;
              }
              cPos[0] = bx + lx; cPos[1] = by + ly; cPos[2] = bz + lz;
              if (mirror && d === 0 && s === -1 && cPos[0] === 0) {
                mask[li] = 0;
                continue;
              }
              const npx = cPos[0] + nx, npy = cPos[1] + ny, npz = cPos[2] + nz;
              const nMat = getFast(data, bx, by, bz, npx, npy, npz);
              const trans = (mat === 16 || mat === 17 || mat === 18);
              const nTrans = (nMat === 16 || nMat === 17 || nMat === 18);
              const visible = trans ? (nMat === 0 || (nMat !== mat && !nTrans)) : (nMat === 0 || nTrans);
              if (!visible) {
                mask[li] = 0;
                continue;
              }

              let aoCode = 0;
              if (computeAO && !trans) {
                const su0 = isSolidOpaqueFast(data, bx, by, bz, npx - du[0], npy - du[1], npz - du[2]) ? 1 : 0;
                const su1 = isSolidOpaqueFast(data, bx, by, bz, npx + du[0], npy + du[1], npz + du[2]) ? 1 : 0;
                const sv0 = isSolidOpaqueFast(data, bx, by, bz, npx - dv[0], npy - dv[1], npz - dv[2]) ? 1 : 0;
                const sv1 = isSolidOpaqueFast(data, bx, by, bz, npx + dv[0], npy + dv[1], npz + dv[2]) ? 1 : 0;
                const c00 = isSolidOpaqueFast(data, bx, by, bz, npx - du[0] - dv[0], npy - du[1] - dv[1], npz - du[2] - dv[2]) ? 1 : 0;
                const c10 = isSolidOpaqueFast(data, bx, by, bz, npx + du[0] - dv[0], npy + du[1] - dv[1], npz + du[2] - dv[2]) ? 1 : 0;
                const c11 = isSolidOpaqueFast(data, bx, by, bz, npx + du[0] + dv[0], npy + du[1] + dv[1], npz + du[2] + dv[2]) ? 1 : 0;
                const c01 = isSolidOpaqueFast(data, bx, by, bz, npx - du[0] + dv[0], npy - du[1] + dv[1], npz - du[2] + dv[2]) ? 1 : 0;

                const q0 = (su0 && sv0) ? 3 : (su0 + sv0 + c00);
                const q1 = (su1 && sv0) ? 3 : (su1 + sv0 + c10);
                const q2 = (su1 && sv1) ? 3 : (su1 + sv1 + c11);
                const q3 = (su0 && sv1) ? 3 : (su0 + sv1 + c01);
                aoCode = q0 | (q1 << 2) | (q2 << 4) | (q3 << 6);
              }
              mask[li] = mat;
              maskAO[li] = aoCode;
              any = true;
            }
          }
          if (!any) continue;

          // Greedy merge identical (mat, aoCode) quads
          for (let iv = 0; iv < CS; iv++) {
            for (let iu = 0; iu < CS; ) {
              const li = iv * CS + iu;
              const mat = mask[li];
              if (mat === 0) {
                iu++;
                continue;
              }
              const ao = maskAO[li];
              let w = 1;
              while (iu + w < CS && mask[li + w] === mat && maskAO[li + w] === ao) w++;
              let h = 1;
              outer: while (iv + h < CS) {
                for (let k = 0; k < w; k++) {
                  const idx = (iv + h) * CS + iu + k;
                  if (mask[idx] !== mat || maskAO[idx] !== ao) break outer;
                }
                h++;
              }

              // Emit merged rectangle
              const dVal = (d === 0 ? bx : d === 1 ? by : bz) + slice + (s > 0 ? 1 : 0);
              const u0 = (u === 0 ? bx : u === 1 ? by : bz) + iu;
              const v0 = (v === 0 ? bx : v === 1 ? by : bz) + iv;
              const u1 = u0 + w;
              const v1 = v0 + h;

              p0[d] = dVal; p0[u] = u0; p0[v] = v0;
              p1[d] = dVal; p1[u] = u1; p1[v] = v0;
              p2[d] = dVal; p2[u] = u1; p2[v] = v1;
              p3[d] = dVal; p3[u] = u0; p3[v] = v1;

              const aoLut = [1.0, 0.78, 0.56, 0.34];
              const a00 = aoLut[ao & 3];
              const a10 = aoLut[(ao >> 2) & 3];
              const a11 = aoLut[(ao >> 4) & 3];
              const a01 = aoLut[(ao >> 6) & 3];

              // Ensure CCW outward winding!
              const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
              const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
              const cxn = e1y * e2z - e1z * e2y;
              const cyn = e1z * e2x - e1x * e2z;
              const czn = e1x * e2y - e1y * e2x;
              const trans = isTranslucentMat(mat);

              if (cxn * nx + cyn * ny + czn * nz >= 0) {
                emitQuad(trans, p0, p1, p2, p3, nx, ny, nz, mat, a00, a10, a11, a01);
              } else {
                emitQuad(trans, p0, p3, p2, p1, nx, ny, nz, mat, a00, a01, a11, a10);
              }

              // Clear used region
              for (let dy = 0; dy < h; dy++) {
                for (let dx = 0; dx < w; dx++) {
                  mask[(iv + dy) * CS + iu + dx] = 0;
                }
              }
              iu += w;
            }
          }
        }
      }
    }

    return {
      opaque: {
        vertices: new Float32Array(opV),
        indices: new Uint32Array(opI),
        indexCount: opI.length,
      },
      translucent: {
        vertices: new Float32Array(trV),
        indices: new Uint32Array(trI),
        indexCount: trI.length,
      },
      stats: {
        chunks: chunkEntries.length,
        opaqueTris: opI.length / 3,
        translucentTris: trI.length / 3,
      },
    };
  }
}

export function mergeMeshData(list) {
  let opVLen = 0, opILen = 0, trVLen = 0, trILen = 0;
  for (const m of list) {
    opVLen += m.opaque.vertices.length;
    opILen += m.opaque.indices.length;
    trVLen += m.translucent.vertices.length;
    trILen += m.translucent.indices.length;
  }
  const opV = new Float32Array(opVLen);
  const opI = new Uint32Array(opILen);
  const trV = new Float32Array(trVLen);
  const trI = new Uint32Array(trILen);
  let ovOff = 0, oiOff = 0, tvOff = 0, tiOff = 0;
  for (const m of list) {
    opV.set(m.opaque.vertices, ovOff);
    const ob = ovOff / 8;
    for (let i = 0; i < m.opaque.indices.length; i++) opI[oiOff + i] = m.opaque.indices[i] + ob;
    ovOff += m.opaque.vertices.length;
    oiOff += m.opaque.indices.length;

    trV.set(m.translucent.vertices, tvOff);
    const tb = tvOff / 8;
    for (let i = 0; i < m.translucent.indices.length; i++) trI[tiOff + i] = m.translucent.indices[i] + tb;
    tvOff += m.translucent.vertices.length;
    tiOff += m.translucent.indices.length;
  }
  return {
    opaque: { vertices: opV, indices: opI, indexCount: opI.length },
    translucent: { vertices: trV, indices: trI, indexCount: trI.length },
  };
}
