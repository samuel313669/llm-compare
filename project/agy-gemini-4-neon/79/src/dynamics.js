import * as THREE from 'three';
import { PALETTE, clamp, lerp, smoothstep, hash1, snap } from './palette.js';
import { VoxelBatcher, MAT } from './voxelEngine.js';
import { SharedUniforms } from './materials.js';
import { LAZY_RIVER_CURVE, sampleWavePoolSurface, wavePoolHalfWidth } from './terrainAndPools.js';

const CYCLE_DURATION = 60.0; // Master 60s non-overlapping marquee event cycle!

/**
 * Build reusable crisp stepped-voxel geometries for empty swim rings, double rafts,
 * 4-person giant family rafts, racing mats, and float beds (zero characters!).
 */
function createVoxelSwimRingGeometry(outerR = 0.72, innerR = 0.30, height = 0.36, colA = PALETTE.lemon, colB = PALETTE.whitePure) {
  const b = new VoxelBatcher(0.125);
  b.addSteppedRing(0, 0, 0, outerR, innerR, height, colA, 'xz', { mat: MAT.SLIDE });
  // Crisp white accent stripes on 4 sides so rotation/spin is vividly readable!
  b.addCenteredBox(outerR - 0.12, 0.04, 0, 0.25, height, 0.25, colB, { mat: MAT.SLIDE });
  b.addCenteredBox(-(outerR - 0.12), 0.04, 0, 0.25, height, 0.25, colB, { mat: MAT.SLIDE });
  return b.buildGeometry();
}

function createVoxelDoubleRaftGeometry(colA = PALETTE.sakura, colB = PALETTE.whitePure) {
  const b = new VoxelBatcher(0.125);
  // Twin figure-8 joined inflatable rings!
  b.addSteppedRing(0, 0, -0.52, 0.68, 0.26, 0.36, colA, 'xz', { mat: MAT.SLIDE });
  b.addSteppedRing(0, 0, 0.52, 0.68, 0.26, 0.36, colA, 'xz', { mat: MAT.SLIDE });
  b.addCenteredBox(0, 0.05, 0, 0.85, 0.25, 0.38, colB, { mat: MAT.SLIDE });
  return b.buildGeometry();
}

function createVoxelFamilyRaftGeometry() {
  const b = new VoxelBatcher(0.125);
  // Big 4-person yellow & sky-blue circular family raft!
  b.addSteppedRing(0, 0.12, 0, 1.32, 0.72, 0.45, PALETTE.lemon, 'xz', { mat: MAT.SLIDE });
  b.addSteppedCylinder(0, -0.1, 0.1, 0, 0.85, PALETTE.skyBlue, { mat: MAT.SLIDE });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.addCenteredBox(Math.cos(a) * 1.15, 0.2, Math.sin(a) * 1.15, 0.32, 0.38, 0.32, PALETTE.whitePure, { mat: MAT.SLIDE });
  }
  return b.buildGeometry();
}

function createVoxelMatGeometry(color) {
  const b = new VoxelBatcher(0.125);
  b.addBox(-0.38, -0.06, -0.75, 0.38, 0.12, 0.62, color, { mat: MAT.SLIDE });
  b.addBox(-0.38, 0.06, 0.45, 0.38, 0.25, 0.78, PALETTE.whitePure, { mat: MAT.SLIDE });
  return b.buildGeometry();
}

function createVoxelFloatBedGeometry(color) {
  const b = new VoxelBatcher(0.125);
  b.addBox(-0.62, -0.08, -1.12, 0.62, 0.16, 1.12, color, { mat: MAT.SLIDE });
  b.addBox(-0.62, 0.16, -1.12, 0.62, 0.36, -0.72, PALETTE.whitePure, { mat: MAT.SLIDE });
  return b.buildGeometry();
}

/**
 * Pure Deterministic Park Simulation & Voxel Water/Foam/Particle Engine (§3 & §17).
 * Calling update(t) sets the entire park to the EXACT deterministic state at timestamp t.
 */
export function createParkDynamics(scene, voxelMat, frontRefs, slideData, terrainRefs) {
  const dynGroup = new THREE.Group();
  dynGroup.name = 'ParkDynamics';
  scene.add(dynGroup);

  const _dummy = new THREE.Object3D();
  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _right = new THREE.Vector3();
  const _mat4 = new THREE.Matrix4();
  const _quat = new THREE.Quaternion();
  const _lookTarget = new THREE.Vector3();

  // Helper: align rider mesh along tangent + optional banking + spin
  function orientAlongTangent(mesh, pos, tan, bankAngle = 0, spinAngle = 0) {
    mesh.position.copy(pos);
    _lookTarget.copy(pos).add(tan);
    mesh.lookAt(_lookTarget);
    if (bankAngle !== 0) mesh.rotateZ(bankAngle);
    if (spinAngle !== 0) mesh.rotateY(spinAngle);
  }

  // =========================================================================
  // 1. RIDE VEHICLES (EMPTY SWIM RINGS, RAFTS, RACING MATS — ZERO HUMANS!)
  // =========================================================================
  const ringColors = [PALETTE.lemon, PALETTE.sakura, PALETTE.mint, PALETTE.skyLight, PALETTE.coralOrange, PALETTE.lavender];
  const ringGeos = ringColors.map((c) => createVoxelSwimRingGeometry(0.68, 0.28, 0.34, c, PALETTE.whitePure));
  const dblRaftPink = createVoxelDoubleRaftGeometry(PALETTE.sakura, PALETTE.whitePure);
  const dblRaftCyan = createVoxelDoubleRaftGeometry(PALETTE.skyBlue, PALETTE.lemon);
  const familyRaftGeo = createVoxelFamilyRaftGeometry();

  // Helper to spawn a mesh
  const makeMesh = (geo) => {
    const m = new THREE.Mesh(geo, voxelMat);
    m.castShadow = true;
    dynGroup.add(m);
    return m;
  };

  // Dedicated ride meshes for all 13 slides!
  const riders = {
    verticalDrop: makeMesh(ringGeos[1]),     // Sakura ring in Vertical Launch Capsule
    aquaLoop: makeMesh(ringGeos[0]),         // Bright lemon ring whipping around translucent AquaLoop!
    helixBlueA: makeMesh(ringGeos[0]),       // Yellow ring inside blue helix
    helixBlueB: makeMesh(ringGeos[1]),
    helixYellowA: makeMesh(ringGeos[3]),     // Cyan ring inside yellow helix
    helixYellowB: makeMesh(ringGeos[2]),
    tornadoFunnel: makeMesh(dblRaftCyan),    // Double raft oscillating up giant yellow Tornado Funnel!
    spaceBowl: makeMesh(ringGeos[1]),        // Sakura ring spinning in Mint Space Bowl!
    halfPipe: makeMesh(dblRaftPink),         // Double raft soaring up Boomerango Half-Pipe!
    blackHole: makeMesh(ringGeos[0]),        // Glowing-accent yellow ring exiting Black Hole!
    familyRaftA: makeMesh(familyRaftGeo),    // Huge 4-person circular raft on Family Raft Slide!
    familyRaftB: makeMesh(familyRaftGeo),
    familyTwinA: makeMesh(ringGeos[2]),
    familyTwinB: makeMesh(ringGeos[0]),
    shortWaves: [makeMesh(createVoxelMatGeometry(PALETTE.mint)), makeMesh(createVoxelMatGeometry(PALETTE.lemon)), makeMesh(createVoxelMatGeometry(PALETTE.sakura))],
    coasterA: makeMesh(dblRaftCyan),         // Water Coaster raft #1
    coasterB: makeMesh(dblRaftPink),         // Water Coaster raft #2
    rainbowMats: slideData.rainbowLanes.map((l) => makeMesh(createVoxelMatGeometry(l.color))),
  };

  // 18 Empty Swim Rings drifting steadily around the Closed-Loop Lazy River!
  const riverTubes = [];
  for (let i = 0; i < 18; i++) {
    const m = makeMesh(ringGeos[i % ringGeos.length]);
    riverTubes.push({
      mesh: m,
      baseU: i / 18 + (hash1(i * 19.3) - 0.5) * 0.025,
      latOffset: (hash1(i * 31.7) - 0.5) * 4.4,
      spinRate: (hash1(i * 47.1) - 0.5) * 0.8,
    });
  }

  // 16 Floating Swim Rings + 4 Inflatable Float Beds in the Super Wave Pool!
  const wavePoolFloaters = [];
  for (let i = 0; i < 16; i++) {
    const z = -14 + hash1(i * 13.7) * 34; // distributed cleanly across wave pool
    const maxW = wavePoolHalfWidth(z) - 4.5;
    const x = (hash1(i * 29.1) * 2 - 1) * maxW;
    const m = makeMesh(ringGeos[i % ringGeos.length]);
    wavePoolFloaters.push({ mesh: m, baseX: x, baseZ: z, phase: i * 1.13, isBed: false });
  }
  const bedCols = [PALETTE.sakuraLight, PALETTE.lemon, PALETTE.mintLight, PALETTE.skyLight];
  for (let i = 0; i < 4; i++) {
    const z = 4 + i * 4.5;
    const x = (i % 2 === 0 ? -1 : 1) * (10 + i * 3.8);
    const m = makeMesh(createVoxelFloatBedGeometry(bedCols[i]));
    wavePoolFloaters.push({ mesh: m, baseX: x, baseZ: z, phase: i * 1.7 + 0.5, isBed: true });
  }

  // Tube Conveyor Belts (6 climbing tubes per tower = 18 total climbing tubes!)
  const conveyorTubes = [];
  for (let cIdx = 0; cIdx < slideData.conveyors.length; cIdx++) {
    const conv = slideData.conveyors[cIdx];
    for (let k = 0; k < 6; k++) {
      const m = makeMesh(ringGeos[(cIdx * 3 + k) % ringGeos.length]);
      conveyorTubes.push({ mesh: m, start: conv.conveyorStart, end: conv.conveyorEnd, offset: k / 6, speed: 0.075 });
    }
  }

  // =========================================================================
  // 2. INSTANCED VOXEL FOAM BLOCKS (§3 "一块块贴着水面的扁平小方块，按体素网格排开")
  // =========================================================================
  const MAX_FOAM = 2200;
  const foamGeo = new THREE.BoxGeometry(0.45, 0.07, 0.45);
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xf0fdff,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const foamInst = new THREE.InstancedMesh(foamGeo, foamMat, MAX_FOAM);
  foamInst.frustumCulled = false;
  foamInst.renderOrder = 5;
  dynGroup.add(foamInst);

  // Precompute static shoreline/edge foam anchors (snapped strictly to 0.25m voxel grid!)
  const staticShoreFoam = [];
  // Wave pool stepped side walls
  for (let z = -21; z <= 25; z += 1.4) {
    const hw = snap(wavePoolHalfWidth(z), 0.25) - 0.35;
    staticShoreFoam.push({ x: -hw, y: -0.11, z: snap(z, 0.25), phase: z * 0.4, wavePool: true });
    staticShoreFoam.push({ x: hw, y: -0.11, z: snap(z, 0.25), phase: z * 0.4 + 2.0, wavePool: true });
  }
  // Wave pool deep wall
  for (let x = -21; x <= 21; x += 1.5) {
    staticShoreFoam.push({ x: snap(x, 0.25), y: -0.11, z: -21.75, phase: x * 0.3, wavePool: true });
  }
  // Lazy River bank foam (both inner & outer stepped edges)
  for (let i = 0; i < 140; i++) {
    const u = i / 140;
    const p = LAZY_RIVER_CURVE.getPointAt(u);
    const t = LAZY_RIVER_CURVE.getTangentAt(u).normalize();
    const r = new THREE.Vector3().crossVectors(t, _up).normalize();
    for (const side of [-1, 1]) {
      const fx = snap(p.x + r.x * side * 4.55, 0.25);
      const fz = snap(p.z + r.z * side * 4.55, 0.25);
      staticShoreFoam.push({ x: fx, y: -0.15, z: fz, phase: i * 0.61 + side, wavePool: false });
    }
  }
  // Pool edges (Activity Pool, Kids Splash Pool, Surf bottom catch)
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const tx = -91 + Math.cos(a) * 21.5;
    const tz = 22 + Math.sin(a) * 16.5;
    staticShoreFoam.push({ x: snap(clamp(tx, -113.5, -68.5), 0.25), y: -0.15, z: snap(clamp(tz, 4.5, 39.5), 0.25), phase: i * 0.5, wavePool: false });
  }
  // Onsen circular rim foam
  for (const op of terrainRefs.onsenSpecs) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      staticShoreFoam.push({
        x: snap(op.cx + Math.cos(a) * (op.r - 0.55), 0.25),
        y: op.y + 0.11,
        z: snap(op.cz + Math.sin(a) * (op.r - 0.55), 0.25),
        phase: i * 0.7 + op.y,
        wavePool: false,
      });
    }
  }

  // =========================================================================
  // 3. INSTANCED FLOWING VOXEL WATER STREAM BARS (§3 "半透明的体素条一节节连成")
  // =========================================================================
  const MAX_STREAMS = 1500;
  const streamGeo = new THREE.BoxGeometry(0.32, 0.72, 0.32);
  const streamMat = new THREE.MeshLambertMaterial({
    color: 0xaef8ff,
    emissive: 0x35c9f5,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const streamInst = new THREE.InstancedMesh(streamGeo, streamMat, MAX_STREAMS);
  streamInst.frustumCulled = false;
  streamInst.renderOrder = 4;
  dynGroup.add(streamInst);

  // Define all continuous vertical waterfall cascades!
  const waterfalls = [
    // Lazy River Overhanging Waterfall Curtain (x = +19..+29, z = -43.75, y = 5.4 -> -0.2)
    { x0: 19.0, x1: 29.0, z: -43.75, yTop: 5.4, yBot: -0.25, cols: 16, speed: 6.5 },
    // Slide Mountain Main Central Cascade (behind wave maker, x = 1..9, z = -61, y = 13.5 -> 0)
    { x0: 1.0, x1: 9.0, z: -61.5, yTop: 13.5, yBot: 0.0, cols: 12, speed: 7.5 },
    // Slide Mountain West Cascade (x = -47..-41, z = -65, y = 10.5 -> 0)
    { x0: -47.0, x1: -41.0, z: -65.5, yTop: 10.5, yBot: 0.0, cols: 8, speed: 7.0 },
    // Family Raft Slide Waterfall Arch Curtain (x = 74.2..78.8, z = -68, y = 13.5 -> 9.8)
    { x0: 74.2, x1: 78.8, z: -68.0, yTop: 13.6, yBot: 9.8, cols: 8, speed: 6.2 },
    // Onsen Terraced Overflow Curtains (upper pools spilling into lower pools!)
    { x0: -96.5, x1: -93.5, z: -22.5, yTop: 2.6, yBot: 1.75, cols: 4, speed: 3.5 },
    { x0: -96.0, x1: -92.0, z: -18.5, yTop: 1.85, yBot: 1.0, cols: 5, speed: 3.5 },
    { x0: -87.0, x1: -84.0, z: -12.5, yTop: 1.1, yBot: 0.35, cols: 4, speed: 3.5 },
  ];

  // =========================================================================
  // 4. INSTANCED GRID-ALIGNED VOXEL SPLASH / SPRAY / FOUNTAIN / BUBBLE PARTICLES
  //    (§3 "方块始终和网格同向，飞行时不翻滚；淡青白，略透明")
  // =========================================================================
  const MAX_PARTICLES = 2500;
  const partGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  const partMat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const partInst = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
  partInst.frustumCulled = false;
  partInst.renderOrder = 6;
  dynGroup.add(partInst);

  // =========================================================================
  // MASTER DETERMINISTIC UPDATE FUNCTION (t = elapsed seconds)
  // =========================================================================
  function update(time) {
    SharedUniforms.uTime.value = time;
    const tMod = ((time % CYCLE_DURATION) + CYCLE_DURATION) % CYCLE_DURATION;

    // -----------------------------------------------------------------------
    // A. 60s NON-OVERLAPPING MAJOR EVENT SCHEDULER (§17.2)
    // -----------------------------------------------------------------------
    // 1) Plaza Fountain Show: 0.0 .. 11.0s
    const fountainShowActive = tMod >= 0.0 && tMod <= 11.0;
    const fountainT = fountainShowActive ? tMod : -1;

    // 2) Super Wave Pool Burst: 11.5 .. 24.5s (waves roll 12.0 .. 24.5s)
    const waveBurstStart = 11.5;
    const waveBurstEnd = 24.8;
    const isWaveEvent = tMod >= waveBurstStart && tMod <= waveBurstEnd;
    const waveOriginTime = isWaveEvent ? Math.max(0, tMod - 11.8) : 0;
    const waveEnvelope = isWaveEvent
      ? smoothstep(0.0, 0.8, tMod - waveBurstStart) * (1.0 - smoothstep(11.5, 13.3, tMod - waveBurstStart))
      : 0.0;
    SharedUniforms.uWaveActive.value = waveEnvelope;
    SharedUniforms.uWaveOriginTime.value = waveOriginTime;

    const secondsUntilWave = isWaveEvent
      ? 0
      : (tMod < waveBurstStart ? waveBurstStart - tMod : (CYCLE_DURATION - tMod) + waveBurstStart);

    if (frontRefs.waveScreen) {
      frontRefs.waveScreen.update(secondsUntilWave, isWaveEvent, time);
    }
    // Wave Maker Beacon Warning Lights
    for (let i = 0; i < frontRefs.waveBeacons.length; i++) {
      const b = frontRefs.waveBeacons[i];
      if (isWaveEvent) {
        const pulse = Math.sin(time * 9.0 + i * 1.4) > 0;
        b.mat.color.setHex(pulse ? 0xffe84d : 0xff6b8b);
      } else {
        b.mat.color.setHex(0x2899e0);
      }
    }

    // 3) Vertical Speed Drop Capsule Launch: 25.0 .. 34.0s
    const dropActive = tMod >= 25.0 && tMod <= 34.2;
    const dropLocalT = dropActive ? tMod - 25.0 : -1;
    let trapOpen = 0;
    let dropSplashPower = 0;
    if (dropActive) {
      // Countdown lights: RED at 1.0s, AMBER at 2.2s, GREEN at 3.4s, DROP at 3.8s!
      slideData.dropCountdownLights[0].color.setHex(dropLocalT >= 1.0 ? 0xff4b6e : 0x26394d);
      slideData.dropCountdownLights[1].color.setHex(dropLocalT >= 2.2 ? 0xffd93d : 0x26394d);
      slideData.dropCountdownLights[2].color.setHex(dropLocalT >= 3.5 ? 0x3ce0ad : 0x26394d);
      if (dropLocalT < 3.8) {
        // Waiting inside transparent launch capsule!
        riders.verticalDrop.visible = true;
        riders.verticalDrop.position.set(-3.2, 42.15, -79.2);
        riders.verticalDrop.rotation.set(0, time * 0.4, 0);
        trapOpen = 0;
      } else if (dropLocalT < 7.8) {
        // Trapdoor swings open & gravity-accelerated plunge!
        const fallT = dropLocalT - 3.8; // 0..4.0s
        trapOpen = smoothstep(0.0, 0.25, fallT) * (1.0 - smoothstep(2.2, 3.0, fallT));
        // Nonlinear accelerating drop -> high speed into braking runout
        const u = clamp(Math.pow(fallT / 3.4, 1.42), 0, 1);
        const pt = slideData.trajectories.verticalDrop.curve.getPoint(u);
        const tan = slideData.trajectories.verticalDrop.curve.getTangent(u);
        orientAlongTangent(riders.verticalDrop, pt, tan, 0, fallT * 1.6);
        if (u > 0.75) dropSplashPower = Math.sin(((u - 0.75) / 0.25) * Math.PI);
      } else {
        // Drifts gently out into splash pool
        const driftT = dropLocalT - 7.8;
        riders.verticalDrop.position.set(-3.2, -0.1, -53.0 + driftT * 1.1);
        riders.verticalDrop.rotation.set(0, driftT * 0.5, 0);
      }
    } else {
      slideData.dropCountdownLights.forEach((m) => m.color.setHex(0x26394d));
      // Keep tube queued cleanly at capsule top between drops
      riders.verticalDrop.visible = true;
      riders.verticalDrop.position.set(-3.2, 42.15, -79.2);
      riders.verticalDrop.rotation.set(0, 0, 0);
    }
    if (slideData.dropTrapdoor) {
      slideData.dropTrapdoor.rotation.x = -trapOpen * 1.45;
      slideData.dropTrapdoor.position.y = 41.65 - trapOpen * 0.55;
      slideData.dropTrapdoor.position.z = -79.2 + trapOpen * 0.55;
    }

    // 4) 6-Lane Rainbow Mat Race: 34.5 .. 44.5s (Start at 36.0s!)
    const raceStart = 36.0;
    const raceOrderSpeeds = [1.04, 0.96, 1.09, 1.01, 0.93, 1.06]; // Lane 2 (lemon) wins, exciting close finish!
    let rainbowSplashActive = 0;
    for (let lane = 0; lane < 6; lane++) {
      const matMesh = riders.rainbowMats[lane];
      const laneData = slideData.rainbowLanes[lane];
      const light = slideData.rainbowLights[lane];
      if (tMod >= 34.5 && tMod <= 44.5) {
        const dt = tMod - raceStart;
        if (dt < 0) {
          const p0 = laneData.curve.getPoint(0.01);
          const t0 = laneData.curve.getTangent(0.01);
          orientAlongTangent(matMesh, p0.add(new THREE.Vector3(0, 0.15, 0)), t0);
          light.mat.color.setHex(0x334d66);
        } else {
          // Accelerating downhill racing profile with playful mid-race lead shifts!
          const raceDur = 5.4 / raceOrderSpeeds[lane];
          const rawT = clamp(dt / raceDur, 0, 1);
          const u = clamp(Math.pow(rawT, 1.25) + Math.sin(rawT * Math.PI * 2 + lane) * 0.025, 0, 1);
          const p = laneData.curve.getPoint(u);
          const tan = laneData.curve.getTangent(u);
          if (rawT < 1.0) {
            orientAlongTangent(matMesh, p.add(new THREE.Vector3(0, 0.12, 0)), tan);
            light.mat.color.setHex(0x334d66);
          } else {
            // Glides across braking pool & lights up finish ranking light!
            const after = dt - raceDur;
            matMesh.position.set(laneData.laneX, -0.06, -51.8 + Math.min(after * 2.5, 4.2));
            matMesh.rotation.set(0, 0, 0);
            light.mat.color.setHex(light.activeColor);
            if (after < 1.2) rainbowSplashActive = Math.max(rainbowSplashActive, 1.0 - after / 1.2);
          }
        }
      } else {
        // Resting neatly at start gate between races
        const p0 = laneData.curve.getPoint(0.01);
        const t0 = laneData.curve.getTangent(0.01);
        orientAlongTangent(matMesh, p0.add(new THREE.Vector3(0, 0.15, 0)), t0);
        light.mat.color.setHex(0x284057);
      }
    }

    // 5) Kids Castle Giant Tipping Bucket Dump: 45.0 .. 55.5s (§17 anticipation -> dump -> damped swing!)
    let bucketAngle = 0;
    let bucketOverflow = 0;
    let bucketDumpPower = 0;
    if (tMod >= 45.0 && tMod <= 55.5) {
      const bt = tMod - 45.0; // 0..10.5s
      if (bt < 2.0) {
        // Almost full: initial water overflowing over front lip!
        bucketOverflow = smoothstep(0.0, 2.0, bt);
        bucketAngle = 0.04 * bucketOverflow;
      } else if (bt < 3.0) {
        // Playful anticipation wobble before tipping!
        const wt = (bt - 2.0);
        bucketOverflow = 1.0;
        bucketAngle = 0.08 + Math.sin(wt * Math.PI * 3.0) * 0.11 * (1 - wt * 0.3);
      } else if (bt < 6.8) {
        // Dramatic forward tip -> massive dump!
        const dt = bt - 3.0; // 0..3.8s
        const tipProgress = smoothstep(0.0, 0.85, dt);
        const returnStart = smoothstep(2.6, 3.8, dt);
        bucketAngle = lerp(0.10, 2.05, tipProgress) * (1.0 - returnStart);
        bucketDumpPower = smoothstep(0.25, 0.75, dt) * (1.0 - smoothstep(2.4, 3.5, dt));
      } else {
        // Damped pendulum follow-through swings until settling upright!
        const st = bt - 6.8; // 0..3.7s
        bucketAngle = -Math.sin(st * 4.6) * Math.exp(-st * 0.95) * 0.42;
      }
    }
    if (frontRefs.giantBucketPivot) {
      frontRefs.giantBucketPivot.rotation.x = bucketAngle;
    }

    // -----------------------------------------------------------------------
    // B. CONTINUOUS STAGGERED SLIDE RIDERS (§17.1)
    // -----------------------------------------------------------------------
    // AquaLoop (period 12.6s) — accelerates into 360° transparent vertical loop!
    {
      const uRaw = ((time * 0.9 + 2.4) % 12.6) / 12.6;
      const u = clamp(uRaw < 0.86 ? uRaw / 0.86 : 1.0, 0, 1);
      const p = slideData.trajectories.aquaLoop.curve.getPoint(u);
      const tan = slideData.trajectories.aquaLoop.curve.getTangent(u);
      orientAlongTangent(riders.aquaLoop, p, tan, 0, u * Math.PI * 2);
    }

    // Twin Intertwined Helix Pipes (staggered periods 11.4s & 12.9s, banking outward on turns!)
    const updateSimpleSlide = (mesh, curve, period, phase, bankAmt = 0.42) => {
      const t = ((time + phase) % period) / period;
      const u = clamp(Math.pow(t / 0.88, 1.12), 0, 1);
      const p = curve.getPoint(u);
      const tan = curve.getTangent(u);
      orientAlongTangent(mesh, p, tan, bankAmt, t * Math.PI * 5);
    };
    updateSimpleSlide(riders.helixBlueA, slideData.trajectories.helixBlue.curve, 11.4, 0.0, 0.45);
    updateSimpleSlide(riders.helixBlueB, slideData.trajectories.helixBlue.curve, 11.4, 5.7, 0.45);
    updateSimpleSlide(riders.helixYellowA, slideData.trajectories.helixYellow.curve, 12.9, 2.3, -0.45);
    updateSimpleSlide(riders.helixYellowB, slideData.trajectories.helixYellow.curve, 12.9, 8.75, -0.45);

    // Giant Tornado Funnel (period 14.4s): Entry -> 3 Diminishing High-Wall Oscillations -> Exit!
    {
      const tf = slideData.trajectories.tornadoFunnel;
      const phase = ((time + 4.1) % 14.4) / 14.4;
      if (phase < 0.22) {
        const u = phase / 0.22;
        orientAlongTangent(riders.tornadoFunnel, tf.entryCurve.getPoint(u), tf.entryCurve.getTangent(u));
      } else if (phase < 0.78) {
        // Sweeping back-and-forth pendulum climb high up the giant striped funnel walls!
        const ft = (phase - 0.22) / 0.56; // 0..1 along funnel
        const r = tf.rSmall + (tf.rLarge - tf.rSmall) * Math.pow(ft, 1.15) - 0.75;
        const center = tf.funnelOrigin.clone().addScaledVector(tf.funnelAxis, ft * tf.funnelLength);
        const right = new THREE.Vector3().crossVectors(tf.funnelAxis, _up).normalize();
        const upF = new THREE.Vector3().crossVectors(right, tf.funnelAxis).normalize();
        // 3 dramatic damped wall oscillations (bottom = -PI/2, climbs +/- 1.15 rad up left/right walls!)
        const swingAmp = 1.25 * (1.0 - ft * 0.45);
        const swingAngle = -Math.PI * 0.5 + Math.sin(ft * Math.PI * 5.0) * swingAmp;
        _pos.copy(center)
          .addScaledVector(right, Math.cos(swingAngle) * r)
          .addScaledVector(upF, Math.sin(swingAngle) * r);
        riders.tornadoFunnel.position.copy(_pos);
        riders.tornadoFunnel.rotation.set(0.25, Math.atan2(tf.funnelAxis.x, tf.funnelAxis.z), swingAngle + Math.PI * 0.5);
      } else {
        const u = clamp((phase - 0.78) / 0.22, 0, 1);
        orientAlongTangent(riders.tornadoFunnel, tf.exitCurve.getPoint(u), tf.exitCurve.getTangent(u));
      }
    }

    // Giant Space Bowl (period 13.6s): Entry -> 3.5 Accelerating Inward Vortex Revolutions -> Central Drop!
    {
      const sb = slideData.trajectories.spaceBowl;
      const phase = ((time + 1.8) % 13.6) / 13.6;
      if (phase < 0.22) {
        const u = phase / 0.22;
        orientAlongTangent(riders.spaceBowl, sb.entryCurve.getPoint(u), sb.entryCurve.getTangent(u));
      } else if (phase < 0.80) {
        // Accelerating spiral inward (angular velocity increases as radius decreases!)
        const bt = (phase - 0.22) / 0.58; // 0..1
        const radiusT = 1.0 - Math.pow(bt, 1.35);
        const r = lerp(sb.holeR, sb.outerR, radiusT);
        const y = sb.center.y + sb.height * Math.pow(radiusT, 1.65) + 0.38;
        const ang = -Math.PI * 0.5 + Math.pow(bt, 1.28) * Math.PI * 2 * 3.5;
        _pos.set(sb.center.x + Math.cos(ang) * r, y, sb.center.z + Math.sin(ang) * r);
        _tan.set(-Math.sin(ang), -0.15, Math.cos(ang)).normalize();
        orientAlongTangent(riders.spaceBowl, _pos, _tan, 0.55 * radiusT, ang);
      } else {
        // Plunges straight down the central vortex hole into deep splash pool below!
        const dt = (phase - 0.80) / 0.20;
        const dropY = lerp(sb.center.y, -0.1, clamp(Math.pow(dt * 1.4, 2.0), 0, 1));
        riders.spaceBowl.position.set(sb.center.x, dropY, sb.center.z);
        riders.spaceBowl.rotation.set(0, dt * 8.0, 0);
      }
    }

    // Boomerango U-Halfpipe (period 14.8s): Drop -> Soar up tall curved wall -> Zero-G Stall -> Slide back!
    {
      const hp = slideData.trajectories.halfPipe;
      const phase = ((time + 6.5) % 14.8) / 14.8;
      if (phase < 0.25) {
        const u = phase / 0.25;
        orientAlongTangent(riders.halfPipe, hp.dropCurve.getPoint(u), hp.dropCurve.getTangent(u));
      } else {
        const pt = (phase - 0.25) / 0.75; // 0..1
        // Smooth ballistic climb up half-pipe wall (peaks at pt = 0.42 near tCurve = 0.94, then slides back!)
        const wallT = pt < 0.42
          ? lerp(0.08, 0.94, Math.sin((pt / 0.42) * Math.PI * 0.5))
          : lerp(0.94, 0.35, Math.sin(((pt - 0.42) / 0.58) * Math.PI * 0.5));
        const wz = hp.hpZ - hp.hpD * 0.5 + wallT * hp.hpD;
        const valley = Math.pow(Math.max(0, (wallT - 0.35) / 0.65), 2.15) * hp.hpWallH;
        const entryD = Math.pow(Math.max(0, (0.35 - wallT) / 0.35), 1.8) * (hp.hpWallH * 0.42);
        const wy = hp.hpBaseY + valley + entryD + 0.55;
        const slope = wallT > 0.35
          ? (2.15 * Math.pow((wallT - 0.35) / 0.65, 1.15) * hp.hpWallH) / (0.65 * hp.hpD)
          : -0.4;
        riders.halfPipe.position.set(hp.hpX, wy, wz);
        riders.halfPipe.rotation.set(-Math.atan(slope), 0, 0);
      }
    }

    // Black Hole, Family 4-Person Raft, Parent-Child Twins, Short Mountain Wave Slides
    updateSimpleSlide(riders.blackHole, slideData.trajectories.blackHole.curve, 11.8, 3.3, 0.35);
    updateSimpleSlide(riders.familyRaftA, slideData.trajectories.familyRaft.curve, 16.4, 0.0, 0.25);
    updateSimpleSlide(riders.familyRaftB, slideData.trajectories.familyRaft.curve, 16.4, 8.2, 0.25);
    updateSimpleSlide(riders.familyTwinA, slideData.trajectories.familyTwinA.curve, 10.6, 1.1, 0.3);
    updateSimpleSlide(riders.familyTwinB, slideData.trajectories.familyTwinB.curve, 12.1, 4.9, -0.3);
    for (let i = 0; i < 3; i++) {
      updateSimpleSlide(riders.shortWaves[i], slideData.trajectories.shortWaves[i].curve, 7.6 + i * 0.9, i * 2.4, 0);
    }

    // Master Blaster Water Coaster (2 staggered rafts: faster downhill, smooth water-jet push uphill!)
    const updateCoaster = (mesh, phaseOffset) => {
      const period = 16.8;
      const t = ((time + phaseOffset) % period) / period;
      // Slightly faster downhill, steady pushed pace uphill!
      const u = clamp(t / 0.92, 0, 1);
      const c = slideData.trajectories.waterCoaster.curve;
      const p = c.getPoint(u);
      const tan = c.getTangent(u);
      const bank = (u > 0.65 && u < 0.85) ? -0.38 : 0;
      orientAlongTangent(mesh, p.add(new THREE.Vector3(0, 0.15, 0)), tan, bank);
    };
    updateCoaster(riders.coasterA, 1.8);
    updateCoaster(riders.coasterB, 10.2);

    // -----------------------------------------------------------------------
    // C. LAZY RIVER DRIFTING TUBES, WAVE POOL FLOATERS & CONVEYOR BELTS
    // -----------------------------------------------------------------------
    const riverLen = LAZY_RIVER_CURVE.getLength();
    const riverSpeed = 2.4 / riverLen; // exact synced river flow speed!
    for (const rt of riverTubes) {
      const u = (rt.baseU + time * riverSpeed) % 1.0;
      const p = LAZY_RIVER_CURVE.getPointAt(u);
      const tan = LAZY_RIVER_CURVE.getTangentAt(u).normalize();
      _right.crossVectors(tan, _up).normalize();
      const sway = Math.sin(time * 0.9 + rt.baseU * 20) * 0.45;
      rt.mesh.position.set(
        p.x + _right.x * (rt.latOffset + sway),
        -0.16 + Math.sin(time * 2.4 + rt.baseU * 30) * 0.035,
        p.z + _right.z * (rt.latOffset + sway)
      );
      rt.mesh.rotation.set(
        Math.sin(time * 2.0 + rt.baseU * 14) * 0.05,
        time * rt.spinRate,
        Math.cos(time * 1.8 + rt.baseU * 18) * 0.05
      );
    }

    // Wave Pool Floating Swim Rings & Inflatable Beds (half-beat lag behind wave surface, §17!)
    for (const fl of wavePoolFloaters) {
      const lagTime = Math.max(0, time - 0.22);
      const lagWaveOrigin = Math.max(0, waveOriginTime - 0.22);
      const surf = sampleWavePoolSurface(fl.baseX, fl.baseZ, lagTime, waveEnvelope, lagWaveOrigin);
      // Gentle surge toward beach on wave crest!
      const surgeZ = surf.crest * 1.35 + Math.sin(time * 0.7 + fl.phase) * 0.4;
      const driftX = Math.cos(time * 0.55 + fl.phase) * 0.5;
      fl.mesh.position.set(fl.baseX + driftX, surf.y + (fl.isBed ? 0.06 : 0.04), fl.baseZ + surgeZ);
      fl.mesh.rotation.set(
        clamp(Math.atan(surf.slopeZ) * 0.85, -0.45, 0.45),
        fl.phase + Math.sin(time * 0.4 + fl.phase) * 0.3,
        Math.sin(time * 1.7 + fl.phase) * 0.08
      );
    }

    // 3 Tower Tube Conveyor Belts steadily carrying empty tubes upward!
    for (const ct of conveyorTubes) {
      const t = (ct.offset + time * ct.speed) % 1.0;
      ct.mesh.position.lerpVectors(ct.start, ct.end, t);
      ct.mesh.position.y += 0.55;
      ct.mesh.rotation.set(0.35, t * 1.5, 0);
    }

    // -----------------------------------------------------------------------
    // D. WIND & MECHANICAL PROPS (Palms, Umbrellas, Flags, Curtains, Windsock, Wheels)
    // -----------------------------------------------------------------------
    // Windsock atop 45m Clear Sky Tower
    for (const ws of slideData.windsockSegments) {
      const waveY = Math.sin(time * 5.2 - ws.index * 0.85) * (0.14 + ws.index * 0.07);
      const waveZ = Math.cos(time * 4.1 - ws.index * 0.7) * (0.10 + ws.index * 0.06);
      ws.mesh.position.set(ws.anchor.x + 0.45 + ws.index * 0.62, ws.anchor.y - ws.index * 0.08 + waveY, ws.anchor.z + waveZ);
      ws.mesh.rotation.z = Math.sin(time * 5.2 - ws.index * 0.85) * 0.18;
    }
    // Wave Maker Bunting Flags
    for (const fl of frontRefs.buntingFlags) {
      fl.mesh.rotation.x = 0.25 + Math.sin(time * 4.5 + fl.phase) * 0.28;
      fl.mesh.rotation.z = Math.cos(time * 3.2 + fl.phase) * 0.12;
    }
    // Private Cabana White Gauze Curtains
    for (const cc of frontRefs.cabanaCurtains) {
      const sway = Math.sin(time * 2.4 + cc.phase) * 0.18;
      cc.mesh.rotation.z = sway;
      cc.mesh.position.x = cc.baseX + sway * 0.35;
    }
    // Beach Umbrella Canopies subtle breeze tilt
    for (const um of frontRefs.umbrellaTops) {
      um.mesh.rotation.z = Math.sin(time * 1.8 + um.phase) * 0.035;
      um.mesh.rotation.x = Math.cos(time * 1.5 + um.phase) * 0.025;
    }
    // Kids Castle Spinning Water Wheels
    for (const ww of frontRefs.waterWheels) {
      ww.group.rotation.z = -time * ww.speed;
    }
    // Activity Pool Floating Lily Pads gentle bobbing
    for (const lp of frontRefs.lilyPads) {
      lp.mesh.position.y = lp.baseY + Math.sin(time * 2.3 + lp.phase) * 0.06;
      lp.mesh.rotation.x = Math.sin(time * 1.9 + lp.phase) * 0.04;
    }
    // Swaying Tropical Palm Tree Crowns!
    if (frontRefs.palmCrownInst) {
      for (const pc of frontRefs.palmCrowns) {
        _dummy.position.copy(pc.pos);
        _dummy.rotation.set(
          Math.sin(time * 1.45 + pc.phase) * 0.055,
          pc.rotY,
          Math.cos(time * 1.2 + pc.phase) * 0.055
        );
        _dummy.scale.setScalar(pc.scale);
        _dummy.updateMatrix();
        frontRefs.palmCrownInst.setMatrixAt(pc.index, _dummy.matrix);
      }
      frontRefs.palmCrownInst.instanceMatrix.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // E. INSTANCED GRID-ALIGNED VOXEL FOAM BLOCKS (MAX 2200)
    // -----------------------------------------------------------------------
    let fIdx = 0;
    const emitFoam = (x, y, z, scaleXZ, scaleY = 1.0) => {
      if (fIdx >= MAX_FOAM || scaleXZ <= 0.05) return;
      // Strictly axis-aligned to world voxel grid!
      _dummy.position.set(snap(x, 0.25), y, snap(z, 0.25));
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      _dummy.updateMatrix();
      foamInst.setMatrixAt(fIdx++, _dummy.matrix);
    };

    // 1. Static stepped shoreline & pool edge voxel foam blocks (gently pulsing/breathing!)
    for (const sf of staticShoreFoam) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 1.6 + sf.phase);
      let fy = sf.y;
      if (sf.wavePool) {
        fy = sampleWavePoolSurface(sf.x, sf.z, time, waveEnvelope, waveOriginTime).y + 0.04;
      }
      emitFoam(sf.x, fy, sf.z, 0.75 + pulse * 0.55);
    }

    // 2. Super Wave Pool: Moving Wave-Crest Voxel Foam Bands & Beach Wash-Up Swash!
    if (waveEnvelope > 0.01) {
      for (let k = 0; k < 5; k++) {
        const waveAge = waveOriginTime - k * 2.05;
        if (waveAge < 0 || waveAge > 10.2) continue;
        const frontZ = -22.0 + waveAge * 6.2;
        if (frontZ > -18 && frontZ < 28.5) {
          const hw = wavePoolHalfWidth(clamp(frontZ, -22, 26)) - 1.5;
          const count = Math.min(48, Math.floor(hw * 1.1));
          for (let i = 0; i < count; i++) {
            const frac = (i / Math.max(1, count - 1)) * 2 - 1;
            const fx = frac * hw + (hash1(k * 73 + i * 19) - 0.5) * 1.5;
            const fz = frontZ + (hash1(k * 31 + i * 41) - 0.5) * 1.4;
            const surf = sampleWavePoolSurface(fx, clamp(fz, -22, 26), time, waveEnvelope, waveOriginTime);
            const fade = smoothstep(-20, -10, fz) * (1.0 - smoothstep(25.5, 29.0, fz));
            emitFoam(fx, surf.y + 0.08, fz, (0.9 + hash1(i + k * 11) * 1.1) * fade * waveEnvelope);
          }
        }
        // Beach swash thin white foam sheet washing onto cream sand & retreating!
        if (waveAge > 6.6 && waveAge < 9.6) {
          const swashT = (waveAge - 6.6) / 3.0; // 0..1
          const runup = Math.sin(swashT * Math.PI);
          const swashZ = 24.5 + runup * 5.2;
          const swashY = -0.10 + ((swashZ - 24) / 24) * 0.90 + 0.06;
          for (let x = -46; x <= 46; x += 2.2) {
            const jz = swashZ + Math.sin(x * 0.25 + k) * 0.85;
            emitFoam(x, swashY, jz, 1.35 * runup);
          }
        }
      }
    } else {
      // Gentle calm shoreline foam lapping softly at beach edge z = 24.5
      for (let x = -46; x <= 46; x += 2.4) {
        const lap = Math.sin(time * 1.3 + x * 0.14) * 0.7;
        emitFoam(x, -0.08, 24.5 + lap, 0.85 + Math.sin(time * 2.0 + x) * 0.25);
      }
    }

    // 3. Lazy River drifting voxel foam squares moving at exact river speed!
    for (let i = 0; i < 160; i++) {
      const life = ((time * 0.22 + hash1(i * 17.3)) % 1.0);
      const u = (hash1(i * 53.1) + time * riverSpeed) % 1.0;
      const p = LAZY_RIVER_CURVE.getPointAt(u);
      const tan = LAZY_RIVER_CURVE.getTangentAt(u).normalize();
      _right.crossVectors(tan, _up).normalize();
      const lat = (hash1(i * 89.7) - 0.5) * 7.8;
      const sizeEnv = Math.sin(life * Math.PI);
      emitFoam(p.x + _right.x * lat, -0.14, p.z + _right.z * lat, 0.85 * sizeEnv);
    }

    // 4. Slide Exit, Waterfall Base, & Surf Simulator Curl Foam Clusters!
    for (const se of slideData.splashExits) {
      for (let i = 0; i < 7; i++) {
        const age = ((time * 0.65 + i / 7 + hash1(se.pos.x + i)) % 1.0);
        const spread = age * 3.8;
        const side = (hash1(i * 23.7 + se.pos.x) - 0.5) * 2.6;
        const fx = se.pos.x + se.dir.x * spread + side;
        const fz = se.pos.z + se.dir.z * spread + (hash1(i * 11.3) - 0.5) * 1.4;
        emitFoam(fx, -0.12, fz, (1.1 - age * 0.85) * se.rate);
      }
    }
    // Surf Simulator foaming white crest line across top of ramp (z = 14.5..18, y = 4.6)
    for (let i = 0; i < 42; i++) {
      const age = ((time * 1.8 + i / 42) % 1.0);
      const sx = 78.5 + hash1(i * 41.3) * 23.0;
      const sz = 14.5 + age * 4.5;
      const sy = 4.65 - age * 0.75;
      emitFoam(sx, sy, sz, (1.0 - age * 0.7) * 1.25);
    }

    // Hide unused foam slots
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = fIdx; i < MAX_FOAM; i++) {
      foamInst.setMatrixAt(i, _dummy.matrix);
    }
    foamInst.instanceMatrix.needsUpdate = true;

    // -----------------------------------------------------------------------
    // F. INSTANCED FLOWING SEMI-TRANSPARENT VOXEL WATER STREAM BARS (MAX 1500)
    // -----------------------------------------------------------------------
    let sIdx = 0;
    const emitStream = (x, y, z, sx, sy, sz) => {
      if (sIdx >= MAX_STREAMS) return;
      _dummy.position.set(x, y, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      streamInst.setMatrixAt(sIdx++, _dummy.matrix);
    };

    // 1. All Continuous Vertical Waterfalls (Mountain Cascades, Lazy River Curtain, Raft Arch, Onsen Overflows!)
    for (const wf of waterfalls) {
      const hSpan = wf.yTop - wf.yBot;
      const rows = Math.max(3, Math.ceil(hSpan / 1.15));
      for (let c = 0; c < wf.cols; c++) {
        const fx = lerp(wf.x0, wf.x1, wf.cols === 1 ? 0.5 : c / (wf.cols - 1));
        const colJitter = hash1(c * 13.7 + wf.x0);
        for (let r = 0; r < rows; r++) {
          const fallFrac = ((time * (wf.speed / hSpan) + r / rows + colJitter) % 1.0);
          // Slight outward parabolic arc as water falls
          const wy = wf.yTop - fallFrac * hSpan;
          const wz = wf.z + Math.sin(fallFrac * 1.2) * 0.45;
          emitStream(fx, wy, wz, 1.35, 1.45, 0.85);
        }
      }
    }

    // 2. Kids Castle Mushroom Rain Umbrella Curtains + Continuous Bucket Fill Pipe Stream!
    for (const mp of frontRefs.mushroomPositions) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const f = ((time * 2.1 + hash1(i * 19.1 + mp.x)) % 1.0);
        emitStream(mp.x + Math.cos(a) * 1.85, mp.y - f * 1.9, mp.z + Math.sin(a) * 1.85, 0.5, 0.85, 0.5);
      }
    }
    // Continuous feed pipe water pouring into top of Giant Tipping Bucket!
    for (let i = 0; i < 4; i++) {
      const f = ((time * 2.6 + i * 0.25) % 1.0);
      emitStream(-100, 17.2 - f * 2.1, 87.0, 0.9, 0.9, 0.9);
    }

    // 3. GIANT TIPPING BUCKET MASSIVE WATERFALL TORRENT & MULTI-TIER RUNOFF (§17.2)!
    if (bucketOverflow > 0.05 && bucketDumpPower < 0.1) {
      // Early silver overflow streaks dribbling over bucket front lip
      for (let i = 0; i < 8; i++) {
        const f = ((time * 2.2 + i / 8) % 1.0);
        emitStream(-101.2 + (i % 4) * 0.8, 15.2 - f * 4.5, 88.6 + f * 0.8, 0.65, 1.1, 0.65);
      }
    }
    if (bucketDumpPower > 0.02) {
      // Colossal semi-transparent voxel water sheet cascading down all 5 castle tiers!
      for (let i = 0; i < 120; i++) {
        const colX = -103.5 + (i % 12) * 0.64;
        const row = Math.floor(i / 12);
        const f = ((time * 1.85 + row * 0.1 + hash1(i * 7.3)) % 1.0);
        const wy = 15.0 - f * 13.8;
        const wz = 88.2 + Math.pow(f, 0.85) * 4.2 + (hash1(i * 23.1) - 0.5) * 1.4;
        emitStream(colX, wy, wz, 1.65 * bucketDumpPower, 1.85 * bucketDumpPower, 1.35 * bucketDumpPower);
      }
      // Secondary runoff cascading off left & right castle tower decks into Kids Splash Pool!
      for (const sideX of [-108.5, -91.5]) {
        for (let i = 0; i < 20; i++) {
          const f = ((time * 1.7 + i / 20) % 1.0);
          emitStream(sideX + (hash1(i * 11.7) - 0.5) * 4.5, 8.5 - f * 7.5, 86.0 + (hash1(i * 31.1) - 0.5) * 4.5, 1.1 * bucketDumpPower, 1.4 * bucketDumpPower, 1.1 * bucketDumpPower);
        }
      }
    }

    // 4. Water Coaster Uphill Blaster Floor Water Jets (visible pulsing cyan-white propulsion streams!)
    for (let j = 0; j < slideData.coasterJetPositions.length; j++) {
      const jp = slideData.coasterJetPositions[j];
      for (let k = 0; k < 3; k++) {
        const f = ((time * 3.4 + k / 3 + j * 0.19) % 1.0);
        emitStream(
          jp.pos.x + jp.dir.x * f * 2.2,
          jp.pos.y + jp.dir.y * f * 2.2 + 0.15,
          jp.pos.z + jp.dir.z * f * 2.2,
          1.2, 0.7, 1.2
        );
      }
    }

    // 5. Lazy River Spray Arches vertical sparkling water curtains!
    for (const ap of frontRefs.sprayArchPositions) {
      for (let i = 0; i < 10; i++) {
        const sx = ap.x - 4.2 + (i / 9) * 8.4;
        const f = ((time * 2.2 + hash1(i * 17.7 + ap.z)) % 1.0);
        // Intermittent rhythmic pulse across the 4 arches
        const pulse = Math.sin(time * 1.4 + ap.z * 0.18) > -0.35 ? 1 : 0;
        if (pulse) {
          emitStream(sx, ap.y - f * 5.0, ap.z, 0.5, 0.95, 0.5);
        }
      }
    }

    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = sIdx; i < MAX_STREAMS; i++) {
      streamInst.setMatrixAt(i, _dummy.matrix);
    }
    streamInst.instanceMatrix.needsUpdate = true;

    // -----------------------------------------------------------------------
    // G. INSTANCED GRID-ALIGNED PARABOLIC VOXEL SPLASH / FOUNTAIN / BUBBLE PARTICLES
    //    (NEVER rotate! Always grid-aligned, shrinking smoothly over life!)
    // -----------------------------------------------------------------------
    let pIdx = 0;
    const emitParticle = (x, y, z, scale) => {
      if (pIdx >= MAX_PARTICLES || scale <= 0.04) return;
      _dummy.position.set(x, y, z);
      _dummy.rotation.set(0, 0, 0); // Strictly axis-aligned, NEVER tumbling!
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      partInst.setMatrixAt(pIdx++, _dummy.matrix);
    };

    // Deterministic parabolic splash fountain helper
    const emitBurstCluster = (ox, oy, oz, count, period, vxScale, vyMin, vyMax, vzScale, sizeBase, seed, intensity = 1.0) => {
      if (intensity <= 0.02) return;
      const g = 14.5;
      for (let i = 0; i < count; i++) {
        const age = ((time + hash1(seed + i * 19.7) * period) % period);
        const lifeFrac = age / period;
        const ang = hash1(seed + i * 31.3) * Math.PI * 2;
        const radSpd = (0.3 + hash1(seed + i * 47.9) * 0.7);
        const vx = Math.cos(ang) * vxScale * radSpd;
        const vz = Math.sin(ang) * vzScale * radSpd;
        const vy = lerp(vyMin, vyMax, hash1(seed + i * 71.1)) * (0.65 + 0.35 * intensity);
        const px = ox + vx * age;
        const py = oy + vy * age - 0.5 * g * age * age;
        const pz = oz + vz * age;
        if (py < oy - 0.5) continue;
        // Shrink smoothly as particle ages!
        const sz = sizeBase * intensity * Math.sin(clamp(lifeFrac * 1.15, 0, 1) * Math.PI) * (0.6 + hash1(seed + i * 11.1) * 0.75);
        emitParticle(px, py, pz, sz);
      }
    };

    // 1. Entrance Plaza Musical Fountain (§17.2 choreographed show 0..11s + gentle ambient jets always!)
    {
      const fx = 0, fy = 3.1, fz = 88;
      // 12 outer nozzles + 1 hero center spire!
      for (let n = 0; n < 12; n++) {
        const a = (n / 12) * Math.PI * 2;
        const nx = fx + Math.cos(a) * 3.4;
        const nz = fz + Math.sin(a) * 3.4;
        let jetH = 2.6 + Math.sin(time * 2.2 + n * 0.5) * 0.6;
        if (fountainShowActive) {
          if (fountainT < 3.8) {
            // Sequential chasing ring wave!
            jetH = 2.4 + Math.max(0, Math.sin(fountainT * 3.2 - n * 0.65)) * 4.2;
          } else if (fountainT < 7.5) {
            // Alternating high petal arches!
            jetH = (n % 2 === 0 ? 6.2 : 3.2) + Math.sin(fountainT * 5.0 + n) * 1.0;
          } else {
            // Grand finale synchronization!
            jetH = 5.4 * (1.0 - smoothstep(9.5, 11.0, fountainT)) + 2.2;
          }
        }
        const v0 = Math.sqrt(2 * 14.0 * jetH);
        const period = (2 * v0) / 14.0;
        for (let k = 0; k < 5; k++) {
          const age = ((time + (k / 5) * period + n * 0.08) % period);
          const py = fy + v0 * age - 0.5 * 14.0 * age * age;
          const inward = age * 0.55;
          const sz = (0.75 + (1 - age / period) * 0.65);
          emitParticle(nx - Math.cos(a) * inward, py, nz - Math.sin(a) * inward, sz);
        }
      }
      // Hero center fountain column!
      const centerH = fountainShowActive
        ? (fountainT > 3.5 && fountainT < 9.5 ? 9.8 + Math.sin(fountainT * 4.0) * 1.2 : 5.5)
        : 3.8;
      const cv0 = Math.sqrt(2 * 14.0 * centerH);
      const cPer = (2 * cv0) / 14.0;
      for (let k = 0; k < 14; k++) {
        const age = ((time + (k / 14) * cPer) % cPer);
        const py = fy + cv0 * age - 0.5 * 14.0 * age * age;
        const spread = (age / cPer) * 0.85;
        const ang = k * 2.39;
        emitParticle(fx + Math.cos(ang) * spread, py, fz + Math.sin(ang) * spread, 1.15 * (1.0 - 0.45 * (age / cPer)));
      }
    }

    // 2. Massive Boiling Splashes at Waterfall Plunge Feet!
    emitBurstCluster(24, 0.1, -43.5, 36, 0.85, 5.2, 2.2, 4.8, 1.8, 1.15, 101);
    emitBurstCluster(5, 0.2, -61.0, 32, 0.95, 4.5, 2.8, 5.8, 2.2, 1.25, 202);
    emitBurstCluster(-44, 0.2, -65.0, 22, 0.9, 3.2, 2.2, 4.5, 1.8, 1.1, 303);

    // 3. Slide Exits Continuous Spray + High-Impact Event Splashes!
    for (let i = 0; i < slideData.splashExits.length; i++) {
      const se = slideData.splashExits[i];
      emitBurstCluster(se.pos.x, se.pos.y, se.pos.z, 14, 0.85, 2.4, 2.2, 4.8, 2.6, 0.95, 400 + i * 37, se.rate);
    }
    // Vertical Speed Drop colossal rooster-tail spray burst!
    if (dropSplashPower > 0.05) {
      emitBurstCluster(-3.2, 0.5, -55.0, 60, 0.75, 4.8, 4.5, 8.8, 5.5, 1.45, 777, dropSplashPower);
    }
    // 6-Lane Rainbow Finish Splash bursts!
    if (rainbowSplashActive > 0.05) {
      for (let lane = 0; lane < 6; lane++) {
        emitBurstCluster(29.5 + lane * 3.0, 0.3, -51.5, 14, 0.7, 2.0, 3.5, 6.2, 3.2, 1.15, 850 + lane * 23, rainbowSplashActive);
      }
    }

    // 4. GIANT TIPPING BUCKET EXPLOSIVE IMPACT SPLASH CLOUD (§17.2)!
    if (bucketDumpPower > 0.02) {
      emitBurstCluster(-100, 1.3, 90.5, 130, 0.95, 9.5, 4.2, 9.6, 8.5, 1.55, 991, bucketDumpPower);
      emitBurstCluster(-100, 6.5, 89.2, 65, 0.75, 6.5, 2.8, 6.2, 5.8, 1.35, 992, bucketDumpPower);
    }

    // 5. Surf Simulator Continuous Curling Wave Spray!
    for (let i = 0; i < 55; i++) {
      const sx = 79.0 + hash1(i * 59.1) * 22.0;
      const age = ((time * 1.45 + hash1(i * 17.3)) % 0.85);
      const py = 4.65 + (3.2 + hash1(i * 29.7) * 2.2) * age - 0.5 * 14.0 * age * age;
      const pz = 14.8 + age * 2.8;
      if (py > 3.6) {
        emitParticle(sx, py, pz, (1.0 - age / 0.85) * 1.15);
      }
    }

    // 6. Lazy River Shore Water Cannons & Kids Animal Spouts Parabolic Water Arcs!
    for (let c = 0; c < frontRefs.waterCannonNozzles.length; c++) {
      const wc = frontRefs.waterCannonNozzles[c];
      for (let k = 0; k < 14; k++) {
        const age = ((time * 1.3 + k / 14) % 1.0) * 1.15;
        const speed = 8.2;
        const px = wc.origin.x + wc.dir.x * speed * age;
        const py = wc.origin.y + wc.dir.y * speed * age - 0.5 * 9.8 * age * age;
        const pz = wc.origin.z + wc.dir.z * speed * age;
        if (py > -0.25) emitParticle(px, py, pz, 0.95 * (1.0 - age * 0.4));
      }
    }
    for (let a = 0; a < frontRefs.animalSpouts.length; a++) {
      const sp = frontRefs.animalSpouts[a];
      emitBurstCluster(sp.x, sp.y, sp.z, 12, 0.8, 1.8, 3.2, 5.2, 1.8, 0.8, 1200 + a * 41);
    }

    // 7. Onsen Jacuzzi Massage Bubbles rising continuously from circular pools!
    for (let o = 0; o < terrainRefs.onsenSpecs.length; o++) {
      const op = terrainRefs.onsenSpecs[o];
      for (let b = 0; b < 14; b++) {
        const age = ((time * 1.1 + hash1(b * 37.1 + o * 13)) % 1.0);
        const ang = hash1(b * 71.3 + o) * Math.PI * 2;
        const r = hash1(b * 19.9 + o) * (op.r - 1.4);
        const bx = op.cx + Math.cos(ang) * r;
        const bz = op.cz + Math.sin(ang) * r;
        const by = op.y + 0.05 + age * 0.65;
        emitParticle(bx, by, bz, Math.sin(age * Math.PI) * 0.72);
      }
    }

    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = pIdx; i < MAX_PARTICLES; i++) {
      partInst.setMatrixAt(i, _dummy.matrix);
    }
    partInst.instanceMatrix.needsUpdate = true;
  }

  return { group: dynGroup, update };
}
