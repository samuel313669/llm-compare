// Unified 1.0-unit Voxel Geometry Engine
// Two complementary builders sharing the exact 1.0 integer voxel grid:
//  1) VoxelBoxBuilder: integer-aligned architectural boxes, stepped hulls, rings, arches
//     with automatic coarse-grid contact AO and opaque/translucent separation.
//  2) SparseVoxelGrid: true 3D per-voxel volume with per-piece greedy meshing,
//     exact 4-corner vertex voxel AO (with diagonal flip), and internal fracture-face tagging.
//
// Vertex layout (14 floats = 56 bytes):
//   [0..2]   aPos     (vec3: exact local voxel coordinates)
//   [3..5]   aNormal  (vec3: face normal)
//   [6..9]   aColor   (vec4: linear/sRGB rgb + baked geometric AO in .a)
//   [10..13] aMat     (vec4: roughness, metallic, emissive, specialFlag)

import { MAT, MAT_LIST } from './palette.js';

export const VERTEX_FLOATS = 14;

// Verified right-handed CCW face definitions for a box [x0,y0,z0]..[x1,y1,z1]
// Each face: normal [nx,ny,nz], 4 corners in CCW order looking against normal
function pushQuad(arr, idxArr, baseVert, p0, p1, p2, p3, n, mat, ao0, ao1, ao2, ao3) {
  const r = mat.rgb[0], g = mat.rgb[1], b = mat.rgb[2];
  const ro = mat.rough, me = mat.metal, em = mat.emissive, fl = mat.flag;
  const nx = n[0], ny = n[1], nz = n[2];

  const corners = [p0, p1, p2, p3];
  const aos = [ao0, ao1, ao2, ao3];
  for (let i = 0; i < 4; i++) {
    const p = corners[i];
    arr.push(p[0], p[1], p[2], nx, ny, nz, r, g, b, aos[i], ro, me, em, fl);
  }
  // AO-aware quad diagonal flip to eliminate interpolation anisotropy
  if (ao0 + ao2 >= ao1 + ao3) {
    idxArr.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
  } else {
    idxArr.push(baseVert + 1, baseVert + 2, baseVert + 3, baseVert + 1, baseVert + 3, baseVert);
  }
}

export class VoxelBoxBuilder {
  constructor(options = {}) {
    this.boxes = [];
    this.cellSize = options.cellSize || 24;
    this.computeContactAO = options.computeContactAO !== false;
  }

  // Add an integer-aligned voxel box [x0..x1) x [y0..y1) x [z0..z1)
  // faceMask bits: 1:+X, 2:-X, 4:+Y, 8:-Y, 16:+Z, 32:-Z (default 63 = all)
  box(x0, y0, z0, x1, y1, z1, mat = MAT.ARMOR_MAIN, aoBias = 1.0, faceMask = 63) {
    let ax0 = Math.round(Math.min(x0, x1));
    let ay0 = Math.round(Math.min(y0, y1));
    let az0 = Math.round(Math.min(z0, z1));
    let ax1 = Math.round(Math.max(x0, x1));
    let ay1 = Math.round(Math.max(y0, y1));
    let az1 = Math.round(Math.max(z0, z1));
    if (ax1 <= ax0) ax1 = ax0 + 1;
    if (ay1 <= ay0) ay1 = ay0 + 1;
    if (az1 <= az0) az1 = az0 + 1;
    this.boxes.push({ x0: ax0, y0: ay0, z0: az0, x1: ax1, y1: ay1, z1: az1, mat, aoBias, faceMask });
    return this;
  }

  // Add a box mirrored symmetrically across X = 0
  boxSymX(x0, y0, z0, x1, y1, z1, mat = MAT.ARMOR_MAIN, aoBias = 1.0, faceMask = 63) {
    this.box(x0, y0, z0, x1, y1, z1, mat, aoBias, faceMask);
    const mx0 = -Math.round(Math.max(x0, x1));
    const mx1 = -Math.round(Math.min(x0, x1));
    // Avoid duplicating exact center box
    if (!(mx0 === Math.round(Math.min(x0, x1)) && mx1 === Math.round(Math.max(x0, x1)))) {
      // Swap +X (bit 0) and -X (bit 1) in faceMask when mirroring across X
      const swappedMask = (faceMask & ~3) | ((faceMask & 1) << 1) | ((faceMask & 2) >> 1);
      this.box(mx0, y0, z0, mx1, y1, z1, mat, aoBias, swappedMask);
    }
    return this;
  }

  // Add a box mirrored symmetrically across X = 0 and Y = 0
  boxSymXY(x0, y0, z0, x1, y1, z1, mat = MAT.ARMOR_MAIN, aoBias = 1.0) {
    this.boxSymX(x0, y0, z0, x1, y1, z1, mat, aoBias);
    const my0 = -Math.round(Math.max(y0, y1));
    const my1 = -Math.round(Math.min(y0, y1));
    if (!(my0 === Math.round(Math.min(y0, y1)) && my1 === Math.round(Math.max(y0, y1)))) {
      this.boxSymX(x0, my0, z0, x1, my1, z1, mat, aoBias);
    }
    return this;
  }

  // Terraced stepped-voxel hull slab tapering linearly along Z from [z0..z1]
  // Always emits integer-grid voxel slices of step length `stepZ`
  steppedTaperZ(z0, z1, stepZ, profileFn, mat = MAT.ARMOR_MAIN, symX = false, aoBias = 1.0) {
    const start = Math.round(Math.min(z0, z1));
    const end = Math.round(Math.max(z0, z1));
    const dz = Math.max(1, Math.round(stepZ));
    for (let z = start; z < end; z += dz) {
      const zn = Math.min(end, z + dz);
      const u = ((z + zn) * 0.5 - start) / Math.max(1, end - start);
      const p = profileFn(u, z, zn);
      if (!p) continue;
      const m = p.mat || mat;
      if (symX) {
        this.boxSymX(p.x0, p.y0, z, p.x1, p.y1, zn, m, p.aoBias ?? aoBias);
      } else {
        this.box(p.x0, p.y0, z, p.x1, p.y1, zn, m, p.aoBias ?? aoBias);
      }
    }
    return this;
  }

  // Stepped integer-voxel circular / octagonal ring or tube aligned on axis 'x' | 'y' | 'z'
  steppedRing(cx, cy, cz, axis, rInner, rOuter, depthStart, depthEnd, mat = MAT.ARMOR_MAIN, options = {}) {
    const step = Math.max(1, Math.round(options.step || 2));
    const angleStart = options.angleStart ?? 0;
    const angleEnd = options.angleEnd ?? Math.PI * 2;
    const radialSteps = options.radialSteps || Math.max(16, Math.round((rOuter * 2 * Math.PI) / Math.max(2, step * 1.5)));
    const aoBias = options.aoBias ?? 0.94;
    const seen = new Set();

    const rMid = (rInner + rOuter) * 0.5;
    const halfThick = Math.max(1, Math.round((rOuter - rInner) * 0.5));
    const d0 = Math.round(Math.min(depthStart, depthEnd));
    const d1 = Math.round(Math.max(depthStart, depthEnd));

    for (let i = 0; i < radialSteps; i++) {
      const a = angleStart + ((i + 0.5) / radialSteps) * (angleEnd - angleStart);
      const u = Math.round(Math.cos(a) * rMid / step) * step;
      const v = Math.round(Math.sin(a) * rMid / step) * step;
      const key = `${u},${v}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const s = Math.max(step, halfThick);
      if (axis === 'z') {
        this.box(cx + u - s, cy + v - s, cz + d0, cx + u + s, cy + v + s, cz + d1, mat, aoBias);
      } else if (axis === 'y') {
        this.box(cx + u - s, cy + d0, cz + v - s, cx + u + s, cy + d1, cz + v + s, mat, aoBias);
      } else {
        this.box(cx + d0, cy + u - s, cz + v - s, cx + d1, cy + u + s, cz + v + s, mat, aoBias);
      }
    }
    return this;
  }

  // Stepped chamfered structural arch spanning X in [-halfW..+halfW], Y in [yBase..yTop], Z in [z0..z1]
  steppedArch(halfW, yBase, yTop, z0, z1, thick, chamfer, mat = MAT.FRAME_RIB, trimMat = null) {
    const hw = Math.round(halfW);
    const yb = Math.round(yBase);
    const yt = Math.round(yTop);
    const th = Math.max(2, Math.round(thick));
    const ch = Math.max(0, Math.round(chamfer));
    // Vertical pillars
    this.boxSymX(hw - th, yb, z0, hw, yt - ch, z1, mat, 0.88);
    // Horizontal crown
    this.box(-(hw - ch), yt - th, z0, hw - ch, yt, z1, mat, 0.90);
    // Stepped 45-deg voxel shoulder bevels
    const steps = Math.max(2, Math.round(ch / Math.max(2, Math.round(th * 0.6))));
    for (let i = 0; i < steps; i++) {
      const f0 = i / steps;
      const f1 = (i + 1) / steps;
      const sx1 = Math.round(hw - ch * f0);
      const sx0 = Math.round(hw - ch * f1 - th);
      const sy0 = Math.round(yt - ch + ch * f0 - th * 0.5);
      const sy1 = Math.round(yt - ch + ch * f1 + th * 0.5);
      this.boxSymX(sx0, sy0, z0, sx1, sy1, z1, mat, 0.86);
    }
    if (trimMat) {
      this.boxSymX(hw - th - 1, yb + 4, z0 + 1, hw - th + 1, yt - ch - 2, z1 - 1, trimMat, 0.96);
      this.box(-(hw - ch - 2), yt - th - 1, z0 + 1, hw - ch - 2, yt - th + 1, z1 - 1, trimMat, 0.96);
    }
    return this;
  }

  // Build final indexed GPU-ready geometry separated into opaque & translucent buffers
  build() {
    const boxes = this.boxes;
    const n = boxes.length;

    // Optional spatial hash for fast contact Ambient Occlusion on corners
    let cellMap = null;
    const cs = this.cellSize;
    if (this.computeContactAO && n > 1) {
      cellMap = new Map();
      for (let i = 0; i < n; i++) {
        const b = boxes[i];
        if (b.mat.flag === 5 || b.mat.emissive > 0.5) continue; // translucent/emissive don't shadow
        const cx0 = Math.floor((b.x0 - 2) / cs);
        const cy0 = Math.floor((b.y0 - 2) / cs);
        const cz0 = Math.floor((b.z0 - 2) / cs);
        const cx1 = Math.floor((b.x1 + 2) / cs);
        const cy1 = Math.floor((b.y1 + 2) / cs);
        const cz1 = Math.floor((b.z1 + 2) / cs);
        // Cap huge bounding boxes to avoid bloating every cell (skip > 64 cells)
        const cellCount = (cx1 - cx0 + 1) * (cy1 - cy0 + 1) * (cz1 - cz0 + 1);
        if (cellCount > 96) continue;
        for (let cx = cx0; cx <= cx1; cx++) {
          for (let cy = cy0; cy <= cy1; cy++) {
            for (let cz = cz0; cz <= cz1; cz++) {
              const k = `${cx},${cy},${cz}`;
              let bucket = cellMap.get(k);
              if (!bucket) {
                bucket = [];
                cellMap.set(k, bucket);
              }
              if (bucket.length < 28) bucket.push(i);
            }
          }
        }
      }
    }

    const sampleAO = (px, py, pz, nx, ny, nz, selfIdx, aoBias) => {
      if (!cellMap) return aoBias;
      // Offset sample slightly outward along face normal to check for overhanging occluders
      const sx = px + nx * 1.4;
      const sy = py + ny * 1.4;
      const sz = pz + nz * 1.4;
      const cx = Math.floor(sx / cs);
      const cy = Math.floor(sy / cs);
      const cz = Math.floor(sz / cs);
      const bucket = cellMap.get(`${cx},${cy},${cz}`);
      if (!bucket) return aoBias;

      let occ = 0;
      const pad = 2.6;
      for (let j = 0; j < bucket.length; j++) {
        const bi = bucket[j];
        if (bi === selfIdx) continue;
        const o = boxes[bi];
        if (
          sx >= o.x0 - pad && sx <= o.x1 + pad &&
          sy >= o.y0 - pad && sy <= o.y1 + pad &&
          sz >= o.z0 - pad && sz <= o.z1 + pad
        ) {
          occ += 0.14;
          if (occ >= 0.48) {
            occ = 0.48;
            break;
          }
        }
      }
      return Math.max(0.32, aoBias * (1.0 - occ));
    };

    const opV = [];
    const opI = [];
    const trV = [];
    const trI = [];
    let opVertCount = 0;
    let trVertCount = 0;

    for (let i = 0; i < n; i++) {
      const b = boxes[i];
      const { x0, y0, z0, x1, y1, z1, mat, aoBias, faceMask } = b;
      const isTrans = mat.flag === 5;
      const vArr = isTrans ? trV : opV;
      const iArr = isTrans ? trI : opI;
      let vCount = isTrans ? trVertCount : opVertCount;
      const useAO = !isTrans && mat.emissive <= 0.1;

      const emit = (p0, p1, p2, p3, normal) => {
        let a0 = aoBias, a1 = aoBias, a2 = aoBias, a3 = aoBias;
        if (useAO) {
          // Slight directional ambient bias: bottom faces naturally slightly deeper
          const dirBias = normal[1] < -0.5 ? 0.88 : normal[1] > 0.5 ? 1.0 : 0.95;
          const base = aoBias * dirBias;
          a0 = sampleAO(p0[0], p0[1], p0[2], normal[0], normal[1], normal[2], i, base);
          a1 = sampleAO(p1[0], p1[1], p1[2], normal[0], normal[1], normal[2], i, base);
          a2 = sampleAO(p2[0], p2[1], p2[2], normal[0], normal[1], normal[2], i, base);
          a3 = sampleAO(p3[0], p3[1], p3[2], normal[0], normal[1], normal[2], i, base);
        }
        pushQuad(vArr, iArr, vCount, p0, p1, p2, p3, normal, mat, a0, a1, a2, a3);
        vCount += 4;
      };

      // +X
      if (faceMask & 1) {
        emit([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
      }
      // -X
      if (faceMask & 2) {
        emit([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0]);
      }
      // +Y
      if (faceMask & 4) {
        emit([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
      }
      // -Y
      if (faceMask & 8) {
        emit([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
      }
      // +Z
      if (faceMask & 16) {
        emit([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      }
      // -Z
      if (faceMask & 32) {
        emit([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
      }

      if (isTrans) trVertCount = vCount;
      else opVertCount = vCount;
    }

    return {
      opaque: opV.length ? { vertices: new Float32Array(opV), indices: new Uint32Array(opI) } : null,
      translucent: trV.length ? { vertices: new Float32Array(trV), indices: new Uint32Array(trI) } : null,
    };
  }
}

// ============================================================================
// Bounded True 3D Voxel Grid with Greedy Meshing, Exact 4-Neighbor Voxel AO,
// and Multi-Piece Fracture Cleavage Meshing (for Asteroids, Shuttles, Turrets, Missiles)
// ============================================================================
export class SparseVoxelGrid {
  constructor(sx, sy, sz, ox = 0, oy = 0, oz = 0) {
    this.sx = sx;
    this.sy = sy;
    this.sz = sz;
    // Origin offset so local (x, y, z) = (ix + ox, iy + oy, iz + oz)
    this.ox = Math.round(ox);
    this.oy = Math.round(oy);
    this.oz = Math.round(oz);
    const total = sx * sy * sz;
    this.mat = new Uint8Array(total);
    this.piece = new Uint8Array(total); // 0..255 fracture piece ID
  }

  idx(ix, iy, iz) {
    return ix + this.sx * (iy + this.sy * iz);
  }

  inBounds(ix, iy, iz) {
    return ix >= 0 && ix < this.sx && iy >= 0 && iy < this.sy && iz >= 0 && iz < this.sz;
  }

  set(ix, iy, iz, matId, pieceId = 0) {
    if (!this.inBounds(ix, iy, iz)) return;
    const k = this.idx(ix, iy, iz);
    this.mat[k] = matId;
    this.piece[k] = pieceId;
  }

  setWorld(wx, wy, wz, matId, pieceId = 0) {
    this.set(Math.round(wx) - this.ox, Math.round(wy) - this.oy, Math.round(wz) - this.oz, matId, pieceId);
  }

  fillBox(x0, y0, z0, x1, y1, z1, matId, pieceId = 0) {
    const ix0 = Math.max(0, Math.round(Math.min(x0, x1)) - this.ox);
    const iy0 = Math.max(0, Math.round(Math.min(y0, y1)) - this.oy);
    const iz0 = Math.max(0, Math.round(Math.min(z0, z1)) - this.oz);
    const ix1 = Math.min(this.sx, Math.round(Math.max(x0, x1)) - this.ox);
    const iy1 = Math.min(this.sy, Math.round(Math.max(y0, y1)) - this.oy);
    const iz1 = Math.min(this.sz, Math.round(Math.max(z0, z1)) - this.oz);
    for (let z = iz0; z < iz1; z++) {
      for (let y = iy0; y < iy1; y++) {
        let k = this.idx(ix0, y, z);
        for (let x = ix0; x < ix1; x++, k++) {
          this.mat[k] = matId;
          this.piece[k] = pieceId;
        }
      }
    }
  }

  fillBoxSymX(x0, y0, z0, x1, y1, z1, matId, pieceId = 0) {
    this.fillBox(x0, y0, z0, x1, y1, z1, matId, pieceId);
    this.fillBox(-x1, y0, z0, -x0, y1, z1, matId, pieceId);
  }

  isSolid(ix, iy, iz) {
    if (!this.inBounds(ix, iy, iz)) return false;
    const m = this.mat[this.idx(ix, iy, iz)];
    return m !== 0 && MAT_LIST[m].flag !== 5;
  }

  getMat(ix, iy, iz) {
    if (!this.inBounds(ix, iy, iz)) return 0;
    return this.mat[this.idx(ix, iy, iz)];
  }

  getPiece(ix, iy, iz) {
    if (!this.inBounds(ix, iy, iz)) return 255;
    return this.piece[this.idx(ix, iy, iz)];
  }

  // Exact 4-level Minecraft/MagicaVoxel vertex AO
  _vertexAO(side1, side2, corner) {
    if (side1 && side2) return 0.42;
    const occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
    return occ === 0 ? 1.0 : occ === 1 ? 0.80 : occ === 2 ? 0.60 : 0.42;
  }

  // Greedy mesh for either the whole grid (targetPiece = -1) or one fracture piece (targetPiece >= 0)
  // If fractureMatId > 0, internal cleavage faces bordering a different piece use fractureMatId!
  // Optional tight bounds [minX, minY, minZ, maxX, maxY, maxZ] makes per-piece meshing 50x+ faster!
  buildMesh(targetPiece = -1, fractureMatId = 0, centerOffset = [0, 0, 0], bounds = null) {
    const { sx, sy, sz, ox, oy, oz, mat, piece } = this;
    const minB = bounds ? [bounds[0], bounds[1], bounds[2]] : [0, 0, 0];
    const maxB = bounds ? [bounds[3] + 1, bounds[4] + 1, bounds[5] + 1] : [sx, sy, sz];

    const opV = [];
    const opI = [];
    const trV = [];
    const trI = [];
    let opVertCount = 0;
    let trVertCount = 0;

    // For each of the 3 axes (0=X, 1=Y, 2=Z) and 2 face directions (+1, -1)
    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3;
      const v = (d + 2) % 3;
      const u0 = minB[u], u1 = maxB[u], du = u1 - u0;
      const v0 = minB[v], v1 = maxB[v], dv = v1 - v0;
      const d0 = minB[d], d1 = maxB[d];
      if (du <= 0 || dv <= 0 || d1 <= d0) continue;

      // Mask encodes packed (matId << 8) | (ao0<<6 | ao1<<4 | ao2<<2 | ao3)
      const mask = new Int32Array(du * dv);
      const aoLevel = [0.42, 0.60, 0.80, 1.0];
      const aoCode = (s1, s2, c) => {
        if (s1 && s2) return 0;
        return 3 - ((s1 ? 1 : 0) + (s2 ? 1 : 0) + (c ? 1 : 0));
      };

      for (const dir of [1, -1]) {
        const normal = [0, 0, 0];
        normal[d] = dir;

        for (let slice = d0; slice < d1; slice++) {
          mask.fill(0);
          const pos = [0, 0, 0];
          pos[d] = slice;

          // Populate 2D slice mask strictly within piece bounds
          let any = false;
          for (let j = 0; j < dv; j++) {
            pos[v] = v0 + j;
            for (let i = 0; i < du; i++) {
              pos[u] = u0 + i;
              const k = this.idx(pos[0], pos[1], pos[2]);
              const m = mat[k];
              if (m === 0) continue;
              if (targetPiece >= 0 && piece[k] !== targetPiece) continue;

              const nx = pos[0] + normal[0];
              const ny = pos[1] + normal[1];
              const nz = pos[2] + normal[2];
              const nbMat = this.getMat(nx, ny, nz);
              const nbPiece = this.getPiece(nx, ny, nz);

              let emitMat = 0;
              if (targetPiece < 0) {
                // Single unified model: emit if neighbor is empty or translucent while self is opaque
                if (nbMat === 0 || (MAT_LIST[nbMat].flag === 5 && MAT_LIST[m].flag !== 5)) {
                  emitMat = m;
                }
              } else {
                // Multi-piece fracture model
                if (nbMat === 0) {
                  emitMat = m; // original exterior face
                } else if (nbPiece !== targetPiece) {
                  emitMat = fractureMatId > 0 ? fractureMatId : m; // internal fracture cleavage face!
                }
              }

              if (emitMat === 0) continue;

              // Compute exact 4-corner voxel AO in plane (u, v) at slice + dir
              const pN = [nx, ny, nz];
              const solidAt = (duOff, dvOff) => {
                const qx = pN[0] + (u === 0 ? duOff : 0) + (v === 0 ? dvOff : 0);
                const qy = pN[1] + (u === 1 ? duOff : 0) + (v === 1 ? dvOff : 0);
                const qz = pN[2] + (u === 2 ? duOff : 0) + (v === 2 ? dvOff : 0);
                if (targetPiece >= 0 && emitMat === fractureMatId) {
                  // On internal fracture planes, test occlusion only against own piece
                  if (!this.inBounds(qx, qy, qz)) return false;
                  const idxQ = this.idx(qx, qy, qz);
                  return mat[idxQ] !== 0 && piece[idxQ] === targetPiece;
                }
                return this.isSolid(qx, qy, qz);
              };

              const sUm = solidAt(-1, 0), sUp = solidAt(1, 0);
              const sVm = solidAt(0, -1), sVp = solidAt(0, 1);
              const c00 = solidAt(-1, -1), c10 = solidAt(1, -1);
              const c11 = solidAt(1, 1),   c01 = solidAt(-1, 1);

              const a00 = aoCode(sUm, sVm, c00);
              const a10 = aoCode(sUp, sVm, c10);
              const a11 = aoCode(sUp, sVp, c11);
              const a01 = aoCode(sUm, sVp, c01);

              mask[i + j * du] = (emitMat << 8) | (a00 << 6) | (a10 << 4) | (a11 << 2) | a01;
              any = true;
            }
          }

          if (!any) continue;

          // 2D Greedy Meshing over mask
          for (let j = 0; j < dv; j++) {
            for (let i = 0; i < du; ) {
              const val = mask[i + j * du];
              if (val === 0) {
                i++;
                continue;
              }
              let w = 1;
              while (i + w < du && mask[i + w + j * du] === val) w++;

              let h = 1;
              outer: while (j + h < dv) {
                for (let k = 0; k < w; k++) {
                  if (mask[i + k + (j + h) * du] !== val) break outer;
                }
                h++;
              }

              // Clear merged region
              for (let l = 0; l < h; l++) {
                for (let k = 0; k < w; k++) {
                  mask[i + k + (j + l) * du] = 0;
                }
              }

              const emitMatId = val >> 8;
              const matObj = MAT_LIST[emitMatId];
              const a00 = aoLevel[(val >> 6) & 3];
              const a10 = aoLevel[(val >> 4) & 3];
              const a11 = aoLevel[(val >> 2) & 3];
              const a01 = aoLevel[val & 3];

              const dCoord = slice + (dir > 0 ? 1 : 0);
              const makePt = (uVal, vVal) => {
                const pt = [0, 0, 0];
                pt[d] = dCoord;
                pt[u] = uVal;
                pt[v] = vVal;
                return [
                  pt[0] + ox - centerOffset[0],
                  pt[1] + oy - centerOffset[1],
                  pt[2] + oz - centerOffset[2],
                ];
              };

              const c00 = makePt(u0 + i, v0 + j);
              const c10 = makePt(u0 + i + w, v0 + j);
              const c11 = makePt(u0 + i + w, v0 + j + h);
              const c01 = makePt(u0 + i, v0 + j + h);

              // Cyclic axes (d, u, v): (e_u x e_v) = +e_d!
              // So for dir === +1, CCW order is c00 -> c10 -> c11 -> c01.
              // For dir === -1, CCW order is c00 -> c01 -> c11 -> c10.
              const isTrans = matObj.flag === 5;
              const vArr = isTrans ? trV : opV;
              const iArr = isTrans ? trI : opI;
              const vc = isTrans ? trVertCount : opVertCount;

              if (dir > 0) {
                pushQuad(vArr, iArr, vc, c00, c10, c11, c01, normal, matObj, a00, a10, a11, a01);
              } else {
                pushQuad(vArr, iArr, vc, c00, c01, c11, c10, normal, matObj, a00, a01, a11, a10);
              }

              if (isTrans) trVertCount += 4;
              else opVertCount += 4;

              i += w;
            }
          }
        }
      }
    }

    return {
      opaque: opV.length ? { vertices: new Float32Array(opV), indices: new Uint32Array(opI) } : null,
      translucent: trV.length ? { vertices: new Float32Array(trV), indices: new Uint32Array(trI) } : null,
    };
  }
}

// Merge multiple { opaque, translucent } geometry outputs into one combined mesh
export function mergeMeshes(list) {
  const mergePart = (parts) => {
    const valid = parts.filter(Boolean);
    if (!valid.length) return null;
    let totalV = 0;
    let totalI = 0;
    for (const p of valid) {
      totalV += p.vertices.length;
      totalI += p.indices.length;
    }
    const vertices = new Float32Array(totalV);
    const indices = new Uint32Array(totalI);
    let vOff = 0;
    let iOff = 0;
    let vertBase = 0;
    for (const p of valid) {
      vertices.set(p.vertices, vOff);
      for (let k = 0; k < p.indices.length; k++) {
        indices[iOff + k] = p.indices[k] + vertBase;
      }
      vOff += p.vertices.length;
      iOff += p.indices.length;
      vertBase += p.vertices.length / VERTEX_FLOATS;
    }
    return { vertices, indices };
  };

  return {
    opaque: mergePart(list.map((m) => m?.opaque)),
    translucent: mergePart(list.map((m) => m?.translucent)),
  };
}
