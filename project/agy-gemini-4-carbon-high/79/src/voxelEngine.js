import * as THREE from './vendor/three.module.min.js';
import { MAT } from './materials.js';

const _tmpColor = new THREE.Color();

export function snap025(v) {
  return Math.round(v * 4) * 0.25;
}

export function snap0125(v) {
  return Math.round(v * 8) * 0.125;
}

/**
 * Direct snapped Voxel Slab / Primitive Batch Builder.
 * Every emitted box is snapped strictly to 0.25m (or 0.125m when micro=true).
 */
export class VoxelBatchBuilder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.mat = [];
    this.ao = [];
    this.idx = [];
    this.vertCount = 0;
  }

  emitQuad(
    x0, y0, z0,
    x1, y1, z1,
    x2, y2, z2,
    x3, y3, z3,
    nx, ny, nz,
    r, g, b,
    matId,
    ao0 = 1, ao1 = 1, ao2 = 1, ao3 = 1
  ) {
    const base = this.vertCount;
    this.pos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3);
    this.nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.col.push(r, g, b, r, g, b, r, g, b, r, g, b);
    this.mat.push(matId, matId, matId, matId);
    this.ao.push(ao0, ao1, ao2, ao3);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    this.vertCount += 4;
  }

  /**
   * Add an axis-aligned grid-snapped voxel slab [x0..x1, y0..y1, z0..z1].
   * faceMask bits: 1=+X, 2=-X, 4=+Y, 8=-Y, 16=+Z, 32=-Z (default 63 = all 6 faces; 55 = skip -Y).
   */
  boxMinMax(rawX0, rawY0, rawZ0, rawX1, rawY1, rawZ1, hexColor, matId = MAT.PAINT, {
    micro = false,
    faceMask = 63,
    baseAO = 0.72,
  } = {}) {
    const snap = micro ? snap0125 : snap025;
    const step = micro ? 0.125 : 0.25;
    let x0 = snap(Math.min(rawX0, rawX1));
    let x1 = snap(Math.max(rawX0, rawX1));
    let y0 = snap(Math.min(rawY0, rawY1));
    let y1 = snap(Math.max(rawY0, rawY1));
    let z0 = snap(Math.min(rawZ0, rawZ1));
    let z1 = snap(Math.max(rawZ0, rawZ1));
    if (x1 - x0 < step * 0.5) x1 = x0 + step;
    if (y1 - y0 < step * 0.5) y1 = y0 + step;
    if (z1 - z0 < step * 0.5) z1 = z0 + step;

    const finalMat = (micro && matId === MAT.PAINT) ? MAT.MICRO : matId;
    _tmpColor.setHex(hexColor);
    const r = _tmpColor.r;
    const g = _tmpColor.g;
    const b = _tmpColor.b;
    const bAO = baseAO;

    // +X
    if (faceMask & 1) {
      this.emitQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, r, g, b, finalMat, bAO, bAO, 1, 1);
    }
    // -X
    if (faceMask & 2) {
      this.emitQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, r, g, b, finalMat, bAO, bAO, 1, 1);
    }
    // +Y
    if (faceMask & 4) {
      this.emitQuad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, r, g, b, finalMat, 1, 1, 1, 1);
    }
    // -Y
    if (faceMask & 8) {
      this.emitQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, r, g, b, finalMat, 0.75, 0.75, 0.75, 0.75);
    }
    // +Z
    if (faceMask & 16) {
      this.emitQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, r, g, b, finalMat, bAO, bAO, 1, 1);
    }
    // -Z
    if (faceMask & 32) {
      this.emitQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, r, g, b, finalMat, bAO, bAO, 1, 1);
    }
  }

  /**
   * Centered horizontal box [cx ± wx/2, y0 .. y0+wy, cz ± wz/2].
   */
  box(cx, y0, cz, wx, wy, wz, hexColor, matId = MAT.PAINT, opts = {}) {
    this.boxMinMax(
      cx - wx * 0.5,
      y0,
      cz - wz * 0.5,
      cx + wx * 0.5,
      y0 + wy,
      cz + wz * 0.5,
      hexColor,
      matId,
      opts
    );
  }

  /**
   * Stair-stepped circular voxel disc or cylinder aligned to 0.25m (or 0.125m) grid!
   */
  steppedCylinder(cx, y0, cz, radius, height, hexColor, matId = MAT.PAINT, {
    micro = false,
    innerRadius = 0,
    skipBottom = false,
  } = {}) {
    const step = micro ? 0.125 : 0.25;
    const snap = micro ? snap0125 : snap025;
    const zMin = snap(cz - radius);
    const zMax = snap(cz + radius);
    const mask = skipBottom ? 55 : 63;

    for (let z = zMin; z < zMax - 1e-5; z += step) {
      const dz = (z + step * 0.5) - cz;
      const rem2 = radius * radius - dz * dz;
      if (rem2 <= 0) continue;
      const halfX = Math.floor(Math.sqrt(rem2) / step) * step;
      if (halfX < step * 0.5) continue;

      if (innerRadius > 0) {
        const inRem2 = innerRadius * innerRadius - dz * dz;
        if (inRem2 > 0) {
          const inHalfX = Math.floor(Math.sqrt(inRem2) / step) * step;
          if (halfX > inHalfX + step * 0.4) {
            this.boxMinMax(cx - halfX, y0, z, cx - inHalfX, y0 + height, z + step, hexColor, matId, { micro, faceMask: mask });
            this.boxMinMax(cx + inHalfX, y0, z, cx + halfX, y0 + height, z + step, hexColor, matId, { micro, faceMask: mask });
          }
          continue;
        }
      }
      this.boxMinMax(cx - halfX, y0, z, cx + halfX, y0 + height, z + step, hexColor, matId, { micro, faceMask: mask });
    }
  }

  /**
   * Stair-stepped hemispherical / conical voxel dome or umbrella canopy.
   */
  steppedDome(cx, y0, cz, radius, height, hexColor, matId = MAT.PAINT, {
    micro = false,
    stripeColor = null,
  } = {}) {
    const step = micro ? 0.125 : 0.25;
    const layers = Math.max(1, Math.round(height / step));
    for (let i = 0; i < layers; i++) {
      const frac = (i + 0.35) / layers;
      const r = radius * Math.sqrt(Math.max(0.04, 1.0 - frac * frac));
      if (r < step * 0.5) continue;
      if (stripeColor !== null) {
        // Alternating pie/sector voxel blocks around umbrella canopy
        const snap = micro ? snap0125 : snap025;
        const blockStep = step * 2;
        const zMin = snap(cz - r);
        const zMax = snap(cz + r);
        const mask = i > 0 ? 55 : 63;
        for (let z = zMin; z < zMax - 1e-5; z += blockStep) {
          const dz = (z + step) - cz;
          const rem2 = r * r - dz * dz;
          if (rem2 <= 0) continue;
          const halfX = Math.max(step, Math.floor(Math.sqrt(rem2) / step) * step);
          for (let x = snap(cx - halfX); x < snap(cx + halfX) - 1e-5; x += blockStep * 2) {
            const dx = (x + blockStep) - cx;
            const ang = Math.atan2(dz, dx);
            const sector = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) & 1;
            const col = sector === 0 ? hexColor : stripeColor;
            const xEnd = Math.min(snap(cx + halfX), x + blockStep * 2);
            const zEnd = Math.min(zMax, z + blockStep);
            if (xEnd > x + 1e-4 && zEnd > z + 1e-4) {
              this.boxMinMax(x, y0 + i * step, z, xEnd, y0 + (i + 1) * step, zEnd, col, matId, { micro, faceMask: mask });
            }
          }
        }
      } else {
        this.steppedCylinder(cx, y0 + i * step, cz, r, step, hexColor, matId, { micro, skipBottom: i > 0 });
      }
    }
  }

  /**
   * 3D stepped voxel beam between two 3D points (for tower diagonal struts, palm trunks, handrails, etc.).
   */
  beam3D(x0, y0, z0, x1, y1, z1, thickness, hexColor, matId = MAT.PAINT, { micro = false } = {}) {
    const step = micro ? 0.125 : 0.25;
    const dist = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const nSteps = Math.max(1, Math.ceil(dist / (step * 0.9)));
    const half = Math.max(step * 0.5, thickness * 0.5);
    let prevKey = '';
    const snap = micro ? snap0125 : snap025;
    for (let i = 0; i <= nSteps; i++) {
      const t = i / nSteps;
      const px = snap(x0 + (x1 - x0) * t);
      const py = snap(y0 + (y1 - y0) * t);
      const pz = snap(z0 + (z1 - z0) * t);
      const key = `${px}_${py}_${pz}`;
      if (key === prevKey) continue;
      prevKey = key;
      this.boxMinMax(px - half, py - half, pz - half, px + half, py + half, pz + half, hexColor, matId, { micro });
    }
  }

  /**
   * Stair-stepped voxel staircase from (x0, y0, z0) to (x1, y1, z1) with human-scale 0.25m steps & 0.125m handrails.
   */
  staircase(x0, y0, z0, x1, y1, z1, width, stepColor, railColor, matId = MAT.TILE) {
    const dy = y1 - y0;
    const nSteps = Math.max(2, Math.round(Math.abs(dy) / 0.25));
    const dx = x1 - x0;
    const dz = z1 - z0;
    const horizLen = Math.hypot(dx, dz) || 0.25;
    const px = -dz / horizLen;
    const pz = dx / horizLen;

    for (let i = 0; i < nSteps; i++) {
      const t0 = i / nSteps;
      const t1 = (i + 1) / nSteps;
      const sx = x0 + dx * (t0 + t1) * 0.5;
      const sz = z0 + dz * (t0 + t1) * 0.5;
      const sy = y0 + dy * t1;
      const segLen = Math.max(0.5, horizLen / nSteps + 0.25);
      const wx = Math.abs(px) * width + Math.abs(dx / horizLen) * segLen;
      const wz = Math.abs(pz) * width + Math.abs(dz / horizLen) * segLen;
      this.box(sx, sy - 0.5, sz, wx, 0.5, wz, stepColor, matId, { faceMask: 55 });

      // Handrail posts every 4 steps
      if (railColor !== null && (i % 4 === 0 || i === nSteps - 1)) {
        for (const side of [-1, 1]) {
          const rx = sx + px * (width * 0.5 - 0.125) * side;
          const rz = sz + pz * (width * 0.5 - 0.125) * side;
          this.box(rx, sy, rz, 0.125, 0.875, 0.125, railColor, MAT.MICRO, { micro: true });
        }
      }
    }
    if (railColor !== null) {
      for (const side of [-1, 1]) {
        const ox = px * (width * 0.5 - 0.125) * side;
        const oz = pz * (width * 0.5 - 0.125) * side;
        this.beam3D(x0 + ox, y0 + 0.875, z0 + oz, x1 + ox, y1 + 0.875, z1 + oz, 0.125, railColor, MAT.MICRO, { micro: true });
      }
    }
  }

  buildGeometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 1));
    geo.setAttribute('aAO', new THREE.Float32BufferAttribute(this.ao, 1));
    geo.setIndex(
      this.vertCount > 65530
        ? new THREE.Uint32BufferAttribute(this.idx, 1)
        : new THREE.Uint16BufferAttribute(this.idx, 1)
    );
    geo.computeBoundingSphere();
    return geo;
  }
}

/**
 * True 3D Sparse Voxel Grid Mesher (0.25m resolution) with 6-neighbor face culling,
 * 1D run-length quad merging, and neighbor-based cavity AO.
 * Used for curved 3D waterslides, funnels, bowls, halfpipes, vertical loops, and slide inner water troughs!
 */
export class SparseVoxelMesher {
  constructor(voxelSize = 0.25) {
    this.voxelSize = voxelSize;
    this.inv = 1.0 / voxelSize;
    this.voxColor = new Map();
    this.voxMat = new Map();
  }

  packKey(gx, gy, gz) {
    const kx = (gx + 1024) & 2047;
    const kz = (gz + 1024) & 2047;
    const ky = (gy + 128) & 1023;
    return ((ky << 22) | (kz << 11) | kx) >>> 0;
  }

  unpackX(k) {
    return (k & 2047) - 1024;
  }
  unpackZ(k) {
    return ((k >>> 11) & 2047) - 1024;
  }
  unpackY(k) {
    return ((k >>> 22) & 1023) - 128;
  }

  setGrid(gx, gy, gz, hexColor, matId = MAT.SLIDE) {
    if (gx < -1020 || gx > 1020 || gz < -1020 || gz > 1020 || gy < -120 || gy > 880) return;
    const k = this.packKey(gx, gy, gz);
    this.voxColor.set(k, hexColor >>> 0);
    this.voxMat.set(k, matId);
  }

  setWorld(wx, wy, wz, hexColor, matId = MAT.SLIDE) {
    const gx = Math.floor(wx * this.inv + 0.5);
    const gy = Math.floor(wy * this.inv + 0.5);
    const gz = Math.floor(wz * this.inv + 0.5);
    this.setGrid(gx, gy, gz, hexColor, matId);
  }

  deleteGrid(gx, gy, gz) {
    const k = this.packKey(gx, gy, gz);
    this.voxColor.delete(k);
    this.voxMat.delete(k);
  }

  deleteWorldBall(wx, wy, wz, radius) {
    const s = this.voxelSize;
    const rGrid = Math.ceil(radius * this.inv);
    const cx = Math.floor(wx * this.inv + 0.5);
    const cy = Math.floor(wy * this.inv + 0.5);
    const cz = Math.floor(wz * this.inv + 0.5);
    const r2 = (radius / s) * (radius / s);
    for (let dy = -rGrid; dy <= rGrid; dy++) {
      for (let dz = -rGrid; dz <= rGrid; dz++) {
        for (let dx = -rGrid; dx <= rGrid; dx++) {
          if (dx * dx + dy * dy + dz * dz <= r2) {
            this.deleteGrid(cx + dx, cy + dy, cz + dz);
          }
        }
      }
    }
  }

  hasGrid(gx, gy, gz) {
    return this.voxColor.has(this.packKey(gx, gy, gz));
  }

  buildGeometry() {
    const builder = new VoxelBatchBuilder();
    const s = this.voxelSize;
    const voxColor = this.voxColor;
    const voxMat = this.voxMat;

    // Sort keys ascending (Y -> Z -> X) so both Z-runs and X-runs are visited in order!
    const keys = Array.from(voxColor.keys());
    keys.sort((a, b) => a - b);

    const emittedFace = [
      new Set(), // 0: +X
      new Set(), // 1: -X
      new Set(), // 2: +Y
      new Set(), // 3: -Y
      new Set(), // 4: +Z
      new Set(), // 5: -Z
    ];

    const has = (gx, gy, gz) => voxColor.has(this.packKey(gx, gy, gz));

    for (let idx = 0; idx < keys.length; idx++) {
      const k = keys[idx];
      const gx = this.unpackX(k);
      const gy = this.unpackY(k);
      const gz = this.unpackZ(k);
      const col = voxColor.get(k);
      const mat = voxMat.get(k);

      _tmpColor.setHex(col);
      const r = _tmpColor.r;
      const g = _tmpColor.g;
      const b = _tmpColor.b;

      const x0 = (gx - 0.5) * s;
      const x1 = (gx + 0.5) * s;
      const y0 = (gy - 0.5) * s;
      const y1 = (gy + 0.5) * s;
      const z0 = (gz - 0.5) * s;
      const z1 = (gz + 0.5) * s;

      // +X face (merge consecutive Z-run!)
      if (!emittedFace[0].has(k) && !has(gx + 1, gy, gz)) {
        let zEnd = gz;
        while (zEnd - gz < 32) {
          const nk = this.packKey(gx, gy, zEnd + 1);
          if (!voxColor.has(nk) || voxColor.get(nk) !== col || voxMat.get(nk) !== mat || has(gx + 1, gy, zEnd + 1)) break;
          emittedFace[0].add(nk);
          zEnd++;
        }
        const rz1 = (zEnd + 0.5) * s;
        const bOcc = has(gx + 1, gy - 1, gz) ? 0.65 : 1.0;
        builder.emitQuad(x1, y0, rz1, x1, y0, z0, x1, y1, z0, x1, y1, rz1, 1, 0, 0, r, g, b, mat, bOcc, bOcc, 1, 1);
      }
      // -X face (merge consecutive Z-run!)
      if (!emittedFace[1].has(k) && !has(gx - 1, gy, gz)) {
        let zEnd = gz;
        while (zEnd - gz < 32) {
          const nk = this.packKey(gx, gy, zEnd + 1);
          if (!voxColor.has(nk) || voxColor.get(nk) !== col || voxMat.get(nk) !== mat || has(gx - 1, gy, zEnd + 1)) break;
          emittedFace[1].add(nk);
          zEnd++;
        }
        const rz1 = (zEnd + 0.5) * s;
        const bOcc = has(gx - 1, gy - 1, gz) ? 0.65 : 1.0;
        builder.emitQuad(x0, y0, z0, x0, y0, rz1, x0, y1, rz1, x0, y1, z0, -1, 0, 0, r, g, b, mat, bOcc, bOcc, 1, 1);
      }

      // +Y face (merge consecutive X-run)
      if (!emittedFace[2].has(k) && !has(gx, gy + 1, gz)) {
        let runEnd = gx;
        while (runEnd - gx < 32) {
          const nk = this.packKey(runEnd + 1, gy, gz);
          if (!voxColor.has(nk) || voxColor.get(nk) !== col || voxMat.get(nk) !== mat || has(runEnd + 1, gy + 1, gz)) break;
          emittedFace[2].add(nk);
          runEnd++;
        }
        const rx1 = (runEnd + 0.5) * s;
        const aoBack = (has(gx, gy + 1, gz - 1) || has(runEnd, gy + 1, gz - 1)) ? 0.72 : 1.0;
        const aoFront = (has(gx, gy + 1, gz + 1) || has(runEnd, gy + 1, gz + 1)) ? 0.72 : 1.0;
        builder.emitQuad(x0, y1, z1, rx1, y1, z1, rx1, y1, z0, x0, y1, z0, 0, 1, 0, r, g, b, mat, aoFront, aoFront, aoBack, aoBack);
      }

      // -Y face (merge consecutive X-run)
      if (!emittedFace[3].has(k) && !has(gx, gy - 1, gz)) {
        let runEnd = gx;
        while (runEnd - gx < 32) {
          const nk = this.packKey(runEnd + 1, gy, gz);
          if (!voxColor.has(nk) || voxColor.get(nk) !== col || voxMat.get(nk) !== mat || has(runEnd + 1, gy - 1, gz)) break;
          emittedFace[3].add(nk);
          runEnd++;
        }
        const rx1 = (runEnd + 0.5) * s;
        builder.emitQuad(x0, y0, z0, rx1, y0, z0, rx1, y0, z1, x0, y0, z1, 0, -1, 0, r, g, b, mat, 0.82, 0.82, 0.82, 0.82);
      }

      // +Z face (merge consecutive X-run)
      if (!emittedFace[4].has(k) && !has(gx, gy, gz + 1)) {
        let runEnd = gx;
        while (runEnd - gx < 32) {
          const nk = this.packKey(runEnd + 1, gy, gz);
          if (!voxColor.has(nk) || voxColor.get(nk) !== col || voxMat.get(nk) !== mat || has(runEnd + 1, gy, gz + 1)) break;
          emittedFace[4].add(nk);
          runEnd++;
        }
        const rx1 = (runEnd + 0.5) * s;
        const bOcc = has(gx, gy - 1, gz + 1) ? 0.65 : 1.0;
        builder.emitQuad(x0, y0, z1, rx1, y0, z1, rx1, y1, z1, x0, y1, z1, 0, 0, 1, r, g, b, mat, bOcc, bOcc, 1, 1);
      }

      // -Z face (merge consecutive X-run)
      if (!emittedFace[5].has(k) && !has(gx, gy, gz - 1)) {
        let runEnd = gx;
        while (runEnd - gx < 32) {
          const nk = this.packKey(runEnd + 1, gy, gz);
          if (!voxColor.has(nk) || voxColor.get(nk) !== col || voxMat.get(nk) !== mat || has(runEnd + 1, gy, gz - 1)) break;
          emittedFace[5].add(nk);
          runEnd++;
        }
        const rx1 = (runEnd + 0.5) * s;
        const bOcc = has(gx, gy - 1, gz - 1) ? 0.65 : 1.0;
        builder.emitQuad(rx1, y0, z0, x0, y0, z0, x0, y1, z0, rx1, y1, z0, 0, 0, -1, r, g, b, mat, bOcc, bOcc, 1, 1);
      }
    }

    return builder.buildGeometry();
  }
}

/**
 * 2.5D Park Terrain, Pools, Lazy River & Slide Mountain Heightfield Greedy Voxel Mesher (0.25m resolution).
 * Covers [-170..+170] x [-120..+120] -> 1360 x 960 cells at exact 0.25m steps!
 */
export class TerrainHeightfieldMesher {
  constructor() {
    this.voxelSize = 0.25;
    this.xMin = -170.0;
    this.zMin = -120.0;
    this.nx = 1360; // 340m / 0.25m
    this.nz = 960;  // 240m / 0.25m
    const total = this.nx * this.nz;
    this.hGrid = new Int16Array(total);       // quantized height in 0.25m units
    this.topCol = new Uint32Array(total);     // top RGB hex
    this.wallCol = new Uint32Array(total);    // vertical riser RGB hex
    this.matGrid = new Uint8Array(total);     // MAT id
  }

  worldToX(wx) {
    return Math.floor((wx - this.xMin) * 4);
  }
  worldToZ(wz) {
    return Math.floor((wz - this.zMin) * 4);
  }

  getHeightAtWorld(wx, wz) {
    const ix = Math.max(0, Math.min(this.nx - 1, this.worldToX(wx)));
    const iz = Math.max(0, Math.min(this.nz - 1, this.worldToZ(wz)));
    return this.hGrid[iz * this.nx + ix] * 0.25;
  }

  buildGeometry() {
    const builder = new VoxelBatchBuilder();
    const { nx, nz, xMin, zMin, hGrid, topCol, wallCol, matGrid } = this;
    const s = 0.25;
    const visited = new Uint8Array(nx * nz);

    // 1. Greedy 2D rectangle merging for horizontal top faces
    for (let iz = 0; iz < nz; iz++) {
      const rowOff = iz * nx;
      for (let ix = 0; ix < nx; ix++) {
        const idx0 = rowOff + ix;
        if (visited[idx0]) continue;
        const h0 = hGrid[idx0];
        const c0 = topCol[idx0];
        const m0 = matGrid[idx0];

        let w = 1;
        while (ix + w < nx && w < 64) {
          const i2 = rowOff + ix + w;
          if (visited[i2] || hGrid[i2] !== h0 || topCol[i2] !== c0 || matGrid[i2] !== m0) break;
          w++;
        }

        let d = 1;
        outer: while (iz + d < nz && d < 64) {
          const r2 = (iz + d) * nx + ix;
          for (let k = 0; k < w; k++) {
            const cell = r2 + k;
            if (visited[cell] || hGrid[cell] !== h0 || topCol[cell] !== c0 || matGrid[cell] !== m0) {
              break outer;
            }
          }
          d++;
        }

        for (let dz = 0; dz < d; dz++) {
          const r2 = (iz + dz) * nx + ix;
          for (let dx = 0; dx < w; dx++) {
            visited[r2 + dx] = 1;
          }
        }

        const x0 = xMin + ix * s;
        const x1 = x0 + w * s;
        const z0 = zMin + iz * s;
        const z1 = z0 + d * s;
        const y = h0 * s;

        // Soft cavity AO at bottom of adjacent risers
        const hLeft = ix > 0 ? hGrid[rowOff + ix - 1] : h0;
        const hRight = ix + w < nx ? hGrid[rowOff + ix + w] : h0;
        const hBack = iz > 0 ? hGrid[(iz - 1) * nx + ix] : h0;
        const hFront = iz + d < nz ? hGrid[(iz + d) * nx + ix] : h0;

        const ao0 = (hLeft > h0 || hFront > h0) ? 0.68 : 1.0;
        const ao1 = (hRight > h0 || hFront > h0) ? 0.68 : 1.0;
        const ao2 = (hRight > h0 || hBack > h0) ? 0.68 : 1.0;
        const ao3 = (hLeft > h0 || hBack > h0) ? 0.68 : 1.0;

        _tmpColor.setHex(c0);
        builder.emitQuad(
          x0, y, z1,
          x1, y, z1,
          x1, y, z0,
          x0, y, z0,
          0, 1, 0,
          _tmpColor.r, _tmpColor.g, _tmpColor.b,
          m0,
          ao0, ao1, ao2, ao3
        );
      }
    }

    // 2. Vertical risers along Z boundaries (+Z and -Z faces, merged along X)
    for (let iz = 0; iz < nz - 1; iz++) {
      const zEdge = zMin + (iz + 1) * s;
      const rA = iz * nx;
      const rB = (iz + 1) * nx;
      let ix = 0;
      while (ix < nx) {
        const hA = hGrid[rA + ix];
        const hB = hGrid[rB + ix];
        if (hA === hB) {
          ix++;
          continue;
        }
        const aHigher = hA > hB;
        const hTop = aHigher ? hA : hB;
        const hBot = aHigher ? hB : hA;
        const wc = aHigher ? wallCol[rA + ix] : wallCol[rB + ix];
        const wm = aHigher ? matGrid[rA + ix] : matGrid[rB + ix];

        let run = 1;
        while (ix + run < nx && run < 48) {
          const ha2 = hGrid[rA + ix + run];
          const hb2 = hGrid[rB + ix + run];
          if (aHigher) {
            if (ha2 !== hTop || hb2 !== hBot || wallCol[rA + ix + run] !== wc || matGrid[rA + ix + run] !== wm) break;
          } else {
            if (hb2 !== hTop || ha2 !== hBot || wallCol[rB + ix + run] !== wc || matGrid[rB + ix + run] !== wm) break;
          }
          run++;
        }

        const x0 = xMin + ix * s;
        const x1 = x0 + run * s;
        const y0 = hBot * s;
        const y1 = hTop * s;
        _tmpColor.setHex(wc);
        if (aHigher) {
          // +Z facing wall
          builder.emitQuad(x0, y0, zEdge, x1, y0, zEdge, x1, y1, zEdge, x0, y1, zEdge, 0, 0, 1, _tmpColor.r, _tmpColor.g, _tmpColor.b, wm, 0.58, 0.58, 1.0, 1.0);
        } else {
          // -Z facing wall
          builder.emitQuad(x1, y0, zEdge, x0, y0, zEdge, x0, y1, zEdge, x1, y1, zEdge, 0, 0, -1, _tmpColor.r, _tmpColor.g, _tmpColor.b, wm, 0.58, 0.58, 1.0, 1.0);
        }
        ix += run;
      }
    }

    // 3. Vertical risers along X boundaries (+X and -X faces, merged along Z)
    for (let ix = 0; ix < nx - 1; ix++) {
      const xEdge = xMin + (ix + 1) * s;
      let iz = 0;
      while (iz < nz) {
        const idxA = iz * nx + ix;
        const idxB = idxA + 1;
        const hA = hGrid[idxA];
        const hB = hGrid[idxB];
        if (hA === hB) {
          iz++;
          continue;
        }
        const aHigher = hA > hB;
        const hTop = aHigher ? hA : hB;
        const hBot = aHigher ? hB : hA;
        const wc = aHigher ? wallCol[idxA] : wallCol[idxB];
        const wm = aHigher ? matGrid[idxA] : matGrid[idxB];

        let run = 1;
        while (iz + run < nz && run < 48) {
          const jA = (iz + run) * nx + ix;
          const jB = jA + 1;
          const ha2 = hGrid[jA];
          const hb2 = hGrid[jB];
          if (aHigher) {
            if (ha2 !== hTop || hb2 !== hBot || wallCol[jA] !== wc || matGrid[jA] !== wm) break;
          } else {
            if (hb2 !== hTop || ha2 !== hBot || wallCol[jB] !== wc || matGrid[jB] !== wm) break;
          }
          run++;
        }

        const z0 = zMin + iz * s;
        const z1 = z0 + run * s;
        const y0 = hBot * s;
        const y1 = hTop * s;
        _tmpColor.setHex(wc);
        if (aHigher) {
          // +X facing wall
          builder.emitQuad(xEdge, y0, z1, xEdge, y0, z0, xEdge, y1, z0, xEdge, y1, z1, 1, 0, 0, _tmpColor.r, _tmpColor.g, _tmpColor.b, wm, 0.58, 0.58, 1.0, 1.0);
        } else {
          // -X facing wall
          builder.emitQuad(xEdge, y0, z0, xEdge, y0, z1, xEdge, y1, z1, xEdge, y1, z0, -1, 0, 0, _tmpColor.r, _tmpColor.g, _tmpColor.b, wm, 0.58, 0.58, 1.0, 1.0);
        }
        iz += run;
      }
    }

    // 4. Outer park perimeter skirt walls so edges down to y = -2.0m are sealed cleanly
    const yBase = -2.5;
    builder.boxMinMax(-170, yBase, 119.75, 170, 0.5, 120, 0xe8f4fa, MAT.PAINT);
    builder.boxMinMax(-170, yBase, -120, 170, 0.5, -119.75, 0xc7e4d8, MAT.ROCK);
    builder.boxMinMax(-170, yBase, -120, -169.75, 0.5, 120, 0xc7e4d8, MAT.ROCK);
    builder.boxMinMax(169.75, yBase, -120, 170, 0.5, 120, 0xf2e7ce, MAT.SAND);

    return builder.buildGeometry();
  }
}
