// 1x1x1 Voxel Asteroid Sculptor & 3D Voronoi Multi-Piece Fracture Engine
// Generates irregular stepped-strata voxel asteroids with crevices & through-holes,
// and partitions target asteroids into interlocking large slabs, medium tumbling boulders,
// and small flying voxel fragments sharing the exact 1.0-unit voxel grid.

import { MAT, VoxelGrid } from './voxelBuilder.js';
import { mulberry32, fbm3D, clamp } from './math.js';

// Sculpt a single organic stepped-strata asteroid occupancy into a 3D grid with through-holes & fissures
function populateAsteroidVoxels(nx, ny, nz, seed, hasThroughHole = true) {
  const rng = mulberry32(seed);
  const ox = -Math.floor(nx / 2);
  const oy = -Math.floor(ny / 2);
  const oz = -Math.floor(nz / 2);
  const rx = nx * 0.44;
  const ry = ny * 0.42;
  const rz = nz * 0.44;

  const nOffX = rng() * 100;
  const nOffY = rng() * 100;
  const nOffZ = rng() * 100;

  // Geological strata shear plane normal
  const sx = (rng() - 0.5) * 0.6;
  const sy = 0.85;
  const sz = (rng() - 0.5) * 0.6;

  // Deep planar cleft / fissure normal
  const fx = 0.72, fy = (rng() - 0.5) * 0.5, fz = 0.65;
  const fOffset = (rng() - 0.5) * rx * 0.35;

  // Through-hole tunnel axis (局部贯通的空隙)
  const holeY = (rng() - 0.5) * ry * 0.25;
  const holeZ = (rng() - 0.5) * rz * 0.25;
  const holeRad = Math.min(ry, rz) * (0.20 + rng() * 0.06);

  const occ = new Uint8Array(nx * ny * nz);
  const syStride = nx;
  const szStride = nx * ny;

  for (let iz = 0; iz < nz; iz++) {
    const z = iz + oz;
    const zn = z / rz;
    for (let iy = 0; iy < ny; iy++) {
      const y = iy + oy;
      const yn = y / ry;
      for (let ix = 0; ix < nx; ix++) {
        const x = ix + ox;
        const xn = x / rx;

        // Asymmetric multi-lobe base radius
        const dEllip = Math.sqrt(xn * xn + yn * yn + zn * zn);
        if (dEllip > 1.18) continue;

        const nLow = fbm3D(x * 0.045 + nOffX, y * 0.045 + nOffY, z * 0.045 + nOffZ, 3);
        // Quantized stepped terrace shelves (层叠断面)
        const strataCoord = x * sx + y * sy + z * sz;
        const terrace = Math.floor(strataCoord / 4.0) * 0.045 - (strataCoord / 4.0) * 0.045;

        const density = 1.0 - dEllip + (nLow - 0.48) * 0.58 + terrace;
        if (density <= 0.08) continue;

        // Carve concave fissure trench (凹入裂隙)
        const cleftDist = Math.abs(x * fx + y * fy + z * fz - fOffset + (nLow - 0.5) * 9.0);
        if (cleftDist < 2.2 && dEllip > 0.42) continue;

        // Carve natural through-void tunnel on larger asteroids (局部贯通的空隙)
        if (hasThroughHole) {
          const dyH = y - holeY + (nLow - 0.5) * 7.0;
          const dzH = z - holeZ + (nLow - 0.5) * 6.0;
          if (Math.hypot(dyH, dzH) < holeRad) continue;
        }

        const isDarkBand =
          cleftDist < 4.4 ||
          Math.abs(((Math.floor(strataCoord) % 9) + 9) % 9) < 2 ||
          density > 0.42;

        occ[ix + iy * syStride + iz * szStride] = isDarkBand ? MAT.ROCK_DARK : MAT.ROCK_OUTER;
      }
    }
  }
  return { occ, ox, oy, oz };
}

// Build an intact static voxel asteroid model
export function buildIntactAsteroidModel(nx, ny, nz, seed, hasThroughHole = true) {
  const { occ, ox, oy, oz } = populateAsteroidVoxels(nx, ny, nz, seed, hasThroughHole);
  const grid = new VoxelGrid(nx, ny, nz, ox, oy, oz);
  for (let i = 0; i < occ.length; i++) {
    if (occ[i] !== 0) {
      grid.data[i] = occ[i];
    }
  }
  const bufs = grid.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    radius: Math.max(nx, ny, nz) * 0.45,
  };
}

// Partition a 3D voxel asteroid into interlocking Voronoi pieces:
// - Large slabs (role: 'large')
// - Medium tumbling chunks (role: 'medium')
// - Small flying voxel fragments (role: 'small')
// Internal faces touching adjacent pieces automatically receive MAT.ROCK_FRACTURE!
export function buildFracturedAsteroidModel({
  nx = 64,
  ny = 54,
  nz = 58,
  seed = 101,
  mode = 'cleave', // 'cleave' (Main Beam), 'spall' (Pulse Turrets), 'burst' (Missiles), 'shred' (CIWS)
}) {
  const rng = mulberry32(seed);
  const { occ, ox, oy, oz } = populateAsteroidVoxels(nx, ny, nz, seed, true);
  const rx = nx * 0.42;
  const ry = ny * 0.40;
  const rz = nz * 0.42;

  // Define Voronoi seed sites tailored to weapon impact character
  const sites = [];

  if (mode === 'cleave') {
    // 3 Massive slabs separated along a dramatic diagonal beam cleft + 7 medium seam boulders + 14 small shards
    sites.push({ pos: [-rx * 0.56, 2, 0], role: 'large', weight: 0.95, order: 0 });
    sites.push({ pos: [rx * 0.54, ry * 0.36, 2], role: 'large', weight: 0.95, order: 1 });
    sites.push({ pos: [rx * 0.48, -ry * 0.44, -3], role: 'large', weight: 0.95, order: 2 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      sites.push({
        pos: [(rng() - 0.5) * rx * 0.38, Math.sin(a) * ry * 0.58, Math.cos(a) * rz * 0.58],
        role: 'medium',
        weight: 1.12,
        order: i,
      });
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3;
      sites.push({
        pos: [(rng() - 0.5) * rx * 0.28, Math.sin(a) * ry * 0.78, Math.cos(a) * rz * 0.78],
        role: 'small',
        weight: 1.28,
        order: i,
      });
    }
  } else if (mode === 'spall') {
    // Large surviving core with deep blasted notches + 8 spalled edge boulders + 12 small chips
    sites.push({ pos: [rx * 0.22, -ry * 0.16, rz * 0.18], role: 'core', weight: 0.86, order: 0 });
    sites.push({ pos: [rx * 0.32, ry * 0.28, -rz * 0.22], role: 'large', weight: 0.94, order: 1 });
    for (let i = 0; i < 8; i++) {
      const u = i / 8;
      sites.push({
        pos: [
          -rx * (0.35 + rng() * 0.45),
          Math.sin(u * Math.PI * 2) * ry * 0.65,
          Math.cos(u * Math.PI * 2) * rz * 0.65,
        ],
        role: 'medium',
        weight: 1.08,
        order: i,
      });
    }
    for (let i = 0; i < 12; i++) {
      const u = i / 12;
      sites.push({
        pos: [
          -rx * (0.55 + rng() * 0.35),
          Math.sin(u * Math.PI * 2 + 0.4) * ry * 0.75,
          Math.cos(u * Math.PI * 2 + 0.4) * rz * 0.75,
        ],
        role: 'small',
        weight: 1.24,
        order: i,
      });
    }
  } else {
    // 'burst' (Missiles) or 'shred' (CIWS): 4 diverging large slabs + 8 medium + 14 small
    const largeDirs = [
      [-0.5, 0.45, 0.35],
      [0.52, 0.42, -0.35],
      [-0.45, -0.48, -0.38],
      [0.48, -0.42, 0.42],
    ];
    for (let i = 0; i < 4; i++) {
      const d = largeDirs[i];
      sites.push({
        pos: [d[0] * rx, d[1] * ry, d[2] * rz],
        role: 'large',
        weight: 0.96,
        order: i,
      });
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      sites.push({
        pos: [Math.cos(a) * rx * 0.62, (rng() - 0.5) * ry * 0.8, Math.sin(a) * rz * 0.62],
        role: 'medium',
        weight: 1.1,
        order: i,
      });
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      sites.push({
        pos: [Math.cos(a) * rx * 0.82, (rng() - 0.5) * ry * 0.9, Math.sin(a) * rz * 0.82],
        role: 'small',
        weight: 1.26,
        order: i,
      });
    }
  }

  const pieceCount = sites.length;
  const owner = new Int16Array(nx * ny * nz).fill(-1);
  const syStride = nx;
  const szStride = nx * ny;

  // Per-piece tight AABB & voxel count
  const minX = new Int32Array(pieceCount).fill(1e9);
  const minY = new Int32Array(pieceCount).fill(1e9);
  const minZ = new Int32Array(pieceCount).fill(1e9);
  const maxX = new Int32Array(pieceCount).fill(-1e9);
  const maxY = new Int32Array(pieceCount).fill(-1e9);
  const maxZ = new Int32Array(pieceCount).fill(-1e9);
  const counts = new Int32Array(pieceCount);

  for (let iz = 0; iz < nz; iz++) {
    const z = iz + oz;
    for (let iy = 0; iy < ny; iy++) {
      const y = iy + oy;
      for (let ix = 0; ix < nx; ix++) {
        const idx = ix + iy * syStride + iz * szStride;
        if (occ[idx] === 0) continue;
        const x = ix + ox;

        // Slight jagged voxel perturbation on Voronoi boundary so fracture planes are stepped rock!
        const jitter = (fbm3D(x * 0.14 + 17.3, y * 0.14 + 31.7, z * 0.14 + 53.1, 2) - 0.5) * 6.5;
        let bestP = 0;
        let bestDist = 1e12;
        for (let p = 0; p < pieceCount; p++) {
          const sp = sites[p].pos;
          const dx = x - sp[0] + jitter;
          const dy = y - sp[1] - jitter * 0.7;
          const dz = z - sp[2] + jitter * 0.5;
          const d = Math.hypot(dx, dy, dz) * sites[p].weight;
          if (d < bestDist) {
            bestDist = d;
            bestP = p;
          }
        }
        owner[idx] = bestP;
        counts[bestP]++;
        if (ix < minX[bestP]) minX[bestP] = ix;
        if (iy < minY[bestP]) minY[bestP] = iy;
        if (iz < minZ[bestP]) minZ[bestP] = iz;
        if (ix > maxX[bestP]) maxX[bestP] = ix;
        if (iy > maxY[bestP]) maxY[bestP] = iy;
        if (iz > maxZ[bestP]) maxZ[bestP] = iz;
      }
    }
  }

  // Extract each active piece into its own tight centered 1x1x1 VoxelGrid!
  const pieces = [];
  const nDirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];

  for (let p = 0; p < pieceCount; p++) {
    if (counts[p] === 0) continue;
    const bx0 = minX[p], bx1 = maxX[p] + 1;
    const by0 = minY[p], by1 = maxY[p] + 1;
    const bz0 = minZ[p], bz1 = maxZ[p] + 1;
    const bw = bx1 - bx0;
    const bh = by1 - by0;
    const bd = bz1 - bz0;

    // Integer pivot in asteroid local coordinates so voxel vertices stay on exact 1.0 integer grid!
    const pivotX = ox + Math.floor((bx0 + bx1) * 0.5);
    const pivotY = oy + Math.floor((by0 + by1) * 0.5);
    const pivotZ = oz + Math.floor((bz0 + bz1) * 0.5);

    const subGrid = new VoxelGrid(
      bw,
      bh,
      bd,
      ox + bx0 - pivotX,
      oy + by0 - pivotY,
      oz + bz0 - pivotZ
    );

    for (let iz = bz0; iz < bz1; iz++) {
      for (let iy = by0; iy < by1; iy++) {
        for (let ix = bx0; ix < bx1; ix++) {
          const idx = ix + iy * syStride + iz * szStride;
          if (owner[idx] !== p) continue;

          let mat = occ[idx];
          // Check if touching any voxel owned by a different piece q != p -> mark as glowing fracture face!
          for (let d = 0; d < 6; d++) {
            const nix = ix + nDirs[d][0];
            const niy = iy + nDirs[d][1];
            const niz = iz + nDirs[d][2];
            if (nix >= 0 && nix < nx && niy >= 0 && niy < ny && niz >= 0 && niz < nz) {
              const nOwn = owner[nix + niy * syStride + niz * szStride];
              if (nOwn >= 0 && nOwn !== p) {
                mat = MAT.ROCK_FRACTURE;
                break;
              }
            }
          }
          subGrid.setLocal(ix - bx0, iy - by0, iz - bz0, mat);
        }
      }
    }

    const bufs = subGrid.buildBuffers();
    const normDirLen = Math.hypot(pivotX, pivotY, pivotZ) || 1;
    const outDir = [
      pivotX / normDirLen + (rng() - 0.5) * 0.28,
      pivotY / normDirLen + (rng() - 0.5) * 0.28,
      pivotZ / normDirLen + (rng() - 0.5) * 0.28,
    ];
    const odL = Math.hypot(outDir[0], outDir[1], outDir[2]) || 1;

    pieces.push({
      mesh: bufs.opaque.finalize(),
      role: sites[p].role,
      order: sites[p].order,
      voxelCount: counts[p],
      restOffset: [pivotX, pivotY, pivotZ],
      ejectDir: [outDir[0] / odL, outDir[1] / odL, outDir[2] / odL],
      spinAxis: [rng() - 0.5, rng() - 0.5, rng() - 0.5],
      spinRate:
        sites[p].role === 'core'
          ? 0.04
          : sites[p].role === 'large'
          ? 0.16 + rng() * 0.14
          : sites[p].role === 'medium'
          ? 0.45 + rng() * 0.45
          : 1.1 + rng() * 1.1,
      speedMul:
        sites[p].role === 'core'
          ? 0.12
          : sites[p].role === 'large'
          ? 0.52 + rng() * 0.24
          : sites[p].role === 'medium'
          ? 1.25 + rng() * 0.65
          : 2.4 + rng() * 1.5,
      delayFrac:
        sites[p].role === 'core'
          ? 0.0
          : clamp(sites[p].order * 0.06 + rng() * 0.08, 0, 0.72),
    });
  }

  return {
    pieces,
    radius: Math.max(nx, ny, nz) * 0.45,
  };
}

// Small 2..5 voxel loose rock shard models for instanced extra debris clouds (保持同一 1x1x1 体素尺寸!)
export function buildVoxelShardModels() {
  const specs = [
    // Shard 0: 3x2x4 jagged rock chip
    (g) => {
      g.fillBox(-1, -1, -2, 2, 1, 2, MAT.ROCK_OUTER);
      g.fillBox(0, 0, -1, 2, 2, 1, MAT.ROCK_FRACTURE);
    },
    // Shard 1: 4x3x3 stepped L-chunk
    (g) => {
      g.fillBox(-2, -1, -1, 2, 1, 2, MAT.ROCK_DARK);
      g.fillBox(-1, 1, -2, 1, 2, 1, MAT.ROCK_FRACTURE);
    },
    // Shard 2: 2x2x2 crisp dual-voxel fragment
    (g) => {
      g.fillBox(-1, -1, -1, 1, 1, 1, MAT.ROCK_FRACTURE);
      g.fillBox(0, 0, 0, 2, 1, 1, MAT.ROCK_OUTER);
    },
  ];

  return specs.map((fn) => {
    const g = new VoxelGrid(6, 6, 6, -3, -3, -3);
    fn(g);
    const bufs = g.buildBuffers();
    return bufs.opaque.finalize();
  });
}
