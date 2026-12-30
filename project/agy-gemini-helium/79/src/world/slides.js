// Artificial Slide Mountain, waterfalls, Sky Tower (45m), Extreme Tower, Family Tower,
// 3 swim-ring conveyor belts, all 14+ distinct voxel-stepped slides (with transparent glass tube
// segments and flowing water ribbon paths), Rainbow Rank Board, Launch Capsule, and Surf Simulator.

import { MAT, PAL, RAINBOW_LANES } from '../palette.js';
import { VOXEL, MINI, snap } from '../voxel.js';
import { CatmullSpline, buildFrame, v3Add, v3Scale, fbm2 } from '../math.js';
import { addPalmTree, addShrubCluster } from './environment.js';
import { createLogoCanvas, createRankBoardCanvas, createShopSignCanvas } from '../textures.js';

// Emit an open U-shaped voxel slide trough + water ribbon + support pillars
function addOpenSlide(mesh, waterMesh, spline, opts = {}) {
  const width = opts.width ?? 2.2;
  const wallH = opts.wallH ?? 0.95;
  const col = opts.color ?? PAL.skyBlue;
  const stripeCol = opts.stripeColor ?? PAL.white;
  const stepDist = opts.stepDist ?? 0.72;
  const pillarEvery = opts.pillarEvery ?? 16;
  const floorYAt = opts.floorYAt ?? (() => 2.0);
  const steps = Math.max(12, Math.floor(spline.totalLen / stepDist));
  const hw = width * 0.5;
  let lastWaterL = null, lastWaterR = null;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const { pos, tan } = spline.sampleT(t);
    const { right, up } = buildFrame(tan);
    const c = (i % 6 === 0 && opts.striped !== false) ? stripeCol : col;
    const sz = Math.max(0.75, stepDist * 1.15);

    // Trough floor block
    const fc = v3Add(pos, v3Scale(up, -0.25));
    mesh.cbox(fc[0], fc[1], fc[2], Math.max(sz, width * 0.92), 0.5, Math.max(sz, width * 0.92), c, MAT.GLOSSY, { wet: 0.7, noSnap: false });

    // Raised left & right curved voxel rails
    for (const sgn of [-1, 1]) {
      const wp = v3Add(v3Add(pos, v3Scale(right, sgn * hw)), v3Scale(up, wallH * 0.45));
      mesh.cbox(wp[0], wp[1], wp[2], 0.55, wallH, 0.55, c, MAT.GLOSSY, { wet: 0.65 });
      if (i % 2 === 0) {
        const cap = v3Add(wp, v3Scale(up, wallH * 0.55));
        mesh.cbox(cap[0], cap[1], cap[2], 0.5, 0.25, 0.5, stripeCol, MAT.GLOSSY, { wet: 0.3 });
      }
    }

    // Flowing water strip inside trough (poolType = 5)
    const wL = v3Add(v3Add(pos, v3Scale(right, -hw * 0.72)), v3Scale(up, 0.14));
    const wR = v3Add(v3Add(pos, v3Scale(right,  hw * 0.72)), v3Scale(up, 0.14));
    if (lastWaterL) {
      waterMesh.quad(lastWaterL, lastWaterR, wR, wL, 0.22, 0.22, 0.22, 0.22, 5, tan[0] * 4, tan[2] * 4, up[0], up[1], up[2]);
    }
    lastWaterL = wL; lastWaterR = wR;

    // Grounded support column
    if (i > 1 && i < steps - 1 && i % pillarEvery === 0) {
      const groundY = floorYAt(pos[0], pos[2]);
      if (pos[1] - 0.5 > groundY + 0.6) {
        mesh.box(pos[0] - 0.4, groundY, pos[2] - 0.4, pos[0] + 0.4, pos[1] - 0.25, pos[2] + 0.4, PAL.white, MAT.METAL);
      }
    }
  }
}

// Emit a stepped cylindrical voxel slide tube alternating solid, translucent glass windows, & dark neon rings!
function addTubeSlide(mesh, glassMesh, waterMesh, spline, opts = {}) {
  const radius = opts.radius ?? 1.25;
  const col = opts.color ?? PAL.skyBlue;
  const accent = opts.accentColor ?? PAL.white;
  const mode = opts.mode ?? 'windowed'; // 'windowed' | 'allGlass' | 'blackHole' | 'solid'
  const stepDist = opts.stepDist ?? 1.05;
  const ringSegs = opts.ringSegs ?? 8;
  const pillarEvery = opts.pillarEvery ?? 12;
  const floorYAt = opts.floorYAt ?? (() => 2.0);
  const glassStart = opts.glassStart ?? -1;
  const glassEnd = opts.glassEnd ?? -1;
  const steps = Math.max(14, Math.floor(spline.totalLen / stepDist));
  let lastWaterL = null, lastWaterR = null;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const { pos, tan } = spline.sampleT(t);
    const { right, up } = buildFrame(tan);

    let isGlass = false;
    let isRingLight = false;
    if (t >= glassStart && t <= glassEnd) isGlass = true;
    else if (mode === 'allGlass') isGlass = true;
    else if (mode === 'windowed') isGlass = (i % 7 >= 4);
    else if (mode === 'blackHole') isRingLight = (i % 8 === 0);

    const targetMesh = isGlass ? glassMesh : mesh;
    const ringCol = isGlass
      ? [0.78, 0.95, 1.0]
      : (isRingLight ? [PAL.crystalCyan, PAL.crystalPink, PAL.crystalYel][Math.floor(i / 8) % 3] : (i % 5 === 0 && mode !== 'blackHole' ? accent : col));
    const matType = isRingLight ? MAT.EMISSIVE : MAT.GLOSSY;
    const emissive = isRingLight ? 1.2 : 0;

    for (let s = 0; s < ringSegs; s++) {
      // Leave tiny top seam open in non-glass mode for soft interior read? Better closed for full tube!
      const ang = (s / ringSegs) * Math.PI * 2;
      const offset = v3Add(v3Scale(right, Math.cos(ang) * radius), v3Scale(up, Math.sin(ang) * radius));
      const vp = v3Add(pos, offset);
      const blk = Math.max(0.55, (radius * 6.28) / ringSegs * 0.95);
      // Black hole glowing star speckles inside upper ring
      if (mode === 'blackHole' && !isRingLight && s >= 1 && s <= 3 && (i + s * 3) % 5 === 0) {
        mesh.cbox(vp[0], vp[1], vp[2], blk * 0.65, blk * 0.65, blk * 0.65, PAL.white, MAT.EMISSIVE, { emissive: 1.0 });
      } else {
        targetMesh.cbox(vp[0], vp[1], vp[2], blk, blk, blk, ringCol, matType, { wet: isGlass ? 0.9 : 0.7, emissive, ao: isGlass ? 1.0 : 0.94 });
      }
    }

    // Water strip along bottom interior of tube
    const bot = v3Add(pos, v3Scale(up, -radius + 0.35));
    const wL = v3Add(bot, v3Scale(right, -radius * 0.55));
    const wR = v3Add(bot, v3Scale(right,  radius * 0.55));
    if (lastWaterL) {
      waterMesh.quad(lastWaterL, lastWaterR, wR, wL, 0.2, 0.2, 0.2, 0.2, 5, tan[0] * 4, tan[2] * 4, up[0], up[1], up[2]);
    }
    lastWaterL = wL; lastWaterR = wR;

    if (i > 1 && i < steps - 1 && i % pillarEvery === 0) {
      const groundY = floorYAt(pos[0], pos[2]);
      if (pos[1] - radius > groundY + 0.8) {
        mesh.box(pos[0] - 0.4, groundY, pos[2] - 0.4, pos[0] + 0.4, pos[1] - radius + 0.25, pos[2] + 0.4, PAL.white, MAT.METAL);
      }
    }
  }
}

// Helper to build a sleek splash / deceleration pool at slide ends
function addSplashPool(mesh, waterMesh, x0, z0, x1, z1, deckY, waterY, depth = 0.75) {
  const floorY = waterY - depth;
  mesh.box(x0, floorY - 0.5, z0, x1, floorY, z1, PAL.poolFloor, MAT.TILE, { wet: 1.0, mask: 4 });
  mesh.box(x0 - 0.5, floorY, z0 - 0.5, x1 + 0.5, deckY + 0.25, z0, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  mesh.box(x0 - 0.5, floorY, z1, x1 + 0.5, deckY + 0.25, z1 + 0.5, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  mesh.box(x0 - 0.5, floorY, z0, x0, deckY + 0.25, z1, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  mesh.box(x1, floorY, z0, x1 + 0.5, deckY + 0.25, z1, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  waterMesh.flatRect(x0, z0, x1, z1, waterY, depth, 3, 0, 0.2, 4, 4);
}

// Open-frame white/sky-blue Slide Tower with spiral stairs & departure platforms
function addSlideTower(mesh, cx, cz, baseY, platforms, width = 8.5, accent = PAL.skyBlue) {
  const topY = platforms[platforms.length - 1].y;
  const hw = width * 0.5;
  // 4 strong corner steel columns
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mesh.box(cx + sx * hw - 0.5, baseY - 1.0, cz + sz * hw - 0.5,
        cx + sx * hw + 0.5, topY + 6.0, cz + sz * hw + 0.5, PAL.white, MAT.GLOSSY);
      // Alternating sky-blue accent sleeves
      for (let sy = baseY + 3; sy < topY + 5; sy += 6) {
        mesh.box(cx + sx * hw - 0.625, sy, cz + sz * hw - 0.625,
          cx + sx * hw + 0.625, sy + 1.5, cz + sz * hw + 0.625, accent, MAT.GLOSSY);
      }
    }
  }
  // Cross-bracing rings
  for (let by = baseY + 4; by < topY; by += 5) {
    mesh.box(cx - hw, by, cz - hw - 0.25, cx + hw, by + 0.4, cz - hw + 0.25, PAL.trimBlue, MAT.METAL);
    mesh.box(cx - hw, by, cz + hw - 0.25, cx + hw, by + 0.4, cz + hw + 0.25, PAL.trimBlue, MAT.METAL);
    mesh.box(cx - hw - 0.25, by, cz - hw, cx - hw + 0.25, by + 0.4, cz + hw, PAL.trimBlue, MAT.METAL);
    mesh.box(cx + hw - 0.25, by, cz - hw, cx + hw + 0.25, by + 0.4, cz + hw, PAL.trimBlue, MAT.METAL);
  }
  // Spiral stairs winding up center core
  const stairSteps = Math.floor((topY - baseY) * 2.2);
  mesh.box(cx - 0.85, baseY, cz - 0.85, cx + 0.85, topY + 0.5, cz + 0.85, accent, MAT.METAL);
  for (let i = 0; i < stairSteps; i++) {
    const t = i / stairSteps;
    const ang = t * Math.PI * 2 * Math.max(2, Math.floor((topY - baseY) / 7));
    const sy = baseY + t * (topY - baseY);
    const sx = cx + Math.cos(ang) * 2.4;
    const sz = cz + Math.sin(ang) * 2.4;
    mesh.cbox(sx, sy, sz, 1.5, 0.25, 1.5, i % 2 === 0 ? PAL.white : PAL.trimBlue, MAT.METAL, { step: MINI, noSnap: true });
  }
  // Departure platforms with railings & shade roofs
  for (const p of platforms) {
    const pw = p.w ?? (width + 2.5);
    const pd = p.d ?? (width + 2.5);
    mesh.box(cx - pw * 0.5, p.y - 0.5, cz - pd * 0.5, cx + pw * 0.5, p.y + 0.25, cz + pd * 0.5, PAL.white, MAT.TILE);
    mesh.box(cx - pw * 0.5, p.y + 0.25, cz - pd * 0.5, cx + pw * 0.5, p.y + 0.5, cz + pd * 0.5, p.color ?? accent, MAT.GLOSSY);
    // Railings
    mesh.box(cx - pw * 0.5, p.y + 0.5, cz + pd * 0.5 - 0.25, cx + pw * 0.5, p.y + 1.5, cz + pd * 0.5, PAL.white, MAT.METAL, { step: MINI });
    mesh.box(cx - pw * 0.5, p.y + 0.5, cz - pd * 0.5, cx + pw * 0.5, p.y + 1.5, cz - pd * 0.5 + 0.25, PAL.white, MAT.METAL, { step: MINI });
    if (p.canopy) {
      mesh.box(cx - pw * 0.52, p.y + 4.75, cz - pd * 0.52, cx + pw * 0.52, p.y + 5.5, cz + pd * 0.52, p.color ?? accent, MAT.FABRIC);
      mesh.box(cx - pw * 0.36, p.y + 5.5, cz - pd * 0.36, cx + pw * 0.36, p.y + 6.0, cz + pd * 0.36, PAL.white, MAT.FABRIC);
    }
  }
}

// Slanted swim-ring conveyor belt beside each slide tower
function addConveyorBelt(mesh, x0, y0, z0, x1, y1, z1) {
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bx = x0 + (x1 - x0) * t;
    const by = y0 + (y1 - y0) * t;
    const bz = z0 + (z1 - z0) * t;
    mesh.cbox(bx, by, bz, 1.5, 0.35, 1.5, i % 2 === 0 ? PAL.navyAccent : PAL.asphalt, MAT.METAL, { noSnap: true, step: MINI });
    mesh.cbox(bx - 0.85, by + 0.35, bz, 0.2, 0.5, 1.2, PAL.white, MAT.METAL, { noSnap: true, step: MINI });
    mesh.cbox(bx + 0.85, by + 0.35, bz, 0.2, 0.5, 1.2, PAL.white, MAT.METAL, { noSnap: true, step: MINI });
  }
  return new CatmullSpline([[x0, y0 + 0.45, z0], [(x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.45, (z0 + z1) * 0.5], [x1, y1 + 0.45, z1]], false, 12);
}

export function buildSlidesAndMountain(mesh, glassMesh, waterMesh, signBatch, rng) {
  const deckY = 2.0;

  // =========================================================================
  // 1. ARTIFICIAL SLIDE MOUNTAIN (Back Row: X -126..+126, Z -112..-34)
  // =========================================================================
  // Stepped voxel mountain terraces built cleanly on a coarse rock grid for crisp MagicaVoxel cliffs
  const floorYAt = (wx, wz) => {
    // Smooth analytical mountain height matching our terraced rock blocks
    const dCenter = Math.hypot(wx * 0.82, (wz + 80) * 1.15);
    const dWest = Math.hypot((wx + 82) * 0.9, (wz + 74) * 1.1);
    const dEast = Math.hypot((wx - 82) * 0.9, (wz + 74) * 1.1);
    let h = 2.0;
    if (wz < -38 && Math.abs(wx) < 126) {
      h = Math.max(h, 16.5 - Math.max(0, dCenter - 16) * 0.42);
      h = Math.max(h, 12.2 - Math.max(0, dWest - 14) * 0.42);
      h = Math.max(h, 10.2 - Math.max(0, dEast - 15) * 0.38);
    }
    return h;
  };

  // Clear mountain voxel blocks inside Giant Funnel mouth, Space Bowl basin, and Rainbow Racer corridor!
  const insideCarvedZone = (cx, cz) => {
    if (Math.hypot(cx + 98, cz + 51) < 12.5) return true; // Giant Funnel interior
    if (Math.hypot(cx + 66, cz + 56) < 10.5) return true; // Giant Space Bowl interior
    if (cx > -120 && cx < -109 && cz > -69 && cz < -40) return true; // U-Halfpipe
    if (cx > 5 && cx < 31 && cz > -75 && cz < -38) return true;     // Rainbow Racer 6-Lane corridor
    if (cx > -8 && cx < 3 && cz > -72 && cz < -38) return true;     // Vertical Drop landing
    return false;
  };

  for (let gx = -126; gx < 126; gx += 4) {
    for (let gz = -112; gz < -42; gz += 4) {
      const cx = gx + 2, cz = gz + 2;
      if (insideCarvedZone(cx, cz)) continue;
      const n = fbm2(cx * 0.04, cz * 0.04, 2);
      const rawH = floorYAt(cx, cz) + (n - 0.5) * 3.0;
      if (rawH <= 3.0) continue;
      // Terrace quantization into dramatic readable cliff layers!
      const h = rawH > 14 ? 16.0 : rawH > 10.5 ? 12.0 : rawH > 7.5 ? 8.5 : 5.5;
      const isSummit = h >= 12;
      const rockCol = (gx + gz) % 8 === 0 ? PAL.rockLight : PAL.rockMid;
      mesh.box(gx, 1.5, gz, gx + 4, h - 0.75, gz + 4, rockCol, MAT.ROCK, { aoBottom: 0.8 });
      // Lush grass cap on terrace tops!
      const gCol = isSummit ? PAL.grassLight : PAL.grassMid;
      mesh.box(gx, h - 0.75, gz, gx + 4, h, gz + 4, gCol, MAT.MATTE, { aoTop: 1.0 });
      // Sparse slope shrubs & palms avoiding tower centers and slide paths
      const nearSlide = Math.hypot(cx, cz + 80) < 13 || Math.hypot(cx + 84, cz + 74) < 12 || Math.hypot(cx - 84, cz + 72) < 12 || (cx > -20 && cx < 32 && cz > -76);
      if (!nearSlide && rng() > 0.78) {
        addShrubCluster(mesh, cx, h, cz, rng, 1.6);
      } else if (!nearSlide && h <= 12 && rng() > 0.92) {
        addPalmTree(mesh, cx, h, cz, rng, 0.82, rng() * Math.PI * 2);
      }
    }
  }

  // Central Mountain Twin Waterfalls feeding plunge pools near north promenade
  const waterfalls = [
    { x0: -7, x1: 7, yTop: 15.8, yBot: 2.0, z: -47 },
    { x0: -38, x1: -31, yTop: 11.8, yBot: 2.0, z: -47 },
    { x0: 36, x1: 43, yTop: 10.5, yBot: 2.0, z: -46 },
  ];
  for (const wf of waterfalls) {
    addSplashPool(mesh, waterMesh, wf.x0 - 2.5, wf.z - 2, wf.x1 + 2.5, wf.z + 8, deckY, 1.9, 0.6);
  }

  // === 2. SKY TOWER (晴空塔, Center Summit X=0, Z=-80, Base 16 -> Top ~47m!) ===
  addSlideTower(mesh, 0, -80, 16.0, [
    { y: 28.0, w: 12, d: 11, color: PAL.mint, canopy: false },
    { y: 34.0, w: 13.5, d: 12, color: PAL.lemon, canopy: false },
    { y: 42.0, w: 11.5, d: 11, color: PAL.skyBlue, canopy: true },
  ], 9.0, PAL.skyBlue);
  // Iconic giant Sky Ring Emblem perched atop Sky Tower (reaching Y=54m!)
  for (let a = 0; a < 28; a++) {
    const ang = (a / 28) * Math.PI * 2;
    mesh.cbox(Math.cos(ang) * 4.5, 51.0 + Math.sin(ang) * 4.5, -80, 1.5, 1.5, 1.5, a % 7 === 0 ? PAL.lemon : PAL.skyBlue, MAT.GLOSSY);
  }
  signBatch.add(0, 51.0, -78.8, 5.4, 5.4, '+Z', createLogoCanvas(), { emissive: 0.08 });
  // Windsock mast next to ring
  mesh.box(5.5, 47.0, -80.25, 6.0, 54.5, -79.75, PAL.white, MAT.METAL);

  // Sky Tower Conveyor Belt
  const skyConveyor = addConveyorBelt(mesh, 10.5, 2.25, -42, 7.5, 34.25, -74);

  // === 3. SLIDE #1: VERTICAL HIGH-SPEED DROP + GLASS LAUNCH CAPSULE ===
  // From Top Platform Y=42, near-vertical plunge straight forward down to long deceleration channel Z=-34!
  const dropCapsulePos = [-2.5, 43.25, -73.8];
  // Glass vertical launch capsule housing
  glassMesh.box(dropCapsulePos[0] - 1.5, 42.2, dropCapsulePos[2] - 1.5, dropCapsulePos[0] + 1.5, 45.8, dropCapsulePos[2] + 1.5, [0.78, 0.96, 1.0], MAT.GLOSSY, { wet: 0.95 });
  // Countdown light header ring (animated glow driven by events.js!)
  mesh.box(dropCapsulePos[0] - 1.6, 45.8, dropCapsulePos[2] - 1.6, dropCapsulePos[0] + 1.6, 46.5, dropCapsulePos[2] + 1.6, PAL.white, MAT.GLOSSY);
  const dropSpline = new CatmullSpline([
    [-2.5, 42.0, -73.8],
    [-2.5, 36.0, -72.0],
    [-2.5, 23.0, -68.5],
    [-2.5, 11.5, -63.0],
    [-2.5, 4.8, -54.0],
    [-2.5, 2.6, -44.0],
    [-2.5, 2.2, -33.5],
  ], false, 20);
  addOpenSlide(mesh, waterMesh, dropSpline, { width: 2.0, wallH: 1.05, color: PAL.coral, stripeColor: PAL.white, floorYAt });
  // Long straight deceleration pool
  addSplashPool(mesh, waterMesh, -5.5, -45, 0.5, -31.5, deckY, 2.05, 0.45);

  // === 4. SLIDE #2: VERTICAL 360° LOOP SLIDE (Transparent Cyan Loop!) ===
  const loopSpline = new CatmullSpline([
    [-6.0, 42.2, -76.0],
    [-11.5, 32.0, -67.0],
    [-15.0, 20.5, -58.5],
    [-16.0, 12.2, -52.0], // bottom entry of vertical loop
    [-16.0, 14.5, -46.5], // climbing front
    [-16.0, 23.5, -45.5], // rising up
    [-16.0, 29.0, -50.0], // TOP of 360° vertical loop!
    [-16.0, 23.5, -54.8], // plunging back side
    [-15.2, 12.6, -53.2], // exit loop slightly offset East-West so no clipping!
    [-14.2, 7.2, -45.5],
    [-14.2, 3.0, -37.5],
    [-14.2, 2.1, -33.5],
  ], false, 20);
  addTubeSlide(mesh, glassMesh, waterMesh, loopSpline, {
    radius: 1.25, color: PAL.mint, accentColor: PAL.white, mode: 'windowed',
    glassStart: 0.30, glassEnd: 0.78, floorYAt, stepDist: 0.95,
  });
  addSplashPool(mesh, waterMesh, -18.5, -40, -10.5, -31.5, deckY, 1.95, 0.65);

  // === 5. SLIDES #3 & #4: DOUBLE HELIX TUBES (Entwined Sky Blue & Lemon Yellow!) ===
  const helixPtsA = [];
  const helixPtsB = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const ang = t * Math.PI * 3.8;
    const r = 4.6;
    const cx = -28.0 + t * 4.0;
    const cz = -70.0 + t * 30.0;
    const y = 34.0 * (1 - t) + 2.4 * t;
    helixPtsA.push([cx + Math.cos(ang) * r, y, cz + Math.sin(ang) * r]);
    helixPtsB.push([cx + Math.cos(ang + Math.PI) * r, y, cz + Math.sin(ang + Math.PI) * r]);
  }
  const helixSplineA = new CatmullSpline(helixPtsA, false, 14);
  const helixSplineB = new CatmullSpline(helixPtsB, false, 14);
  addTubeSlide(mesh, glassMesh, waterMesh, helixSplineA, { radius: 1.15, color: PAL.skyBlue, mode: 'windowed', floorYAt, stepDist: 1.05 });
  addTubeSlide(mesh, glassMesh, waterMesh, helixSplineB, { radius: 1.15, color: PAL.lemon, mode: 'windowed', floorYAt, stepDist: 1.05 });
  addSplashPool(mesh, waterMesh, -32, -45, -19.5, -32, deckY, 1.95, 0.7);

  // === 6. SLIDE #5..#10: 6-LANE RAINBOW RACER (起伏波浪竞速滑道 + Rank Lights!) ===
  const rainbowSplines = [];
  for (let lane = 0; lane < 6; lane++) {
    const lx = 10.0 + lane * 3.0;
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const z = -74.0 + t * 39.0;
      // Undulating wave bumps along the racing chute!
      const bump = Math.sin(t * Math.PI * 4) * 1.1 * (1 - t * 0.65);
      const y = 34.0 * Math.pow(1 - t, 1.38) + 2.2 * t + bump;
      pts.push([lx, Math.max(2.1, y), z]);
    }
    const sp = new CatmullSpline(pts, false, 14);
    rainbowSplines.push(sp);
    addOpenSlide(mesh, waterMesh, sp, {
      width: 1.95, wallH: 0.75, color: RAINBOW_LANES[lane], stripeColor: PAL.white, striped: false, stepDist: 1.1, floorYAt, pillarEvery: 14,
    });
  }
  addSplashPool(mesh, waterMesh, 7.5, -42, 28.0, -31.5, deckY, 1.95, 0.55);
  // Finish-line gantry & LIVE 6-lane rank board above Rainbow Racer!
  mesh.box(7.5, deckY, -34.5, 8.25, 10.25, -33.75, PAL.white, MAT.METAL);
  mesh.box(27.25, deckY, -34.5, 28.0, 10.25, -33.75, PAL.white, MAT.METAL);
  mesh.box(7.25, 8.25, -34.75, 28.25, 10.5, -33.5, PAL.skyBlue, MAT.GLOSSY);
  const rankCanvas = createRankBoardCanvas();
  signBatch.add(17.75, 9.35, -33.4, 13.5, 3.35, '+Z', rankCanvas, { emissive: 0.45, dynamicId: 'rankBoard' });

  // =========================================================================
  // 7. EXTREME SLIDE ZONE (West Wing: Tower X=-84, Z=-74, Base 12 -> Top 36!)
  // =========================================================================
  addSlideTower(mesh, -84, -74, 12.0, [
    { y: 26.0, w: 10.5, d: 10.5, color: PAL.lavender, canopy: false },
    { y: 31.5, w: 11.5, d: 11.5, color: PAL.pink, canopy: true },
  ], 8.0, PAL.pink);
  const extremeConveyor = addConveyorBelt(mesh, -73, 2.25, -40, -78, 31.5, -69);

  // --- Giant Sideways Funnel (Tornado 巨型漏斗 at X=-98, Z=-56) ---
  const funnelInSpline = new CatmullSpline([
    [-89, 31.8, -72], [-94, 27.0, -66], [-97, 20.5, -61], [-98, 16.5, -59],
  ], false, 14);
  addOpenSlide(mesh, waterMesh, funnelInSpline, { width: 2.6, color: PAL.skyBlue, floorYAt });
  // Massive megaphone voxel funnel cone opening forward (+Z) & downward!
  const fcX = -98, fcY = 12.0, fcZ = -58;
  for (let i = 0; i <= 14; i++) {
    const t = i / 14; // 0=narrow back throat, 1=huge front mouth
    const r = 2.0 + t * 7.8;
    const zPos = fcZ + t * 14.0;
    const yPos = fcY - t * 2.2;
    const col = i % 3 === 0 ? PAL.lemon : (i % 3 === 1 ? PAL.skyBlue : PAL.white);
    const segs = Math.max(16, Math.round(r * 3.8));
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      mesh.cbox(fcX + Math.cos(ang) * r, yPos + Math.sin(ang) * r, zPos, 1.35, 1.35, 1.35, col, MAT.GLOSSY, { wet: 0.7 });
    }
  }
  mesh.box(fcX - 8.5, 2.0, fcZ + 4, fcX - 7.5, 10.5, fcZ + 5, PAL.white, MAT.METAL);
  mesh.box(fcX + 7.5, 2.0, fcZ + 4, fcX + 8.5, 10.5, fcZ + 5, PAL.white, MAT.METAL);
  addSplashPool(mesh, waterMesh, -106, -47, -90, -34, deckY, 1.95, 0.8);

  // --- Giant Space Bowl (巨碗 at X=-66, Z=-56) ---
  const bowlInSpline = new CatmullSpline([
    [-79, 31.2, -72], [-73, 25.0, -67], [-68, 18.0, -64], [-61, 15.0, -59],
  ], false, 14);
  addOpenSlide(mesh, waterMesh, bowlInSpline, { width: 2.3, color: PAL.mint, floorYAt });
  const bcX = -66, bcY = 9.0, bcZ = -56;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10; // 0=center throat hole, 1=outer wide rim
    const r = 2.0 + t * 6.5;
    const y = bcY + Math.pow(t, 0.75) * 6.5;
    const segs = Math.max(14, Math.round(r * 4));
    const col = i % 2 === 0 ? PAL.mint : PAL.white;
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      mesh.cbox(bcX + Math.cos(ang) * r, y, bcZ + Math.sin(ang) * r, 1.2, 1.0, 1.2, col, MAT.GLOSSY, { wet: 0.75 });
    }
  }
  mesh.box(bcX - 6.0, 2.0, bcZ - 6.0, bcX - 5.2, 14.5, bcZ - 5.2, PAL.white, MAT.METAL);
  mesh.box(bcX + 5.2, 2.0, bcZ + 5.2, bcX + 6.0, 14.5, bcZ + 6.0, PAL.white, MAT.METAL);
  addSplashPool(mesh, waterMesh, -74, -63, -58, -42, deckY, 1.95, 0.9);

  // --- U-Halfpipe Boomerang (U 型滑板 at X=-114, Z=-64..-38) ---
  const uPts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const z = -70 + t * 34; // deep dip centered at z=-53
    const norm = (t - 0.5) * 2; // -1..+1
    const y = 4.5 + Math.pow(Math.abs(norm), 1.85) * 21.0;
    uPts.push([-115, y, z]);
  }
  const uSpline = new CatmullSpline(uPts, false, 16);
  addOpenSlide(mesh, waterMesh, uSpline, { width: 4.5, wallH: 1.5, color: PAL.pink, stripeColor: PAL.white, floorYAt, stepDist: 1.15 });
  addSplashPool(mesh, waterMesh, -120, -41, -110, -33, deckY, 1.95, 0.75);

  // --- Black Hole Dark Tube (黑洞管道 w/ Stars & Neon Rings!) ---
  const blackSpline = new CatmullSpline([
    [-80, 26.2, -70],
    [-70, 21.0, -68],
    [-55, 16.5, -62],
    [-46, 11.2, -55],
    [-52, 6.4, -47],
    [-48, 2.6, -38],
    [-48, 2.1, -34],
  ], false, 18);
  addTubeSlide(mesh, glassMesh, waterMesh, blackSpline, { radius: 1.35, color: PAL.blackHole, mode: 'blackHole', floorYAt, stepDist: 1.05 });
  addSplashPool(mesh, waterMesh, -52, -40, -44, -32, deckY, 1.95, 0.65);

  // =========================================================================
  // 8. FAMILY SLIDE ZONE (East Wing: Tower X=+84, Z=-72, Base 10 -> Top 28!)
  // =========================================================================
  addSlideTower(mesh, 84, -72, 10.0, [
    { y: 21.5, w: 10.0, d: 10.0, color: PAL.mint, canopy: false },
    { y: 26.0, w: 11.0, d: 11.0, color: PAL.lemon, canopy: true },
  ], 8.0, PAL.mint);
  const familyConveyor = addConveyorBelt(mesh, 72, 2.25, -40, 77, 26.0, -67);

  // --- Wide Family Raft Slide (passing through waterfall arch!) ---
  const familySpline = new CatmullSpline([
    [79, 26.2, -69],
    [66, 20.5, -66],
    [57, 15.0, -58],
    [63, 10.2, -50], // passes under rock waterfall arch!
    [70, 5.5, -46],
    [66, 2.4, -38],
  ], false, 18);
  addOpenSlide(mesh, waterMesh, familySpline, { width: 3.8, wallH: 1.2, color: PAL.lemon, stripeColor: PAL.white, floorYAt });
  // Waterfall arch spanning over Family Raft slide at (63, 10.2, -50)
  mesh.box(58, 2.0, -51.5, 59.5, 16.5, -48.5, PAL.rockMid, MAT.ROCK);
  mesh.box(66.5, 2.0, -51.5, 68.0, 16.5, -48.5, PAL.rockMid, MAT.ROCK);
  mesh.box(58, 15.0, -52.0, 68.0, 17.25, -48.0, PAL.rockLight, MAT.ROCK, { wet: 0.65 });
  addSplashPool(mesh, waterMesh, 59, -45, 73, -33, deckY, 1.95, 0.7);

  // --- Parent-Child Dual Tubes (Mint & Lavender) ---
  const pcSplineA = new CatmullSpline([
    [87, 22.0, -68], [94, 17.5, -62], [89, 12.2, -55], [96, 6.8, -48], [92, 2.5, -39],
  ], false, 16);
  const pcSplineB = new CatmullSpline([
    [90, 22.0, -68], [99, 17.0, -61], [95, 11.5, -53], [101, 6.2, -46], [96, 2.5, -39],
  ], false, 16);
  addTubeSlide(mesh, glassMesh, waterMesh, pcSplineA, { radius: 1.1, color: PAL.mint, mode: 'windowed', floorYAt });
  addTubeSlide(mesh, glassMesh, waterMesh, pcSplineB, { radius: 1.1, color: PAL.lavender, mode: 'windowed', floorYAt });
  addSplashPool(mesh, waterMesh, 88, -44, 102, -33, deckY, 1.95, 0.65);

  // --- 3 Short Wide Wave Slides on East Gentle Slope ---
  const shortCols = [PAL.skyBlue, PAL.pink, PAL.lemon];
  for (let i = 0; i < 3; i++) {
    const sx = 109 + i * 3.8;
    const sp = new CatmullSpline([
      [sx, 14.2, -58], [sx, 10.0, -52], [sx, 6.8, -47], [sx, 4.2, -42], [sx, 2.3, -38],
    ], false, 12);
    addOpenSlide(mesh, waterMesh, sp, { width: 2.3, wallH: 0.75, color: shortCols[i], striped: false, floorYAt });
  }
  addSplashPool(mesh, waterMesh, 106, -44, 121, -33, deckY, 1.95, 0.6);

  // =========================================================================
  // 9. WATER COASTER (Launches Family Tower Y=24 -> Loops East over Lazy River -> End Pool!)
  // =========================================================================
  const coasterSpline = new CatmullSpline([
    [88, 24.5, -72],
    [106, 17.5, -70],
    [126, 10.5, -62], // first plunge
    [136, 15.8, -46], // JET UPHILL #1!
    [136, 8.2, -26],  // plunge crossing North Lazy River!
    [136, 14.5, -4],  // JET UPHILL #2!
    [134, 7.6, 16],   // sweep over East Lazy River!
    [118, 12.2, 26],  // JET UPHILL #3 curving inward!
    [100, 4.8, 27],
    [86, 2.3, 27],    // splash into Mid-East end pool!
  ], false, 20);
  addOpenSlide(mesh, waterMesh, coasterSpline, {
    width: 2.8, wallH: 1.05, color: PAL.skyBlue, stripeColor: PAL.mint, floorYAt, pillarEvery: 10,
  });
  // Add translucent aqua canopy arches on uphill jet-boost sections + blue jet nozzle bars!
  for (let i = 0; i < 6; i++) {
    const t = 0.25 + i * 0.03;
    const { pos } = coasterSpline.sampleT(t);
    glassMesh.cbox(pos[0], pos[1] + 2.0, pos[2], 3.2, 0.4, 1.5, [0.76, 0.96, 1.0], MAT.GLOSSY);
  }
  addSplashPool(mesh, waterMesh, 76, 21, 92, 33, deckY, 1.85, 0.75);

  // =========================================================================
  // 10. SURF SIMULATOR (Mid-East: X=92, Z=-2)
  // =========================================================================
  const sx = 92, sz = -2;
  // White housing frame sloping smoothly down toward -X
  mesh.box(sx - 9.0, deckY, sz - 7.5, sx + 9.0, deckY + 1.0, sz + 7.5, PAL.white, MAT.GLOSSY);
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const rx = sx - 7.0 + t * 14.0;
    const ry = deckY + 0.5 + t * t * 3.5;
    mesh.box(rx - 0.65, deckY, sz - 6.0, rx + 0.65, ry, sz + 6.0, PAL.skyDeep, MAT.TILE, { wet: 1.0 });
    // Continuous sheet-wave surface curving up the ramp (poolType = 4!)
    waterMesh.flatRect(rx - 0.65, sz - 5.6, rx + 0.65, sz + 5.6, ry + 0.14, 0.35, 4, -2.5, 0, 1, 4);
  }
  // High cushioned side walls
  mesh.box(sx - 8.5, deckY + 0.5, sz - 6.75, sx + 8.5, deckY + 4.0, sz - 5.75, PAL.skyBlue, MAT.GLOSSY);
  mesh.box(sx - 8.5, deckY + 0.5, sz + 5.75, sx + 8.5, deckY + 4.0, sz + 6.75, PAL.skyBlue, MAT.GLOSSY);
  // Spectator bleacher stands beside Surf Simulator
  for (let step = 0; step < 3; step++) {
    mesh.box(sx - 7.0, deckY, sz - 12.5 + step * 1.25, sx + 7.0, deckY + 1.5 - step * 0.45, sz - 11.25 + step * 1.25, step % 2 === 0 ? PAL.white : PAL.lemon, MAT.GLOSSY);
  }
  // Surfboard rack stacked with bright voxel boards
  mesh.box(sx - 10.5, deckY, sz - 3.5, sx - 9.75, deckY + 2.5, sz + 3.5, PAL.woodLight, MAT.WOOD);
  const bCols = [PAL.pink, PAL.lemon, PAL.mint, PAL.skyBlue, PAL.coral];
  for (let b = 0; b < 5; b++) {
    mesh.cbox(sx - 10.1, deckY + 1.65, sz - 2.4 + b * 1.2, 0.35, 2.75, 0.7, bCols[b], MAT.GLOSSY, { step: MINI });
  }
  const surfTitle = createShopSignCanvas('SR', '冲浪模拟器', 'FLOW RIDER', '#31B2F4');
  signBatch.add(sx + 8.6, deckY + 5.5, sz, 7.6, 2.3, '-X', surfTitle);

  return {
    dropCapsulePos,
    dropSpline,
    loopSpline,
    helixSplineA,
    helixSplineB,
    rainbowSplines,
    funnelInSpline,
    funnelCenter: [fcX, fcY, fcZ],
    bowlInSpline,
    bowlCenter: [bcX, bcY, bcZ],
    uSpline,
    blackSpline,
    familySpline,
    pcSplineA,
    pcSplineB,
    coasterSpline,
    waterfalls,
    conveyors: [skyConveyor, extremeConveyor, familyConveyor],
    windsockAnchor: [5.75, 54.0, -80.0],
    surfCenter: [sx, deckY + 2.5, sz],
  };
}
