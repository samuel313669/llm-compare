// Main Application Bootstrap, Real-Time WebGL 2 Cinematic Loop & Deterministic videoExport API
// Zero external dependencies; renders live 3D voxel fleet, 4 monumental interior halls,
// 4 weapon classes, stepped voxel asteroid cleavage, conformal shields, and HDR bloom.

import {
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  createRng,
  v3Add,
  v3Sub,
  v3Scale,
  v3Lerp,
  v3Cross,
  v3Norm,
  v3Dist,
  mat4Identity,
  mat4Mul,
  mat4Perspective,
  mat4LookAt,
  mat4Compose,
  mat4FromDir,
  mat4FromAxisAngle,
  mat4TransformPoint,
} from './math.js';

import { Renderer } from './renderer.js';
import {
  buildFlagship,
  buildPulseTurret,
  FLAGSHIP_THRUSTERS,
  FLAGSHIP_PULSE_MOUNTS,
  FLAGSHIP_SPINAL_MUZZLE,
} from './models/flagship.js';
import {
  buildEscortFrigate,
  buildVanguardFrigate,
  buildShuttle,
  buildCIWSTurret,
  buildVoxelMissile,
  ESCORT_THRUSTERS,
  ESCORT_CIWS_MOUNTS,
  VANGUARD_THRUSTERS,
} from './models/frigates.js';
import {
  buildBridge,
  buildReactorAtrium,
  buildHangarBay,
  buildConduitCorridor,
  BRIDGE_WORLD_OFFSET,
} from './models/interiors.js';
import { buildAllAsteroids } from './models/asteroids.js';

import {
  LOOP_DURATION,
  EXPORT_RUNS,
  SUN_DIR,
  FLEET_LAYOUT,
  HERO_ASTEROIDS,
  AMBIENT_ROCKS,
  PULSE_BOLTS,
  CIWS_ROUNDS,
  VANGUARD_MISSILES,
  getSurgeFactor,
  getShieldState,
  getShipTransform,
  getFlagshipTransform,
  getClusterADriftZ,
  getClusterBDriftZ,
  getHeroAsteroidCenter,
  getSpinalBeamState,
  evaluateMissile,
  getActiveShuttles,
  getSceneAndCamera,
  evaluateHeroAsteroidPieces,
} from './choreography.js';

// Pre-generate deterministic space dust / micro-debris cloud (wrapped seamlessly around camera!)
function createDustField(count = 260) {
  const rng = createRng(74009);
  const pts = [];
  for (let i = 0; i < count; i++) {
    pts.push({
      x: (rng() - 0.5) * 900,
      y: (rng() - 0.5) * 600,
      z: (rng() - 0.5) * 1100,
      size: 0.7 + rng() * 1.9,
      bright: 0.25 + rng() * 0.75,
      warm: rng() > 0.76 ? 1 : 0,
    });
  }
  return pts;
}

// Pre-generate deterministic spark directions for weapon impact bursts
function createSparkSeeds(count = 48) {
  const rng = createRng(74555);
  const arr = [];
  for (let i = 0; i < count; i++) {
    const dir = v3Norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
    arr.push({
      dir,
      speed: 22 + rng() * 68,
      size: 1.4 + rng() * 2.8,
      warm: rng() > 0.35,
    });
  }
  return arr;
}

const DUST_FIELD = createDustField(260);
const SPARK_SEEDS = createSparkSeeds(48);

function initApp() {
  const canvas = document.getElementById('gl-canvas');
  const renderer = new Renderer(canvas);

  // ==========================================================================
  // 1. BUILD & UPLOAD ALL PROCEDURAL 1.0-UNIT VOXEL ASSETS TO GPU
  // ==========================================================================
  const flagshipRaw = buildFlagship();
  const pulseRaw = buildPulseTurret();
  const escortRaw = buildEscortFrigate();
  const vanguardRaw = buildVanguardFrigate();
  const shuttleRaw = buildShuttle();
  const ciwsRaw = buildCIWSTurret();
  const missileRaw = buildVoxelMissile();

  const bridgeRaw = buildBridge();
  const reactorRaw = buildReactorAtrium();
  const hangarRaw = buildHangarBay();
  const corridorRaw = buildConduitCorridor();
  const asteroidsRaw = buildAllAsteroids();

  const gpu = {
    flagship: renderer.uploadVoxelMesh(flagshipRaw, false),
    hangar: renderer.uploadVoxelMesh(hangarRaw, false),
    bridge: renderer.uploadVoxelMesh(bridgeRaw, false),
    reactorStatic: renderer.uploadVoxelMesh(reactorRaw.staticMesh, false),
    reactorRings: reactorRaw.rings.map((r) => ({ y: r.y, mesh: renderer.uploadVoxelMesh(r.mesh, false) })),
    corridorStatic: renderer.uploadVoxelMesh(corridorRaw.staticMesh, false),
    corridorSlug: renderer.uploadVoxelMesh(corridorRaw.slugMesh, true),
    corridorClampPos: renderer.uploadVoxelMesh(corridorRaw.clampPosX, true),
    corridorClampNeg: renderer.uploadVoxelMesh(corridorRaw.clampNegX, true),

    pulseTurret: renderer.uploadVoxelMesh(pulseRaw, true),
    escort: renderer.uploadVoxelMesh(escortRaw, true),
    vanguard: renderer.uploadVoxelMesh(vanguardRaw, true),
    shuttle: renderer.uploadVoxelMesh(shuttleRaw, true),
    ciws: renderer.uploadVoxelMesh(ciwsRaw, true),
    missile: renderer.uploadVoxelMesh(missileRaw, true),

    ambientLarge: renderer.uploadVoxelMesh(asteroidsRaw.ambientLarge, true),
    ambientSmall: renderer.uploadVoxelMesh(asteroidsRaw.ambientSmall, true),

    heroAlpha: {
      pieces: asteroidsRaw.heroAlpha.pieces.map((p) => ({ ...p, mesh: renderer.uploadVoxelMesh(p.mesh, false) })),
    },
    heroBeta: {
      pieces: asteroidsRaw.heroBeta.pieces.map((p) => ({ ...p, mesh: renderer.uploadVoxelMesh(p.mesh, false) })),
    },
    heroGamma: {
      pieces: asteroidsRaw.heroGamma.pieces.map((p) => ({ ...p, mesh: renderer.uploadVoxelMesh(p.mesh, false) })),
    },
  };

  // ==========================================================================
  // 2. CANVAS RESIZE HANDLING (Adapts seamlessly up to 3840 x 2160)
  // ==========================================================================
  function syncCanvasSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.min(3840, Math.max(16, Math.round(window.innerWidth * dpr)));
    const targetH = Math.min(2160, Math.max(16, Math.round(window.innerHeight * dpr)));
    renderer.resize(targetW, targetH);
  }
  syncCanvasSize();
  window.addEventListener('resize', syncCanvasSize);

  // Helper to build volumetric thruster cylinder matrix starting at nozzlePos extending along local -Z
  function makePlumeMatrix(shipMatrix, nozzleLocal, radius, length) {
    const startW = mat4TransformPoint(shipMatrix, nozzleLocal);
    const backW = mat4TransformPoint(shipMatrix, [nozzleLocal[0], nozzleLocal[1], nozzleLocal[2] - 10]);
    const dir = v3Norm(v3Sub(backW, startW));
    return mat4FromDir(startW, dir, [0, 1, 0], 0, radius, radius, length);
  }

  // ==========================================================================
  // 3. DETERMINISTIC FULL-FRAME RENDERER `renderAtTime(rawT)`
  // ==========================================================================
  const identityMat = mat4Identity();

  function renderAtTime(rawT) {
    const t = ((rawT % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;
    const surge = getSurgeFactor(t);
    const flagTrans = getFlagshipTransform(t);
    const camCfg = getSceneAndCamera(t, flagTrans.pos);
    const mode = camCfg.mode;

    // Camera matrices & basis vectors
    const aspect = renderer.width / renderer.height;
    const near = mode === 'exterior' ? 2.5 : 1.0;
    const far = mode === 'exterior' || mode === 'bridge' || mode === 'hangar' ? 9500.0 : 1200.0;
    const proj = mat4Perspective(camCfg.fovRad, aspect, near, far);
    const view = mat4LookAt(camCfg.pos, camCfg.target, [0, 1, 0], camCfg.roll);
    const viewProj = mat4Mul(proj, view);

    // Extract camera basis directly from view matrix rows
    const camRight   = [view[0], view[4], view[8]];
    const camUp      = [view[1], view[5], view[9]];
    const camForward = [-view[2], -view[6], -view[10]];
    const cam = { pos: camCfg.pos, right: camRight, up: camUp, forward: camForward, fovRad: camCfg.fovRad };

    const lights = [];
    const addLight = (pos, radius, color, intensity) => {
      if (lights.length < 16 && intensity > 0.01) {
        lights.push({ pos, radius, color, intensity });
      }
    };

    // Scene lighting presets tuned per environment for rich sculptural depth
    let sunColor = [2.45, 2.28, 2.02];
    let ambSky = [0.22, 0.30, 0.44];
    let ambGround = [0.08, 0.11, 0.19];
    let interiorMode = false;
    let fogDensity = 0.00014;
    let fogColor = [0.014, 0.024, 0.046];
    let exposure = 1.04;
    let bloomStrength = 0.42;

    if (mode === 'hangar') {
      sunColor = [1.55, 1.45, 1.32];
      ambSky = [0.16, 0.24, 0.36];
      ambGround = [0.12, 0.09, 0.07];
      interiorMode = false; // Keep outdoor hull & mouth sunlit cleanly!
      fogDensity = 0.00045;
      fogColor = [0.020, 0.032, 0.052];
      // Illuminated Hangar Bay warm runway & distant cyan portal lights
      const fp = flagTrans.pos;
      addLight(v3Add(fp, [118, 6, 95]),    195, [1.0, 0.76, 0.42], 2.2);
      addLight(v3Add(fp, [78, 12, 20]),    185, [0.45, 0.85, 1.0], 2.0);
      addLight(v3Add(fp, [78, -6, -72]),   185, [1.0, 0.72, 0.36], 2.1);
      addLight(v3Add(fp, [78, 4, -192]),   230, [0.30, 0.90, 1.0], 3.4);
    } else if (mode === 'reactor') {
      interiorMode = true;
      sunColor = [0.18, 0.26, 0.42];
      ambSky = [0.10, 0.18, 0.30];
      ambGround = [0.05, 0.09, 0.16];
      fogDensity = 0.0018;
      fogColor = [0.012, 0.032, 0.058];
      exposure = 1.08;
      bloomStrength = 0.50;
      // Breathing vertical wave along central Reactor Core illuminating all 5 decks!
      const b1 = 0.85 + 0.30 * Math.sin(t * 2.5);
      const b2 = 0.85 + 0.30 * Math.sin(t * 2.5 - 1.3);
      const b3 = 0.85 + 0.30 * Math.sin(t * 2.5 - 2.6);
      addLight([0, -56, 0], 260, [0.22, 0.86, 1.0], 3.8 * b1);
      addLight([0,   0, 0], 280, [0.42, 0.94, 1.0], 4.6 * b2);
      addLight([0,  58, 0], 260, [0.25, 0.88, 1.0], 3.8 * b3);
      // Warm amber platform architectural accents
      addLight([72, -44, 52],  115, [1.0, 0.62, 0.22], 1.5);
      addLight([-68, 46, 54],  115, [1.0, 0.62, 0.22], 1.5);
    } else if (mode === 'corridor') {
      interiorMode = true;
      sunColor = [0.14, 0.22, 0.36];
      ambSky = [0.09, 0.15, 0.25];
      ambGround = [0.06, 0.08, 0.14];
      fogDensity = 0.0016;
      fogColor = [0.012, 0.028, 0.052];
      exposure = 1.10;
      bloomStrength = 0.48;
      // Far breech chamber blazing light + traveling lights attached to energy slugs!
      addLight([0, 0, 178], 260, [0.34, 0.92, 1.0], 5.2);
      for (let s = 0; s < 5; s++) {
        const zSlug = (((t * 74.0 + s * 72.0) % 360) + 360) % 360 - 180;
        const ySlug = (s % 2 === 0) ? -14 : 14;
        addLight([0, ySlug, zSlug], 125, s % 2 === 0 ? [0.28, 0.92, 1.0] : [1.0, 0.68, 0.25], 2.5);
      }
      addLight([0, 0, -90], 170, [0.22, 0.72, 1.0], 1.6);
    } else if (mode === 'bridge') {
      interiorMode = false; // Allow real exterior sunlit fleet outside panoramic window!
      sunColor = [2.25, 2.10, 1.88];
      ambSky = [0.18, 0.26, 0.38];
      ambGround = [0.08, 0.11, 0.18];
      fogDensity = 0.00018;
      fogColor = [0.014, 0.024, 0.045];
      exposure = 1.06;
      bloomStrength = 0.44;
      const bo = v3Add(BRIDGE_WORLD_OFFSET, flagTrans.pos);
      // Central glowing holographic hub + console rim pools
      addLight(v3Add(bo, [0, 14, 6]),    115, [0.28, 0.92, 1.0], 3.2);
      addLight(v3Add(bo, [40, 8, -12]),   75, [1.0, 0.66, 0.24], 1.6);
      addLight(v3Add(bo, [-40, 8, -12]),  75, [0.28, 0.88, 1.0], 1.6);
      addLight(v3Add(bo, [38, 10, 32]),   75, [0.28, 0.88, 1.0], 1.5);
      addLight(v3Add(bo, [-38, 10, 32]),  75, [1.0, 0.66, 0.24], 1.5);
    }

    // Prepare exterior event lights (engines, weapons, impacts, shields)
    const spinal = getSpinalBeamState(t);
    const alphaCenter = getHeroAsteroidCenter('alpha', t, false);
    const betaCenter = getHeroAsteroidCenter('beta', t, false);
    const gammaCenter = getHeroAsteroidCenter('gamma', t, false);
    const muzzleW = mat4TransformPoint(flagTrans.matrix, FLAGSHIP_SPINAL_MUZZLE);

    if (mode === 'exterior') {
      // Stern propulsion glow illuminating rear hull & trailing escorts
      const sternGlowPos = mat4TransformPoint(flagTrans.matrix, [0, 0, -595]);
      addLight(sternGlowPos, 420 + surge * 260, [0.30, 0.86, 1.0], 2.8 + surge * 3.8);

      // Spinal Beam muzzle & Alpha impact point lights!
      if (spinal.active) {
        addLight(muzzleW, 320, [0.38, 0.94, 1.0], 3.5 * spinal.muzzleOrb + 2.8 * spinal.beamPower);
        if (spinal.beamPower > 0.05 && spinal.endFrac > 0.9) {
          addLight(alphaCenter, 380, [1.0, 0.62, 0.25], 5.5 * spinal.beamPower);
          addLight(alphaCenter, 260, [0.42, 0.95, 1.0], 3.2 * spinal.beamPower);
        }
      }
      // Pulse & CIWS impact cluster lights on Hero Asteroid Beta
      if (t > 50.2 && t < 60.5) {
        const pulseFlicker = 0.6 + 0.4 * Math.sin(t * 28.0);
        addLight(betaCenter, 290, [1.0, 0.68, 0.28], 3.4 * pulseFlicker);
      }
      // Vanguard Missile delayed detonation light on Hero Asteroid Gamma!
      if (t > 58.8 && t < 64.0) {
        const gFlash = Math.exp(-Math.max(0, t - 59.8) * 1.15) * smoothstep(58.8, 59.6, t);
        addLight(gammaCenter, 460, [1.0, 0.68, 0.26], 8.0 * gFlash + 1.4);
      }
      // Fleet-wide shield deployment hull illumination light!
      const fShield = getShieldState(t, 0.0);
      if (fShield.alpha > 0.05) {
        addLight(v3Add(flagTrans.pos, [280, 90, 120]), 750, [0.24, 0.86, 1.0], 2.2 * fShield.alpha);
      }
    }

    const frame = {
      viewProj,
      cam,
      sunDir: SUN_DIR,
      sunColor,
      ambSky,
      ambGround,
      time: t,
      interiorMode,
      fogDensity,
      fogColor,
      lights,
    };

    // ========================================================================
    // BEGIN GPU RENDER PASS
    // ========================================================================
    renderer.beginScene(frame);

    const volCylinders = [];
    const shieldDrawList = [];
    const addVfx = renderer.vfxAddBatch;
    const alphaVfx = renderer.vfxAlphaBatch;

    // ------------------------------------------------------------------------
    // MODE A: REACTOR CORE ATRIUM (256 x 256 x 256)
    // ------------------------------------------------------------------------
    if (mode === 'reactor') {
      renderer.drawStaticOpaque(gpu.reactorStatic, identityMat, [0, 0, 0, 0], frame);

      // 4 Counter-rotating split-cleft voxel containment rings!
      const ringSpeeds = [0.26, -0.38, 0.34, -0.22];
      const ringMats = [];
      for (let i = 0; i < gpu.reactorRings.length; i++) {
        const r = gpu.reactorRings[i];
        const ang = t * ringSpeeds[i] + i * 0.9;
        const bob = Math.sin(t * 1.1 + i * 1.7) * 2.5;
        const m = mat4Compose([0, r.y + bob, 0], ang, 0, 0);
        ringMats.push(m);
        renderer.drawStaticOpaque(r.mesh, m, [0, 0, 0, i * 0.25], frame);
      }

      // Translucent 1.0-unit crystal containment jacket around plasma core
      renderer.beginTranslucentVoxels();
      renderer.drawStaticTranslucent(gpu.reactorStatic, identityMat, [0, 0, 0, 0], frame);

      // Volumetric glowing plasma core shaft + pulsing energy aura + rising plasma motes!
      const breath = 0.88 + 0.22 * Math.sin(t * 2.5);
      volCylinders.push({
        matrix: mat4FromDir([0, -112, 0], [0, 1, 0], [1, 0, 0], 0, 16 * breath, 16 * breath, 224),
        taper: 1.0,
        coreColor: [0.85, 0.99, 1.0],
        outerColor: [0.16, 0.78, 1.0],
        intensity: 0.78 * breath,
        mode: 1.0,
      });
      renderer.drawVolumetricCylinders(volCylinders, frame);

      // Expanding harmonic energy rings & rising floating motes inside the chasm
      for (let i = 0; i < 6; i++) {
        const p = ((t * 0.35 + i / 6) % 1);
        const yRing = lerp(-105, 105, p);
        const rad = 28 + Math.sin(p * Math.PI) * 32;
        const a = Math.sin(p * Math.PI) * 0.55;
        addVfx.addOrientedQuad([0, yRing, 0], [0, 1, 0], rad, [0.35, 0.92, 1.0, a], 2.0);
      }
      for (let i = 0; i < 64; i++) {
        const a = i * 2.3999 + t * (0.25 + (i % 5) * 0.05);
        const r = 34 + (i % 7) * 9;
        const y = ((((i * 19.3 + t * (16 + (i % 4) * 5)) % 220) + 220) % 220) - 110;
        addVfx.addBillboard(
          [Math.cos(a) * r, y, Math.sin(a) * r],
          1.4 + (i % 3) * 0.7,
          i % 4 === 0 ? [1.0, 0.72, 0.30, 0.85] : [0.38, 0.94, 1.0, 0.85],
          0.0,
          camRight,
          camUp
        );
      }
      renderer.flushVfx(frame);
      renderer.endSceneAndComposite(exposure, bloomStrength);
      return;
    }

    // ------------------------------------------------------------------------
    // MODE B: ENERGY LOADING & CONDUIT CORRIDOR (360 x 104 x 72)
    // ------------------------------------------------------------------------
    if (mode === 'corridor') {
      renderer.drawStaticOpaque(gpu.corridorStatic, identityMat, [0, 0, 0, 0], frame);

      // 10 Batches of glowing solid voxel Energy Slugs gliding forward along upper & lower tracks!
      const slugInst = [];
      for (let s = 0; s < 10; s++) {
        const zSlug = (((t * 74.0 + s * 36.0) % 360) + 360) % 360 - 180;
        const ySlug = (s % 2 === 0) ? -16 : 16;
        slugInst.push({
          matrix: mat4Compose([0, ySlug, zSlug]),
          effect: [0, 0, 0, s * 0.1],
        });
      }
      renderer.drawInstancedOpaque(gpu.corridorSlug, slugInst, frame);

      // 5 Pairs of Abstract Mechanical Clamping Jaws rhythmically closing & parting!
      const clampPosInst = [];
      const clampNegInst = [];
      const clampZs = [-130, -78, -26, 26, 78, 130];
      for (let c = 0; c < clampZs.length; c++) {
        const cz = clampZs[c];
        // Mechanical harmonic pinch synced as slugs sweep by
        const pinch = 0.5 + 0.5 * Math.sin(t * 3.4 - c * 1.15);
        const xOff = lerp(11.5, 22.0, pinch);
        clampPosInst.push({ matrix: mat4Compose([xOff, 0, cz]), effect: [0, 0, 0, c * 0.15] });
        clampNegInst.push({ matrix: mat4Compose([-xOff, 0, cz]), effect: [0, 0, 0, c * 0.15] });
      }
      renderer.drawInstancedOpaque(gpu.corridorClampPos, clampPosInst, frame);
      renderer.drawInstancedOpaque(gpu.corridorClampNeg, clampNegInst, frame);

      // Translucent 1.0-unit voxel crystal chambers & slug housings
      renderer.beginTranslucentVoxels();
      renderer.drawStaticTranslucent(gpu.corridorStatic, identityMat, [0, 0, 0, 0], frame);
      renderer.drawInstancedTranslucent(gpu.corridorSlug, slugInst, frame);

      // Flowing energy streams down upper & lower rails + blazing far breech glow!
      addVfx.addBillboard([0, 0, 178], 44, [0.42, 0.94, 1.0, 0.95], 0.0, camRight, camUp);
      for (let i = 0; i < 24; i++) {
        const p = ((t * 0.65 + i / 24) % 1);
        const z0 = lerp(-175, 165, p);
        const z1 = z0 + 22;
        const yRail = i % 2 === 0 ? -31 : 31;
        const xRail = (i % 4 < 2) ? 9.5 : -9.5;
        addVfx.addSegment([xRail, yRail, z0], [xRail, yRail, z1], 1.6, [0.2, 0.85, 1.0, 0.0], [0.65, 0.98, 1.0, 0.95], 1.0, cam.pos);
      }
      renderer.flushVfx(frame);
      renderer.endSceneAndComposite(exposure, bloomStrength);
      return;
    }

    // ------------------------------------------------------------------------
    // MODE C: EXTERIOR SPACE / HANGAR / COMMAND BRIDGE (Unified Live World!)
    // ------------------------------------------------------------------------
    renderer.drawSkybox(cam, SUN_DIR, t);

    // 1. Flagship Exterior + Nested 380-Voxel Hangar Bay + Command Bridge (when in Bridge mode)
    const flagShield = getShieldState(t, 0.0);
    const flagEffect = [surge * 0.9 + flagShield.alpha * 0.85, 0, spinal.charge, 0];
    renderer.drawStaticOpaque(gpu.flagship, flagTrans.matrix, flagEffect, frame);

    // Draw full 380-voxel Hangar Bay physically nested inside the Flagship's port opening!
    if (mode === 'hangar' || t < 27.0) {
      renderer.drawStaticOpaque(gpu.hangar, flagTrans.matrix, [0, 0, 0, 0], frame);
    }

    // Draw 136x136x62 Command Bridge atop dorsal citadel when in Bridge mode
    let bridgeMat = null;
    if (mode === 'bridge') {
      const bo = v3Add(BRIDGE_WORLD_OFFSET, flagTrans.pos);
      bridgeMat = mat4Compose(bo, flagTrans.yaw, flagTrans.pitch, flagTrans.roll);
      renderer.drawStaticOpaque(gpu.bridge, bridgeMat, [0, 0, 0, 0], frame);
    }

    // 2. Flagship 16 Pulse Turrets (8 dorsal plinth-mounted + 8 hovering flank platforms!)
    const pulseInstances = [];
    for (let i = 0; i < FLAGSHIP_PULSE_MOUNTS.length; i++) {
      const pm = FLAGSHIP_PULSE_MOUNTS[i];
      const bobY = pm.floating ? Math.sin(t * 1.45 + i * 1.2) * 3.8 : 0;
      const bobX = pm.floating ? Math.cos(t * 1.05 + i * 1.7) * 2.2 : 0;
      const localPos = [pm.pos[0] + bobX, pm.pos[1] + bobY, pm.pos[2]];
      const worldPos = mat4TransformPoint(flagTrans.matrix, localPos);

      // Track smoothly toward Beta during combat, default forward (+Z) during cruise
      let aimDir = [0, 0, 1];
      let fireGlow = 0.0;
      if (t > 48.0 && t < 57.5) {
        const aimWeight = smoothstep(48.0, 49.4, t) * (1.0 - smoothstep(56.2, 57.5, t));
        const toBeta = v3Norm(v3Sub(betaCenter, worldPos));
        aimDir = v3Norm(v3Lerp([0, 0, 1], toBeta, aimWeight));
        // Flash glowing barrel slot whenever this turret fires a pulse bolt!
        for (let b = 0; b < PULSE_BOLTS.length; b++) {
          const bolt = PULSE_BOLTS[b];
          if (bolt.turretIdx === i) {
            const dt = t - bolt.fireT;
            if (dt >= -0.18 && dt <= 0.25) {
              fireGlow = Math.max(fireGlow, dt < 0 ? smoothstep(-0.18, 0, dt) : (1.0 - dt / 0.25));
            }
          }
        }
      }
      pulseInstances.push({
        matrix: mat4FromDir(worldPos, aimDir),
        effect: [flagShield.alpha * 0.6, 0, fireGlow * 1.35, i * 0.06],
      });
    }
    renderer.drawInstancedOpaque(gpu.pulseTurret, pulseInstances, frame);

    // 3. 20 Escort Frigates (近卫舰) + 80 Animated CIWS Turrets + Plumes + Shields
    const escortTransforms = [];
    const escortInstances = [];
    const ciwsInstances = [];
    for (let i = 0; i < FLEET_LAYOUT.escorts.length; i++) {
      const es = FLEET_LAYOUT.escorts[i];
      const tr = getShipTransform(es, t, false);
      escortTransforms.push(tr);
      const sh = getShieldState(t, es.shieldDelay);
      escortInstances.push({
        matrix: tr.matrix,
        effect: [surge * 0.9 + sh.alpha * 0.85, 0, 0, i * 0.05],
      });

      // 4 CIWS Turrets per Escort Frigate
      for (let m = 0; m < ESCORT_CIWS_MOUNTS.length; m++) {
        const mPos = mat4TransformPoint(tr.matrix, ESCORT_CIWS_MOUNTS[m].pos);
        let dir = [0, 0, 1];
        let glow = 0.0;
        if (es.heroCIWS && t > 53.5 && t < 61.0) {
          const w = smoothstep(53.5, 54.4, t) * (1.0 - smoothstep(59.8, 61.0, t));
          const toTarget = v3Norm(v3Sub(betaCenter, mPos));
          dir = v3Norm(v3Lerp([0, 0, 1], toTarget, w));
          if (t > 54.4 && t < 59.8) {
            glow = 0.55 + 0.45 * Math.sin(t * 42.0 + i * 2.1 + m * 1.3);
          }
        }
        ciwsInstances.push({
          matrix: mat4FromDir(mPos, dir),
          effect: [0, 0, glow, (i * 4 + m) * 0.02],
        });
      }

      // Escort Volumetric Thruster Plumes (lengthen & brighten dramatically on surge!)
      if (mode !== 'bridge') {
        const lenScale = 1.0 + surge * 1.35;
        const intScale = 0.92 + surge * 1.05;
        for (const th of ESCORT_THRUSTERS) {
          volCylinders.push({
            matrix: makePlumeMatrix(tr.matrix, th.pos, th.radius * (1.0 + surge * 0.18), th.length * lenScale),
            taper: 0.12,
            coreColor: [0.85, 0.98, 1.0],
            outerColor: [0.16, 0.72, 1.0],
            intensity: th.power * intScale,
            mode: 0.0,
          });
        }
      }

      // Escort Conformal Energy Shield
      if (sh.alpha > 0.004 && mode === 'exterior') {
        const expand = lerp(0.90, 1.0, sh.deploy);
        shieldDrawList.push({
          matrix: mat4Compose(tr.pos, tr.yaw, tr.pitch, tr.roll, 58 * expand, 38 * expand, 110 * expand),
          deploy: sh.deploy,
          alpha: sh.alpha,
          scaleRef: 1.0,
        });
      }
    }
    renderer.drawInstancedOpaque(gpu.escort, escortInstances, frame);
    renderer.drawInstancedOpaque(gpu.ciws, ciwsInstances, frame);

    // 4. 16 Vanguard Frigates (前卫舰) + Plumes + Shields
    const vanguardTransforms = [];
    const vanguardInstances = [];
    for (let i = 0; i < FLEET_LAYOUT.vanguards.length; i++) {
      const vg = FLEET_LAYOUT.vanguards[i];
      const tr = getShipTransform(vg, t, true);
      vanguardTransforms.push(tr);
      const sh = getShieldState(t, vg.shieldDelay);
      vanguardInstances.push({
        matrix: tr.matrix,
        effect: [surge * 0.9 + sh.alpha * 0.85, 0, vg.heroMissile && t > 54.8 && t < 58.2 ? 1.1 : 0, i * 0.07],
      });

      if (mode !== 'bridge') {
        const lenScale = 1.0 + surge * 1.45;
        const intScale = 0.95 + surge * 1.10;
        for (const th of VANGUARD_THRUSTERS) {
          volCylinders.push({
            matrix: makePlumeMatrix(tr.matrix, th.pos, th.radius * (1.0 + surge * 0.18), th.length * lenScale),
            taper: 0.10,
            coreColor: [0.88, 0.99, 1.0],
            outerColor: [0.18, 0.76, 1.0],
            intensity: th.power * intScale,
            mode: 0.0,
          });
        }
      }

      if (sh.alpha > 0.004 && mode === 'exterior') {
        const expand = lerp(0.90, 1.0, sh.deploy);
        shieldDrawList.push({
          matrix: mat4Compose(tr.pos, tr.yaw, tr.pitch, tr.roll, 74 * expand, 32 * expand, 124 * expand),
          deploy: sh.deploy,
          alpha: sh.alpha,
          scaleRef: 1.05,
        });
      }
    }
    renderer.drawInstancedOpaque(gpu.vanguard, vanguardInstances, frame);

    // Flagship Volumetric Thruster Plumes & Colossal Conformal Shield!
    if (mode === 'exterior') {
      const lenScale = 1.0 + surge * 1.45;
      const intScale = 1.05 + surge * 1.15;
      for (const th of FLAGSHIP_THRUSTERS) {
        volCylinders.push({
          matrix: makePlumeMatrix(flagTrans.matrix, th.pos, th.radius * (1.0 + surge * 0.16), th.length * lenScale),
          taper: 0.14,
          coreColor: [0.92, 0.99, 1.0],
          outerColor: [0.18, 0.74, 1.0],
          intensity: th.power * intScale,
          mode: 0.0,
        });
      }
      if (flagShield.alpha > 0.004) {
        const expand = lerp(0.92, 1.0, flagShield.deploy);
        shieldDrawList.push({
          matrix: mat4Compose(
            flagTrans.pos, flagTrans.yaw, flagTrans.pitch, flagTrans.roll,
            240 * expand, 152 * expand, 598 * expand
          ),
          deploy: flagShield.deploy,
          alpha: flagShield.alpha * 1.08,
          scaleRef: 2.35,
        });
      }
    }

    // 5. 22 Shuttles (7 Parked in Hangar Alcoves + 15 Active Flying/Launching/Skimming!)
    const activeShuttles = getActiveShuttles(t, flagTrans.matrix);
    const shuttleInstances = [];
    for (let i = 0; i < activeShuttles.length; i++) {
      const s = activeShuttles[i];
      shuttleInstances.push({
        matrix: s.matrix,
        effect: [s.thrusterPower, 0, 0, i * 0.04],
      });
      if (s.thrusterPower > 0.3 && mode !== 'bridge') {
        const pTail = mat4TransformPoint(s.matrix, [0, 0, -14]);
        const pBack = mat4TransformPoint(s.matrix, [0, 0, -34 - surge * 18]);
        addVfx.addSegment(pBack, pTail, 2.3, [0.15, 0.72, 1.0, 0.0], [0.75, 0.98, 1.0, 0.92], 1.0, cam.pos);
      }
    }
    renderer.drawInstancedOpaque(gpu.shuttle, shuttleInstances, frame);

    // 6. Asteroids (Cluster A with Pre-Cleaved Voxel Fracture + Fresh Incoming Cluster B!)
    const drawCluster = (isClusterB) => {
      const dz = isClusterB ? getClusterBDriftZ(t) : getClusterADriftZ(t);
      if (dz > 4200 || dz < -2650) return;

      // 3 Hero Pre-Cleaved Voxel Asteroids (Alpha, Beta, Gamma)
      const heroEntries = [
        ['alpha', gpu.heroAlpha],
        ['beta', gpu.heroBeta],
        ['gamma', gpu.heroGamma],
      ];
      for (const [key, model] of heroEntries) {
        const center = getHeroAsteroidCenter(key, t, isClusterB);
        if (center[2] < -1150) continue; // Already swept safely behind camera stern!
        const pieces = evaluateHeroAsteroidPieces(model, HERO_ASTEROIDS[key], center, t, isClusterB);
        for (let i = 0; i < pieces.length; i++) {
          const pc = pieces[i];
          renderer.drawStaticOpaque(pc.mesh, pc.matrix, [0, pc.heat, 0, i * 0.13], frame);
        }
      }

      // 10 Companion Ambient Rocks
      const largeInst = [];
      const smallInst = [];
      for (let i = 0; i < AMBIENT_ROCKS.length; i++) {
        const r = AMBIENT_ROCKS[i];
        const pz = r.basePos[2] + dz;
        if (pz < -1150) continue;
        const m = mat4Compose([r.basePos[0], r.basePos[1], pz], t * r.spin[0], t * r.spin[1], t * r.spin[2]);
        const entry = { matrix: m, effect: [0, 0, 0, i * 0.19] };
        if (r.large) largeInst.push(entry);
        else smallInst.push(entry);
      }
      renderer.drawInstancedOpaque(gpu.ambientLarge, largeInst, frame);
      renderer.drawInstancedOpaque(gpu.ambientSmall, smallInst, frame);
    };

    if (mode !== 'hangar' || t < 19.5) {
      drawCluster(false); // Primary Target Cluster A
      drawCluster(true);  // Seamless Incoming Cluster B during surge!
    }

    // 7. Solid Voxel Missiles (18 Vanguard Ordnance flying along curved Bezier paths!)
    const missileInstances = [];
    if (mode === 'exterior' && t > 55.2 && t < 65.5) {
      for (let i = 0; i < VANGUARD_MISSILES.length; i++) {
        const m = VANGUARD_MISSILES[i];
        if (t < m.launchT || t > m.hitT + 4.2) continue;
        const ev = evaluateMissile(m, t);

        if (t <= m.hitT) {
          const pNow = ev.samplePos(t);
          const dNow = ev.sampleDir(t);
          missileInstances.push({
            matrix: mat4FromDir(pNow, dNow),
            effect: [1.2, 0, 1.0, i * 0.09],
          });

          // Blazing rocket motor flare once ignited past ejection!
          if (t >= m.igniteT) {
            const noz = v3Sub(pNow, v3Scale(dNow, 7.5));
            addVfx.addBillboard(noz, 7.5, [1.0, 0.78, 0.34, 1.0], 0.0, camRight, camUp);
            addVfx.addBillboard(noz, 15.0, [1.0, 0.48, 0.14, 0.55], 0.0, camRight, camUp);
          }
        }

        // Curved Volumetric Missile Vapor & Plasma Trail (lingers & gently disperses 3.8s after hit!)
        if (t > m.igniteT) {
          const postHit = Math.max(0, t - m.hitT);
          const trailFade = clamp(1.0 - postHit / 3.8, 0, 1);
          if (trailFade > 0.01) {
            const headT = Math.min(t, m.hitT);
            const tailT = Math.max(m.igniteT, headT - 2.6);
            const segs = 16;
            const pts = [];
            const widths = [];
            const cols = [];
            const smokeCols = [];
            const smokeWidths = [];

            for (let s = 0; s <= segs; s++) {
              const frac = s / segs;
              const st = lerp(tailT, headT, frac);
              const age = t - st;
              // Gentle dispersing drift along older smoke segments
              const drift = Math.max(0, age - 0.4) * 3.5;
              const pt = ev.samplePos(st);
              pts.push([
                pt[0] + Math.sin(i * 3.1 + frac * 5.0) * drift,
                pt[1] + Math.cos(i * 2.3 + frac * 4.0) * drift,
                pt[2] - age * 12.0,
              ]);
              const hot = Math.pow(frac, 2.2) * (t <= m.hitT ? 1.0 : 0.25);
              widths.push(lerp(3.2, 1.6, frac) + postHit * 1.4);
              cols.push([
                lerp(1.0, 1.0, hot),
                lerp(0.45, 0.88, hot),
                lerp(0.14, 0.52, hot),
                Math.sin(frac * Math.PI) * 0.72 * trailFade,
              ]);
              smokeWidths.push(lerp(7.5, 2.4, frac) + postHit * 2.8);
              smokeCols.push([0.55, 0.48, 0.44, Math.sin(frac * Math.PI) * 0.24 * trailFade]);
            }
            alphaVfx.addRibbon(pts, smokeWidths, smokeCols, 1.0, cam.pos);
            addVfx.addRibbon(pts, widths, cols, 1.0, cam.pos);
          }
        }

        // Missile Impact Flash, Shock Ring, Backlit Dust & Sparks on Hero Asteroid Gamma!
        if (t >= m.hitT && t < m.hitT + 2.6) {
          const dt = t - m.hitT;
          const pHit = ev.pTarget;
          const flash = Math.exp(-dt * 4.2);
          if (flash > 0.02) {
            addVfx.addBillboard(pHit, 18 + dt * 26, [1.0, 0.76, 0.34, flash * 1.25], 0.0, camRight, camUp);
            addVfx.addBillboard(pHit, 9 + dt * 10, [1.0, 0.96, 0.86, flash * 1.4], 0.0, camRight, camUp);
          }
          // Expanding shock ring
          if (dt < 1.1) {
            const ringR = 8 + dt * 52;
            const ringA = (1.0 - dt / 1.1) * 0.85;
            addVfx.addBillboard(pHit, ringR, [1.0, 0.68, 0.28, ringA], 2.0, camRight, camUp);
          }
          // Soft receding dust puff (never obscures splitting voxel halves!)
          const dustA = smoothstep(0, 0.2, dt) * (1.0 - smoothstep(0.6, 2.5, dt)) * 0.26;
          if (dustA > 0.01) {
            alphaVfx.addBillboard(pHit, 14 + dt * 24, [0.46, 0.36, 0.30, dustA], 3.0, camRight, camUp);
          }
          // Flying impact sparks
          for (let sp = 0; sp < 5; sp++) {
            const sd = SPARK_SEEDS[(i * 7 + sp) % SPARK_SEEDS.length];
            const spPos = v3Add(pHit, v3Scale(sd.dir, sd.speed * dt));
            const spTail = v3Add(pHit, v3Scale(sd.dir, Math.max(0, sd.speed * (dt - 0.14))));
            const spA = Math.exp(-dt * 2.0);
            addVfx.addSegment(spTail, spPos, 1.1, [1.0, 0.45, 0.12, 0.0], [1.0, 0.88, 0.55, spA], 1.0, cam.pos);
          }
        }
      }
    }
    renderer.drawInstancedOpaque(gpu.missile, missileInstances, frame);

    // 8. Translucent 1.0-Unit Voxel Pass (Flagship emitter crystal lenses, Bridge holo screens, Hangar rear portal)
    renderer.beginTranslucentVoxels();
    renderer.drawStaticTranslucent(gpu.flagship, flagTrans.matrix, flagEffect, frame);
    if (mode === 'hangar' || t < 27.0) {
      renderer.drawStaticTranslucent(gpu.hangar, flagTrans.matrix, [0, 0, 0, 0], frame);
    }
    if (mode === 'bridge' && bridgeMat) {
      renderer.drawStaticTranslucent(gpu.bridge, bridgeMat, [0, 0, 0, 0], frame);
    }

    // 9. Bridge Live 3D Holographic Fleet Projection hovering above Central Command Hub!
    if (mode === 'bridge' && bridgeMat) {
      const hubCenter = mat4TransformPoint(bridgeMat, [0, 13, 6]);
      // Rotating tactical range rings
      addVfx.addOrientedQuad(hubCenter, [0, 1, 0], 15.5, [0.24, 0.90, 1.0, 0.55], 2.0);
      addVfx.addOrientedQuad(v3Add(hubCenter, [0, 3.2, 0]), [0, 1, 0], 10.5, [1.0, 0.68, 0.25, 0.48], 2.0);
      addVfx.addOrientedQuad(v3Add(hubCenter, [0, -3.2, 0]), [0, 1, 0], 12.8, [0.24, 0.90, 1.0, 0.35], 2.0);

      // Flagship bright central holographic marker & trajectory arrow
      addVfx.addSegment(
        v3Add(hubCenter, [0, 0, -4.5]),
        v3Add(hubCenter, [0, 0, 5.5]),
        1.1,
        [0.25, 0.88, 1.0, 0.85],
        [0.90, 0.99, 1.0, 1.0],
        1.0,
        cam.pos
      );

      // Live scaled fleet nodes + moving trajectory ribbons matching real fleet coordinates!
      const hScale = 0.011;
      for (let i = 0; i < escortTransforms.length; i++) {
        const p = escortTransforms[i].pos;
        const hp = v3Add(hubCenter, [p[0] * hScale, p[1] * hScale, p[2] * hScale]);
        addVfx.addBillboard(hp, 0.85, [0.30, 0.92, 1.0, 0.90], 0.0, camRight, camUp);
        addVfx.addSegment(v3Add(hp, [0, 0, -2.5]), hp, 0.22, [0.15, 0.72, 1.0, 0.0], [0.35, 0.92, 1.0, 0.55], 1.0, cam.pos);
      }
      for (let i = 0; i < vanguardTransforms.length; i++) {
        const p = vanguardTransforms[i].pos;
        const hp = v3Add(hubCenter, [p[0] * hScale, p[1] * hScale, p[2] * hScale]);
        addVfx.addBillboard(hp, 0.95, [1.0, 0.72, 0.28, 0.95], 0.0, camRight, camUp);
        addVfx.addSegment(v3Add(hp, [0, 0, -3.0]), hp, 0.24, [1.0, 0.55, 0.15, 0.0], [1.0, 0.78, 0.35, 0.65], 1.0, cam.pos);
      }
      // Target Asteroid Cluster holo-red/amber threat markers ahead in projection!
      for (const key of ['alpha', 'beta', 'gamma']) {
        const ap = getHeroAsteroidCenter(key, t, false);
        const hp = v3Add(hubCenter, [ap[0] * hScale, ap[1] * hScale, ap[2] * hScale]);
        addVfx.addBillboard(hp, 1.65, [1.0, 0.42, 0.18, 0.95], 2.0, camRight, camUp);
      }
    }

    // 10. Weapon #1: Flagship Spinal Beam Main Cannon Volumetric Core, Sheath & Impact!
    if (mode === 'exterior' && spinal.active) {
      // Condensing glowing plasma orb inside emitter maw
      if (spinal.muzzleOrb > 0.02) {
        const rOrb = 12 + spinal.muzzleOrb * 26;
        addVfx.addBillboard(muzzleW, rOrb, [0.40, 0.94, 1.0, spinal.muzzleOrb * 1.15], 0.0, camRight, camUp);
        addVfx.addBillboard(muzzleW, rOrb * 0.48, [0.96, 1.0, 1.0, spinal.muzzleOrb * 1.35], 0.0, camRight, camUp);
      }

      if (spinal.beamPower > 0.02 && spinal.endFrac > spinal.startFrac + 0.01) {
        const pStart = v3Lerp(muzzleW, alphaCenter, spinal.startFrac);
        const pEnd = v3Lerp(muzzleW, alphaCenter, spinal.endFrac);
        const beamDir = v3Norm(v3Sub(pEnd, pStart));
        const beamLen = v3Dist(pStart, pEnd);
        const radPulse = 1.0 + 0.12 * Math.sin(t * 36.0);

        // Inner white-hot core cylinder
        volCylinders.push({
          matrix: mat4FromDir(pStart, beamDir, [0, 1, 0], 0, 5.2 * radPulse * spinal.beamPower, 5.2 * radPulse * spinal.beamPower, beamLen),
          taper: 1.0,
          coreColor: [1.0, 1.0, 1.0],
          outerColor: [0.65, 0.97, 1.0],
          intensity: 1.85 * spinal.beamPower,
          mode: 1.0,
        });
        // Outer wide translucent electric-cyan helical corona sheath
        volCylinders.push({
          matrix: mat4FromDir(pStart, beamDir, [0, 1, 0], 0, 14.5 * radPulse * spinal.beamPower, 14.5 * radPulse * spinal.beamPower, beamLen),
          taper: 1.0,
          coreColor: [0.42, 0.94, 1.0],
          outerColor: [0.10, 0.56, 1.0],
          intensity: 0.92 * spinal.beamPower,
          mode: 1.0,
        });

        // 4 Concentric expanding muzzle shock rings pulsing along the beam throat!
        for (let r = 0; r < 4; r++) {
          const cyc = ((t * 2.8 + r * 0.25) % 1);
          const rPos = v3Add(muzzleW, v3Scale(beamDir, 10 + cyc * 95));
          const rRad = 14 + cyc * 34;
          const rA = (1.0 - cyc) * 0.85 * spinal.beamPower;
          addVfx.addOrientedQuad(rPos, beamDir, rRad, [0.42, 0.95, 1.0, rA], 2.0);
        }

        // Blazing Impact Corona + Molten Sparks on Hero Asteroid Alpha!
        if (spinal.endFrac > 0.92) {
          addVfx.addBillboard(alphaCenter, 58 * radPulse, [1.0, 0.65, 0.22, 1.1 * spinal.beamPower], 0.0, camRight, camUp);
          addVfx.addBillboard(alphaCenter, 32 * radPulse, [0.85, 0.98, 1.0, 1.35 * spinal.beamPower], 0.0, camRight, camUp);
          const ringCyc = (t * 2.2) % 1;
          addVfx.addBillboard(alphaCenter, 18 + ringCyc * 68, [0.48, 0.94, 1.0, (1.0 - ringCyc) * 0.85], 2.0, camRight, camUp);
          for (let sp = 0; sp < 14; sp++) {
            const sd = SPARK_SEEDS[sp];
            const cyc = ((t * 1.9 + sp * 0.17) % 1);
            const p0 = v3Add(alphaCenter, v3Scale(sd.dir, sd.speed * cyc * 0.9));
            const p1 = v3Add(alphaCenter, v3Scale(sd.dir, sd.speed * (cyc * 0.9 + 0.18)));
            addVfx.addSegment(p0, p1, 1.3, [1.0, 0.52, 0.15, 0.0], [1.0, 0.95, 0.72, (1.0 - cyc) * spinal.beamPower], 1.0, cam.pos);
          }
        }
      }
    }

    // 11. Weapon #2: Flagship 16 Pulse Turrets Grouped Staggered Energy Bolts!
    if (mode === 'exterior' && t > 49.4 && t < 57.5) {
      for (let i = 0; i < PULSE_BOLTS.length; i++) {
        const b = PULSE_BOLTS[i];
        if (t < b.fireT - 0.12 || t > b.hitT + 0.85) continue;

        const pm = FLAGSHIP_PULSE_MOUNTS[b.turretIdx];
        const startW = mat4TransformPoint(flagTrans.matrix, [pm.pos[0], pm.pos[1] + 6, pm.pos[2] + 18]);
        const tgtBase = getHeroAsteroidCenter(b.targetKey, b.hitT, false);
        const endW = v3Add(tgtBase, b.spreadOff);

        // Brief turret muzzle charge & flash
        if (t >= b.fireT - 0.12 && t <= b.fireT + 0.18) {
          const fl = 1.0 - Math.abs(t - b.fireT) / 0.18;
          addVfx.addBillboard(startW, 12 * fl + 4, [1.0, 0.78, 0.34, fl * 1.15], 0.0, camRight, camUp);
        }

        // Flying grouped energy bolt (hot core + thin aura + crisp short tail!)
        if (t >= b.fireT && t <= b.hitT) {
          const u = (t - b.fireT) / (b.hitT - b.fireT);
          const uTail = Math.max(0, u - 0.13);
          const pHead = v3Lerp(startW, endW, u);
          const pTail = v3Lerp(startW, endW, uTail);
          // Outer soft cyan-amber halo bolt
          addVfx.addSegment(pTail, pHead, 5.2, [0.22, 0.84, 1.0, 0.0], [1.0, 0.76, 0.30, 0.92], 1.0, cam.pos);
          // Crisp bright core bolt
          addVfx.addSegment(pTail, pHead, 2.2, [1.0, 0.78, 0.35, 0.15], [1.0, 0.99, 0.92, 1.4], 1.0, cam.pos);
        }

        // Jumping impact burst along Beta's stepped rock notches!
        if (t > b.hitT && t < b.hitT + 0.85) {
          const dt = t - b.hitT;
          const fl = Math.exp(-dt * 6.5);
          addVfx.addBillboard(endW, 14 + dt * 20, [1.0, 0.74, 0.28, fl * 1.2], 0.0, camRight, camUp);
          addVfx.addBillboard(endW, 10 + dt * 36, [0.42, 0.94, 1.0, (1.0 - dt / 0.85) * 0.65], 2.0, camRight, camUp);
        }
      }
    }

    // 12. Weapon #3: Escort CIWS Rapid-Fire Staccato Dart Streams!
    if (mode === 'exterior' && t > 54.3 && t < 61.5) {
      for (let i = 0; i < CIWS_ROUNDS.length; i++) {
        const r = CIWS_ROUNDS[i];
        if (t < r.fireT || t > r.hitT + 0.45) continue;
        const esTrans = escortTransforms[r.escortIdx];
        const mLocal = ESCORT_CIWS_MOUNTS[r.mountIdx].pos;
        const startW = mat4TransformPoint(esTrans.matrix, [mLocal[0] + r.barrel * 2.5, mLocal[1] + 4, mLocal[2] + 15]);
        const endW = v3Add(getHeroAsteroidCenter(r.targetKey, r.hitT, false), r.spreadOff);

        // Rapid alternating barrel muzzle flash
        if (t - r.fireT < 0.09) {
          addVfx.addBillboard(startW, 6.5, [1.0, 0.82, 0.42, 1.1], 0.0, camRight, camUp);
        }
        // Spaced staccato dart-line tracer streaking across space!
        if (t <= r.hitT) {
          const u = (t - r.fireT) / (r.hitT - r.fireT);
          const uTail = Math.max(0, u - 0.075);
          const pHead = v3Lerp(startW, endW, u);
          const pTail = v3Lerp(startW, endW, uTail);
          addVfx.addSegment(pTail, pHead, 1.45, [1.0, 0.56, 0.16, 0.0], [1.0, 0.94, 0.70, 1.25], 1.0, cam.pos);
        } else {
          // Crisp small chipping impact flash on tumbling rock chunks!
          const dt = t - r.hitT;
          const fl = Math.exp(-dt * 9.0);
          addVfx.addBillboard(endW, 7 + dt * 12, [1.0, 0.78, 0.38, fl * 0.95], 0.0, camRight, camUp);
        }
      }
    }

    // 13. Camera-Relative 3D Parallax Space Dust & Micro-Debris (accelerates visibly during surge!)
    if (mode === 'exterior') {
      // Smooth continuous cumulative travel integral along +Z (periodic over LOOP_DURATION!)
      const zTravel = t * 52.0 + (t > 69.0 ? Math.pow(t - 69.0, 2.0) * 28.0 : 0) + (t < 5.2 ? (5.2 - t) * -35.0 : 0);
      const streakLen = 2.5 + surge * 26.0;
      const boxX = 900, boxY = 600, boxZ = 1100;

      for (let i = 0; i < DUST_FIELD.length; i++) {
        const d = DUST_FIELD[i];
        const px = cam.pos[0] + ((((d.x - cam.pos[0]) % boxX) + boxX * 1.5) % boxX - boxX * 0.5);
        const py = cam.pos[1] + ((((d.y - cam.pos[1]) % boxY) + boxY * 1.5) % boxY - boxY * 0.5);
        const pz = cam.pos[2] + ((((d.z - zTravel - cam.pos[2]) % boxZ) + boxZ * 1.5) % boxZ - boxZ * 0.5);

        const dist = v3Dist([px, py, pz], cam.pos);
        if (dist < 18 || dist > 540) continue;
        const fade = smoothstep(18, 55, dist) * (1.0 - smoothstep(320, 540, dist));
        const col = d.warm
          ? [1.0, 0.80, 0.52, d.bright * fade * 0.58]
          : [0.58, 0.86, 1.0, d.bright * fade * 0.62];

        if (surge > 0.08) {
          // Velocity-streaked dust trails conveying blazing forward fleet acceleration!
          addVfx.addSegment([px, py, pz - streakLen], [px, py, pz + streakLen * 0.3], d.size * 0.6, [col[0], col[1], col[2], 0.0], col, 1.0, cam.pos);
        } else {
          addVfx.addBillboard([px, py, pz], d.size, col, 0.0, camRight, camUp);
        }
      }
    }

    // 14. Flush Volumetric Plumes & Spinal Beam, Conformal Shields, and Dynamic VFX, then HDR Bloom + ACES!
    renderer.drawVolumetricCylinders(volCylinders, frame);
    renderer.drawShields(shieldDrawList, frame);
    renderer.flushVfx(frame);
    renderer.endSceneAndComposite(exposure, bloomStrength);
  }

  // ==========================================================================
  // 4. REAL-TIME AUTOPLAY LOOP & FIXED DETERMINISTIC `window.videoExport` API
  // ==========================================================================
  let exportMode = false;
  let activeRun = null;
  let activeFps = 60;
  let rafId = 0;
  let playStartMs = performance.now();
  let lastPlayedT = 0;

  function rafTick(nowMs) {
    if (exportMode) return;
    const elapsedSec = (nowMs - playStartMs) * 0.001;
    lastPlayedT = elapsedSec % LOOP_DURATION;
    renderAtTime(lastPlayedT);
    rafId = requestAnimationFrame(rafTick);
  }

  function startAutoplay(fromT = 0) {
    exportMode = false;
    playStartMs = performance.now() - fromT * 1000;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(rafTick);
  }

  window.videoExport = {
    runs: EXPORT_RUNS.map((r) => r.id),

    async begin(runId, options = {}) {
      exportMode = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      syncCanvasSize();
      const fps = Number(options?.fps) > 0 ? Number(options.fps) : 60;
      activeFps = fps;
      activeRun = EXPORT_RUNS.find((r) => r.id === runId) || EXPORT_RUNS[0];
      const frames = Math.max(1, Math.round((activeRun.end - activeRun.start) * fps));
      // Rebuild global initial state for this chunk cleanly at start timestamp
      renderAtTime(activeRun.start);
      renderer.gl.finish();
      return { frames };
    },

    async frame(i) {
      if (!activeRun) {
        activeRun = EXPORT_RUNS[0];
      }
      syncCanvasSize();
      const t = activeRun.start + i / activeFps;
      renderAtTime(t);
      renderer.gl.finish();
    },

    end() {
      const resumeT = activeRun ? activeRun.end % LOOP_DURATION : lastPlayedT;
      activeRun = null;
      startAutoplay(resumeT);
    },
  };

  // Start immediately on page load!
  startAutoplay(0);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}
