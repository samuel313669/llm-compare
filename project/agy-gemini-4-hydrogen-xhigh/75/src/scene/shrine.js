import * as THREE from 'three';
import {
  createToonMaterial,
  getWoodTexture,
  getRoofTileTexture,
  getEmaTexture,
  getSakeBarrelTexture,
  getToriiPlaqueTexture,
  getStonePillarTexture,
  markDynamic,
  mergeStaticMeshes,
  mulberry32,
} from './materials.js';

export function buildShrine(scene) {
  const group = new THREE.Group();
  group.name = 'ShrineComplex';
  const rng = mulberry32(4404);
  const terraceY = 3.26;

  const vermilionMat = createToonMaterial({ color: 0xd94632, rimStrength: 0.36 });
  const weatheredVermilionMat = createToonMaterial({ color: 0xc64937, rimStrength: 0.30 });
  const blackBaseMat = createToonMaterial({ color: 0x26242a, rimStrength: 0.20 });
  const woodMat = createToonMaterial({
    map: getWoodTexture('#6b472f', '#472c1b', 5),
    color: 0xffffff,
    rimStrength: 0.25,
  });
  const cedarWoodMat = createToonMaterial({
    map: getWoodTexture('#b6895b', '#875f38', 5),
    color: 0xffffff,
    rimStrength: 0.25,
  });
  const roofMat = createToonMaterial({ map: getRoofTileTexture(), color: 0xffffff, rimStrength: 0.32 });
  const stoneMat = createToonMaterial({ color: 0x948f8e, rimStrength: 0.25 });
  const mossCapMat = createToonMaterial({ color: 0x678f42, rimStrength: 0.30 });
  const ropeMat = createToonMaterial({ color: 0xcab178, rimStrength: 0.22 });
  const shideMat = createToonMaterial({ color: 0xfbf8ef, side: THREE.DoubleSide, rimStrength: 0.25 });
  const goldMat = createToonMaterial({ color: 0xe6bc5c, rimStrength: 0.55 });
  const lanternGlowMat = createToonMaterial({
    color: 0xfff0d6,
    emissive: 0xffab4d,
    emissiveIntensity: 0.58,
    rimStrength: 0.18,
  });
  const porcelainMat = createToonMaterial({ color: 0xfaf7f0, rimStrength: 0.38 });

  const animatedShide = [];
  const animatedLanterns = [];
  const animatedEmas = [];
  const animatedFlags = [];

  function makeShideMesh(scale = 1) {
    const s = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.065 * scale, 0.09 * scale, 0.012 * scale), shideMat);
      seg.position.set((i % 2 === 0 ? -0.02 : 0.02) * scale, -i * 0.065 * scale, 0);
      seg.rotation.z = i % 2 === 0 ? 0.22 : -0.22;
      s.add(seg);
    }
    return s;
  }

  function buildStoneLantern(withMoss = true) {
    const lg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.44), stoneMat);
    base.position.y = 0.08;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.62, 8), stoneMat);
    shaft.position.y = 0.47;
    const chudai = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.36), stoneMat);
    chudai.position.y = 0.82;
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), lanternGlowMat);
    firebox.position.y = 0.99;
    const kasa = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.20, 4), stoneMat);
    kasa.rotation.y = Math.PI / 4;
    kasa.position.y = 1.21;
    const hoju = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), stoneMat);
    hoju.position.y = 1.33;
    lg.add(base, shaft, chudai, firebox, kasa, hoju);
    if (withMoss) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 5), mossCapMat);
      m.scale.set(1.2, 0.32, 1.0);
      m.position.set(0.08, 1.22, 0.06);
      lg.add(m);
    }
    lg.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return lg;
  }

  // =========================================================================
  // 1. GRAND VERMILION TORII (X = 8.0, Z = 9.5, Y = 0) & STONE PILLAR
  // =========================================================================
  const torii = new THREE.Group();
  torii.position.set(8.0, 0, 9.5);
  const tH = 5.1;
  const tSpan = 1.65;

  for (const sx of [-tSpan, tSpan]) {
    // Black plinth shoe (柱脚黑色)
    const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.72, 14), blackBaseMat);
    shoe.position.set(sx, 0.36, 0);
    shoe.castShadow = true;
    // Slight inward tilt + faded weathered collar
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, tH - 0.6, 14), weatheredVermilionMat);
    col.position.set(sx * 0.97, tH / 2 + 0.3, 0);
    col.rotation.z = sx > 0 ? 0.03 : -0.03;
    col.castShadow = true;
    col.receiveShadow = true;
    torii.add(shoe, col);
  }
  // Nuki lower crossbeam
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.24, 0.24), vermilionMat);
  nuki.position.set(0, 3.95, 0);
  nuki.castShadow = true;
  // Curved Kasagi upper beam (with slight upturned outer ends)
  const kasagiMid = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.30, 0.38), vermilionMat);
  kasagiMid.position.set(0, 5.05, 0);
  const kasagiCap = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.14, 0.42), blackBaseMat);
  kasagiCap.position.set(0, 5.24, 0);
  torii.add(nuki, kasagiMid, kasagiCap);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.38), vermilionMat);
    wing.position.set(side * 2.28, 5.14, 0);
    wing.rotation.z = side * 0.18;
    const wingCap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.13, 0.42), blackBaseMat);
    wingCap.position.set(side * 2.30, 5.31, 0);
    wingCap.rotation.z = side * 0.18;
    torii.add(wing, wingCap);
  }
  // Center gakuzuka strut + Engraved Torii Plaque (匾额)
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, 0.22), vermilionMat);
  strut.position.set(0, 4.48, 0);
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.82, 0.08),
    createToonMaterial({ map: getToriiPlaqueTexture(), color: 0xffffff })
  );
  plaque.position.set(0, 4.48, 0.14);
  // Shimenawa rope + white shide under Nuki
  const toriiRope = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.1, 10), ropeMat);
  toriiRope.rotation.z = Math.PI / 2;
  toriiRope.position.set(0, 3.74, 0.16);
  torii.add(strut, plaque, toriiRope);
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const sh = makeShideMesh(1.3);
    sh.position.set(i * 0.6, 3.68, 0.22);
    torii.add(sh);
    animatedShide.push({ obj: sh, x: 8.0 + i * 0.6, z: 9.5, phase: i * 0.7 });
  }
  group.add(torii);

  // Carved Shrine Name Stone Pillar beside Torii (X = 10.2, Z = 10.1)
  const namePillar = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 2.05, 0.42),
    createToonMaterial({ map: getStonePillarTexture(), color: 0xffffff })
  );
  namePillar.position.set(10.25, 1.025, 10.1);
  namePillar.castShadow = true;
  namePillar.receiveShadow = true;
  group.add(namePillar);

  // =========================================================================
  // 2. APPROACH LANTERNS, PAPER LANTERN STRING & SPIDER LILIES
  // =========================================================================
  const lanternCoords = [
    [6.1, 0, 6.2], [9.9, 0, 6.2],
    [6.1, 1.25, 0.4], [9.9, 1.25, 0.4],
    [6.0, terraceY, -3.5], [10.0, terraceY, -3.5],
  ];
  for (const [lx, ly, lz] of lanternCoords) {
    const l = buildStoneLantern(true);
    l.position.set(lx, ly, lz);
    group.add(l);
  }

  // Overhead string of paper lanterns across approach (Z = 4.6)
  for (const px of [6.0, 10.0]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.9, 8), woodMat);
    pole.position.set(px, 1.95, 4.6);
    pole.castShadow = true;
    group.add(pole);
  }
  const cablePts = [
    new THREE.Vector3(6.0, 3.85, 4.6),
    new THREE.Vector3(8.0, 3.55, 4.6),
    new THREE.Vector3(10.0, 3.85, 4.6),
  ];
  const cableCurve = new THREE.CatmullRomCurve3(cablePts);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 14, 0.015, 4, false), blackBaseMat));
  const chochinRedMat = createToonMaterial({
    color: 0xffece0,
    emissive: 0xff7b42,
    emissiveIntensity: 0.62,
  });
  for (let i = 1; i <= 5; i++) {
    const u = i / 6;
    const pt = cableCurve.getPoint(u);
    const ch = new THREE.Group();
    ch.position.copy(pt);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), chochinRedMat);
    body.scale.set(1, 1.25, 1);
    body.position.y = -0.20;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), blackBaseMat);
    band.position.y = -0.04;
    ch.add(body, band);
    group.add(ch);
    animatedLanterns.push({ obj: ch, x: pt.x, z: pt.z, phase: i * 0.85 });
  }

  // Scarlet Spider Lilies (彼岸花) beside stairs & stream
  const spiderRedMat = createToonMaterial({ color: 0xe62934, rimStrength: 0.45, isFoliage: true, swayAmp: 0.03 });
  const lilyStemMat = createToonMaterial({ color: 0x4f7f38, isFoliage: true, swayAmp: 0.025 });
  const lilyClusters = [
    [5.85, 0, 2.2], [5.7, 0, 1.6], [10.1, 0, 2.4], [10.2, 0, 1.1],
    [1.4, 0, -2.5], [1.6, 0, -3.1], [-1.1, 0, -1.2],
  ];
  for (const [lx, ly, lz] of lilyClusters) {
    for (let k = 0; k < 4; k++) {
      const ox = lx + (rng() - 0.5) * 0.48;
      const oz = lz + (rng() - 0.5) * 0.48;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 5), lilyStemMat);
      stem.position.set(ox, ly + 0.17, oz);
      const umbel = new THREE.Group();
      umbel.position.set(ox, ly + 0.35, oz);
      for (let p = 0; p < 6; p++) {
        const a = (p * Math.PI * 2) / 6;
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.11, 4), spiderRedMat);
        petal.position.set(Math.cos(a) * 0.045, 0.02, Math.sin(a) * 0.045);
        petal.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1);
        umbel.add(petal);
      }
      group.add(stem, umbel);
    }
  }

  // =========================================================================
  // 3. CHOZUYA PURIFICATION PAVILION (手水舍) at (2.2, terraceY, -5.2)
  // =========================================================================
  const chozu = new THREE.Group();
  chozu.position.set(2.2, terraceY, -5.2);
  for (const [cx, cz] of [[-0.65, -0.55], [0.65, -0.55], [-0.65, 0.55], [0.65, 0.55]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.85, 8), woodMat);
    col.position.set(cx, 0.92, cz);
    col.castShadow = true;
    chozu.add(col);
  }
  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.72, 4), roofMat);
  cRoof.rotation.y = Math.PI / 4;
  cRoof.position.y = 2.18;
  cRoof.castShadow = true;
  chozu.add(cRoof);

  // Stone basin + flowing bamboo spout + ladles + floating flowers & maple leaves
  const cBasin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.68), stoneMat);
  cBasin.position.y = 0.28;
  cBasin.castShadow = true;
  cBasin.receiveShadow = true;
  const cWaterMat = createToonMaterial({ color: 0x5dc4ec, rimStrength: 0.45 });
  const cWater = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.50), cWaterMat);
  cWater.rotation.x = -Math.PI / 2;
  cWater.position.y = 0.57;
  const bambooMat = createToonMaterial({ color: 0x7da452, rimStrength: 0.28 });
  const spoutPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.78, 8), bambooMat);
  spoutPost.position.set(-0.38, 0.39, -0.22);
  const spoutPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.38, 8), bambooMat);
  spoutPipe.rotation.z = Math.PI / 2 - 0.12;
  spoutPipe.position.set(-0.22, 0.72, -0.22);
  const waterJet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.022, 0.20, 7),
    createToonMaterial({ color: 0x9ce8ff, transparent: true, opacity: 0.85 })
  );
  waterJet.position.set(-0.04, 0.63, -0.22);
  chozu.add(cBasin, cWater, spoutPost, spoutPipe, waterJet);

  // Wooden ladles across basin rim
  for (const lx of [-0.15, 0.18]) {
    const ladle = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 6), cedarWoodMat);
    handle.rotation.x = Math.PI / 2;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.055, 8), cedarWoodMat);
    cup.position.z = -0.18;
    ladle.add(handle, cup);
    ladle.position.set(lx, 0.60, 0.05);
    chozu.add(ladle);
  }
  // Floating flower blooms & leaves on Chozuya water
  const floatCols = [0xf2879d, 0xeb523b, 0xf2ca4b, 0xd94b34];
  for (let f = 0; f < 6; f++) {
    const fl = new THREE.Mesh(
      new THREE.CircleGeometry(0.045, 6),
      createToonMaterial({ color: floatCols[f % 4] })
    );
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(-0.22 + f * 0.09, 0.578, (f % 2 === 0 ? 0.1 : -0.08));
    chozu.add(fl);
  }
  group.add(chozu);

  // =========================================================================
  // 4. MAIN SHRINE HALL (社殿) at (6.8, terraceY, -8.5) (~half Atelier size)
  // =========================================================================
  const hall = new THREE.Group();
  hall.position.set(6.8, terraceY, -8.5);

  const hallDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.44, 2.7), woodMat);
  hallDeck.position.y = 0.22;
  hallDeck.castShadow = true;
  hallDeck.receiveShadow = true;
  hall.add(hallDeck);

  // Front steps
  for (let s = 0; s < 3; s++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.24), woodMat);
    st.position.set(0, 0.07 + s * 0.14, 1.85 - s * 0.22);
    hall.add(st);
  }
  // Veranda balustrade (高栏)
  for (const bx of [-1.62, 1.62]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 2.65), vermilionMat);
    rail.position.set(bx, 0.58, 0);
    hall.add(rail);
  }

  // Main Sanctuary Walls (lattice front half-open showing sacred mirror, gohei & offerings inside!)
  const bodyBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.7, 0.12), cedarWoodMat);
  bodyBack.position.set(0, 1.28, -0.95);
  const bodyLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 2.0), cedarWoodMat);
  bodyLeft.position.set(-1.34, 1.28, 0);
  const bodyRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 2.0), cedarWoodMat);
  bodyRight.position.set(1.34, 1.28, 0);
  hall.add(bodyBack, bodyLeft, bodyRight);

  // Half-open front lattice doors
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.06), woodMat);
    door.position.set(side * 0.96, 1.20, 0.96);
    hall.add(door);
  }

  // Interior Sacred Mirror (神镜), Gohei (御币) & Offerings visible through open center!
  const mirrorStand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.18), woodMat);
  mirrorStand.position.set(0, 0.52, -0.58);
  const sacredMirror = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.04, 18),
    createToonMaterial({ color: 0xfff5d4, emissive: 0xffe49c, emissiveIntensity: 0.45, rimStrength: 0.7 })
  );
  sacredMirror.rotation.x = Math.PI / 2;
  sacredMirror.position.set(0, 0.84, -0.58);
  // Gohei paper zigzags on altar
  for (const gx of [-0.45, 0.45]) {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.42, 6), cedarWoodMat);
    staff.position.set(gx, 0.65, -0.35);
    const wand = makeShideMesh(0.95);
    wand.position.set(gx, 0.86, -0.35);
    hall.add(staff, wand);
  }
  // Offerings tray (sanbo) with mochi & oranges
  const sanbo = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), cedarWoodMat);
  sanbo.position.set(0, 0.51, -0.15);
  const mochi = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), porcelainMat);
  mochi.scale.y = 0.65;
  mochi.position.set(0, 0.61, -0.15);
  hall.add(mirrorStand, sacredMirror, sanbo, mochi);

  // Curved Shrine Roof with Crossed Chigi (千木) & Katsuogi
  const shrineRoof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 1.35, 4), roofMat);
  shrineRoof.rotation.y = Math.PI / 4;
  shrineRoof.scale.set(1.12, 1.0, 0.96);
  shrineRoof.position.set(0, 2.75, 0);
  shrineRoof.castShadow = true;
  shrineRoof.receiveShadow = true;
  const sRidge = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.18, 0.24), roofMat);
  sRidge.position.set(0, 3.38, 0);
  hall.add(shrineRoof, sRidge);
  for (const cx of [-1.25, 1.25]) {
    for (const dir of [-1, 1]) {
      const chigi = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.10), goldMat);
      chigi.position.set(cx, 3.55, dir * 0.12);
      chigi.rotation.x = dir * 0.52;
      hall.add(chigi);
    }
  }
  for (let k = -1; k <= 1; k++) {
    const katsuo = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.52, 8), goldMat);
    katsuo.rotation.x = Math.PI / 2;
    katsuo.position.set(k * 0.58, 3.50, 0);
    hall.add(katsuo);
  }

  // Shimenawa, Shide, Suzu Bell, Braided Bell Rope & Offertory Box (赛钱箱)
  const hallRope = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.85, 10), ropeMat);
  hallRope.rotation.z = Math.PI / 2;
  hallRope.position.set(0, 1.85, 1.26);
  hall.add(hallRope);
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const sh = makeShideMesh(1.0);
    sh.position.set(i * 0.36, 1.78, 1.30);
    hall.add(sh);
    animatedShide.push({ obj: sh, x: 6.8 + i * 0.36, z: -7.2, phase: i * 1.1 });
  }
  const suzuBell = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), goldMat);
  suzuBell.position.set(0, 1.70, 1.32);
  const bellRope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.92, 8),
    createToonMaterial({ color: 0xe25b49 })
  );
  bellRope.position.set(0, 1.16, 1.32);
  const saisen = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.46), woodMat);
  saisen.position.set(0, 0.64, 1.26);
  hall.add(suzuBell, bellRope, saisen);
  group.add(hall);

  // Paired Komainu Guardian Lions (5.1, -6.2) & (8.5, -6.2)
  function buildKomainu(flip) {
    const kg = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.55), stoneMat);
    plinth.position.y = 0.16;
    const mossRim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.06, 8), mossCapMat);
    mossRim.position.y = 0.03;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), stoneMat);
    body.scale.set(0.95, 1.15, 1.25);
    body.position.set(0, 0.50, -0.05);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), stoneMat);
    chest.position.set(0, 0.65, 0.07);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), stoneMat);
    head.position.set(0, 0.84, 0.13);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.11), stoneMat);
    snout.position.set(0, 0.80, 0.24);
    for (const ex of [-0.09, 0.09]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 4), stoneMat);
      ear.position.set(ex, 0.98, 0.10);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.30, 7), stoneMat);
      leg.position.set(ex * 1.1, 0.45, 0.14);
      kg.add(ear, leg);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 6), stoneMat);
    tail.position.set(0, 0.60, -0.22);
    tail.rotation.x = -0.35;
    kg.add(plinth, mossRim, body, chest, head, snout, tail);
    kg.rotation.y = flip ? -0.22 : 0.22;
    kg.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return kg;
  }
  const komaL = buildKomainu(false);
  komaL.position.set(5.2, terraceY, -6.2);
  const komaR = buildKomainu(true);
  komaR.position.set(8.4, terraceY, -6.2);
  group.add(komaL, komaR);

  // Ema Rack (绘马架) at (4.2, terraceY, -7.2) with painted plaques
  const emaRack = new THREE.Group();
  emaRack.position.set(4.1, terraceY, -7.3);
  emaRack.rotation.y = 0.35;
  for (const px of [-0.62, 0.62]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.08), woodMat);
    post.position.set(px, 0.72, 0);
    emaRack.add(post);
  }
  const eRoof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.42), woodMat);
  eRoof.position.y = 1.48;
  emaRack.add(eRoof);
  for (let row = 0; row < 2; row++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.04, 0.04), woodMat);
    bar.position.y = 0.65 + row * 0.42;
    emaRack.add(bar);
    for (let k = 0; k < 5; k++) {
      const ema = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.14, 0.025),
        createToonMaterial({ map: getEmaTexture(row * 5 + k), color: 0xffffff })
      );
      ema.position.set(-0.46 + k * 0.23, 0.50 + row * 0.42, 0.03);
      emaRack.add(ema);
      animatedEmas.push({ obj: ema, x: 4.1, z: -7.3, phase: (row * 5 + k) * 0.65 });
    }
  }
  group.add(emaRack);

  // Omikuji Rack (神签架) at (4.1, terraceY, -9.2) tied with white fortune papers
  const omiRack = new THREE.Group();
  omiRack.position.set(4.1, terraceY, -9.2);
  omiRack.rotation.y = 0.25;
  for (const px of [-0.55, 0.55]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.15, 0.07), woodMat);
    post.position.set(px, 0.575, 0);
    omiRack.add(post);
  }
  const fortuneMat = createToonMaterial({ color: 0xfbf9f3 });
  for (let r = 0; r < 3; r++) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.1, 4), ropeMat);
    wire.rotation.z = Math.PI / 2;
    wire.position.y = 0.45 + r * 0.26;
    omiRack.add(wire);
    for (let f = 0; f < 9; f++) {
      const slip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.012), fortuneMat);
      slip.position.set(-0.42 + f * 0.105, 0.37 + r * 0.26, 0.01);
      slip.rotation.z = (rng() - 0.5) * 0.18;
      omiRack.add(slip);
    }
  }
  group.add(omiRack);

  // Stacked Ceremonial Sake Barrels (奉纳酒樽) at (9.4, terraceY, -6.9)
  const sakeGroup = new THREE.Group();
  sakeGroup.position.set(9.45, terraceY, -6.9);
  sakeGroup.rotation.y = -0.35;
  const barrelMat0 = createToonMaterial({ map: getSakeBarrelTexture(0), color: 0xffffff });
  const barrelMat1 = createToonMaterial({ map: getSakeBarrelTexture(1), color: 0xffffff });
  const barrelMat2 = createToonMaterial({ map: getSakeBarrelTexture(2), color: 0xffffff });
  const bMats = [barrelMat0, barrelMat1, barrelMat2];
  for (let row = 0; row < 2; row++) {
    const count = 3 - row;
    for (let c = 0; c < count; c++) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.38, 12), bMats[(row + c) % 3]);
      barrel.position.set((c - (count - 1) / 2) * 0.46, 0.20 + row * 0.40, 0);
      barrel.castShadow = true;
      sakeGroup.add(barrel);
    }
  }
  group.add(sakeGroup);

  // =========================================================================
  // 5. INARI MINI-SHRINE (稻荷小祠) at Back-Right Corner (10.7, terraceY, -10.5)
  // =========================================================================
  const inariGroup = new THREE.Group();
  inariGroup.position.set(10.65, terraceY, -10.55);
  inariGroup.rotation.y = -0.68;

  // Row of 4 miniature vermilion Torii & red flags leading to Inari shrine
  for (let i = 0; i < 4; i++) {
    const zPos = 2.4 - i * 0.56;
    const mTorii = new THREE.Group();
    mTorii.position.set(0, 0, zPos);
    for (const mx of [-0.34, 0.34]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 1.05, 8), vermilionMat);
      p.position.set(mx, 0.525, 0);
      mTorii.add(p);
    }
    const topB = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.09, 0.10), vermilionMat);
    topB.position.y = 1.05;
    const midB = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.08), vermilionMat);
    midB.position.y = 0.84;
    mTorii.add(topB, midB);
    inariGroup.add(mTorii);

    // Red nobori flags flanking mini Torii
    for (const fx of [-0.54, 0.54]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.95, 5), cedarWoodMat);
      pole.position.set(fx, 0.475, zPos + 0.15);
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 0.48),
        createToonMaterial({ color: 0xdf3a2c, side: THREE.DoubleSide })
      );
      flag.position.set(fx + 0.10, 0.68, zPos + 0.15);
      inariGroup.add(pole, flag);
      animatedFlags.push({ obj: flag, x: 10.65, z: -10.55 + zPos, phase: i * 0.7 + fx });
    }
  }

  // Inari miniature shrine building + fox statues + porcelain fox figurines
  const inariBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 1.05), stoneMat);
  inariBase.position.y = 0.12;
  const inariBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.72), vermilionMat);
  inariBody.position.y = 0.58;
  const inariRoof = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.46, 4), roofMat);
  inariRoof.rotation.y = Math.PI / 4;
  inariRoof.position.y = 1.14;
  inariGroup.add(inariBase, inariBody, inariRoof);

  function buildFoxStatue(scale = 1, withBib = true) {
    const fg = new THREE.Group();
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.10 * scale, 0.28 * scale, 7), porcelainMat);
    b.position.y = 0.14 * scale;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.075 * scale, 8, 8), porcelainMat);
    h.position.set(0, 0.30 * scale, 0.03 * scale);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.035 * scale, 0.09 * scale, 6), porcelainMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.29 * scale, 0.10 * scale);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05 * scale, 0.20 * scale, 6), porcelainMat);
    tail.position.set(0, 0.16 * scale, -0.09 * scale);
    tail.rotation.x = -0.4;
    fg.add(b, h, snout, tail);
    for (const ex of [-0.04 * scale, 0.04 * scale]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.024 * scale, 0.09 * scale, 4), porcelainMat);
      ear.position.set(ex, 0.39 * scale, 0.02 * scale);
      fg.add(ear);
    }
    if (withBib) {
      const bib = new THREE.Mesh(new THREE.ConeGeometry(0.085 * scale, 0.09 * scale, 8), vermilionMat);
      bib.rotation.x = Math.PI;
      bib.position.set(0, 0.22 * scale, 0.03 * scale);
      fg.add(bib);
    }
    return fg;
  }

  for (const fx of [-0.52, 0.52]) {
    const fox = buildFoxStatue(1.0, true);
    fox.position.set(fx, 0.24, 0.45);
    inariGroup.add(fox);
  }
  // Tiny white porcelain fox figurines crowded on steps + tiny sake cups
  for (let k = 0; k < 5; k++) {
    const miniFox = buildFoxStatue(0.42, false);
    miniFox.position.set(-0.28 + k * 0.14, 0.24, 0.54 + (k % 2) * 0.06);
    inariGroup.add(miniFox);
  }
  for (const ox of [-0.14, 0.14]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.04, 8), porcelainMat);
    cup.position.set(ox, 0.26, 0.42);
    inariGroup.add(cup);
  }
  group.add(inariGroup);

  // =========================================================================
  // 6. SMALL STONE HOKORA BY GINKGO ROOTS (-0.65, terraceY, -4.85)
  // =========================================================================
  const hokora = new THREE.Group();
  hokora.position.set(-0.65, terraceY, -4.85);
  hokora.rotation.y = 0.25;
  const hkBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.50), stoneMat);
  hkBase.position.y = 0.14;
  const hkRoom = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.40), stoneMat);
  hkRoom.position.y = 0.49;
  const hkRoof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.28, 4), stoneMat);
  hkRoof.rotation.y = Math.PI / 4;
  hkRoof.position.y = 0.84;
  hokora.add(hkBase, hkRoom, hkRoof);
  group.add(hokora);

  animatedShide.forEach((x) => markDynamic(x.obj));
  animatedLanterns.forEach((x) => markDynamic(x.obj));
  animatedEmas.forEach((x) => markDynamic(x.obj));
  animatedFlags.forEach((x) => markDynamic(x.obj));

  mergeStaticMeshes(group);
  scene.add(group);

  function update(t, gustAtFn) {
    for (const item of animatedShide) {
      const g = gustAtFn(item.x, item.z);
      item.obj.rotation.z = Math.sin(t * 2.1 + item.phase) * 0.08 * (1 + g * 3.8);
      item.obj.rotation.x = g * 0.35 + Math.cos(t * 1.7 + item.phase) * 0.05;
    }
    for (const item of animatedLanterns) {
      const g = gustAtFn(item.x, item.z);
      item.obj.rotation.x = g * 0.38 + Math.sin(t * 2.0 + item.phase) * 0.06 * (1 + g * 2.4);
      item.obj.rotation.z = Math.cos(t * 1.6 + item.phase) * 0.04;
    }
    for (const item of animatedEmas) {
      const g = gustAtFn(item.x, item.z);
      item.obj.rotation.x = g * 0.42 + Math.sin(t * 3.2 + item.phase) * 0.05 * (1 + g * 4.5);
      item.obj.rotation.z = Math.cos(t * 2.6 + item.phase) * 0.04 * (1 + g * 2.8);
    }
    for (const item of animatedFlags) {
      const g = gustAtFn(item.x, item.z);
      item.obj.rotation.y = Math.sin(t * 3.4 + item.phase) * (0.14 + g * 0.55);
    }
  }

  return { group, update };
}
