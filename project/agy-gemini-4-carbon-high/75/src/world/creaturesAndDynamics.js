import * as THREE from '../vendor/three.module.min.js';
import {
  globalToonUniforms,
  createCelMaterial,
  createSunbeamMaterial,
  addSilhouetteOutline
} from '../materials/toonShader.js';
import {
  seededRng,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry
} from '../utils/geomHelpers.js';
import { POND_CENTER, POND_WATER_R, getStreamPoint } from './baseAndTerrain.js';

function smoothPulse(t, start, peakStart, peakEnd, end) {
  if (t <= start || t >= end) return 0.0;
  if (t < peakStart) return THREE.MathUtils.smoothstep(t, start, peakStart);
  if (t <= peakEnd) return 1.0;
  return 1.0 - THREE.MathUtils.smoothstep(t, peakEnd, end);
}

/**
 * Evaluates deterministic wind gust state at simulation time t.
 * Periodic cycle every 30s so gusts sweep from Torii (+X) across Courtyard to Studio (-X),
 * timed cleanly around t = 18.5..27.5s, 48.5..57.5s, 78.5..87.5s.
 */
export function evaluateWindGust(t) {
  const period = 30.0;
  const local = ((t % period) + period) % period;
  // Gust active during local in [18.0, 27.6]
  if (local < 18.0 || local > 27.6) {
    return { active: false, amp: 0.0, waveX: 16.0, progress: 0.0 };
  }
  const progress = (local - 18.0) / 9.6; // 0 -> 1
  const waveX = THREE.MathUtils.lerp(13.5, -15.5, progress);
  const amp = Math.sin(Math.min(progress, 1.0) * Math.PI);
  return { active: true, amp, waveX, progress };
}

/**
 * Evaluates passing thin cloud shadow state at simulation time t.
 * Timed away from peak wind gusts so at most one major event stands out at a time:
 * sweeps across diorama during local in [31.5, 43.5] of a 45s cycle -> covers studio right around t = 67..74s in tour!
 */
export function evaluateCloudShadow(t) {
  const period = 45.0;
  const local = ((t + 10.5) % period + period) % period;
  // Active window local in [30.0, 43.5] -> for t = 67..74s, (67+10.5)%45 = 32.5 .. 39.5!
  if (local < 30.0 || local > 43.5) {
    return { strength: 0.0, cx: 22.0, cz: -18.0 };
  }
  const u = (local - 30.0) / 13.5;
  const strength = smoothPulse(u, 0.0, 0.22, 0.76, 1.0);
  const cx = THREE.MathUtils.lerp(14.5, -17.5, u);
  const cz = THREE.MathUtils.lerp(-10.5, 6.5, u);
  return { strength, cx, cz };
}

function buildKoiMesh(isKohaku, rng) {
  const g = new THREE.Group();
  const bodyColor = isKohaku ? 0xf8f4ec : 0xf4b830;
  const bodyMat = createCelMaterial({
    color: bodyColor,
    specularStrength: 0.45,
    rimStrength: 0.3
  });
  const redPatchMat = createCelMaterial({ color: 0xe04228, rimStrength: 0.25 });
  const finMat = createCelMaterial({
    color: isKohaku ? 0xfbf7f0 : 0xfad268,
    translucency: 0.6,
    side: THREE.DoubleSide
  });

  // Sculpted torpedo body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), bodyMat);
  torso.scale.set(0.75, 0.72, 2.15);
  g.add(torso);

  if (isKohaku) {
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.082, 9, 7), redPatchMat);
    p1.scale.set(0.85, 0.65, 1.25);
    p1.position.set(0.01 * (rng() - 0.5), 0.032, 0.06);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), redPatchMat);
    p2.scale.set(0.8, 0.6, 1.1);
    p2.position.set(-0.01, 0.025, -0.10);
    g.add(p1, p2);
  }

  // Tiny dark eyes
  const eyeMat = createCelMaterial({ color: 0x1d1c24 });
  [-0.055, 0.055].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), eyeMat);
    eye.position.set(ex, 0.02, 0.17);
    g.add(eye);
  });

  // Pectoral fins
  const finL = new THREE.Mesh(new THREE.CircleGeometry(0.065, 6), finMat);
  finL.scale.set(1.2, 0.55, 1);
  finL.rotation.set(-Math.PI / 2 + 0.18, 0, 0.5);
  finL.position.set(-0.075, -0.02, 0.06);
  const finR = finL.clone();
  finR.rotation.z = -0.5;
  finR.position.x = 0.075;
  g.add(finL, finR);

  // Articulated caudal tail pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.z = -0.21;
  const tailFan = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 5), finMat);
  tailFan.scale.x = 0.25;
  tailFan.rotation.x = Math.PI / 2;
  tailFan.position.z = -0.07;
  tailPivot.add(tailFan);
  g.add(tailPivot);

  g.userData.tailPivot = tailPivot;
  g.userData.finL = finL;
  g.userData.finR = finR;
  return g;
}

function buildTurtleMesh() {
  const g = new THREE.Group();
  const shellMat = createCelMaterial({ color: 0x4d5d3b, specularStrength: 0.35, rimStrength: 0.28 });
  const bellyMat = createCelMaterial({ color: 0xc2ab6e });
  const skinMat = createCelMaterial({ color: 0x627848 });

  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    shellMat
  );
  shell.scale.set(0.88, 0.72, 1.15);
  addSilhouetteOutline(shell, { thickness: 0.008 });
  const plastron = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.025, 10), bellyMat);
  plastron.scale.set(0.86, 1, 1.12);
  plastron.position.y = 0.012;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 7), skinMat);
  head.scale.set(0.85, 0.85, 1.25);
  head.position.set(0, 0.055, 0.17);

  const flippers = [];
  [
    [-0.10, 0.09, 0.4],
    [0.10, 0.09, -0.4],
    [-0.09, -0.09, 2.5],
    [0.09, -0.09, -2.5]
  ].forEach(([fx, fz, rot]) => {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.042), skinMat);
    fl.position.set(fx, 0.018, fz);
    fl.rotation.y = rot;
    g.add(fl);
    flippers.push(fl);
  });

  g.add(shell, plastron, head);
  g.userData.head = head;
  g.userData.flippers = flippers;
  return g;
}

function buildDragonflyMesh() {
  const g = new THREE.Group();
  const redMat = createCelMaterial({ color: 0xe62e25, specularStrength: 0.45, rimStrength: 0.35 });
  const wingMat = new THREE.MeshBasicMaterial({
    color: 0xe8f7ff,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), redMat);
  thorax.scale.set(0.85, 0.85, 1.35);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), redMat);
  head.position.z = 0.038;
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.005, 0.15, 6), redMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -0.095;
  g.add(thorax, head, tail);

  const wings = [];
  for (const side of [-1, 1]) {
    for (const row of [0, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.015, 0.018, 0.01 - row * 0.022);
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.026), wingMat);
      blade.rotation.x = -Math.PI / 2;
      blade.position.x = side * 0.065;
      blade.rotation.z = side * (row === 0 ? 0.12 : -0.14);
      wPivot.add(blade);
      g.add(wPivot);
      wings.push({ pivot: wPivot, side, row });
    }
  }
  g.userData.wings = wings;
  return g;
}

function buildStudioCatMesh() {
  const root = new THREE.Group();
  const creamFur = createCelMaterial({ color: 0xf7efe0, rimStrength: 0.28 });
  const gingerFur = createCelMaterial({ color: 0xe08238, rimStrength: 0.28 });
  const darkPatch = createCelMaterial({ color: 0x45352e });
  const pinkNose = createCelMaterial({ color: 0xe88b8b });

  const bodyGroup = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), creamFur);
  torso.scale.set(0.88, 0.78, 1.32);
  torso.position.y = 0.13;
  torso.castShadow = true;
  addSilhouetteOutline(torso, { thickness: 0.009 });

  // Calico ginger & dark saddle patches
  const patchA = new THREE.Mesh(new THREE.SphereGeometry(0.11, 9, 7), gingerFur);
  patchA.scale.set(0.9, 0.7, 1.0);
  patchA.position.set(0.035, 0.17, -0.02);
  const patchB = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), darkPatch);
  patchB.position.set(-0.045, 0.16, -0.09);
  bodyGroup.add(torso, patchA, patchB);

  // Articulated Head Group (so the cat can lift & turn its head to look at the camera!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.21, 0.16);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), creamFur);
  skull.scale.set(1.06, 0.95, 0.96);
  skull.castShadow = true;
  addSilhouetteOutline(skull, { thickness: 0.008 });
  const gingerCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), gingerFur);
  gingerCap.position.set(0.035, 0.042, -0.01);
  headGroup.add(skull, gingerCap);

  // Pointed cat ears
  [-0.062, 0.062].forEach((ex, idx) => {
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.038, 0.078, 4),
      idx === 0 ? darkPatch : gingerFur
    );
    ear.position.set(ex, 0.098, -0.01);
    ear.rotation.z = idx === 0 ? 0.24 : -0.24;
    ear.rotation.y = Math.PI / 4;
    headGroup.add(ear);
  });

  // Expressive anime eyes & pink nose
  const eyeMat = createCelMaterial({ color: 0x2a3b2c, specularStrength: 0.7 });
  [-0.04, 0.04].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 7, 6), eyeMat);
    eye.position.set(ex, 0.012, 0.090);
    headGroup.add(eye);
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), pinkNose);
  nose.position.set(0, -0.012, 0.102);
  headGroup.add(nose);
  bodyGroup.add(headGroup);

  // Articulated paws & tail
  const pawFL = new THREE.Group();
  pawFL.position.set(-0.07, 0.10, 0.11);
  const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.12, 7), creamFur);
  legMesh.position.y = -0.05;
  pawFL.add(legMesh);

  const pawFR = new THREE.Group();
  pawFR.position.set(0.07, 0.10, 0.11);
  const legMeshR = legMesh.clone();
  pawFR.add(legMeshR);

  const pawBL = pawFL.clone();
  pawBL.position.set(-0.075, 0.10, -0.11);
  const pawBR = pawFL.clone();
  pawBR.position.set(0.075, 0.10, -0.11);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.15, -0.18);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.03, 0.06, -0.09),
    new THREE.Vector3(0.06, 0.14, -0.14)
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.022, 6, false), gingerFur);
  tailPivot.add(tailMesh);

  bodyGroup.add(pawFL, pawFR, pawBL, pawBR, tailPivot);
  root.add(bodyGroup);

  root.userData = { bodyGroup, headGroup, pawFL, pawFR, pawBL, pawBR, tailPivot };
  return root;
}

function buildWhiteFoxMesh() {
  const root = new THREE.Group();
  const whiteFur = createCelMaterial({ color: 0xfbf9f2, rimStrength: 0.38 });
  const redAccent = createCelMaterial({ color: 0xd93526 });
  const darkEye = createCelMaterial({ color: 0x231d24 });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.34, 9), whiteFur);
  body.position.y = 0.17;
  body.castShadow = true;
  addSilhouetteOutline(body, { thickness: 0.009 });

  const bib = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.11, 8), redAccent);
  bib.rotation.x = Math.PI;
  bib.position.set(0, 0.25, 0.03);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.34, 0.03);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), whiteFur);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 7), whiteFur);
  snout.rotation.x = Math.PI * 0.48;
  snout.position.set(0, -0.01, 0.075);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), darkEye);
  nose.position.set(0, -0.005, 0.13);

  [-0.045, 0.045].forEach((ex, idx) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.095, 4), whiteFur);
    ear.position.set(ex, 0.085, -0.01);
    ear.rotation.z = idx === 0 ? 0.18 : -0.18;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.038, 4), redAccent);
    tip.position.set(ex * 1.08, 0.115, -0.01);
    tip.rotation.z = ear.rotation.z;
    headPivot.add(ear, tip);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), darkEye);
    eye.position.set(ex * 0.85, 0.01, 0.064);
    headPivot.add(eye);
  });
  headPivot.add(head, snout, nose);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.09, -0.08);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 9, 7), whiteFur);
  tail.scale.set(0.75, 0.8, 2.0);
  tail.position.set(0.04, 0.05, -0.11);
  tail.rotation.x = 0.45;
  addSilhouetteOutline(tail, { thickness: 0.008 });
  tailPivot.add(tail);

  root.add(body, bib, headPivot, tailPivot);
  root.userData = { headPivot, tailPivot };
  return root;
}

function buildSparrowMesh() {
  const g = new THREE.Group();
  const brownMat = createCelMaterial({ color: 0x8b5a3c, rimStrength: 0.3 });
  const creamMat = createCelMaterial({ color: 0xefe6d5 });
  const beakMat = createCelMaterial({ color: 0x453b36 });

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 7), creamMat);
  belly.scale.set(0.88, 0.85, 1.18);
  const back = new THREE.Mesh(
    new THREE.SphereGeometry(0.049, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
    brownMat
  );
  back.scale.set(0.9, 0.9, 1.2);
  back.position.y = 0.006;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 7), brownMat);
  head.position.set(0, 0.038, 0.042);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.032, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.036, 0.082);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.008, 0.065), brownMat);
  tail.position.set(0, 0.012, -0.072);
  tail.rotation.x = 0.25;

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.008, 0.045), brownMat);
  wingL.position.set(-0.042, 0.018, 0);
  const wingR = wingL.clone();
  wingR.position.x = 0.042;

  g.add(belly, back, head, beak, tail, wingL, wingR);
  g.userData = { head, wingL, wingR };
  return g;
}

function buildCrowMesh() {
  const g = new THREE.Group();
  const blackMat = createCelMaterial({ color: 0x22232c, specularStrength: 0.45, rimStrength: 0.35 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 7), blackMat);
  body.scale.set(0.75, 0.72, 2.1);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.09, 5), blackMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.z = 0.21;

  const wingLPivot = new THREE.Group();
  const wingBladeL = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.14), blackMat);
  wingBladeL.material.side = THREE.DoubleSide;
  wingBladeL.rotation.x = -Math.PI / 2;
  wingBladeL.position.x = -0.20;
  wingLPivot.add(wingBladeL);

  const wingRPivot = new THREE.Group();
  const wingBladeR = wingBladeL.clone();
  wingBladeR.position.x = 0.20;
  wingRPivot.add(wingBladeR);

  g.add(body, beak, wingLPivot, wingRPivot);
  g.userData = { wingLPivot, wingRPivot };
  return g;
}

export function buildCreaturesAndDynamics({
  textures,
  sharedMats,
  swayItems,
  pondData,
  interiorData,
  shrineData,
  courtyardData,
  sunLight
}) {
  const rng = seededRng(7513);
  const group = new THREE.Group();
  group.name = 'CreaturesAndDynamics';

  // Cache initial world X and rest rotations for all swayItems so wind waves propagate spatially
  const tmpWp = new THREE.Vector3();
  for (const item of swayItems) {
    item.obj.updateWorldMatrix(true, false);
    item.obj.getWorldPosition(tmpWp);
    item.worldX = tmpWp.x;
    item.baseRotX = item.obj.rotation.x;
    item.baseRotY = item.obj.rotation.y;
    item.baseRotZ = item.obj.rotation.z;
  }

  // =========================================================================
  // 1. VOLUMETRIC SUNBEAMS & FLOATING DUST MOTES (10.2 & 13.1)
  // =========================================================================
  const sunbeamMat = createSunbeamMaterial({ color: 0xffe4a0, baseOpacity: 0.13 });
  const skylightBeamMat = createSunbeamMaterial({ color: 0xffebc0, baseOpacity: 0.15 });

  const makeBeamBetween = (topVec, botVec, topR, botR, mat) => {
    const dir = new THREE.Vector3().subVectors(botVec, topVec);
    const len = dir.length();
    const geom = new THREE.CylinderGeometry(topR, botR, len, 18, 1, true);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(topVec).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
    mesh.renderOrder = 6;
    mesh.raycast = () => {};
    return mesh;
  };

  // 3 warm golden sunbeams filtering through Sacred Ginkgo onto Courtyard & Dessert Pond (never crossing Studio front!)
  const beamConfigs = [
    {
      top: new THREE.Vector3(-1.9, 8.2, -4.8),
      bot: new THREE.Vector3(0.45, 0.15, 2.2),
      rT: 0.65,
      rB: 1.55
    },
    {
      top: new THREE.Vector3(-1.2, 7.9, -4.1),
      bot: new THREE.Vector3(1.15, 0.10, 6.8),
      rT: 0.72,
      rB: 1.85
    },
    {
      top: new THREE.Vector3(-2.6, 7.6, -4.4),
      bot: new THREE.Vector3(-0.75, 0.10, 9.2),
      rT: 0.68,
      rB: 1.75
    }
  ];
  for (const bc of beamConfigs) {
    group.add(makeBeamBetween(bc.top, bc.bot, bc.rT, bc.rB, sunbeamMat));
  }
  // Soft beam descending from the circular skylight onto the Star-Globe inside the studio! (10.2 光从圆形天窗落下，照在观星球上)
  group.add(
    makeBeamBetween(
      new THREE.Vector3(-8.7, 5.15, -6.0),
      new THREE.Vector3(-8.7, 1.85, -6.0),
      0.56,
      0.88,
      skylightBeamMat
    )
  );

  // Floating dust motes drifting lazily inside the sunbeams (10.2 & 13.1 光柱里有飘落的叶子和浮尘)
  const dustCount = 72;
  const dustSeeds = [];
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const bc = beamConfigs[i % beamConfigs.length];
    const u = rng();
    const base = new THREE.Vector3().lerpVectors(bc.top, bc.bot, u);
    const spread = THREE.MathUtils.lerp(bc.rT, bc.rB, u) * 0.72;
    base.x += (rng() - 0.5) * spread;
    base.z += (rng() - 0.5) * spread;
    dustSeeds.push({ base, phase: rng() * Math.PI * 2, speed: 0.35 + rng() * 0.45 });
  }
  const dustGeom = new THREE.BufferGeometry();
  dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xfff0be,
    size: 0.065,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const dustPoints = new THREE.Points(dustGeom, dustMat);
  dustPoints.renderOrder = 7;
  group.add(dustPoints);

  // =========================================================================
  // 2. CEL-SHADED STEAM & SWEET-POTATO LEAF-PILE SMOKE PUFFS (11.4, 13.1, 13.3)
  // =========================================================================
  const puffGeom = new THREE.SphereGeometry(0.055, 8, 6);
  const steamPuffs = [];
  const allVaporSources = [
    ...interiorData.steamSources.map((s) => ({ ...s, count: 5, outdoor: false })),
    { pos: courtyardData.smokeSource, scale: 1.25, kind: 'smoke', count: 9, outdoor: true }
  ];
  for (const src of allVaporSources) {
    for (let k = 0; k < src.count; k++) {
      const mat = new THREE.MeshBasicMaterial({
        color: src.outdoor ? 0xe7ecf2 : 0xfaf7ef,
        transparent: true,
        opacity: 0.4,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(puffGeom, mat);
      mesh.renderOrder = 6;
      group.add(mesh);
      steamPuffs.push({
        mesh,
        mat,
        origin: src.pos,
        scale: src.scale,
        outdoor: src.outdoor,
        offset: k / src.count,
        wobble: rng() * Math.PI * 2
      });
    }
  }

  // =========================================================================
  // 3. FALLING MAPLE & GINKGO LEAVES, GUST LEAF-RAIN & STREAM DRIFT LEAVES (13.2, 13.3)
  // =========================================================================
  const mapleGeom = createMapleLeafGeometry(0.44);
  const ginkgoGeom = createGinkgoLeafGeometry(0.44);
  const mapleMat = createCelMaterial({ color: 0xe24a2b, translucency: 0.72, side: THREE.DoubleSide });
  const ginkgoMat = createCelMaterial({ color: 0xf6c22e, translucency: 0.76, side: THREE.DoubleSide });

  // Continuous gentle falling leaves (18 spinning maples + 18 rocking ginkgos)
  const fallingLeaves = [];
  const spawnAnchors = [
    [-2.2, 7.6, -4.8, false], // Sacred ginkgo
    [-1.4, 7.2, -3.6, false],
    [-2.8, 7.4, -3.9, false],
    [-10.6, 3.6, 10.2, true], // Front-left maple
    [10.4, 3.7, 10.1, true],  // Front-right maple
    [10.2, 4.1, 1.8, true],   // Mid-right maple
    [-10.6, 3.4, 3.9, true],  // Mid-left maple
    [-0.4, 6.2, 6.2, false]   // Over dessert pond!
  ];
  for (let i = 0; i < 36; i++) {
    const anc = spawnAnchors[i % spawnAnchors.length];
    const isMaple = anc[3];
    const mesh = new THREE.Mesh(isMaple ? mapleGeom : ginkgoGeom, isMaple ? mapleMat : ginkgoMat);
    group.add(mesh);
    fallingLeaves.push({
      mesh,
      isMaple,
      x0: anc[0] + (rng() - 0.5) * 3.2,
      y0: anc[1] + (rng() - 0.5) * 1.1,
      z0: anc[2] + (rng() - 0.5) * 3.2,
      period: 7.5 + rng() * 4.5,
      offset: rng(),
      phase: rng() * Math.PI * 2
    });
  }

  // Wind-Gust Golden Ginkgo Leaf-Rain Burst (28 golden fan leaves showering from Ginkgo crown during gusts!)
  const gustLeaves = [];
  for (let i = 0; i < 28; i++) {
    const mesh = new THREE.Mesh(ginkgoGeom, ginkgoMat);
    mesh.visible = false;
    group.add(mesh);
    gustLeaves.push({
      mesh,
      x0: -2.2 + (rng() - 0.5) * 4.2,
      y0: 6.4 + rng() * 2.6,
      z0: -4.8 + (rng() - 0.5) * 3.4,
      delay: (i / 28) * 0.42,
      speed: 0.9 + rng() * 0.45,
      phase: rng() * Math.PI * 2
    });
  }

  // Dedicated Pond-Impact Leaves that create synchronized water ripples (uRipple1..3) every 2.8 seconds!
  const pondImpactSpots = [
    [POND_CENTER.x - 0.85, POND_CENTER.y - 0.55],
    [POND_CENTER.x + 1.15, POND_CENTER.y + 0.25],
    [POND_CENTER.x - 0.25, POND_CENTER.y + 1.15]
  ];
  const pondImpactLeaves = pondImpactSpots.map(([px, pz], idx) => {
    const isM = idx === 1;
    const mesh = new THREE.Mesh(isM ? mapleGeom : ginkgoGeom, isM ? mapleMat : ginkgoMat);
    group.add(mesh);
    return { mesh, px, pz, isMaple: isM, idx };
  });

  // Stream-Drifting Leaves riding the stream down under the arched bridge into the Dessert Pond! (13.2)
  const streamLeaves = [];
  for (let i = 0; i < 5; i++) {
    const isM = i % 2 === 0;
    const mesh = new THREE.Mesh(isM ? mapleGeom : ginkgoGeom, isM ? mapleMat : ginkgoMat);
    group.add(mesh);
    streamLeaves.push({ mesh, offset: i / 5, phase: i * 1.3 });
  }

  // Subtle Gradually Accumulating Fallen Leaves on Moss, Steps & Roof Eave over time (13.2 慢慢积起来)
  const accumSpots = [
    [-1.6, 0.09, -1.4, false],
    [-0.5, 0.08, 1.2, false],
    [0.8, 0.08, 2.4, true],
    [7.5, 0.68, 1.55, true],
    [8.1, 1.44, -0.1, true],
    [-6.2, 3.65, -2.1, false],
    [-9.1, 0.93, -1.8, false],
    [-5.1, 0.10, 7.6, true],
    [4.4, 0.08, 5.8, false],
    [-3.4, 0.09, 3.2, false]
  ];
  const accumLeaves = accumSpots.map(([ax, ay, az, isM], idx) => {
    const mesh = new THREE.Mesh(isM ? mapleGeom : ginkgoGeom, isM ? mapleMat : ginkgoMat);
    mesh.position.set(ax, ay, az);
    mesh.rotation.set(-Math.PI / 2 + 0.06, 0, idx * 1.15);
    group.add(mesh);
    return { mesh, appearTime: 4.0 + idx * 7.2 };
  });

  // =========================================================================
  // 4. KOI SCHOOL IN DESSERT POND & GOLDFISH IN CERAMIC VAT (3.2, 7.2, 8.3, 13.6, 13.7)
  // =========================================================================
  const koiList = [];
  const koiConfigs = [
    // Shallow koi gliding right under the floating lime slices
    { r: 1.45, y: -0.14, speed: 0.34, phase: 0.0, kohaku: true, scale: 1.0 },
    { r: 1.85, y: -0.16, speed: -0.29, phase: 1.6, kohaku: false, scale: 0.95 },
    { r: 1.15, y: -0.13, speed: 0.38, phase: 3.1, kohaku: true, scale: 0.88 },
    { r: 2.15, y: -0.18, speed: 0.26, phase: 4.5, kohaku: true, scale: 1.05 },
    // Mid-depth koi swimming across the front jelly cutaway so they shine through the cross-section!
    { r: 1.85, y: -0.42, speed: 0.31, phase: 0.8, kohaku: true, scale: 1.02, frontBias: true },
    { r: 1.55, y: -0.58, speed: -0.27, phase: 2.4, kohaku: false, scale: 0.96, frontBias: true },
    { r: 2.05, y: -0.34, speed: 0.24, phase: 5.1, kohaku: true, scale: 0.90, frontBias: true }
  ];
  koiConfigs.forEach((kc, idx) => {
    const mesh = buildKoiMesh(kc.kohaku, rng);
    mesh.scale.setScalar(kc.scale);
    group.add(mesh);
    koiList.push({ ...kc, mesh, idx, scatterAmt: 0 });
  });

  // 3 Vermilion Goldfish + 2 Tiny Floating Leaves in the Bonsai Ceramic Vat (8.3 & 13.1)
  const goldfishList = [];
  const goldfishMat = createCelMaterial({ color: 0xf05323, rimStrength: 0.35 });
  for (let g = 0; g < 3; g++) {
    const gf = new THREE.Group();
    const gBody = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), goldfishMat);
    gBody.scale.set(0.8, 0.8, 1.7);
    const gTail = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.055, 4), goldfishMat);
    gTail.rotation.x = Math.PI / 2;
    gTail.position.z = -0.055;
    gf.add(gBody, gTail);
    group.add(gf);
    goldfishList.push({ mesh: gf, tail: gTail, phase: (g / 3) * Math.PI * 2 });
  }
  for (let vl = 0; vl < 2; vl++) {
    const vLeaf = new THREE.Mesh(mapleGeom, mapleMat);
    vLeaf.scale.setScalar(0.38);
    vLeaf.rotation.set(-Math.PI / 2, 0, vl * 2.1);
    vLeaf.position.set(
      courtyardData.goldfishVatWorld.x + (vl === 0 ? -0.11 : 0.12),
      courtyardData.goldfishVatWorld.y + 0.095,
      courtyardData.goldfishVatWorld.z + (vl === 0 ? 0.08 : -0.09)
    );
    group.add(vLeaf);
  }

  // =========================================================================
  // 5. POND TURTLE, RED DRAGONFLY, STUDIO CAT, WHITE FOX, SPARROWS & CROW
  // =========================================================================
  const turtle = buildTurtleMesh();
  group.add(turtle);
  const turtleAltLime = new THREE.Vector3(POND_CENTER.x + 1.75, 0.10, POND_CENTER.y + 1.35);

  const dragonfly = buildDragonflyMesh();
  group.add(dragonfly);

  const cat = buildStudioCatMesh();
  group.add(cat);

  const whiteFox = buildWhiteFoxMesh();
  group.add(whiteFox);

  const sparrows = [];
  const sparrowPerches = [
    shrineData.toriiPerchSpot.clone(),
    shrineData.lanternPerchSpot.clone(),
    new THREE.Vector3(9.48, 2.68, -0.15),
    shrineData.chozuDrinkSpot.clone()
  ];
  for (let s = 0; s < 4; s++) {
    const sp = buildSparrowMesh();
    group.add(sp);
    sparrows.push({ mesh: sp, seed: s, fleeFactor: 0 });
  }

  const crow = buildCrowMesh();
  group.add(crow);

  // Cat Patrol Waypoints (Two Distinct Routes per 13.6 "每趟路线不同"!)
  const catHome = interiorData.catSleepHome.clone();
  const catRouteA = [
    catHome,
    new THREE.Vector3(-8.45, 0.955, -3.35),
    new THREE.Vector3(-7.65, 0.91, -2.15), // Engawa pause
    new THREE.Vector3(-7.65, 0.12, -0.25), // Bottom of steps
    new THREE.Vector3(-7.85, 0.10, 3.45),  // West garden stepping stones
    new THREE.Vector3(-3.85, 0.10, 7.25)   // West pond bank watching koi!
  ];
  const catRouteB = [
    catHome,
    new THREE.Vector3(-8.15, 0.955, -3.25),
    new THREE.Vector3(-7.55, 0.91, -1.95), // Engawa
    new THREE.Vector3(-7.65, 0.12, -0.25),
    new THREE.Vector3(-4.25, 0.10, 4.35),  // Central courtyard path
    new THREE.Vector3(-1.35, 0.10, 5.55)   // Rear pond bank near lime stepping stones!
  ];
  const catCurveA = new THREE.CatmullRomCurve3(catRouteA);
  const catCurveB = new THREE.CatmullRomCurve3(catRouteB);

  const rippleSlots = [
    globalToonUniforms.uRipple1.value,
    globalToonUniforms.uRipple2.value,
    globalToonUniforms.uRipple3.value
  ];

  // =========================================================================
  // DETERMINISTIC FRAME UPDATE: pure/smooth evaluation from (simTime, cameraPos)
  // =========================================================================
  function update(simTime, cameraPos) {
    globalToonUniforms.uTime.value = simTime;

    // 1. Wind Gust & Passing Cloud Shadow Schedules
    const gust = evaluateWindGust(simTime);
    globalToonUniforms.uWindWaveX.value = gust.waveX;
    globalToonUniforms.uWindAmp.value = gust.amp;

    const cloud = evaluateCloudShadow(simTime);
    globalToonUniforms.uCloudCenter.value.set(cloud.cx, cloud.cz);
    globalToonUniforms.uCloudStrength.value = cloud.strength;

    // Modulate sun light & warm lantern glow when cloud covers the studio (-8.7, -6.0)
    const studioCloudDist = Math.hypot((-8.7 - cloud.cx) * 0.085, (-6.0 - cloud.cz) * 0.11);
    const studioCloudCover = cloud.strength * (1.0 - THREE.MathUtils.smoothstep(studioCloudDist, 0.25, 1.25));
    if (sunLight) {
      sunLight.intensity = THREE.MathUtils.lerp(7.2, 3.3, cloud.strength * 0.78);
    }
    sharedMats.warmPaperGlow.emissiveIntensity = THREE.MathUtils.lerp(0.45, 1.15, studioCloudCover);

    // 2. Star-Globe 4-Ring Rotation, Coplanar Alignment Flash (every 24s at t = 0, 24, 48, 72!) & Moons (13.5)
    const alignPeriod = 24.0;
    const tau = simTime / alignPeriod;
    const rings = interiorData.starRings;
    rings[0].rotation.set(Math.PI * 1.0 * tau, Math.PI * 2.0 * tau, 0);
    rings[1].rotation.set(-Math.PI * 2.0 * tau, 0, Math.PI * 1.0 * tau);
    rings[2].rotation.set(0, -Math.PI * 2.0 * tau, -Math.PI * 2.0 * tau);
    rings[3].rotation.set(Math.PI * 3.0 * tau, Math.PI * 2.0 * tau, 0);

    // Distance to nearest exact integer multiple of 24s (especially t = 24, 48, 72s)
    const alignPhase = simTime % alignPeriod;
    const pulseAge = alignPhase; // 0..24s since last alignment
    let alignFlash = 0.0;
    if (simTime > 1.5 && pulseAge < 2.6) {
      alignFlash = Math.sin(Math.min(pulseAge / 0.65, 1.0) * Math.PI * 0.5) * Math.exp(-pulseAge * 1.25);
      const expandR = 0.28 + (pulseAge / 2.6) * 1.45;
      interiorData.pulseRing.scale.setScalar(expandR);
      interiorData.pulseRing.material.opacity = (1.0 - pulseAge / 2.6) * 0.92;
      interiorData.pulseRing.rotation.y = simTime * 0.6;
    } else {
      interiorData.pulseRing.material.opacity = 0.0;
    }

    const breathGlow = 1.0 + Math.sin(simTime * 1.35) * 0.12 + alignFlash * 1.15;
    globalToonUniforms.uStarGlow.value = breathGlow;
    globalToonUniforms.uStarRot.value = simTime * 0.14;
    interiorData.starHalo.scale.setScalar(1.0 + alignFlash * 0.35 + Math.sin(simTime * 1.35) * 0.04);
    interiorData.starHalo.material.opacity = 0.22 + studioCloudCover * 0.12 + alignFlash * 0.28;
    interiorData.starLight.intensity = 1.35 + studioCloudCover * 0.95 + alignFlash * 1.4;

    for (const m of interiorData.starMoons) {
      m.pivot.rotation.set(m.tilt, simTime * m.speed, m.tilt * 0.5);
    }
    interiorData.stardustCloud.rotation.y = simTime * 0.18;
    interiorData.stardustCloud.rotation.x = Math.sin(simTime * 0.25) * 0.12;

    // 3. Indoor Micro-Dynamics: Ceiling Fan, Pendulum Clock, Planetary Mobile, Wind-Lifted Sketch & Notebook
    interiorData.ceilingFan.rotation.y = simTime * 0.85;
    interiorData.clockPendulum.rotation.z = Math.sin(simTime * Math.PI * 1.5) * 0.22;
    interiorData.planetMobile.rotation.y = simTime * 0.28;

    // Local gust arriving at the studio (X ~ -8 .. -10.5) lifts sketch corner & flips notebook page! (13.3)
    const studioGustDist = Math.abs(-8.5 - gust.waveX);
    const studioGust = gust.amp * Math.exp(-studioGustDist * studioGustDist * 0.045);
    interiorData.liftingSketchCorner.rotation.z =
      0.04 + Math.sin(simTime * 2.2) * 0.02 + studioGust * (0.68 + Math.sin(simTime * 11.0) * 0.18);
    // Smooth page turn across [0 .. -2.75 rad] when gust hits study desk!
    const deskGustDist = Math.abs(-10.5 - gust.waveX);
    const deskGust = gust.amp * Math.exp(-deskGustDist * deskGustDist * 0.05);
    interiorData.flippingNotebookPage.rotation.z =
      -0.05 - THREE.MathUtils.clamp(deskGust * 1.45, 0, 1) * 2.65;

    // 4. Spatially Propagated Sway Items (Chōchin, Shide, Ema, Flags, Persimmons, Dried Flowers, Bouquets, Wind Chime)
    for (const item of swayItems) {
      const dx = item.worldX - gust.waveX;
      const localGust = gust.amp * Math.exp(-dx * dx * 0.055);
      const amp = item.amp * (0.22 + localGust * 2.35);
      const freq = item.kind === 'ema' || item.kind === 'windchime' ? 4.4 + localGust * 3.5 : 2.1 + localGust * 1.8;
      const s1 = Math.sin(simTime * freq + item.phase);
      const s2 = Math.cos(simTime * (freq * 0.78) + item.phase * 1.3);
      if (item.kind === 'flag') {
        item.obj.rotation.y = item.baseRotY + s1 * amp + localGust * 0.45;
        item.obj.rotation.z = item.baseRotZ + s2 * amp * 0.35;
      } else {
        item.obj.rotation.z = item.baseRotZ - localGust * item.amp * 1.4 + s1 * amp;
        item.obj.rotation.x = item.baseRotX + s2 * amp * 0.55;
      }
    }

    // 5. Pinwheels (Sequential Spin-Up along Rack during Gusts; Intermittent Spin-and-Stop Otherwise! 13.1 & 13.3)
    for (const pw of courtyardData.pinwheels) {
      const dx = pw.worldX - gust.waveX;
      const localGust = gust.amp * Math.exp(-dx * dx * 0.14);
      // Intermittent breeze window per pinwheel when no gust
      const breezeCycle = Math.sin(simTime * 0.55 + pw.colIndex * 1.1 + pw.rowIndex * 0.8);
      const gentleSpin = Math.max(0, breezeCycle - 0.15) * 3.2;
      // Integrated smooth phase + sequential gust spin
      const gustPhaseBoost = gust.active
        ? THREE.MathUtils.clamp((gust.waveX < pw.worldX ? pw.worldX - gust.waveX : 0) * 1.6, 0, 18.0)
        : 0;
      pw.rotor.rotation.z = pw.angle + simTime * 0.6 + Math.sin(simTime * 0.55 + pw.colIndex) * gentleSpin + gustPhaseBoost + localGust * 2.5;
    }

    // 6. Pampas Grass Bowing Together in Wind Gusts (13.3 芒草成片伏倒) & Forest Mist Drift
    for (const pam of courtyardData.pampasPlumes) {
      const dx = pam.worldX - gust.waveX;
      const localGust = gust.amp * Math.exp(-dx * dx * 0.05);
      pam.obj.rotation.z = localGust * 0.52 + Math.sin(simTime * 1.7 + pam.phase) * (0.04 + localGust * 0.14);
      pam.obj.rotation.x = Math.cos(simTime * 1.3 + pam.phase) * 0.03;
    }
    for (const m of courtyardData.mistMeshes) {
      m.mesh.position.x = m.baseX + Math.sin(simTime * 0.16 + m.phase) * 0.75;
    }

    // 7. Shishi-odoshi Bamboo Water Rocker Cycle (13.1 竹筒水器: 蓄水、翻倒、敲石、回位)
    const shishiCycle = 9.0;
    const st = simTime % shishiCycle;
    let shishiAngle = 0.22; // resting up toward feed pipe
    if (st < 6.6) {
      // Filling slowly: center of gravity shifts gently
      shishiAngle = THREE.MathUtils.lerp(0.24, 0.04, st / 6.6);
    } else if (st < 7.15) {
      // Tips down to dump water!
      const u = (st - 6.6) / 0.55;
      shishiAngle = THREE.MathUtils.lerp(0.04, -0.62, u * u);
    } else if (st < 7.65) {
      // Swings back & strikes stone with crisp knock!
      const u = (st - 7.15) / 0.50;
      shishiAngle = THREE.MathUtils.lerp(-0.62, 0.28, u);
    } else if (st < 8.1) {
      // Subtle rebound bounce after hitting stone
      const u = (st - 7.65) / 0.45;
      shishiAngle = 0.24 - Math.sin(u * Math.PI) * 0.08;
    } else {
      shishiAngle = 0.24;
    }
    courtyardData.shishiPivot.rotation.z = shishiAngle;

    // 8. Floating Fruit Slices & Leaves on Dessert Pond Surface
    for (const fi of pondData.floatingItems) {
      fi.obj.position.y = fi.baseY + Math.sin(simTime * 1.65 + fi.phase) * fi.amp;
      fi.obj.rotation.z = Math.sin(simTime * 1.2 + fi.phase) * 0.035;
    }

    // 9. Sunbeam Dust Motes & Steam/Smoke Puffs
    const dAttr = dustGeom.attributes.position;
    for (let i = 0; i < dustCount; i++) {
      const ds = dustSeeds[i];
      dAttr.setXYZ(
        i,
        ds.base.x + Math.sin(simTime * ds.speed + ds.phase) * 0.22,
        ds.base.y + Math.cos(simTime * ds.speed * 0.8 + ds.phase) * 0.18,
        ds.base.z + Math.sin(simTime * ds.speed * 0.9 - ds.phase) * 0.22
      );
    }
    dAttr.needsUpdate = true;
    dustMat.opacity = 0.68 * (1.0 - cloud.strength * 0.72);

    const smokeGustDist = Math.abs(courtyardData.smokeSource.x - gust.waveX);
    const smokeGust = gust.amp * Math.exp(-smokeGustDist * smokeGustDist * 0.05);
    for (const sp of steamPuffs) {
      const age = (simTime * (sp.outdoor ? 0.34 : 0.48) + sp.offset) % 1.0;
      const h = age * (sp.outdoor ? 1.45 : 0.52);
      const windLean = sp.outdoor ? -(0.12 + smokeGust * 1.35) * age : 0.0;
      sp.mesh.position.set(
        sp.origin.x + windLean + Math.sin(simTime * 1.8 + sp.wobble + age * 4.0) * 0.045 * sp.scale,
        sp.origin.y + h,
        sp.origin.z + Math.cos(simTime * 1.5 + sp.wobble) * 0.035 * sp.scale
      );
      const sc = sp.scale * (0.45 + age * 1.35);
      sp.mesh.scale.setScalar(sc);
      sp.mat.opacity = Math.sin(age * Math.PI) * (sp.outdoor ? 0.36 : 0.28);
    }

    // 10. Falling Leaves (Spinning Maples vs Pendulum-Rocking Ginkgos), Gust Leaf-Rain, Pond Ripples & Stream Leaves
    for (const lf of fallingLeaves) {
      const u = (simTime / lf.period + lf.offset) % 1.0;
      const y = THREE.MathUtils.lerp(lf.y0, 0.09, u);
      const windDrift = gust.active ? -gust.amp * u * 1.4 : -u * 0.35;
      if (lf.isMaple) {
        // Maple leaf spins/helicopters as it spirals downward!
        const spiralR = 0.24 * (1.0 - u * 0.3);
        lf.mesh.position.set(
          lf.x0 + windDrift + Math.cos(simTime * 2.8 + lf.phase) * spiralR,
          y,
          lf.z0 + Math.sin(simTime * 2.8 + lf.phase) * spiralR
        );
        lf.mesh.rotation.set(0.45, simTime * 4.2 + lf.phase, Math.sin(simTime * 2.8) * 0.35);
      } else {
        // Ginkgo leaf rocks left-and-right like a gentle pendulum!
        const swing = Math.sin(simTime * 3.1 + lf.phase);
        lf.mesh.position.set(
          lf.x0 + windDrift + swing * 0.36,
          y,
          lf.z0 + Math.cos(simTime * 1.7 + lf.phase) * 0.16
        );
        lf.mesh.rotation.set(0.35, lf.phase, swing * 0.72);
      }
    }

    // Golden Ginkgo Leaf-Rain during Wind Gusts
    const ginkgoGustActive = gust.active && gust.progress > 0.22;
    for (const gl of gustLeaves) {
      if (!ginkgoGustActive) {
        gl.mesh.visible = false;
        continue;
      }
      const localU = (gust.progress - 0.22) / 0.78 - gl.delay;
      if (localU < 0 || localU > 1.0) {
        gl.mesh.visible = false;
        continue;
      }
      gl.mesh.visible = true;
      const fallT = Math.min(localU * gl.speed * 1.35, 1.0);
      const swing = Math.sin(simTime * 4.2 + gl.phase);
      gl.mesh.position.set(
        gl.x0 - fallT * 2.4 + swing * 0.32,
        THREE.MathUtils.lerp(gl.y0, 0.10, fallT),
        gl.z0 + Math.cos(simTime * 2.4 + gl.phase) * 0.25
      );
      gl.mesh.rotation.set(0.3, gl.phase + fallT * 2.0, swing * 0.78);
    }

    // Pond-Landing Leaves & Synchronized Ripple Rings (uRipple1..3)
    let activeRippleTarget = null;
    pondImpactLeaves.forEach((pl) => {
      const cycle = 8.4;
      const phaseTime = (simTime + pl.idx * 2.8) % cycle;
      const impactStart = simTime - phaseTime + 3.2; // exact simTime when this leaf hits water!
      if (phaseTime < 3.2) {
        // Falling toward pond surface
        const u = phaseTime / 3.2;
        const swing = Math.sin(simTime * 3.0 + pl.idx);
        pl.mesh.visible = true;
        pl.mesh.position.set(
          pl.px + (1.0 - u) * 0.55 + swing * 0.18 * (1.0 - u),
          THREE.MathUtils.lerp(4.6, 0.075, u),
          pl.pz - (1.0 - u) * 0.35
        );
        pl.mesh.rotation.set(0.35 * (1.0 - u) - Math.PI / 2 * u, pl.idx, swing * 0.5 * (1.0 - u));
      } else if (phaseTime < 7.4) {
        // Floating on water after impact & triggering expanding shader ripple!
        const floatAge = phaseTime - 3.2;
        pl.mesh.visible = true;
        pl.mesh.position.set(pl.px - floatAge * 0.05, 0.074 + Math.sin(simTime * 1.8) * 0.01, pl.pz + floatAge * 0.04);
        pl.mesh.rotation.set(-Math.PI / 2, 0, pl.idx + floatAge * 0.15);
        rippleSlots[pl.idx].set(pl.px, pl.pz, impactStart, 1.0);
        if (floatAge < 2.2) {
          activeRippleTarget = { x: pl.px, z: pl.pz };
        }
      } else {
        pl.mesh.visible = false;
      }
    });

    // Stream-Drifting Leaves riding down through Shishi-odoshi & Arched Bridge into Pond
    for (const sl of streamLeaves) {
      const u = (simTime * 0.075 + sl.offset) % 1.0;
      if (u < 0.88) {
        const streamT = u / 0.88;
        const pt = getStreamPoint(streamT);
        const nextPt = getStreamPoint(Math.min(streamT + 0.03, 1.0));
        sl.mesh.position.set(pt.x + Math.sin(simTime * 2.2 + sl.phase) * 0.08, -0.01, pt.y);
        sl.mesh.rotation.set(-Math.PI / 2, 0, Math.atan2(nextPt.x - pt.x, nextPt.y - pt.y) + simTime * 0.5);
      } else {
        // Enters rear of Dessert Pond and drifts gently outward
        const pondU = (u - 0.88) / 0.12;
        const entry = getStreamPoint(1.0);
        sl.mesh.position.set(entry.x - pondU * 0.55, 0.072, entry.y + pondU * 1.25);
        sl.mesh.rotation.set(-Math.PI / 2, 0, sl.phase + pondU);
      }
    }

    // Progressive leaf accumulation
    for (const al of accumLeaves) {
      const vis = THREE.MathUtils.clamp((simTime - al.appearTime) / 1.5, 0, 1);
      al.mesh.visible = vis > 0.01;
      al.mesh.scale.setScalar(0.3 + 0.7 * vis);
    }

    // 11. Koi Fish School (curious leaf-nudge + viewer proximity scatter & regroup! 13.6 & 13.7)
    const pondWorld3 = new THREE.Vector3(POND_CENTER.x, 0.0, POND_CENTER.y);
    const camToPond = cameraPos ? cameraPos.distanceTo(pondWorld3) : 99.0;
    const koiScatterTarget = camToPond < 4.4 ? THREE.MathUtils.clamp((4.4 - camToPond) / 2.2, 0, 1) : 0;

    for (const k of koiList) {
      k.scatterAmt = THREE.MathUtils.lerp(k.scatterAmt, koiScatterTarget, 0.12);
      const a = simTime * k.speed + k.phase;
      let lx;
      let lz;
      if (k.frontBias) {
        // Figure-8 / arc near front jelly cross-section (Z_local = 1.4 .. 2.25) so clearly visible through cutaway!
        lx = Math.sin(a) * 1.85;
        lz = 1.82 + Math.cos(a * 2.0) * 0.34;
      } else {
        const rad = k.r + Math.sin(simTime * 0.45 + k.idx) * 0.28 + k.scatterAmt * 0.85;
        lx = Math.cos(a) * rad;
        lz = Math.sin(a) * rad * 0.82 - 0.15;
      }

      // Gently nudge toward recent leaf ripple if nearby and not scattering
      if (activeRippleTarget && k.scatterAmt < 0.2 && !k.frontBias && k.idx % 2 === 0) {
        const rx = activeRippleTarget.x - POND_CENTER.x;
        const rz = activeRippleTarget.z - POND_CENTER.y;
        lx = THREE.MathUtils.lerp(lx, rx, 0.24);
        lz = THREE.MathUtils.lerp(lz, rz, 0.24);
      }

      // Clamp safely inside pond bowl & behind front cross-section plane (Z_local <= 2.38)
      const rNow = Math.hypot(lx, lz);
      if (rNow > POND_WATER_R - 0.38) {
        const sc = (POND_WATER_R - 0.38) / rNow;
        lx *= sc;
        lz *= sc;
      }
      lz = Math.min(lz, 2.34);

      const dtLook = 0.06;
      const aNext = (simTime + dtLook) * k.speed + k.phase;
      const nx = k.frontBias ? Math.sin(aNext) * 1.85 : Math.cos(aNext) * k.r;
      const nz = k.frontBias ? 1.82 + Math.cos(aNext * 2.0) * 0.34 : Math.sin(aNext) * k.r * 0.82 - 0.15;

      k.mesh.position.set(POND_CENTER.x + lx, k.y + Math.sin(simTime * 1.4 + k.idx) * 0.02, POND_CENTER.y + lz);
      k.mesh.rotation.y = Math.atan2(nx - lx, nz - lz);
      const tailFreq = 6.5 + k.scatterAmt * 5.0;
      k.mesh.userData.tailPivot.rotation.y = Math.sin(simTime * tailFreq + k.idx) * 0.42;
    }

    // Goldfish in Ceramic Vat
    for (const gf of goldfishList) {
      const ga = simTime * 0.75 + gf.phase;
      const gr = 0.16;
      gf.mesh.position.set(
        courtyardData.goldfishVatWorld.x + Math.cos(ga) * gr,
        courtyardData.goldfishVatWorld.y,
        courtyardData.goldfishVatWorld.z + Math.sin(ga) * gr
      );
      gf.mesh.rotation.y = -ga;
      gf.tail.rotation.y = Math.sin(simTime * 7.5 + gf.phase) * 0.38;
    }

    // 12. Pond Turtle (basks on lime slice, occasionally slips into water & climbs onto another lime slice! 13.6)
    const turtleCycle = 44.0;
    const tt = simTime % turtleCycle;
    const homeL = pondData.turtleHomeWorld;
    if (tt < 16.0) {
      turtle.position.set(homeL.x, homeL.y + Math.sin(simTime * 1.65 + 2.0) * 0.015, homeL.z);
      turtle.rotation.set(0, 0.55, 0);
      turtle.userData.head.position.z = 0.17 + Math.sin(simTime * 1.2) * 0.01;
    } else if (tt < 24.0) {
      // Slides off into water and swims under surface to alternate lime slice
      const u = (tt - 16.0) / 8.0;
      turtle.position.lerpVectors(homeL, turtleAltLime, THREE.MathUtils.smoothstep(u, 0, 1));
      turtle.position.y = homeL.y - Math.sin(u * Math.PI) * 0.24;
      turtle.rotation.y = Math.atan2(turtleAltLime.x - homeL.x, turtleAltLime.z - homeL.z);
      turtle.rotation.x = Math.sin(u * Math.PI * 2) * 0.18;
    } else if (tt < 36.0) {
      turtle.position.set(turtleAltLime.x, turtleAltLime.y + Math.sin(simTime * 1.65 + 4.7) * 0.014, turtleAltLime.z);
      turtle.rotation.set(0, -0.75, 0);
    } else {
      const u = (tt - 36.0) / 8.0;
      turtle.position.lerpVectors(turtleAltLime, homeL, THREE.MathUtils.smoothstep(u, 0, 1));
      turtle.position.y = homeL.y - Math.sin(u * Math.PI) * 0.24;
      turtle.rotation.y = Math.atan2(homeL.x - turtleAltLime.x, homeL.z - turtleAltLime.z);
      turtle.rotation.x = Math.sin(u * Math.PI * 2) * 0.18;
    }

    // 13. Red Dragonfly (darts & hovers between Pond Lime Slice, Pampas Plume & Shishi-odoshi Tip! 13.6)
    const dfPerches = [
      pondData.dragonflyLimeWorld,
      new THREE.Vector3(-4.15, 0.86, 6.65),
      courtyardData.shishiTipWorld,
      new THREE.Vector3(POND_CENTER.x - 0.35, 0.42, POND_CENTER.y - 0.65)
    ];
    const dfSegDur = 7.0;
    const dfIdx = Math.floor(simTime / dfSegDur) % dfPerches.length;
    const dfNextIdx = (dfIdx + 1) % dfPerches.length;
    const dfLocal = (simTime % dfSegDur) / dfSegDur;
    let dfFlying = false;
    // Avoid staying on Shishi-odoshi right when it tips (st in [6.3, 8.0])
    const onTippingShishi = dfIdx === 2 && st > 6.1 && st < 8.1;
    if (dfLocal < 0.56 && !onTippingShishi && dfIdx !== 3) {
      // Perched cleanly
      const p = dfPerches[dfIdx];
      dragonfly.position.set(p.x, p.y + 0.03, p.z);
      dragonfly.rotation.set(0, dfIdx * 1.4, 0);
    } else {
      dfFlying = true;
      const flyU = onTippingShishi ? 0.5 : dfIdx === 3 ? dfLocal : (dfLocal - 0.56) / 0.44;
      const pA = dfPerches[dfIdx];
      const pB = dfPerches[dfNextIdx];
      dragonfly.position.lerpVectors(pA, pB, THREE.MathUtils.smoothstep(flyU, 0, 1));
      dragonfly.position.y += Math.sin(flyU * Math.PI) * 0.48 + Math.sin(simTime * 6.5) * 0.05;
      dragonfly.position.x += Math.sin(simTime * 3.8) * 0.14;
      dragonfly.rotation.y = Math.atan2(pB.x - pA.x, pB.z - pA.z);
    }
    const wingAmp = dfFlying ? 0.52 : 0.06;
    const wingFreq = dfFlying ? 42.0 : 3.5;
    for (const w of dragonfly.userData.wings) {
      w.pivot.rotation.z = w.side * Math.sin(simTime * wingFreq + w.row * 1.2) * wingAmp;
    }

    // 14. Studio Cat: Naps on Zabuton (looks up at camera when viewed!), Stretches & Walks Alternate Pond Routes (13.6 & 13.7)
    // Cycle 56s: [0..26s] napping on cushion (note: tour Shot 13 is at 75..80.5s -> 75 % 56 = 19.0..24.5s, so cat IS on cushion & looks right at camera!),
    // [26..28.5s] waking & stretching, [28.5..41s] strolling out to pond, [41..46s] watching koi & batting leaves, [46..56s] trotting home!
    const catCycle = 56.0;
    const ct = simTime % catCycle;
    const routeIndex = Math.floor(simTime / catCycle) % 2;
    const catCurve = routeIndex === 0 ? catCurveA : catCurveB;
    const cd = cat.userData;

    if (ct < 26.0) {
      // Cozy curled nap on cushion
      cat.position.copy(catHome);
      cat.rotation.set(0, 0.45, 0);
      cd.bodyGroup.scale.set(1.0, 0.86 + Math.sin(simTime * 1.9) * 0.025, 0.94);
      cd.pawFL.rotation.x = -0.9;
      cd.pawFR.rotation.x = -0.9;
      cd.pawBL.rotation.x = 0.8;
      cd.pawBR.rotation.x = 0.8;
      cd.tailPivot.rotation.y = 0.85 + Math.sin(simTime * 1.6) * 0.12;

      // Viewer proximity check: if camera approaches (< 4.3m), cat lifts head & gazes toward camera! (13.7 & tour Shot 13)
      const camDist = cameraPos ? cameraPos.distanceTo(catHome) : 99.0;
      if (camDist < 4.35) {
        const lookLocal = cameraPos.clone().sub(catHome);
        const worldYaw = Math.atan2(lookLocal.x, lookLocal.z) - cat.rotation.y;
        const clampedYaw = THREE.MathUtils.clamp(((worldYaw + Math.PI) % (Math.PI * 2)) - Math.PI, -1.05, 1.05);
        cd.headGroup.rotation.set(-0.28, clampedYaw, 0.08);
      } else {
        cd.headGroup.rotation.set(0.28, -0.35, -0.15);
      }
    } else if (ct < 28.5) {
      // Stands up & arches back in a big cat stretch!
      const u = (ct - 26.0) / 2.5;
      const stretch = Math.sin(u * Math.PI);
      cat.position.copy(catHome);
      cat.rotation.set(0, 0.65, 0);
      cd.bodyGroup.scale.set(1.0, 1.0 + stretch * 0.16, 1.0 + stretch * 0.12);
      cd.headGroup.rotation.set(-0.22 * stretch, 0, 0);
      cd.pawFL.rotation.x = -0.55 * stretch;
      cd.pawFR.rotation.x = -0.55 * stretch;
      cd.pawBL.rotation.x = 0.35 * stretch;
      cd.pawBR.rotation.x = 0.35 * stretch;
      cd.tailPivot.rotation.x = 0.45 * stretch;
    } else if (ct < 41.0) {
      // Walks out onto engawa and down to the pond!
      const u = THREE.MathUtils.clamp((ct - 28.5) / 12.5, 0, 0.999);
      const pt = catCurve.getPoint(u);
      const tan = catCurve.getTangent(u);
      cat.position.copy(pt);
      cat.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      cd.bodyGroup.scale.set(1, 1, 1);
      const stride = Math.sin(simTime * 8.5) * 0.55;
      cd.pawFL.rotation.x = stride;
      cd.pawBR.rotation.x = stride;
      cd.pawFR.rotation.x = -stride;
      cd.pawBL.rotation.x = -stride;
      cd.headGroup.rotation.set(-0.08, Math.sin(simTime * 1.8) * 0.18, 0);
      cd.tailPivot.rotation.set(0.3, Math.sin(simTime * 3.5) * 0.25, 0);
    } else if (ct < 46.0) {
      // Sits at pond edge watching koi & batting its front right paw upward at falling leaves!
      const endPt = catCurve.getPoint(1.0);
      cat.position.copy(endPt);
      cat.rotation.set(0, Math.atan2(POND_CENTER.x - endPt.x, POND_CENTER.y - endPt.z), 0);
      cd.pawFL.rotation.x = 0;
      cd.pawBL.rotation.x = 0.65;
      cd.pawBR.rotation.x = 0.65;
      const bat = Math.max(0, Math.sin((ct - 41.0) * 3.4));
      cd.pawFR.rotation.x = -1.25 * bat;
      cd.headGroup.rotation.set(-0.35 * bat + 0.15, Math.sin(simTime * 2.4) * 0.22, 0);
      cd.tailPivot.rotation.y = Math.sin(simTime * 4.2) * 0.35;
    } else {
      // Trots back home into the studio
      const u = THREE.MathUtils.clamp(1.0 - (ct - 46.0) / 10.0, 0.001, 1.0);
      const pt = catCurve.getPoint(u);
      const tan = catCurve.getTangent(u).negate();
      cat.position.copy(pt);
      cat.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      const stride = Math.sin(simTime * 8.5) * 0.55;
      cd.pawFL.rotation.x = stride;
      cd.pawBR.rotation.x = stride;
      cd.pawFR.rotation.x = -stride;
      cd.pawBL.rotation.x = -stride;
      cd.headGroup.rotation.set(0, 0, 0);
    }

    // 15. White Inari Fox: Appears under mini Inari torii, sits quietly, hides behind torii pillar if camera approaches! (13.6 & 13.7)
    const foxSpot = shrineData.inariFoxSpot;
    const foxCycle = 38.0;
    const ft = (simTime + 24.0) % foxCycle; // Visible during tour Shot 3 (t = 14.5..20.5 -> ft = 0.5..6.5)!
    if (ft < 22.0) {
      whiteFox.visible = true;
      const fadeWalk = ft < 2.2 ? 1.0 - ft / 2.2 : ft > 19.8 ? (ft - 19.8) / 2.2 : 0.0;
      const camFoxDist = cameraPos ? cameraPos.distanceTo(foxSpot) : 99.0;
      const shyHide = camFoxDist < 3.6 ? THREE.MathUtils.clamp((3.6 - camFoxDist) / 1.4, 0, 1) : 0.0;
      const totalHide = Math.max(fadeWalk, shyHide);

      whiteFox.position.set(
        foxSpot.x + totalHide * 0.62,
        foxSpot.y,
        foxSpot.z - totalHide * 0.48
      );
      whiteFox.rotation.y = -0.45 - shyHide * 0.7;
      whiteFox.userData.headPivot.rotation.y =
        shyHide > 0.1 ? -0.55 : Math.sin(simTime * 1.1) * 0.22;
      whiteFox.userData.tailPivot.rotation.y = Math.sin(simTime * 1.7) * 0.24;
    } else {
      whiteFox.visible = false;
    }

    // 16. Flock of 4 Sparrows (hop, drink at Chōzuya, fly off together on Wind Gust or Camera Approach! 13.6 & 13.7) & Sky Crow
    const gustFlee = gust.amp > 0.32 ? THREE.MathUtils.clamp((gust.amp - 0.32) * 2.2, 0, 1) : 0;
    sparrows.forEach((sp, idx) => {
      const segDur = 11.0;
      const slot = Math.floor((simTime + idx * 2.75) / segDur);
      const localU = ((simTime + idx * 2.75) % segDur) / segDur;
      const p0 = sparrowPerches[(slot + idx) % sparrowPerches.length];
      const p1 = sparrowPerches[(slot + idx + 1) % sparrowPerches.length];

      const camBirdDist = cameraPos ? cameraPos.distanceTo(p0) : 99.0;
      const camScare = camBirdDist < 3.3 ? THREE.MathUtils.clamp((3.3 - camBirdDist) / 1.5, 0, 1) : 0;
      const flee = Math.max(gustFlee, camScare);
      sp.fleeFactor = THREE.MathUtils.lerp(sp.fleeFactor, flee, 0.16);

      let flying = false;
      if (sp.fleeFactor > 0.12) {
        flying = true;
        const flyOut = sp.fleeFactor;
        sp.mesh.position.set(
          p0.x + (idx - 1.5) * 0.8 * flyOut,
          p0.y + flyOut * 3.2 + Math.sin(simTime * 7.0 + idx) * 0.12,
          p0.z - flyOut * 2.6
        );
        sp.mesh.rotation.y = Math.PI + (idx - 1.5) * 0.25;
      } else if (localU < 0.72) {
        // Perched (hopping or drinking if on Chōzuya spot index 3!)
        const isChozu = (slot + idx) % sparrowPerches.length === 3;
        const hop = Math.abs(Math.sin(simTime * 4.5 + idx * 2.0)) * 0.03;
        sp.mesh.position.set(p0.x + (idx % 2) * 0.14, p0.y + hop, p0.z);
        sp.mesh.rotation.y = idx * 1.5 + Math.sin(simTime * 1.2 + idx) * 0.25;
        sp.mesh.userData.head.rotation.x = isChozu ? Math.max(0, Math.sin(simTime * 3.2 + idx)) * 0.65 : 0;
      } else {
        // Flying arc between perches
        flying = true;
        const u = (localU - 0.72) / 0.28;
        sp.mesh.position.lerpVectors(p0, p1, u);
        sp.mesh.position.y += Math.sin(u * Math.PI) * 1.15;
        sp.mesh.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      }

      const flap = flying ? Math.sin(simTime * 34.0 + idx) * 0.75 : 0.05;
      sp.mesh.userData.wingL.rotation.z = flap;
      sp.mesh.userData.wingR.rotation.z = -flap;
    });

    // Occasional Crow Flying High Across the Autumn Sky (13.6 偶尔有一只乌鸦飞过天空)
    const crowCycle = 34.0;
    const cwt = (simTime + 8.0) % crowCycle;
    if (cwt < 11.0) {
      crow.visible = true;
      const u = cwt / 11.0;
      const start = new THREE.Vector3(24.0, 12.8, -14.0);
      const end = new THREE.Vector3(-26.0, 13.6, 8.0);
      crow.position.lerpVectors(start, end, u);
      crow.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
      const beat = Math.sin(simTime * 5.8) * 0.42;
      crow.userData.wingLPivot.rotation.z = beat;
      crow.userData.wingRPivot.rotation.z = -beat;
    } else {
      crow.visible = false;
    }
  }

  return { group, update };
}
