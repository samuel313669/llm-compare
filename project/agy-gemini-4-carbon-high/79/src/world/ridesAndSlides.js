import * as THREE from '../vendor/three.module.min.js';
import { MAT, PALETTE } from '../materials.js';
import { SparseVoxelMesher, VoxelBatchBuilder } from '../voxelEngine.js';

/**
 * Builds Sky Tower, West Extreme Tower, East Family Tower, Tube Conveyors,
 * all 15 true-0.25m-voxel Waterslides (including Funnel, Bowl, Halfpipe, Loop, Helix, Rainbow Racer, Water Coaster),
 * and the FlowRider Surf Simulator.
 */
export function buildRidesAndSlides(structBuilder, terrain, signage, sharedVoxelMat, transVoxelMat) {
  const opaqueVox = new SparseVoxelMesher(0.25);
  const transVox = new SparseVoxelMesher(0.25);
  const dynamicGroup = new THREE.Group();
  const signMeshes = [];

  // Helper to mount a crisp textured rounded signboard onto a voxel frame
  const addSignboard = (x, y, z, w, h, rotY, tex, frameCol = PALETTE.SKY) => {
    structBuilder.box(x, y - h * 0.5 - 0.125, z, w + 0.35, h + 0.35, 0.25, frameCol, MAT.PAINT);
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x + Math.sin(rotY) * 0.16, y, z + Math.cos(rotY) * 0.16);
    m.rotation.y = rotY;
    dynamicGroup.add(m);
    signMeshes.push(m);
  };

  // ============================================================================
  // 1. THREE LANDMARK SLIDE TOWERS + SPIRAL STAIRS + CANOPIES + TUBE CONVEYORS
  // ============================================================================
  buildSlideTower(structBuilder, {
    cx: 0,
    baseY: 14.0,
    cz: -88,
    halfW: 5.5,
    platforms: [27.0, 39.0, 50.0],
    roofY: 55.0,
    accentCol: PALETTE.SKY,
    isSkyTower: true,
  });
  addSignboard(0, 52.8, -82.2, 4.4, 1.8, 0, signage.badges.skyTower, PALETTE.SKY);

  // Sky Tower Giant Sun-Ring Top Emblem (Y = 55..60m -> ~46m tower height above summit!)
  const ringCy = 57.5;
  for (let a = 0; a < 48; a++) {
    const ang = (a / 48) * Math.PI * 2;
    const rx = Math.cos(ang) * 3.25;
    const ry = ringCy + Math.sin(ang) * 3.25;
    structBuilder.box(rx, ry - 0.375, -88, 0.75, 0.75, 0.75, PALETTE.LEMON, MAT.PAINT);
    const rx2 = Math.cos(ang) * 4.0;
    const ry2 = ringCy + Math.sin(ang) * 4.0;
    structBuilder.box(rx2, ry2 - 0.25, -88, 0.5, 0.5, 0.5, PALETTE.WHITE, MAT.PAINT);
  }
  // Windsock mast atop Sky Tower
  structBuilder.box(5.0, 55.0, -88, 0.25, 4.75, 0.25, PALETTE.WHITE, MAT.PAINT);

  // Animated Windsock mesh on Sky Tower top
  const windsockBuilder = new VoxelBatchBuilder();
  for (let seg = 0; seg < 7; seg++) {
    const r = 0.45 - seg * 0.045;
    const col = seg % 2 === 0 ? PALETTE.CORAL : PALETTE.WHITE;
    windsockBuilder.box(0.4 + seg * 0.35, -r * 0.5, 0, 0.35, r, r, col, MAT.CLOTH);
  }
  const windsockMesh = new THREE.Mesh(windsockBuilder.buildGeometry(), sharedVoxelMat);
  windsockMesh.position.set(5.0, 59.4, -88);
  dynamicGroup.add(windsockMesh);

  // West Extreme Slide Tower (-88, 10.5, -82) — noticeably shorter than Sky Tower (§2.1)
  buildSlideTower(structBuilder, {
    cx: -88,
    baseY: 10.5,
    cz: -82,
    halfW: 4.5,
    platforms: [23.0, 32.5],
    roofY: 36.75,
    accentCol: PALETTE.SAKURA,
    isSkyTower: false,
  });

  // East Family Slide Tower (+88, 8.0, -80) — shortest of the three towers (§2.1)
  buildSlideTower(structBuilder, {
    cx: 88,
    baseY: 8.0,
    cz: -80,
    halfW: 4.5,
    platforms: [17.5, 24.5],
    roofY: 28.75,
    accentCol: PALETTE.MINT,
    isSkyTower: false,
  });

  // Mountain Access Stairways connecting Foothill Promenade up to all 3 Slide Towers (§2.4)
  structBuilder.staircase(-5.5, 0.5, -55, -5.5, 14.0, -82.5, 2.5, PALETTE.TILE_CREAM, PALETTE.SKY, MAT.TILE);
  structBuilder.staircase(-83, 0.5, -55, -83, 10.5, -77.5, 2.25, PALETTE.TILE_CREAM, PALETTE.SAKURA, MAT.TILE);
  structBuilder.staircase(83, 0.5, -55, 83, 8.0, -75.5, 2.5, PALETTE.TILE_CREAM, PALETTE.MINT, MAT.TILE);

  // Three Tube Conveyor Belts carrying empty tubes back up each tower (§17.1)
  const conveyors = [
    { start: new THREE.Vector3(-15, 1.0, -52), end: new THREE.Vector3(-5.5, 50.0, -88), color: PALETTE.SKY },
    { start: new THREE.Vector3(-96, 1.0, -52), end: new THREE.Vector3(-92.5, 32.5, -82), color: PALETTE.SAKURA },
    { start: new THREE.Vector3(96, 1.0, -52),  end: new THREE.Vector3(92.5, 24.5, -80), color: PALETTE.MINT },
  ];
  for (const cv of conveyors) {
    structBuilder.beam3D(cv.start.x - 0.5, cv.start.y, cv.start.z, cv.end.x - 0.5, cv.end.y, cv.end.z, 0.25, PALETTE.WHITE, MAT.PAINT);
    structBuilder.beam3D(cv.start.x + 0.5, cv.start.y, cv.start.z, cv.end.x + 0.5, cv.end.y, cv.end.z, 0.25, PALETTE.WHITE, MAT.PAINT);
    structBuilder.beam3D(cv.start.x, cv.start.y - 0.15, cv.start.z, cv.end.x, cv.end.y - 0.15, cv.end.z, 0.5, cv.color, MAT.SLIDE);
  }

  // ============================================================================
  // 2. VOXEL WATERSLIDE SPLINE EXTRUDER HELPER
  // ============================================================================
  const hollowJobs = [];
  const waterRibbons = [];

  const stampWaterslide = (curve, {
    innerR = 0.85,
    wallThick = 0.32,
    mode = 'open', // 'open' | 'closed' | 'skylight' | 'transparent' | 'starhole'
    color = PALETTE.SKY,
    rimColor = PALETTE.WHITE,
    supportStride = 11.0,
    hasWaterStream = true,
  }) => {
    const len = curve.getLength();
    const steps = Math.ceil(len / 0.20);
    const outerR = innerR + wallThick;
    const upVec = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const distAlong = u * len;
      const p = curve.getPoint(u);
      const tan = curve.getTangent(u);

      // Robust Frenet frame that handles near-vertical drops & vertical 360 loops cleanly!
      let side = new THREE.Vector3().crossVectors(tan, upVec);
      if (side.lengthSq() < 0.01) {
        side.set(1, 0, 0);
      } else {
        side.normalize();
      }
      let binorm = new THREE.Vector3().crossVectors(side, tan).normalize();
      // For vertical loop inverted apex, keep 'open' slides upright; closed/transparent rings are 360 symmetric!
      if (mode === 'open' && binorm.y < 0) {
        binorm.negate();
      }

      const ringSamples = Math.max(18, Math.ceil(outerR * 22));
      for (let a = 0; a < ringSamples; a++) {
        const theta = (a / ringSamples) * Math.PI * 2; // 0 = right, PI/2 = top, -PI/2 (3PI/2) = bottom
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        if (mode === 'open') {
          // U-trough covers bottom + generous banked side walls (sinT <= 0.22)
          if (sinT > 0.24) continue;
        }

        const isTopWindow = sinT > 0.28;
        const isRim = mode === 'open' && sinT > 0.08;

        for (let rStep = innerR; rStep <= outerR + 0.01; rStep += 0.22) {
          const wx = p.x + side.x * cosT * rStep + binorm.x * sinT * rStep;
          const wy = p.y + side.y * cosT * rStep + binorm.y * sinT * rStep;
          const wz = p.z + side.z * cosT * rStep + binorm.z * sinT * rStep;

          if (mode === 'transparent') {
            const isFlange = (Math.floor(distAlong * 0.4) !== Math.floor((distAlong - 0.22) * 0.4));
            if (isFlange && rStep >= outerR - 0.12) {
              opaqueVox.setWorld(wx, wy, wz, PALETTE.WHITE, MAT.PAINT);
            } else {
              transVox.setWorld(wx, wy, wz, PALETTE.GLASS_TINT, MAT.SLIDE);
            }
          } else if (mode === 'skylight' && isTopWindow && (Math.floor(distAlong * 0.55) % 2 === 0)) {
            transVox.setWorld(wx, wy, wz, PALETTE.CYAN_ICE, MAT.SLIDE);
          } else if (mode === 'starhole') {
            const ringIdx = Math.floor(distAlong / 4.2);
            const isNeonRing = Math.abs(distAlong - ringIdx * 4.2) < 0.28;
            if (isNeonRing) {
              const neonCols = [PALETTE.NEON_CYAN, PALETTE.NEON_PINK, PALETTE.NEON_GOLD];
              opaqueVox.setWorld(wx, wy, wz, neonCols[ringIdx % 3], MAT.EMISSIVE);
            } else {
              opaqueVox.setWorld(wx, wy, wz, PALETTE.NAVY_DARK, MAT.SLIDE);
            }
          } else {
            opaqueVox.setWorld(wx, wy, wz, isRim ? rimColor : color, MAT.SLIDE);
          }
        }
      }

      // Periodic structural voxel support columns down to terrain
      if (supportStride > 0 && i > 6 && i < steps - 4) {
        const prevDist = ((i - 1) / steps) * len;
        if (Math.floor(distAlong / supportStride) > Math.floor(prevDist / supportStride)) {
          const groundY = terrain.getHeightAtWorld(p.x, p.z);
          if (p.y - outerR > groundY + 1.2) {
            structBuilder.box(p.x, groundY, p.z, 0.75, (p.y - outerR) - groundY + 0.25, 0.75, PALETTE.WHITE_SOFT, MAT.PAINT);
            structBuilder.box(p.x, p.y - outerR - 0.25, p.z, innerR * 1.8, 0.5, innerR * 1.8, PALETTE.SKY_LIGHT, MAT.PAINT);
          }
        }
      }
    }

    hollowJobs.push({ curve, innerR });
    if (hasWaterStream) {
      waterRibbons.push({ curve, innerR });
    }
  };

  // ============================================================================
  // 3. BUILD ALL 15 WATERSLIDES ACROSS THE 3 ZONES (§7.1 - §7.4)
  // ============================================================================
  const rideTracks = {};

  // --- 7.1A: Vertical High-Speed Freefall Slide + Transparent Launch Capsule & Trapdoor ---
  const freefallCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-10.0, 50.0, -84.0),
    new THREE.Vector3(-10.0, 46.2, -83.2),
    new THREE.Vector3(-10.0, 32.0, -78.0),
    new THREE.Vector3(-10.0, 14.0, -71.5),
    new THREE.Vector3(-10.0, 3.2,  -65.5),
    new THREE.Vector3(-10.0, 1.0,  -60.0),
    new THREE.Vector3(-10.0, 0.75, -52.0),
    new THREE.Vector3(-10.0, 0.75, -45.5),
  ]);
  // Transparent vertical launch capsule at top (Y = 47.5..51.5)
  for (let y = 47.5; y <= 51.5; y += 0.25) {
    for (let a = 0; a < 20; a++) {
      const th = (a / 20) * Math.PI * 2;
      transVox.setWorld(-10.0 + Math.cos(th) * 1.15, y, -84.0 + Math.sin(th) * 1.15, PALETTE.GLASS_TINT, MAT.SLIDE);
    }
  }
  structBuilder.steppedCylinder(-10.0, 51.5, -84.0, 1.4, 0.5, PALETTE.CORAL, MAT.SLIDE);
  addSignboard(-10.0, 52.8, -82.8, 3.0, 1.25, 0, signage.badges.freefall, PALETTE.CORAL);

  // 3 Countdown Lights atop Launch Capsule + Animated Hinged Trapdoor
  const freefallLights = [];
  for (let k = 0; k < 3; k++) {
    const lGeo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
    const lMat = new THREE.MeshBasicMaterial({ color: 0x334455 });
    const lm = new THREE.Mesh(lGeo, lMat);
    lm.position.set(-10.6 + k * 0.6, 52.0, -82.7);
    dynamicGroup.add(lm);
    freefallLights.push(lm);
  }
  const trapBuilder = new VoxelBatchBuilder();
  trapBuilder.box(0.85, -0.125, 0, 1.75, 0.25, 1.75, PALETTE.CORAL, MAT.SLIDE);
  const trapdoorMesh = new THREE.Mesh(trapBuilder.buildGeometry(), sharedVoxelMat);
  trapdoorMesh.position.set(-10.85, 48.0, -84.0);
  dynamicGroup.add(trapdoorMesh);

  stampWaterslide(freefallCurve, {
    innerR: 0.85,
    mode: 'open',
    color: PALETTE.CORAL,
    rimColor: PALETTE.WHITE,
    supportStride: 9.0,
  });
  rideTracks.freefall = freefallCurve;

  // --- 7.1B: Vertical 360-Degree Transparent Loop Slide ---
  const loopPts = [
    new THREE.Vector3(10.0, 50.0, -84.0),
    new THREE.Vector3(14.0, 35.0, -76.0),
    new THREE.Vector3(17.2, 16.0, -68.0),
    new THREE.Vector3(17.4, 11.5, -63.0), // Bottom entry of vertical loop
  ];
  // Full 360 vertical loop centered at (18.0, 18.0, -61.0) radius 6.5m, slight X helical offset so tubes don't collide!
  for (let k = 1; k <= 16; k++) {
    const ang = -Math.PI * 0.5 + (k / 16) * Math.PI * 2.0;
    const lx = 17.4 + (k / 16) * 2.2;
    const ly = 18.0 + Math.sin(ang) * 6.5;
    const lz = -61.0 + Math.cos(ang) * 6.5;
    loopPts.push(new THREE.Vector3(lx, ly, lz));
  }
  loopPts.push(
    new THREE.Vector3(19.6, 8.5, -55.5),
    new THREE.Vector3(19.0, 2.2, -51.5),
    new THREE.Vector3(18.5, 0.85, -46.5)
  );
  const loopCurve = new THREE.CatmullRomCurve3(loopPts);
  // Stamp entry & exit in Sakura Pink, and the entire 360 vertical loop in crystal-clear transparent tube!
  const loopEntryCurve = new THREE.CatmullRomCurve3(loopPts.slice(0, 5));
  const loopRingCurve = new THREE.CatmullRomCurve3(loopPts.slice(3, 21));
  const loopExitCurve = new THREE.CatmullRomCurve3(loopPts.slice(19));
  stampWaterslide(loopEntryCurve, { innerR: 0.85, mode: 'closed', color: PALETTE.SAKURA, supportStride: 12.0 });
  stampWaterslide(loopRingCurve, { innerR: 0.90, mode: 'transparent', color: PALETTE.GLASS_TINT, supportStride: 8.5 });
  stampWaterslide(loopExitCurve, { innerR: 0.85, mode: 'open', color: PALETTE.SAKURA, supportStride: 8.0 });
  addSignboard(10.0, 52.2, -82.8, 3.0, 1.25, 0, signage.badges.loop, PALETTE.SAKURA);
  rideTracks.loop = loopCurve;

  // --- 7.1C: Intertwined Double-Helix Skylight Tubes (Sky-Blue & Lemon-Yellow) ---
  const buildHelixPoints = (phaseOffset, endX) => {
    const pts = [new THREE.Vector3(phaseOffset === 0 ? -6.5 : -4.5, 39.0, -85.0)];
    const turns = 2.35;
    const samples = 28;
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      const ang = f * turns * Math.PI * 2 + phaseOffset;
      const r = 5.4 - f * 0.6;
      const hx = -25.5 + Math.cos(ang) * r;
      const hz = -66.5 + Math.sin(ang) * r;
      const hy = 36.5 - f * 31.5;
      pts.push(new THREE.Vector3(hx, hy, hz));
    }
    pts.push(new THREE.Vector3(endX, 1.8, -53.5), new THREE.Vector3(endX, 0.85, -47.0));
    return new THREE.CatmullRomCurve3(pts);
  };
  const helixBlueCurve = buildHelixPoints(0, -28.5);
  const helixYellowCurve = buildHelixPoints(Math.PI, -23.0);
  stampWaterslide(helixBlueCurve, { innerR: 0.85, mode: 'skylight', color: PALETTE.SKY, supportStride: 14.0 });
  stampWaterslide(helixYellowCurve, { innerR: 0.85, mode: 'skylight', color: PALETTE.LEMON, supportStride: 14.0 });
  // Central support spine tower inside double helix
  structBuilder.box(-25.5, 4.0, -66.5, 1.5, 33.0, 1.5, PALETTE.WHITE, MAT.PAINT);
  addSignboard(-6.5, 41.4, -83.2, 3.0, 1.25, 0, signage.badges.helix, PALETTE.SKY);
  rideTracks.helixBlue = helixBlueCurve;
  rideTracks.helixYellow = helixYellowCurve;

  // --- 7.1D: 6-Lane Rainbow Racer Wave Slide + Finish Rank Light Gantry ---
  const rainbowCols = [
    PALETTE.CORAL,
    PALETTE.APRICOT,
    PALETTE.LEMON,
    PALETTE.MINT,
    PALETTE.SKY,
    PALETTE.LAVENDER,
  ];
  rideTracks.rainbowLanes = [];
  for (let lane = 0; lane < 6; lane++) {
    const lx = 29.0 + lane * 2.5;
    const lanePts = [];
    for (let s = 0; s <= 18; s++) {
      const f = s / 18;
      const lz = -82.0 + f * 35.5;
      // 3 distinct undulating wave humps down the slope!
      const slopeY = 28.0 * (1.0 - f) + 0.85;
      const hump = (f > 0.12 && f < 0.86) ? Math.sin(f * Math.PI * 5.5) * 1.45 : 0;
      lanePts.push(new THREE.Vector3(lx, Math.max(0.85, slopeY + hump), lz));
    }
    const lCurve = new THREE.CatmullRomCurve3(lanePts);
    stampWaterslide(lCurve, {
      innerR: 0.72,
      wallThick: 0.28,
      mode: 'open',
      color: rainbowCols[lane],
      rimColor: PALETTE.WHITE,
      supportStride: lane % 2 === 0 ? 9.5 : 0,
    });
    rideTracks.rainbowLanes.push(lCurve);
  }
  // Start Canopy & Signboard + Finish-Line Rank Light Gantry (§7.1, §17.2)
  structBuilder.box(35.25, 28.5, -82.5, 16.5, 4.25, 0.5, PALETTE.WHITE, MAT.PAINT);
  structBuilder.box(35.25, 32.5, -81.5, 17.0, 0.5, 3.5, PALETTE.SKY, MAT.PAINT);
  addSignboard(35.25, 31.6, -80.0, 3.4, 1.35, 0, signage.badges.rainbow, PALETTE.APRICOT);

  // Finish-line gantry at Z = -46.5 with 6 individual Rank Indicator Lights
  structBuilder.box(27.0, 0.5, -46.5, 0.75, 5.5, 0.75, PALETTE.WHITE, MAT.PAINT);
  structBuilder.box(43.5, 0.5, -46.5, 0.75, 5.5, 0.75, PALETTE.WHITE, MAT.PAINT);
  structBuilder.box(35.25, 5.5, -46.5, 17.5, 1.0, 0.75, PALETTE.SKY, MAT.PAINT);
  const rainbowRankLights = [];
  for (let lane = 0; lane < 6; lane++) {
    const lx = 29.0 + lane * 2.5;
    const rl = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.65, 0.9),
      new THREE.MeshBasicMaterial({ color: 0x2a4563 })
    );
    rl.position.set(lx, 5.95, -46.5);
    dynamicGroup.add(rl);
    rainbowRankLights.push(rl);
  }

  // --- 7.2A: West Extreme Zone — Giant Tornado Funnel (巨型漏斗) ---
  const funnelEntryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-84.5, 32.5, -80.0),
    new THREE.Vector3(-77.0, 26.5, -75.0),
    new THREE.Vector3(-73.0, 17.5, -69.5),
  ]);
  stampWaterslide(funnelEntryCurve, { innerR: 0.95, mode: 'closed', color: PALETTE.LEMON, supportStride: 8.0 });

  // Build massive tilted voxel horn funnel centered along Z: (-73, 17.0, -69) -> wide mouth (-73, 10.5, -57)
  const funnelSlices = 48;
  for (let i = 0; i <= funnelSlices; i++) {
    const f = i / funnelSlices; // 0 = narrow back neck, 1 = huge open front mouth
    const fz = -69.5 + f * 12.5;
    const fy = 15.8 - f * 3.8;
    const rad = 1.6 + Math.pow(f, 0.82) * 5.4; // flares from 3.2m to 14.0m diameter!
    const stripeCol = (Math.floor(f * 8) % 2 === 0) ? PALETTE.SKY : PALETTE.LEMON;
    const ringSegs = Math.ceil(rad * 26);
    for (let a = 0; a < ringSegs; a++) {
      const th = (a / ringSegs) * Math.PI * 2;
      const wx = -73.0 + Math.cos(th) * rad;
      const wy = fy + Math.sin(th) * rad;
      // Leave bottom spout hole open near f in [0.72, 0.92]
      if (f > 0.72 && f < 0.92 && Math.sin(th) < -0.82) continue;
      opaqueVox.setWorld(wx, wy, fz, stripeCol, MAT.SLIDE);
      opaqueVox.setWorld(wx + Math.cos(th) * 0.24, wy + Math.sin(th) * 0.24, fz, stripeCol, MAT.SLIDE);
    }
  }
  // Funnel cradle A-frame supports & exit spout into splash pool
  structBuilder.beam3D(-80, 0.5, -61, -76, 11.5, -61, 0.75, PALETTE.WHITE, MAT.PAINT);
  structBuilder.beam3D(-66, 0.5, -61, -70, 11.5, -61, 0.75, PALETTE.WHITE, MAT.PAINT);
  const funnelExitCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-73.0, 5.8, -59.0),
    new THREE.Vector3(-73.0, 2.0, -54.0),
    new THREE.Vector3(-73.0, 0.85, -47.5),
  ]);
  stampWaterslide(funnelExitCurve, { innerR: 1.0, mode: 'open', color: PALETTE.SKY, supportStride: 6.0 });
  addSignboard(-84.5, 34.8, -78.0, 3.0, 1.25, 0, signage.badges.funnel, PALETTE.SKY);
  rideTracks.funnelEntry = funnelEntryCurve;
  rideTracks.funnelExit = funnelExitCurve;

  // --- 7.2B: West Extreme Zone — Super Cannonbowl (超级巨碗) ---
  const bowlEntryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-91.5, 32.5, -80.0),
    new THREE.Vector3(-102.0, 23.0, -70.0),
    new THREE.Vector3(-111.5, 13.5, -57.0),
  ]);
  stampWaterslide(bowlEntryCurve, { innerR: 0.9, mode: 'closed', color: PALETTE.MINT, supportStride: 9.0 });

  // 14.5m-diameter circular stepped voxel bowl at (-106, 8.5..14.0, -54) with central vortex drop hole!
  for (let r = 1.6; r <= 7.25; r += 0.22) {
    const f = (r - 1.6) / (7.25 - 1.6);
    const by = 7.2 + Math.pow(f, 0.78) * 6.2;
    const bCol = (Math.floor(f * 6) % 2 === 0) ? PALETTE.MINT : PALETTE.WHITE;
    const segs = Math.ceil(r * 28);
    for (let a = 0; a < segs; a++) {
      const th = (a / segs) * Math.PI * 2;
      const wx = -106.0 + Math.cos(th) * r;
      const wz = -54.0 + Math.sin(th) * r;
      opaqueVox.setWorld(wx, by, wz, bCol, MAT.SLIDE);
      opaqueVox.setWorld(wx, by - 0.25, wz, PALETTE.WHITE_SOFT, MAT.PAINT);
    }
  }
  // Support columns under Super Bowl
  for (let a = 0; a < 6; a++) {
    const th = (a / 6) * Math.PI * 2;
    structBuilder.box(-106 + Math.cos(th) * 5.2, 0.5, -54 + Math.sin(th) * 5.2, 0.75, 10.5, 0.75, PALETTE.WHITE, MAT.PAINT);
  }
  addSignboard(-91.5, 34.8, -78.0, 3.0, 1.25, 0, signage.badges.bowl, PALETTE.MINT);
  rideTracks.bowlEntry = bowlEntryCurve;

  // --- 7.2C: West Extreme Zone — Giant U-Halfpipe / Boomerango (U 型滑板) ---
  const halfpipeEntryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-92.5, 23.0, -82.0),
    new THREE.Vector3(-114.0, 19.0, -76.0),
    new THREE.Vector3(-126.0, 15.5, -66.0),
  ]);
  stampWaterslide(halfpipeEntryCurve, { innerR: 1.05, mode: 'open', color: PALETTE.SAKURA, supportStride: 9.0 });

  // Massive Halfpipe U-Ramp centered at Z = -59, sweeping X from -125 (east wall) down to -132 (trough) and up to -139 (high west wall Y = 18.5m!)
  for (let u = -1.0; u <= 1.0; u += 0.03) {
    const hx = -132.0 + u * 7.5;
    const hy = 3.0 + Math.pow(Math.abs(u), 2.1) * (u < 0 ? 15.5 : 12.0);
    const chevronCol = (Math.floor((u + 1.0) * 6) % 2 === 0) ? PALETTE.SAKURA : PALETTE.LEMON;
    for (let z = -63.0; z <= -54.5; z += 0.24) {
      opaqueVox.setWorld(hx, hy, z, chevronCol, MAT.SLIDE);
      opaqueVox.setWorld(hx, hy - 0.25, z, PALETTE.WHITE, MAT.PAINT);
      if (Math.abs(z + 63.0) < 0.26 || Math.abs(z + 54.5) < 0.26) {
        opaqueVox.setWorld(hx, hy + 0.5, z, PALETTE.WHITE, MAT.SLIDE);
      }
    }
  }
  // Structural towers supporting both walls of the Giant U-Halfpipe
  structBuilder.box(-139.2, 0.5, -58.75, 1.0, 17.5, 8.0, PALETTE.WHITE_SOFT, MAT.PAINT);
  structBuilder.box(-124.8, 0.5, -58.75, 1.0, 14.0, 8.0, PALETTE.WHITE_SOFT, MAT.PAINT);
  rideTracks.halfpipeEntry = halfpipeEntryCurve;

  // --- 7.2D: West Extreme Zone — Black Hole Starlit Enclosed Tube (黑洞管道) ---
  const blackholeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-83.5, 23.0, -80.0),
    new THREE.Vector3(-68.0, 19.0, -76.0),
    new THREE.Vector3(-54.0, 14.0, -68.0),
    new THREE.Vector3(-61.0, 8.5,  -60.0),
    new THREE.Vector3(-54.5, 3.0,  -54.5),
    new THREE.Vector3(-54.5, 0.85, -47.5),
  ]);
  stampWaterslide(blackholeCurve, {
    innerR: 0.85,
    mode: 'starhole',
    color: PALETTE.NAVY_DARK,
    supportStride: 9.5,
    hasWaterStream: false,
  });
  addSignboard(-83.5, 25.2, -78.0, 3.0, 1.25, 0, signage.badges.blackhole, PALETTE.LAVENDER);
  rideTracks.blackhole = blackholeCurve;

  // --- 7.3A: East Family Zone — Extra-Wide Family Mammoth Raft Slide (家庭筏滑道, passes through East Waterfall!) ---
  const familyRaftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(84.0, 24.5, -78.0),
    new THREE.Vector3(72.0, 20.0, -73.0),
    new THREE.Vector3(86.0, 14.8, -67.0),
    new THREE.Vector3(74.0, 9.8,  -61.5), // Passes directly through the East Mountain Waterfall at X=74!
    new THREE.Vector3(85.0, 5.2,  -56.0),
    new THREE.Vector3(81.0, 1.5,  -51.5),
    new THREE.Vector3(81.0, 0.85, -46.5),
  ]);
  stampWaterslide(familyRaftCurve, {
    innerR: 1.65,
    wallThick: 0.35,
    mode: 'open',
    color: PALETTE.MINT,
    rimColor: PALETTE.LEMON,
    supportStride: 9.0,
  });
  addSignboard(84.0, 26.8, -76.2, 3.2, 1.25, 0, signage.badges.familyRaft, PALETTE.MINT);
  rideTracks.familyRaft = familyRaftCurve;

  // --- 7.3B: East Family Zone — Parent-Child Twin Spiral Tubes (亲子双人管道) ---
  const twinACurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(91.0, 17.5, -78.0),
    new THREE.Vector3(104.0, 14.0, -72.0),
    new THREE.Vector3(98.0, 9.5,  -63.0),
    new THREE.Vector3(108.0, 4.8, -56.5),
    new THREE.Vector3(103.0, 0.85, -47.5),
  ]);
  const twinBCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(92.5, 17.5, -77.0),
    new THREE.Vector3(110.0, 13.5, -70.0),
    new THREE.Vector3(103.0, 8.8, -61.0),
    new THREE.Vector3(113.0, 4.2, -55.0),
    new THREE.Vector3(109.0, 0.85, -47.5),
  ]);
  stampWaterslide(twinACurve, { innerR: 0.85, mode: 'skylight', color: PALETTE.SAKURA_SOFT, supportStride: 10.0 });
  stampWaterslide(twinBCurve, { innerR: 0.85, mode: 'open', color: PALETTE.SKY_LIGHT, supportStride: 10.0 });
  rideTracks.twinA = twinACurve;
  rideTracks.twinB = twinBCurve;

  // --- 7.3C: East Family Zone — 3 Hillside Short Wave Slides (短波浪滑梯) ---
  const hillCols = [PALETTE.LEMON, PALETTE.SKY_LIGHT, PALETTE.SAKURA_SOFT];
  rideTracks.hillWaves = [];
  for (let h = 0; h < 3; h++) {
    const hx = 54.0 + h * 4.0;
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hx, 6.8, -64.0),
      new THREE.Vector3(hx, 4.6, -59.5),
      new THREE.Vector3(hx, 3.8, -55.5),
      new THREE.Vector3(hx, 1.2, -51.5),
      new THREE.Vector3(hx, 0.75, -47.5),
    ]);
    stampWaterslide(hCurve, { innerR: 0.85, mode: 'open', color: hillCols[h], supportStride: 0 });
    rideTracks.hillWaves.push(hCurve);
  }

  // --- 7.4A: Master Blaster Uphill Water Coaster (水上过山车: 3 hydro-jet uphill climbs + crosses Lazy River!) ---
  const coasterPts = [
    new THREE.Vector3(93.5, 24.5, -78.0),
    new THREE.Vector3(116.0, 17.5, -70.0),
    new THREE.Vector3(129.0, 9.2,  -55.0), // Dip 1
    new THREE.Vector3(132.0, 14.5, -41.0), // Uphill Climb 1 (crosses high over North-East Lazy River!)
    new THREE.Vector3(134.0, 7.5,  -24.0), // Dip 2
    new THREE.Vector3(133.0, 12.8, -9.0),  // Uphill Climb 2
    new THREE.Vector3(130.0, 5.8,  5.0),   // Dip 3
    new THREE.Vector3(118.0, 9.6,  14.0),  // Uphill Climb 3 (crosses back over East Lazy River!)
    new THREE.Vector3(105.0, 2.2,  17.5),
    new THREE.Vector3(96.0,  0.85, 17.5),  // Mid-Right Finish Pool!
  ];
  const coasterCurve = new THREE.CatmullRomCurve3(coasterPts);
  stampWaterslide(coasterCurve, {
    innerR: 0.95,
    mode: 'open',
    color: PALETTE.APRICOT,
    rimColor: PALETTE.SKY,
    supportStride: 9.0,
  });
  addSignboard(93.5, 26.8, -76.2, 3.2, 1.25, 0, signage.badges.coaster, PALETTE.APRICOT);
  rideTracks.coaster = coasterCurve;
  // Export uphill nozzle zones along coasterCurve u in [0..1] for continuous hydro-jet spray!
  rideTracks.coasterNozzleZones = [0.24, 0.28, 0.50, 0.54, 0.72, 0.76];

  // --- Carve out all hollow slide bores & stamp stepped inner voxel water ribbons ---
  for (const job of hollowJobs) {
    const len = job.curve.getLength();
    const n = Math.ceil(len / 0.22);
    for (let i = 0; i <= n; i++) {
      const p = job.curve.getPoint(i / n);
      opaqueVox.deleteWorldBall(p.x, p.y, p.z, job.innerR - 0.08);
      transVox.deleteWorldBall(p.x, p.y, p.z, job.innerR - 0.08);
    }
  }
  for (const wr of waterRibbons) {
    const len = wr.curve.getLength();
    const n = Math.ceil(len / 0.25);
    for (let i = 0; i <= n; i++) {
      const p = wr.curve.getPoint(i / n);
      transVox.setWorld(p.x, p.y - wr.innerR + 0.16, p.z, PALETTE.CYAN_BRIGHT, MAT.SLIDE);
    }
  }

  // ============================================================================
  // 4. FLOWRIDER SURF SIMULATOR (中右: X = +87, Z = -13) (§7.4)
  // ============================================================================
  buildSurfSimulator(structBuilder, addSignboard, signage);

  const opaqueSlideMesh = new THREE.Mesh(opaqueVox.buildGeometry(), sharedVoxelMat);
  const transSlideMesh = new THREE.Mesh(transVox.buildGeometry(), transVoxelMat);
  transSlideMesh.renderOrder = 3;

  return {
    opaqueSlideMesh,
    transSlideMesh,
    dynamicGroup,
    rideTracks,
    conveyors,
    windsockMesh,
    trapdoorMesh,
    freefallLights,
    rainbowRankLights,
  };
}

function buildSlideTower(b, { cx, baseY, cz, halfW, platforms, roofY, accentCol, isSkyTower }) {
  const topY = roofY;
  // 4 open-lattice corner columns alternating white & sky/accent bands
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = cx + sx * halfW;
      const pz = cz + sz * halfW;
      for (let y = baseY; y < topY; y += 3.0) {
        const segH = Math.min(3.0, topY - y);
        const col = (Math.floor((y - baseY) / 3.0) % 2 === 0) ? PALETTE.WHITE : accentCol;
        b.box(px, y, pz, 1.0, segH, 1.0, col, MAT.PAINT);
      }
    }
  }

  // Diagonal X-bracing & horizontal structural ring frames every 6m
  for (let y = baseY + 5.0; y < topY - 2.0; y += 6.0) {
    b.box(cx, y, cz - halfW, halfW * 2, 0.5, 0.5, PALETTE.WHITE_SOFT, MAT.PAINT);
    b.box(cx, y, cz + halfW, halfW * 2, 0.5, 0.5, PALETTE.WHITE_SOFT, MAT.PAINT);
    b.box(cx - halfW, y, cz, 0.5, 0.5, halfW * 2, PALETTE.WHITE_SOFT, MAT.PAINT);
    b.box(cx + halfW, y, cz, 0.5, 0.5, halfW * 2, PALETTE.WHITE_SOFT, MAT.PAINT);

    if (isSkyTower) {
      b.beam3D(cx - halfW, y - 5.0, cz - halfW, cx + halfW, y, cz - halfW, 0.25, PALETTE.SKY_LIGHT, MAT.PAINT);
      b.beam3D(cx + halfW, y - 5.0, cz - halfW, cx - halfW, y, cz - halfW, 0.25, PALETTE.SKY_LIGHT, MAT.PAINT);
    }
  }

  // Central Spiral Voxel Staircase winding continuously from baseY to highest platform
  const maxPlat = platforms[platforms.length - 1];
  b.steppedCylinder(cx, baseY, cz, 1.0, maxPlat - baseY + 1.0, PALETTE.WHITE, MAT.PAINT);
  for (let y = baseY; y < maxPlat; y += 0.25) {
    const ang = (y - baseY) * 0.52;
    const sx = cx + Math.cos(ang) * 2.3;
    const sz = cz + Math.sin(ang) * 2.3;
    b.box(sx, y, sz, 1.5, 0.25, 1.5, PALETTE.TILE_CREAM, MAT.TILE);
    const rx = cx + Math.cos(ang) * 3.1;
    const rz = cz + Math.sin(ang) * 3.1;
    b.box(rx, y + 0.25, rz, 0.25, 0.75, 0.25, accentCol, MAT.PAINT);
  }

  // Departure Platforms with safety railings
  for (const py of platforms) {
    b.box(cx, py - 0.5, cz, halfW * 2 + 2.5, 0.5, halfW * 2 + 2.5, PALETTE.WHITE, MAT.PAINT);
    b.box(cx, py, cz, halfW * 2 + 2.0, 0.25, halfW * 2 + 2.0, PALETTE.TILE_AQUA, MAT.TILE);
    const rSpan = halfW + 1.1;
    b.box(cx, py + 0.25, cz - rSpan, rSpan * 2, 0.75, 0.25, accentCol, MAT.PAINT);
    b.box(cx - rSpan, py + 0.25, cz, 0.25, 0.75, rSpan * 2, accentCol, MAT.PAINT);
    b.box(cx + rSpan, py + 0.25, cz, 0.25, 0.75, rSpan * 2, accentCol, MAT.PAINT);
  }

  // Stepped Shade Canopy Roof atop tower
  b.box(cx, roofY - 0.5, cz, halfW * 2 + 3.5, 0.5, halfW * 2 + 3.5, accentCol, MAT.PAINT);
  b.box(cx, roofY, cz, halfW * 2 + 2.0, 0.5, halfW * 2 + 2.0, PALETTE.WHITE, MAT.PAINT);
  b.box(cx, roofY + 0.5, cz, halfW * 1.3, 0.5, halfW * 1.3, accentCol, MAT.PAINT);
}

function buildSurfSimulator(b, addSignboard, signage) {
  const cx = 87.0;
  const zFront = -5.0;
  const zBack = -20.5;
  // Inclined padded blue surf ramp sloping upward from front bottom nozzle to back crest (§7.4)
  const steps = 30;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const z = zFront + (zBack - zFront) * f;
    const y = 0.25 + Math.pow(f, 1.25) * 3.25;
    b.box(cx, 0.0, z, 11.5, y, 0.75, PALETTE.SKY_DEEP, MAT.SLIDE);
    // Padded side bolsters
    b.box(cx - 6.0, 0.0, z, 1.0, y + 0.75, 0.75, PALETTE.WHITE, MAT.PAINT);
    b.box(cx + 6.0, 0.0, z, 1.0, y + 0.75, 0.75, PALETTE.WHITE, MAT.PAINT);
    b.box(cx - 6.0, y + 0.75, z, 1.0, 0.25, 0.75, PALETTE.LEMON, MAT.SLIDE);
    b.box(cx + 6.0, y + 0.75, z, 1.0, 0.25, 0.75, PALETTE.LEMON, MAT.SLIDE);
  }
  // Back curl wave wall & signboard
  b.box(cx, 0.5, zBack - 1.0, 13.5, 4.75, 1.5, PALETTE.WHITE, MAT.PAINT);
  addSignboard(cx, 6.2, zBack - 0.8, 3.4, 1.35, 0, signage.badges.surf, PALETTE.SKY);

  // Spectator Bleachers (看台) flanking the surf simulator
  for (let row = 0; row < 3; row++) {
    b.box(cx - 9.0 - row * 1.0, 0.5, -12.5, 1.0, 0.5 + row * 0.5, 11.0, PALETTE.WOOD_LIGHT, MAT.WOOD);
  }
  // Shade awning over bleachers
  b.box(cx - 10.0, 3.75, -12.5, 4.0, 0.25, 11.5, PALETTE.SKY_LIGHT, MAT.CLOTH);
  b.box(cx - 11.5, 0.5, -17.5, 0.25, 3.25, 0.25, PALETTE.WHITE, MAT.PAINT);
  b.box(cx - 11.5, 0.5, -7.5, 0.25, 3.25, 0.25, PALETTE.WHITE, MAT.PAINT);

  // Surfboard Rack (一排冲浪板架) holding 6 upright colorful voxel surfboards!
  b.box(cx + 8.5, 0.5, -12.5, 1.5, 0.25, 7.5, PALETTE.WOOD, MAT.WOOD);
  b.box(cx + 8.5, 1.75, -12.5, 0.25, 0.25, 7.5, PALETTE.WOOD_DARK, MAT.WOOD);
  const boardCols = [PALETTE.LEMON, PALETTE.SAKURA, PALETTE.MINT, PALETTE.SKY, PALETTE.APRICOT, PALETTE.LAVENDER];
  for (let s = 0; s < 6; s++) {
    const bz = -15.5 + s * 1.15;
    b.box(cx + 8.5, 0.75, bz, 0.125, 2.25, 0.625, boardCols[s], MAT.MICRO, { micro: true });
    b.box(cx + 8.5, 3.0, bz, 0.125, 0.375, 0.375, PALETTE.WHITE, MAT.MICRO, { micro: true });
  }
}
