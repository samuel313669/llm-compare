import { TAU, hexToRgb, mulberry32 } from '../math.js';
import {
  makeScallopedCrust,
  makeStarPrism,
  makeExtrudedPoly,
  makeCylinder,
  makePlane,
  makeSphere,
} from '../geometry.js';
import { BASE_HALF, POND_X, POND_Z, POND_R, POND_WATER_Y, POND_FLOOR_Y } from './diorama.js';

/** Build the Hero #3 Fruit Tart Pond with front cutaway, sliced wedge on cake server, koi, turtle & props. */
export function buildDessertPond(sb, waterMeshes, dynamicActors, foliage) {
  const rng = mulberry32(701);

  // Compute front-edge cutaway chord angles so the pond is cleanly sliced at z = +9.0
  const dzCut = BASE_HALF - POND_Z; // 2.25
  const cutAngleHalf = Math.acos(dzCut / POND_R); // ~0.70 rad around +Z (PI/2)
  // Angle in XZ: x=cos(a), z=sin(a). +Z is PI/2.
  // Back arc goes CCW from right cut edge (aCutRight = PI/2 - cutAngleHalf) through 0, -PI/2, -PI to left cut edge (PI/2 + cutAngleHalf)
  const aCutStart = Math.PI * 0.5 + cutAngleHalf; // ~2.27 (left front cut edge)
  const aCutEnd = Math.PI * 2.5 - cutAngleHalf;   // ~7.15 (right front cut edge wrapping around back!)

  // Wedge slice pulled out slightly on right-middle edge (well behind z=9.0)
  const wA0 = -0.34;
  const wA1 = -0.02;

  // 1. Baked golden tart crust base floor (truncated straight at z = +9.0)
  const floorPoly = [];
  const fSeg = 42;
  for (let i = 0; i <= fSeg; i++) {
    const a = aCutStart + (aCutEnd - aCutStart) * (i / fSeg);
    floorPoly.push([
      POND_X + Math.cos(a) * (POND_R + 0.02),
      Math.min(BASE_HALF - 0.02, POND_Z + Math.sin(a) * (POND_R + 0.02)),
    ]);
  }
  sb.push(makeExtrudedPoly(floorPoly, POND_FLOOR_Y - 0.22, POND_FLOOR_Y + 0.06, 0.25), {
    tex: 'crust',
    color: '#e5a956',
    outline: 0.014,
    spec: 0.08,
  });

  // 2. Scalloped golden tart crust rim walls STRICTLY along back/side arc (stopping cleanly at z=9.0 cut edges!)
  const wA0Wrapped = wA0 + TAU;
  const wA1Wrapped = wA1 + TAU;
  sb.push(makeScallopedCrust(POND_X, POND_Z, POND_R - 0.22, POND_R + 0.12, POND_FLOOR_Y, 0.22, 36, aCutStart, wA0Wrapped, 22), {
    tex: 'crust',
    color: '#e8ad56',
    outline: 0.015,
    spec: 0.09,
  });
  sb.push(makeScallopedCrust(POND_X, POND_Z, POND_R - 0.22, POND_R + 0.12, POND_FLOOR_Y, 0.22, 10, wA1Wrapped, aCutEnd, 5), {
    tex: 'crust',
    color: '#e8ad56',
    outline: 0.015,
    spec: 0.09,
  });

  // Thin golden crust side-cap trim peeking right at the left/right edges of the front cutaway
  const chordHalf = Math.sqrt(Math.max(0, POND_R * POND_R - dzCut * dzCut));
  [-1, 1].forEach((side) => {
    sb.box(0.28, 0.36 - POND_FLOOR_Y, 0.18, {
      pos: [POND_X + side * (chordHalf - 0.04), (POND_FLOOR_Y + 0.22) * 0.5, BASE_HALF - 0.08],
      tex: 'crust',
      color: '#e2a24a',
      outline: 0.012,
    });
  });

  // Scattered toasted pastry crumbs around shore
  for (let i = 0; i < 18; i++) {
    const a = aCutStart + 0.12 + rng() * (aCutEnd - aCutStart - 0.24);
    const rr = POND_R + 0.28 + rng() * 0.32;
    const px = POND_X + Math.cos(a) * rr;
    const pz = POND_Z + Math.sin(a) * rr;
    if (pz > BASE_HALF - 0.18) continue;
    sb.rock(0.05 + rng() * 0.04, 0.035, 0.04 + rng() * 0.03, i + 750, 3, 5, {
      pos: [px, 0.05, pz],
      color: '#d99842',
      outline: 0.005,
    });
  }

  // 3. Pulled-out slice wedge resting cleanly on a gleaming silver cake server!
  const midW = (wA0 + wA1) * 0.5;
  const pullDist = 0.72;
  const wxOff = Math.cos(midW) * pullDist;
  const wzOff = Math.sin(midW) * pullDist;
  const wedgePoly = [[POND_X + wxOff, POND_Z + wzOff]];
  for (let i = 0; i <= 8; i++) {
    const a = wA0 + (wA1 - wA0) * (i / 8);
    wedgePoly.push([POND_X + wxOff + Math.cos(a) * (POND_R + 0.10), POND_Z + wzOff + Math.sin(a) * (POND_R + 0.10)]);
  }
  sb.push(makeExtrudedPoly(wedgePoly, POND_FLOOR_Y + 0.18, POND_FLOOR_Y + 0.38, 0.3), {
    tex: 'crust',
    color: '#e6a850',
    outline: 0.013,
    spec: 0.08,
  });
  sb.push(makeScallopedCrust(POND_X + wxOff, POND_Z + wzOff, POND_R - 0.18, POND_R + 0.10, POND_FLOOR_Y + 0.18, 0.26, 8, wA0, wA1, 18), {
    tex: 'crust',
    color: '#e8ad56',
    outline: 0.013,
    spec: 0.08,
  });
  waterMeshes.push({
    mesh: makeExtrudedPoly(wedgePoly.map(([x, z], i) => {
      if (i === 0) return [x, z];
      const dx = x - (POND_X + wxOff), dz = z - (POND_Z + wzOff);
      return [POND_X + wxOff + dx * 0.9, POND_Z + wzOff + dz * 0.9];
    }), POND_FLOOR_Y + 0.38, POND_WATER_Y + 0.06, 0.3),
    alpha: 0.72,
    mode: 0,
    wave: false,
  });
  // Silver cake server blade & arching handle bridging cleanly onto right shore
  sb.box(1.9, 0.04, 0.54, {
    pos: [POND_X + wxOff + Math.cos(midW) * 2.25, 0.07, POND_Z + wzOff + Math.sin(midW) * 2.25],
    rot: [0, -midW, -0.04],
    color: '#dde4ec',
    spec: 0.92,
    outline: 0.011,
  });
  sb.box(1.25, 0.07, 0.14, {
    pos: [POND_X + wxOff + Math.cos(midW) * 3.55, 0.18, POND_Z + wzOff + Math.sin(midW) * 3.55],
    rot: [0, -midW, -0.18],
    color: '#e8eef5',
    spec: 0.95,
    outline: 0.011,
  });

  // 4. Crystal jelly-blue water surface (top + front cutaway cross-section glass face!)
  const waterPoly = [];
  for (let i = 0; i <= 42; i++) {
    const a = aCutStart + (aCutEnd - aCutStart) * (i / 42);
    waterPoly.push([
      POND_X + Math.cos(a) * (POND_R - 0.16),
      Math.min(BASE_HALF - 0.02, POND_Z + Math.sin(a) * (POND_R - 0.16)),
    ]);
  }
  const topPos = [], topNorm = [], topUV = [], topCol = [], topIdx = [];
  topPos.push(POND_X, POND_WATER_Y, POND_Z); topNorm.push(0, 1, 0); topUV.push(0.5, 0.5); topCol.push(0.18, 0.72, 0.92);
  for (let i = 0; i < waterPoly.length; i++) {
    const [wx, wz] = waterPoly[i];
    topPos.push(wx, POND_WATER_Y, wz);
    topNorm.push(0, 1, 0);
    topUV.push((wx - POND_X) / (POND_R * 2) + 0.5, (wz - POND_Z) / (POND_R * 2) + 0.5);
    topCol.push(0.18, 0.72, 0.92);
  }
  for (let i = 0; i < waterPoly.length - 1; i++) {
    topIdx.push(0, i + 2, i + 1); // +Y upward winding!
  }
  topIdx.push(0, 1, waterPoly.length); // close front cutaway chord triangle!
  waterMeshes.push({
    mesh: { pos: topPos, norm: topNorm, uv: topUV, col: topCol, idx: topIdx },
    alpha: 0.52,
    mode: 0,
    wave: true,
  });

  // Front cutaway cross-section vertical water wall at z = BASE_HALF - 0.01 (completely visible!)
  const wallZ = BASE_HALF - 0.005;
  const xL = POND_X - Math.sqrt(Math.max(0, (POND_R - 0.12) ** 2 - (wallZ - POND_Z) ** 2));
  const xR = POND_X + Math.sqrt(Math.max(0, (POND_R - 0.12) ** 2 - (wallZ - POND_Z) ** 2));
  waterMeshes.push({
    mesh: {
      pos: [
        xL, POND_WATER_Y, wallZ,
        xR, POND_WATER_Y, wallZ,
        xR, POND_FLOOR_Y + 0.05, wallZ,
        xL, POND_FLOOR_Y + 0.05, wallZ,
      ],
      norm: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      uv: [0, 0, 1, 0, 1, 1, 0, 1],
      col: [0.22, 0.72, 0.92, 0.22, 0.72, 0.92, 0.10, 0.44, 0.78, 0.10, 0.44, 0.78],
      idx: [0, 3, 1, 1, 3, 2],
    },
    alpha: 0.52,
    mode: 0,
    wave: false,
  });

  // 5. Floating & Sunken Fruits (visible on top AND inside front cutaway cross-section!)
  const limes = [
    { p: [-1.55, POND_WATER_Y + 0.02, 5.45], r: 0.56, floating: true },
    { p: [-0.52, POND_WATER_Y + 0.02, 5.05], r: 0.62, floating: true },
    { p: [0.62, POND_WATER_Y + 0.02, 4.92], r: 0.54, floating: true },
    { p: [1.35, POND_WATER_Y + 0.02, 6.25], r: 0.48, floating: true },
    { p: [-0.95, POND_WATER_Y + 0.02, 7.15], r: 0.52, floating: true },
    { p: [0.35, POND_WATER_Y + 0.02, 7.75], r: 0.44, floating: true },
    // suspended cross-section lime slices visible straight through front glass cut!
    { p: [-0.95, -0.44, 8.65], r: 0.36, rot: [1.18, 0.18, 0.25], floating: false },
    { p: [0.82, -0.62, 8.62], r: 0.38, rot: [1.28, -0.15, -0.22], floating: false },
  ];
  for (const l of limes) {
    sb.cyl(l.r, l.r, 0.06, 16, {
      pos: l.p,
      rot: l.rot || [0, rng() * TAU, 0],
      tex: 'lime',
      color: '#ffffff',
      outline: 0.008,
      spec: 0.28,
    });
  }

  // Star-shaped carambola (starfruit) slices — echoing the stargazing motif!
  const stars = [
    [0.05, POND_WATER_Y + 0.03, 6.32, 0.34],
    [-1.42, POND_WATER_Y + 0.03, 6.85, 0.28],
    [1.12, POND_WATER_Y + 0.03, 7.38, 0.31],
    [-0.12, -0.52, 8.70, 0.30, [1.35, 0.12, 0.25]],
    [-1.35, -0.82, 8.48, 0.26, [1.12, -0.25, 0.15]],
  ];
  for (const [sx, sy, sz, sr, rot] of stars) {
    sb.push(makeStarPrism(sr, sr * 0.44, 0.065, 5), {
      pos: [sx, sy, sz],
      rot: rot || [0, rng() * TAU, 0],
      tex: 'starfruit',
      color: '#f8e672',
      outline: 0.008,
      spec: 0.35,
    });
  }

  // Plump blueberries (floating + suspended in cross-section) & mint leaf sprigs
  for (let i = 0; i < 24; i++) {
    const isCut = i < 8;
    const bx = isCut ? (-1.52 + i * 0.42) : (POND_X + (rng() - 0.5) * 4.0);
    const bz = isCut ? (8.38 + rng() * 0.45) : (POND_Z + (rng() - 0.5) * 3.6);
    const by = isCut ? (-0.98 + rng() * 0.72) : (POND_WATER_Y + 0.02);
    if (!isCut && Math.hypot(bx - POND_X, bz - POND_Z) > POND_R - 0.4) continue;
    sb.sphere(0.085 + rng() * 0.03, 8, 6, { pos: [bx, by, bz], color: '#394684', spec: 0.65, outline: 0.006 });
  }
  const mintSpots = [[-0.95, 7.12], [0.62, 4.92], [1.35, 6.25], [-0.08, 6.45]];
  for (const [mx, mz] of mintSpots) {
    for (let k = 0; k < 3; k++) {
      sb.box(0.18, 0.02, 0.09, {
        pos: [mx + Math.cos(k * 2.1) * 0.1, POND_WATER_Y + 0.06, mz + Math.sin(k * 2.1) * 0.1],
        rot: [0.15, k * 2.1, 0.18],
        color: '#4ea04b',
        outline: 0.006,
      });
    }
  }

  // 6. Animated Swimming Koi (visible both from above AND through front glass cut!)
  const koiSpecs = [
    { color: '#e85134', spot: '#f7f2e8', r: 1.15, speed: 0.45, y: -0.45, phase: 0.0 },
    { color: '#f2a832', spot: '#fff6e0', r: 1.48, speed: 0.36, y: -0.68, phase: 1.8 },
    { color: '#f6efe4', spot: '#d83f2a', r: 0.85, speed: 0.52, y: -0.34, phase: 3.1 },
    { color: '#eb6c34', spot: '#f8f0dc', r: 1.72, speed: -0.32, y: -0.58, phase: 4.5 },
    { color: '#f3c142', spot: '#e04f2a', r: 1.82, speed: 0.38, y: -0.78, phase: 1.1 },
  ];
  dynamicActors.koi = koiSpecs.map((k, idx) => ({ ...k, idx }));

  dynamicActors.turtle = {
    home: [-0.52, POND_WATER_Y + 0.07, 5.05],
    alt: [-0.95, POND_WATER_Y + 0.07, 7.15],
  };

  dynamicActors.dragonflies = [
    { center: [0.62, 0.52, 4.92], r: 0.95, speed: 1.1, phase: 0.0 },
    { center: [-1.25, 0.72, 6.2], r: 1.25, speed: -0.85, phase: 2.1 },
    { center: [2.1, 0.65, 5.6], r: 0.8, speed: 1.35, phase: 4.2 },
  ];

  // Low snow-viewing lantern (`雪見灯籠`)
  const lx = -2.75, lz = 4.55;
  sb.cyl(0.08, 0.14, 0.32, 6, { pos: [lx - 0.14, 0.16, lz - 0.08], color: '#949087', outline: 0.01 });
  sb.cyl(0.08, 0.14, 0.32, 6, { pos: [lx + 0.14, 0.16, lz + 0.08], color: '#949087', outline: 0.01 });
  sb.cyl(0.24, 0.22, 0.26, 6, { pos: [lx, 0.42, lz], color: '#a29d93', outline: 0.012 });
  sb.cyl(0.11, 0.11, 0.14, 6, { pos: [lx, 0.42, lz], color: '#ffcb74', emissive: 0.85, outline: 0.0 });
  sb.cone(0.48, 0.22, 6, { pos: [lx, 0.66, lz], color: '#8f8c84', outline: 0.013 });
  sb.rock(0.42, 0.26, 0.34, 780, 5, 8, { pos: [2.55, 0.12, 4.9], color: '#7f7b73', outline: 0.013 });
  sb.rock(0.28, 0.18, 0.24, 781, 4, 7, { pos: [2.9, 0.08, 5.35], color: '#6b725e', outline: 0.011 });

  // Susuki silver pampas grass tufts near pond bank
  const susukiSpots = [[-2.95, 5.2], [-2.85, 5.55], [2.75, 5.8], [2.62, 6.25], [2.35, 7.6]];
  for (const [gx, gz] of susukiSpots) {
    for (let s = 0; s < 5; s++) {
      const ox = (rng() - 0.5) * 0.28;
      const oz = (rng() - 0.5) * 0.28;
      const h = 0.62 + rng() * 0.38;
      const lean = (rng() - 0.5) * 0.4;
      sb.cyl(0.01, 0.018, h, 4, { pos: [gx + ox, h * 0.5, gz + oz], rot: [lean, rng() * TAU, lean * 0.6], color: '#9ea063', outline: 0.0 });
      sb.sphere(0.06, 6, 5, {
        pos: [gx + ox + Math.sin(lean) * h * 0.35, h + 0.04, gz + oz],
        scale: [0.55, 2.2, 0.55],
        color: '#f7f1e0',
        emissive: 0.14,
        outline: 0.0,
      });
    }
  }

  // Folding wooden camp stool + open sketchbook + pencils cleanly set right-front of pond (clear of cake slice!)
  const sx = 2.65, sz = 8.15;
  sb.box(0.46, 0.04, 0.32, { pos: [sx, 0.44, sz], rot: [0, -0.45, 0], color: '#b58452', outline: 0.008 });
  sb.cyl(0.02, 0.02, 0.58, 5, { pos: [sx - 0.12, 0.22, sz - 0.08], rot: [0.42, -0.45, 0], color: '#704f32', outline: 0.006 });
  sb.cyl(0.02, 0.02, 0.58, 5, { pos: [sx + 0.12, 0.22, sz + 0.08], rot: [-0.42, -0.45, 0], color: '#704f32', outline: 0.006 });
  sb.cyl(0.02, 0.02, 0.58, 5, { pos: [sx - 0.1, 0.22, sz + 0.09], rot: [-0.42, -0.45, 0], color: '#704f32', outline: 0.006 });
  sb.cyl(0.02, 0.02, 0.58, 5, { pos: [sx + 0.1, 0.22, sz - 0.09], rot: [0.42, -0.45, 0], color: '#704f32', outline: 0.006 });
  sb.box(0.32, 0.022, 0.22, { pos: [sx, 0.47, sz], rot: [0, -0.35, 0], tex: 'notebook', color: '#fff8ea', outline: 0.006 });
  sb.cyl(0.009, 0.009, 0.18, 5, { pos: [sx + 0.14, 0.49, sz + 0.04], rot: [0, 0.4, Math.PI * 0.5], color: '#e6b83e', outline: 0.0 });
  sb.cyl(0.009, 0.009, 0.18, 5, { pos: [sx + 0.16, 0.49, sz - 0.02], rot: [0, 0.65, Math.PI * 0.5], color: '#cf4832', outline: 0.0 });

  // Fallen floating autumn leaves resting on jelly surface
  for (let i = 0; i < 10; i++) {
    const a = rng() * TAU;
    const rr = 0.45 + rng() * 1.95;
    const lx2 = POND_X + Math.cos(a) * rr;
    const lz2 = POND_Z + Math.sin(a) * rr;
    if (lz2 > BASE_HALF - 0.25) continue;
    foliage.maple.push({
      pos: [lx2, POND_WATER_Y + 0.045, lz2],
      scale: 0.22 + rng() * 0.12,
      rot: rng() * TAU,
      col: rng() > 0.4 ? hexToRgb('#d84a2c') : hexToRgb('#f0ba3c'),
    });
  }
}
