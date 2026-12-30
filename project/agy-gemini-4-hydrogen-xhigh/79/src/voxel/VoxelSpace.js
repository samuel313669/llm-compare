import * as THREE from 'three';
import { palette, MAT_GROUPS } from './palette.js';

const CHUNK_SIZE = 16;
const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE;

// Face definitions: [axis, dir, uAxis, vAxis, normal]
const FACES = [
  { axis: 0, dir: 1, u: 2, v: 1, n: [1, 0, 0] },   // +X
  { axis: 0, dir: -1, u: 2, v: 1, n: [-1, 0, 0] }, // -X
  { axis: 1, dir: 1, u: 0, v: 2, n: [0, 1, 0] },   // +Y
  { axis: 1, dir: -1, u: 0, v: 2, n: [0, -1, 0] }, // -Y
  { axis: 2, dir: 1, u: 0, v: 1, n: [0, 0, 1] },   // +Z
  { axis: 2, dir: -1, u: 0, v: 1, n: [0, 0, -1] }, // -Z
];

/**
 * Sparse chunked voxel volume strictly aligned to 0.25m or 0.125m grids.
 * Supports AO-aware greedy meshing grouped by material type.
 */
export class VoxelSpace {
  constructor(voxelSize = 0.25) {
    this.voxelSize = voxelSize;
    this.invSize = 1 / voxelSize;
    this.chunks = new Map();
    this.chunkList = [];
  }

  _chunkKey(cx, cy, cz) {
    // Safe integer key for chunk coordinates within [-1024, 1023]
    return (cx + 1024) + (cy + 1024) * 2048 + (cz + 1024) * 4194304;
  }

  _getOrCreateChunk(cx, cy, cz) {
    const key = this._chunkKey(cx, cy, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = {
        cx,
        cy,
        cz,
        data: new Uint16Array(CHUNK_VOLUME),
        min: [CHUNK_SIZE, CHUNK_SIZE, CHUNK_SIZE],
        max: [-1, -1, -1],
      };
      this.chunks.set(key, chunk);
      this.chunkList.push(chunk);
    }
    return chunk;
  }

  _getChunk(cx, cy, cz) {
    return this.chunks.get(this._chunkKey(cx, cy, cz)) || null;
  }

  toGrid(worldCoord) {
    return Math.round(worldCoord * this.invSize);
  }

  toGridFloor(worldCoord) {
    return Math.floor(worldCoord * this.invSize + 1e-6);
  }

  setGrid(ix, iy, iz, palId, overwrite = true) {
    if (palId === 0 && !overwrite) return;
    const cx = Math.floor(ix / CHUNK_SIZE);
    const cy = Math.floor(iy / CHUNK_SIZE);
    const cz = Math.floor(iz / CHUNK_SIZE);
    const lx = ix - cx * CHUNK_SIZE;
    const ly = iy - cy * CHUNK_SIZE;
    const lz = iz - cz * CHUNK_SIZE;
    if (palId === 0) {
      const ch = this._getChunk(cx, cy, cz);
      if (ch) ch.data[(ly * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = 0;
      return;
    }
    const chunk = this._getOrCreateChunk(cx, cy, cz);
    const idx = (ly * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
    if (overwrite || chunk.data[idx] === 0) {
      chunk.data[idx] = palId;
      if (lx < chunk.min[0]) chunk.min[0] = lx;
      if (ly < chunk.min[1]) chunk.min[1] = ly;
      if (lz < chunk.min[2]) chunk.min[2] = lz;
      if (lx > chunk.max[0]) chunk.max[0] = lx;
      if (ly > chunk.max[1]) chunk.max[1] = ly;
      if (lz > chunk.max[2]) chunk.max[2] = lz;
    }
  }

  getGrid(ix, iy, iz) {
    const cx = ix >> 4;
    const cy = iy >> 4;
    const cz = iz >> 4;
    const ch = this.chunks.get((cx + 1024) + (cy + 1024) * 2048 + (cz + 1024) * 4194304);
    if (!ch) return 0;
    return ch.data[((iy & 15) * CHUNK_SIZE + (iz & 15)) * CHUNK_SIZE + (ix & 15)];
  }

  isOpaqueAt(ix, iy, iz) {
    const cx = ix >> 4;
    const cy = iy >> 4;
    const cz = iz >> 4;
    const ch = this.chunks.get((cx + 1024) + (cy + 1024) * 2048 + (cz + 1024) * 4194304);
    if (!ch) return false;
    const id = ch.data[((iy & 15) * CHUNK_SIZE + (iz & 15)) * CHUNK_SIZE + (ix & 15)];
    if (id === 0) return false;
    const entry = palette.get(id);
    return entry ? !entry.isGlass : false;
  }

  setWorld(x, y, z, palId, overwrite = true) {
    this.setGrid(this.toGridFloor(x), this.toGridFloor(y), this.toGridFloor(z), palId, overwrite);
  }

  fillBox(x0, y0, z0, x1, y1, z1, palId, overwrite = true) {
    const ix0 = Math.min(this.toGrid(x0), this.toGrid(x1));
    const ix1 = Math.max(this.toGrid(x0), this.toGrid(x1));
    const iy0 = Math.min(this.toGrid(y0), this.toGrid(y1));
    const iy1 = Math.max(this.toGrid(y0), this.toGrid(y1));
    const iz0 = Math.min(this.toGrid(z0), this.toGrid(z1));
    const iz1 = Math.max(this.toGrid(z0), this.toGrid(z1));

    const fn = typeof palId === 'function' ? palId : null;
    for (let iy = iy0; iy < iy1; iy++) {
      for (let iz = iz0; iz < iz1; iz++) {
        for (let ix = ix0; ix < ix1; ix++) {
          const pid = fn ? fn(ix, iy, iz) : palId;
          if (pid >= 0) this.setGrid(ix, iy, iz, pid, overwrite);
        }
      }
    }
  }

  fillBoxGrid(ix0, iy0, iz0, ix1, iy1, iz1, palId, overwrite = true) {
    const fn = typeof palId === 'function' ? palId : null;
    for (let iy = iy0; iy < iy1; iy++) {
      for (let iz = iz0; iz < iz1; iz++) {
        for (let ix = ix0; ix < ix1; ix++) {
          const pid = fn ? fn(ix, iy, iz) : palId;
          if (pid >= 0) this.setGrid(ix, iy, iz, pid, overwrite);
        }
      }
    }
  }

  fillCylinder(cx, y0, cz, radius, height, palId, overwrite = true, innerRadius = 0) {
    const s = this.voxelSize;
    const gcx = cx * this.invSize;
    const gcz = cz * this.invSize;
    const rMax = radius * this.invSize;
    const rMin = innerRadius * this.invSize;
    const rMaxSq = rMax * rMax;
    const rMinSq = rMin * rMin;
    const iy0 = this.toGrid(y0);
    const iy1 = this.toGrid(y0 + height);
    const span = Math.ceil(rMax) + 1;
    const ixBase = Math.round(gcx);
    const izBase = Math.round(gcz);
    const fn = typeof palId === 'function' ? palId : null;

    for (let iy = iy0; iy < iy1; iy++) {
      for (let dz = -span; dz <= span; dz++) {
        for (let dx = -span; dx <= span; dx++) {
          const px = ixBase + dx + 0.5 - gcx;
          const pz = izBase + dz + 0.5 - gcz;
          const d2 = px * px + pz * pz;
          if (d2 <= rMaxSq && d2 >= rMinSq) {
            const pid = fn ? fn(ixBase + dx, iy, izBase + dz, Math.sqrt(d2) * s) : palId;
            if (pid > 0) this.setGrid(ixBase + dx, iy, izBase + dz, pid, overwrite);
          }
        }
      }
    }
  }

  fillEllipsoid(cx, cy, cz, rx, ry, rz, palId, overwrite = true) {
    const gcx = cx * this.invSize;
    const gcy = cy * this.invSize;
    const gcz = cz * this.invSize;
    const grx = Math.max(0.5, rx * this.invSize);
    const gry = Math.max(0.5, ry * this.invSize);
    const grz = Math.max(0.5, rz * this.invSize);
    const sx = Math.ceil(grx);
    const sy = Math.ceil(gry);
    const sz = Math.ceil(grz);
    const ixBase = Math.round(gcx);
    const iyBase = Math.round(gcy);
    const izBase = Math.round(gcz);
    const fn = typeof palId === 'function' ? palId : null;

    for (let dy = -sy; dy <= sy; dy++) {
      for (let dz = -sz; dz <= sz; dz++) {
        for (let dx = -sx; dx <= sx; dx++) {
          const nx = (ixBase + dx + 0.5 - gcx) / grx;
          const ny = (iyBase + dy + 0.5 - gcy) / gry;
          const nz = (izBase + dz + 0.5 - gcz) / grz;
          if (nx * nx + ny * ny + nz * nz <= 1.0) {
            const pid = fn ? fn(ixBase + dx, iyBase + dy, izBase + dz, ny) : palId;
            if (pid > 0) this.setGrid(ixBase + dx, iyBase + dy, izBase + dz, pid, overwrite);
          }
        }
      }
    }
  }

  // Rasterize a 3D tube or open U-flume along a CatmullRomCurve3 directly onto 0.25m voxel grid (fast ring stamp!)
  fillSlideCurve(curve, options) {
    const {
      type = 'flume',       // 'flume' | 'tube' | 'wideFlume'
      radius = 1.2,
      wallThickness = 0.3,
      steps = 200,
      palMain,
      palStripe = palMain,
      palGlass = palMain,
      windowEvery = 0,
      transparentMask = null,
      overwrite = true,
    } = options;

    const inv = this.invSize;
    const midR = radius + wallThickness * 0.45;
    const curveLen = curve.getLength();
    const actualSteps = Math.max(48, Math.ceil(curveLen / 0.21));
    const angCount = Math.max(20, Math.ceil((2 * Math.PI * midR) / 0.21));
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    const binorm = new THREE.Vector3();

    for (let i = 0; i <= actualSteps; i++) {
      const t = i / actualSteps;
      curve.getPointAt(t, pt);
      curve.getTangentAt(t, tan).normalize();

      right.set(-tan.z, 0, tan.x);
      const rLen = right.length();
      if (rLen < 1e-4) {
        right.set(1, 0, 0);
      } else {
        right.multiplyScalar(1 / rLen);
      }
      binorm.crossVectors(right, tan).normalize();

      let usePal = palMain;
      if (transparentMask && transparentMask(t)) {
        usePal = palGlass;
      } else if (windowEvery > 0 && (i % windowEvery < Math.max(2, Math.floor(windowEvery * 0.35)))) {
        usePal = palGlass;
      } else if (palStripe !== palMain && Math.floor(t * 24) % 4 === 0) {
        usePal = palStripe;
      }

      const startAng = type === 'tube' ? 0 : Math.PI * 0.88;
      const endAng = type === 'tube' ? Math.PI * 2 : Math.PI * 2.12;
      const aSteps = type === 'tube' ? angCount : Math.ceil(angCount * 0.64);

      for (let ai = 0; ai <= aSteps; ai++) {
        const ang = startAng + (ai / aSteps) * (endAng - startAng);
        const u = Math.cos(ang) * midR;
        const v = Math.sin(ang) * midR;
        const wx = pt.x + right.x * u + binorm.x * v;
        const wy = pt.y + right.y * u + binorm.y * v;
        const wz = pt.z + right.z * u + binorm.z * v;
        this.setGrid(Math.floor(wx * inv), Math.floor(wy * inv), Math.floor(wz * inv), usePal, overwrite);
      }
    }
  }

  _vertexAO(s1, s2, c) {
    if (s1 && s2) return 0;
    return 3 - (s1 + s2 + c);
  }

  /**
   * Builds AO-aware greedy meshes grouped by material group.
   * Returns a map of { [groupName]: THREE.BufferGeometry }.
   */
  buildGeometries(options = {}) {
    const { skipBottomFaces = false, computeAO = true } = options;
    const builders = {};
    const ensureBuilder = (group) => {
      if (!builders[group]) {
        builders[group] = {
          pos: [],
          norm: [],
          col: [],
          idx: [],
          vCount: 0,
        };
      }
      return builders[group];
    };

    const mask = new Int32Array(CHUNK_SIZE * CHUNK_SIZE);
    const maskGroup = new Array(CHUNK_SIZE * CHUNK_SIZE);
    const s = this.voxelSize;
    const AO_FACTORS = [0.64, 0.77, 0.89, 1.0];

    for (let c = 0; c < this.chunkList.length; c++) {
      const chunk = this.chunkList[c];
      if (chunk.max[0] < chunk.min[0]) continue;
      const baseX = chunk.cx * CHUNK_SIZE;
      const baseY = chunk.cy * CHUNK_SIZE;
      const baseZ = chunk.cz * CHUNK_SIZE;
      const cData = chunk.data;
      const isFlatLayer = chunk.min[1] === chunk.max[1];
      const hasChunkAbove = this._getChunk(chunk.cx, chunk.cy + 1, chunk.cz) !== null;

      for (let f = 0; f < 6; f++) {
        if (skipBottomFaces && f === 3) continue; // skip invisible -Y bottom faces
        const face = FACES[f];
        const { axis, dir, u: uAx, v: vAx, n } = face;
        const nx = n[0], ny = n[1], nz = n[2];
        const dMin = chunk.min[axis];
        const dMax = chunk.max[axis];
        const uMin = chunk.min[uAx];
        const uMax = chunk.max[uAx];
        const vMin = chunk.min[vAx];
        const vMax = chunk.max[vAx];

        for (let d = dMin; d <= dMax; d++) {
          mask.fill(0);
          for (let j = vMin; j <= vMax; j++) {
            for (let i = uMin; i <= uMax; i++) {
              const nIdx = j * CHUNK_SIZE + i;
              const cx0 = axis === 0 ? d : (uAx === 0 ? i : j);
              const cy0 = axis === 1 ? d : (uAx === 1 ? i : j);
              const cz0 = axis === 2 ? d : (uAx === 2 ? i : j);

              const palId = cData[(cy0 * CHUNK_SIZE + cz0) * CHUNK_SIZE + cx0];
              if (palId === 0) continue;

              const entry = palette.get(palId);
              const lnx = cx0 + nx;
              const lny = cy0 + ny;
              const lnz = cz0 + nz;

              let nbId = 0;
              if ((lnx | lny | lnz) >= 0 && lnx < CHUNK_SIZE && lny < CHUNK_SIZE && lnz < CHUNK_SIZE) {
                nbId = cData[(lny * CHUNK_SIZE + lnz) * CHUNK_SIZE + lnx];
              } else {
                nbId = this.getGrid(baseX + lnx, baseY + lny, baseZ + lnz);
              }

              if (nbId !== 0) {
                if (entry.isGlass) continue;
                const nbEntry = palette.get(nbId);
                if (!nbEntry || !nbEntry.isGlass) continue;
              }

              let ao00 = 3, ao10 = 3, ao11 = 3, ao01 = 3;
              const skipAOHere =
                !computeAO ||
                entry.isGlass ||
                entry.group === MAT_GROUPS.EMISSIVE ||
                (isFlatLayer && f === 2 && (chunk.max[1] < CHUNK_SIZE - 1 || !hasChunkAbove) && i > 0 && i < 15 && j > 0 && j < 15);

              if (!skipAOHere) {
                const duX = uAx === 0 ? 1 : 0, duY = uAx === 1 ? 1 : 0, duZ = uAx === 2 ? 1 : 0;
                const dvX = vAx === 0 ? 1 : 0, dvY = vAx === 1 ? 1 : 0, dvZ = vAx === 2 ? 1 : 0;
                const sampleAO = (du, dv) => {
                  const lx = lnx + duX * du + dvX * dv;
                  const ly = lny + duY * du + dvY * dv;
                  const lz = lnz + duZ * du + dvZ * dv;
                  if ((lx | ly | lz) >= 0 && lx < CHUNK_SIZE && ly < CHUNK_SIZE && lz < CHUNK_SIZE) {
                    const id = cData[(ly * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
                    if (id === 0) return 0;
                    const e = palette.get(id);
                    return (e && !e.isGlass) ? 1 : 0;
                  }
                  return this.isOpaqueAt(baseX + lx, baseY + ly, baseZ + lz) ? 1 : 0;
                };
                const sLm = sampleAO(-1, 0);
                const sLp = sampleAO(1, 0);
                const sBm = sampleAO(0, -1);
                const sBp = sampleAO(0, 1);
                ao00 = (sLm && sBm) ? 0 : 3 - (sLm + sBm + sampleAO(-1, -1));
                ao10 = (sLp && sBm) ? 0 : 3 - (sLp + sBm + sampleAO(1, -1));
                ao11 = (sLp && sBp) ? 0 : 3 - (sLp + sBp + sampleAO(1, 1));
                ao01 = (sLm && sBp) ? 0 : 3 - (sLm + sBp + sampleAO(-1, 1));
              }

              mask[nIdx] = (palId << 8) | ao00 | (ao10 << 2) | (ao11 << 4) | (ao01 << 6);
              maskGroup[nIdx] = entry.group;
            }
          }

          // 2D greedy merge across the occupied slice region
          for (let j = vMin; j <= vMax; j++) {
            let nIdx = j * CHUNK_SIZE + uMin;
            for (let i = uMin; i <= uMax; ) {
              const key = mask[nIdx];
              if (key === 0) {
                i++;
                nIdx++;
                continue;
              }

              const grp = maskGroup[nIdx];
              let w = 1;
              while (i + w <= uMax && mask[nIdx + w] === key) {
                w++;
              }

              let h = 1;
              outer: while (j + h <= vMax) {
                const rowStart = nIdx + h * CHUNK_SIZE;
                for (let k = 0; k < w; k++) {
                  if (mask[rowStart + k] !== key) break outer;
                }
                h++;
              }

              // Clear merged region
              for (let l = 0; l < h; l++) {
                const rowStart = nIdx + l * CHUNK_SIZE;
                for (let k = 0; k < w; k++) {
                  mask[rowStart + k] = 0;
                }
              }

              // Emit merged quad
              const palId = key >>> 8;
              const entry = palette.get(palId);
              const ao00 = key & 3;
              const ao10 = (key >> 2) & 3;
              const ao11 = (key >> 4) & 3;
              const ao01 = (key >> 6) & 3;

              const b = ensureBuilder(grp);
              const planeOffset = d + (dir > 0 ? 1 : 0);

              const baseCoord = [baseX, baseY, baseZ];
              const makeVert = (du, dv) => {
                const c3 = [baseCoord[0], baseCoord[1], baseCoord[2]];
                c3[axis] += planeOffset;
                c3[uAx] += i + du;
                c3[vAx] += j + dv;
                return [c3[0] * s, c3[1] * s, c3[2] * s];
              };

              const p00 = makeVert(0, 0);
              const p10 = makeVert(w, 0);
              const p11 = makeVert(w, h);
              const p01 = makeVert(0, h);

              // Ensure CCW winding matches normal direction
              // Cross((p10 - p00), (p01 - p00)) dot n > 0 ?
              const e1x = p10[0] - p00[0], e1y = p10[1] - p00[1], e1z = p10[2] - p00[2];
              const e2x = p01[0] - p00[0], e2y = p01[1] - p00[1], e2z = p01[2] - p00[2];
              const cx = e1y * e2z - e1z * e2y;
              const cy = e1z * e2x - e1x * e2z;
              const cz = e1x * e2y - e1y * e2x;
              const flipWinding = (cx * n[0] + cy * n[1] + cz * n[2]) < 0;

              const vc = b.vCount;
              const aos = [ao00, ao10, ao11, ao01];
              const pts = [p00, p10, p11, p01];
              for (let vi = 0; vi < 4; vi++) {
                const pt = pts[vi];
                const aoMul = AO_FACTORS[aos[vi]];
                b.pos.push(pt[0], pt[1], pt[2]);
                b.norm.push(n[0], n[1], n[2]);
                b.col.push(entry.r * aoMul, entry.g * aoMul, entry.b * aoMul);
              }

              // Anisotropy-free AO triangulation
              const flipDiag = (ao00 + ao11) < (ao10 + ao01);
              if (!flipWinding) {
                if (!flipDiag) {
                  b.idx.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
                } else {
                  b.idx.push(vc + 1, vc + 2, vc + 3, vc + 1, vc + 3, vc);
                }
              } else {
                if (!flipDiag) {
                  b.idx.push(vc, vc + 2, vc + 1, vc, vc + 3, vc + 2);
                } else {
                  b.idx.push(vc + 1, vc + 3, vc + 2, vc + 1, vc, vc + 3);
                }
              }
              b.vCount += 4;

              i += w;
              nIdx += w;
            }
          }
        }
      }
    }

    const result = {};
    for (const [group, b] of Object.entries(builders)) {
      if (b.vCount === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();
      result[group] = geo;
    }
    return result;
  }
}
