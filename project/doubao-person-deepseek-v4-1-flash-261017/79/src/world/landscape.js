import { PAL, mulberry32, hash01 } from '../core/voxel.js';
import { mountainHeight, riverSDF, ZONES } from './layout.js';
import {
  addPalm, addBroadleaf, addBush, addFlowerBed, addFenceLine, addPalm as _palm, scatterFlowers,
} from './props.js';

function dist2(ax, az, bx, bz) {
  return (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
}

export function buildLandscape(V) {
  const rand = mulberry32(5519);

  // -------------------------------------------------------------------------
  // Low white perimeter fence — opening on the entrance axis
  // -------------------------------------------------------------------------
  const fx = 168, fz = 116;
  addFenceLine(V, -fx, -fz, -fx, fz, { spacing: 4.5, baseY: 0.02, height: 1.2 });
  addFenceLine(V, fx, -fz, fx, fz, { spacing: 4.5, baseY: 0.02, height: 1.2 });
  addFenceLine(V, -fx, -fz, fx, -fz, { spacing: 4.5, baseY: 0.02, height: 1.2 });
  addFenceLine(V, -fx, fz, -18, fz, { spacing: 4.5, baseY: 0.02, height: 1.2 });
  addFenceLine(V, 18, fz, fx, fz, { spacing: 4.5, baseY: 0.02, height: 1.2 });

  // -------------------------------------------------------------------------
  // Coconut palm ring around the park edge
  // -------------------------------------------------------------------------
  let seed = 800;
  for (let z = -108; z <= 108; z += 15) {
    const jitter = (hash01(z, 1) - 0.5) * 2.5;
    addPalm(V, -158 + jitter, z, 0.02, 8.2 + (seed % 3) * 0.8, seed++);
    addPalm(V, 158 - jitter, z, 0.02, 8.4 + (seed % 3) * 0.9, seed++);
    // outer boundary greenery behind fence
    if (z % 30 === 0) {
      addBroadleaf(V, -179, z + 6, -0.02, 5.4, seed++, PAL.leaf, PAL.leafLight);
      addBroadleaf(V, 179, z - 5, -0.02, 5.0, seed++, PAL.leafDark, PAL.green);
    }
  }
  for (let x = -146; x <= 146; x += 16) {
    if (Math.abs(x) < 30) continue;
    addPalm(V, x + (hash01(x, 2) - 0.5) * 2, -108, 0.02, 8.0 + ((x / 16 + 10) % 3) * 0.8, seed++);
  }

  // -------------------------------------------------------------------------
  // Side garden strips outside the river loop
  // -------------------------------------------------------------------------
  for (const sx of [-1, 1]) {
    for (let z = -14; z <= 110; z += 13.5) {
      const x = sx * 139.0;
      const k = Math.round((z + 14) / 13.5);
      if (k % 3 === 0) {
        addPalm(V, x, z, 0.02, 8.6, seed++);
        addFlowerBed(V, x - sx * 5.0, z + 2.0, 3.4, 3.6, 900 + k + (sx > 0 ? 20 : 0), 0.05);
      } else if (k % 3 === 1) {
        addBroadleaf(V, x, z, 0.02, 5.2, seed++, PAL.leaf, PAL.leafLight);
        addBush(V, x + sx * 3.8, 0.05, z - 2.5, 1.8, seed + 4);
      } else {
        addPalm(V, x - sx * 2.4, z, 0.02, 7.4, seed++);
        addBush(V, x + sx * 2.1, 0.05, z + 2.6, 1.6, seed + 7);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Lawn gardens in the four corners of the front row
  // -------------------------------------------------------------------------
  addFlowerBed(V, -149.0, 108.0, 15.0, 6.5, 921, 0.04);
  addFlowerBed(V, 149.0, 108.0, 15.0, 6.5, 922, 0.04);
  addPalm(V, -130.0, 104.5, 0.02, 8.7, 923);
  addPalm(V, -126.0, 113.2, 0.02, 7.8, 924);
  addPalm(V, 132.0, 104.0, 0.02, 8.2, 925);
  addPalm(V, 155.0, 91.5, 0.02, 9.0, 926);
  addFlowerBed(V, -124.0, 118.2, 8.0, 2.0, 927, 0.02);
  addFlowerBed(V, 132.0, 118.2, 8.0, 2.0, 928, 0.02);

  // front garden strips outside the avenue
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 128 + i * 18;
      addPalm(V, sx * (32 + (i % 2) * 7), z, 0.02, 8.8 + (i % 3) * 0.7, seed++);
      addBroadleaf(V, sx * (48 + (i % 3) * 9), z + 7, 0.02, 5.6, seed++, PAL.leaf, PAL.leafLight);
    }
  }

  // -------------------------------------------------------------------------
  // Mountain vegetation — dense tropical trees, shrubs and flowers
  // -------------------------------------------------------------------------
  const blocked = [
    [ZONES.centralTower.x, ZONES.centralTower.z, 13],
    [ZONES.extremeTower.x, ZONES.extremeTower.z, 12],
    [ZONES.familyTower.x, ZONES.familyTower.z, 12],
  ];
  // keep slide corridors visually clear
  const corridorBlocked = (x, z) => {
    if (Math.abs(x) < 4 && z < -45) return true; // central staircase
    if (x > 15 && x < 40 && z > -70 && z < -42) return true; // rainbow run
    if (x > -40 && x < -18 && z > -65 && z < -42) return true; // loop slide
    if (x > -118 && x < -50 && z > -64 && z < -42) return true; // extreme slides area
    if (x > 56 && x < 124 && z > -66 && z < -40) return true; // family slides
    for (const [bx, bz, r] of blocked) {
      if (dist2(x, z, bx, bz) < r * r) return true;
    }
    return false;
  };

  let placed = 0;
  for (let i = 0; i < 240 && placed < 54; i++) {
    const x = (rand() - 0.5) * 268;
    const z = -35 - rand() * 72;
    if (corridorBlocked(x, z)) continue;
    const h = mountainHeight(x, z);
    if (h < 1.5) continue;
    const kind = rand();
    if (kind < 0.48) {
      addBroadleaf(V, x, z, h + 0.2, 3.0 + rand() * 1.8, seed++, rand() > 0.45 ? PAL.leaf : PAL.green, rand() > 0.4 ? PAL.leafLight : PAL.mint);
    } else if (kind < 0.8) {
      addPalm(V, x, z, h + 0.2, 5.0 + rand() * 2.2, seed++);
    } else {
      addBush(V, x, h + 0.25, z, 1.5 + rand() * 1.2, seed++);
    }
    placed++;
  }
  // extra shrubs across the lower slopes
  for (let i = 0; i < 70; i++) {
    const x = (rand() - 0.5) * 270;
    const z = -35 - rand() * 68;
    if (corridorBlocked(x, z)) continue;
    const h = mountainHeight(x, z);
    if (h < 0.75) continue;
    addBush(V, x, h + 0.25, z, 1.1 + rand() * 1.1, seed++);
  }
  // tiny mountain flower clusters
  for (let i = 0; i < 85; i++) {
    const x = (rand() - 0.5) * 265;
    const z = -36 - rand() * 66;
    if (corridorBlocked(x, z)) continue;
    const h = mountainHeight(x, z);
    if (h < 0.75) continue;
    const col = [PAL.pink, PAL.lemon, PAL.coral, PAL.white, PAL.purple][Math.floor(rand() * 5)];
    V.box(x - 0.18, h + 0.25, z - 0.18, x + 0.18, h + 0.62, z + 0.18, PAL.leaf, 'matte');
    V.box(x - 0.32, h + 0.62, z - 0.32, x + 0.32, h + 0.96, z + 0.32, col, 'matte', { jitter: 0.05 });
  }

  // -------------------------------------------------------------------------
  // Some flower beds outside the river front, flanking the bridge approaches
  // -------------------------------------------------------------------------
  addFlowerBed(V, -55.0, 89.0, 2.0, 3.0, 931, 0.14);
  addFlowerBed(V, 55.0, 89.0, 2.0, 3.0, 932, 0.14);
  // sign-friendly leafy corner near the west service building
  addFlowerBed(V, -45.5, 106.2, 3.2, 3.0, 933, 0.16);
  addPalm(V, -45.6, 100.0, 0.14, 8.2, 934);
  addFlowerBed(V, -42.0, 92.5, 2.6, 2.6, 935, 0.16);
  addFlowerBed(V, 43.2, 106.0, 2.6, 3.0, 936, 0.16);
}