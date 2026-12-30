import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG } from './config.js';
import { createToonMaterial, createToonMesh } from './toonMaterials.js';

/**
 * Builds all living creatures (Sections 13.6 & 13.7):
 * - Calico/Ginger Cat (curled sleeping on cushion, waking to stretch, strolling onto engawa & pond bank, pawing at leaves, looking up when camera nears!)
 * - Inari White Fox (appearing quietly under Inari mini-torii, sitting serenely, ducking behind torii pillar when camera approaches!)
 * - 5 Japanese Sparrows (hopping/flying between Torii, Stone Lanterns & Chozuya to drink, flushing on wind gusts or close camera!) + 1 distant gliding Crow
 * - 6 Sinuous Koi Fish (Kohaku red-white & Yamabuki gold swimming beneath lime slices & visible through front pond cutaway; nudge fallen leaves & scatter/regroup when camera nears!)
 * - 1 Pond Turtle sunbathing on a floating Lime Slice, sliding into water & climbing onto another lime!
 * - 3 Red Dragonflies (Akatombo) hovering & perching on lime slices and shishi-odoshi tip!
 * - 3 Goldfish circling inside the glazed Ceramic Water Jar (大陶缸)!
 */
export function buildCreatures(scene, textures, anchors) {
  const rng = createRNG(13675);
  const root = new THREE.Group();
  root.name = 'creatures';

  // =========================================================================
  // 1. THE ATELIER CAT (Ginger-White Calico Anime Cat)
  // =========================================================================
  const catRoot = new THREE.Group();
  catRoot.name = 'atelierCat';
  const catCream = createToonMaterial({ color: 0xfaf2e4, rimStrength: 0.25 });
  const catGinger = createToonMaterial({ color: 0xde8238, rimStrength: 0.28 });
  const catDark = createToonMaterial({ color: 0x2b2228 });

  const catBody = createToonMesh(new THREE.CapsuleGeometry(0.145, 0.26, 6, 12), catCream, { outline: 0.01 });
  catBody.rotation.x = Math.PI / 2;
  catBody.position.y = 0.16;
  catRoot.add(catBody);
  // Ginger saddle patch
  const saddle = createToonMesh(new THREE.SphereGeometry(0.148, 10, 8), catGinger, { castShadow: false });
  saddle.scale.set(0.95, 0.8, 1.15);
  saddle.position.set(0, 0.2, -0.02);
  catRoot.add(saddle);

  // Articulated Head (tilts up to look straight at camera when viewer zooms close!)
  const catHeadPivot = new THREE.Group();
  catHeadPivot.position.set(0, 0.25, 0.2);
  const cHead = createToonMesh(new THREE.SphereGeometry(0.132, 12, 10), catCream, { outline: 0.01 });
  catHeadPivot.add(cHead);
  // Pointed ears
  for (const ex of [-0.075, 0.075]) {
    const ear = createToonMesh(new THREE.ConeGeometry(0.048, 0.11, 5), catGinger, { outline: 0.007 });
    ear.position.set(ex, 0.125, -0.01);
    ear.rotation.z = -ex * 2.5;
    catHeadPivot.add(ear);
  }
  // Cute dark eyes & pink nose
  for (const ex of [-0.046, 0.046]) {
    catHeadPivot.add(createToonMesh(new THREE.SphereGeometry(0.016, 6, 5), catDark, { castShadow: false }).translateX(ex).translateY(0.018).translateZ(0.12));
  }
  catHeadPivot.add(createToonMesh(new THREE.SphereGeometry(0.014, 6, 5), createToonMaterial({ color: 0xe88a92 }), { castShadow: false }).translateY(-0.012).translateZ(0.13));
  catRoot.add(catHeadPivot);

  // Articulated Front Paws & Swishing Tail
  const catRightPaw = createToonMesh(new THREE.CapsuleGeometry(0.036, 0.11, 4, 6), catCream, { outline: 0.007 });
  catRightPaw.position.set(-0.075, 0.07, 0.14);
  catRoot.add(catRightPaw);
  const catLeftPaw = createToonMesh(new THREE.CapsuleGeometry(0.036, 0.11, 4, 6), catCream, { outline: 0.007 });
  catLeftPaw.position.set(0.075, 0.07, 0.14);
  catRoot.add(catLeftPaw);
  const catTailPivot = new THREE.Group();
  catTailPivot.position.set(0, 0.2, -0.2);
  const cTail = createToonMesh(new THREE.CapsuleGeometry(0.032, 0.28, 4, 7), catGinger, { outline: 0.008 });
  cTail.position.set(0, 0.12, -0.09);
  cTail.rotation.x = -0.65;
  catTailPivot.add(cTail);
  catRoot.add(catTailPivot);

  catRoot.position.copy(anchors.catCushionPos);
  root.add(catRoot);

  // =========================================================================
  // 2. INARI WHITE FOX (白狐 — shy kitsune under mini vermilion Torii!)
  // =========================================================================
  const foxRoot = new THREE.Group();
  foxRoot.name = 'inariWhiteFox';
  const foxWhite = createToonMaterial({ color: 0xfbf7f0, rimStrength: 0.34 });
  const foxRed = createToonMaterial({ color: PALETTE.vermilion, rimStrength: 0.25 });

  const foxTorso = createToonMesh(new THREE.CapsuleGeometry(0.13, 0.34, 6, 10), foxWhite, { outline: 0.01 });
  foxTorso.position.set(0, 0.32, 0);
  foxTorso.rotation.x = 0.55;
  foxRoot.add(foxTorso);
  const foxHead = createToonMesh(new THREE.SphereGeometry(0.115, 10, 8), foxWhite, { outline: 0.01 });
  foxHead.position.set(0, 0.56, 0.14);
  foxRoot.add(foxHead);
  const foxSnout = createToonMesh(new THREE.ConeGeometry(0.048, 0.16, 6), foxWhite, { outline: 0.007 });
  foxSnout.rotation.x = Math.PI / 2;
  foxSnout.position.set(0, 0.54, 0.25);
  foxRoot.add(foxSnout);
  for (const ex of [-0.06, 0.06]) {
    const fEar = createToonMesh(new THREE.ConeGeometry(0.036, 0.13, 5), foxWhite, { outline: 0.007 });
    fEar.position.set(ex, 0.68, 0.11);
    foxRoot.add(fEar);
    const tip = createToonMesh(new THREE.ConeGeometry(0.02, 0.05, 5), foxRed, { castShadow: false });
    tip.position.set(ex, 0.72, 0.11);
    foxRoot.add(tip);
  }
  const foxTailPivot = new THREE.Group();
  foxTailPivot.position.set(0, 0.22, -0.14);
  const fTail = createToonMesh(new THREE.CapsuleGeometry(0.085, 0.32, 5, 8), foxWhite, { outline: 0.009 });
  fTail.position.set(0, 0.16, -0.14);
  fTail.rotation.x = -0.58;
  foxTailPivot.add(fTail);
  foxRoot.add(foxTailPivot);

  foxRoot.position.copy(anchors.inariFoxSpot);
  foxRoot.rotation.y = -0.4;
  root.add(foxRoot);

  // =========================================================================
  // 3. 5 JAPANESE SPARROWS (麻雀) & 1 DISTANT GLIDING CROW (乌鸦)
  // =========================================================================
  const sparrowBodyMat = createToonMaterial({ color: 0x8d6342, rimStrength: 0.24 });
  const sparrowBellyMat = createToonMaterial({ color: 0xf4ece0 });
  const sparrowSpots = [
    anchors.toriiPerchSpot.clone(),
    anchors.toriiPerchSpot.clone().add(new THREE.Vector3(0.55, -0.05, 0)),
    new THREE.Vector3(DIORAMA.SANDO_X - 1.98, 2.02, 3.35), // On stone lantern roof
    anchors.chozuyaDrinkSpot.clone(),                      // Drinking at Chozuya basin!
    new THREE.Vector3(DIORAMA.SANDO_X + 1.98, 3.1, 0.25),
  ];
  const sparrows = [];
  for (let i = 0; i < sparrowSpots.length; i++) {
    const sg = new THREE.Group();
    const body = createToonMesh(new THREE.SphereGeometry(0.078, 8, 7), sparrowBodyMat, { outline: 0.007 });
    body.scale.set(0.95, 0.85, 1.32);
    sg.add(body);
    const belly = createToonMesh(new THREE.SphereGeometry(0.068, 8, 6), sparrowBellyMat, { castShadow: false });
    belly.position.set(0, -0.02, 0.02);
    sg.add(belly);
    const beak = createToonMesh(new THREE.ConeGeometry(0.018, 0.05, 5), createToonMaterial({ color: 0x3b302c }), { castShadow: false });
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.01, 0.11);
    sg.add(beak);
    const wingL = createToonMesh(new THREE.PlaneGeometry(0.16, 0.09), sparrowBodyMat, { castShadow: false });
    wingL.position.set(-0.08, 0.02, 0);
    wingL.rotation.x = -Math.PI / 2;
    sg.add(wingL);
    const wingR = createToonMesh(new THREE.PlaneGeometry(0.16, 0.09), sparrowBodyMat, { castShadow: false });
    wingR.position.set(0.08, 0.02, 0);
    wingR.rotation.x = -Math.PI / 2;
    sg.add(wingR);
    sg.position.copy(sparrowSpots[i]);
    root.add(sg);
    sparrows.push({
      group: sg,
      wingL,
      wingR,
      homePos: sparrowSpots[i].clone(),
      altPos: sparrowSpots[(i + 2) % sparrowSpots.length].clone(),
      phase: i * 1.65,
      isDrinker: i === 3,
      flushAmount: 0,
    });
  }

  // Distant Gliding Crow high in the autumn sky
  const crowGroup = new THREE.Group();
  crowGroup.name = 'skyCrow';
  const crowMat = createToonMaterial({ color: 0x201f29, side: THREE.DoubleSide });
  crowGroup.add(createToonMesh(new THREE.CapsuleGeometry(0.08, 0.24, 4, 6), crowMat, { castShadow: false }).rotateX(Math.PI / 2));
  const crowWingL = createToonMesh(new THREE.PlaneGeometry(0.55, 0.2), crowMat, { castShadow: false });
  crowWingL.rotation.x = -Math.PI / 2;
  crowWingL.position.x = -0.28;
  crowGroup.add(crowWingL);
  const crowWingR = createToonMesh(new THREE.PlaneGeometry(0.55, 0.2), crowMat, { castShadow: false });
  crowWingR.rotation.x = -Math.PI / 2;
  crowWingR.position.x = 0.28;
  crowGroup.add(crowWingR);
  crowGroup.position.set(-8, 16.5, -14);
  root.add(crowGroup);

  // =========================================================================
  // 4. 6 KOI FISH IN THE FRUIT TART POND + 1 POND TURTLE + 3 GOLDFISH IN JAR
  // =========================================================================
  const koiList = [];
  const koiKohakuMat = createToonMaterial({ map: textures.koiKohaku, specStrength: 0.48, rimStrength: 0.3 });
  const koiGoldMat = createToonMaterial({ map: textures.koiGold, specStrength: 0.52, rimStrength: 0.34 });

  for (let i = 0; i < 6; i++) {
    const kg = new THREE.Group();
    const mat = i % 2 === 0 ? koiKohakuMat : koiGoldMat;
    const body = createToonMesh(new THREE.CapsuleGeometry(0.11, 0.34, 5, 10), mat, { outline: 0.008, castShadow: false });
    body.rotation.x = Math.PI / 2;
    body.scale.set(0.85, 1.0, 1.15);
    kg.add(body);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.24);
    const tailFin = createToonMesh(new THREE.ConeGeometry(0.12, 0.22, 4), mat, { castShadow: false });
    tailFin.rotation.x = Math.PI / 2;
    tailFin.scale.set(0.28, 1.0, 1.15);
    tailFin.position.z = -0.09;
    tailPivot.add(tailFin);
    kg.add(tailPivot);
    for (const side of [-1, 1]) {
      const fin = createToonMesh(new THREE.PlaneGeometry(0.14, 0.08), mat, { castShadow: false });
      fin.rotation.x = -Math.PI / 2;
      fin.position.set(side * 0.12, -0.02, 0.06);
      kg.add(fin);
    }
    const sc = 0.85 + rng() * 0.32;
    kg.scale.setScalar(sc);
    root.add(kg);
    koiList.push({
      group: kg,
      tailPivot,
      orbitR: 0.95 + (i % 3) * 0.72,
      depthY: -0.22 - (i % 3) * 0.36, // Some near top, some deeper -> super visible through front pond cutaway!
      speed: (i % 2 === 0 ? 1 : -1) * (0.28 + rng() * 0.16),
      phase: i * 1.08,
      scatterOffset: 0,
    });
  }

  // Cute Pond Turtle sunbathing on a floating Lime Slice!
  const turtleGroup = new THREE.Group();
  turtleGroup.name = 'pondTurtle';
  const shellMat = createToonMaterial({ color: 0x3b6e3f, rimStrength: 0.26 });
  const skinMat = createToonMaterial({ color: 0x6ca44c, rimStrength: 0.24 });
  const shell = createToonMesh(new THREE.SphereGeometry(0.17, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), shellMat, { outline: 0.008, castShadow: false });
  shell.scale.set(0.95, 0.78, 1.18);
  turtleGroup.add(shell);
  const tHead = createToonMesh(new THREE.SphereGeometry(0.058, 8, 6), skinMat, { outline: 0.006, castShadow: false });
  tHead.position.set(0, 0.055, 0.21);
  turtleGroup.add(tHead);
  for (const [lx, lz] of [[-0.13, 0.1], [0.13, 0.1], [-0.12, -0.1], [0.12, -0.1]]) {
    const leg = createToonMesh(new THREE.SphereGeometry(0.045, 6, 5), skinMat, { castShadow: false });
    leg.scale.set(1.2, 0.55, 0.9);
    leg.position.set(lx, 0.025, lz);
    turtleGroup.add(leg);
  }
  turtleGroup.position.copy(anchors.limePadsWorld[0]);
  root.add(turtleGroup);

  // 3 Tiny Bright Orange Goldfish circling inside the Glazed Ceramic Water Jar (大陶缸)!
  const jarGoldfish = [];
  const gfMat = createToonMaterial({ color: 0xf46024, rimStrength: 0.3 });
  for (let i = 0; i < 3; i++) {
    const fg = new THREE.Group();
    const b = createToonMesh(new THREE.CapsuleGeometry(0.022, 0.065, 4, 6), gfMat, { castShadow: false });
    b.rotation.x = Math.PI / 2;
    fg.add(b);
    const t = createToonMesh(new THREE.ConeGeometry(0.026, 0.045, 3), gfMat, { castShadow: false });
    t.rotation.x = Math.PI / 2;
    t.position.z = -0.055;
    fg.add(t);
    root.add(fg);
    jarGoldfish.push({ group: fg, radius: 0.12 + i * 0.075, speed: 0.85 - i * 0.16, phase: i * 2.1 });
  }

  // =========================================================================
  // 5. 3 RED DRAGONFLIES (红蜻蜓 — hovering & perching on lime slices / shishi-odoshi!)
  // =========================================================================
  const dragonflies = [];
  const dfBodyMat = createToonMaterial({ color: 0xdf2e24, rimStrength: 0.35 });
  const dfWingMat = new THREE.MeshBasicMaterial({ color: 0xecf8ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const dfPerches = [
    anchors.limePadsWorld[1].clone().add(new THREE.Vector3(0.15, 0.08, 0)),
    anchors.shishiPerchPos.clone(),
    anchors.limePadsWorld[2].clone().add(new THREE.Vector3(-0.1, 0.08, 0.1)),
  ];
  for (let i = 0; i < 3; i++) {
    const dg = new THREE.Group();
    const abd = createToonMesh(new THREE.CylinderGeometry(0.012, 0.008, 0.26, 6), dfBodyMat, { castShadow: false });
    abd.rotation.x = Math.PI / 2;
    dg.add(abd);
    const wings = [];
    for (const wz of [0.02, -0.025]) {
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.048), dfWingMat);
        w.rotation.x = -Math.PI / 2;
        w.position.set(side * 0.11, 0.018, wz);
        dg.add(w);
        wings.push({ mesh: w, side });
      }
    }
    dg.position.copy(dfPerches[i]);
    root.add(dg);
    dragonflies.push({
      group: dg,
      wings,
      perchPos: dfPerches[i],
      phase: i * 2.15,
    });
  }

  scene.add(root);

  return {
    root,
    cat: {
      root: catRoot,
      headPivot: catHeadPivot,
      rightPaw: catRightPaw,
      leftPaw: catLeftPaw,
      tailPivot: catTailPivot,
      cushionPos: anchors.catCushionPos.clone(),
    },
    fox: {
      root: foxRoot,
      tailPivot: foxTailPivot,
      homePos: anchors.inariFoxSpot.clone(),
    },
    sparrows,
    crow: { group: crowGroup, wingL: crowWingL, wingR: crowWingR },
    koiList,
    turtle: { group: turtleGroup, pads: anchors.limePadsWorld },
    jarGoldfish: { list: jarGoldfish, center: anchors.goldfishJarPos },
    dragonflies,
  };
}
