import { PAL, mulberry32, hash01 } from '../core/voxel.js';

const LEAF_COLS = [PAL.leaf, PAL.leafLight, PAL.leafDark, PAL.leafDeep, PAL.green];

export function q(v, step = 0.25) {
  return Math.round(v / step) * step;
}

/** Classic voxel coconut palm with stair-stepped curved trunk and block fronds. */
export function addPalm(V, x, z, baseY = 0, height = 8, seed = 1) {
  const rand = mulberry32(seed * 733 + 17);
  const leanAngle = rand() * Math.PI * 2;
  const leanAmt = 0.8 + rand() * 1.4;
  const segs = Math.max(6, Math.round(height / 1.05));
  const segH = height / segs;
  let tx = x;
  let tz = z;
  for (let i = 0; i < segs; i++) {
    const f = i / segs;
    tx = x + Math.cos(leanAngle) * leanAmt * f * f;
    tz = z + Math.sin(leanAngle) * leanAmt * f * f;
    const w = 0.58 - f * 0.16;
    const col = i % 2 === 0 ? PAL.wood : PAL.woodDark;
    V.box(tx - w / 2, baseY + i * segH, tz - w / 2, tx + w / 2, baseY + (i + 1) * segH + 0.02, tz + w / 2, col, 'matte', { noBottom: true });
  }
  const crownY = baseY + height + 0.15;
  // coconuts
  for (let i = 0; i < 3; i++) {
    const a = rand() * Math.PI * 2;
    V.vox(tx + Math.cos(a) * 0.55, crownY - 0.4, tz + Math.sin(a) * 0.55, 0xb57a48, 'matte', 0.45);
  }
  // fronds — eight directions, each a stepped arc of flat voxel leaf pads
  const fronds = 8;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + rand() * 0.28;
    const len = 3.0 + rand() * 1.2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const steps = 5;
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      const px = tx + dx * len * u;
      const pz = tz + dz * len * u;
      const droop = 0.25 + u * u * 1.55;
      const py = crownY + 0.35 - droop;
      const w = (0.95 - u * 0.4) * 1.25;
      const col = LEAF_COLS[(f + s + (rand() > 0.7 ? 1 : 0)) % LEAF_COLS.length];
      // axis-aligned voxel pad, slightly wider perpendicular to frond
      const sx = Math.max(0.5, Math.abs(dx) > Math.abs(dz) ? 1.15 : w);
      const sz = Math.max(0.5, Math.abs(dx) > Math.abs(dz) ? w : 1.15);
      V.box(px - sx / 2, py, pz - sz / 2, px + sx / 2, py + 0.24, pz + sz / 2, col, 'matte', { jitter: 0.06 });
      // side leaflets
      if (s >= 2 && s <= 4) {
        const cross = 0.55;
        const ox = -dz * cross;
        const oz = dx * cross;
        V.box(px + ox - w / 2, py - 0.12, pz + oz - w / 2, px + ox + w / 2, py + 0.1, pz + oz + w / 2, col, 'matte', { jitter: 0.06 });
        V.box(px - ox - w / 2, py - 0.12, pz - oz - w / 2, px - ox + w / 2, py + 0.1, pz - oz + w / 2, col, 'matte', { jitter: 0.06 });
      }
    }
  }
}

/** Compact round tropical tree for hills and gardens. */
export function addBroadleaf(V, x, z, baseY = 0, height = 4.2, seed = 1, colA = PAL.leaf, colB = PAL.leafLight) {
  const rand = mulberry32(seed * 131 + 5);
  const trunkH = height * 0.45;
  V.box(x - 0.3, baseY, z - 0.3, x + 0.3, baseY + trunkH, z + 0.3, PAL.woodDark, 'matte');
  const cy = baseY + trunkH + height * 0.25;
  const blobs = 5;
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + rand();
    const r = i === 0 ? 0 : 0.9 + rand() * 0.55;
    const w = 1.55 + rand() * 0.8;
    const h = 1.35 + rand() * 0.65;
    const bx = x + Math.cos(a) * r;
    const bz = z + Math.sin(a) * r;
    const by = cy + (i === 0 ? 0.7 : (rand() - 0.5) * 0.7);
    const col = (i % 2 === 0 ? colA : colB);
    V.box(bx - w / 2, by - h / 2, bz - w / 2, bx + w / 2, by + h / 2, bz + w / 2, col, 'matte', { jitter: 0.07 });
    V.box(bx - w * 0.32, by + h / 2, bz - w * 0.32, bx + w * 0.32, by + h / 2 + 0.35, bz + w * 0.32, PAL.leafLight, 'matte', { jitter: 0.06 });
  }
}

export function addBush(V, x, y, z, size = 1.0, seed = 1) {
  const rand = mulberry32(seed * 397);
  const cols = [PAL.leaf, PAL.leafDark, PAL.leafLight, PAL.green];
  for (let i = 0; i < 3; i++) {
    const s = size * (0.65 + rand() * 0.45);
    const ox = (rand() - 0.5) * size * 0.9;
    const oz = (rand() - 0.5) * size * 0.9;
    const h = s * (0.7 + rand() * 0.4);
    V.box(x + ox - s / 2, y, z + oz - s / 2, x + ox + s / 2, y + h, z + oz + s / 2, cols[Math.floor(rand() * cols.length)], 'matte', { jitter: 0.05 });
  }
}

export function addFlowerBed(V, cx, cz, w, d, seed = 1, baseY = 0.1, frameCol = PAL.white) {
  const rand = mulberry32(seed * 211 + 9);
  V.box(cx - w / 2, baseY, cz - d / 2, cx + w / 2, baseY + 0.32, cz + d / 2, frameCol, 'matte');
  V.box(cx - w / 2 + 0.3, baseY + 0.32, cz - d / 2 + 0.3, cx + w / 2 - 0.3, baseY + 0.44, cz + d / 2 - 0.3, 0x8b6a4c, 'matte', { noBottom: true });
  const cols = [PAL.pink, PAL.lemon, PAL.coral, PAL.purple, PAL.white, PAL.sakura, PAL.orange];
  const nx = Math.max(2, Math.floor((w - 0.8) / 0.75));
  const nz = Math.max(1, Math.floor((d - 0.8) / 0.75));
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      if (rand() < 0.15) continue;
      const fx = cx - w / 2 + 0.65 + ix * ((w - 1.3) / Math.max(1, nx - 1));
      const fz = cz - d / 2 + 0.65 + iz * ((d - 1.3) / Math.max(1, nz - 1));
      const col = cols[Math.floor(rand() * cols.length)];
      const h = 0.35 + rand() * 0.45;
      V.box(fx - 0.16, baseY + 0.44, fz - 0.16, fx + 0.16, baseY + 0.44 + h * 0.6, fz + 0.16, PAL.leaf, 'matte');
      V.box(fx - 0.24, baseY + 0.44 + h * 0.6, fz - 0.24, fx + 0.24, baseY + 0.44 + h, fz + 0.24, col, 'matte', { jitter: 0.05 });
    }
  }
}

export function addBench(V, x, z, orient = 'x', baseY = 0.14, color = PAL.woodLight) {
  if (orient === 'x') {
    V.box(x - 1.1, baseY + 0.38, z - 0.36, x + 1.1, baseY + 0.52, z + 0.36, color, 'matte');
    for (let k = 0; k < 3; k++) {
      V.box(x - 1.15, baseY + 0.55 + k * 0.24, z + 0.32, x + 1.15, baseY + 0.63 + k * 0.24, z + 0.46, color, 'matte');
    }
    V.box(x - 1.0, baseY, z - 0.3, x - 0.78, baseY + 0.38, z + 0.3, PAL.white, 'matte');
    V.box(x + 0.78, baseY, z - 0.3, x + 1.0, baseY + 0.38, z + 0.3, PAL.white, 'matte');
    V.box(x - 1.0, baseY + 0.38, z + 0.26, x - 0.78, baseY + 1.12, z + 0.46, PAL.white, 'matte');
    V.box(x + 0.78, baseY + 0.38, z + 0.26, x + 1.0, baseY + 1.12, z + 0.46, PAL.white, 'matte');
  } else {
    V.box(x - 0.36, baseY + 0.38, z - 1.1, x + 0.36, baseY + 0.52, z + 1.1, color, 'matte');
    for (let k = 0; k < 3; k++) {
      V.box(x + 0.32, baseY + 0.55 + k * 0.24, z - 1.15, x + 0.46, baseY + 0.63 + k * 0.24, z + 1.15, color, 'matte');
    }
    V.box(x - 0.3, baseY, z - 1.0, x + 0.3, baseY + 0.38, z - 0.78, PAL.white, 'matte');
    V.box(x - 0.3, baseY, z + 0.78, x + 0.3, baseY + 0.38, z + 1.0, PAL.white, 'matte');
    V.box(x + 0.26, baseY + 0.38, z - 1.0, x + 0.46, baseY + 1.12, z - 0.78, PAL.white, 'matte');
    V.box(x + 0.26, baseY + 0.38, z + 0.78, x + 0.46, baseY + 1.12, z + 1.0, PAL.white, 'matte');
  }
}

export function addLamp(V, x, z, baseY = 0.1, h = 4.2, lit = true) {
  V.box(x - 0.13, baseY, z - 0.13, x + 0.13, baseY + h, z + 0.13, PAL.white, 'metal');
  V.box(x - 0.28, baseY, z - 0.28, x + 0.28, baseY + 0.28, z + 0.28, PAL.sky, 'gloss');
  V.box(x - 0.38, baseY + h, z - 0.38, x + 0.38, baseY + h + 0.72, z + 0.38, lit ? 0xfff7cc : PAL.skyPale, lit ? 'emissive' : 'glass');
  V.box(x - 0.48, baseY + h + 0.72, z - 0.48, x + 0.48, baseY + h + 0.9, z + 0.48, PAL.sky, 'gloss');
  V.box(x - 0.2, baseY + h + 0.9, z - 0.2, x + 0.2, baseY + h + 1.1, z + 0.2, PAL.white, 'matte');
}

export function addUmbrella(V, x, z, baseY = 0.15, color = PAL.sky, poleH = 2.7, radius = 1.8) {
  V.box(x - 0.09, baseY, z - 0.09, x + 0.09, baseY + poleH, z + 0.09, PAL.white, 'metal');
  V.box(x - 0.35, baseY, z - 0.35, x + 0.35, baseY + 0.18, z + 0.35, PAL.chrome, 'matte');
  const tiers = [
    [radius * 2.0, 0.0, 0.22, color === PAL.white ? PAL.sandLight : PAL.white],
    [radius * 1.62, 0.22, 0.24, color],
    [radius * 1.16, 0.46, 0.24, color === PAL.white ? PAL.skyPale : PAL.white],
    [radius * 0.62, 0.7, 0.26, color],
  ];
  for (const [w, dy, h, col] of tiers) {
    V.box(x - w / 2, baseY + poleH - 0.28 + dy, z - w / 2, x + w / 2, baseY + poleH - 0.28 + dy + h, z + w / 2, col, 'matte', { jitter: 0.02 });
  }
  V.box(x - 0.14, baseY + poleH + 0.96, z - 0.14, x + 0.14, baseY + poleH + 1.22, z + 0.14, PAL.white, 'gloss');
}

export function addLounger(V, x, z, orient = 'z', baseY = 0.15, cushion = PAL.sky) {
  const frame = PAL.white;
  if (orient === 'z') {
    V.box(x - 0.55, baseY + 0.18, z - 1.05, x + 0.55, baseY + 0.36, z + 1.05, frame, 'matte');
    V.box(x - 0.46, baseY + 0.36, z - 0.95, x + 0.46, baseY + 0.48, z + 0.5, cushion, 'matte');
    V.box(x - 0.46, baseY + 0.36, z - 1.05, x + 0.46, baseY + 0.98, z - 0.72, cushion, 'matte');
    V.box(x - 0.48, baseY, z - 0.95, x - 0.34, baseY + 0.18, z + 0.9, frame, 'matte');
    V.box(x + 0.34, baseY, z - 0.95, x + 0.48, baseY + 0.18, z + 0.9, frame, 'matte');
  } else {
    V.box(x - 1.05, baseY + 0.18, z - 0.55, x + 1.05, baseY + 0.36, z + 0.55, frame, 'matte');
    V.box(x - 0.95, baseY + 0.36, z - 0.46, x + 0.5, baseY + 0.48, z + 0.46, cushion, 'matte');
    V.box(x - 1.05, baseY + 0.36, z - 0.46, x - 0.72, baseY + 0.98, z + 0.46, cushion, 'matte');
    V.box(x - 0.95, baseY, z - 0.48, x + 0.9, baseY + 0.18, z - 0.34, frame, 'matte');
    V.box(x - 0.95, baseY, z + 0.34, x + 0.9, baseY + 0.18, z + 0.48, frame, 'matte');
  }
}

export function addTableSet(V, x, z, baseY = 0.16, umbrellaColor = PAL.sky) {
  // round-ish table
  V.cylY(x, z, 0.9, baseY + 0.76, baseY + 0.9, PAL.white, 'gloss', { step: 0.45 });
  V.box(x - 0.12, baseY, z - 0.12, x + 0.12, baseY + 0.76, z + 0.12, PAL.chrome, 'metal');
  V.cylY(x, z, 0.48, baseY, baseY + 0.14, PAL.chrome, 'metal', { step: 0.5 });
  // 4 small chairs
  const dirs = [[1.55, 0], [-1.55, 0], [0, 1.55], [0, -1.55]];
  for (let i = 0; i < 4; i++) {
    const [dx, dz] = dirs[i];
    const cx = x + dx, cz = z + dz;
    V.box(cx - 0.36, baseY + 0.42, cz - 0.36, cx + 0.36, baseY + 0.54, cz + 0.36, PAL.woodLight, 'matte');
    if (dx !== 0) V.box(cx + Math.sign(dx) * 0.28, baseY + 0.54, cz - 0.36, cx + Math.sign(dx) * 0.4, baseY + 1.1, cz + 0.36, PAL.white, 'matte');
    else V.box(cx - 0.36, baseY + 0.54, cz + Math.sign(dz) * 0.28, cx + 0.36, baseY + 1.1, cz + Math.sign(dz) * 0.4, PAL.white, 'matte');
    V.box(cx - 0.28, baseY, cz - 0.28, cx - 0.16, baseY + 0.42, cz - 0.16, PAL.white, 'matte');
    V.box(cx + 0.16, baseY, cz + 0.16, cx + 0.28, baseY + 0.42, cz + 0.28, PAL.white, 'matte');
  }
  if (umbrellaColor) addUmbrella(V, x, z, baseY, umbrellaColor, 2.9, 2.2);
}

export function addFenceLine(V, x0, z0, x1, z1, { spacing = 3, baseY = 0.05, height = 1.15, color = PAL.white, postW = 0.22 } = {}) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / spacing));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + dx * t;
    const z = z0 + dz * t;
    V.box(x - postW / 2, baseY, z - postW / 2, x + postW / 2, baseY + height, z + postW / 2, color, 'matte');
    V.box(x - postW * 0.8, baseY + height, z - postW * 0.8, x + postW * 0.8, baseY + height + 0.16, z + postW * 0.8, PAL.sky, 'matte');
  }
  const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
  const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
  for (const y of [baseY + height * 0.42, baseY + height * 0.82]) {
    if (Math.abs(dx) >= Math.abs(dz)) {
      V.box(minX, y, (z0 + z1) / 2 - 0.07, maxX, y + 0.14, (z0 + z1) / 2 + 0.07, color, 'matte');
    } else {
      V.box((x0 + x1) / 2 - 0.07, y, minZ, (x0 + x1) / 2 + 0.07, y + 0.14, maxZ, color, 'matte');
    }
  }
}

export function addLifeguardStand(V, x, z, baseY = 0.15, roofColor = PAL.sky) {
  // four legs and platform
  for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    V.box(x + ox * 0.95 - 0.14, baseY, z + oz * 0.95 - 0.14, x + ox * 0.95 + 0.14, baseY + 3.0, z + oz * 0.95 + 0.14, PAL.white, 'matte');
  }
  V.box(x - 1.35, baseY + 2.9, z - 1.35, x + 1.35, baseY + 3.18, z + 1.35, PAL.woodLight, 'matte');
  // chair
  V.box(x - 0.72, baseY + 3.18, z - 0.6, x + 0.72, baseY + 3.55, z + 0.65, PAL.white, 'matte');
  V.box(x - 0.72, baseY + 3.55, z - 0.82, x + 0.72, baseY + 4.55, z - 0.55, PAL.skyPale, 'gloss');
  // roof canopy
  for (const ox of [-1.15, 1.15]) {
    V.box(x + ox - 0.1, baseY + 3.18, z - 0.1, x + ox + 0.1, baseY + 5.25, z + 0.1, PAL.white, 'matte');
  }
  V.box(x - 1.75, baseY + 5.2, z - 1.65, x + 1.75, baseY + 5.48, z + 1.65, roofColor, 'matte');
  V.box(x - 1.35, baseY + 5.48, z - 1.25, x + 1.35, baseY + 5.74, z + 1.25, PAL.white, 'matte');
  // rescue float
  V.ringY(x + 1.02, z + 0.7, 0.38, 0.18, baseY + 3.65, baseY + 3.85, PAL.coral, 'gloss', { step: 0.2 });
  // ladder
  V.box(x - 0.45, baseY + 0.4, z + 1.35, x - 0.32, baseY + 2.9, z + 1.48, PAL.chrome, 'metal');
  V.box(x + 0.32, baseY + 0.4, z + 1.35, x + 0.45, baseY + 2.9, z + 1.48, PAL.chrome, 'metal');
  for (let i = 0; i < 4; i++) {
    V.box(x - 0.45, baseY + 0.8 + i * 0.52, z + 1.35, x + 0.45, baseY + 0.92 + i * 0.52, z + 1.48, PAL.chrome, 'metal');
  }
}

export function addTrashBin(V, x, z, baseY = 0.14) {
  V.box(x - 0.35, baseY, z - 0.35, x + 0.35, baseY + 0.95, z + 0.35, PAL.white, 'matte');
  V.box(x - 0.3, baseY + 0.95, z - 0.3, x + 0.3, baseY + 1.12, z + 0.3, PAL.sky, 'gloss');
  V.box(x - 0.2, baseY + 0.45, z + 0.35, x + 0.2, baseY + 0.72, z + 0.39, PAL.ink, 'matte');
}

export function addPlanter(V, x, z, w = 1.2, baseY = 0.12, col = PAL.white) {
  V.box(x - w / 2, baseY, z - w / 2, x + w / 2, baseY + 0.7, z + w / 2, col, 'matte');
  V.box(x - w / 2 + 0.18, baseY + 0.7, z - w / 2 + 0.18, x + w / 2 - 0.18, baseY + 0.82, z + w / 2 - 0.18, 0x8b6a4c, 'matte');
  addBush(V, x, baseY + 0.8, z, w * 0.72, Math.floor(x * 7 + z * 11));
}

/** Tiny floating foam cubes helper — static scatter of flat voxels */
export function addRockCluster(V, x, z, baseY = 0, scale = 1.0, seed = 1, colA = PAL.rock, colB = PAL.rockLight, moss = true) {
  const rand = mulberry32(seed * 173 + 31);
  const parts = [
    [0, 0, 1.8, 1.6, 1.6],
    [1.1, 0.4, 1.2, 1.1, 1.3],
    [-1.0, 0.5, 1.1, 1.2, 1.2],
    [0.2, 1.5, 1.3, 1.1, 1.3],
    [-0.4, -0.9, 1.1, 0.9, 1.0],
  ];
  for (let i = 0; i < parts.length; i++) {
    const [ox, oz, w, h, d] = parts[i];
    const s = scale * (0.82 + rand() * 0.42);
    const bx = x + ox * scale;
    const bz = z + oz * scale;
    const by = baseY + (i === 3 ? 1.35 * scale : i === 1 || i === 2 ? 0.45 * scale : 0);
    const bw = w * s, bh = h * s, bd = d * s;
    // quantize edges to the 0.25 m grid for authentic stair-stepped voxels
    const xa = Math.round((bx - bw / 2) * 4) / 4;
    const xb = Math.round((bx + bw / 2) * 4) / 4;
    const ya = Math.round(by * 4) / 4;
    const yb = Math.round((by + bh) * 4) / 4;
    const za = Math.round((bz - bd / 2) * 4) / 4;
    const zb = Math.round((bz + bd / 2) * 4) / 4;
    V.box(xa, ya, za, xb, yb, zb, i % 2 === 0 ? colA : colB, 'matte', { noBottom: true, jitter: 0.06 });
    if (moss && i === 3) {
      V.box(xa + 0.25, yb, za + 0.2, xb - 0.25, yb + 0.28, zb - 0.2, PAL.grassLight, 'matte', { noBottom: true });
    }
  }
}

export function scatterFlowers(V, x0, x1, z0, z1, count, seed = 1, baseY = 0.02) {
  const rand = mulberry32(seed * 97);
  const cols = [PAL.pink, PAL.lemon, PAL.coral, PAL.purple, PAL.white, PAL.sakura];
  for (let i = 0; i < count; i++) {
    const x = x0 + rand() * (x1 - x0);
    const z = z0 + rand() * (z1 - z0);
    const h = 0.35 + rand() * 0.35;
    V.box(x - 0.12, baseY, z - 0.12, x + 0.12, baseY + h * 0.55, z + 0.12, PAL.leaf, 'matte');
    V.vox(x, baseY + h, z, cols[Math.floor(rand() * cols.length)], 'matte', 0.32);
  }
}