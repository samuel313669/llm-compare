import * as THREE from '../vendor/three.module.min.js';
import {
  clamp,
  lerp,
  smoothstep,
  evaluateWaterHeight,
  createRng,
} from '../utils/math.js';
import { createToonMaterial, globalUniforms } from '../materials/toonMaterials.js';
import { waterUniforms } from '../shaders/waterShader.js';

/**
 * Builds an articulated 3D anime seagull with body, head, beak, tail, and foldable/flappable L/R wings.
 */
function createSeagullActor(matWhite, matGreyTip, matBeak) {
  const root = new THREE.Group();

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), matWhite);
  body.scale.set(1.75, 0.85, 0.82);
  body.castShadow = true;
  root.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 7), matWhite);
  head.position.set(0.18, 0.07, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 6), matBeak);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.26, 0.06, 0);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.10), matGreyTip);
  tail.position.set(-0.21, 0.02, 0);
  root.add(head, beak, tail);

  const createWing = (sign) => {
    const innerPivot = new THREE.Group();
    innerPivot.position.set(0.02, 0.05, sign * 0.06);

    const innerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.018, 0.28), matWhite);
    innerMesh.position.set(-0.01, 0, sign * 0.14);
    innerMesh.castShadow = true;
    innerPivot.add(innerMesh);

    const outerPivot = new THREE.Group();
    outerPivot.position.set(-0.01, 0, sign * 0.27);
    const outerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.28), matGreyTip);
    outerMesh.position.set(-0.03, 0, sign * 0.14);
    outerMesh.castShadow = true;
    outerPivot.add(outerMesh);
    innerPivot.add(outerPivot);

    root.add(innerPivot);
    return { innerPivot, outerPivot, sign };
  };

  const wingL = createWing(-1);
  const wingR = createWing(1);
  return { root, wingL, wingR, head };
}

/**
 * Builds an articulated calico/ginger-white harbor cat (港猫) with headPivot for looking at camera,
 * 4 walking legs, and swaying tail.
 */
function createHarborCatActor() {
  const root = new THREE.Group();
  const matWhite = createToonMaterial({ color: 0xf6f5ee, warmRim: 0.22 });
  const matGinger = createToonMaterial({ color: 0xde8345, warmRim: 0.22 });
  const matDarkSpot = createToonMaterial({ color: 0x3b4247, warmRim: 0.12 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.17, 0.16), matWhite);
  torso.position.set(0, 0.19, 0);
  torso.castShadow = true;
  root.add(torso);

  // Calico ginger & charcoal back patches
  const patch1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.165), matGinger);
  patch1.position.set(0.05, 0.255, 0);
  const patch2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.165), matDarkSpot);
  patch2.position.set(-0.10, 0.255, 0.005);
  root.add(patch1, patch2);

  // Articulated head pivot so cat can lift & turn its head toward the camera!
  const headPivot = new THREE.Group();
  headPivot.position.set(0.19, 0.27, 0);
  const headBox = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), matWhite);
  headBox.scale.set(1.05, 0.95, 1.0);
  headBox.castShadow = true;
  headPivot.add(headBox);

  const earGeom = new THREE.ConeGeometry(0.036, 0.075, 5);
  const earL = new THREE.Mesh(earGeom, matGinger);
  earL.position.set(0.01, 0.095, -0.055);
  earL.rotation.x = -0.2;
  const earR = new THREE.Mesh(earGeom, matDarkSpot);
  earR.position.set(0.01, 0.095, 0.055);
  earR.rotation.x = 0.2;
  headPivot.add(earL, earR);

  // Expressive anime cat eyes & pink nose
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x263830 });
  for (const ez of [-0.038, 0.038]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), eyeMat);
    eye.position.set(0.084, 0.015, ez);
    headPivot.add(eye);
  }
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 5, 5),
    new THREE.MeshBasicMaterial({ color: 0xe38b84 })
  );
  nose.position.set(0.096, -0.008, 0);
  headPivot.add(nose);
  root.add(headPivot);

  // 4 walking legs
  const legs = [];
  const legGeom = new THREE.CylinderGeometry(0.024, 0.020, 0.14, 6);
  legGeom.translate(0, -0.07, 0);
  for (const [lx, lz, mat] of [
    [0.12, -0.05, matWhite],
    [0.12, 0.05, matGinger],
    [-0.12, -0.05, matWhite],
    [-0.12, 0.05, matWhite],
  ]) {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.14, lz);
    const lm = new THREE.Mesh(legGeom, mat);
    lp.add(lm);
    root.add(lp);
    legs.push(lp);
  }

  // Articulated tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.18, 0.24, 0);
  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.24, 6), matGinger);
  tailMesh.position.set(-0.08, 0.09, 0);
  tailMesh.rotation.z = 0.72;
  tailPivot.add(tailMesh);
  root.add(tailPivot);

  return { root, headPivot, legs, tailPivot };
}

/**
 * Deterministic harbor world simulation & animation director.
 */
export class WorldDirector {
  constructor(scene, refs) {
    this.scene = scene;
    this.refs = refs;
    this.rng = createRng(9973);

    this.lastSimTime = 0;
    this._initializedReactive = false;

    this._buildSunshowerRain();
    this._buildDrippingAndRipples();
    this._buildSeagulls();
    this._buildHarborCat();
    this._buildFishSchools();
    this._buildBoatCruiseCurve();

    this.resetReactiveState();
  }

  // -------------------------------------------------------------------------
  // 1. Sunshower Warm-Golden Diagonal Rain Streaks (带暖金色微光的短线)
  // -------------------------------------------------------------------------
  _buildSunshowerRain() {
    const count = 520;
    const streakGeom = new THREE.CylinderGeometry(0.006, 0.006, 0.78, 4);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c4,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.rainInstanced = new THREE.InstancedMesh(streakGeom, streakMat, count);
    this.rainInstanced.frustumCulled = false;
    this.rainInstanced.renderOrder = 9;

    this.rainSeeds = [];
    for (let i = 0; i < count; i++) {
      this.rainSeeds.push({
        x0: lerp(-17.5, 17.5, this.rng()),
        z0: lerp(-17.5, 17.5, this.rng()),
        yOffset: this.rng() * 18.0,
        speed: 13.5 + this.rng() * 4.5,
        threshold: this.rng(), // Controls how many drops appear as rain intensity fluctuates
      });
    }
    this.scene.add(this.rainInstanced);
  }

  // -------------------------------------------------------------------------
  // 2. Dripping Water Droplets & Expanding Concentric Ripples (伞沿、灯罩、船舷滴水与同心涟漪)
  // -------------------------------------------------------------------------
  _buildDrippingAndRipples() {
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xfff4cf,
      transparent: true,
      opacity: 0.85,
    });
    const dropGeom = new THREE.SphereGeometry(0.024, 6, 6);
    dropGeom.scale(0.8, 1.45, 0.8);

    const rippleGeom = new THREE.RingGeometry(0.04, 0.075, 16);
    rippleGeom.rotateX(-Math.PI / 2);

    this.dripEmitters = [];
    const sources = [
      // Umbrella lower rim (high frequency so close-up always catches glinting drips!)
      { pos: this.refs.props.umbrellaDripPoint.clone(), groundY: 1.362, period: 1.65, phase: 0.2 },
      {
        pos: this.refs.props.umbrellaDripPoint.clone().add(new THREE.Vector3(0.18, 0.03, 0.08)),
        groundY: 1.362,
        period: 2.35,
        phase: 1.1,
      },
      // Foreground puddles
      { pos: new THREE.Vector3(0.9, 3.5, 9.5), groundY: 1.362, period: 2.1, phase: 0.5 },
      { pos: new THREE.Vector3(6.7, 3.5, 11.1), groundY: 1.362, period: 2.4, phase: 1.4 },
    ];
    // Lamp ring shades
    this.refs.props.lampDripPoints.forEach((lp, idx) => {
      sources.push({
        pos: lp.clone(),
        groundY: 1.362,
        period: 2.6 + idx * 0.35,
        phase: idx * 0.75,
      });
    });
    // Boat gunwale & awning drips onto harbor water
    sources.push(
      { pos: new THREE.Vector3(-1.3, 1.65, 0.8), groundY: 0.03, period: 2.2, phase: 0.4 },
      { pos: new THREE.Vector3(-1.0, 1.68, -2.9), groundY: 0.03, period: 2.5, phase: 1.6 }
    );

    for (const src of sources) {
      const dropMesh = new THREE.Mesh(dropGeom, dropMat);
      const ripMat = new THREE.MeshBasicMaterial({
        color: 0xf4fcfd,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const rippleMesh = new THREE.Mesh(rippleGeom, ripMat);
      rippleMesh.renderOrder = 6;
      this.scene.add(dropMesh, rippleMesh);
      this.dripEmitters.push({ ...src, dropMesh, rippleMesh, ripMat });
    }
  }

  // -------------------------------------------------------------------------
  // 3. Seagull Flock: 4 Soaring/Skimming Gulls + 3 Perching/Startle-Capable Gulls
  // -------------------------------------------------------------------------
  _buildSeagulls() {
    const matWhite = createToonMaterial({ color: 0xf7fbfb, warmRim: 0.25 });
    const matGrey = createToonMaterial({ color: 0x6f8791, warmRim: 0.16 });
    const matBeak = createToonMaterial({ color: 0xeba834, warmRim: 0.2 });

    this.soaringGulls = [];
    const soarConfigs = [
      { cx: 1.5, cz: 1.0, rx: 8.5, rz: 6.8, baseY: 6.4, speed: 0.36, phase: 0.0, skim: true },
      { cx: -1.0, cz: 4.5, rx: 7.2, rz: 7.8, baseY: 7.6, speed: -0.31, phase: 1.8, skim: false },
      { cx: 4.5, cz: -4.2, rx: 8.8, rz: 6.2, baseY: 5.9, speed: 0.41, phase: 3.4, skim: true },
      { cx: 0.5, cz: 7.2, rx: 6.4, rz: 5.6, baseY: 8.3, speed: 0.28, phase: 4.9, skim: false },
    ];
    for (const cfg of soarConfigs) {
      const actor = createSeagullActor(matWhite, matGrey, matBeak);
      this.scene.add(actor.root);
      this.soaringGulls.push({ actor, ...cfg });
    }

    // 3 Perching Gulls (Bollard, Boat #3 Cabin Roof Rail, Harbor Water Surface)
    this.perchedGulls = [
      {
        actor: createSeagullActor(matWhite, matGrey, matBeak),
        type: 'bollard',
        perchPos: this.refs.props.heroGullBollardPos.clone(),
        perchYaw: 0.85,
        flightAge: -1, // -1 means calmly perched
      },
      {
        actor: createSeagullActor(matWhite, matGrey, matBeak),
        type: 'boatRail',
        perchPos: new THREE.Vector3(-1.32, 1.92, -3.22),
        perchYaw: 0.42,
        flightAge: -1,
      },
      {
        actor: createSeagullActor(matWhite, matGrey, matBeak),
        type: 'water',
        perchPos: new THREE.Vector3(4.2, 0.05, 0.6),
        perchYaw: -1.2,
        flightAge: -1,
      },
    ];
    for (const pg of this.perchedGulls) {
      this.scene.add(pg.actor.root);
    }
  }

  // -------------------------------------------------------------------------
  // 4. Harbor Cat Sheltering Under Sampan & Strolling Quay During Rain Lulls
  // -------------------------------------------------------------------------
  _buildHarborCat() {
    this.cat = createHarborCatActor();
    this.scene.add(this.cat.root);

    const home = this.refs.boats.sampanPos.clone(); // (-8.85, 1.02, 11.85)
    // 3 distinct quay exploration splines so every dry-spell stroll chooses a different path!
    this.catRoutes = [
      new THREE.CatmullRomCurve3([
        home,
        new THREE.Vector3(-8.2, 1.35, 9.8),
        new THREE.Vector3(-6.4, 1.35, 8.2),
        new THREE.Vector3(-7.78, 1.10, 11.02),
        new THREE.Vector3(-7.92, 1.10, 11.12),
        home,
      ]),
      new THREE.CatmullRomCurve3([
        home,
        new THREE.Vector3(-8.8, 1.35, 9.4),
        new THREE.Vector3(-8.5, 1.35, 6.2),
        new THREE.Vector3(-7.8, 1.35, 3.8),
        new THREE.Vector3(-8.6, 1.35, 7.6),
        home,
      ]),
      new THREE.CatmullRomCurve3([
        home,
        new THREE.Vector3(-7.9, 1.35, 10.0),
        new THREE.Vector3(-5.2, 1.35, 8.5),
        new THREE.Vector3(-3.6, 1.35, 8.2),
        new THREE.Vector3(-6.5, 1.35, 9.2),
        home,
      ]),
    ];
  }

  // -------------------------------------------------------------------------
  // 5. Underwater Fish Schools (3 Schools Visible Through Cutaway Water Wall)
  // -------------------------------------------------------------------------
  _buildFishSchools() {
    const fishGeom = new THREE.ConeGeometry(0.048, 0.22, 6);
    fishGeom.rotateZ(-Math.PI / 2);
    fishGeom.scale(1.0, 0.55, 0.35);
    const fishMat = createToonMaterial({
      color: 0x9be3de,
      emissive: 0x26656e,
      emissiveIntensity: 0.25,
      warmRim: 0.2,
    });

    this.fishCountPerSchool = 16;
    const totalFish = this.fishCountPerSchool * 3;
    this.fishInstanced = new THREE.InstancedMesh(fishGeom, fishMat, totalFish);

    this.fishSchools = [
      // School 0: Right inside the East/South-East translucent cutaway cross-section!
      { center: new THREE.Vector3(14.6, -1.45, 3.4), rx: 1.8, rz: 2.1, speed: 0.55, scatter: 0 },
      // School 1: Mid-outer cutaway zone
      { center: new THREE.Vector3(14.4, -1.85, -5.8), rx: 2.2, rz: 1.9, speed: -0.48, scatter: 0 },
      // School 2: Inner harbor basin near steps/boats
      { center: new THREE.Vector3(4.5, -1.25, 3.2), rx: 1.9, rz: 1.6, speed: 0.52, scatter: 0 },
    ];

    this.fishOffsets = [];
    const col = new THREE.Color();
    for (let i = 0; i < totalFish; i++) {
      this.fishOffsets.push({
        ang: (i % this.fishCountPerSchool) * 0.42,
        rad: 0.22 + this.rng() * 0.65,
        dy: (this.rng() - 0.5) * 0.48,
        burstDir: new THREE.Vector3(
          this.rng() - 0.5,
          (this.rng() - 0.5) * 0.4,
          this.rng() - 0.5
        ).normalize(),
      });
      col.setHSL(0.48 + (this.rng() - 0.5) * 0.06, 0.55, 0.62 + this.rng() * 0.18);
      this.fishInstanced.setColorAt(i, col);
    }
    if (this.fishInstanced.instanceColor) this.fishInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.fishInstanced);
  }

  // -------------------------------------------------------------------------
  // 6. Boat #4 Outbound / Breakwater Loop / Return Spline
  // -------------------------------------------------------------------------
  _buildBoatCruiseCurve() {
    // Boat #4 moored at (-1.6, 0.08, -7.0), facing +X (yaw = 0.05)
    // Loops out around the short breakwater & lighthouse (+4.8, -9.7) and returns cleanly to berth!
    this.boat4Curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-1.6, 0.08, -7.0),
        new THREE.Vector3(2.8, 0.08, -6.7),
        new THREE.Vector3(7.8, 0.08, -7.4),
        new THREE.Vector3(9.8, 0.08, -10.8),
        new THREE.Vector3(8.2, 0.08, -13.6),
        new THREE.Vector3(12.8, 0.08, -13.4),
        new THREE.Vector3(14.5, 0.08, -8.2),
        new THREE.Vector3(11.6, 0.08, -4.4),
        new THREE.Vector3(5.6, 0.08, -5.6),
        new THREE.Vector3(1.2, 0.08, -6.8),
        new THREE.Vector3(-1.6, 0.08, -7.0),
      ],
      false,
      'catmullrom',
      0.5
    );
  }

  /**
   * Resets camera-proximity reactive state so videoExport.begin() starts from a clean slate.
   */
  resetReactiveState() {
    this.lastSimTime = 0;
    this._initializedReactive = false;
    for (const pg of this.perchedGulls) {
      pg.flightAge = -1;
    }
    this.catLookWeight = 0;
    this.catLookTarget = new THREE.Vector3(-4, 2, 12);
    for (const sc of this.fishSchools) {
      sc.scatter = 0;
    }
  }

  /**
   * Advances camera-proximity reactive triggers by fixed 1/60s substeps so 3 fps and 60 fps exports
   * produce identical startled-gull, cat head-turn, and fish-scatter trajectories.
   */
  _stepReactiveProximity(dt, camPos) {
    // 1. Perched seagulls take flight when camera approaches within < 5.7 units
    for (const pg of this.perchedGulls) {
      const dist = camPos.distanceTo(pg.perchPos);
      if (pg.flightAge < 0) {
        if (dist < 5.7) {
          pg.flightAge = 0.001;
        }
      } else {
        pg.flightAge += dt;
        // Return to perch after 15 seconds if camera has backed away
        if (pg.flightAge > 15.0 && dist > 7.2) {
          pg.flightAge = -1;
        }
      }
    }

    // 2. Harbor cat turns & lifts its head to look at the camera when watched (< 6.8 units)
    const catWorldPos = this.cat.root.position;
    const catDist = camPos.distanceTo(catWorldPos);
    const wantLook = catDist < 6.8 ? 1.0 : 0.0;
    this.catLookWeight = lerp(this.catLookWeight, wantLook, clamp(dt * 4.2, 0, 1));
    if (wantLook > 0.5) {
      this.catLookTarget.lerp(camPos, clamp(dt * 6.0, 0, 1));
    }

    // 3. Underwater fish schools scatter radially when camera comes within < 8.6 units, then regroup
    for (const sc of this.fishSchools) {
      const fDist = camPos.distanceTo(sc.center);
      if (fDist < 8.6 && sc.scatter <= 0.01) {
        sc.scatter = 1.0; // Triggers scatter-and-regroup envelope
      } else if (sc.scatter > 0) {
        sc.scatter += dt;
        // After 4.5s, allow re-triggering only if camera left and returned; keep calm regrouped state
        if (sc.scatter > 4.5 && fDist > 9.5) {
          sc.scatter = 0;
        }
      }
    }
  }

  /**
   * Pure deterministic evaluation of weather timeline at time t (60s tour cycle, seamlessly periodic).
   */
  _evaluateWeather(t) {
    const cyc = ((t % 60.0) + 60.0) % 60.0;

    // (a) Sunshower Rain Intensity: undulates gently between light lull (0.28) and denser drizzle (0.84)
    // Lightest lulls around t = 13..22s (rainbow + cat stroll!) and t = 49..55s
    const rainWave =
      0.55 -
      0.26 * Math.exp(-Math.pow((cyc - 16.5) / 4.8, 2)) +
      0.24 * Math.exp(-Math.pow((cyc - 34.5) / 5.5, 2)) -
      0.18 * Math.exp(-Math.pow((cyc - 52.0) / 4.2, 2));
    const rainIntensity = clamp(rainWave, 0.26, 0.86);

    // Fleeting pale rainbow emerges when rain briefly eases (t ~ 12..19.5s)
    const rainbowAlpha =
      smoothstep(11.2, 13.8, cyc) * (1.0 - smoothstep(17.5, 20.4, cyc)) +
      0.65 * smoothstep(49.5, 51.8, cyc) * (1.0 - smoothstep(54.2, 56.8, cyc));

    // (b) Propagating Sea Gust (一阵风从海上吹来, t ~ 23.8..30.8s, advancing from NE sea to SW hillside)
    let gustStrength = 0.0;
    let gustFront = -30.0;
    if (cyc > 23.2 && cyc < 31.5) {
      const gt = cyc - 23.5;
      gustStrength = smoothstep(0.0, 1.1, gt) * (1.0 - smoothstep(5.4, 7.6, gt));
      gustFront = -6.0 + gt * 6.8; // Sweeps across projection coordinate [-6 .. +42]
    }

    // (c) Drifting Thin Cloud Shadow & Rare Daytime Lighthouse Flash (t ~ 32.0..39.5s)
    let cloudStrength = 0.0;
    const cloudCenter = new THREE.Vector2(45.0, -45.0);
    let dayDarken = 0.0;
    let lighthouseLit = 0.0;
    if (cyc > 31.2 && cyc < 40.2) {
      const ct = (cyc - 31.2) / 9.0; // 0 -> 1
      cloudStrength = Math.sin(ct * Math.PI);
      // Sweeps across the 36x36 base from (+22, -18) to (-22, +18)
      cloudCenter.set(lerp(22.0, -22.0, ct), lerp(-18.0, 18.0, ct));

      // Rare momentary sky dimming triggers the breakwater lighthouse daytime beacon!
      const darkBell = Math.exp(-Math.pow((cyc - 35.6) / 1.45, 2));
      dayDarken = darkBell * 0.65;
      lighthouseLit = smoothstep(0.18, 0.55, darkBell);
    }

    return {
      cyc,
      rainIntensity,
      rainbowAlpha,
      gustStrength,
      gustFront,
      cloudStrength,
      cloudCenter,
      dayDarken,
      lighthouseLit,
    };
  }

  /**
   * Updates the entire scene deterministically to simulation time `t`.
   * @param {number} t Simulation time in seconds
   * @param {THREE.Camera} camera Active camera
   * @param {((subT: number) => THREE.Vector3) | null} cameraPosSampler Optional deterministic camera position function during videoExport tour
   */
  update(t, camera, cameraPosSampler = null) {
    // Advance reactive proximity state deterministically via 1/60s sub-steps
    if (!this._initializedReactive || t < this.lastSimTime - 1e-5) {
      this.resetReactiveState();
      this._initializedReactive = true;
      let cursor = 0;
      const step = 1 / 60;
      while (cursor < t - 1e-6) {
        const dt = Math.min(step, t - cursor);
        cursor += dt;
        const sampledCam = cameraPosSampler ? cameraPosSampler(cursor) : camera.position;
        this._stepReactiveProximity(dt, sampledCam);
      }
      this.lastSimTime = t;
    } else {
      let cursor = this.lastSimTime;
      const step = 1 / 60;
      // Cap catch-up substeps in real-time tab-switch scenarios to 180 steps (3s)
      if (t - cursor > 3.0 && !cameraPosSampler) {
        cursor = t - 0.1;
      }
      while (cursor < t - 1e-6) {
        const dt = Math.min(step, t - cursor);
        cursor += dt;
        const sampledCam = cameraPosSampler ? cameraPosSampler(cursor) : camera.position;
        this._stepReactiveProximity(dt, sampledCam);
      }
      this.lastSimTime = t;
    }

    // 1. Weather & Global Uniforms
    const w = this._evaluateWeather(t);
    globalUniforms.uTime.value = t;
    globalUniforms.uRainIntensity.value = w.rainIntensity;
    globalUniforms.uGustFront.value = w.gustFront;
    globalUniforms.uGustStrength.value = w.gustStrength;
    globalUniforms.uCloudCenter.value.copy(w.cloudCenter);
    globalUniforms.uCloudStrength.value = w.cloudStrength;
    globalUniforms.uDayDarken.value = w.dayDarken;

    this.refs.sky.rainbowUniform.value = w.rainbowAlpha;
    waterUniforms.uLighthouseLit.value = w.lighthouseLit;

    // Daytime lighthouse beacon flash
    this.refs.props.lighthousePointLight.intensity = w.lighthouseLit * 2.4;
    this.refs.props.lighthouseBeamMesh.material.opacity = w.lighthouseLit * 0.24;
    this.refs.props.lighthouseBeamMesh.rotation.y = t * 1.4;
    this.refs.props.lighthouseBeaconMat.color.setHex(
      w.lighthouseLit > 0.15 ? 0xfff2a6 : 0xcad6d8
    );

    // Modulate directional sun intensity softly during cloud shadow passage
    if (this.refs.sunLight) {
      this.refs.sunLight.intensity = lerp(2.15, 1.32, w.dayDarken * 0.8 + w.cloudStrength * 0.25);
    }

    // 2. Boat #4 Departure / Breakwater Loop / Return & Wake Propagation (t in [40.2s, 59.0s] each 60s cycle)
    const boat4 = this.refs.boats.boats[3];
    let boat4Speed = 0.0;
    if (w.cyc >= 40.2 && w.cyc <= 59.0) {
      const rawU = (w.cyc - 40.2) / 18.8;
      // Smooth ease-in departure and ease-out docking
      const u = rawU * rawU * (3 - 2 * rawU);
      const pos = this.boat4Curve.getPointAt(u);
      const tan = this.boat4Curve.getTangentAt(u);
      const yaw = Math.atan2(-tan.z, tan.x);
      boat4Speed = Math.sin(rawU * Math.PI);
      const heave = evaluateWaterHeight(pos.x, pos.z, t, null, null);

      boat4.group.position.set(pos.x, 0.08 + heave, pos.z);
      boat4.group.rotation.set(
        Math.sin(t * 2.3) * 0.025,
        yaw,
        Math.sin(t * 1.8) * 0.03 - boat4Speed * 0.04
      );
      boat4.wakeTrailMat.uniforms.uTime.value = t;
      boat4.wakeTrailMat.uniforms.uOpacity.value = smoothstep(0.05, 0.35, boat4Speed);
    } else {
      const heave = evaluateWaterHeight(boat4.baseX, boat4.baseZ, t, null, null);
      boat4.group.position.set(
        boat4.baseX + Math.sin(t * 0.7 + 3.0) * 0.04,
        0.08 + heave,
        boat4.baseZ + Math.cos(t * 0.6 + 1.0) * 0.04
      );
      boat4.group.rotation.set(
        Math.sin(t * 1.25 + 2.1) * 0.028,
        boat4.baseYaw + Math.sin(t * 0.55) * 0.02,
        Math.cos(t * 1.05 + 0.8) * 0.024
      );
      boat4.wakeTrailMat.uniforms.uOpacity.value = 0.0;
    }

    const boatWakeState = {
      x: boat4.group.position.x,
      z: boat4.group.position.z,
      speed: boat4Speed,
    };
    globalUniforms.uBoatWake.value.set(
      boat4.group.position.x,
      boat4.group.position.z,
      boat4.group.rotation.y,
      boat4Speed
    );

    const gustState = { active: w.gustStrength, frontDist: w.gustFront };

    // 3. Moored Boats #1, #2, #3 Individual Rhythms + Sequential Wake Rocking & Mooring Ropes
    for (let i = 0; i < 4; i++) {
      const b = this.refs.boats.boats[i];
      if (!b.isCruiser) {
        const wakeDist = Math.hypot(b.baseX - boatWakeState.x, b.baseZ - boatWakeState.z);
        // Delayed wake arrival wave rocking moored boats sequentially!
        const wakeBoost =
          boat4Speed > 0.05
            ? Math.exp(-wakeDist * 0.16) *
              Math.sin(wakeDist * 1.8 - t * 4.8) *
              0.055 *
              boat4Speed
            : 0.0;

        const wh = evaluateWaterHeight(b.baseX, b.baseZ, t, gustState, boatWakeState);
        const swayX = Math.sin(t * (0.62 + i * 0.13) + i * 1.9) * 0.055;
        const swayZ = Math.cos(t * (0.54 + i * 0.11) + i * 2.4) * 0.045;
        b.group.position.set(b.baseX + swayX, 0.07 + wh, b.baseZ + swayZ);
        b.group.rotation.set(
          Math.sin(t * (1.15 + i * 0.19) + i * 1.4) * 0.032 + wakeBoost,
          b.baseYaw + Math.sin(t * (0.48 + i * 0.09) + i) * 0.025,
          Math.cos(t * (0.98 + i * 0.17) + i * 2.1) * 0.028 + wakeBoost * 0.8
        );
      }

      // Sync boat reflection uniform for posterized water shader!
      waterUniforms.uBoats.value[i].set(
        b.group.position.x,
        b.group.position.z,
        b.group.rotation.y,
        b.length
      );
    }

    // Update dynamic mooring ropes (slackening/tightening with boat sway; Boat 4's line drops into water while out at sea!)
    for (const ropeInfo of this.refs.props.dynamicBoatRopes) {
      const b = this.refs.boats.boats[ropeInfo.boatIndex];
      let endPt;
      let sag;
      if (b.isCruiser && boat4Speed > 0.02) {
        // Cast-off mooring rope hangs from bollard into harbor water
        endPt = new THREE.Vector3(ropeInfo.anchor.x + 0.45, -0.35, ropeInfo.anchor.z + 0.15);
        sag = 0.25;
      } else {
        const localBow = b.bowWorldOffset.clone().applyEuler(b.group.rotation);
        endPt = b.group.position.clone().add(localBow);
        const dist = ropeInfo.anchor.distanceTo(endPt);
        sag = clamp(0.52 - (dist - 3.3) * 0.35, 0.10, 0.58); // Tightens & slackens naturally!
      }
      const mid1 = new THREE.Vector3().lerpVectors(ropeInfo.anchor, endPt, 0.35);
      mid1.y -= sag * 0.88;
      const mid2 = new THREE.Vector3().lerpVectors(ropeInfo.anchor, endPt, 0.70);
      mid2.y -= sag * 0.92;
      const newGeom = this.refs.props.buildWetDryRopeGeometry(
        [ropeInfo.anchor, mid1, mid2, endPt],
        0.032,
        12
      );
      ropeInfo.mesh.geometry.dispose();
      ropeInfo.mesh.geometry = newGeom;
    }

    // Distant fishing boat gliding quietly behind the outer misty breakwater
    {
      const dbCycle = ((t * 0.52) % 44.0);
      const db = this.refs.boats.distantBoat;
      if (dbCycle < 26.0) {
        db.visible = true;
        const dx = lerp(16.8, 3.2, dbCycle / 26.0);
        db.position.set(dx, 0.04 + Math.sin(t * 1.4) * 0.02, -17.05);
        db.rotation.y = Math.PI;
      } else {
        db.visible = false;
      }
    }

    // 4. Numbered Buoys, Tetrapod Sea Foam & Underwater Kelp
    for (const buoy of this.refs.props.harborBuoys) {
      const wh = evaluateWaterHeight(buoy.x, buoy.z, t, gustState, boatWakeState);
      const wakeDist = Math.hypot(buoy.x - boatWakeState.x, buoy.z - boatWakeState.z);
      const wakeTilt =
        boat4Speed > 0.05
          ? Math.exp(-wakeDist * 0.18) * Math.sin(wakeDist * 2.1 - t * 5.2) * 0.16 * boat4Speed
          : 0;
      buoy.group.position.y = wh;
      buoy.group.rotation.z = Math.sin(t * 1.5 + buoy.phase) * 0.11 + wakeTilt;
      buoy.group.rotation.x = Math.cos(t * 1.3 + buoy.phase) * 0.09 + wakeTilt * 0.7;
    }

    for (const fm of this.refs.base.tetrapodFoamMeshes) {
      const wakeDist = Math.hypot(fm.x - boatWakeState.x, fm.z - boatWakeState.z);
      const wakeSurge = boat4Speed > 0.05 ? Math.exp(-wakeDist * 0.14) * 0.25 * boat4Speed : 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.85 + fm.phase);
      const s = 0.86 + pulse * 0.28 + wakeSurge;
      fm.mesh.scale.set(s, s, 1);
      fm.material.opacity = clamp(0.32 + pulse * 0.42 + wakeSurge, 0.2, 0.88);
    }

    for (const kc of this.refs.base.kelpClusters) {
      kc.mesh.rotation.z = kc.baseRotZ + Math.sin(t * 1.25 + kc.phase) * kc.amp;
      kc.mesh.rotation.x = Math.cos(t * 0.95 + kc.phase) * (kc.amp * 0.6);
    }

    // 5. Sequential Wind-Gust Propagation (海面波纹 -> 风向袋/小旗 -> 渔网/浮球串 -> 山坡树冠)
    const localGustAt = (x, z) => {
      if (w.gustStrength <= 0.001) return 0.0;
      const proj = -(x - 16.0) * 0.78 + (z + 16.0) * 0.62;
      return Math.exp(-Math.pow((proj - w.gustFront) * 0.14, 2)) * w.gustStrength;
    };

    // Windsock & small flags
    const wsGust = localGustAt(-4.7, -8.85);
    this.refs.props.windDrivenProps.windsockPivot.rotation.y =
      2.42 + Math.sin(t * 1.4) * 0.08 + wsGust * 0.18;
    this.refs.props.windDrivenProps.windsockRings.forEach((seg, idx) => {
      // Base gentle droop lifted horizontally when sea gust hits!
      const baseDroop = -0.14 + wsGust * 0.12;
      seg.rotation.z = baseDroop + Math.sin(t * (3.2 + wsGust * 5.0) - idx * 0.65) * (0.04 + wsGust * 0.09);
      seg.rotation.y = Math.cos(t * (2.6 + wsGust * 4.5) - idx * 0.5) * (0.04 + wsGust * 0.10);
    });

    for (const fl of this.refs.props.windDrivenProps.flags) {
      const fg = localGustAt(fl.x, fl.z);
      fl.pivot.rotation.y = 2.38 + Math.sin(t * (2.4 + fg * 5.5) + fl.phase) * (0.12 + fg * 0.28);
      fl.mesh.rotation.z = -0.22 + fg * 0.20 + Math.sin(t * 4.5 + fl.phase) * (0.05 + fg * 0.10);
    }

    // Drying fishing nets & float garlands
    for (const np of this.refs.props.netSwayPivots) {
      const ng = localGustAt(np.x, np.z);
      np.pivot.rotation.z =
        0.04 + ng * 0.26 + Math.sin(t * (1.8 + ng * 3.8) + np.phase) * (0.035 + ng * 0.12);
    }

    // Hillside tree canopies rustling last as the gust reaches the northwest slope!
    for (const tr of this.refs.base.hillsideTrees) {
      const tg = localGustAt(tr.x, tr.z);
      tr.group.rotation.z =
        tg * 0.14 + Math.sin(t * (1.5 + tg * 4.2) + tr.phase) * (0.02 + tg * 0.08);
      tr.group.rotation.x =
        tg * 0.08 + Math.cos(t * (1.3 + tg * 3.6) + tr.phase) * (0.018 + tg * 0.06);
    }

    // 6. Sunshower Falling Golden Rain Streaks (slant steeper during sea gusts!)
    {
      const dummy = new THREE.Object3D();
      const slantZ = 0.20 + w.gustStrength * 0.22;
      const slantX = -0.10 - w.gustStrength * 0.10;
      const windDriftX = -2.6 - w.gustStrength * 3.2;
      const windDriftZ = 1.4 + w.gustStrength * 1.8;

      for (let i = 0; i < this.rainSeeds.length; i++) {
        const s = this.rainSeeds[i];
        if (s.threshold > w.rainIntensity) {
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          this.rainInstanced.setMatrixAt(i, dummy.matrix);
          continue;
        }
        const fallDist = (t * s.speed + s.yOffset) % 18.0;
        const y = 16.5 - fallDist;
        const frac = fallDist / 18.0;
        let x = ((s.x0 + windDriftX * frac + 18.0) % 36.0 + 36.0) % 36.0 - 18.0;
        let z = ((s.z0 + windDriftZ * frac + 18.0) % 36.0 + 36.0) % 36.0 - 18.0;

        dummy.position.set(x, y, z);
        dummy.rotation.set(slantX, 0, slantZ);
        dummy.scale.set(1, 0.85 + w.rainIntensity * 0.45, 1);
        dummy.updateMatrix();
        this.rainInstanced.setMatrixAt(i, dummy.matrix);
      }
      this.rainInstanced.instanceMatrix.needsUpdate = true;
    }

    // 7. Dripping Droplets from Umbrella Rim, Lamp Hoods & Boat Gunwales + Splash Ripples
    for (const em of this.dripEmitters) {
      const cycle = ((t + em.phase) % em.period) / em.period;
      if (cycle < 0.45) {
        // Beading & accelerating downward
        const f = cycle / 0.45;
        em.dropMesh.visible = true;
        const y = lerp(em.pos.y, em.groundY, f * f);
        em.dropMesh.position.set(em.pos.x, y, em.pos.z);
        em.rippleMesh.visible = false;
      } else {
        // Splash concentric ripple ring expanding on ground / puddle / water
        em.dropMesh.visible = false;
        const rf = (cycle - 0.45) / 0.55;
        em.rippleMesh.visible = true;
        em.rippleMesh.position.set(em.pos.x, em.groundY, em.pos.z);
        const sc = 0.4 + rf * 3.2;
        em.rippleMesh.scale.set(sc, sc, 1);
        em.ripMat.opacity = (1.0 - rf) * 0.68;
      }
    }

    // 8. Seagull Flock: Soaring/Skimming + Perched/Startled Flight
    this.soaringGulls.forEach((sg, idx) => {
      const ang = t * sg.speed + sg.phase;
      const x = sg.cx + Math.cos(ang) * sg.rx;
      const z = sg.cz + Math.sin(ang) * sg.rz;
      const skimDip = sg.skim ? Math.pow(0.5 + 0.5 * Math.sin(ang * 2.0), 3) * 3.6 : 0.0;
      const y = sg.baseY - skimDip + Math.sin(t * 1.3 + sg.phase) * 0.35;

      const dx = -Math.sin(ang) * sg.rx * sg.speed;
      const dz = Math.cos(ang) * sg.rz * sg.speed;
      const yaw = Math.atan2(-dz, dx);

      sg.actor.root.position.set(x, y, z);
      sg.actor.root.rotation.set(0, yaw, -Math.sin(ang) * 0.24);

      // Gentle occasional flap interspersed with smooth banking glide
      const flap = Math.sin(t * 6.8 + sg.phase) * (0.12 + 0.25 * Math.max(0, Math.sin(t * 0.9 + idx)));
      sg.actor.wingL.innerPivot.rotation.x = -flap;
      sg.actor.wingL.outerPivot.rotation.x = -flap * 0.8;
      sg.actor.wingR.innerPivot.rotation.x = flap;
      sg.actor.wingR.outerPivot.rotation.x = flap * 0.8;

      // Feed soaring gull positions to quay puddle reflection shader!
      waterUniforms.uGulls.value[idx].set(x, y, z);
    });

    for (const pg of this.perchedGulls) {
      // Keep boatRail gull locked onto Boat #3's live rocking roof rail, and water gull bobbing on waves!
      if (pg.type === 'boatRail') {
        const b3 = this.refs.boats.boats[2].group;
        pg.perchPos.set(-0.58, 2.08, 0.28).applyEuler(b3.rotation).add(b3.position);
      } else if (pg.type === 'water') {
        pg.perchPos.y = 0.06 + evaluateWaterHeight(pg.perchPos.x, pg.perchPos.z, t, gustState, boatWakeState);
      }

      if (pg.flightAge < 0) {
        // Calmly perched with wings neatly folded along body
        pg.actor.root.position.copy(pg.perchPos);
        pg.actor.root.rotation.set(0, pg.perchYaw, 0);
        pg.actor.head.rotation.y = Math.sin(t * 1.6 + pg.perchYaw) * 0.35;

        pg.actor.wingL.innerPivot.rotation.set(0.18, 0.42, 0);
        pg.actor.wingL.outerPivot.rotation.set(0, 0.55, 0);
        pg.actor.wingR.innerPivot.rotation.set(-0.18, -0.42, 0);
        pg.actor.wingR.outerPivot.rotation.set(0, -0.55, 0);
      } else {
        // Startled wing-flapping takeoff climbing into a graceful harbor circle!
        const fa = pg.flightAge;
        const climb = smoothstep(0.0, 3.2, fa);
        const returnBlend = fa > 12.5 ? smoothstep(12.5, 15.0, fa) : 0.0;
        const env = climb * (1.0 - returnBlend);

        const ang = fa * 0.85;
        const fx = pg.perchPos.x + Math.sin(ang) * 4.6 * env;
        const fz = pg.perchPos.z - (1.0 - Math.cos(ang)) * 4.2 * env;
        const fy = pg.perchPos.y + env * 4.4 + Math.sin(fa * 5.0) * 0.08 * (1.0 - climb * 0.5);

        pg.actor.root.position.set(fx, fy, fz);
        const vx = Math.cos(ang) * 4.6;
        const vz = -Math.sin(ang) * 4.2;
        pg.actor.root.rotation.set(0, Math.atan2(-vz, vx), -0.22 * env);

        const flapRate = fa < 2.2 ? 15.5 : 8.2;
        const flapAmp = fa < 2.2 ? 0.62 : 0.34;
        const flap = Math.sin(fa * flapRate) * flapAmp;
        pg.actor.wingL.innerPivot.rotation.set(-flap, 0, 0);
        pg.actor.wingL.outerPivot.rotation.set(-flap * 0.75, 0, 0);
        pg.actor.wingR.innerPivot.rotation.set(flap, 0, 0);
        pg.actor.wingR.outerPivot.rotation.set(flap * 0.75, 0, 0);
      }
    }

    // 9. Harbor Cat: Shelters under overturned sampan; strolls quay when rain eases; looks at camera!
    {
      // Stroll window during light rain lull: cyc in [9.5s, 24.8s] (and picks different route each 60s cycle!)
      const routeIdx = Math.floor(Math.max(0, t) / 60.0) % this.catRoutes.length;
      const route = this.catRoutes[routeIdx];

      let walkMoving = 0.0;
      if (w.cyc > 9.5 && w.cyc < 25.2) {
        const rawS = (w.cyc - 9.5) / 15.7;
        // Stroll out onto quay (9.5..18.5s), return to edge beneath sampan & pause looking around (19.2..24.4s)
        let u;
        if (rawS < 0.58) {
          u = (rawS / 0.58) * 0.62;
          walkMoving = 1.05;
        } else if (rawS < 0.92) {
          u = 0.62 + ((rawS - 0.58) / 0.34) * 0.05;
          walkMoving = 0.05;
        } else {
          u = 0.67 + ((rawS - 0.92) / 0.08) * 0.33;
          walkMoving = 1.1;
        }
        u = clamp(u, 0, 1);
        const pos = route.getPointAt(u);
        const tan = route.getTangentAt(u);
        this.cat.root.position.copy(pos);
        this.cat.root.rotation.y = Math.atan2(-tan.z, tan.x);
      } else {
        // Crouched snugly under the overturned wooden sampan out of the rain
        this.cat.root.position.copy(this.refs.boats.sampanPos);
        this.cat.root.rotation.y = 0.48;
        walkMoving = 0.0;
      }

      // Walking gait & tail sway
      const stride = walkMoving > 0.2 ? Math.sin(t * 10.5 * walkMoving) * 0.42 : 0.0;
      this.cat.legs[0].rotation.z = stride;
      this.cat.legs[1].rotation.z = -stride;
      this.cat.legs[2].rotation.z = -stride;
      this.cat.legs[3].rotation.z = stride;
      this.cat.tailPivot.rotation.y = Math.sin(t * 3.1) * 0.35;

      // Head turn & upward gaze when watched by camera (港猫抬头看一眼镜头)
      if (this.catLookWeight > 0.02) {
        const toCam = this.catLookTarget.clone().sub(this.cat.root.position);
        const worldYaw = Math.atan2(-toCam.z, toCam.x);
        let relYaw = worldYaw - this.cat.root.rotation.y;
        while (relYaw > Math.PI) relYaw -= Math.PI * 2;
        while (relYaw < -Math.PI) relYaw += Math.PI * 2;
        relYaw = clamp(relYaw, -1.25, 1.25);
        const pitchUp = clamp(Math.atan2(toCam.y - 0.3, Math.hypot(toCam.x, toCam.z)), -0.2, 0.65);

        this.cat.headPivot.rotation.y = lerp(0, relYaw, this.catLookWeight);
        this.cat.headPivot.rotation.z = lerp(0, pitchUp, this.catLookWeight);
      } else {
        this.cat.headPivot.rotation.y = Math.sin(t * 1.4) * 0.14;
        this.cat.headPivot.rotation.z = 0.04;
      }
    }

    // 10. Underwater Fish Schools (continuous swimming + scatter & regroup when watched!)
    {
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (const sc of this.fishSchools) {
        // Scatter envelope: bursts out over 0..0.7s, smoothly regroups over 0.7..3.8s!
        let burst = 0.0;
        if (sc.scatter > 0.0) {
          const sa = sc.scatter - 1.0;
          if (sa >= 0 && sa < 3.8) {
            burst = smoothstep(0.0, 0.45, sa) * (1.0 - smoothstep(1.1, 3.6, sa)) * 1.85;
          }
        }

        for (let f = 0; f < this.fishCountPerSchool; f++) {
          const fo = this.fishOffsets[idx];
          const ang = t * sc.speed * (1.0 + burst * 0.8) + fo.ang;
          let fx = sc.center.x + Math.cos(ang) * (sc.rx * 0.55 + fo.rad * 0.5);
          let fz = sc.center.z + Math.sin(ang) * (sc.rz * 0.55 + fo.rad * 0.5);
          let fy = sc.center.y + fo.dy + Math.sin(t * 1.8 + fo.ang) * 0.08;

          if (burst > 0.01) {
            fx += fo.burstDir.x * burst;
            fy = clamp(fy + fo.burstDir.y * burst, -3.2, -0.35);
            fz += fo.burstDir.z * burst;
          }
          // Keep strictly inside the 36x36 water volume
          fx = clamp(fx, -4.6, 17.55);
          fz = clamp(fz, -17.55, 17.55);

          const vx = -Math.sin(ang) * sc.speed + fo.burstDir.x * burst * 0.5;
          const vz = Math.cos(ang) * sc.speed + fo.burstDir.z * burst * 0.5;
          const wiggle = Math.sin(t * (11.0 + burst * 9.0) + idx) * 0.16;

          dummy.position.set(fx, fy, fz);
          dummy.rotation.set(0, Math.atan2(-vz, vx) + wiggle, 0);
          dummy.scale.setScalar(0.85 + (idx % 3) * 0.18);
          dummy.updateMatrix();
          this.fishInstanced.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }
      this.fishInstanced.instanceMatrix.needsUpdate = true;
    }
  }
}
