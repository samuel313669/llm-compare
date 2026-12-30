import * as THREE from 'three';
import {
  DIORAMA,
  PALETTE,
  createRng,
  clamp,
  lerp,
  smoothstep,
  evalRainIntensity,
  evalWaveHeight,
} from '../config.js';
import { createAnimeMaterial, addHullOutline } from '../materials/animeMaterial.js';

/**
 * Builds an articulated miniature anime seagull with flapping/folding wings.
 */
function createSeagull() {
  const g = new THREE.Group();
  const whiteMat = createAnimeMaterial({ color: 0xfafdfc, wetness: 0.25, rimStrength: 0.35 });
  const wingGreyMat = createAnimeMaterial({ color: 0xbdcdd4, wetness: 0.25, rimStrength: 0.25 });
  const tipBlackMat = createAnimeMaterial({ color: 0x2c3c45 });
  const beakMat = createAnimeMaterial({ color: 0xf2b93e });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d2d36 });

  // Streamlined plump body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), whiteMat);
  body.scale.set(1.55, 0.92, 0.88);
  body.castShadow = true;
  addHullOutline(body, 0.008);
  g.add(body);

  // Head + crisp anime eyes + yellow beak
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 9, 7), whiteMat);
  head.position.set(0.14, 0.085, 0);
  addHullOutline(head, 0.007);
  g.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 6), beakMat);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.22, 0.075, 0);
  g.add(beak);

  for (const ez of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), eyeMat);
    eye.position.set(0.175, 0.098, ez);
    g.add(eye);
  }

  // Fan tail
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.11), whiteMat);
  tail.position.set(-0.19, 0.02, 0);
  tail.rotation.z = 0.15;
  g.add(tail);

  // Slender yellow legs (hidden/tucked during flight)
  const legs = new THREE.Group();
  for (const lz of [-0.032, 0.032]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.12, 5), beakMat);
    leg.position.set(0.01, -0.11, lz);
    legs.add(leg);
  }
  g.add(legs);

  // Articulated Left & Right Wings (can extend & flap OR fold cleanly along body when perched!)
  const makeWing = (sideSign) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.02, 0.03, sideSign * 0.08);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.28), wingGreyMat);
    inner.position.set(-0.01, 0, sideSign * 0.13);
    inner.castShadow = true;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.24), tipBlackMat);
    outer.position.set(-0.03, 0, sideSign * 0.36);
    outer.rotation.y = -sideSign * 0.18;
    pivot.add(inner, outer);
    g.add(pivot);
    return pivot;
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);

  function setPosture(flyingAmount, flapPhase) {
    // flyingAmount: 0 = sleek folded perched posture, 1 = soaring/flapping outstretched wings
    const flap = Math.sin(flapPhase) * 0.56 * flyingAmount;
    const tuck = 1.0 - flyingAmount;
    // When perched: fold wings backward & gently down along flanks with tucked span!
    leftWing.rotation.set(flap + tuck * 0.24, -tuck * 1.28, -tuck * 0.22);
    rightWing.rotation.set(-flap - tuck * 0.24, tuck * 1.28, -tuck * 0.22);
    const spanScale = lerp(0.56, 1.0, flyingAmount);
    leftWing.scale.set(1, 1, spanScale);
    rightWing.scale.set(1, 1, spanScale);
    legs.scale.y = lerp(1.0, 0.15, flyingAmount);
  }

  return { group: g, setPosture };
}

/**
 * Builds an articulated charming Japanese calico/tuxedo harbor cat (港猫)
 * with head look-up, twitching ears, curling tail, and 4 walking legs!
 */
function createHarborCat() {
  const root = new THREE.Group();
  const whiteMat = createAnimeMaterial({ color: 0xf7f4ec, wetness: 0.14, rimStrength: 0.28 });
  const gingerMat = createAnimeMaterial({ color: 0xd9874c, wetness: 0.14, rimStrength: 0.26 });
  const darkSpotMat = createAnimeMaterial({ color: 0x3b444c, wetness: 0.14 });
  const earPinkMat = createAnimeMaterial({ color: 0xe6a5a0 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x223638 });
  const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.21;
  root.add(bodyPivot);

  // Soft anime cat body with calico patches
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 9), whiteMat);
  torso.scale.set(1.48, 0.92, 0.88);
  torso.castShadow = true;
  addHullOutline(torso, 0.009);
  bodyPivot.add(torso);

  const patch1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 9, 7), gingerMat);
  patch1.position.set(0.02, 0.055, 0.045);
  patch1.scale.set(1.25, 0.72, 0.8);
  const patch2 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 9, 7), darkSpotMat);
  patch2.position.set(-0.09, 0.045, -0.045);
  patch2.scale.set(1.15, 0.7, 0.82);
  bodyPivot.add(patch1, patch2);

  // Articulated Head Pivot (lifts and turns smoothly to gaze right at the camera!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0.20, 0.09, 0);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 9), whiteMat);
  head.scale.set(1.04, 0.94, 1.02);
  head.castShadow = true;
  addHullOutline(head, 0.008);
  headPivot.add(head);

  // Calico ear-cap patch
  const headPatch = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), gingerMat);
  headPatch.position.set(-0.02, 0.045, 0.042);
  headPivot.add(headPatch);

  // Pointed twitching ears
  const earGeom = new THREE.ConeGeometry(0.042, 0.095, 5);
  const earL = new THREE.Mesh(earGeom, darkSpotMat);
  earL.position.set(0.01, 0.115, -0.068);
  earL.rotation.set(-0.22, 0, -0.15);
  const earR = new THREE.Mesh(earGeom, gingerMat);
  earR.position.set(0.01, 0.115, 0.068);
  earR.rotation.set(0.22, 0, -0.15);
  headPivot.add(earL, earR);

  // Expressive anime eyes with bright white catchlights & cute pink nose!
  for (const ez of [-0.052, 0.052]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 7, 6), eyeMat);
    eye.position.set(0.098, 0.014, ez);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.006, 5, 4), eyeGlintMat);
    glint.position.set(0.112, 0.022, ez * 0.96);
    headPivot.add(eye, glint);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), earPinkMat);
  nose.position.set(0.118, -0.018, 0);
  headPivot.add(nose);

  // Curling articulated tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.19, 0.05, 0);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.12, 0.06, 0.02),
    new THREE.Vector3(-0.18, 0.19, 0.0),
    new THREE.Vector3(-0.14, 0.28, -0.03),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.024, 6, false), darkSpotMat);
  addHullOutline(tailMesh, 0.006);
  tailPivot.add(tailMesh);
  bodyPivot.add(tailPivot);

  // 4 articulated walking legs
  const legs = [];
  const legPositions = [
    [0.12, -0.06, -0.065],
    [0.12, -0.06, 0.065],
    [-0.12, -0.06, -0.065],
    [-0.12, -0.06, 0.065],
  ];
  const legGeom = new THREE.CylinderGeometry(0.026, 0.022, 0.17, 7);
  legGeom.translate(0, -0.085, 0);
  for (const [lx, ly, lz] of legPositions) {
    const lp = new THREE.Group();
    lp.position.set(lx, ly, lz);
    const lMesh = new THREE.Mesh(legGeom, whiteMat);
    lMesh.castShadow = true;
    lp.add(lMesh);
    bodyPivot.add(lp);
    legs.push(lp);
  }

  return { root, bodyPivot, headPivot, tailPivot, earL, earR, legs };
}

/**
 * Builds one small underwater silver-teal harbor fish with articulated wagging tail.
 */
function createSmallFish(colorHex) {
  const g = new THREE.Group();
  const mat = createAnimeMaterial({
    color: colorHex,
    wetness: 0.35,
    rimStrength: 0.38,
    submergeTint: 0.55,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), mat);
  body.scale.set(2.2, 0.85, 0.52);
  g.add(body);

  const tailPivot = new THREE.Group();
  tailPivot.position.x = -0.12;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 4), mat);
  tail.rotation.z = -Math.PI / 2;
  tail.scale.set(1.0, 1.0, 0.25);
  tail.position.x = -0.04;
  tailPivot.add(tail);
  g.add(tailPivot);

  return { group: g, tailPivot };
}

/**
 * Builds ALL harbor wildlife (seagulls, sheltering/strolling harbor cat, underwater fish school)
 * with 100% deterministic time-stepping + live camera-proximity reactions!
 */
export function buildHarborWildlife(scene, bollardGullSpot) {
  const rng = createRng(73500);
  const root = new THREE.Group();
  root.name = 'harbor_wildlife';
  scene.add(root);

  const QY = DIORAMA.QUAY_Y;

  // =========================================================================
  // 1. SEAGULLS (3 Perchable/Reactive Gulls + 5 Circling/Skimming Harbor Gulls)
  // =========================================================================
  const perchedConfigs = [
    {
      // Gull 0: Hero perched gull on South Quay matte-black bollard (Tour Shot 3 star!)
      perchPos: bollardGullSpot.clone(),
      perchYaw: -2.15,
      onWater: false,
      escapeDir: new THREE.Vector3(5.5, 4.2, -5.8),
      triggerDist: 4.9,
    },
    {
      // Gull 1: Perched on Boat 2's cabin roof rail
      perchPos: new THREE.Vector3(-1.45, 1.50, 3.05),
      perchYaw: 0.45,
      onWater: false,
      escapeDir: new THREE.Vector3(4.8, 3.8, -3.5),
      triggerDist: 4.6,
    },
    {
      // Gull 2: Floating serenely on harbor basin water near breakwater
      perchPos: new THREE.Vector3(4.45, 0.08, -1.65),
      perchYaw: 1.2,
      onWater: true,
      escapeDir: new THREE.Vector3(5.2, 3.6, -4.4),
      triggerDist: 5.0,
    },
  ];

  const perchedGulls = perchedConfigs.map((cfg, idx) => {
    const bird = createSeagull();
    bird.group.position.copy(cfg.perchPos);
    bird.group.rotation.y = cfg.perchYaw;
    bird.setPosture(0, 0);
    root.add(bird.group);
    return {
      bird,
      cfg,
      idx,
      // Deterministic stateful reaction timer: <0 means perched, >=0 means startled flight elapsed time
      flightTime: -1,
    };
  });

  // 5 Free-flying circling & water-skimming harbor seagulls
  const soaringSpecs = [
    { cx: 2.2, cz: -1.8, rx: 7.4, rz: 6.2, alt: 6.6, speed: 0.28, phase: 0.2, skim: false },
    { cx: 3.6, cz: -2.6, rx: 8.6, rz: 7.2, alt: 7.8, speed: 0.23, phase: 2.1, skim: false },
    { cx: 0.5, cz: 1.2, rx: 6.2, rz: 5.4, alt: 5.5, speed: -0.31, phase: 3.8, skim: false },
    { cx: 5.2, cz: -0.5, rx: 5.2, rz: 6.8, alt: 2.4, speed: 0.36, phase: 1.1, skim: true }, // Skims gracefully near water!
    { cx: 4.2, cz: -5.2, rx: 9.2, rz: 4.8, alt: 8.6, speed: -0.21, phase: 4.9, skim: false },
  ];
  const soaringGulls = soaringSpecs.map((sp) => {
    const bird = createSeagull();
    root.add(bird.group);
    return { bird, sp };
  });

  // =========================================================================
  // 2. HARBOR CAT (港猫) — Shelters under overturned wooden skiff, gazes at close camera,
  //    and strolls varied quay paths whenever rain eases!
  // =========================================================================
  const cat = createHarborCat();
  // Slipway concrete surface at X=-3.48 is Y=0.545; tucked dry right under the raised wooden skiff gunwale!
  const catHomePos = new THREE.Vector3(-3.48, 0.56, -4.22);
  cat.root.position.copy(catHomePos);
  cat.root.rotation.y = 0.42; // Facing SE toward open slipway & harbor camera!
  root.add(cat.root);

  // 3 Distinct strolling routes along the quay (so each calm rain break explores a different corner!)
  const catRoutes = [
    // Route A: Up slipway -> stroll past Co-op Warehouse shutter -> peer at Waiting Room glass -> return
    new THREE.CatmullRomCurve3([
      catHomePos.clone(),
      new THREE.Vector3(-4.75, QY - 0.15, -4.25),
      new THREE.Vector3(-5.15, QY, -3.15),
      new THREE.Vector3(-4.55, QY, -0.55),
      new THREE.Vector3(-4.85, QY, 3.15),
      new THREE.Vector3(-4.35, QY, 1.45),
      new THREE.Vector3(-4.95, QY, -2.85),
      new THREE.Vector3(-4.75, QY - 0.15, -4.25),
      catHomePos.clone(),
    ]),
    // Route B: Up slipway -> waterfront bollards -> foreground instrument cases & umbrella -> return
    new THREE.CatmullRomCurve3([
      catHomePos.clone(),
      new THREE.Vector3(-4.75, QY - 0.15, -4.25),
      new THREE.Vector3(-3.35, QY, -3.15),
      new THREE.Vector3(-3.25, QY, 2.45),
      new THREE.Vector3(-1.85, QY, 6.25),
      new THREE.Vector3(1.85, QY, 6.75),
      new THREE.Vector3(-2.65, QY, 5.85),
      new THREE.Vector3(-3.45, QY, -2.75),
      new THREE.Vector3(-4.75, QY - 0.15, -4.25),
      catHomePos.clone(),
    ]),
    // Route C: Up slipway -> inspect drying fishing nets -> vending machine nook -> return
    new THREE.CatmullRomCurve3([
      catHomePos.clone(),
      new THREE.Vector3(-4.75, QY - 0.15, -4.25),
      new THREE.Vector3(-4.65, QY, -2.45),
      new THREE.Vector3(-4.95, QY, 1.85),
      new THREE.Vector3(-3.65, QY, 2.25),
      new THREE.Vector3(-3.65, QY, -1.65),
      new THREE.Vector3(-4.75, QY - 0.15, -4.25),
      catHomePos.clone(),
    ]),
  ];

  // =========================================================================
  // 3. UNDERWATER FISH SCHOOL (20 small silver-teal harbor fish near cutaway!)
  // =========================================================================
  const fishColors = [0x8cd5db, 0xa8e4e6, 0x6cb8c4, 0xd4f1f0];
  const fishes = [];
  for (let i = 0; i < 20; i++) {
    const f = createSmallFish(fishColors[i % fishColors.length]);
    const scale = 0.72 + rng() * 0.55;
    f.group.scale.setScalar(scale);
    root.add(f.group);
    const baseAngle = rng() * Math.PI * 2;
    const baseRad = 0.6 + rng() * 1.45;
    const baseDepth = -0.82 - rng() * 1.32;
    const scatterDir = new THREE.Vector3(Math.cos(baseAngle), (rng() - 0.5) * 0.35, Math.sin(baseAngle)).normalize();
    fishes.push({
      fish: f,
      baseAngle,
      baseRad,
      baseDepth,
      speed: 0.48 + rng() * 0.25,
      phase: rng() * Math.PI * 2,
      scatterDir,
    });
  }

  // =========================================================================
  // DETERMINISTIC FIXED-STEP REACTIVE STATE (guarantees 3fps === 60fps!)
  // =========================================================================
  let simCursor = 0;
  let fishScatter = 0;     // 0 = calm school, 1 = startled burst outward
  let fishCooldown = 0;
  let catHeadLook = 0;     // 0 = relaxed look ahead, 1 = gazing intently at close camera
  let catStrollProgress = 0;
  let catStrolling = false;
  let catRouteIdx = 0;

  function resetState() {
    simCursor = 0;
    fishScatter = 0;
    fishCooldown = 0;
    catHeadLook = 0;
    catStrollProgress = 0;
    catStrolling = false;
    catRouteIdx = 0;
    for (const pg of perchedGulls) {
      pg.flightTime = -1;
    }
  }

  const tmpCamPos = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const fishSchoolCenter = new THREE.Vector3(9.4, -1.45, 7.6);

  function stepReactive(dt, t, camPos) {
    // A) Perched seagulls startle into flight when camera approaches close!
    for (const pg of perchedGulls) {
      if (pg.flightTime < 0) {
        const d = camPos.distanceTo(pg.cfg.perchPos);
        if (d < pg.cfg.triggerDist) {
          pg.flightTime = 0;
        }
      } else {
        pg.flightTime += dt;
        // Return & re-perch smoothly after a 14-second graceful harbor loop
        if (pg.flightTime >= 14.0) {
          pg.flightTime = -1;
        }
      }
    }

    // B) Harbor cat: strolls out when rain eases (after t > 30s so Shot 5 always finds cat tucked under skiff!),
    //    runs back briskly before rain thickens; gazes up at close camera!
    const rain = evalRainIntensity(t);
    if (!catStrolling) {
      // Leave shelter only when rain is genuinely light & not during Shot 5 window
      if (t > 29.0 && rain < 0.36) {
        catStrolling = true;
        catStrollProgress = 0;
      }
    } else {
      // Hurry back under skiff if rain starts getting heavier!
      const walkSpeed = rain > 0.44 ? 0.085 : 0.036;
      catStrollProgress += dt * walkSpeed;
      if (catStrollProgress >= 1.0) {
        catStrolling = false;
        catStrollProgress = 0;
        catRouteIdx = (catRouteIdx + 1) % catRoutes.length;
      }
    }

    const catDist = camPos.distanceTo(cat.root.position);
    const wantLook = catDist < 6.4 ? 1.0 : 0.0;
    catHeadLook += (wantLook - catHeadLook) * Math.min(1, dt * 4.5);

    // C) Underwater fish school scatters smoothly when camera zooms close to the cutaway, then regroups!
    const fishDist = camPos.distanceTo(fishSchoolCenter);
    if (fishCooldown > 0) fishCooldown = Math.max(0, fishCooldown - dt);
    if (fishDist < 7.2 && fishScatter < 0.25 && fishCooldown <= 0) {
      fishScatter = 1.0;
      fishCooldown = 7.5;
    } else {
      // Calmly regroup over ~3.2 seconds
      fishScatter = Math.max(0, fishScatter - dt * 0.34);
    }
  }

  /**
   * Updates all wildlife deterministically at exact simulation time `t` and camera position `camPos`.
   */
  function update(t, camera) {
    camera.getWorldPosition(tmpCamPos);

    // Advance reactive state cleanly in deterministic fixed steps (handles rewind or frame jump!)
    if (t < simCursor - 1e-4) {
      resetState();
    }
    const maxStep = 1 / 60;
    let remaining = Math.min(t - simCursor, 12.0); // clamp extreme single jumps cleanly
    if (t - simCursor > 12.0) {
      simCursor = t;
      remaining = 0;
    }
    while (remaining > 1e-5) {
      const h = Math.min(maxStep, remaining);
      simCursor += h;
      stepReactive(h, simCursor, tmpCamPos);
      remaining -= h;
    }

    // 1. Update Perched / Reactive Seagulls
    for (const pg of perchedGulls) {
      const { bird, cfg, idx, flightTime } = pg;
      if (flightTime < 0) {
        const yOff = cfg.onWater ? evalWaveHeight(cfg.perchPos.x, cfg.perchPos.z, t) : 0;
        bird.group.position.set(cfg.perchPos.x, cfg.perchPos.y + yOff, cfg.perchPos.z);
        // Subtle calm head/body shift while perched
        bird.group.rotation.set(0, cfg.perchYaw + Math.sin(t * 0.8 + idx * 2.1) * 0.14, 0);
        bird.setPosture(0, 0);
      } else {
        // Smooth 14s startled launch -> soaring arc -> graceful landing back on perch!
        const u = flightTime / 14.0;
        const flyEnv = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.90, 1.0, u));
        // Elliptical soaring takeoff loop arcing out over the harbor & returning cleanly
        const theta = u * Math.PI * 2;
        const lift = Math.sin(u * Math.PI) * cfg.escapeDir.y + Math.sin(u * Math.PI * 3) * 0.35;
        const px = cfg.perchPos.x + (1 - Math.cos(theta)) * cfg.escapeDir.x * 0.55 + Math.sin(theta) * 2.4;
        const pz = cfg.perchPos.z + (1 - Math.cos(theta)) * cfg.escapeDir.z * 0.55 - Math.sin(theta) * 1.8;
        const py = cfg.perchPos.y + Math.max(0, lift);

        // Compute tangent for natural heading & banking
        const dTheta = 0.02;
        const u2 = Math.min(1, u + 0.005);
        const th2 = u2 * Math.PI * 2;
        const nx = cfg.perchPos.x + (1 - Math.cos(th2)) * cfg.escapeDir.x * 0.55 + Math.sin(th2) * 2.4;
        const nz = cfg.perchPos.z + (1 - Math.cos(th2)) * cfg.escapeDir.z * 0.55 - Math.sin(th2) * 1.8;
        const ny = cfg.perchPos.y + Math.max(0, Math.sin(u2 * Math.PI) * cfg.escapeDir.y);

        bird.group.position.set(px, py, pz);
        bird.group.rotation.y = Math.atan2(-(nz - pz), nx - px);
        bird.group.rotation.z = clamp((ny - py) * 1.8, -0.35, 0.42);
        bird.group.rotation.x = 0.22 * flyEnv; // graceful bank into turn
        // Vigorous rapid wingbeats right at takeoff, then calm gliding flaps!
        const flapSpeed = u < 0.24 ? 17.5 : 8.5;
        bird.setPosture(flyEnv, flightTime * flapSpeed);
      }
    }

    // 2. Update 5 Free-Flying Circling & Skimming Seagulls
    for (let i = 0; i < soaringGulls.length; i++) {
      const { bird, sp } = soaringGulls[i];
      const ang = t * sp.speed + sp.phase;
      const x = sp.cx + Math.cos(ang) * sp.rx;
      const z = sp.cz + Math.sin(ang) * sp.rz;
      const skimDip = sp.skim ? -Math.pow(Math.max(0, Math.sin(ang * 0.5)), 2) * 1.75 : 0;
      const y = sp.alt + Math.sin(ang * 2.0 + i) * 0.55 + skimDip;
      const dx = -Math.sin(ang) * sp.rx * sp.speed;
      const dz = Math.cos(ang) * sp.rz * sp.speed;
      bird.group.position.set(x, y, z);
      bird.group.rotation.y = Math.atan2(-dz, dx);
      bird.group.rotation.x = Math.sign(sp.speed) * 0.18;
      // Alternating calm flaps & serene outstretched gliding!
      const glideGate = 0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.7);
      const flapPhase = glideGate > 0.48 ? t * 9.5 + i : 0.2;
      bird.setPosture(1.0, flapPhase);
    }

    // 3. Update Harbor Cat (curled under overturned skiff OR strolling varied quay routes + looking up at camera!)
    if (!catStrolling) {
      cat.root.position.copy(catHomePos);
      cat.root.rotation.y = 0.58;
      // Cozy crouched sheltering posture under the wooden skiff
      cat.bodyPivot.position.y = 0.14;
      for (const lg of cat.legs) lg.rotation.z = 0.55;
      cat.tailPivot.rotation.y = Math.sin(t * 1.65) * 0.24;
    } else {
      const route = catRoutes[catRouteIdx];
      route.getPointAt(clamp(catStrollProgress, 0, 1), tmpPos);
      route.getTangentAt(clamp(catStrollProgress, 0, 1), tmpTan);
      cat.root.position.copy(tmpPos);
      cat.root.rotation.y = Math.atan2(-tmpTan.z, tmpTan.x);
      cat.bodyPivot.position.y = 0.21 + Math.abs(Math.sin(t * 6.5)) * 0.015;
      const walkCycle = t * 7.2;
      cat.legs[0].rotation.z = Math.sin(walkCycle) * 0.42;
      cat.legs[1].rotation.z = -Math.sin(walkCycle) * 0.42;
      cat.legs[2].rotation.z = -Math.sin(walkCycle) * 0.42;
      cat.legs[3].rotation.z = Math.sin(walkCycle) * 0.42;
      cat.tailPivot.rotation.y = Math.sin(t * 3.1) * 0.35;
    }

    // Smooth camera-gaze head tilt & curious ear perk when viewer pushes in close!
    if (catHeadLook > 0.01) {
      tmpTarget.copy(tmpCamPos).sub(cat.root.position);
      const desiredYaw = Math.atan2(-tmpTarget.z, tmpTarget.x) - cat.root.rotation.y;
      let normYaw = ((desiredYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (normYaw < -Math.PI) normYaw += Math.PI * 2;
      const horiz = Math.hypot(tmpTarget.x, tmpTarget.z);
      const desiredPitch = clamp(Math.atan2(tmpTarget.y - 0.22, horiz), -0.2, 0.58);
      cat.headPivot.rotation.y = clamp(normYaw, -1.1, 1.1) * catHeadLook;
      cat.headPivot.rotation.z = desiredPitch * catHeadLook;
    } else {
      cat.headPivot.rotation.y = Math.sin(t * 0.7) * 0.12;
      cat.headPivot.rotation.z = 0.05;
    }
    // Cute occasional ear twitch
    const twitch = Math.pow(Math.max(0, Math.sin(t * 2.4)), 14) * 0.25;
    cat.earL.rotation.z = -0.15 - twitch;
    cat.earR.rotation.z = -0.15 + catHeadLook * 0.12;

    // 4. Update Underwater Fish School (circling smoothly + camera-proximity scatter & regroup!)
    const schoolDriftX = fishSchoolCenter.x + Math.sin(t * 0.32) * 0.85;
    const schoolDriftZ = fishSchoolCenter.z + Math.cos(t * 0.27) * 1.15;
    const scatterEase = smoothstep(0, 1, fishScatter);

    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      const ang = t * f.speed + f.baseAngle;
      const r = f.baseRad + scatterEase * 1.85;
      const fx = clamp(schoolDriftX + Math.cos(ang) * r + f.scatterDir.x * scatterEase * 0.9, 6.85, 11.45);
      const fz = clamp(schoolDriftZ + Math.sin(ang) * r + f.scatterDir.z * scatterEase * 0.9, 2.5, 11.45);
      const fy = clamp(f.baseDepth + Math.sin(t * 1.1 + f.phase) * 0.14 + f.scatterDir.y * scatterEase * 0.3, -2.35, -0.35);

      const dx = -Math.sin(ang) * r * f.speed + f.scatterDir.x * scatterEase * 1.4;
      const dz = Math.cos(ang) * r * f.speed + f.scatterDir.z * scatterEase * 1.4;
      f.fish.group.position.set(fx, fy, fz);
      f.fish.group.rotation.y = Math.atan2(-dz, dx);
      // Faster tail swish during startled burst!
      const swishFreq = 9.5 + scatterEase * 14.0;
      f.fish.tailPivot.rotation.y = Math.sin(t * swishFreq + f.phase) * (0.28 + scatterEase * 0.24);
    }
  }

  return {
    root,
    perchedGulls,
    cat,
    resetState,
    update,
  };
}
