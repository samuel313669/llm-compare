import * as THREE from 'three';
import { PAL } from './palette.js';
import { VoxelSpace } from './VoxelSpace.js';
import { buildMeshesFromVoxelSpace } from './materials.js';

// Deterministic hash for natural voxel foliage/decor variation
export function detRand(seed) {
  let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Stamp a lush voxel palm / coconut tree into a 0.25m VoxelSpace
// Returns crown tip position & leaves group if animated sway is handled separately
export function addVoxelPalmTree(vs, cx, baseY, cz, height = 8.5, leanX = 0.6, leanZ = 0.4, seed = 1) {
  const steps = Math.round(height / 0.25);
  let topX = cx;
  let topY = baseY + height;
  let topZ = cz;

  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const x = cx + leanX * t * t;
    const y = baseY + i * 0.25;
    const z = cz + leanZ * t * t;
    const r = t < 0.25 ? 0.5 : 0.35;
    const trunkPal = (i % 3 === 0) ? PAL.WOOD_TRUNK_DARK : PAL.WOOD_TRUNK;
    vs.fillCylinder(x, y, z, r, 0.25, trunkPal);
    if (i === steps - 1) {
      topX = x;
      topY = y + 0.25;
      topZ = z;
    }
  }

  // Coconuts tucked under crown
  for (let k = 0; k < 3; k++) {
    const ang = k * 2.1 + seed;
    vs.setWorld(topX + Math.cos(ang) * 0.45, topY - 0.25, topZ + Math.sin(ang) * 0.45, PAL.WOOD_DARK);
  }

  // Static crown base hub (animated fronds can optionally sway on top or static voxel canopy)
  vs.fillEllipsoid(topX, topY + 0.25, topZ, 0.9, 0.6, 0.9, PAL.PALM_DEEP);

  return { topX, topY, topZ };
}

// Create an animatable voxel palm crown mesh (using VoxelSpace centered at origin) so fronds sway in the breeze!
export function createAnimatedPalmCrownTemplate(materialSet, radius = 3.2) {
  const vs = new VoxelSpace(0.25);
  const fronds = 7;
  for (let f = 0; f < fronds; f++) {
    const ang = (f / fronds) * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const lenSteps = Math.round(radius / 0.25);
    for (let s = 1; s <= lenSteps; s++) {
      const t = s / lenSteps;
      const dist = s * 0.25;
      const archY = Math.sin(t * Math.PI * 0.85) * 1.15 - t * t * 1.45;
      const px = cosA * dist;
      const pz = sinA * dist;
      const pal = t < 0.35 ? PAL.PALM_DEEP : (t < 0.72 ? PAL.PALM_MID : PAL.PALM_SUN);
      vs.setWorld(px, archY, pz, pal);
      // Leaf blade width perpendicular to frond spine
      if (t > 0.2 && t < 0.9) {
        const perpX = -sinA * 0.32;
        const perpZ = cosA * 0.32;
        vs.setWorld(px + perpX, archY - 0.15, pz + perpZ, pal);
        vs.setWorld(px - perpX, archY - 0.15, pz - perpZ, pal);
      }
    }
  }
  return buildMeshesFromVoxelSpace(vs, materialSet, { name: 'palm-crown-template' });
}

// Stamp a lush voxel tropical bush / flower bed cluster
export function addVoxelFoliageCluster(vs, cx, baseY, cz, rx = 1.6, ry = 1.2, rz = 1.6, seed = 1, withFlowers = true) {
  vs.fillEllipsoid(cx, baseY + ry * 0.55, cz, rx, ry, rz, (ix, iy, iz, ny) => {
    const n = detRand(ix * 13 + iy * 7 + iz * 19 + seed);
    if (withFlowers && ny > 0.35 && n > 0.86) {
      const fc = [PAL.FLOWER_PINK, PAL.FLOWER_YELLOW, PAL.FLOWER_CORAL, PAL.FLOWER_LAVENDER];
      return fc[Math.floor(n * 37) % fc.length];
    }
    if (ny > 0.35) return PAL.GRASS_SUN;
    if (ny > -0.1) return PAL.PALM_MID;
    return PAL.BUSH_TEAL;
  });
}

// Stamp a voxel sun umbrella + two loungers (for beach, terrace, hot springs)
export function addVoxelUmbrellaSet(vs, cx, baseY, cz, canopyPal, withLoungers = true, facingZ = 1) {
  // Umbrella pole (0.25m or centered pole)
  vs.fillBox(cx - 0.125, baseY, cz - 0.125, cx + 0.125, baseY + 2.5, cz + 0.125, PAL.WHITE_WARM);

  // Voxel octagon-stepped parasol canopy at y = baseY + 2.5
  const rMax = 1.75;
  for (let dx = -7; dx <= 7; dx++) {
    for (let dz = -7; dz <= 7; dz++) {
      const wx = dx * 0.25;
      const wz = dz * 0.25;
      const d = Math.sqrt(wx * wx + wz * wz);
      if (d <= rMax) {
        const drop = d > 1.2 ? -0.5 : (d > 0.6 ? -0.25 : 0);
        const stripe = ((Math.atan2(wz, wx) + Math.PI) / (Math.PI / 4)) | 0;
        const pal = stripe % 2 === 0 ? canopyPal : PAL.WHITE_WARM;
        vs.setWorld(cx + wx, baseY + 2.5 + drop, cz + wz, pal);
      }
    }
  }

  if (withLoungers) {
    for (const side of [-1.05, 1.05]) {
      const lx = cx + side;
      const lz = cz + facingZ * 0.35;
      // Frame + white cushion + angled headrest
      vs.fillBox(lx - 0.375, baseY, lz - 1.0, lx + 0.375, baseY + 0.25, lz + 1.0, PAL.WHITE_WARM);
      vs.fillBox(lx - 0.375, baseY + 0.25, lz - 0.875, lx + 0.375, baseY + 0.5, lz + 0.875, PAL.SKY_ICE);
      // Raised backrest
      const backZ = facingZ > 0 ? lz - 0.75 : lz + 0.5;
      vs.fillBox(lx - 0.375, baseY + 0.5, backZ, lx + 0.375, baseY + 0.85, backZ + 0.375, canopyPal);
    }
  }
}

// Stamp a private poolside cabana with wooden deck, posts, alternating roof, and white curtains
export function addVoxelCabana(vs, cx, baseY, cz, roofPal, openSide = 'z+') {
  const hw = 2.0;
  const hd = 2.0;
  // Raised timber deck
  vs.fillBox(cx - hw, baseY, cz - hd, cx + hw, baseY + 0.25, cz + hd, PAL.WOOD_WARM);
  // 4 corner posts
  for (const px of [cx - hw + 0.25, cx + hw - 0.5]) {
    for (const pz of [cz - hd + 0.25, cz + hd - 0.5]) {
      vs.fillBox(px, baseY + 0.25, pz, px + 0.25, baseY + 2.75, pz + 0.25, PAL.WHITE_WARM);
    }
  }
  // Stepped hipped roof
  vs.fillBox(cx - hw - 0.25, baseY + 2.75, cz - hd - 0.25, cx + hw + 0.25, baseY + 3.0, cz + hd + 0.25, roofPal);
  vs.fillBox(cx - hw + 0.25, baseY + 3.0, cz - hd + 0.25, cx + hw - 0.25, baseY + 3.25, cz + hd - 0.25, PAL.WHITE_WARM);
  vs.fillBox(cx - hw + 0.75, baseY + 3.25, cz - hd + 0.75, cx + hw - 0.75, baseY + 3.5, cz + hd - 0.75, roofPal);

  // Back wall curtain & side gathered white drapes
  if (openSide === 'z+') {
    vs.fillBox(cx - hw + 0.25, baseY + 0.5, cz - hd + 0.25, cx + hw - 0.25, baseY + 2.75, cz - hd + 0.5, PAL.WHITE_WARM);
  } else if (openSide === 'x+') {
    vs.fillBox(cx - hw + 0.25, baseY + 0.5, cz - hd + 0.25, cx - hw + 0.5, baseY + 2.75, cz + hd - 0.25, PAL.WHITE_WARM);
  } else {
    vs.fillBox(cx + hw - 0.5, baseY + 0.5, cz - hd + 0.25, cx + hw - 0.25, baseY + 2.75, cz + hd - 0.25, PAL.WHITE_WARM);
  }

  // Interior twin daybeds + small table
  vs.fillBox(cx - 1.25, baseY + 0.25, cz - 0.75, cx - 0.5, baseY + 0.65, cz + 1.0, PAL.SKY_ICE);
  vs.fillBox(cx + 0.5, baseY + 0.25, cz - 0.75, cx + 1.25, baseY + 0.65, cz + 1.0, PAL.SKY_ICE);
  vs.fillBox(cx - 0.25, baseY + 0.25, cz - 0.25, cx + 0.25, baseY + 0.65, cz + 0.25, PAL.WOOD_LIGHT);
}

// Create reusable voxel meshes for animated floating tubes, rafts, mats, and boats!
export function createVoxelFloatMeshes(materialSet) {
  const buildRing = (outerR, innerR, height, palMain, palStripe) => {
    const vs = new VoxelSpace(0.125); // 0.125m crisp detail voxels for ride vehicles!
    const rOutSq = outerR * outerR;
    const rInSq = innerR * innerR;
    const steps = Math.ceil(outerR / 0.125);
    const hSteps = Math.max(2, Math.round(height / 0.125));
    for (let iy = 0; iy < hSteps; iy++) {
      const y = iy * 0.125;
      for (let dz = -steps; dz <= steps; dz++) {
        for (let dx = -steps; dx <= steps; dx++) {
          const x = dx * 0.125;
          const z = dz * 0.125;
          const d2 = x * x + z * z;
          if (d2 <= rOutSq && d2 >= rInSq) {
            // Round top/bottom profile on outer rim
            const midD = (outerR + innerR) * 0.5;
            const tubeR = (outerR - innerR) * 0.5;
            const dFromCenter = Math.abs(Math.sqrt(d2) - midD);
            const ny = (y + 0.0625 - height * 0.5) / (height * 0.5);
            if ((dFromCenter / tubeR) ** 2 + ny * ny <= 1.15) {
              const ang = Math.atan2(z, x);
              const pal = Math.abs(Math.sin(ang * 2)) > 0.72 ? palStripe : palMain;
              vs.setWorld(x, y, z, pal);
            }
          }
        }
      }
    }
    return buildMeshesFromVoxelSpace(vs, materialSet, { name: 'float-ring' });
  };

  const buildDoubleTube = (palMain, palStripe) => {
    const vs = new VoxelSpace(0.125);
    for (const cz of [-0.42, 0.42]) {
      for (let iy = 0; iy < 4; iy++) {
        for (let dz = -5; dz <= 5; dz++) {
          for (let dx = -5; dx <= 5; dx++) {
            const x = dx * 0.125;
            const z = dz * 0.125;
            const d = Math.sqrt(x * x + z * z);
            if (d <= 0.55 && d >= 0.20) {
              const pal = (iy === 3 && Math.abs(dx) < 2) ? palStripe : palMain;
              vs.setWorld(x, iy * 0.125, cz + z, pal);
            }
          }
        }
      }
    }
    return buildMeshesFromVoxelSpace(vs, materialSet, { name: 'double-tube' });
  };

  const buildFamilyRaft = (palMain, palAccent) => {
    const vs = new VoxelSpace(0.25);
    // 4-seat circular family raft ~2.5m diameter with raised walls & yellow floor
    vs.fillCylinder(0, 0, 0, 1.35, 0.25, palAccent);
    vs.fillCylinder(0, 0.25, 0, 1.45, 0.5, palMain, true, 0.95);
    // 4 handle seats around perimeter
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5 + Math.PI * 0.25;
      vs.setWorld(Math.cos(a) * 1.2, 0.75, Math.sin(a) * 1.2, PAL.WHITE_WARM);
    }
    return buildMeshesFromVoxelSpace(vs, materialSet, { name: 'family-raft' });
  };

  const buildMat = (palMain) => {
    const vs = new VoxelSpace(0.125);
    // Foam racing mat (0.75m wide x 1.375m long) with upturned nose & side handles
    vs.fillBox(-0.375, 0, -0.625, 0.375, 0.125, 0.625, palMain);
    vs.fillBox(-0.375, 0.125, 0.375, 0.375, 0.25, 0.75, PAL.WHITE_WARM);
    vs.setWorld(-0.375, 0.25, 0.375, PAL.GRAY_LIGHT);
    vs.setWorld(0.25, 0.25, 0.375, PAL.GRAY_LIGHT);
    return buildMeshesFromVoxelSpace(vs, materialSet, { name: 'racing-mat' });
  };

  const buildPoolFloatBed = (palMain) => {
    const vs = new VoxelSpace(0.125);
    vs.fillBox(-0.625, 0, -1.0, 0.625, 0.125, 1.0, palMain);
    vs.fillBox(-0.625, 0.125, -1.0, 0.625, 0.25, -0.625, PAL.WHITE_WARM);
    return buildMeshesFromVoxelSpace(vs, materialSet, { name: 'float-bed' });
  };

  return {
    rings: [
      buildRing(0.62, 0.24, 0.42, PAL.SLIDE_YELLOW, PAL.WHITE_WARM),
      buildRing(0.62, 0.24, 0.42, PAL.SLIDE_PINK, PAL.WHITE_WARM),
      buildRing(0.62, 0.24, 0.42, PAL.SLIDE_SKY, PAL.WHITE_WARM),
      buildRing(0.62, 0.24, 0.42, PAL.SLIDE_MINT, PAL.WHITE_WARM),
      buildRing(0.62, 0.24, 0.42, PAL.SLIDE_ORANGE, PAL.WHITE_WARM),
      buildRing(0.62, 0.24, 0.42, PAL.SLIDE_LAVENDER, PAL.WHITE_WARM),
    ],
    doubleTubes: [
      buildDoubleTube(PAL.SLIDE_SKY, PAL.SLIDE_YELLOW),
      buildDoubleTube(PAL.SLIDE_PINK, PAL.WHITE_WARM),
      buildDoubleTube(PAL.SLIDE_MINT, PAL.SLIDE_YELLOW),
    ],
    familyRafts: [
      buildFamilyRaft(PAL.SLIDE_YELLOW, PAL.SLIDE_SKY),
      buildFamilyRaft(PAL.SLIDE_SKY, PAL.SLIDE_MINT),
      buildFamilyRaft(PAL.SLIDE_PINK, PAL.SLIDE_YELLOW),
    ],
    mats: [
      buildMat(PAL.SLIDE_CORAL),
      buildMat(PAL.SLIDE_ORANGE),
      buildMat(PAL.SLIDE_YELLOW),
      buildMat(PAL.SLIDE_GREEN),
      buildMat(PAL.SLIDE_SKY),
      buildMat(PAL.SLIDE_LAVENDER),
    ],
    floatBeds: [
      buildPoolFloatBed(PAL.SLIDE_PINK),
      buildPoolFloatBed(PAL.SLIDE_MINT),
      buildPoolFloatBed(PAL.SLIDE_YELLOW),
    ],
  };
}
