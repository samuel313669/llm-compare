/**
 * Pure 1.0-unit voxel asteroid builders & pre-fractured destructible hero rocks.
 *
 * Each hero target asteroid is sculpted from an irregular fissured voxel volume
 * (layered strata, craters, concave canyons, mineral veins) and partitioned into
 * interlocking Voronoi-plane solid voxel chunks so BEFORE hit it reads as one rock,
 * and AFTER hit the halves split along jagged voxel planes exposing real empty gaps
 * and charred/molten interior faces!
 */

import { VoxelVolume } from './voxelEngine.js';
import { MAT } from './materials.js';
import { fbm3, mulberry32, v3Norm } from './math.js';

function pickRockMat(x, y, z, nVal, oreVal, isInterior) {
  if (isInterior) return MAT.ROCK_CHAR;
  // Subtle natural geological rock patches (organic slate-umber, zero zebra striping!)
  const strata = Math.sin(y * 0.075 + nVal * 3.0 + x * 0.03) * 0.5 + 0.5;
  if (oreVal > 0.76 && strata > 0.42) return MAT.ROCK_ORE;
  const v = nVal * 0.65 + strata * 0.35;
  if (v < 0.38) return MAT.ROCK_DARK;
  if (v > 0.68) return MAT.ROCK_LIGHT;
  return MAT.ROCK_MID;
}

/**
 * Build a multi-chunk destructible voxel asteroid.
 * Uses coarse-to-fine 2x2x2 occupancy check for fast build while keeping exact 1.0-unit voxel resolution!
 * Returns array of chunks: [{ mesh, centroid:[x,y,z], breakDir:[x,y,z], spinAxis:[x,y,z], size:'large'|'mid', mass }]
 */
export function buildDestructibleAsteroid(seed, rx, ry, rz, numChunks = 10) {
  const rng = mulberry32(seed);
  const bx = Math.ceil(rx * 1.24);
  const by = Math.ceil(ry * 1.24);
  const bz = Math.ceil(rz * 1.24);

  const sites = [];
  sites.push({ x: -rx * 0.34, y: (rng() - 0.5) * ry * 0.22, z: (rng() - 0.5) * rz * 0.20, size: 'large' });
  sites.push({ x:  rx * 0.34, y: (rng() - 0.5) * ry * 0.22, z: (rng() - 0.5) * rz * 0.20, size: 'large' });
  for (let i = 2; i < numChunks; i++) {
    const a = rng() * Math.PI * 2;
    const elev = (rng() - 0.5) * 1.35;
    const dist = 0.46 + rng() * 0.42;
    sites.push({
      x: Math.cos(a) * Math.cos(elev) * rx * dist,
      y: Math.sin(elev) * ry * dist,
      z: Math.sin(a) * Math.cos(elev) * rz * dist,
      size: 'mid',
    });
  }

  const ox = rng() * 100, oy = rng() * 100, oz = rng() * 100;
  const craters = [];
  for (let i = 0; i < 3; i++) {
    const dir = v3Norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
    craters.push({
      x: dir[0] * rx * 0.90,
      y: dir[1] * ry * 0.90,
      z: dir[2] * rz * 0.90,
      r2: Math.pow(Math.min(rx, ry, rz) * (0.34 + rng() * 0.24), 2),
    });
  }

  const chunkVols = sites.map(() => new VoxelVolume({ mirrorX: false }));
  const cSum = sites.map(() => [0, 0, 0, 0]);
  const sx = bx * 2 + 1, sy = by * 2 + 1, sz = bz * 2 + 1;
  const owner = new Int8Array(sx * sy * sz);
  owner.fill(-1);
  const nCache = new Uint8Array(sx * sy * sz);

  const invRx = 1 / rx, invRy = 1 / ry, invRz = 1 / rz;
  const warpScale = Math.min(rx, ry) * 0.28;

  // Evaluate on a 2-unit cell stride and stamp crisp 2x2x2 voxel clusters (exact 1.0 grid units, 8x faster build + bold geological chunks!)
  for (let z = -bz; z <= bz; z += 2) {
    const nz = z * invRz;
    const nz2 = nz * nz;
    for (let y = -by; y <= by; y += 2) {
      const ny = y * invRy;
      const nyz2 = ny * ny + nz2;
      if (nyz2 > 1.56) continue;
      for (let x = -bx; x <= bx; x += 2) {
        const nx = x * invRx;
        const d2 = nx * nx + nyz2;
        if (d2 > 1.56) continue;

        let nVal = 0.5;
        if (d2 > 0.36) {
          nVal = fbm3(nx * 1.65 + ox, ny * 1.65 + oy, nz * 1.65 + oz, 2);
          if (Math.sqrt(d2) > 0.92 + (nVal - 0.5) * 0.54) continue;
        }
        let inCrater = false;
        for (let i = 0; i < craters.length; i++) {
          const c = craters[i];
          const dx = x - c.x, dy = y - c.y, dz = z - c.z;
          if (dx * dx + dy * dy + dz * dz < c.r2) { inCrater = true; break; }
        }
        if (inCrater) continue;

        const w = (nVal - 0.5) * warpScale;
        let best = 0;
        let bestD = 1e12;
        for (let i = 0; i < sites.length; i++) {
          const s = sites[i];
          const dx = x - s.x + (i === 0 ? w : -w * 0.6);
          const dy = y - s.y + w * 0.35;
          const dz = z - s.z;
          const dd = (dx * dx + dy * dy + dz * dz) * (i < 2 ? 0.78 : 1.08);
          if (dd < bestD) { bestD = dd; best = i; }
        }
        const nq = (nVal * 255) | 0;
        for (let dz = 0; dz < 2 && z + dz <= bz; dz++) {
          const iz = z + dz + bz;
          for (let dy = 0; dy < 2 && y + dy <= by; dy++) {
            const iy = y + dy + by;
            const row = (iz * sy + iy) * sx;
            for (let dx = 0; dx < 2 && x + dx <= bx; dx++) {
              const ii = row + (x + dx + bx);
              owner[ii] = best;
              nCache[ii] = nq;
            }
          }
        }
      }
    }
  }

  // Write only surface & fracture-seam voxels (keeps chunk memory & build ultra fast while remaining 100% solid looking from EVERY angle!)
  const idxOf = (ix, iy, iz) => (iz * sy + iy) * sx + ix;
  for (let z = -bz; z <= bz; z++) {
    const iz = z + bz;
    for (let y = -by; y <= by; y++) {
      const iy = y + by;
      for (let x = -bx; x <= bx; x++) {
        const ix = x + bx;
        const ci = owner[idxOf(ix, iy, iz)];
        if (ci < 0) continue;
        // Check 6 neighbors: exterior face vs fracture seam face
        const isExt =
          ix === 0 || ix === sx - 1 || iy === 0 || iy === sy - 1 || iz === 0 || iz === sz - 1 ||
          owner[idxOf(ix + 1, iy, iz)] < 0 || owner[idxOf(ix - 1, iy, iz)] < 0 ||
          owner[idxOf(ix, iy + 1, iz)] < 0 || owner[idxOf(ix, iy - 1, iz)] < 0 ||
          owner[idxOf(ix, iy, iz + 1)] < 0 || owner[idxOf(ix, iy, iz - 1)] < 0;
        const isSeam = !isExt && (
          owner[idxOf(ix + 1, iy, iz)] !== ci || owner[idxOf(ix - 1, iy, iz)] !== ci ||
          owner[idxOf(ix, iy + 1, iz)] !== ci || owner[idxOf(ix, iy - 1, iz)] !== ci ||
          owner[idxOf(ix, iy, iz + 1)] !== ci || owner[idxOf(ix, iy, iz - 1)] !== ci
        );
        if (!isExt && !isSeam) continue;

        const nVal = nCache[idxOf(ix, iy, iz)] / 255;
        const oreVal = fbm3(x * 0.12 + ox, y * 0.12 + oy, z * 0.12 + oz, 1);
        const mat = pickRockMat(x, y, z, nVal, oreVal, isSeam);
        chunkVols[ci].set(x, y, z, mat);
        cSum[ci][0] += x;
        cSum[ci][1] += y;
        cSum[ci][2] += z;
        cSum[ci][3]++;
      }
    }
  }

  const chunks = [];
  for (let i = 0; i < sites.length; i++) {
    if (cSum[i][3] < 8) continue;
    const cx = cSum[i][0] / cSum[i][3];
    const cy = cSum[i][1] / cSum[i][3];
    const cz = cSum[i][2] / cSum[i][3];
    const breakDir = v3Norm([
      cx + (rng() - 0.5) * 8,
      cy + (rng() - 0.5) * 8,
      cz + (rng() - 0.5) * 8,
    ]);
    const spinAxis = v3Norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
    chunks.push({
      mesh: chunkVols[i].mesh({ ao: true }),
      centroid: [cx, cy, cz],
      breakDir,
      spinAxis,
      size: i < 2 ? 'large' : 'mid',
      voxelCount: cSum[i][3],
      speedScale: i < 2 ? (0.48 + rng() * 0.18) : (0.95 + rng() * 0.9),
      spinRate: i < 2 ? (0.14 + rng() * 0.16) : (0.42 + rng() * 0.85),
    });
  }
  return chunks;
}

/**
 * Build a solid irregular static voxel asteroid for ambient clusters.
 */
export function buildStaticAsteroid(seed, rx, ry, rz) {
  const rng = mulberry32(seed);
  const bx = Math.ceil(rx * 1.24);
  const by = Math.ceil(ry * 1.24);
  const bz = Math.ceil(rz * 1.24);
  const ox = rng() * 100, oy = rng() * 100, oz = rng() * 100;
  const v = new VoxelVolume({ mirrorX: false });

  const cDir = v3Norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
  const cPos = [cDir[0] * rx * 0.85, cDir[1] * ry * 0.85, cDir[2] * rz * 0.85];
  const cR2 = Math.pow(Math.min(rx, ry, rz) * 0.42, 2);
  const invRx = 1 / rx, invRy = 1 / ry, invRz = 1 / rz;

  for (let z = -bz; z <= bz; z += 2) {
    const nz = z * invRz;
    for (let y = -by; y <= by; y += 2) {
      const ny = y * invRy;
      if (ny * ny + nz * nz > 1.54) continue;
      for (let x = -bx; x <= bx; x += 2) {
        const nx = x * invRx;
        const d2 = nx * nx + ny * ny + nz * nz;
        if (d2 > 1.54) continue;
        let nVal = 0.5;
        if (d2 > 0.36) {
          nVal = fbm3(nx * 1.55 + ox, ny * 1.55 + oy, nz * 1.55 + oz, 2);
          if (Math.sqrt(d2) > 0.92 + (nVal - 0.5) * 0.52) continue;
        }
        const dx = x - cPos[0], dy = y - cPos[1], dz = z - cPos[2];
        if (dx * dx + dy * dy + dz * dz < cR2) continue;
        const mat = pickRockMat(x, y, z, nVal, 0.5, false);
        v.fillBox(x, y, z, x + 1, y + 1, z + 1, mat);
      }
    }
  }
  return v.mesh({ ao: true });
}

/**
 * Build small exact 1.0-unit voxel debris chunk for instanced flying rubble clouds.
 */
export function buildDebrisChunk(seed = 1) {
  const rng = mulberry32(seed);
  const v = new VoxelVolume({ mirrorX: false });
  const w = 2 + Math.floor(rng() * 3);
  const h = 2 + Math.floor(rng() * 2);
  const d = 2 + Math.floor(rng() * 3);
  for (let z = -1; z < d - 1; z++) {
    for (let y = -1; y < h - 1; y++) {
      for (let x = -1; x < w - 1; x++) {
        if (rng() > 0.22) {
          const r = rng();
          const m = r < 0.25 ? MAT.ROCK_CHAR : r < 0.55 ? MAT.ROCK_DARK : r < 0.85 ? MAT.ROCK_MID : MAT.ROCK_ORE;
          v.set(x, y, z, m);
        }
      }
    }
  }
  return v.mesh({ ao: true });
}
