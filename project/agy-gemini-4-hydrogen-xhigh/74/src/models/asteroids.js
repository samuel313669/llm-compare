// Fracturable multi-chunk Voxel Asteroids & background asteroid field
// Built on the universal VOXEL_SIZE = 1.0 grid with stepped strata, crevices,
// cavities, jagged Voronoi cleavage planes, and ember-lined fracture faces.

import { fbm3D, mulberry32 } from '../math.js';
import { VoxelGrid } from '../voxelMesher.js';
import { MAT } from './palette.js';

function buildCoarseNoiseField(maxRX, maxRY, maxRZ, freq, seed, octaves = 3) {
  const step = 4;
  const nx = Math.ceil((maxRX * 2 + 1) / step) + 2;
  const ny = Math.ceil((maxRY * 2 + 1) / step) + 2;
  const nz = Math.ceil((maxRZ * 2 + 1) / step) + 2;
  const grid = new Float32Array(nx * ny * nz);
  for (let iy = 0; iy < ny; iy++) {
    const wy = (iy * step - maxRY) * freq;
    for (let iz = 0; iz < nz; iz++) {
      const wz = (iz * step - maxRZ) * freq;
      const base = (iy * nz + iz) * nx;
      for (let ix = 0; ix < nx; ix++) {
        const wx = (ix * step - maxRX) * freq;
        grid[base + ix] = fbm3D(wx, wy, wz, octaves, seed);
      }
    }
  }
  return function sample(x, y, z) {
    const gx = (x + maxRX) / step;
    const gy = (y + maxRY) / step;
    const gz = (z + maxRZ) / step;
    const ix = gx | 0, iy = gy | 0, iz = gz | 0;
    const fx = gx - ix, fy = gy - iy, fz = gz - iz;
    const i000 = (iy * nz + iz) * nx + ix;
    const i100 = i000 + 1;
    const i010 = i000 + nz * nx;
    const i110 = i010 + 1;
    const i001 = i000 + nx;
    const i101 = i001 + 1;
    const i011 = i010 + nx;
    const i111 = i011 + 1;
    const a0 = grid[i000] + (grid[i100] - grid[i000]) * fx;
    const a1 = grid[i010] + (grid[i110] - grid[i010]) * fx;
    const b0 = grid[i001] + (grid[i101] - grid[i001]) * fx;
    const b1 = grid[i011] + (grid[i111] - grid[i011]) * fx;
    const c0 = a0 + (a1 - a0) * fy;
    const c1 = b0 + (b1 - b0) * fy;
    return c0 + (c1 - c0) * fz;
  };
}

function buildFracturableAsteroid(seed, radiusX, radiusY, radiusZ, numBig = 4, numMed = 8) {
  const rng = mulberry32(seed);
  const totalChunks = numBig + numMed;

  const seeds = [];
  for (let i = 0; i < totalChunks; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const rScale = i < numBig ? 0.25 + rng() * 0.25 : 0.55 + rng() * 0.35;
    const sx = Math.sin(phi) * Math.cos(theta) * radiusX * rScale;
    const sy = Math.cos(phi) * radiusY * rScale;
    const sz = Math.sin(phi) * Math.sin(theta) * radiusZ * rScale;
    const dirLen = Math.hypot(sx, sy, sz) || 1;
    seeds.push({
      pos: [sx, sy, sz],
      isBig: i < numBig,
      outDir: [sx / dirLen, sy / dirLen, sz / dirLen],
      spinAxis: [rng() - 0.5, rng() - 0.5, rng() - 0.5],
      spinSpeed: (i < numBig ? 0.35 : 1.1) * (0.6 + rng() * 0.9),
    });
  }

  const maxRX = Math.ceil(radiusX * 1.24);
  const maxRY = Math.ceil(radiusY * 1.24);
  const maxRZ = Math.ceil(radiusZ * 1.24);

  const sampleMain = buildCoarseNoiseField(maxRX, maxRY, maxRZ, 0.052, seed, 3);
  const sampleFiss = buildCoarseNoiseField(maxRX, maxRY, maxRZ, 0.072, seed + 51, 2);

  // Use 2-voxel lattice steps (still exact 1.0 integer voxel grid blocks!) for 8x faster generation & 4x fewer triangles
  const S = 2;
  const rxS = Math.ceil(maxRX / S);
  const ryS = Math.ceil(maxRY / S);
  const rzS = Math.ceil(maxRZ / S);
  const dimX = rxS * 2 + 1;
  const dimY = ryS * 2 + 1;
  const dimZ = rzS * 2 + 1;
  const cellMap = new Int16Array(dimX * dimY * dimZ);
  cellMap.fill(-1);

  const invRX = 1 / radiusX, invRY = 1 / radiusY, invRZ = 1 / radiusZ;
  const tunInvX = 1 / (radiusX * 0.25), tunInvY = 1 / (radiusY * 0.23);
  const tunOffX = radiusX * 0.30, tunOffY = radiusY * 0.10;

  for (let gy = -ryS; gy <= ryS; gy++) {
    const y = gy * S;
    const ny = y * invRY;
    const ny2 = ny * ny;
    const ty = (y + tunOffY) * tunInvY;
    const yBase = (gy + ryS) * dimZ;
    for (let gz = -rzS; gz <= rzS; gz++) {
      const z = gz * S;
      const nz = z * invRZ;
      const nyz2 = ny2 + nz * nz;
      const zInTunnel = Math.abs(z) < radiusZ * 0.85;
      const yzBase = (yBase + (gz + rzS)) * dimX;
      for (let gx = -rxS; gx <= rxS; gx++) {
        const x = gx * S;
        const nx = x * invRX;
        const rBase2 = nyz2 + nx * nx;
        if (rBase2 > 1.52) continue;
        const rBase = Math.sqrt(rBase2);

        const n1 = sampleMain(x, y, z);
        const strata = Math.floor((y + n1 * 10) / 5) * 0.025;
        const warp = (n1 - 0.5) * 0.65 + strata;

        let penalty = 0;
        if (rBase > 0.40) {
          const fissure = Math.abs(sampleFiss(x, y, z) - 0.5);
          if (fissure < 0.05) penalty = 0.36;
        }
        if (zInTunnel) {
          const tx = (x - tunOffX) * tunInvX;
          if (tx * tx + ty * ty < 1.0) penalty += 0.45;
        }
        if (rBase + warp + penalty > 0.91) continue;

        const wv = sampleFiss(x + 3, y - 2, z + 5) - 0.5;
        const jx = x + (n1 - 0.5) * 12;
        const jy = y + wv * 12;
        const jz = z - wv * 10;

        let bestCell = 0;
        let bestDist = Infinity;
        for (let c = 0; c < totalChunks; c++) {
          const sp = seeds[c].pos;
          const dx = jx - sp[0], dy = jy - sp[1], dz = jz - sp[2];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < bestDist) {
            bestDist = d2;
            bestCell = c;
          }
        }
        cellMap[yzBase + (gx + rxS)] = bestCell;
      }
    }
  }

  const chunkGrids = Array.from({ length: totalChunks }, () => new VoxelGrid());
  const sumPos = Array.from({ length: totalChunks }, () => [0, 0, 0]);
  const counts = new Int32Array(totalChunks);

  for (let gy = -ryS + 1; gy < ryS; gy++) {
    const yBase = (gy + ryS) * dimZ;
    for (let gz = -rzS + 1; gz < rzS; gz++) {
      const yzBase = (yBase + (gz + rzS)) * dimX;
      for (let gx = -rxS + 1; gx < rxS; gx++) {
        const cid = cellMap[yzBase + (gx + rxS)];
        if (cid < 0) continue;
        sumPos[cid][0] += gx * S;
        sumPos[cid][1] += gy * S;
        sumPos[cid][2] += gz * S;
        counts[cid]++;
      }
    }
  }

  const centroids = sumPos.map((s, c) => {
    const n = Math.max(1, counts[c]);
    return [Math.round(s[0] / n), Math.round(s[1] / n), Math.round(s[2] / n)];
  });

  const strideZ = dimX;
  const strideY = dimX * dimZ;

  for (let gy = -ryS + 1; gy < ryS; gy++) {
    const y = gy * S;
    const yBase = (gy + ryS) * dimZ;
    for (let gz = -rzS + 1; gz < rzS; gz++) {
      const z = gz * S;
      const yzBase = (yBase + (gz + rzS)) * dimX;
      for (let gx = -rxS + 1; gx < rxS; gx++) {
        const idx = yzBase + (gx + rxS);
        const cid = cellMap[idx];
        if (cid < 0) continue;
        const x = gx * S;

        const cXp = cellMap[idx + 1], cXm = cellMap[idx - 1];
        const cZp = cellMap[idx + strideZ], cZm = cellMap[idx - strideZ];
        const cYp = cellMap[idx + strideY], cYm = cellMap[idx - strideY];

        const onExterior = (cXp < 0 || cXm < 0 || cZp < 0 || cZm < 0 || cYp < 0 || cYm < 0);
        const onCleavage = (
          (cXp >= 0 && cXp !== cid) || (cXm >= 0 && cXm !== cid) ||
          (cZp >= 0 && cZp !== cid) || (cZm >= 0 && cZm !== cid) ||
          (cYp >= 0 && cYp !== cid) || (cYm >= 0 && cYm !== cid)
        );

        let mat;
        if (onCleavage) mat = MAT.ROCK_EMBER;
        else if (!onExterior) mat = MAT.ROCK_INNER;
        else {
          const strataBand = ((y + Math.round(sampleMain(x, y, z) * 8)) & 7);
          mat = strataBand < 2 ? MAT.ROCK_INNER : strataBand === 4 ? MAT.ROCK_VEIN : MAT.ROCK_OUTER;
        }

        const cen = centroids[cid];
        const lx = x - cen[0], ly = y - cen[1], lz = z - cen[2];
        chunkGrids[cid].fillBox(lx, ly, lz, lx + S, ly + S, lz + S, mat);
      }
    }
  }

  const chunks = [];
  for (let c = 0; c < totalChunks; c++) {
    if (counts[c] === 0) continue;
    const cen = centroids[c];
    const dLen = Math.hypot(cen[0], cen[1], cen[2]) || 1;
    chunks.push({
      mesh: chunkGrids[c].buildMesh({ includeTranslucent: false }),
      centroid: cen,
      isBig: seeds[c].isBig,
      outDir: [cen[0] / dLen, cen[1] / dLen, cen[2] / dLen],
      spinAxis: seeds[c].spinAxis,
      spinSpeed: seeds[c].spinSpeed,
    });
  }

  return { chunks, radius: Math.max(radiusX, radiusY, radiusZ) };
}

function buildIntactAsteroid(seed, radiusX, radiusY, radiusZ) {
  const g = new VoxelGrid();
  const maxRX = Math.ceil(radiusX * 1.24);
  const maxRY = Math.ceil(radiusY * 1.24);
  const maxRZ = Math.ceil(radiusZ * 1.24);
  const sampleMain = buildCoarseNoiseField(maxRX, maxRY, maxRZ, 0.055, seed, 3);
  const invRX = 1 / radiusX, invRY = 1 / radiusY, invRZ = 1 / radiusZ;
  const S = 2;

  for (let y = -maxRY; y <= maxRY; y += S) {
    const ny = y * invRY;
    const ny2 = ny * ny;
    for (let z = -maxRZ; z <= maxRZ; z += S) {
      const nz = z * invRZ;
      const nyz2 = ny2 + nz * nz;
      for (let x = -maxRX; x <= maxRX; x += S) {
        const nx = x * invRX;
        const r2 = nyz2 + nx * nx;
        if (r2 > 1.48) continue;
        const r = Math.sqrt(r2);
        const n = sampleMain(x, y, z);
        const strata = Math.floor((y + n * 10) / 5) * 0.025;
        if (r + (n - 0.5) * 0.62 + strata > 0.90) continue;
        const band = ((y + Math.round(n * 8)) & 7);
        const mat = band < 2 ? MAT.ROCK_INNER : band === 5 ? MAT.ROCK_VEIN : MAT.ROCK_OUTER;
        g.fillBox(x, y, z, x + S, y + S, z + S, mat);
      }
    }
  }
  return g.buildMesh({ includeTranslucent: false });
}

function buildSplinterModels() {
  const specs = [
    (g) => {
      g.fillBox(0, 0, 0, 2, 2, 2, MAT.ROCK_INNER);
      g.set(2, 0, 1, MAT.ROCK_EMBER);
    },
    (g) => {
      g.fillBox(0, 0, 0, 3, 1, 2, MAT.ROCK_OUTER);
      g.set(1, 1, 0, MAT.ROCK_EMBER);
    },
    (g) => {
      g.fillBox(0, 0, 0, 2, 3, 2, MAT.ROCK_OUTER);
      g.fillBox(1, 1, 1, 3, 2, 3, MAT.ROCK_EMBER);
    },
  ];
  return specs.map((fn) => {
    const g = new VoxelGrid();
    fn(g);
    return g.buildMesh({ includeTranslucent: false });
  });
}

export function buildAsteroids() {
  const targets = [
    buildFracturableAsteroid(101, 52, 44, 48, 4, 8),
    buildFracturableAsteroid(202, 36, 30, 34, 3, 7),
    buildFracturableAsteroid(303, 32, 28, 30, 3, 6),
    buildFracturableAsteroid(404, 48, 40, 44, 4, 8),
    buildFracturableAsteroid(505, 34, 28, 32, 3, 6),
  ];

  const bgRocks = [
    buildIntactAsteroid(601, 42, 32, 38),
    buildIntactAsteroid(602, 28, 22, 26),
    buildIntactAsteroid(603, 20, 16, 18),
    buildIntactAsteroid(604, 36, 28, 32),
  ];

  const splinters = buildSplinterModels();

  return { targets, bgRocks, splinters };
}
