// True 1.0-Unit Voxel Asteroids with Pre-Cleaved Multi-Piece Stepped Fracture Geometry!
// Every asteroid is sculpted in a true SparseVoxelGrid with stratified rock layers,
// jagged overhangs, concave crevices, and hollow pass-through arches/caverns.
// Hero target asteroids are partitioned along jagged stepped fault planes into:
//   - 2 Massive Major Halves (split cleanly by spinal beam / missile impact)
//   - 7 Medium Tumbling Blocks (sheared along crater rims & ridges by pulse/missiles)
//   - 14 Small Scattering Voxel Shards (2..6 voxels across)
// Before impact (t < tHit), all pieces interlock seamlessly at offset (0,0,0) as one
// unbroken rock. On cleavage, exposed inner stepped voxel faces carry MAT_ID.ROCK_FRACTURE
// (flag=1) so the shader ignites them molten orange-white and cools them realistically!

import { SparseVoxelGrid } from '../voxel.js';
import { MAT_ID } from '../palette.js';
import { fbm3, createRng, v3Norm, v3Dot } from '../math.js';

function sculptHeroAsteroid({
  seed,
  sx,
  sy,
  sz,
  rx,
  ry,
  rz,
  numMedium = 7,
  numSmall = 14,
  cleaveNormal = [0.78, 0.42, -0.46],
  hollowArch = false,
}) {
  const rng = createRng(seed);
  const ox = -Math.floor(sx / 2);
  const oy = -Math.floor(sy / 2);
  const oz = -Math.floor(sz / 2);
  const grid = new SparseVoxelGrid(sx, sy, sz, ox, oy, oz);
  const cn = v3Norm(cleaveNormal);

  // Seed medium & small fracture cluster centers near the outer shell / front impact hemisphere
  const smallCenters = [];
  for (let i = 0; i < numMedium; i++) {
    const a = (i / numMedium) * Math.PI * 2 + rng() * 0.5;
    const el = (rng() - 0.5) * 1.3;
    const rad = 0.62 + rng() * 0.25;
    smallCenters.push({
      pieceId: 2 + i,
      cx: Math.cos(a) * Math.cos(el) * rx * rad,
      cy: Math.sin(el) * ry * rad,
      cz: Math.sin(a) * Math.cos(el) * rz * rad,
      radius: 9 + rng() * 5,
      sizeClass: 'medium',
    });
  }
  for (let i = 0; i < numSmall; i++) {
    const a = (i / numSmall) * Math.PI * 2 + rng() * 0.8;
    const el = (rng() - 0.5) * 1.5;
    const rad = 0.55 + rng() * 0.36;
    smallCenters.push({
      pieceId: 2 + numMedium + i,
      cx: Math.cos(a) * Math.cos(el) * rx * rad,
      cy: Math.sin(el) * ry * rad,
      cz: Math.sin(a) * Math.cos(el) * rz * rad,
      radius: 3.4 + rng() * 2.8,
      sizeClass: 'small',
    });
  }

  const totalPieces = 2 + numMedium + numSmall;
  const sumX = new Float64Array(totalPieces);
  const sumY = new Float64Array(totalPieces);
  const sumZ = new Float64Array(totalPieces);
  const counts = new Uint32Array(totalPieces);
  const pMinX = new Int32Array(totalPieces).fill(sx);
  const pMinY = new Int32Array(totalPieces).fill(sy);
  const pMinZ = new Int32Array(totalPieces).fill(sz);
  const pMaxX = new Int32Array(totalPieces).fill(-1);
  const pMaxY = new Int32Array(totalPieces).fill(-1);
  const pMaxZ = new Int32Array(totalPieces).fill(-1);

  const fSeedX = rng() * 50, fSeedY = rng() * 50, fSeedZ = rng() * 50;
  const invRx = 1 / rx, invRy = 1 / ry, invRz = 1 / rz;
  const scLen = smallCenters.length;

  for (let iz = 0; iz < sz; iz++) {
    const wz = iz + oz;
    const nz2 = (wz * invRz) * (wz * invRz);
    if (nz2 > 1.70) continue;
    for (let iy = 0; iy < sy; iy++) {
      const wy = iy + oy;
      const nyz2 = nz2 + (wy * invRy) * (wy * invRy);
      if (nyz2 > 1.70) continue;
      for (let ix = 0; ix < sx; ix++) {
        const wx = ix + ox;
        const baseR2 = nyz2 + (wx * invRx) * (wx * invRx);
        if (baseR2 > 1.65) continue;
        const baseR = Math.sqrt(baseR2);

        const nCoarse = fbm3((wx + fSeedX) * 0.055, (wy + fSeedY) * 0.055, (wz + fSeedZ) * 0.055, 2);
        const nDetail = fbm3((wx + fSeedX) * 0.14, (wy + fSeedY) * 0.14, (wz + fSeedZ) * 0.14, 1);
        // Layered geological terrace shelves & concave fissures
        const strata = Math.sin(wy * 0.24 + nCoarse * 4.2) * 0.075;
        const crevice = Math.abs(nCoarse - 0.50);
        const fissureCut = crevice < 0.048 ? (0.048 - crevice) * 3.8 : 0;

        const surf = baseR - (nCoarse - 0.5) * 0.58 - (nDetail - 0.5) * 0.22 + strata + fissureCut;
        if (surf > 0.94) continue;

        // Optional through-going hollow cavern / dramatic rock arch!
        if (hollowArch) {
          const dxA = (wx - 5) / (rx * 0.30);
          const dyA = (wy + 4) / (ry * 0.26);
          const archDist = Math.hypot(dxA, dyA) + (nDetail - 0.5) * 0.35;
          if (archDist < 0.82) continue;
        }

        // Stratified rock material assignment
        let matId = MAT_ID.ROCK_MID;
        const layerVal = wy * 0.11 + nCoarse * 3.0 + nDetail * 1.2;
        if (crevice < 0.075) matId = MAT_ID.ROCK_DARK;
        else if (nDetail > 0.67 && nCoarse > 0.52) matId = MAT_ID.ROCK_ORE;
        else if (Math.sin(layerVal) > 0.32) matId = MAT_ID.ROCK_LIGHT;
        else if (Math.sin(layerVal) < -0.42) matId = MAT_ID.ROCK_DARK;

        // Assign fracture piece ID along jagged stepped fault plane + crater/rim clusters
        const faultWarp = (nCoarse - 0.5) * 14.0 + (nDetail - 0.5) * 5.0;
        const faultSigned = wx * cn[0] + wy * cn[1] + wz * cn[2] + faultWarp;
        let pid = faultSigned >= 0 ? 0 : 1;

        for (let c = scLen - 1; c >= 0; c--) {
          const sc = smallCenters[c];
          const dx = wx - sc.cx, dy = wy - sc.cy, dz = wz - sc.cz;
          const rad = sc.radius * (0.78 + nDetail * 0.45);
          if (dx * dx + dy * dy + dz * dz < rad * rad) {
            pid = sc.pieceId;
            break;
          }
        }

        grid.set(ix, iy, iz, matId, pid);
        sumX[pid] += wx + 0.5;
        sumY[pid] += wy + 0.5;
        sumZ[pid] += wz + 0.5;
        counts[pid]++;
        if (ix < pMinX[pid]) pMinX[pid] = ix;
        if (iy < pMinY[pid]) pMinY[pid] = iy;
        if (iz < pMinZ[pid]) pMinZ[pid] = iz;
        if (ix > pMaxX[pid]) pMaxX[pid] = ix;
        if (iy > pMaxY[pid]) pMaxY[pid] = iy;
        if (iz > pMaxZ[pid]) pMaxZ[pid] = iz;
      }
    }
  }

  // Greedy-mesh each fracture piece strictly inside its tight bounding box!
  const pieces = [];
  for (let pid = 0; pid < totalPieces; pid++) {
    if (counts[pid] < 4) continue;
    const cx = sumX[pid] / counts[pid];
    const cy = sumY[pid] / counts[pid];
    const cz = sumZ[pid] / counts[pid];
    const bounds = [pMinX[pid], pMinY[pid], pMinZ[pid], pMaxX[pid], pMaxY[pid], pMaxZ[pid]];
    const mesh = grid.buildMesh(pid, MAT_ID.ROCK_FRACTURE, [cx, cy, cz], bounds);
    if (!mesh.opaque) continue;

    // Determine deterministic separation velocity & tumble axis per piece
    const isMajor = pid < 2;
    const isMedium = pid >= 2 && pid < 2 + numMedium;
    let outDir;
    if (isMajor) {
      outDir = pid === 0 ? [cn[0], cn[1], cn[2]] : [-cn[0], -cn[1], -cn[2]];
    } else {
      const radial = v3Norm([cx + (rng() - 0.5) * 8, cy + (rng() - 0.5) * 8, cz + (rng() - 0.5) * 8]);
      const sideSign = v3Dot(radial, cn) >= 0 ? 1 : -1;
      outDir = v3Norm([
        radial[0] * 0.72 + cn[0] * sideSign * 0.28,
        radial[1] * 0.72 + cn[1] * sideSign * 0.28,
        radial[2] * 0.72 + cn[2] * sideSign * 0.28,
      ]);
    }

    const speed = isMajor
      ? (14 + rng() * 6)
      : isMedium
      ? (24 + rng() * 18)
      : (40 + rng() * 34);

    const spinAxis = v3Norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
    const spinSpeed = isMajor
      ? (0.12 + rng() * 0.14)
      : isMedium
      ? (0.55 + rng() * 0.65)
      : (1.4 + rng() * 1.8);

    // Slight stagger delay: crater shards pop slightly earlier/later for natural layered breakup
    const delay = isMajor ? 0.18 : isMedium ? (0.08 + rng() * 0.35) : (rng() * 0.28);

    pieces.push({
      pieceId: pid,
      sizeClass: isMajor ? 'major' : isMedium ? 'medium' : 'small',
      localCentroid: [cx, cy, cz],
      vel: [outDir[0] * speed, outDir[1] * speed, outDir[2] * speed],
      spinAxis,
      spinSpeed,
      delay,
      mesh,
    });
  }

  return { pieces };
}

function sculptAmbientRock(seed, sx, sy, sz, rx, ry, rz) {
  const rng = createRng(seed);
  const ox = -Math.floor(sx / 2);
  const oy = -Math.floor(sy / 2);
  const oz = -Math.floor(sz / 2);
  const grid = new SparseVoxelGrid(sx, sy, sz, ox, oy, oz);
  const fSeedX = rng() * 40, fSeedY = rng() * 40, fSeedZ = rng() * 40;
  const invRx = 1 / rx, invRy = 1 / ry, invRz = 1 / rz;

  for (let iz = 0; iz < sz; iz++) {
    const wz = iz + oz;
    const nz2 = (wz * invRz) * (wz * invRz);
    if (nz2 > 1.65) continue;
    for (let iy = 0; iy < sy; iy++) {
      const wy = iy + oy;
      const nyz2 = nz2 + (wy * invRy) * (wy * invRy);
      if (nyz2 > 1.65) continue;
      for (let ix = 0; ix < sx; ix++) {
        const wx = ix + ox;
        const baseR2 = nyz2 + (wx * invRx) * (wx * invRx);
        if (baseR2 > 1.62) continue;
        const baseR = Math.sqrt(baseR2);
        const n1 = fbm3((wx + fSeedX) * 0.08, (wy + fSeedY) * 0.08, (wz + fSeedZ) * 0.08, 2);
        const n2 = fbm3((wx + fSeedX) * 0.18, (wy + fSeedY) * 0.18, (wz + fSeedZ) * 0.18, 1);
        const surf = baseR - (n1 - 0.5) * 0.56 - (n2 - 0.5) * 0.20 + Math.sin(wy * 0.3) * 0.06;
        if (surf > 0.92) continue;

        let matId = MAT_ID.ROCK_MID;
        if (n2 > 0.66) matId = MAT_ID.ROCK_ORE;
        else if (n1 > 0.56) matId = MAT_ID.ROCK_LIGHT;
        else if (n1 < 0.38) matId = MAT_ID.ROCK_DARK;
        grid.set(ix, iy, iz, matId, 0);
      }
    }
  }
  return grid.buildMesh(-1);
}

export function buildAllAsteroids() {
  // Hero Asteroid Alpha: Primary target of Flagship Spinal Beam Cannon!
  // Features a dramatic hollow rock arch and clean stepped cleave plane right across beam axis.
  const heroAlpha = sculptHeroAsteroid({
    seed: 7401,
    sx: 76, sy: 64, sz: 72,
    rx: 32, ry: 26, rz: 30,
    numMedium: 7,
    numSmall: 14,
    cleaveNormal: [0.82, 0.45, -0.35],
    hollowArch: true,
  });

  // Hero Asteroid Beta: Primary target of Flagship Pulse Turrets & Escort CIWS!
  const heroBeta = sculptHeroAsteroid({
    seed: 7402,
    sx: 58, sy: 52, sz: 56,
    rx: 24, ry: 21, rz: 23,
    numMedium: 6,
    numSmall: 14,
    cleaveNormal: [-0.60, 0.72, 0.34],
    hollowArch: false,
  });

  // Hero Asteroid Gamma: Primary target of Vanguard Missile Salvo delayed detonation!
  const heroGamma = sculptHeroAsteroid({
    seed: 7403,
    sx: 68, sy: 58, sz: 64,
    rx: 28, ry: 24, rz: 27,
    numMedium: 8,
    numSmall: 14,
    cleaveNormal: [0.35, -0.78, 0.52],
    hollowArch: true,
  });

  // Ambient unhit companion rocks in the cluster (layered occlusion & parallax)
  const ambientLarge = sculptAmbientRock(7411, 44, 38, 42, 18, 15, 17);
  const ambientSmall = sculptAmbientRock(7412, 26, 22, 26, 10, 9, 10);

  return {
    heroAlpha,
    heroBeta,
    heroGamma,
    ambientLarge,
    ambientSmall,
  };
}
