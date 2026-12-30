import * as THREE from './vendor/three.module.min.js';
import { MAT, PALETTE } from './materials.js';
import { VoxelBatchBuilder } from './voxelEngine.js';
import { evalWavePoolAt } from './world/terrainAndRivers.js';

export const MASTER_CYCLE = 54.0;

const _dummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _col = new THREE.Color();

export function createParkDynamics({
  scene,
  sharedUniforms,
  sharedVoxelMat,
  transVoxelMat,
  signage,
  lazyRiverCurve,
  waterfalls,
  rides,
  props,
}) {
  // ==========================================================================
  // 1. VOXEL VEHICLE GEOMETRIES (SWIM RINGS, DOUBLE RAFTS, FAMILY RAFTS, MATS)
  // ==========================================================================
  // Single Voxel Swim Ring (white base so instanceColor tints cleanly!)
  const ringBuilder = new VoxelBatchBuilder();
  ringBuilder.steppedCylinder(0, 0, 0, 0.75, 0.32, 0xffffff, MAT.SLIDE, { innerRadius: 0.32 });
  const ringGeo = ringBuilder.buildGeometry();

  const MAX_RINGS = 110;
  const ringInst = new THREE.InstancedMesh(ringGeo, sharedVoxelMat, MAX_RINGS);
  ringInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ringColors = [PALETTE.SKY, PALETTE.LEMON, PALETTE.SAKURA, PALETTE.MINT, PALETTE.APRICOT];
  for (let i = 0; i < MAX_RINGS; i++) {
    _col.setHex(ringColors[i % ringColors.length]);
    ringInst.setColorAt(i, _col);
  }
  ringInst.instanceColor.needsUpdate = true;
  ringInst.frustumCulled = false;
  scene.add(ringInst);

  // 2-Person Figure-8 Voxel Raft (for Water Coaster, Halfpipe & Twin Slides)
  const doubleRaftBuilder = new VoxelBatchBuilder();
  doubleRaftBuilder.steppedCylinder(0, 0, -0.55, 0.72, 0.35, PALETTE.LEMON, MAT.SLIDE, { innerRadius: 0.28 });
  doubleRaftBuilder.steppedCylinder(0, 0, 0.55, 0.72, 0.35, PALETTE.LEMON, MAT.SLIDE, { innerRadius: 0.28 });
  doubleRaftBuilder.box(0, 0.05, 0, 0.9, 0.25, 0.75, PALETTE.SKY, MAT.SLIDE);
  const MAX_DOUBLE_RAFTS = 12;
  const doubleRaftInst = new THREE.InstancedMesh(doubleRaftBuilder.buildGeometry(), sharedVoxelMat, MAX_DOUBLE_RAFTS);
  doubleRaftInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  doubleRaftInst.frustumCulled = false;
  scene.add(doubleRaftInst);

  // 4-Person Circular Family Mammoth Raft
  const famRaftBuilder = new VoxelBatchBuilder();
  famRaftBuilder.steppedCylinder(0, 0, 0, 1.45, 0.42, PALETTE.LEMON, MAT.SLIDE, { innerRadius: 0.95 });
  famRaftBuilder.steppedCylinder(0, 0.02, 0, 0.95, 0.22, PALETTE.SKY_LIGHT, MAT.SLIDE);
  const MAX_FAM_RAFTS = 6;
  const famRaftInst = new THREE.InstancedMesh(famRaftBuilder.buildGeometry(), sharedVoxelMat, MAX_FAM_RAFTS);
  famRaftInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  famRaftInst.frustumCulled = false;
  scene.add(famRaftInst);

  // Racing Mats & Wave Pool Floating Air Mattresses
  const matBuilder = new VoxelBatchBuilder();
  matBuilder.box(0, 0, 0, 0.85, 0.16, 1.65, 0xffffff, MAT.SLIDE);
  matBuilder.box(0, 0.14, 0.62, 0.85, 0.14, 0.35, 0xffffff, MAT.SLIDE);
  const MAX_MATS = 22;
  const matInst = new THREE.InstancedMesh(matBuilder.buildGeometry(), sharedVoxelMat, MAX_MATS);
  matInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matPalette = [
    PALETTE.CORAL,
    PALETTE.APRICOT,
    PALETTE.LEMON,
    PALETTE.MINT,
    PALETTE.SKY,
    PALETTE.LAVENDER,
  ];
  for (let i = 0; i < MAX_MATS; i++) {
    _col.setHex(matPalette[i % matPalette.length]);
    matInst.setColorAt(i, _col);
  }
  matInst.instanceColor.needsUpdate = true;
  matInst.frustumCulled = false;
  scene.add(matInst);

  // ==========================================================================
  // 2. GRID-ALIGNED VOXEL FOAM BLOCKS, SPLASH PARTICLES & FLOWING WATER RIBBONS
  // ==========================================================================
  // Flat 0.25m x 0.06m x 0.25m grid-aligned foam squares (§3)
  const foamBuilder = new VoxelBatchBuilder();
  foamBuilder.box(0, -0.03, 0, 0.25, 0.06, 0.25, 0xf2fdff, MAT.PAINT);
  const MAX_FOAM = 1150;
  const foamInst = new THREE.InstancedMesh(foamBuilder.buildGeometry(), sharedVoxelMat, MAX_FOAM);
  foamInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  foamInst.frustumCulled = false;
  scene.add(foamInst);

  // Non-tumbling 0.125m pale-cyan-white splash & fountain cubes (§3)
  const splashBuilder = new VoxelBatchBuilder();
  splashBuilder.box(0, -0.0625, 0, 0.125, 0.125, 0.125, 0xebfcff, MAT.MICRO, { micro: true });
  const MAX_SPLASH = 1850;
  const splashInst = new THREE.InstancedMesh(splashBuilder.buildGeometry(), sharedVoxelMat, MAX_SPLASH);
  splashInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splashInst.frustumCulled = false;
  scene.add(splashInst);

  // Translucent segmented flowing voxel water ribbons (waterfalls, bucket dump, overflows §3)
  const ribbonBuilder = new VoxelBatchBuilder();
  ribbonBuilder.box(0, -0.25, 0, 0.5, 0.5, 0.5, 0x7beeff, MAT.SLIDE);
  const MAX_RIBBONS = 520;
  const ribbonInst = new THREE.InstancedMesh(ribbonBuilder.buildGeometry(), transVoxelMat, MAX_RIBBONS);
  ribbonInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ribbonInst.frustumCulled = false;
  ribbonInst.renderOrder = 4;
  scene.add(ribbonInst);

  // Precompute deterministic wave pool float anchors
  const wavePoolFloats = [];
  for (let i = 0; i < 16; i++) {
    const row = i % 4;
    const col = Math.floor(i / 4);
    const zBase = -19.0 + row * 7.8 + ((col & 1) ? 1.8 : -1.4);
    const t = (zBase + 28.0) / 43.5;
    const span = (20.0 + t * 22.0);
    const xBase = (-0.75 + (col / 3) * 1.5) * span + Math.sin(i * 2.1) * 2.5;
    wavePoolFloats.push({ xBase, zBase, phase: i * 1.37 });
  }
  const waveAirMats = [
    { xBase: -18, zBase: -8, phase: 0.4 },
    { xBase: 14,  zBase: -10, phase: 1.9 },
    { xBase: -8,  zBase: 3, phase: 3.1 },
    { xBase: 22,  zBase: 4, phase: 4.5 },
    { xBase: -27, zBase: 6, phase: 5.7 },
  ];

  // Helper to evaluate wave pool surface height & pitch at (x, z, t) matching WATER_VERT shader!
  function sampleWavePoolHeight(x, z, t, waveAmp, waveTime) {
    const ambient = Math.sin(z * 0.34 - t * 2.1 + Math.cos(x * 0.12)) * 0.06
                  + Math.cos(x * 0.28 + t * 1.6) * 0.035;
    const travel = (z + 28.0) - waveTime * 7.2;
    const shoal = THREE.MathUtils.smoothstep(z, -28.0, 12.0) * (1.0 - THREE.MathUtils.smoothstep(z, 15.0, 21.0));
    const trainEnv = Math.exp(-Math.pow(travel * 0.055, 2.0)) * waveAmp;
    const phase = (z * 0.52 - t * 3.85) + 0.18 * Math.sin(x * 0.08);
    const s = Math.sin(phase);
    const steep = s + 0.32 * Math.sin(2.0 * phase);
    return 0.16 + ambient + steep * (0.28 + 0.42 * shoal) * trainEnv;
  }

  // Gravity-assisted slide progress remap: accelerates downhill, banks on curves!
  function placeOnSlide(inst, idx, curve, uRaw, scale = 1.0, bankStrength = 0.42) {
    const u = Math.max(0.001, Math.min(0.999, uRaw));
    const p = curve.getPoint(u, _vecA);
    const tan = curve.getTangent(u, _vecB);
    const uNext = Math.min(0.999, u + 0.018);
    const tanNext = curve.getTangent(uNext, _vecC);

    // Lateral curvature banking (转弯时爬上弯道外侧!)
    const turnCrossY = tan.z * tanNext.x - tan.x * tanNext.z;
    const bankAngle = THREE.MathUtils.clamp(turnCrossY * 9.0 * bankStrength, -0.68, 0.68);

    _dummy.position.set(p.x + Math.sin(bankAngle) * 0.28, p.y - 0.32 + Math.abs(bankAngle) * 0.15, p.z);
    _dummy.up.set(0, 1, 0);
    _dummy.lookAt(p.x + tan.x, p.y - 0.32 + tan.y, p.z + tan.z);
    _dummy.rotateZ(bankAngle);
    _dummy.scale.setScalar(scale);
    _dummy.updateMatrix();
    inst.setMatrixAt(idx, _dummy.matrix);
  }

  function hideRemaining(inst, startIdx, maxCount) {
    _dummy.position.set(0, -100, 0);
    _dummy.scale.setScalar(0.0001);
    _dummy.rotation.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = startIdx; i < maxCount; i++) {
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.count = startIdx;
    inst.instanceMatrix.needsUpdate = true;
  }

  // Deterministic pseudo-random helper in [0, 1)
  function prand(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // ==========================================================================
  // MASTER DETERMINISTIC UPDATE(t) — PURE FUNCTION OF SIMULATION TIME t!
  // ==========================================================================
  function update(t) {
    const tCycle = ((t % MASTER_CYCLE) + MASTER_CYCLE) % MASTER_CYCLE;
    sharedUniforms.uTime.value = t;

    // ------------------------------------------------------------------------
    // A. STAGGERED PERIODIC MAJOR EVENTS (§17.2: at most ONE big event at once!)
    // ------------------------------------------------------------------------
    // Event 1: [4.0s .. 10.5s] Entrance Plaza Fountain Show
    let fountainShowAmp = 0.0;
    if (tCycle >= 4.0 && tCycle <= 10.5) {
      fountainShowAmp = Math.sin(((tCycle - 4.0) / 6.5) * Math.PI);
    }

    // Event 2: [11.0s .. 20.5s] Super Wave Pool Wave Set
    let waveEventAmp = 0.0;
    let waveEventTime = 0.0;
    const isWaveActive = tCycle >= 11.0 && tCycle <= 20.5;
    if (isWaveActive) {
      waveEventTime = tCycle - 11.0;
      // Anticipation swell -> 5 progressive waves -> gentle decay
      waveEventAmp = THREE.MathUtils.smoothstep(tCycle, 10.7, 12.2) * (1.0 - THREE.MathUtils.smoothstep(tCycle, 18.8, 20.6));
      props.waveBeaconMesh.material.color.setHex(0xffda3d);
      signage.updateWaveScreen(0, true);
    } else {
      // Pre-wave anticipation swell right before countdown hits 0
      if (tCycle > 10.3 && tCycle < 11.0) {
        waveEventAmp = (tCycle - 10.3) * 0.25;
      }
      const secsToWave = tCycle < 11.0 ? Math.ceil(11.0 - tCycle) : Math.ceil(MASTER_CYCLE - tCycle + 11.0);
      props.waveBeaconMesh.material.color.setHex(secsToWave <= 2 ? 0xff7da8 : 0x26486b);
      signage.updateWaveScreen(secsToWave, false);
    }
    sharedUniforms.uWaveEventAmp.value = waveEventAmp;
    sharedUniforms.uWaveEventTime.value = waveEventTime;

    // Event 3: [23.5s .. 29.5s] Vertical High-Speed Slide Launch Capsule & Trapdoor
    const ffLights = rides.freefallLights;
    ffLights[0].material.color.setHex((tCycle >= 23.7 && tCycle <= 28.0) ? 0xff6b7a : 0x2d4359);
    ffLights[1].material.color.setHex((tCycle >= 24.3 && tCycle <= 28.0) ? 0xffda3d : 0x2d4359);
    ffLights[2].material.color.setHex((tCycle >= 25.0 && tCycle <= 28.0) ? 0x37dfb4 : 0x2d4359);
    let trapAngle = 0.0;
    if (tCycle >= 25.35 && tCycle <= 28.4) {
      const openIn = THREE.MathUtils.smoothstep(tCycle, 25.35, 25.52);
      const closeOut = 1.0 - THREE.MathUtils.smoothstep(tCycle, 27.8, 28.4);
      trapAngle = -1.42 * openIn * closeOut;
    }
    rides.trapdoorMesh.rotation.z = trapAngle;

    // Event 4: [34.8s .. 41.2s] 6-Lane Rainbow Racer Simultaneous Race & Rank Lights
    const finishSpeeds = [1.02, 0.96, 1.08, 0.93, 1.05, 0.99]; // Lane 2 wins 1st, Lane 4 2nd, Lane 0 3rd...
    const rankColors = [0xffda3d, 0x52f7ff, 0xff7da8, 0x37dfb4, 0x9be2ff, 0xd9c8ff];
    for (let lane = 0; lane < 6; lane++) {
      const finishTime = 34.8 + 4.1 / finishSpeeds[lane];
      const lit = tCycle >= finishTime && tCycle <= 41.6;
      rides.rainbowRankLights[lane].material.color.setHex(lit ? rankColors[lane] : 0x2a4563);
    }

    // Event 5: [42.0s .. 48.8s] Kids Water Castle Giant Tipping Water Bucket (§17.2)
    let bucketAngle = 0.0;
    let bucketPourAmp = 0.0;
    if (tCycle >= 42.6 && tCycle < 43.25) {
      // Anticipation wobble before tipping!
      bucketAngle = -0.15 * Math.sin(((tCycle - 42.6) / 0.65) * Math.PI);
    } else if (tCycle >= 43.25 && tCycle < 45.4) {
      // Tip forward dumping massive translucent voxel water cascade
      const tipT = THREE.MathUtils.smoothstep(tCycle, 43.25, 43.75);
      bucketAngle = tipT * 2.15;
      bucketPourAmp = Math.sin(((tCycle - 43.25) / 2.15) * Math.PI);
    } else if (tCycle >= 45.4 && tCycle <= 49.0) {
      // Swing back upright with damped pendulum oscillations!
      const dtBack = tCycle - 45.4;
      bucketAngle = 2.15 * Math.exp(-dtBack * 2.2) * Math.cos(dtBack * 4.6);
    }
    props.giantBucketPivot.rotation.x = bucketAngle;

    // Continuous mechanical props: Windsock, Castle Waterwheels, Bay Boats & Sky Cumulus Clouds
    rides.windsockMesh.rotation.y = Math.sin(t * 1.4) * 0.22 - 0.3;
    rides.windsockMesh.rotation.z = Math.sin(t * 2.7) * 0.08;
    for (let w = 0; w < props.waterwheels.length; w++) {
      props.waterwheels[w].rotation.z = t * (w === 0 ? 2.2 : -2.5);
    }
    for (const bv of props.bayVessels) {
      const offset = (((t * bv.speed) % bv.span) + bv.span) % bv.span - bv.span * 0.5;
      bv.mesh.position.copy(bv.basePos).addScaledVector(bv.dir, offset);
      bv.mesh.position.y = bv.basePos.y + Math.sin(t * 1.3 + offset * 0.1) * 0.12;
    }
    for (const cl of props.cloudClusters) {
      const ang = cl.baseAngle + t * cl.speed;
      cl.mesh.position.set(Math.sin(ang) * cl.dist, cl.y, -Math.cos(ang) * cl.dist);
      cl.mesh.lookAt(0, cl.y, 0);
    }

    // ------------------------------------------------------------------------
    // B. UPDATE ALL SWIM RINGS, DOUBLE RAFTS, FAMILY RAFTS & RACING MATS
    // ------------------------------------------------------------------------
    let ringIdx = 0;

    // 1. 16 Wave Pool Floating Swim Rings (follow wave height & pitch with slight phase lag + shoreward push!)
    for (let i = 0; i < wavePoolFloats.length; i++) {
      const fl = wavePoolFloats[i];
      const lagT = t - 0.22; // slight half-beat phase lag behind water (§17)
      const shorePush = waveEventAmp * 2.4 * (0.5 + 0.5 * Math.sin(lagT * 1.4 + fl.phase));
      const wx = fl.xBase + Math.sin(t * 0.55 + fl.phase) * 0.65;
      const wz = fl.zBase + shorePush + Math.cos(t * 0.48 + fl.phase) * 0.45;
      const wy = sampleWavePoolHeight(wx, wz, lagT, waveEventAmp, waveEventTime);
      const wyFwd = sampleWavePoolHeight(wx, wz + 0.6, lagT, waveEventAmp, waveEventTime);
      const wySide = sampleWavePoolHeight(wx + 0.6, wz, lagT, waveEventAmp, waveEventTime);

      _dummy.position.set(wx, wy + 0.04, wz);
      _dummy.rotation.set(-(wyFwd - wy) * 1.15, fl.phase + t * 0.18, (wySide - wy) * 1.15);
      _dummy.scale.setScalar(1.0);
      _dummy.updateMatrix();
      ringInst.setMatrixAt(ringIdx++, _dummy.matrix);
    }

    // 2. 26 Lazy River Continuously Drifting Swim Rings
    for (let i = 0; i < 26; i++) {
      const u = ((i / 26) + t * 0.0145) % 1.0;
      const p = lazyRiverCurve.getPoint(u, _vecA);
      const tan = lazyRiverCurve.getTangent(u, _vecB);
      const lat = Math.sin(i * 2.7 + t * 0.6) * 1.15;
      const nx = -tan.z;
      const nz = tan.x;
      _dummy.position.set(
        p.x + nx * lat,
        0.18 + Math.sin(t * 2.3 + i) * 0.03,
        p.z + nz * lat
      );
      _dummy.rotation.set(Math.sin(t * 1.8 + i) * 0.04, t * 0.35 + i, Math.cos(t * 1.6 + i) * 0.04);
      _dummy.scale.setScalar(1.0);
      _dummy.updateMatrix();
      ringInst.setMatrixAt(ringIdx++, _dummy.matrix);
    }

    // 3. 18 Swim Rings riding UP the 3 Tower Tube Conveyor Belts (§17.1)
    for (let c = 0; c < rides.conveyors.length; c++) {
      const cv = rides.conveyors[c];
      for (let k = 0; k < 6; k++) {
        const f = ((k / 6) + t * 0.075) % 1.0;
        _dummy.position.lerpVectors(cv.start, cv.end, f);
        _dummy.position.y += 0.28;
        _dummy.rotation.set(0.45, 0, 0);
        _dummy.scale.setScalar(0.92);
        _dummy.updateMatrix();
        ringInst.setMatrixAt(ringIdx++, _dummy.matrix);
      }
    }

    // 4. Vertical High-Speed Freefall Swim Ring (synchronized with Capsule Launch at tCycle = 25.4s!)
    if (tCycle >= 23.2 && tCycle <= 29.6) {
      let uFF = 0.002;
      if (tCycle > 25.4) {
        const dtDrop = (tCycle - 25.4) / 3.2;
        // Gravity acceleration down vertical drop, then hydro-braking deceleration at bottom!
        uFF = dtDrop < 0.55
          ? 1.8 * dtDrop * dtDrop
          : 1.0 - Math.pow(Math.max(0, 1.0 - dtDrop) / 0.45, 1.9) * 0.455;
      }
      placeOnSlide(ringInst, ringIdx++, rides.rideTracks.freefall, Math.min(0.995, uFF), 0.95, 0.0);
    }

    // 5. Vertical 360 Transparent Loop Swim Rings (staggered 8.5s period, speeding down & whipping over loop!)
    for (let k = 0; k < 2; k++) {
      const pLoop = ((t + k * 4.5) % 9.0) / 9.0;
      if (pLoop < 0.85) {
        const u = Math.pow(pLoop / 0.85, 1.12);
        const p = rides.rideTracks.loop.getPoint(u, _vecA);
        const tan = rides.rideTracks.loop.getTangent(u, _vecB);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.up.set(0, 1, 0);
        _dummy.lookAt(p.x + tan.x, p.y + tan.y, p.z + tan.z);
        _dummy.scale.setScalar(0.95);
        _dummy.updateMatrix();
        ringInst.setMatrixAt(ringIdx++, _dummy.matrix);
      }
    }

    // 6. Intertwined Double Helix Blue & Yellow Tubes + Black Hole + Twin Family Spirals
    const continuousRingSlides = [
      { curve: rides.rideTracks.helixBlue, period: 10.5, count: 3 },
      { curve: rides.rideTracks.helixYellow, period: 11.2, count: 3 },
      { curve: rides.rideTracks.blackhole, period: 9.6, count: 2 },
      { curve: rides.rideTracks.twinA, period: 8.8, count: 2 },
      { curve: rides.rideTracks.twinB, period: 9.4, count: 2 },
    ];
    for (const sInfo of continuousRingSlides) {
      for (let k = 0; k < sInfo.count; k++) {
        const ph = ((t + (k / sInfo.count) * sInfo.period) % sInfo.period) / sInfo.period;
        if (ph < 0.88) {
          const u = Math.pow(ph / 0.88, 1.15);
          placeOnSlide(ringInst, ringIdx++, sInfo.curve, u, 0.95, 0.55);
        }
      }
    }

    // 7. Giant Tornado Funnel Oscillating Swim Rings (§7.2, §17.1: swings back and forth on funnel walls!)
    for (let k = 0; k < 2; k++) {
      const fPeriod = 11.0;
      const ph = ((t + k * 5.5) % fPeriod) / fPeriod;
      if (ph < 0.22) {
        placeOnSlide(ringInst, ringIdx++, rides.rideTracks.funnelEntry, Math.pow(ph / 0.22, 1.2), 1.0, 0.3);
      } else if (ph < 0.76) {
        // Damped pendulum oscillation inside the huge tilted funnel horn!
        const oscT = (ph - 0.22) / 0.54;
        const fz = -68.0 + oscT * 9.2;
        const fyCenter = 15.8 - ((fz + 69.5) / 12.5) * 3.8;
        const fRad = 1.4 + Math.pow((fz + 69.5) / 12.5, 0.82) * 4.8;
        const swingAng = -Math.PI * 0.5 + Math.sin(oscT * Math.PI * 3.5) * (1.28 * (1.0 - oscT * 0.65));
        _dummy.position.set(
          -73.0 + Math.cos(swingAng) * (fRad - 0.45),
          fyCenter + Math.sin(swingAng) * (fRad - 0.45),
          fz
        );
        _dummy.rotation.set(0.2, 0, swingAng + Math.PI * 0.5);
        _dummy.scale.setScalar(1.05);
        _dummy.updateMatrix();
        ringInst.setMatrixAt(ringIdx++, _dummy.matrix);
      } else if (ph < 0.95) {
        placeOnSlide(ringInst, ringIdx++, rides.rideTracks.funnelExit, (ph - 0.76) / 0.19, 1.0, 0.2);
      }
    }

    // 8. Super Cannonbowl Vortex Orbiting Swim Rings (§7.2, §17.1: orbits faster & faster as radius shrinks, drops through center!)
    for (let k = 0; k < 2; k++) {
      const bPeriod = 10.4;
      const ph = ((t + k * 5.2) % bPeriod) / bPeriod;
      if (ph < 0.24) {
        placeOnSlide(ringInst, ringIdx++, rides.rideTracks.bowlEntry, Math.pow(ph / 0.24, 1.2), 0.98, 0.35);
      } else if (ph < 0.82) {
        const orbT = (ph - 0.24) / 0.58;
        const r = 6.6 - orbT * 5.0; // shrinks from outer wall 6.6m to central hole 1.6m
        // Angular speed increases as radius decreases (conservation of angular momentum!)
        const theta = orbT * 11.5 + orbT * orbT * 8.5;
        const by = 7.35 + Math.pow((r - 1.6) / (7.25 - 1.6), 0.78) * 6.0;
        _dummy.position.set(-106.0 + Math.cos(theta) * r, by, -54.0 + Math.sin(theta) * r);
        _dummy.rotation.set(0.35 * Math.sin(theta), -theta, -0.35 * Math.cos(theta));
        _dummy.scale.setScalar(0.98);
        _dummy.updateMatrix();
        ringInst.setMatrixAt(ringIdx++, _dummy.matrix);
      } else if (ph < 0.93) {
        // Freefall drop through center hole into plunge pool below!
        const dropF = (ph - 0.82) / 0.11;
        _dummy.position.set(-106.0, 7.2 - dropF * dropF * 7.0, -54.0);
        _dummy.rotation.set(0, t * 3.0, 0);
        _dummy.scale.setScalar(0.98);
        _dummy.updateMatrix();
        ringInst.setMatrixAt(ringIdx++, _dummy.matrix);
      }
    }
    hideRemaining(ringInst, ringIdx, MAX_RINGS);

    // --- 2-Person Double Rafts: Giant U-Halfpipe & Uphill Water Coaster ---
    let drIdx = 0;
    // Giant U-Halfpipe raft: plunges down, shoots up opposite high curved wall, pauses at zero-G, slides back!
    {
      const hpPeriod = 9.5;
      const ph = (t % hpPeriod) / hpPeriod;
      if (ph < 0.25) {
        placeOnSlide(doubleRaftInst, drIdx++, rides.rideTracks.halfpipeEntry, Math.pow(ph / 0.25, 1.25), 1.0, 0.2);
      } else if (ph < 0.86) {
        const sT = (ph - 0.25) / 0.61;
        // Oscillate from u = +0.85 (east entry) -> u = -0.92 (high west apex!) -> u = +0.45 -> u = 0 (bottom exit)
        const uHalf = Math.cos(sT * Math.PI * 2.15) * (0.90 * (1.0 - sT * 0.68));
        const hx = -132.0 + uHalf * 7.5;
        const hy = 3.35 + Math.pow(Math.abs(uHalf), 2.1) * (uHalf < 0 ? 15.5 : 12.0);
        const hz = -60.5 + sT * 10.5;
        const slopeAngle = Math.atan(2.1 * Math.sign(uHalf || 1) * Math.pow(Math.abs(uHalf), 1.1) * 1.9);
        _dummy.position.set(hx, hy, hz);
        _dummy.rotation.set(0, Math.PI * 0.5, -slopeAngle);
        _dummy.scale.setScalar(1.0);
        _dummy.updateMatrix();
        doubleRaftInst.setMatrixAt(drIdx++, _dummy.matrix);
      }
    }
    // Master Blaster Water Coaster: 4 staggered rafts pushed uphill over 3 crests!
    for (let k = 0; k < 4; k++) {
      const cPeriod = 15.5;
      const ph = ((t + (k / 4) * cPeriod) % cPeriod) / cPeriod;
      if (ph < 0.94) {
        const rawU = ph / 0.94;
        // Modulate speed: faster in dips, slightly slower climbing crests before hydro-jet boost!
        const uMod = THREE.MathUtils.clamp(rawU + Math.sin(rawU * Math.PI * 6.0) * 0.014, 0.002, 0.998);
        placeOnSlide(doubleRaftInst, drIdx++, rides.rideTracks.coaster, uMod, 1.0, 0.45);
      }
    }
    hideRemaining(doubleRaftInst, drIdx, MAX_DOUBLE_RAFTS);

    // --- 4-Person Circular Family Mammoth Rafts (winding through East Waterfall!) ---
    let frIdx = 0;
    for (let k = 0; k < 3; k++) {
      const fPeriod = 13.5;
      const ph = ((t + (k / 3) * fPeriod) % fPeriod) / fPeriod;
      if (ph < 0.92) {
        const u = Math.pow(ph / 0.92, 1.08);
        placeOnSlide(famRaftInst, frIdx++, rides.rideTracks.familyRaft, u, 1.0, 0.65);
        // Slow gentle spin of circular 4-person raft!
        const p = rides.rideTracks.familyRaft.getPoint(u, _vecA);
        _dummy.position.set(p.x, p.y - 0.55, p.z);
        _dummy.rotation.set(0.08 * Math.sin(t * 2 + k), t * 1.1 + k * 2.0, 0.12 * Math.cos(t * 2.3 + k));
        _dummy.scale.setScalar(1.0);
        _dummy.updateMatrix();
        famRaftInst.setMatrixAt(frIdx - 1, _dummy.matrix);
      }
    }
    hideRemaining(famRaftInst, frIdx, MAX_FAM_RAFTS);

    // --- Racing Mats (6-Lane Rainbow Racer + 3 Hillside Wave Slides + 5 Wave Pool Floating Air Mattresses) ---
    let mIdx = 0;
    // 6-Lane Rainbow Racer synchronized heat during [34.8s .. 40.8s] (plus staggered practice sliders outside heat!)
    for (let lane = 0; lane < 6; lane++) {
      let activeU = -1;
      if (tCycle >= 34.4 && tCycle <= 40.8) {
        if (tCycle < 34.8) {
          activeU = 0.005; // Lined up at starting gate!
        } else {
          const raceProg = ((tCycle - 34.8) * finishSpeeds[lane]) / 4.1;
          activeU = Math.min(0.995, Math.pow(Math.min(1.0, raceProg), 1.14));
        }
      } else {
        // Occasional individual rider outside the main race heat
        const soloP = ((t + lane * 3.1) % 18.0) / 18.0;
        if (soloP < 0.25 && (tCycle < 31.0 || tCycle > 43.0)) {
          activeU = Math.pow(soloP / 0.25, 1.15);
        }
      }
      if (activeU >= 0) {
        placeOnSlide(matInst, mIdx++, rides.rideTracks.rainbowLanes[lane], activeU, 0.95, 0.1);
      }
    }
    // 3 Hillside Short Wave Slides
    for (let h = 0; h < 3; h++) {
      const ph = ((t + h * 2.3) % 6.5) / 6.5;
      if (ph < 0.55) {
        placeOnSlide(matInst, mIdx++, rides.rideTracks.hillWaves[h], Math.pow(ph / 0.55, 1.2), 0.9, 0.0);
      }
    }
    // 5 Wave Pool Inflatable Air Mattresses (充气浮床)
    for (let a = 0; a < waveAirMats.length; a++) {
      const am = waveAirMats[a];
      const lagT = t - 0.3;
      const wx = am.xBase + Math.sin(t * 0.4 + am.phase) * 0.7;
      const wz = am.zBase + waveEventAmp * 2.2 * (0.5 + 0.5 * Math.sin(lagT * 1.3 + am.phase));
      const wy = sampleWavePoolHeight(wx, wz, lagT, waveEventAmp, waveEventTime);
      const wyFwd = sampleWavePoolHeight(wx, wz + 0.9, lagT, waveEventAmp, waveEventTime);
      _dummy.position.set(wx, wy + 0.03, wz);
      _dummy.rotation.set(-(wyFwd - wy) * 0.9, Math.sin(t * 0.25 + am.phase) * 0.35, 0);
      _dummy.scale.set(1.35, 1.0, 1.35);
      _dummy.updateMatrix();
      matInst.setMatrixAt(mIdx++, _dummy.matrix);
    }
    hideRemaining(matInst, mIdx, MAX_MATS);

    // ------------------------------------------------------------------------
    // C. GRID-ALIGNED 0.25m VOXEL FOAM BLOCKS (§3, §13, §17.2)
    // ------------------------------------------------------------------------
    let fIdx = 0;
    const putFoam = (wx, wy, wz, scaleXZ = 1.0) => {
      if (fIdx >= MAX_FOAM || scaleXZ < 0.12) return;
      // Snap X/Z to 0.25m voxel grid alignment while keeping Y & scale smooth!
      const gx = Math.round(wx * 4) * 0.25;
      const gz = Math.round(wz * 4) * 0.25;
      _dummy.position.set(gx, wy, gz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(scaleXZ, 1.0, scaleXZ);
      _dummy.updateMatrix();
      foamInst.setMatrixAt(fIdx++, _dummy.matrix);
    };

    // 1. Wave Pool Stepped Shoreline Foam Band + Advancing Wave-Crest Foam Rows!
    for (let i = 0; i < 160; i++) {
      const fx = -50.5 + (i / 159) * 101.0;
      const life = ((t * 0.55 + prand(i * 3.1)) % 1.0);
      const runUp = waveEventAmp * 2.8 * (0.5 + 0.5 * Math.sin(t * 1.9 + fx * 0.04));
      const fz = 14.6 + life * (1.2 + runUp) + Math.sin(fx * 0.25) * 0.35;
      const wy = Math.max(0.18, 0.16 + (fz - 14.5) * 0.11);
      const s = Math.sin(life * Math.PI) * (0.85 + 0.35 * waveEventAmp);
      putFoam(fx, wy, fz, s);
    }

    // Rolling Wave-Crest Voxel Foam Strips during Super Wave Event!
    if (waveEventAmp > 0.08) {
      for (let wIdx = 0; wIdx < 4; wIdx++) {
        const crestZ = -26.0 + ((waveEventTime * 7.2 - wIdx * 10.5 + 48.0) % 42.0);
        if (crestZ > -26.5 && crestZ < 15.2) {
          const wp = evalWavePoolAt(0, crestZ);
          const halfW = wp ? wp.halfW - 1.5 : 25.0;
          for (let k = -24; k <= 24; k++) {
            const fx = (k / 24) * halfW + Math.sin(k * 1.7 + t) * 0.35;
            const wy = sampleWavePoolHeight(fx, crestZ, t, waveEventAmp, waveEventTime) + 0.03;
            putFoam(fx, wy, crestZ + Math.sin(fx * 0.12) * 0.35, waveEventAmp * (0.75 + 0.3 * prand(k + wIdx * 31)));
          }
        }
      }
    }

    // 2. Lazy River Drifting Shoreline & Feature Foam Bands
    for (let i = 0; i < 180; i++) {
      const u = ((i / 180) + t * 0.0145) % 1.0;
      const p = lazyRiverCurve.getPoint(u, _vecA);
      const tan = lazyRiverCurve.getTangent(u, _vecB);
      const side = (i & 1) ? 2.75 : -2.75;
      const life = ((t * 0.7 + prand(i * 7.3)) % 1.0);
      putFoam(p.x - tan.z * side, 0.18, p.z + tan.x * side, Math.sin(life * Math.PI));
    }

    // 3. Slide Splashdown Exits, Waterfall Plunge Pools, Surf Crest & Hot Springs Foam Rings
    const splashCenters = [
      [-132, -48], [-106, -54], [-73, -48], [-54.5, -48],
      [-28.5, -48], [-23, -48], [-10, -49], [18.5, -48],
      [31, -48], [36, -48], [41, -48], [58, -48], [81, -48],
      [105, -48], [96, 17.5], [-35, -41.5], [0, -44.5], [74, -45.5],
    ];
    for (let c = 0; c < splashCenters.length; c++) {
      const [cx, cz] = splashCenters[c];
      for (let k = 0; k < 16; k++) {
        const life = ((t * 0.85 + k / 16 + c * 0.17) % 1.0);
        const ang = prand(c * 41 + k) * Math.PI * 2;
        const rad = 0.6 + life * 2.8;
        putFoam(cx + Math.cos(ang) * rad, 0.18, cz + Math.sin(ang) * rad, (1.0 - life) * 1.15);
      }
    }
    // Surf Simulator foaming white crest bar at (87, 3.4, -19.5)
    for (let k = -20; k <= 20; k++) {
      const life = ((t * 2.4 + prand(k + 90)) % 1.0);
      putFoam(87.0 + k * 0.26, 3.35 - life * 0.4, -19.8 + life * 1.4, 1.1 - life * 0.5);
    }
    hideRemaining(foamInst, fIdx, MAX_FOAM);

    // ------------------------------------------------------------------------
    // D. FLOWING TRANSLUCENT VOXEL WATER RIBBONS (§3, §17.1, §17.2)
    // ------------------------------------------------------------------------
    let rIdx = 0;
    const putRibbon = (x, y, z, sx, sy, sz) => {
      if (rIdx >= MAX_RIBBONS) return;
      _dummy.position.set(x, y, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      ribbonInst.setMatrixAt(rIdx++, _dummy.matrix);
    };

    // 1. 3 Mountain Waterfalls + Lazy River Waterfall Curtain
    for (let w = 0; w < waterfalls.length; w++) {
      const wf = waterfalls[w];
      for (let lane = -2; lane <= 2; lane++) {
        for (let seg = 0; seg < 12; seg++) {
          const prog = ((seg / 12) + t * 0.42 + Math.abs(lane) * 0.07) % 1.0;
          const wz = wf.zTop + (wf.zBot - wf.zTop) * prog;
          const wy = (1.0 - prog) * 11.5 + 0.8;
          putRibbon(wf.x + lane * 0.75, wy, wz, 1.1, 1.4, 1.8);
        }
      }
    }
    // Lazy River Rock Waterfall Curtain vertical ribbons at X = -35, Z = -41.8
    for (let lane = -5; lane <= 5; lane++) {
      for (let seg = 0; seg < 6; seg++) {
        const prog = ((seg / 6) + t * 0.9 + lane * 0.11) % 1.0;
        putRibbon(-35.0 + lane * 0.55, 5.2 - prog * 5.0, -41.8, 0.85, 1.5, 0.5);
      }
    }
    // 2. 4-Tier Hot Springs Overflow Ribbons
    const hsOverflows = [
      [-90.2, 1.85, -22.5],
      [-88.0, 1.35, -17.5],
      [-86.5, 0.85, -13.0],
    ];
    for (const [ox, oy, oz] of hsOverflows) {
      for (let seg = 0; seg < 4; seg++) {
        const prog = ((seg / 4) + t * 1.1) % 1.0;
        putRibbon(ox, oy - prog * 0.55, oz, 1.4, 0.7, 1.4);
      }
    }
    // 3. FlowRider Surf Simulator Upward Rushing Water Sheet!
    for (let lane = -8; lane <= 8; lane++) {
      for (let seg = 0; seg < 6; seg++) {
        const prog = ((seg / 6) + t * 1.65 + (lane & 1) * 0.12) % 1.0;
        const sz = -5.5 + (-19.8 + 5.5) * prog;
        const sy = 0.38 + Math.pow(prog, 1.25) * 3.15;
        putRibbon(87.0 + lane * 0.65, sy, sz, 1.1, 0.35, 2.2);
      }
    }
    // 4. Giant Tipping Water Bucket Overhead Filler Stream + Massive Pouring Waterfall!
    for (let seg = 0; seg < 5; seg++) {
      const prog = ((seg / 5) + t * 1.3) % 1.0;
      putRibbon(-98.0, 16.4 - prog * 1.9, 82.0, 0.65, 1.1, 0.65);
    }
    if (bucketPourAmp > 0.04) {
      for (let ix = -3; ix <= 3; ix++) {
        for (let seg = 0; seg < 10; seg++) {
          const prog = ((seg / 10) + (t - 43.25) * 1.5) % 1.0;
          const py = 13.4 - prog * prog * 11.4;
          const pz = 82.4 + prog * 3.4;
          putRibbon(-98.0 + ix * 0.55, py, pz, 1.15 * bucketPourAmp, 1.9, 1.15 * bucketPourAmp);
        }
      }
    }
    hideRemaining(ribbonInst, rIdx, MAX_RIBBONS);

    // ------------------------------------------------------------------------
    // E. NON-TUMBLING GRID-ALIGNED 0.125m VOXEL SPLASH & FOUNTAIN PARTICLES (§3)
    // ------------------------------------------------------------------------
    let sIdx = 0;
    const emitParabolicBurst = (ox, oy, oz, count, speedH, speedY, period, seedBase, grav = 9.8, ampScale = 1.0) => {
      for (let i = 0; i < count; i++) {
        if (sIdx >= MAX_SPLASH) return;
        const seed = seedBase + i * 13.37;
        const ageNorm = ((t / period) + prand(seed)) % 1.0;
        const age = ageNorm * period;
        const ang = prand(seed + 1.1) * Math.PI * 2;
        const vh = speedH * (0.35 + 0.65 * prand(seed + 2.2));
        const vy = speedY * (0.6 + 0.5 * prand(seed + 3.3));
        const px = ox + Math.cos(ang) * vh * age;
        const pz = oz + Math.sin(ang) * vh * age;
        const py = oy + vy * age - 0.5 * grav * age * age;
        if (py < oy - 2.5) continue;
        const sc = (1.15 - ageNorm * 0.85) * ampScale * (0.75 + 0.6 * prand(seed + 4.4));
        if (sc < 0.12) continue;
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(0, 0, 0); // NEVER tumble: strictly aligned with voxel grid (§3)!
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        splashInst.setMatrixAt(sIdx++, _dummy.matrix);
      }
    };

    // 1. Central Entrance Plaza Fountain (ambient low jets + tall choreographed show during [4.0..10.5s]!)
    const fountHeight = 2.6 + fountainShowAmp * 6.2;
    emitParabolicBurst(0, 2.2, 82.0, 48, 1.1 + fountainShowAmp * 1.4, fountHeight, 1.35, 100, 9.8, 1.15);
    for (let ring = 0; ring < 8; ring++) {
      const ang = (ring / 8) * Math.PI * 2 + (fountainShowAmp > 0.05 ? t * 0.45 : 0);
      const rx = Math.cos(ang) * 4.8;
      const rz = 82.0 + Math.sin(ang) * 4.8;
      const ringJetY = 2.0 + fountainShowAmp * (3.8 + Math.sin(t * 4.0 + ring) * 1.4);
      emitParabolicBurst(rx, 2.0, rz, 14, 0.9, ringJetY, 1.1, 300 + ring * 20, 9.8, 0.95);
    }

    // 2. All Waterslide Exits + Waterfall Bases + Surf Simulator Crest Spray
    for (let c = 0; c < splashCenters.length; c++) {
      const [cx, cz] = splashCenters[c];
      emitParabolicBurst(cx, 0.25, cz, 22, 2.2, 3.4, 0.95, 600 + c * 37, 9.8, 1.1);
    }
    // Extra Vertical Freefall Hydro-Braking Rooster-Tail Spray right after Launch (`tCycle in [25.6..28.8]`)!
    if (tCycle >= 25.6 && tCycle <= 28.8) {
      const sprayZ = -63.0 + Math.min(1.0, (tCycle - 25.6) / 1.8) * 16.0;
      emitParabolicBurst(-10.0, 0.5, sprayZ, 90, 3.4, 6.4, 0.75, 1400, 11.0, 1.35);
    }
    // Surf Simulator Standing Wave Crest White Spray
    for (let sx = -5; sx <= 5; sx += 2) {
      emitParabolicBurst(87.0 + sx, 3.4, -19.8, 14, 1.8, 2.6, 0.7, 1700 + sx * 19, 9.8, 1.05);
    }

    // 3. Water Coaster 3 Uphill Hydro-Jet Nozzle Sprays!
    for (let nz = 0; nz < rides.rideTracks.coasterNozzleZones.length; nz++) {
      const np = rides.rideTracks.coaster.getPoint(rides.rideTracks.coasterNozzleZones[nz], _vecA);
      emitParabolicBurst(np.x, np.y - 0.35, np.z, 14, 1.4, 2.5, 0.65, 1950 + nz * 31, 9.8, 0.95);
    }

    // 4. Lazy River Spray Arches, Parabolic Water Cannons & Waterfall Curtain
    for (let a = 0; a < 3; a++) {
      // Intermittent spray from top of Spray Arches
      if (Math.sin(t * 1.4 + a * 1.8) > -0.3) {
        emitParabolicBurst(-68 + a * 4.0, 4.1, 47.5, 16, 1.8, 0.6, 0.9, 2200 + a * 40, 8.5, 0.9);
      }
      // Shoreline Water Cannons firing parabolic streams into Lazy River!
      const cx = 44 + a * 4.0;
      for (let p = 0; p < 14; p++) {
        if (sIdx >= MAX_SPLASH) break;
        const age = ((t * 1.35 + p / 14 + a * 0.27) % 1.0) * 0.85;
        const py = 2.1 + 3.6 * age - 0.5 * 9.8 * age * age;
        const pz = 44.3 + 4.8 * age;
        _dummy.position.set(cx + Math.sin(p) * 0.12, Math.max(0.18, py), pz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.95);
        _dummy.updateMatrix();
        splashInst.setMatrixAt(sIdx++, _dummy.matrix);
      }
    }

    // 5. Hot Springs Jacuzzi Rising Bubbles
    const hsPools = [[-95, 1.86, -23], [-84, 1.36, -22], [-92, 0.86, -13], [-81, 0.61, -13]];
    for (let h = 0; h < hsPools.length; h++) {
      const [hx, hy, hz] = hsPools[h];
      emitParabolicBurst(hx, hy, hz, 14, 1.6, 1.4, 0.85, 2600 + h * 29, 7.5, 0.75);
    }

    // 6. Kids Water Castle Umbrella Sprays, Animal Sculptures & Massive Giant Tipping Bucket Explosion!
    const kidsSprays = [
      [-110.5, 4.3, 75.0], [-85.5, 4.3, 76.0], [-87.0, 4.3, 90.5], [-110.0, 4.3, 89.5],
      [-98.0, 3.1, 96.0], [-104.5, 3.2, 96.2], [-91.5, 2.5, 96.0],
    ];
    for (let k = 0; k < kidsSprays.length; k++) {
      const [kx, ky, kz] = kidsSprays[k];
      emitParabolicBurst(kx, ky, kz, 12, 1.9, 1.2, 0.9, 2900 + k * 23, 8.5, 0.85);
    }
    // Giant Tipping Bucket Massive Splash Burst (`tCycle in [43.4..47.4]`)!
    if (tCycle >= 43.35 && tCycle <= 47.4) {
      const burstEnv = Math.sin(Math.min(1.0, (tCycle - 43.35) / 3.8) * Math.PI);
      emitParabolicBurst(-98.0, 9.5, 83.2, 140, 5.4, 4.8, 1.05, 3400, 9.8, 1.45 * burstEnv + 0.3);
      emitParabolicBurst(-98.0, 4.8, 84.5, 120, 6.8, 3.8, 1.15, 3700, 9.8, 1.35 * burstEnv + 0.25);
      emitParabolicBurst(-98.0, 2.0, 85.0, 110, 8.0, 3.2, 1.10, 4000, 9.8, 1.25 * burstEnv + 0.25);
    }

    hideRemaining(splashInst, sIdx, MAX_SPLASH);
  }

  return { update };
}
