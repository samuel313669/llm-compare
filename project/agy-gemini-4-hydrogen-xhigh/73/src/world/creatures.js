import * as THREE from 'three';
import {
  LAYOUT,
  PALETTE,
  clamp,
  getSlipwaySurfaceY,
  lerp,
  smoothstep,
} from '../scene/constants.js';
import { addOutline, createAnimeMaterial } from '../materials/toonMaterials.js';
import { getWaterWaveHeight } from './waterAndPuddles.js';

function createSeagull(scale = 1.0) {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const whiteMat = createAnimeMaterial({ color: 0xf7fafb, wetness: 0.15, rimStrength: 0.28 });
  const wingGrayMat = createAnimeMaterial({ color: 0x8ea6b4, wetness: 0.15, rimStrength: 0.2 });
  const darkTipMat = createAnimeMaterial({ color: 0x2d414d });
  const beakMat = createAnimeMaterial({ color: 0xf2a541 });

  // Body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), whiteMat);
  body.scale.set(0.85, 0.82, 1.55);
  body.castShadow = true;
  addOutline(body, 0.008);
  root.add(body);

  // Tail fan
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.16), whiteMat);
  tail.position.set(0, 0.01, -0.19);
  tail.rotation.x = 0.12;
  root.add(tail);

  // Head & neck
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.08, 0.14);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), whiteMat);
  head.castShadow = true;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.095, 6), beakMat);
  beak.rotation.x = Math.PI * 0.5;
  beak.position.set(0, -0.01, 0.09);
  const eyeGeo = new THREE.SphereGeometry(0.011, 6, 6);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, darkTipMat);
    eye.position.set(sx * 0.045, 0.015, 0.035);
    headGroup.add(eye);
  }
  headGroup.add(head, beak);
  root.add(headGroup);

  // Articulated Airfoil Wings (Left & Right)
  const buildWing = (side) => {
    const innerPivot = new THREE.Group();
    innerPivot.position.set(side * 0.065, 0.042, 0.02);
    const innerGeo = new THREE.SphereGeometry(0.12, 8, 6);
    innerGeo.scale(1.05, 0.16, 0.52);
    const inner = new THREE.Mesh(innerGeo, wingGrayMat);
    inner.position.set(side * 0.11, 0, -0.01);
    inner.castShadow = true;
    innerPivot.add(inner);

    const outerPivot = new THREE.Group();
    outerPivot.position.set(side * 0.21, 0, 0);
    const outerGeo = new THREE.SphereGeometry(0.11, 8, 6);
    outerGeo.scale(1.05, 0.14, 0.42);
    const outer = new THREE.Mesh(outerGeo, wingGrayMat);
    outer.position.set(side * 0.09, 0, -0.015);
    const tipGeo = new THREE.ConeGeometry(0.036, 0.12, 6);
    tipGeo.rotateZ(-side * Math.PI * 0.5);
    tipGeo.scale(1, 0.35, 0.9);
    const tip = new THREE.Mesh(tipGeo, darkTipMat);
    tip.position.set(side * 0.19, 0, -0.02);
    outerPivot.add(outer, tip);
    innerPivot.add(outerPivot);
    root.add(innerPivot);
    return { innerPivot, outerPivot };
  };

  const wingL = buildWing(-1);
  const wingR = buildWing(1);

  // Legs (tucked when flying, standing when perched)
  const legsGroup = new THREE.Group();
  for (const lx of [-0.035, 0.035]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 5), beakMat);
    leg.position.set(lx, -0.09, 0.01);
    legsGroup.add(leg);
  }
  root.add(legsGroup);

  function setWingPose(flapAngle, foldAmount = 0) {
    // foldAmount=1 sweeps wings BACKWARD (-Z) snugly along flanks; foldAmount=0 spreads wings for flight
    const sweepBack = foldAmount * 1.28;
    const tuckDown = foldAmount * 0.45;
    wingL.innerPivot.rotation.set(0, -sweepBack, flapAngle + tuckDown);
    wingR.innerPivot.rotation.set(0, sweepBack, -flapAngle - tuckDown);
    wingL.outerPivot.rotation.set(0, -foldAmount * 0.25, -flapAngle * 0.45 + foldAmount * 0.25);
    wingR.outerPivot.rotation.set(0, foldAmount * 0.25, flapAngle * 0.45 - foldAmount * 0.25);
    legsGroup.visible = foldAmount > 0.4;
  }

  return { group: root, headGroup, setWingPose };
}

function createHarborCat() {
  const root = new THREE.Group();
  root.name = 'HarborCat';

  const creamMat = createAnimeMaterial({ color: 0xf7f1e3, wetness: 0.1, rimStrength: 0.2 });
  const gingerMat = createAnimeMaterial({ color: 0xe28749, wetness: 0.1, rimStrength: 0.2 });
  const charcoalMat = createAnimeMaterial({ color: 0x3b444b, wetness: 0.1 });
  const pinkMat = createAnimeMaterial({ color: 0xf09fa3 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x4ca66b });

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), creamMat);
  torso.scale.set(0.85, 0.85, 1.55);
  torso.position.set(0, 0.17, 0);
  torso.castShadow = true;
  addOutline(torso, 0.008);
  bodyPivot.add(torso);

  // Calico patches on back/flanks
  const patch1 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), gingerMat);
  patch1.scale.set(0.9, 0.75, 1.0);
  patch1.position.set(0.03, 0.2, 0.04);
  const patch2 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), charcoalMat);
  patch2.scale.set(0.85, 0.75, 0.9);
  patch2.position.set(-0.035, 0.19, -0.06);
  bodyPivot.add(patch1, patch2);

  // Articulated Head Pivot (turns & tilts up to look at camera!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.25, 0.15);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), creamMat);
  head.castShadow = true;
  addOutline(head, 0.008);
  headPivot.add(head);

  const earPatch = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), gingerMat);
  earPatch.position.set(0.035, 0.04, 0.01);
  headPivot.add(earPatch);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.034, 0.065, 4),
      sx > 0 ? gingerMat : charcoalMat
    );
    ear.position.set(sx * 0.052, 0.088, 0.0);
    ear.rotation.z = -sx * 0.22;
    ear.rotation.y = Math.PI * 0.25;
    headPivot.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), eyeMat);
    eye.position.set(sx * 0.036, 0.015, 0.078);
    headPivot.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), pinkMat);
  nose.position.set(0, -0.005, 0.088);
  headPivot.add(nose);

  // 4 Articulated Legs
  const legs = [];
  const legGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.13, 6);
  legGeo.translate(0, -0.065, 0);
  const legPos = [
    [-0.048, 0.13, 0.095],
    [0.048, 0.13, 0.095],
    [-0.048, 0.13, -0.095],
    [0.048, 0.13, -0.095],
  ];
  for (const [lx, ly, lz] of legPos) {
    const leg = new THREE.Mesh(legGeo, creamMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    bodyPivot.add(leg);
    legs.push(leg);
  }

  // Expressive Curling Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.19, -0.15);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.24, 6), gingerMat);
  tail.position.set(0, 0.1, -0.04);
  tail.rotation.x = -0.65;
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), charcoalMat);
  tailTip.position.set(0, 0.2, -0.11);
  tailPivot.add(tail, tailTip);
  bodyPivot.add(tailPivot);

  return { group: root, bodyPivot, headPivot, legs, tailPivot };
}

export function createCreatures(scene) {
  const root = new THREE.Group();
  root.name = 'HarborCreatures';
  scene.add(root);

  // 1. Flying & Gliding Seagulls (5 aerial + 1 floating + 1 on boat rail + 1 hero bollard gull)
  const flyingGulls = [];
  const orbitSpecs = [
    { cx: 3.5, cy: 7.4, cz: 1.5, rx: 7.5, rz: 6.2, speed: 0.34, phase: 0.4, scale: 1.0 },
    { cx: 1.5, cy: 6.2, cz: 4.5, rx: 6.4, rz: 5.5, speed: -0.38, phase: 2.1, scale: 0.92 },
    { cx: 6.8, cy: 8.6, cz: -1.8, rx: 6.0, rz: 5.0, speed: 0.29, phase: 4.2, scale: 1.05 },
    { cx: 4.5, cy: 2.1, cz: 6.8, rx: 4.2, rz: 3.4, speed: 0.46, phase: 1.3, scale: 0.9 }, // Low water skimmer
    { cx: -3.2, cy: 5.4, cz: 4.2, rx: 4.8, rz: 5.2, speed: 0.32, phase: 3.6, scale: 0.95 }, // Flies over puddles!
  ];
  for (const os of orbitSpecs) {
    const g = createSeagull(os.scale);
    root.add(g.group);
    flyingGulls.push({ gull: g, ...os });
  }

  // Seagull floating on harbor water (10.5)
  const waterGull = createSeagull(0.95);
  waterGull.setWingPose(0, 1.0);
  root.add(waterGull.group);

  // Seagull perched calmly on Boat 3 roof rail (10.5)
  const railGull = createSeagull(0.92);
  railGull.setWingPose(0, 1.0);
  railGull.group.position.set(4.55, LAYOUT.WATER_Y + 1.98, -2.6);
  railGull.group.rotation.y = 0.7;
  root.add(railGull.group);

  // Hero Perched Seagull on Foreground Bollard (-2.65, 1.94, 8.5) (10.6 & Tour Shot 3)
  const heroGull = createSeagull(1.06);
  const perchOrigin = new THREE.Vector3(-2.65, LAYOUT.QUAY_Y + 0.54, 8.5);
  root.add(heroGull.group);

  const heroTakeoffCurve = new THREE.CatmullRomCurve3([
    perchOrigin.clone(),
    new THREE.Vector3(-1.3, LAYOUT.QUAY_Y + 1.25, 7.6),
    new THREE.Vector3(1.8, LAYOUT.QUAY_Y + 2.65, 5.5),
    new THREE.Vector3(5.6, LAYOUT.QUAY_Y + 4.25, 2.2),
    new THREE.Vector3(9.4, LAYOUT.QUAY_Y + 5.4, -2.4),
  ]);

  let freeTakeoffStart = -999;
  let wasNearGull = false;

  // 2. Harbor Cat (港猫) sheltering under overturned sampan on slipway & strolling quay (10.5 & 10.6)
  const cat = createHarborCat();
  root.add(cat.group);

  const shelterPos = new THREE.Vector3(-4.25, getSlipwaySurfaceY(-4.25) + 0.02, 10.68);
  const strollRoutes = [
    [
      shelterPos,
      new THREE.Vector3(-5.15, getSlipwaySurfaceY(-5.15) + 0.02, 10.45),
      new THREE.Vector3(-6.2, getSlipwaySurfaceY(-6.2) + 0.02, 10.15),
      new THREE.Vector3(-5.6, LAYOUT.QUAY_Y + 0.01, 8.85),
    ],
    [
      shelterPos,
      new THREE.Vector3(-5.3, getSlipwaySurfaceY(-5.3) + 0.02, 10.6),
      new THREE.Vector3(-6.9, LAYOUT.QUAY_Y + 0.01, 9.2),
      new THREE.Vector3(-5.8, LAYOUT.QUAY_Y + 0.01, 6.4),
    ],
    [
      shelterPos,
      new THREE.Vector3(-5.2, getSlipwaySurfaceY(-5.2) + 0.02, 10.4),
      new THREE.Vector3(-6.6, LAYOUT.QUAY_Y + 0.01, 9.1),
      new THREE.Vector3(-3.3, LAYOUT.QUAY_Y + 0.01, 6.1),
    ],
  ];

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const lookVec = new THREE.Vector3();

  function update(t, env, cameraPos, isExportMode) {
    // 1. Update circling & gliding seagulls
    for (const fg of flyingGulls) {
      const ang = t * fg.speed + fg.phase;
      const x = fg.cx + Math.cos(ang) * fg.rx;
      const z = fg.cz + Math.sin(ang) * fg.rz;
      const y = fg.cy + Math.sin(t * 1.1 + fg.phase) * 0.48;

      const vx = -Math.sin(ang) * fg.rx * fg.speed;
      const vz = Math.cos(ang) * fg.rz * fg.speed;
      const yaw = Math.atan2(vx, vz);

      fg.gull.group.position.set(x, y, z);
      fg.gull.group.rotation.set(0, yaw, -Math.sign(fg.speed) * 0.24);

      // Alternate gentle wingbeats and calm soaring glides
      const glideGate = smoothstep(0.1, 0.45, Math.sin(t * 0.65 + fg.phase));
      const flap = Math.sin(t * 9.5 + fg.phase) * 0.58 * glideGate + (1 - glideGate) * 0.1;
      fg.gull.setWingPose(flap, 0);
    }

    // Floating gull on water
    const wgx = 5.4;
    const wgz = 6.9;
    const wgy = getWaterWaveHeight(wgx, wgz, t, env.gustStrength, env.gustFrontX);
    waterGull.group.position.set(wgx, LAYOUT.WATER_Y + 0.08 + wgy, wgz);
    waterGull.group.rotation.set(
      Math.cos(t * 1.3) * 0.06,
      0.55 + Math.sin(t * 0.4) * 0.18,
      Math.sin(t * 1.5) * 0.08
    );

    // Rail gull subtle head look
    railGull.headGroup.rotation.y = Math.sin(t * 0.85) * 0.35;

    // 2. Hero Bollard Seagull Proximity Takeoff (10.6 & Tour Shot 3)
    let flightProgress = 0;
    if (isExportMode) {
      // Tour Shot 3 runs t=11.5..16.5s: perched until 13.3s, then flaps off!
      const cyc = env.cycleTime;
      if (cyc >= 13.3 && cyc < 22.0) {
        flightProgress = smoothstep(13.3, 18.2, cyc);
      }
    } else if (cameraPos) {
      const dist = cameraPos.distanceTo(perchOrigin);
      const isNear = dist < 5.4;
      if (isNear && !wasNearGull) {
        freeTakeoffStart = t;
      }
      wasNearGull = isNear;
      const dt = t - freeTakeoffStart;
      if (dt >= 0 && dt < 14.0) {
        if (dt < 5.0) {
          flightProgress = smoothstep(0.0, 5.0, dt);
        } else if (dt > 9.5) {
          flightProgress = 1.0 - smoothstep(9.5, 14.0, dt);
        } else {
          flightProgress = 1.0;
        }
      }
    }

    if (flightProgress <= 0.002) {
      heroGull.group.visible = true;
      heroGull.group.position.copy(perchOrigin);
      heroGull.group.rotation.set(0, 0.85 + Math.sin(t * 0.6) * 0.08, 0);
      heroGull.headGroup.rotation.y = Math.sin(t * 1.1) * 0.42;
      heroGull.setWingPose(0, 1.0);
    } else if (flightProgress < 0.995) {
      heroGull.group.visible = true;
      heroTakeoffCurve.getPointAt(flightProgress, tmpPos);
      heroTakeoffCurve.getTangentAt(flightProgress, tmpTan);
      heroGull.group.position.copy(tmpPos);
      heroGull.group.rotation.set(
        -tmpTan.y * 0.45,
        Math.atan2(tmpTan.x, tmpTan.z),
        -0.18
      );
      const flap = Math.sin(t * 15.0) * 0.72;
      heroGull.setWingPose(flap, 1.0 - smoothstep(0.0, 0.14, flightProgress));
    } else {
      heroGull.group.visible = false;
    }

    // 3. Harbor Cat Stroll & Look-at-Camera (10.5 & 10.6)
    const routeIdx = Math.floor(t / 60.0) % strollRoutes.length;
    const activeWaypoints = strollRoutes[isExportMode ? 0 : routeIdx];
    const catCurve = new THREE.CatmullRomCurve3(activeWaypoints);
    const cyc = env.cycleTime;

    // Rain eases around cyc 17..26s (Tour Shot 5) and cyc 39..48s!
    let walkParam = 0; // 0 = sheltering under sampan, >0 = out on quay
    let isWalking = false;
    if (cyc >= 17.8 && cyc <= 26.8) {
      if (cyc < 21.2) {
        walkParam = smoothstep(17.8, 21.2, cyc) * 0.42; // Walks out to quay edge / slipway top!
        isWalking = true;
      } else if (cyc < 25.0) {
        walkParam = 0.42; // Pauses near slipway top to inspect rain / gaze at camera!
        isWalking = false;
      } else {
        walkParam = (1.0 - smoothstep(25.0, 26.8, cyc)) * 0.42; // Runs back before rain thickens
        isWalking = true;
      }
    } else if (cyc >= 39.2 && cyc <= 49.0) {
      if (cyc < 42.5) {
        walkParam = smoothstep(39.2, 42.5, cyc);
        isWalking = true;
      } else if (cyc < 45.8) {
        walkParam = 1.0;
        isWalking = false;
      } else {
        walkParam = 1.0 - smoothstep(45.8, 49.0, cyc);
        isWalking = true;
      }
    }

    if (walkParam <= 0.005) {
      // Sheltering crouched calmly under overturned wooden sampan
      cat.group.position.copy(shelterPos);
      cat.group.rotation.set(0, 2.55, 0);
      cat.bodyPivot.position.y = -0.04;
      for (const leg of cat.legs) leg.rotation.x = 0;
      cat.tailPivot.rotation.y = Math.sin(t * 2.1) * 0.35;
    } else {
      catCurve.getPointAt(walkParam, tmpPos);
      catCurve.getTangentAt(walkParam, tmpTan);
      cat.group.position.copy(tmpPos);
      const moveYaw = Math.atan2(tmpTan.x, tmpTan.z);
      // When paused looking at camera, face slightly toward quay/camera
      cat.group.rotation.set(0, isWalking ? moveYaw : 0.65, 0);
      cat.bodyPivot.position.y = isWalking ? Math.abs(Math.sin(t * 8.5)) * 0.018 : 0;

      // Walking gait
      if (isWalking) {
        const stride = Math.sin(t * 10.5) * 0.42;
        cat.legs[0].rotation.x = stride;
        cat.legs[1].rotation.x = -stride;
        cat.legs[2].rotation.x = -stride;
        cat.legs[3].rotation.x = stride;
      } else {
        for (const leg of cat.legs) leg.rotation.x = 0;
      }
      cat.tailPivot.rotation.y = Math.sin(t * 3.0) * 0.42;
    }

    // Look up at camera when camera zooms close (10.6)
    let lookAtStrength = 0;
    if (isExportMode) {
      lookAtStrength = smoothstep(21.4, 22.3, cyc) * (1.0 - smoothstep(25.6, 26.4, cyc));
    } else if (cameraPos) {
      const dist = cameraPos.distanceTo(cat.group.position);
      lookAtStrength = 1.0 - smoothstep(3.0, 6.2, dist);
    }

    if (lookAtStrength > 0.01 && cameraPos) {
      lookVec.subVectors(cameraPos, cat.group.position);
      const targetYaw = Math.atan2(lookVec.x, lookVec.z) - cat.group.rotation.y;
      // Wrap delta yaw cleanly to [-PI, PI]
      const wrappedYaw = Math.atan2(Math.sin(targetYaw), Math.cos(targetYaw));
      const pitchUp = clamp(-Math.atan2(lookVec.y, Math.hypot(lookVec.x, lookVec.z)), -0.65, 0.25);
      cat.headPivot.rotation.y = lerp(0, clamp(wrappedYaw, -0.95, 0.95), lookAtStrength);
      cat.headPivot.rotation.x = lerp(0, pitchUp, lookAtStrength);
    } else {
      cat.headPivot.rotation.set(0, Math.sin(t * 0.9) * 0.14, 0);
    }
  }

  return {
    group: root,
    catGroup: cat.group,
    heroGullPos: perchOrigin,
    update,
  };
}
