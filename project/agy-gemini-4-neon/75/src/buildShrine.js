import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG } from './config.js';
import { createToonMaterial, createToonMesh, TOON_UNIFORMS } from './toonMaterials.js';

/**
 * Builds the complete Autumn Shinto Shrine (Section 9):
 * - 9.1 Main Vermilion Torii (weathered red lacquer, black boots, shimenawa, calligraphy plaque) + Shrine Name Stone Pillar + Flat Sando + 16 worn concave Stone Stairs + 3 pairs of mossy Stone Lanterns + Overhead Paper Chochin Lantern string
 * - 9.2 Chozuya Purification Pavilion (4 pillars, tiled roof, stone basin with flowing bamboo spout, wooden ladles, hana-chozu floating blossoms & maple leaves, terrace overflow chute)
 * - 9.3 Main Shrine Hall (curved roof with crossed chigi & katsuogi, thick shimenawa & shide, bell & colorful rope, saisen box, half-open lattice doors revealing sacred mirror, gohei & offerings, pair of Komainu, Ema rack, Omikuji rack, stacked painted Sake Barrels)
 * - 9.4 Inari Sub-Shrine (5 mini vermilion torii gates + fluttering red nobori flags + red-bibbed fox guardians + tiny white ceramic foxes, sake cups & offerings)
 * - 9.5 Small Stone Hokora beside the Sacred Ginkgo roots
 */
export function buildShrine(scene, textures) {
  const rng = createRNG(90975);
  const root = new THREE.Group();
  root.name = 'autumnShrine';

  const SX = DIORAMA.SANDO_X; // 7.8
  const TY = DIORAMA.TERRACE_Y; // 3.2

  // Materials
  const vermMat = createToonMaterial({
    color: PALETTE.vermilionWeathered,
    specStrength: 0.28,
    rimStrength: 0.3,
    shadowTintStrength: 0.42,
  });
  const blackBootMat = createToonMaterial({ color: 0x26242b, specStrength: 0.25, rimStrength: 0.16 });
  const woodDarkMat = createToonMaterial({ color: PALETTE.woodDark, rimStrength: 0.18 });
  const woodMidMat = createToonMaterial({ color: PALETTE.woodMid, rimStrength: 0.2 });
  const woodWarmMat = createToonMaterial({ color: PALETTE.woodWarm, rimStrength: 0.22 });
  const roofMat = createToonMaterial({ color: PALETTE.roofTile, specStrength: 0.34, rimStrength: 0.28 });
  const stoneLightMat = createToonMaterial({ color: PALETTE.stoneLight, rimStrength: 0.18, komorebi: 0.55 });
  const stoneMidMat = createToonMaterial({ color: PALETTE.stoneMid, rimStrength: 0.2 });
  const ropeMat = createToonMaterial({ color: 0xd9be7a, rimStrength: 0.2 });
  const whitePaperMat = createToonMaterial({ color: 0xfbf7ee, side: THREE.DoubleSide, rimStrength: 0.2 });
  const goldMat = createToonMaterial({ color: PALETTE.brassGold, specStrength: 0.78, rimStrength: 0.4 });
  const mossMat = createToonMaterial({ color: PALETTE.mossLight, rimStrength: 0.22 });

  const shrineLanternMats = [];
  const swayingPaperLanterns = [];
  const swayingShide = [];
  const swayingEma = [];
  const swayingOmikuji = [];
  const swayingFlags = [];

  // Helper: White zigzag paper Shide (纸垂)
  const makeShide = (scale = 1.0) => {
    const sg = new THREE.Group();
    const s1 = createToonMesh(new THREE.PlaneGeometry(0.11 * scale, 0.24 * scale), whitePaperMat, { castShadow: false });
    s1.position.y = -0.12 * scale;
    sg.add(s1);
    const s2 = createToonMesh(new THREE.PlaneGeometry(0.09 * scale, 0.18 * scale), whitePaperMat, { castShadow: false });
    s2.position.set(0.045 * scale, -0.26 * scale, 0.004);
    s2.rotation.z = -0.22;
    sg.add(s2);
    return sg;
  };

  // Helper: Braided Shimenawa Rope (注连绳)
  const makeShimenawa = (width, radius = 0.08, shideCount = 4) => {
    const g = new THREE.Group();
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = (t - 0.5) * width;
      const y = -Math.sin(t * Math.PI) * (width * 0.09);
      pts.push(new THREE.Vector3(x, y, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const rope = createToonMesh(new THREE.TubeGeometry(curve, 16, radius, 7, false), ropeMat, { outline: 0.01 });
    g.add(rope);
    for (let i = 0; i < shideCount; i++) {
      const t = (i + 0.5) / shideCount;
      const p = curve.getPoint(t);
      const sh = makeShide(radius * 12);
      sh.position.copy(p);
      g.add(sh);
      swayingShide.push({ group: sh, phase: i * 1.15 + width });
    }
    return g;
  };

  // Helper: Traditional Moss-Topped Stone Lantern (石灯笼)
  const makeStoneLantern = (x, y, z, scale = 1.0) => {
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    lg.scale.setScalar(scale);
    lg.add(createToonMesh(new THREE.CylinderGeometry(0.28, 0.34, 0.14, 6), stoneMidMat, { outline: 0.012 }).translateY(0.07));
    lg.add(createToonMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.72, 8), stoneLightMat, { outline: 0.012 }).translateY(0.5));
    lg.add(createToonMesh(new THREE.CylinderGeometry(0.26, 0.18, 0.12, 6), stoneMidMat, { outline: 0.012 }).translateY(0.9));
    const glowMat = createToonMaterial({ color: 0xfff3d4, emissive: 0xffc668, emissiveIntensity: 0.42 });
    shrineLanternMats.push(glowMat);
    lg.add(createToonMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 6), glowMat, { outline: 0.008 }).translateY(1.1));
    lg.add(createToonMesh(new THREE.ConeGeometry(0.38, 0.26, 6), stoneMidMat, { outline: 0.014 }).translateY(1.36));
    lg.add(createToonMesh(new THREE.SphereGeometry(0.07, 8, 6), stoneLightMat).translateY(1.52));
    // Moss patch + autumn leaf on lantern roof
    const mCap = createToonMesh(new THREE.SphereGeometry(0.14, 7, 5), mossMat, { castShadow: false });
    mCap.scale.set(1.2, 0.35, 1.0);
    mCap.position.set(0.1, 1.35, 0.08);
    lg.add(mCap);
    root.add(lg);
    return lg;
  };

  // =========================================================================
  // 9.1 MAIN VERMILION TORII, SHRINE NAME PILLAR, FLAT SANDO & STONE STAIRS
  // =========================================================================
  const toriiGroup = new THREE.Group();
  toriiGroup.name = 'mainTorii';
  const toriiH = 5.15;
  const colSpan = 2.85;
  toriiGroup.position.set(SX, 0.02, DIORAMA.TORII_Z);

  for (const side of [-1, 1]) {
    const cx = side * (colSpan / 2);
    // Stone plinth & black column boot (柱脚黑色)
    const plinth = createToonMesh(new THREE.CylinderGeometry(0.28, 0.33, 0.26, 10), stoneMidMat, { outline: 0.014 });
    plinth.position.set(cx, 0.13, 0);
    toriiGroup.add(plinth);
    const boot = createToonMesh(new THREE.CylinderGeometry(0.21, 0.25, 0.72, 12), blackBootMat, { outline: 0.014 });
    boot.position.set(cx, 0.62, 0);
    toriiGroup.add(boot);
    // Main tall vermilion pillar (slightly canted inward for authentic Myojin Torii elegance!)
    const pillar = createToonMesh(new THREE.CylinderGeometry(0.175, 0.205, toriiH - 0.85, 14), vermMat, { outline: 0.016 });
    pillar.position.set(cx * 0.96, 0.92 + (toriiH - 0.85) / 2, 0);
    pillar.rotation.z = side * 0.028;
    toriiGroup.add(pillar);
    // Daiwa collar ring at pillar top
    const collar = createToonMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), blackBootMat);
    collar.position.set(cx * 0.91, toriiH - 0.14, 0);
    toriiGroup.add(collar);
  }

  // Curved Kasagi top lintel (笠木) with upturned tips & black roof cap!
  const kasagiCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.42, toriiH + 0.36, 0),
    new THREE.Vector3(-1.35, toriiH + 0.1, 0),
    new THREE.Vector3(0, toriiH + 0.04, 0),
    new THREE.Vector3(1.35, toriiH + 0.1, 0),
    new THREE.Vector3(2.42, toriiH + 0.36, 0),
  ]);
  const kasagiGeo = new THREE.TubeGeometry(kasagiCurve, 22, 0.16, 8, false);
  const kasagi = createToonMesh(kasagiGeo, vermMat, { outline: 0.018 });
  kasagi.scale.set(1, 0.95, 1.35);
  toriiGroup.add(kasagi);
  const kasagiCap = createToonMesh(kasagiGeo, blackBootMat, { outline: 0.016 });
  kasagiCap.position.y = 0.14;
  kasagiCap.scale.set(1.02, 0.52, 1.48);
  toriiGroup.add(kasagiCap);

  // Lower Nuki tie beam (貫) + wedges + central Gakuzuka strut + Calligraphy Plaque (匾额)
  const nuki = createToonMesh(new THREE.BoxGeometry(3.85, 0.22, 0.18), vermMat, { outline: 0.016 });
  nuki.position.set(0, toriiH - 0.72, 0);
  toriiGroup.add(nuki);
  const strut = createToonMesh(new THREE.BoxGeometry(0.22, 0.74, 0.16), vermMat, { outline: 0.012 });
  strut.position.set(0, toriiH - 0.36, 0);
  toriiGroup.add(strut);

  const plaque = createToonMesh(
    new THREE.BoxGeometry(0.56, 0.84, 0.08),
    createToonMaterial({ map: textures.toriiPlaque, specStrength: 0.3 }),
    { name: 'toriiPlaque', outline: 0.012 }
  );
  plaque.position.set(0, toriiH - 0.35, 0.11);
  toriiGroup.add(plaque);

  // Shimenawa rope with white Shide slung beneath Nuki
  const toriiRope = makeShimenawa(2.45, 0.075, 4);
  toriiRope.position.set(0, toriiH - 0.92, 0.1);
  toriiGroup.add(toriiRope);

  root.add(toriiGroup);

  // Shrine Name Stone Pillar (社名石柱) beside Torii
  const namePillar = createToonMesh(
    new THREE.BoxGeometry(0.46, 2.25, 0.44),
    createToonMaterial({ map: textures.shrinePillar, rimStrength: 0.18 }),
    { name: 'shrineNamePillar', outline: 0.016 }
  );
  namePillar.position.set(SX + 2.2, 1.22, DIORAMA.TORII_Z + 0.45);
  root.add(namePillar);
  const nameBase = createToonMesh(new THREE.BoxGeometry(0.68, 0.24, 0.68), stoneMidMat, { outline: 0.014 });
  nameBase.position.set(SX + 2.2, 0.12, DIORAMA.TORII_Z + 0.45);
  root.add(nameBase);

  // Flat Flagstone Sando Approach from Front Edge through Torii to Foot of Stone Stairs
  for (let i = 0; i < 11; i++) {
    const z = 11.45 - i * 0.68;
    const slab = createToonMesh(new THREE.BoxGeometry(2.15, 0.08, 0.58), stoneLightMat, { castShadow: false, receiveShadow: true, outline: 0.008 });
    slab.position.set(SX + (rng() - 0.5) * 0.04, 0.05, z);
    root.add(slab);
  }

  // 16 Worn Concave Stone Stairs ascending cleanly from Courtyard (Z=4.2, Y=0) to Terrace (Z=-4.0, Y=3.2)
  const stepCount = 16;
  const stairRun = DIORAMA.STAIRS_BOTTOM_Z - DIORAMA.STAIRS_TOP_Z; // 8.2
  const stepD = stairRun / stepCount;
  const stepH = TY / stepCount;
  const stairW = 2.85;

  // Low stepped stone balustrades flanking the stairs
  const stairBaseRamp = createToonMesh(
    new THREE.BoxGeometry(stairW + 0.45, TY, stairRun + 0.2),
    stoneMidMat,
    { castShadow: true, receiveShadow: true }
  );
  // Build actual solid stepped geometry so nothing floats and side profiles look super architectural!
  for (let i = 0; i < stepCount; i++) {
    const yTop = (i + 1) * stepH;
    const zPos = DIORAMA.STAIRS_BOTTOM_Z - (i + 0.5) * stepD;
    // Left, center (slightly lower/worn concave!), and right tread pieces
    const treadH = yTop;
    const stepBlock = createToonMesh(
      new THREE.BoxGeometry(stairW, treadH, stepD + 0.06),
      i % 2 === 0 ? stoneLightMat : stoneMidMat,
      { castShadow: true, receiveShadow: true, outline: 0.01 }
    );
    stepBlock.position.set(SX, treadH / 2, zPos);
    root.add(stepBlock);

    // Side stone curb wall blocks flanking each stair
    for (const side of [-1, 1]) {
      const curb = createToonMesh(new THREE.BoxGeometry(0.28, treadH + 0.22, stepD + 0.06), stoneMidMat, { outline: 0.012 });
      curb.position.set(SX + side * (stairW / 2 + 0.14), (treadH + 0.22) / 2, zPos);
      root.add(curb);
      if (rng() > 0.45) {
        const mossEdge = createToonMesh(new THREE.SphereGeometry(0.11, 6, 5), mossMat, { castShadow: false });
        mossEdge.scale.set(1.2, 0.35, 1.2);
        mossEdge.position.set(SX + side * (stairW / 2 - 0.12), yTop + 0.02, zPos);
        root.add(mossEdge);
      }
    }
  }
  // Remove unused temp stairBaseRamp (never added)
  void stairBaseRamp;

  // 3 Pairs of Stone Lanterns flanking the Stone Stairway Sando
  const stairLanternZs = [3.35, 0.25, -2.85];
  for (const lz of stairLanternZs) {
    const frac = THREE.MathUtils.clamp((DIORAMA.STAIRS_BOTTOM_Z - lz) / stairRun, 0, 1);
    const ly = frac * TY + 0.12;
    makeStoneLantern(SX - 1.98, ly, lz, 0.92);
    makeStoneLantern(SX + 1.98, ly, lz, 0.92);
  }

  // Overhead String of Festive Paper Chochin Lanterns (纸提灯) across the Sando!
  const chochinStrands = [
    { z: 4.5, y: 3.15 },
    { z: 1.1, y: 4.45 },
  ];
  const chochinMat = createToonMaterial({
    color: 0xfff4dd,
    emissive: 0xffba5c,
    emissiveIntensity: 0.46,
    rimStrength: 0.2,
  });
  shrineLanternMats.push(chochinMat);
  const chochinRedCap = createToonMaterial({ color: PALETTE.vermilion });

  for (let si = 0; si < chochinStrands.length; si++) {
    const st = chochinStrands[si];
    // Slender timber poles holding the lantern line on each side
    for (const side of [-1, 1]) {
      const pole = createToonMesh(new THREE.CylinderGeometry(0.045, 0.055, 3.2, 6), woodDarkMat, { outline: 0.008 });
      pole.position.set(SX + side * 2.25, st.y - 1.5, st.z);
      root.add(pole);
    }
    const linePts = [];
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      linePts.push(new THREE.Vector3(SX - 2.25 + u * 4.5, st.y - Math.sin(u * Math.PI) * 0.48, st.z));
    }
    const lineCurve = new THREE.CatmullRomCurve3(linePts);
    root.add(createToonMesh(new THREE.TubeGeometry(lineCurve, 14, 0.012, 4, false), woodDarkMat, { castShadow: false }));

    for (let k = 1; k <= 5; k++) {
      const p = lineCurve.getPoint(k / 6);
      const cg = new THREE.Group();
      cg.position.copy(p);
      const body = createToonMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10), chochinMat, { outline: 0.009 });
      body.position.y = -0.2;
      cg.add(body);
      const capT = createToonMesh(new THREE.CylinderGeometry(0.08, 0.11, 0.045, 10), chochinRedCap, { castShadow: false });
      capT.position.y = -0.05;
      cg.add(capT);
      const capB = createToonMesh(new THREE.CylinderGeometry(0.11, 0.08, 0.045, 10), chochinRedCap, { castShadow: false });
      capB.position.y = -0.35;
      cg.add(capB);
      root.add(cg);
      swayingPaperLanterns.push({ group: cg, phase: k * 0.75 + si * 2.1, xOrder: k });
    }
  }

  // =========================================================================
  // 9.2 CHOZUYA PURIFICATION PAVILION (手水舍 — Hana-Chozu floating flowers!)
  // =========================================================================
  const chozuGroup = new THREE.Group();
  chozuGroup.name = 'chozuya';
  chozuGroup.position.copy(DIORAMA.CHOZUYA_POS); // (3.6, 3.2, -5.1)

  // Stone platform + 4 wooden pillars + dark curved tiled roof
  const cPad = createToonMesh(new THREE.BoxGeometry(2.25, 0.14, 1.85), stoneMidMat, { outline: 0.012 });
  cPad.position.y = 0.07;
  chozuGroup.add(cPad);
  for (const [px, pz] of [[-0.86, -0.68], [0.86, -0.68], [-0.86, 0.68], [0.86, 0.68]]) {
    const col = createToonMesh(new THREE.CylinderGeometry(0.075, 0.085, 2.05, 8), woodDarkMat, { outline: 0.01 });
    col.position.set(px, 1.12, pz);
    chozuGroup.add(col);
  }
  // Roof
  const cRoof = createToonMesh(new THREE.ConeGeometry(1.78, 0.88, 4), roofMat, { outline: 0.016 });
  cRoof.rotation.y = Math.PI / 4;
  cRoof.scale.set(1.12, 1.0, 0.94);
  cRoof.position.y = 2.52;
  chozuGroup.add(cRoof);
  const cRidge = createToonMesh(new THREE.BoxGeometry(1.25, 0.14, 0.18), roofMat, { outline: 0.01 });
  cRidge.position.y = 2.94;
  chozuGroup.add(cRidge);

  // Carved Stone Water Basin (水盘)
  const basinOuter = createToonMesh(new THREE.BoxGeometry(1.22, 0.62, 0.86), stoneMidMat, { outline: 0.014 });
  basinOuter.position.y = 0.45;
  chozuGroup.add(basinOuter);
  const chozuWaterMat = createToonMaterial({
    color: 0x58cceb,
    specStrength: 0.72,
    rimStrength: 0.25,
    transparent: true,
    opacity: 0.86,
  });
  const chozuWater = createToonMesh(new THREE.PlaneGeometry(1.04, 0.68), chozuWaterMat, { castShadow: false });
  chozuWater.rotation.x = -Math.PI / 2;
  chozuWater.position.y = 0.77;
  chozuGroup.add(chozuWater);

  // Hana-Chozu: colorful floating flowers & red maple leaves covering the water surface!
  const hanaColors = [0xe84858, 0xf6b932, 0xfff5e4, 0x9b5bc4, 0xe8642c, 0xd83226];
  for (let i = 0; i < 20; i++) {
    const fl = createToonMesh(
      new THREE.DodecahedronGeometry(0.055 + rng() * 0.025, 0),
      createToonMaterial({ color: hanaColors[i % hanaColors.length], translucency: 0.35 }),
      { castShadow: false }
    );
    fl.scale.set(1.1, 0.38, 1.1);
    fl.position.set((rng() - 0.5) * 0.86, 0.785, (rng() - 0.5) * 0.52);
    chozuGroup.add(fl);
  }

  // Bamboo spout pouring clear water stream + wooden ladles resting across bamboo bars!
  const bambooMat = createToonMaterial({ color: PALETTE.bambooGreen, rimStrength: 0.22 });
  const spoutPost = createToonMesh(new THREE.CylinderGeometry(0.045, 0.05, 0.65, 8), bambooMat, { outline: 0.008 });
  spoutPost.position.set(0.58, 0.85, 0);
  chozuGroup.add(spoutPost);
  const spoutPipe = createToonMesh(new THREE.CylinderGeometry(0.032, 0.035, 0.52, 8), bambooMat, { outline: 0.008 });
  spoutPipe.rotation.z = Math.PI / 2 + 0.14;
  spoutPipe.position.set(0.36, 1.05, 0);
  chozuGroup.add(spoutPipe);

  // Continuous pouring water jet (animated in animations.js!)
  const chozuStreamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: TOON_UNIFORMS.uTime },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        float streak = 0.65 + 0.35 * step(0.45, fract(vUv.y * 4.0 + uTime * 2.4));
        gl_FragColor = vec4(0.76, 0.95, 1.0, 0.78 * streak);
      }
    `,
  });
  const chozuJet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.28, 8), chozuStreamMat);
  chozuJet.position.set(0.11, 0.88, 0);
  chozuGroup.add(chozuJet);

  // Bamboo ladle rack + 3 wooden Hishaku ladles
  for (const lz of [-0.26, 0.26]) {
    const bar = createToonMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.78, 6), bambooMat, { castShadow: false });
    bar.rotation.z = Math.PI / 2;
    bar.position.set(-0.24, 0.79, lz);
    chozuGroup.add(bar);
  }
  for (let l = 0; l < 3; l++) {
    const lx = -0.45 + l * 0.22;
    const handle = createToonMesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 5), woodWarmMat, { castShadow: false });
    handle.rotation.x = Math.PI / 2;
    handle.position.set(lx, 0.82, 0.02);
    chozuGroup.add(handle);
    const cup = createToonMesh(new THREE.CylinderGeometry(0.048, 0.045, 0.075, 8), woodWarmMat, { outline: 0.006 });
    cup.position.set(lx, 0.82, -0.2);
    chozuGroup.add(cup);
  }

  // Stone overflow channel carrying water from Chozuya basin left-forward to the terrace waterfall lip (1.85, 3.2, -3.95)
  const chuteCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(DIORAMA.CHOZUYA_POS.x - 0.58, TY + 0.12, DIORAMA.CHOZUYA_POS.z + 0.15),
    new THREE.Vector3(2.45, TY + 0.08, -4.45),
    new THREE.Vector3(DIORAMA.WATERFALL_X, TY + 0.02, DIORAMA.WATERFALL_Z),
  ]);
  const chuteStone = createToonMesh(new THREE.TubeGeometry(chuteCurve, 12, 0.16, 6, false), stoneMidMat, { outline: 0.01 });
  chuteStone.scale.set(1, 0.35, 1);
  root.add(chuteStone);
  const chuteWater = new THREE.Mesh(new THREE.TubeGeometry(chuteCurve, 12, 0.09, 6, false), chozuStreamMat);
  chuteWater.position.y = 0.06;
  root.add(chuteWater);

  root.add(chozuGroup);

  // =========================================================================
  // 9.3 MAIN SHRINE HALL (社殿), KOMAINU, EMA, OMIKUJI & SAKE BARRELS
  // =========================================================================
  const shrineGroup = new THREE.Group();
  shrineGroup.name = 'mainShrineHall';
  shrineGroup.position.set(SX, TY + 0.04, DIORAMA.SHRINE_Z); // (7.8, 3.24, -8.6)

  // Raised timber plinth & veranda
  const sPlinth = createToonMesh(new THREE.BoxGeometry(3.75, 0.56, 3.25), stoneMidMat, { outline: 0.016 });
  sPlinth.position.y = 0.28;
  shrineGroup.add(sPlinth);
  const sDeck = createToonMesh(new THREE.BoxGeometry(3.95, 0.12, 3.45), woodWarmMat, { outline: 0.014 });
  sDeck.position.y = 0.62;
  shrineGroup.add(sDeck);
  // Veranda balustrade railing around deck sides
  for (const side of [-1.88, 1.88]) {
    const rail = createToonMesh(new THREE.BoxGeometry(0.08, 0.42, 3.35), vermMat, { outline: 0.01 });
    rail.position.set(side, 0.88, 0);
    shrineGroup.add(rail);
  }
  // Wooden front steps ascending to offering deck
  for (let s = 0; s < 3; s++) {
    const st = createToonMesh(new THREE.BoxGeometry(1.55, 0.14, 0.28), woodWarmMat, { outline: 0.009 });
    st.position.set(0, 0.16 + s * 0.18, 1.72 + (2 - s) * 0.24);
    shrineGroup.add(st);
  }

  // Shrine Main Body (hollow interior visible through half-open lattice doors!)
  const bodyW = 3.1, bodyH = 2.15, bodyD = 2.45;
  const bodyBaseY = 0.68;
  const backW = createToonMesh(new THREE.BoxGeometry(bodyW, bodyH, 0.14), woodDarkMat, { outline: 0.012 });
  backW.position.set(0, bodyBaseY + bodyH / 2, -bodyD / 2);
  shrineGroup.add(backW);
  for (const side of [-1, 1]) {
    const sideW = createToonMesh(new THREE.BoxGeometry(0.14, bodyH, bodyD), woodDarkMat, { outline: 0.012 });
    sideW.position.set(side * (bodyW / 2), bodyBaseY + bodyH / 2, 0);
    shrineGroup.add(sideW);
    // Front half-open lattice doors (swung partly open outward so Sacred Mirror & Gohei inside are crystal clear!)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(side * 0.88, bodyBaseY, bodyD / 2);
    doorPivot.rotation.y = side * -0.78;
    const doorPanel = createToonMesh(new THREE.BoxGeometry(0.76, 1.72, 0.06), woodWarmMat, { outline: 0.008 });
    doorPanel.position.set(-side * 0.38, 0.86, 0);
    doorPivot.add(doorPanel);
    shrineGroup.add(doorPivot);
  }
  // Vermilion accent corner columns & front porch columns
  for (const [px, pz] of [[-1.55, 1.24], [1.55, 1.24], [-1.55, -1.24], [1.55, -1.24], [-1.2, 1.66], [1.2, 1.66]]) {
    const col = createToonMesh(new THREE.CylinderGeometry(0.085, 0.095, bodyH + 0.1, 10), vermMat, { outline: 0.01 });
    col.position.set(px, bodyBaseY + bodyH / 2, pz);
    shrineGroup.add(col);
  }

  // Shrine Interior Altar: Gleaming Circular Sacred Mirror (神镜), Paper Gohei (御币) & Sanbo Offerings!
  const altarTable = createToonMesh(new THREE.BoxGeometry(1.55, 0.42, 0.72), woodWarmMat, { outline: 0.01 });
  altarTable.position.set(0, bodyBaseY + 0.21, -0.45);
  shrineGroup.add(altarTable);
  const mirrorStand = createToonMesh(new THREE.BoxGeometry(0.16, 0.32, 0.12), woodDarkMat);
  mirrorStand.position.set(0, bodyBaseY + 0.56, -0.48);
  shrineGroup.add(mirrorStand);
  const sacredMirror = createToonMesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.04, 20),
    createToonMaterial({ color: 0xfff6d2, emissive: 0xffd778, emissiveIntensity: 0.38, specStrength: 0.95 }),
    { name: 'sacredMirror', outline: 0.01 }
  );
  sacredMirror.rotation.x = Math.PI / 2;
  sacredMirror.position.set(0, bodyBaseY + 0.88, -0.46);
  shrineGroup.add(sacredMirror);
  // Pair of Gohei wands flanking mirror
  for (const gx of [-0.52, 0.52]) {
    const stick = createToonMesh(new THREE.CylinderGeometry(0.016, 0.018, 0.62, 6), woodWarmMat);
    stick.position.set(gx, bodyBaseY + 0.72, -0.42);
    shrineGroup.add(stick);
    const gp = makeShide(0.95);
    gp.position.set(gx, bodyBaseY + 1.0, -0.4);
    shrineGroup.add(gp);
  }
  // Wooden Sanbo tray with white mochi & autumn persimmons
  const sanbo = createToonMesh(new THREE.BoxGeometry(0.38, 0.14, 0.26), woodWarmMat, { outline: 0.007 });
  sanbo.position.set(0, bodyBaseY + 0.49, 0.08);
  shrineGroup.add(sanbo);
  const mochi = createToonMesh(new THREE.SphereGeometry(0.09, 10, 8), createToonMaterial({ color: 0xfffcf5 }), { castShadow: false });
  mochi.scale.set(1.2, 0.65, 1.2);
  mochi.position.set(0, bodyBaseY + 0.61, 0.08);
  shrineGroup.add(mochi);

  // Curved Shinto Gabled Roof with Crossed Chigi (千木) & Horizontal Katsuogi Billets!
  const sRoofGroup = new THREE.Group();
  sRoofGroup.position.y = bodyBaseY + bodyH;
  const roofCurveShape = new THREE.Shape();
  roofCurveShape.moveTo(-2.55, -0.15);
  roofCurveShape.quadraticCurveTo(-0.85, 0.48, 0, 1.55);
  roofCurveShape.quadraticCurveTo(0.85, 0.48, 2.55, -0.15);
  roofCurveShape.lineTo(2.42, -0.35);
  roofCurveShape.quadraticCurveTo(0.75, 0.24, 0, 1.22);
  roofCurveShape.quadraticCurveTo(-0.75, 0.24, -2.42, -0.35);
  roofCurveShape.closePath();
  const sRoofGeo = new THREE.ExtrudeGeometry(roofCurveShape, { depth: 4.15, bevelEnabled: false, curveSegments: 16 });
  sRoofGeo.translate(0, 0, -1.85);
  sRoofGeo.rotateY(Math.PI / 2);
  const sRoofMesh = createToonMesh(sRoofGeo, roofMat, { name: 'shrineCurvedRoof', outline: 0.018 });
  sRoofMesh.position.set(0.22, 0.05, 0.2);
  sRoofGroup.add(sRoofMesh);

  // Ridge beam + 5 horizontal Katsuogi logs + Crossed Chigi finials at both ends!
  const sRidge = createToonMesh(new THREE.BoxGeometry(4.35, 0.24, 0.26), roofMat, { outline: 0.014 });
  sRidge.position.set(0, 1.56, 0);
  sRoofGroup.add(sRidge);
  for (let k = -2; k <= 2; k++) {
    const kats = createToonMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.62, 8), goldMat, { outline: 0.008 });
    kats.rotation.x = Math.PI / 2;
    kats.position.set(k * 0.72, 1.72, 0);
    sRoofGroup.add(kats);
  }
  for (const endX of [-1.82, 1.82]) {
    for (const tilt of [-0.46, 0.46]) {
      const chigi = createToonMesh(new THREE.BoxGeometry(0.11, 1.25, 0.14), goldMat, { outline: 0.01 });
      chigi.position.set(endX, 1.72, tilt * 0.35);
      chigi.rotation.x = tilt;
      sRoofGroup.add(chigi);
    }
  }
  shrineGroup.add(sRoofGroup);

  // Thick Front Shimenawa, Brass Suzu Bell, Colorful Braided Bell Rope & Saisen Offering Box!
  const mainRope = makeShimenawa(2.35, 0.115, 5);
  mainRope.position.set(0, bodyBaseY + 1.88, 1.66);
  shrineGroup.add(mainRope);
  const bell = createToonMesh(new THREE.SphereGeometry(0.16, 12, 10), goldMat, { outline: 0.01 });
  bell.position.set(0, bodyBaseY + 1.72, 1.56);
  shrineGroup.add(bell);
  // Colorful braided bell rope (red-white alternating spiral segments)
  for (let r = 0; r < 7; r++) {
    const seg = createToonMesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.18, 8),
      createToonMaterial({ color: r % 2 === 0 ? PALETTE.vermilion : 0xfbf5e8 }),
      { outline: 0.007 }
    );
    seg.position.set(0, bodyBaseY + 1.52 - r * 0.16, 1.56);
    shrineGroup.add(seg);
  }
  // Wooden Saisen Offering Box (赛钱箱)
  const saisen = createToonMesh(new THREE.BoxGeometry(1.12, 0.56, 0.54), woodMidMat, { outline: 0.012 });
  saisen.position.set(0, bodyBaseY + 0.28, 1.48);
  shrineGroup.add(saisen);
  for (let slat = -0.4; slat <= 0.4; slat += 0.16) {
    const sl = createToonMesh(new THREE.BoxGeometry(0.04, 0.04, 0.48), woodDarkMat, { castShadow: false });
    sl.position.set(slat, bodyBaseY + 0.57, 1.48);
    shrineGroup.add(sl);
  }
  root.add(shrineGroup);

  // Pair of Mossy Komainu Guardian Statues (狛犬) flanking the Main Shrine!
  const makeKomainu = (x, z, faceSign) => {
    const kg = new THREE.Group();
    kg.position.set(x, TY + 0.06, z);
    kg.rotation.y = faceSign * 0.22;
    const ped = createToonMesh(new THREE.BoxGeometry(0.76, 0.52, 0.86), stoneMidMat, { outline: 0.014 });
    ped.position.y = 0.26;
    kg.add(ped);
    // Seated lion-dog silhouette
    const torso = createToonMesh(new THREE.CapsuleGeometry(0.22, 0.34, 5, 10), stoneLightMat, { outline: 0.012 });
    torso.position.set(0, 0.82, -0.04);
    torso.rotation.x = 0.32;
    kg.add(torso);
    const head = createToonMesh(new THREE.DodecahedronGeometry(0.22, 1), stoneLightMat, { outline: 0.012 });
    head.position.set(0, 1.15, 0.12);
    kg.add(head);
    for (const sx of [-0.14, 0.14]) {
      const leg = createToonMesh(new THREE.CylinderGeometry(0.065, 0.075, 0.44, 7), stoneLightMat, { outline: 0.008 });
      leg.position.set(sx, 0.72, 0.18);
      kg.add(leg);
    }
    const tail = createToonMesh(new THREE.ConeGeometry(0.14, 0.38, 7), stoneLightMat, { outline: 0.009 });
    tail.position.set(0, 0.94, -0.3);
    tail.rotation.x = -0.35;
    kg.add(tail);
    // Mossy base tuft
    const mp = createToonMesh(new THREE.SphereGeometry(0.18, 7, 5), mossMat, { castShadow: false });
    mp.scale.set(1.3, 0.35, 1.1);
    mp.position.set(faceSign * 0.22, 0.04, 0.32);
    kg.add(mp);
    root.add(kg);
  };
  makeKomainu(SX - 1.75, -6.1, 1);
  makeKomainu(SX + 1.75, -6.1, -1);

  // Ema Plaque Rack (绘马架) on left side of Shrine plaza — packed with star/art ema tablets!
  const emaRack = new THREE.Group();
  emaRack.name = 'emaRack';
  emaRack.position.set(5.15, TY + 0.06, -6.85);
  emaRack.rotation.y = 0.32;
  for (const side of [-0.72, 0.72]) {
    const p = createToonMesh(new THREE.BoxGeometry(0.09, 1.58, 0.09), woodDarkMat, { outline: 0.01 });
    p.position.set(side, 0.79, 0);
    emaRack.add(p);
  }
  const emaRoof = createToonMesh(new THREE.BoxGeometry(1.78, 0.12, 0.56), roofMat, { outline: 0.012 });
  emaRoof.position.y = 1.62;
  emaRack.add(emaRoof);
  const emaMat = createToonMaterial({ map: textures.ema, rimStrength: 0.2 });
  for (let row = 0; row < 2; row++) {
    const ry = 0.72 + row * 0.45;
    const bar = createToonMesh(new THREE.BoxGeometry(1.42, 0.045, 0.045), woodWarmMat);
    bar.position.y = ry + 0.14;
    emaRack.add(bar);
    for (let col = 0; col < 7; col++) {
      const eg = new THREE.Group();
      eg.position.set(-0.56 + col * 0.185, ry + 0.12, (col % 2 === 0 ? 0.025 : -0.025));
      const tablet = createToonMesh(new THREE.BoxGeometry(0.15, 0.11, 0.018), emaMat, { castShadow: false });
      tablet.position.y = -0.09;
      eg.add(tablet);
      emaRack.add(eg);
      swayingEma.push({ group: eg, phase: col * 0.65 + row * 2.1 });
    }
  }
  root.add(emaRack);

  // Omikuji Rack (神签架) on right side of Shrine plaza — tied densely with white fortune strips!
  const omiRack = new THREE.Group();
  omiRack.name = 'omikujiRack';
  omiRack.position.set(9.85, TY + 0.06, -6.65);
  omiRack.rotation.y = -0.45;
  for (const side of [-0.62, 0.62]) {
    const p = createToonMesh(new THREE.CylinderGeometry(0.045, 0.05, 1.38, 7), woodDarkMat, { outline: 0.008 });
    p.position.set(side, 0.69, 0);
    omiRack.add(p);
  }
  for (let r = 0; r < 3; r++) {
    const ry = 0.52 + r * 0.34;
    const wire = createToonMesh(new THREE.CylinderGeometry(0.012, 0.012, 1.24, 5), ropeMat, { castShadow: false });
    wire.rotation.z = Math.PI / 2;
    wire.position.y = ry;
    omiRack.add(wire);
    for (let c = 0; c < 11; c++) {
      const strip = createToonMesh(new THREE.PlaneGeometry(0.048, 0.17), whitePaperMat, { castShadow: false });
      strip.position.set(-0.52 + c * 0.104, ry - 0.08, (rng() - 0.5) * 0.03);
      strip.rotation.y = (rng() - 0.5) * 0.4;
      omiRack.add(strip);
      swayingOmikuji.push({ mesh: strip, phase: c * 0.4 + r * 1.6 });
    }
  }
  root.add(omiRack);

  // Stacked Painted Sake Barrels (奉纳酒樽) neatly arrayed beside the Main Shrine!
  const sakeGroup = new THREE.Group();
  sakeGroup.name = 'sakeBarrels';
  sakeGroup.position.set(4.78, TY + 0.06, -8.75);
  sakeGroup.rotation.y = 0.42;
  const barrelMat = createToonMaterial({ map: textures.sakeBarrel, rimStrength: 0.22 });
  const barrelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.52, 14);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const b = createToonMesh(barrelGeo, barrelMat, { outline: 0.012 });
      b.position.set(-0.82 + col * 0.55, 0.28 + row * 0.54, 0);
      b.rotation.y = -Math.PI / 2;
      sakeGroup.add(b);
    }
  }
  // Small wooden canopy roof protecting the sake barrels
  const sakeCanopy = createToonMesh(new THREE.BoxGeometry(2.45, 0.1, 0.78), roofMat, { outline: 0.012 });
  sakeCanopy.position.set(0, 1.48, 0);
  sakeCanopy.rotation.x = 0.14;
  sakeGroup.add(sakeCanopy);
  for (const sx of [-1.15, 1.15]) {
    const sp = createToonMesh(new THREE.BoxGeometry(0.08, 1.48, 0.08), woodDarkMat);
    sp.position.set(sx, 0.74, -0.26);
    sakeGroup.add(sp);
  }
  root.add(sakeGroup);

  // =========================================================================
  // 9.4 INARI SUB-SHRINE (稻荷小祠 — Mini Vermilion Torii Tunnel, Flags & Foxes!)
  // =========================================================================
  const inariGroup = new THREE.Group();
  inariGroup.name = 'inariSubShrine';
  const inariPathPts = [
    new THREE.Vector3(9.85, TY + 0.04, -7.85),
    new THREE.Vector3(10.22, TY + 0.04, -8.52),
    new THREE.Vector3(10.52, TY + 0.04, -9.18),
    new THREE.Vector3(10.68, TY + 0.04, -9.82),
  ];

  // Row of 4 Miniature Vermilion Torii Gates + Fluttering Red Nobori Flags!
  const flagMat = createToonMaterial({ color: 0xd92e28, side: THREE.DoubleSide, translucency: 0.35 });
  for (let i = 0; i < inariPathPts.length; i++) {
    const p = inariPathPts[i];
    const tg = new THREE.Group();
    tg.position.copy(p);
    tg.rotation.y = -0.32;
    const h = 1.62;
    for (const side of [-0.46, 0.46]) {
      tg.add(createToonMesh(new THREE.CylinderGeometry(0.052, 0.06, h, 8), vermMat, { outline: 0.009 }).translateX(side).translateY(h / 2));
      tg.add(createToonMesh(new THREE.CylinderGeometry(0.068, 0.072, 0.24, 8), blackBootMat).translateX(side).translateY(0.12));
    }
    tg.add(createToonMesh(new THREE.BoxGeometry(1.36, 0.11, 0.12), vermMat, { outline: 0.01 }).translateY(h + 0.04));
    tg.add(createToonMesh(new THREE.BoxGeometry(1.16, 0.08, 0.08), vermMat).translateY(h - 0.24));
    inariGroup.add(tg);

    // Fluttering red nobori flag beside every other mini torii!
    const fg = new THREE.Group();
    fg.position.set(p.x - 0.72, p.y, p.z + 0.15);
    const fpole = createToonMesh(new THREE.CylinderGeometry(0.016, 0.018, 1.35, 6), woodDarkMat, { castShadow: false });
    fpole.position.y = 0.675;
    fg.add(fpole);
    const fbar = createToonMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 5), woodDarkMat, { castShadow: false });
    fbar.rotation.z = Math.PI / 2;
    fbar.position.set(0.17, 1.32, 0);
    fg.add(fbar);
    const cloth = createToonMesh(new THREE.PlaneGeometry(0.32, 0.85, 2, 4), flagMat, { castShadow: false });
    cloth.position.set(0.17, 0.88, 0);
    fg.add(cloth);
    inariGroup.add(fg);
    swayingFlags.push({ mesh: cloth, phase: i * 0.9 });
  }

  // Miniature Inari Hokora Shrine tucked in far back-right corner (10.75, 3.2, -10.8)
  const hokora = new THREE.Group();
  hokora.position.set(10.82, TY + 0.06, -10.78);
  hokora.rotation.y = -0.35;
  hokora.add(createToonMesh(new THREE.BoxGeometry(1.22, 0.32, 1.08), stoneMidMat, { outline: 0.012 }).translateY(0.16));
  hokora.add(createToonMesh(new THREE.BoxGeometry(0.92, 0.82, 0.76), vermMat, { outline: 0.012 }).translateY(0.72));
  const hRoof = createToonMesh(new THREE.ConeGeometry(0.88, 0.56, 4), roofMat, { outline: 0.014 });
  hRoof.rotation.y = Math.PI / 4;
  hRoof.position.y = 1.38;
  hokora.add(hRoof);

  // Pair of Red-Bibbed Fox Statues (狐像) flanking Inari Hokora!
  const whiteFoxMat = createToonMaterial({ color: 0xf4f0e8, rimStrength: 0.26 });
  const redBibMat = createToonMaterial({ color: PALETTE.redFelt, rimStrength: 0.22 });
  const makeFoxStatue = (fx, fz, scale = 1.0, hasBib = true) => {
    const fxG = new THREE.Group();
    fxG.position.set(fx, 0, fz);
    fxG.scale.setScalar(scale);
    if (hasBib) {
      fxG.add(createToonMesh(new THREE.BoxGeometry(0.32, 0.28, 0.34), stoneMidMat, { outline: 0.008 }).translateY(0.14));
    }
    const base = hasBib ? 0.28 : 0;
    const body = createToonMesh(new THREE.ConeGeometry(0.13, 0.44, 8), whiteFoxMat, { outline: 0.009 });
    body.position.y = base + 0.22;
    fxG.add(body);
    const head = createToonMesh(new THREE.SphereGeometry(0.1, 8, 7), whiteFoxMat, { outline: 0.008 });
    head.position.set(0, base + 0.46, 0.04);
    fxG.add(head);
    const snout = createToonMesh(new THREE.ConeGeometry(0.045, 0.14, 6), whiteFoxMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, base + 0.44, 0.14);
    fxG.add(snout);
    for (const ex of [-0.055, 0.055]) {
      const ear = createToonMesh(new THREE.ConeGeometry(0.032, 0.11, 5), whiteFoxMat);
      ear.position.set(ex, base + 0.56, 0.02);
      fxG.add(ear);
    }
    const tail = createToonMesh(new THREE.ConeGeometry(0.075, 0.34, 7), whiteFoxMat, { outline: 0.007 });
    tail.position.set(0, base + 0.24, -0.14);
    tail.rotation.x = -0.25;
    fxG.add(tail);
    if (hasBib) {
      const bib = createToonMesh(new THREE.ConeGeometry(0.11, 0.14, 6), redBibMat);
      bib.rotation.x = Math.PI;
      bib.position.set(0, base + 0.34, 0.08);
      fxG.add(bib);
    }
    return fxG;
  };
  hokora.add(makeFoxStatue(-0.66, 0.52, 0.92, true));
  hokora.add(makeFoxStatue(0.66, 0.52, 0.92, true));

  // Tiny White Ceramic Fox Figurines & Sake Cups lined along Hokora steps!
  for (let i = 0; i < 6; i++) {
    const mf = makeFoxStatue(-0.46 + i * 0.18, 0.62 + (i % 2) * 0.08, 0.28, false);
    mf.position.y = 0.28;
    hokora.add(mf);
  }
  for (const sx of [-0.14, 0.14]) {
    const sakeCup = createToonMesh(new THREE.CylinderGeometry(0.032, 0.022, 0.045, 8), whiteFoxMat, { castShadow: false });
    sakeCup.position.set(sx, 0.34, 0.48);
    hokora.add(sakeCup);
  }
  inariGroup.add(hokora);
  root.add(inariGroup);

  // =========================================================================
  // 9.5 SMALL STONE HOKORA BESIDE THE SACRED GINKGO ROOTS (树根旁的石头小祠)
  // =========================================================================
  const rootHokora = new THREE.Group();
  rootHokora.name = 'ginkgoRootHokora';
  rootHokora.position.set(-1.68, TY + 0.06, -4.78);
  rootHokora.rotation.y = 0.35;
  rootHokora.add(createToonMesh(new THREE.BoxGeometry(0.62, 0.22, 0.55), stoneMidMat, { outline: 0.012 }).translateY(0.11));
  rootHokora.add(createToonMesh(new THREE.BoxGeometry(0.46, 0.44, 0.42), stoneLightMat, { outline: 0.012 }).translateY(0.44));
  const rhRoof = createToonMesh(new THREE.ConeGeometry(0.46, 0.28, 4), stoneMidMat, { outline: 0.012 });
  rhRoof.rotation.y = Math.PI / 4;
  rhRoof.position.y = 0.78;
  rootHokora.add(rhRoof);
  root.add(rootHokora);

  scene.add(root);

  return {
    root,
    shrineLanternMats,
    swayingPaperLanterns,
    swayingShide,
    swayingEma,
    swayingOmikuji,
    swayingFlags,
    inariFoxSpot: new THREE.Vector3(10.35, TY + 0.06, -8.85),
    chozuyaDrinkSpot: new THREE.Vector3(DIORAMA.CHOZUYA_POS.x + 0.32, TY + 0.86, DIORAMA.CHOZUYA_POS.z + 0.32),
    toriiPerchSpot: new THREE.Vector3(SX - 1.35, toriiH + 0.28, DIORAMA.TORII_Z),
  };
}
