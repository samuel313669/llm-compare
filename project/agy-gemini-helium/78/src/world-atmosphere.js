// Sea of clouds displacement mesh, instanced cloud puffs, waterfall mist, smoke,
// animated water & waterfalls, sunlit rainbow arcs, god rays, lighthouse beam & bird flocks

import { WORLD } from './config.js';
import { MeshBuilder } from './mesh.js';
import { MAT, TAU, createRng, lerp, v3 } from './math.js';

function pushWaterQuad(verts, idx, p0, p1, p2, p3, u0, v0, u1, v1, n, type) {
  const base = verts.length / 9;
  verts.push(
    p0[0], p0[1], p0[2], n[0], n[1], n[2], u0, v0, type,
    p1[0], p1[1], p1[2], n[0], n[1], n[2], u1, v0, type,
    p2[0], p2[1], p2[2], n[0], n[1], n[2], u1, v1, type,
    p3[0], p3[1], p3[2], n[0], n[1], n[2], u0, v1, type
  );
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function addWaterDisc(verts, idx, cx, y, cz, r, segs = 20) {
  const cIdx = verts.length / 9;
  verts.push(cx, y, cz, 0, 1, 0, 0.5, 0.5, 0);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * TAU;
    verts.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, 0, 1, 0, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5, 0);
  }
  for (let i = 0; i < segs; i++) idx.push(cIdx, cIdx + 1 + i, cIdx + 2 + i);
}

// Curved vertical ribbon waterfall from top edge down into cloud mist
function addWaterfall(verts, idx, topCenter, outDir, width, dropH) {
  const d = v3.norm([outDir[0], 0, outDir[2]]);
  const right = [-d[2], 0, d[0]];
  const segsV = 10;
  const hw = width * 0.5;
  for (let s = 0; s < segsV; s++) {
    const t0 = s / segsV, t1 = (s + 1) / segsV;
    const arch0 = Math.sin(t0 * Math.PI * 0.5) * 1.45;
    const arch1 = Math.sin(t1 * Math.PI * 0.5) * 1.45;
    const spread0 = 1.0 + t0 * 0.42;
    const spread1 = 1.0 + t1 * 0.42;
    const y0 = topCenter[1] - t0 * dropH;
    const y1 = topCenter[1] - t1 * dropH;
    const c0 = [topCenter[0] + d[0] * arch0, y0, topCenter[2] + d[2] * arch0];
    const c1 = [topCenter[0] + d[0] * arch1, y1, topCenter[2] + d[2] * arch1];
    const p0 = v3.sub(c0, v3.scale(right, hw * spread0));
    const p1 = v3.add(c0, v3.scale(right, hw * spread0));
    const p2 = v3.add(c1, v3.scale(right, hw * spread1));
    const p3 = v3.sub(c1, v3.scale(right, hw * spread1));
    pushWaterQuad(verts, idx, p0, p1, p2, p3, 0, t0 * 2.2, 1, t1 * 2.2, d, 1.0);
  }
}

export function buildAtmosphere(aqueductWater, smokePositions) {
  const rng = createRng(7806);

  // 1. Sea of Clouds displacement mesh
  const cVerts = [];
  const cIdx = [];
  const size = 960;
  const grid = 64;
  const baseY = WORLD.cloudBaseY;
  for (let z = 0; z <= grid; z++) {
    const vz = z / grid;
    for (let x = 0; x <= grid; x++) {
      const vx = x / grid;
      cVerts.push((vx - 0.5) * size, baseY, (vz - 0.5) * size, vx, vz);
    }
  }
  const stride = grid + 1;
  for (let z = 0; z < grid; z++) {
    for (let x = 0; x < grid; x++) {
      const a = z * stride + x;
      cIdx.push(a, a + stride, a + stride + 1, a, a + stride + 1, a + 1);
    }
  }

  // 2. Water surfaces, Aqueduct trough, Cascades, Lower Town Canal, Cliff Waterfalls & Rainbows!
  const wVerts = [];
  const wIdx = [];

  // Waterwheel Island cistern water + spilling droplets sheet
  const ww = WORLD.satellites.waterwheel.pos;
  addWaterDisc(wVerts, wIdx, ww[0], ww[1] + 2.38, ww[2], 5.1, 20);
  // Water pouring off giant waterwheel into cistern edge
  addWaterfall(wVerts, wIdx, [ww[0] + 6.8, ww[1] + 4.4, ww[2]], [-1, 0, 0], 1.9, 6.2);

  // Aqueduct channel flowing water from Waterwheel Island -> Cathedral rear reservoir
  const aqA = aqueductWater.start, aqB = aqueductWater.end;
  pushWaterQuad(
    wVerts, wIdx,
    [aqA[0] - 1.25, aqA[1] + 0.25, aqA[2]],
    [aqA[0] + 1.25, aqA[1] + 0.25, aqA[2]],
    [aqB[0] + 1.25, aqB[1] + 0.25, aqB[2]],
    [aqB[0] - 1.25, aqB[1] + 0.25, aqB[2]],
    0, 0, 1, 6, [0, 1, 0], 0.0
  );

  // Cathedral Rear Reservoir surface (y=18.85)
  pushWaterQuad(
    wVerts, wIdx,
    [-6.2, 18.85, -24.8], [6.2, 18.85, -24.8], [6.2, 18.85, -17.2], [-6.2, 18.85, -17.2],
    0, 0, 2, 1.5, [0, 1, 0], 0.0
  );

  // East & West terraced cascades from reservoir down into Lower Town Canal!
  for (const sgn of [-1, 1]) {
    addWaterfall(wVerts, wIdx, [sgn * 7.6, 18.8, -21.0], [sgn, 0, 0.25], 2.1, 6.4);
    pushWaterQuad(
      wVerts, wIdx,
      [sgn * 9.5, 12.48, -21.5], [sgn * 14.0, 12.48, -21.5], [sgn * 14.0, 12.48, -17.6], [sgn * 9.5, 12.48, -17.6],
      0, 0, 1, 1, [0, 1, 0], 0.0
    );
    addWaterfall(wVerts, wIdx, [sgn * 13.8, 12.4, -18.5], [sgn * 0.85, 0, 0.5], 2.2, 6.0);
    pushWaterQuad(
      wVerts, wIdx,
      [sgn * 14.4, 6.52, -19.0], [sgn * 18.6, 6.52, -19.0], [sgn * 18.6, 6.52, -15.0], [sgn * 14.4, 6.52, -15.0],
      0, 0, 1, 1, [0, 1, 0], 0.0
    );
    addWaterfall(wVerts, wIdx, [sgn * 18.0, 6.4, -16.8], [sgn, 0, 0.2], 2.4, 4.9);
  }

  // Lower Town curved water canal wrapping around outer terrace (y=1.62)
  const canalSegs = 28;
  for (let i = 0; i < canalSegs; i++) {
    const a0 = lerp(0.68, Math.PI * 2 - 0.68, i / canalSegs);
    const a1 = lerp(0.68, Math.PI * 2 - 0.68, (i + 1) / canalSegs);
    const rIn = 22.0, rOut = 24.4;
    pushWaterQuad(
      wVerts, wIdx,
      [Math.sin(a0) * rIn, 1.62, Math.cos(a0) * rIn * 0.96],
      [Math.sin(a0) * rOut, 1.62, Math.cos(a0) * rOut * 0.96],
      [Math.sin(a1) * rOut, 1.62, Math.cos(a1) * rOut * 0.96],
      [Math.sin(a1) * rIn, 1.62, Math.cos(a1) * rIn * 0.96],
      0, i * 0.5, 1, (i + 1) * 0.5, [0, 1, 0], 0.0
    );
  }

  // Market Fountain water pool
  addWaterDisc(wVerts, wIdx, -14.2, 2.34, 19.2, 1.72, 16);

  // 4 Dramatic Cliff-Edge Waterfalls plunging into the Cloud Sea!
  const falls = [
    { top: [-22.6, 1.2, 24.4], dir: [-0.68, 0, 0.73], w: 4.4, h: 48.0 },   // Front-left prominent!
    { top: [22.4, 1.2, 23.8], dir: [0.68, 0, 0.73], w: 4.0, h: 47.0 },     // Front-right prominent!
    { top: [-31.0, 1.2, -11.5], dir: [-0.94, 0, -0.34], w: 3.8, h: 46.0 }, // Back-left
    { top: [30.2, 1.2, -12.0], dir: [0.92, 0, -0.38], w: 3.6, h: 46.0 },   // Back-right
  ];
  const mistOrigins = [];
  for (const f of falls) {
    addWaterfall(wVerts, wIdx, f.top, f.dir, f.w, f.h);
    mistOrigins.push([f.top[0] + f.dir[0] * 2.2, f.top[1] - f.h + 2.5, f.top[2] + f.dir[2] * 2.2]);
  }

  // Subtle sunlit rainbow arc hovering in front-left waterfall mist!
  const rbCenter = [-25.5, -36.5, 29.0];
  const rbSegs = 16;
  for (let i = 0; i < rbSegs; i++) {
    const t0 = i / rbSegs, t1 = (i + 1) / rbSegs;
    const a0 = lerp(0.15, Math.PI - 0.15, t0);
    const a1 = lerp(0.15, Math.PI - 0.15, t1);
    const rIn = 8.2, rOut = 10.6;
    const p0 = [rbCenter[0] + Math.cos(a0) * rIn, rbCenter[1] + Math.sin(a0) * rIn, rbCenter[2]];
    const p1 = [rbCenter[0] + Math.cos(a1) * rIn, rbCenter[1] + Math.sin(a1) * rIn, rbCenter[2]];
    const p2 = [rbCenter[0] + Math.cos(a1) * rOut, rbCenter[1] + Math.sin(a1) * rOut, rbCenter[2]];
    const p3 = [rbCenter[0] + Math.cos(a0) * rOut, rbCenter[1] + Math.sin(a0) * rOut, rbCenter[2]];
    pushWaterQuad(wVerts, wIdx, p0, p1, p2, p3, t0, 0, t1, 1, [0, 0, 1], 2.0);
  }

  // 3. Instanced billboard cloud puffs, waterfall mist plumes & blacksmith chimney smoke!
  const puffs = [];
  const pushPuff = (x, y, z, scale, phase, spd, alpha, type) => {
    puffs.push(x, y, z, scale, phase, spd, alpha, type);
  };
  // Swirling soft cloud deck ring around & between islands (leaving bottom crystal corridor clear!)
  for (let i = 0; i < 340; i++) {
    const a = rng() * TAU;
    const r = lerp(34, 235, Math.pow(rng(), 0.72));
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const py = baseY + 2.0 + rng() * 14.0 + (r > 120 ? rng() * 8.0 : 0);
    const sz = lerp(14, 38, rng());
    pushPuff(px, py, pz, sz, rng() * TAU, 0.7 + rng() * 0.6, 0.34 + rng() * 0.24, 0.0);
  }
  // Low wispy halo clouds right below outer satellite cones
  for (const key of Object.keys(WORLD.satellites)) {
    const sp = WORLD.satellites[key].pos;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + rng() * 0.4;
      pushPuff(sp[0] + Math.cos(a) * 14, baseY + 3 + rng() * 8, sp[2] + Math.sin(a) * 14, 15 + rng() * 12, rng() * TAU, 0.8, 0.32, 0.0);
    }
  }
  // Waterfall base churning mist plumes
  for (const mo of mistOrigins) {
    for (let k = 0; k < 10; k++) {
      pushPuff(
        mo[0] + (rng() - 0.5) * 6.5, mo[1] + rng() * 3.0, mo[2] + (rng() - 0.5) * 6.5,
        5.5 + rng() * 4.5, rng(), 0.7 + rng() * 0.5, 0.28, 1.0
      );
    }
  }
  // Blacksmith chimney smoke
  for (const sp of smokePositions) {
    for (let k = 0; k < 14; k++) {
      pushPuff(sp[0], sp[1], sp[2], 1.15 + rng() * 0.65, k / 14, 0.85, 0.48, 2.0);
    }
  }

  // 4. Slanted volumetric crepuscular god ray shafts (§11)
  const rVerts = [];
  const rIdx = [];
  const rayDefs = [
    { top: [-84, 108, 22], bot: [-12, -38, -28], w: 28, int: 0.75 },
    { top: [-54, 114, 52], bot: [20, -34, -8], w: 34, int: 0.92 },
    { top: [-102, 98, -12], bot: [-28, -42, -52], w: 24, int: 0.62 },
    { top: [-38, 102, 72], bot: [32, -40, 12], w: 22, int: 0.56 },
    { top: [-120, 96, 48], bot: [-58, -44, 6], w: 26, int: 0.58 },
  ];
  for (const rd of rayDefs) {
    const dir = v3.norm(v3.sub(rd.bot, rd.top));
    const side = v3.norm(v3.cross(dir, [0, 0, 1]));
    const base = rVerts.length / 6;
    const hw = rd.w * 0.5;
    rVerts.push(
      rd.top[0] - side[0] * hw * 0.65, rd.top[1], rd.top[2] - side[2] * hw * 0.65, 0, 0, rd.int,
      rd.top[0] + side[0] * hw * 0.65, rd.top[1], rd.top[2] + side[2] * hw * 0.65, 1, 0, rd.int,
      rd.bot[0] + side[0] * hw * 1.45, rd.bot[1], rd.bot[2] + side[2] * hw * 1.45, 1, 1, rd.int * 0.55,
      rd.bot[0] - side[0] * hw * 1.45, rd.bot[1], rd.bot[2] - side[2] * hw * 1.45, 0, 1, rd.int * 0.55
    );
    rIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // 5. Lighthouse rotating searchlight beam cone (local origin at lantern chamber, sweeping +Z)
  const bVerts = [];
  const bIdx = [];
  const beamLen = 96;
  const rNear = 1.6, rFar = 14.5;
  const bSegs = 12;
  for (let i = 0; i <= bSegs; i++) {
    const a = (i / bSegs) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    bVerts.push(ca * rNear, sa * rNear, 0.5, i / bSegs, 0.02, 1.0);
    bVerts.push(ca * rFar, sa * rFar - 8.5, beamLen, i / bSegs, 1.0, 0.35);
  }
  for (let i = 0; i < bSegs; i++) {
    const k = i * 2;
    bIdx.push(k, k + 1, k + 3, k, k + 3, k + 2);
  }

  // 6. Flying Bird Flocks (silhouette gull wings circling cathedral & bell tower!)
  const birdMB = new MeshBuilder();
  const wingCol = [0.95, 0.94, 0.90];
  birdMB.flatTri([0, 0, 0.35], [-1.15, 0.25, -0.2], [0, -0.05, -0.32], [0, 0], [1, 0], [0.5, 1], wingCol, 1.0, MAT.FLAG, 0.9);
  birdMB.flatTri([0, 0, 0.35], [0, -0.05, -0.32], [1.15, 0.25, -0.2], [0, 0], [0.5, 1], [1, 0], wingCol, 1.0, MAT.FLAG, 0.9);
  const birds = [];
  const birdBuilt = birdMB.build();
  // Flock 1: soaring around Main Cathedral domes
  for (let i = 0; i < 12; i++) {
    birds.push({
      center: [0, 44 + rng() * 14, -2],
      radius: 17 + rng() * 13,
      speed: 0.24 + rng() * 0.14,
      phase: (i / 12) * TAU + rng() * 0.5,
      scale: 0.72 + rng() * 0.45,
      flock: 'cathedral',
    });
  }
  // Flock 2: roosting/circling Bell Tower Island (startled upward during bell toll event!)
  const bt = WORLD.satellites.belltower.pos;
  for (let i = 0; i < 10; i++) {
    birds.push({
      center: [bt[0], bt[1] + 22 + rng() * 6, bt[2]],
      radius: 8 + rng() * 7,
      speed: 0.36 + rng() * 0.18,
      phase: (i / 10) * TAU + rng() * 0.4,
      scale: 0.68 + rng() * 0.38,
      flock: 'belltower',
    });
  }

  return {
    cloudSea: { verts: new Float32Array(cVerts), idx: new Uint32Array(cIdx) },
    water: { verts: new Float32Array(wVerts), idx: new Uint32Array(wIdx) },
    puffs: { data: new Float32Array(puffs), count: puffs.length / 8 },
    godRays: { verts: new Float32Array(rVerts), idx: new Uint32Array(rIdx) },
    beaconBeam: { verts: new Float32Array(bVerts), idx: new Uint32Array(bIdx) },
    birdMesh: birdBuilt,
    birds,
  };
}
