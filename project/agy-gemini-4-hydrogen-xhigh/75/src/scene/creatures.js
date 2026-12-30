import * as THREE from 'three';
import { createToonMaterial, mulberry32 } from './materials.js';
import { POND_CENTER } from './baseAndTerrain.js';

export function buildCreatures(scene) {
  const group = new THREE.Group();
  group.name = 'Creatures';
  const rng = mulberry32(7707);

  // =========================================================================
  // 1. CALICO / GINGER CAT (猫)
  // =========================================================================
  const catGroup = new THREE.Group();
  const catOrangeMat = createToonMaterial({ color: 0xe6954c, rimStrength: 0.35 });
  const catCreamMat = createToonMaterial({ color: 0xf7ecd8, rimStrength: 0.3 });
  const catDarkMat = createToonMaterial({ color: 0x3b2c2a });

  const catBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.22, 6, 10), catOrangeMat);
  catBody.rotation.x = Math.PI / 2;
  catBody.position.y = 0.12;
  catBody.castShadow = true;

  const catChest = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), catCreamMat);
  catChest.position.set(0, 0.14, 0.11);

  const catHeadPivot = new THREE.Group();
  catHeadPivot.position.set(0, 0.22, 0.17);
  const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), catOrangeMat);
  catHeadPivot.add(catHead);
  for (const ex of [-0.052, 0.052]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.07, 4), catOrangeMat);
    ear.position.set(ex, 0.088, 0.01);
    catHeadPivot.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), catDarkMat);
    eye.position.set(ex * 0.72, 0.015, 0.082);
    catHeadPivot.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), createToonMaterial({ color: 0xeb848e }));
  nose.position.set(0, -0.005, 0.092);
  catHeadPivot.add(nose);

  const catTailPivot = new THREE.Group();
  catTailPivot.position.set(0, 0.14, -0.14);
  const catTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.20, 4, 8), catOrangeMat);
  catTail.rotation.x = -0.75;
  catTail.position.set(0, 0.07, -0.08);
  catTailPivot.add(catTail);

  const catLegs = [];
  for (const [lx, lz] of [[-0.06, 0.10], [0.06, 0.10], [-0.06, -0.10], [0.06, -0.10]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.12, 6), catCreamMat);
    leg.position.set(lx, 0.06, lz);
    catGroup.add(leg);
    catLegs.push(leg);
  }
  catGroup.add(catBody, catChest, catHeadPivot, catTailPivot);
  group.add(catGroup);

  const catCushionPos = new THREE.Vector3(-6.35, 1.22, -3.91);
  // Two varied excursion routes (veranda -> steps -> pond shore -> paw leaf -> back via right veranda!)
  const catPathA = new THREE.CatmullRomCurve3([
    catCushionPos,
    new THREE.Vector3(-7.4, 1.22, -3.0),
    new THREE.Vector3(-7.4, 1.22, -1.5),
    new THREE.Vector3(-7.4, 0.12, 0.3),
    new THREE.Vector3(-4.8, 0.08, 3.6),
    new THREE.Vector3(-3.7, 0.08, 6.9),
    new THREE.Vector3(-3.8, 0.08, 7.6), // pond shore!
    new THREE.Vector3(-3.5, 0.08, 4.2),
    new THREE.Vector3(-3.9, 1.22, -1.8),
    new THREE.Vector3(-5.8, 1.22, -2.5),
    catCushionPos,
  ]);
  const catPathB = new THREE.CatmullRomCurve3([
    catCushionPos,
    new THREE.Vector3(-6.0, 1.22, -2.1),
    new THREE.Vector3(-4.0, 1.22, -2.1),
    new THREE.Vector3(-7.4, 1.22, -1.6),
    new THREE.Vector3(-7.4, 0.12, 0.4),
    new THREE.Vector3(-5.4, 0.08, 4.2),
    new THREE.Vector3(-4.2, 0.08, 8.2),
    new THREE.Vector3(-6.8, 0.08, 4.0),
    new THREE.Vector3(-7.4, 1.22, -1.6),
    catCushionPos,
  ]);

  // =========================================================================
  // 2. WHITE FOX (白狐) AT INARI MINI-TORII
  // =========================================================================
  const foxGroup = new THREE.Group();
  const foxWhiteMat = createToonMaterial({ color: 0xfbf8f2, rimStrength: 0.42 });
  const foxBody = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 9), foxWhiteMat);
  foxBody.position.y = 0.21;
  foxBody.castShadow = true;
  const foxHead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), foxWhiteMat);
  foxHead.position.set(0, 0.46, 0.04);
  const foxSnout = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.15, 6), foxWhiteMat);
  foxSnout.rotation.x = Math.PI / 2;
  foxSnout.position.set(0, 0.44, 0.15);
  const foxTailPivot = new THREE.Group();
  foxTailPivot.position.set(0, 0.15, -0.10);
  const foxTail = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.36, 8), foxWhiteMat);
  foxTail.position.set(0, 0.14, -0.14);
  foxTail.rotation.x = -0.65;
  foxTailPivot.add(foxTail);
  for (const ex of [-0.06, 0.06]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.13, 4), foxWhiteMat);
    ear.position.set(ex, 0.59, 0.02);
    foxGroup.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), createToonMaterial({ color: 0xd94332 }));
    eye.position.set(ex * 0.75, 0.47, 0.13);
    foxGroup.add(eye);
  }
  foxGroup.add(foxBody, foxHead, foxSnout, foxTailPivot);
  group.add(foxGroup);

  const foxSitPos = new THREE.Vector3(9.35, 3.28, -9.25);
  const foxHidePos = new THREE.Vector3(10.05, 3.28, -10.35);

  // =========================================================================
  // 3. SPARROWS & DISTANT CROW (麻雀与乌鸦)
  // =========================================================================
  const sparrowBodyMat = createToonMaterial({ color: 0x8f6647, rimStrength: 0.32 });
  const sparrowBellyMat = createToonMaterial({ color: 0xeae0ce });
  const sparrowConfigs = [
    { base: new THREE.Vector3(6.1, 1.38, 6.2), flee: new THREE.Vector3(3.5, 4.2, 8.2), phase: 0.2 },
    { base: new THREE.Vector3(9.9, 1.38, 6.2), flee: new THREE.Vector3(12.2, 4.6, 8.8), phase: 1.4 },
    { base: new THREE.Vector3(2.5, 3.86, -4.9), flee: new THREE.Vector3(0.4, 6.2, -3.5), phase: 2.3 },
    { base: new THREE.Vector3(1.9, 3.86, -5.4), flee: new THREE.Vector3(3.2, 6.4, -7.2), phase: 3.1 },
    { base: new THREE.Vector3(-8.8, 2.38, 11.25), flee: new THREE.Vector3(-11.5, 5.2, 13.0), phase: 4.0 },
  ];
  const sparrows = [];
  for (const sc of sparrowConfigs) {
    const sp = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), sparrowBodyMat);
    b.scale.set(0.95, 0.9, 1.3);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), sparrowBellyMat);
    belly.position.set(0, -0.015, 0.01);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), sparrowBodyMat);
    hd.position.set(0, 0.055, 0.055);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.036, 5), createToonMaterial({ color: 0x3b3536 }));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.05, 0.105);
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.05), sparrowBodyMat);
    wL.position.set(-0.06, 0.02, 0);
    const wR = wL.clone();
    wR.position.x = 0.06;
    sp.add(b, belly, hd, beak, wL, wR);
    group.add(sp);
    sparrows.push({ mesh: sp, wL, wR, ...sc, liveFlee: 0 });
  }

  // Occasional Crow gliding high across the autumn sky
  const crowGroup = new THREE.Group();
  const crowMat = createToonMaterial({ color: 0x26262f, rimStrength: 0.25 });
  const crowBody = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), crowMat);
  crowBody.rotation.x = Math.PI / 2;
  const crowWingL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.16), crowMat);
  crowWingL.position.set(-0.22, 0, 0);
  const crowWingR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.16), crowMat);
  crowWingR.position.set(0.22, 0, 0);
  crowGroup.add(crowBody, crowWingL, crowWingR);
  group.add(crowGroup);

  // =========================================================================
  // 4. KOI FISH & BASKING TURTLE IN DESSERT POND
  // =========================================================================
  const koiColors = [0xef4e2b, 0xf6b932, 0xf7f5ee, 0xe8462c, 0xf7a72d];
  const koiList = [];
  for (let i = 0; i < 5; i++) {
    const koi = new THREE.Group();
    const mat = createToonMaterial({ color: koiColors[i], rimStrength: 0.35 });
    const whiteMat = createToonMaterial({ color: 0xf9f7f2 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), mat);
    head.scale.set(0.85, 0.72, 1.35);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 5, 8), i % 2 === 0 ? whiteMat : mat);
    body.rotation.x = Math.PI / 2;
    body.position.z = -0.16;
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), mat);
    spot.position.set(0, 0.03, -0.12);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 4), mat);
    tail.scale.set(0.35, 1.0, 1.0);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.34;
    koi.add(head, body, spot, tail);
    group.add(koi);

    // Put 2 koi near front cutaway Z ~ 10.9..11.5 so cutaway shows swimming fish vividly!
    const nearCut = i < 2;
    koiList.push({
      mesh: koi,
      tail,
      cx: POND_CENTER.x + (nearCut ? (i === 0 ? -0.6 : 0.7) : (rng() - 0.5) * 1.4),
      cz: nearCut ? 11.1 : 8.4 + (rng() - 0.5) * 1.6,
      rx: nearCut ? 1.15 : 1.35 + rng() * 0.4,
      rz: nearCut ? 0.48 : 0.95 + rng() * 0.4,
      y: nearCut ? -0.45 - i * 0.32 : -0.26 - rng() * 0.35,
      speed: (i % 2 === 0 ? 1 : -1) * (0.45 + rng() * 0.25),
      phase: i * 1.35,
      scatterOffset: new THREE.Vector2(0, 0),
    });
  }

  // Little Turtle basking on Lime Slice (-1.45, 9.5) and occasionally diving/climbing to (1.55, 8.6)
  const turtle = new THREE.Group();
  const shellMat = createToonMaterial({ color: 0x4b7738, rimStrength: 0.35 });
  const skinMat = createToonMaterial({ color: 0x739c50 });
  const tShell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), shellMat);
  tShell.scale.set(1.0, 0.72, 1.2);
  const tHead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
  tHead.position.set(0, 0.06, 0.17);
  turtle.add(tShell, tHead);
  for (const [fx, fz] of [[-0.10, 0.08], [0.10, 0.08], [-0.10, -0.09], [0.10, -0.09]]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), skinMat);
    foot.scale.set(1.2, 0.45, 1.2);
    foot.position.set(fx, 0.015, fz);
    turtle.add(foot);
  }
  group.add(turtle);

  // =========================================================================
  // 5. RED DRAGONFLY (红蜻蜓 / AKATOMBO)
  // =========================================================================
  const dragonfly = new THREE.Group();
  const dfRedMat = createToonMaterial({ color: 0xe6352e, rimStrength: 0.45 });
  const dfWingMat = new THREE.MeshBasicMaterial({
    color: 0xeef9ff,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dfBody = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.22, 6), dfRedMat);
  dfBody.rotation.x = Math.PI / 2;
  const dfHead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), dfRedMat);
  dfHead.position.z = 0.11;
  const dfWings = [];
  for (const side of [-1, 1]) {
    for (const wz of [0.04, -0.01]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.042), dfWingMat);
      w.position.set(side * 0.10, 0.015, wz);
      w.rotation.y = side * 0.12;
      dragonfly.add(w);
      dfWings.push({ mesh: w, side });
    }
  }
  dragonfly.add(dfBody, dfHead);
  dragonfly.scale.setScalar(1.45);
  group.add(dragonfly);

  scene.add(group);

  // =========================================================================
  // DETERMINISTIC UPDATE + LIVE PROXIMITY REACTIONS (§13.6 & §13.7)
  // =========================================================================
  const _tmpV = new THREE.Vector3();
  const _lookV = new THREE.Vector3();

  function update(t, gustAtFn, cameraPos, isExport) {
    // 1. CAT: sleeps/looks up around t=0..6 and t=25..52 and t=73..90; walks out during t=6..25 & t=52..72!
    const catCycle = t % 48.0;
    let catHeadRaise = 0;
    if (catCycle >= 6.0 && catCycle < 24.0) {
      // Walking excursion
      const u = (catCycle - 6.0) / 18.0;
      const path = Math.floor(t / 48.0) % 2 === 0 ? catPathA : catPathB;
      const p = path.getPoint(u);
      const pNext = path.getPoint(Math.min(1, u + 0.015));
      catGroup.position.copy(p);
      catGroup.lookAt(pNext.x, p.y, pNext.z);
      // Walking leg bob
      const stride = Math.sin(t * 9.0) * 0.35;
      catLegs[0].rotation.x = stride;
      catLegs[1].rotation.x = -stride;
      catLegs[2].rotation.x = -stride;
      catLegs[3].rotation.x = stride;
      catTailPivot.rotation.z = Math.sin(t * 3.0) * 0.28;
      // At u ~ 0.55 near pond edge, reach paw toward falling leaf!
      if (u > 0.48 && u < 0.62) {
        catLegs[0].rotation.x = -0.95;
      }
    } else {
      // Curled sleeping on tea cushion (-6.35, 1.22, -3.91)
      catGroup.position.copy(catCushionPos);
      catGroup.rotation.set(0, -0.8, 0);
      catLegs.forEach((l) => (l.rotation.x = 0));
      catTailPivot.rotation.z = Math.sin(t * 1.1) * 0.12;
      // During Shot 14 (t in 79.5..84.5s, catCycle in 31.5..36.5) OR close live camera, lift head to look at lens!
      const tourLook = t >= 79.5 && t <= 85.0 ? 1.0 : 0.0;
      const liveDist = !isExport && cameraPos ? cameraPos.distanceTo(catCushionPos) : 99;
      const liveLook = liveDist < 4.2 ? 1.0 : 0.0;
      catHeadRaise = Math.max(tourLook, liveLook);
    }
    catHeadPivot.rotation.x = -0.25 * catHeadRaise + (1 - catHeadRaise) * 0.18;
    if (catHeadRaise > 0.5 && cameraPos) {
      _tmpV.copy(cameraPos);
      catGroup.worldToLocal(_tmpV);
      catHeadPivot.rotation.y = THREE.MathUtils.clamp(Math.atan2(_tmpV.x, _tmpV.z), -0.7, 0.7);
    } else {
      catHeadPivot.rotation.y = 0;
    }

    // 2. WHITE FOX: sits calmly beneath mini Torii, hides if live camera gets close
    const foxCycle = t % 42.0;
    const foxPresent = foxCycle >= 8.0 && foxCycle <= 36.0;
    const foxDist = !isExport && cameraPos ? cameraPos.distanceTo(foxSitPos) : 99;
    const foxHiding = !foxPresent || foxDist < 4.2;
    const targetFoxPos = foxHiding ? foxHidePos : foxSitPos;
    foxGroup.position.copy(targetFoxPos);
    foxGroup.rotation.y = foxHiding ? 0.5 : -0.65;
    foxTailPivot.rotation.z = Math.sin(t * 1.8) * 0.18;

    // 3. SPARROWS & CROW
    const gustTotal = gustAtFn(8.0, 6.0);
    for (const sp of sparrows) {
      const spDist = !isExport && cameraPos ? cameraPos.distanceTo(sp.base) : 99;
      const flyAmt = Math.max(
        THREE.MathUtils.clamp((gustTotal - 0.35) * 2.2, 0, 1),
        !isExport && spDist < 4.0 ? 1.0 : 0.0
      );
      if (flyAmt > 0.05) {
        sp.mesh.position.lerpVectors(sp.base, sp.flee, flyAmt);
        sp.mesh.position.y += Math.sin(t * 6.0 + sp.phase) * 0.25 * flyAmt;
        const flap = Math.sin(t * 28.0 + sp.phase) * 0.85;
        sp.wL.rotation.z = flap;
        sp.wR.rotation.z = -flap;
        sp.mesh.lookAt(sp.flee);
      } else {
        // Gentle hopping/pecking on perch
        const hop = Math.max(0, Math.sin(t * 3.8 + sp.phase) - 0.72) * 0.14;
        sp.mesh.position.set(sp.base.x, sp.base.y + hop, sp.base.z);
        sp.mesh.rotation.set(Math.sin(t * 2.2 + sp.phase) * 0.15, sp.phase, 0);
        sp.wL.rotation.z = 0;
        sp.wR.rotation.z = 0;
      }
    }

    // Crow gliding across sky
    const crowA = t * 0.18;
    crowGroup.position.set(Math.cos(crowA) * 16.0, 15.5 + Math.sin(t * 0.6) * 0.8, Math.sin(crowA) * 14.0 - 2.0);
    crowGroup.rotation.y = -crowA;
    const crowFlap = Math.sin(t * 6.5) * 0.42;
    crowWingL.rotation.z = crowFlap;
    crowWingR.rotation.z = -crowFlap;

    // 4. KOI FISH & BASKING TURTLE
    const pondDist = !isExport && cameraPos ? cameraPos.distanceTo(new THREE.Vector3(POND_CENTER.x, 0, POND_CENTER.y)) : 99;
    const koiScatter = !isExport && pondDist < 4.2 ? 1.0 : 0.0;
    for (const k of koiList) {
      const a = t * k.speed + k.phase;
      const radScale = 1.0 + koiScatter * 0.35;
      const x = k.cx + Math.cos(a) * k.rx * radScale;
      const z = k.cz + Math.sin(a) * k.rz * radScale;
      const xN = k.cx + Math.cos(a + k.speed * 0.05) * k.rx * radScale;
      const zN = k.cz + Math.sin(a + k.speed * 0.05) * k.rz * radScale;
      k.mesh.position.set(x, k.y + Math.sin(t * 1.4 + k.phase) * 0.04, z);
      _lookV.set(xN, k.mesh.position.y, zN);
      k.mesh.lookAt(_lookV);
      k.tail.rotation.y = Math.sin(t * 8.5 + k.phase) * 0.38;
    }

    // Turtle basking on (-1.45, 9.5) then sliding into water & climbing onto (1.55, 8.6)
    const turtCycle = t % 32.0;
    if (turtCycle < 18.0) {
      turtle.position.set(-1.45, 0.005 + Math.sin(t * 1.8 - 1.45 * 2.1 + 9.5) * 0.015, 9.5);
      turtle.rotation.y = 0.4;
    } else if (turtCycle < 24.0) {
      const u = (turtCycle - 18.0) / 6.0;
      turtle.position.set(
        THREE.MathUtils.lerp(-1.45, 1.55, u),
        -0.18 * Math.sin(u * Math.PI),
        THREE.MathUtils.lerp(9.5, 8.6, u)
      );
      turtle.rotation.y = Math.atan2(3.0, -0.9);
    } else {
      turtle.position.set(1.55, 0.005 + Math.sin(t * 1.8 + 1.55 * 2.1 + 8.6) * 0.015, 8.6);
      turtle.rotation.y = -0.8;
    }

    // 5. RED DRAGONFLY: perches cleanly on lime slice (1.55, 0.03, 8.6) around t=46..56s (Shot 9!) & shishi-odoshi around t=32..36s!
    if (t >= 47.0 && t <= 55.5) {
      // Perched gracefully on floating lime slice!
      dragonfly.position.set(0.35, 0.04 + Math.sin(t * 1.8) * 0.015, 8.45);
      dragonfly.rotation.set(0, -0.6, 0);
    } else if (t >= 31.5 && t <= 34.5) {
      // Perched near shishi-odoshi / pampas
      dragonfly.position.set(0.72, 0.56, -1.5);
      dragonfly.rotation.set(0, 0.4, 0);
    } else {
      // Hovering & darting smoothly over pond & pampas grass
      const da = t * 1.25;
      dragonfly.position.set(
        1.1 + Math.sin(da) * 1.85,
        0.55 + Math.sin(t * 2.8) * 0.25,
        8.2 + Math.cos(da * 0.7) * 1.45
      );
      dragonfly.rotation.set(0.12, Math.atan2(Math.cos(da) * 1.85, -Math.sin(da * 0.7) * 1.45), 0);
    }
    const wingBuzz = Math.sin(t * 42.0) * 0.38;
    for (const w of dfWings) {
      w.mesh.rotation.z = w.side * wingBuzz;
    }
  }

  return { group, update };
}
