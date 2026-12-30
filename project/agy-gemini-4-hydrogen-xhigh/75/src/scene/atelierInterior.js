import * as THREE from 'three';
import {
  createToonMaterial,
  getWoodTexture,
  getEaselPaintingTexture,
  getStarChartTexture,
  getMoonPhaseTexture,
  getNotebookTexture,
  getSketchTexture,
  getOrreryRingTexture,
  getFlowerSignTexture,
  SHARED_UNIFORMS,
  markDynamic,
  mergeStaticMeshes,
  mulberry32,
} from './materials.js';
import { STUDIO_BOUNDS } from './atelier.js';

export function buildAtelierInterior(scene) {
  const group = new THREE.Group();
  group.name = 'AtelierInterior';
  const rng = mulberry32(3303);
  const floorY = STUDIO_BOUNDS.floorY; // 1.14

  const woodMat = createToonMaterial({
    map: getWoodTexture('#6b452d', '#482b1a', 5),
    color: 0xffffff,
    isInterior: true,
    rimStrength: 0.2,
  });
  const extWoodMat = createToonMaterial({
    map: getWoodTexture('#7c5538', '#523420', 5),
    color: 0xffffff,
    rimStrength: 0.26,
  });
  const brassMat = createToonMaterial({
    color: 0xe7bd5f,
    rimStrength: 0.58,
    rimColor: 0xfff3c4,
  });
  const ceramicMat = createToonMaterial({ color: 0xefe7d6, isInterior: true, rimStrength: 0.25 });
  const darkMetalMat = createToonMaterial({ color: 0x35353d, isInterior: true, rimStrength: 0.28 });

  // =========================================================================
  // 1. CENTERPIECE: THE LUMINOUS ORRERY (观星球) at (-8.0, 1.14, -6.9)
  // =========================================================================
  const orreryPos = STUDIO_BOUNDS.orreryCenter;
  const orreryGroup = new THREE.Group();
  orreryGroup.position.copy(orreryPos);

  // Carved octagonal pedestal
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.22, 8), woodMat);
  pedBase.position.y = 0.11;
  const pedCol = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.56, 8), woodMat);
  pedCol.position.y = 0.48;
  const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 0.16, 8), woodMat);
  pedTop.position.y = 0.84;
  const pedBrassTrim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 8, 24), brassMat);
  pedBrassTrim.rotation.x = Math.PI / 2;
  pedBrassTrim.position.y = 0.91;
  const cradleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 10), brassMat);
  cradleStem.position.y = 1.14;
  orreryGroup.add(pedBase, pedCol, pedTop, pedBrassTrim, cradleStem);

  const orreryCenterY = 1.62; // World Y = 1.14 + 1.62 = 2.76
  const ringTex = getOrreryRingTexture();
  const ringMat = createToonMaterial({
    map: ringTex,
    color: 0xffffff,
    emissive: 0x5c4412,
    emissiveIntensity: 0.25,
    rimStrength: 0.58,
  });

  // 4 Nested Brass Armillary Rings (coplanar alignment every 15.0s!)
  const ringConfigs = [
    { r: 0.88, tube: 0.032, tiltX: 0.12, tiltZ: 0.08, mult: 1 },
    { r: 0.76, tube: 0.028, tiltX: -0.22, tiltZ: 0.18, mult: -2 },
    { r: 0.64, tube: 0.024, tiltX: 0.34, tiltZ: -0.15, mult: 3 },
    { r: 0.52, tube: 0.022, tiltX: -0.18, tiltZ: -0.28, mult: -4 },
  ];
  const armillaryRings = [];
  for (const cfg of ringConfigs) {
    const holder = new THREE.Group();
    holder.position.y = orreryCenterY;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 10, 48), ringMat);
    holder.add(ring);
    // Small tick pins on ring
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), brassMat);
      pin.position.set(Math.cos(a) * cfg.r, Math.sin(a) * cfg.r, 0);
      holder.add(pin);
    }
    orreryGroup.add(holder);
    armillaryRings.push({ holder, cfg });
  }

  // Central Glowing Star-Planet Sphere with flowing light-band shader
  const planetUniforms = {
    uTime: SHARED_UNIFORMS.uTime,
    uPulse: SHARED_UNIFORMS.uOrreryPulse,
  };
  const planetMat = new THREE.ShaderMaterial({
    uniforms: planetUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec3 vNormal;
      varying vec3 vPos;
      void main() {
        vec3 n = normalize(vPos);
        float lat = asin(clamp(n.y, -1.0, 1.0));
        float lon = atan(n.z, n.x);
        float band1 = sin(lat * 7.0 + sin(lon * 3.0 + uTime * 1.1) * 1.4 - uTime * 0.9);
        float band2 = cos(lon * 5.0 - uTime * 0.8 + lat * 4.0);
        float sw = smoothstep(-0.2, 0.45, band1 * 0.65 + band2 * 0.35);
        vec3 deepCyan = vec3(0.24, 0.66, 0.98);
        vec3 brightCyan = vec3(0.62, 0.93, 1.0);
        vec3 paleGold = vec3(1.0, 0.89, 0.56);
        vec3 col = mix(deepCyan, brightCyan, sw);
        float goldRib = smoothstep(0.55, 0.82, band2);
        col = mix(col, paleGold, goldRib * 0.55);
        float fres = pow(1.0 - max(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)), 0.0), 2.0);
        col += vec3(0.85, 0.95, 1.0) * fres * 0.65;
        col *= (1.15 + uPulse * 1.05);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const planetSphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 28, 22), planetMat);
  planetSphere.position.y = orreryCenterY;
  orreryGroup.add(planetSphere);

  // Soft radial Fresnel glow halo around planet (fades smoothly to zero at rim)
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uPulse: SHARED_UNIFORMS.uOrreryPulse,
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPulse;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float ndv = max(0.0, dot(normalize(vNormal), normalize(vViewPos)));
        float glow = pow(ndv, 2.8) * (0.42 + uPulse * 0.45);
        vec3 col = mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.92, 0.65), uPulse * 0.4);
        gl_FragColor = vec4(col, glow);
      }
    `,
  });
  const planetHalo = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), haloMat);
  planetHalo.position.y = orreryCenterY;
  orreryGroup.add(planetHalo);

  // Orbiting little moons/planetoids
  const moons = [];
  const moonCols = [0xffe494, 0x8de0ff, 0xffb388, 0xc7a8ff];
  for (let m = 0; m < 4; m++) {
    const moonPivot = new THREE.Group();
    moonPivot.position.y = orreryCenterY;
    moonPivot.rotation.set(0.32 * (m - 1.5), m * 0.8, 0.22 * (m % 2 === 0 ? 1 : -1));
    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.045 + (m === 0 ? 0.02 : 0), 10, 10),
      new THREE.MeshBasicMaterial({ color: moonCols[m] })
    );
    const orbitR = 0.42 + m * 0.14;
    moonMesh.position.x = orbitR;
    moonPivot.add(moonMesh);
    orreryGroup.add(moonPivot);
    moons.push({ pivot: moonPivot, speed: 0.75 + m * 0.35 });
  }

  // Floating luminous motes + expanding alignment pulse ring motes
  const dustCount = 30;
  const dustMotes = [];
  const moteGeo = new THREE.SphereGeometry(0.024, 6, 6);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfff0b0,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < dustCount; i++) {
    const m = new THREE.Mesh(moteGeo, moteMat);
    orreryGroup.add(m);
    dustMotes.push({
      mesh: m,
      a0: rng() * Math.PI * 2,
      r0: 0.48 + rng() * 0.72,
      y0: (rng() - 0.5) * 0.9,
      sp: 0.3 + rng() * 0.4,
      ringBurst: i < 14,
    });
  }

  // Cool blue-gold light emitted by Orrery onto tatami & walls
  const orreryLight = new THREE.PointLight(0x88d4ff, 2.3, 7.5, 1.4);
  orreryLight.position.set(0, orreryCenterY, 0);
  orreryGroup.add(orreryLight);

  // Astrolabe, Hourglass & Sextant beside pedestal
  // Astrolabe
  const astro = new THREE.Group();
  astro.position.set(-0.78, 0.08, 0.52);
  const astroDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 16), brassMat);
  const astroRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.015, 6, 18), brassMat);
  astroRing.rotation.x = Math.PI / 2;
  astro.add(astroDisc, astroRing);
  astro.rotation.set(0.35, 0.4, 0.1);
  orreryGroup.add(astro);

  // Hourglass
  const hg = new THREE.Group();
  hg.position.set(0.75, 0.01, 0.48);
  for (const hy of [0.02, 0.28]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 10), woodMat);
    cap.position.y = hy;
    hg.add(cap);
  }
  const glassBulbMat = createToonMaterial({ color: 0xcaefff, transparent: true, opacity: 0.55 });
  const coneTop = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 10), glassBulbMat);
  coneTop.rotation.x = Math.PI;
  coneTop.position.y = 0.21;
  const coneBot = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 10), glassBulbMat);
  coneBot.position.y = 0.09;
  const sandCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.052, 0.075, 10),
    createToonMaterial({ color: 0xf1d28a, isInterior: true })
  );
  sandCone.position.y = 0.065;
  hg.add(coneTop, coneBot, sandCone);
  orreryGroup.add(hg);

  // Sextant
  const sextant = new THREE.Group();
  sextant.position.set(0.55, 0.03, -0.68);
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 12, Math.PI * 0.45), brassMat);
  arc.rotation.x = Math.PI / 2;
  const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.022), brassMat);
  arm1.position.x = 0.08;
  sextant.add(arc, arm1);
  orreryGroup.add(sextant);

  group.add(orreryGroup);

  // =========================================================================
  // 2. PAINTING CORNER (画画的角落) at (-10.0, 1.14, -4.3)
  // =========================================================================
  const paintGroup = new THREE.Group();
  paintGroup.position.set(-10.0, floorY, -4.35);

  // Wooden Easel with unfinished courtyard & Torii painting
  const easel = new THREE.Group();
  easel.position.set(0, 0, 0);
  easel.rotation.y = 0.55;
  for (const lx of [-0.26, 0.26]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.45, 0.045), woodMat);
    leg.position.set(lx, 0.70, 0.14);
    leg.rotation.set(-0.18, 0, lx > 0 ? 0.12 : -0.12);
    leg.castShadow = true;
    easel.add(leg);
  }
  const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.42, 0.045), woodMat);
  backLeg.position.set(0, 0.68, -0.24);
  backLeg.rotation.x = 0.32;
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 0.10), woodMat);
  shelf.position.set(0, 0.62, 0.17);
  shelf.rotation.x = -0.18;
  const canvasBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.52, 0.03),
    createToonMaterial({ map: getEaselPaintingTexture(), color: 0xffffff, isInterior: true })
  );
  canvasBoard.position.set(0, 0.90, 0.13);
  canvasBoard.rotation.x = -0.18;
  canvasBoard.castShadow = true;
  easel.add(backLeg, shelf, canvasBoard);
  paintGroup.add(easel);

  // Wooden paint box, paint tubes, watercolor tin, smudged palette, cloudy brush washer, brush pot
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.28), woodMat);
  box.position.set(0.68, 0.06, 0.22);
  box.rotation.y = -0.35;
  paintGroup.add(box);
  const tubeColors = [0xd94336, 0xe89b32, 0x3b76c4, 0xf2e3c0, 0x5c9445];
  for (let i = 0; i < 5; i++) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.02, 0.11, 7),
      createToonMaterial({ color: tubeColors[i], isInterior: true })
    );
    tube.rotation.z = Math.PI / 2;
    tube.rotation.y = (rng() - 0.5) * 0.7;
    tube.position.set(0.54 + i * 0.06, 0.135, 0.20 + (rng() - 0.5) * 0.08);
    paintGroup.add(tube);
  }
  // Palette
  const palette = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 14), woodMat);
  palette.scale.set(1.2, 1, 0.85);
  palette.position.set(0.32, 0.015, 0.45);
  paintGroup.add(palette);
  tubeColors.forEach((col, i) => {
    const dab = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 6, 6),
      createToonMaterial({ color: col, isInterior: true })
    );
    dab.scale.y = 0.3;
    const a = -0.7 + i * 0.48;
    dab.position.set(0.32 + Math.cos(a) * 0.09, 0.026, 0.45 + Math.sin(a) * 0.07);
    paintGroup.add(dab);
  });

  // Cloudy water brush washer jar & brush pot with brushes + pencils
  const washer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.085, 0.12, 12),
    createToonMaterial({ color: 0x8ea7ab, transparent: true, opacity: 0.78, isInterior: true })
  );
  washer.position.set(0.42, 0.06, -0.05);
  const brushPot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.15, 10), ceramicMat);
  brushPot.position.set(0.22, 0.075, -0.14);
  paintGroup.add(washer, brushPot);
  for (let b = 0; b < 5; b++) {
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.28, 5), woodMat);
    br.position.set(0.22 + (b - 2) * 0.015, 0.17, -0.14 + ((b % 2) - 0.5) * 0.02);
    br.rotation.set((b - 2) * 0.08, 0, (b - 2) * -0.10);
    paintGroup.add(br);
  }

  // Scattered sketch papers on tatami (with one fluttering corner in wind!)
  const paperMat = createToonMaterial({ color: 0xf9f1df, side: THREE.DoubleSide, isInterior: true });
  const flutterPaperPivot = new THREE.Group();
  flutterPaperPivot.position.set(0.18, 0.015, 0.72);
  flutterPaperPivot.rotation.y = 0.25;
  const flutterPaper = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.24, 4, 2), paperMat);
  flutterPaper.rotation.x = -Math.PI / 2;
  flutterPaperPivot.add(flutterPaper);
  paintGroup.add(flutterPaperPivot);

  for (const [px, pz, ry] of [[-0.25, 0.65, -0.3], [0.55, 0.70, 0.6]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.22), paperMat);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = ry;
    p.position.set(px, 0.012, pz);
    paintGroup.add(p);
  }

  // Leaned picture frames & rolled drawing tubes at left corner (-1.0, 0, -1.6)
  for (let f = 0; f < 3; f++) {
    const frm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.48, 0.36), woodMat);
    frm.position.set(-1.05 + f * 0.045, 0.24, -1.25 - f * 0.06);
    frm.rotation.z = -0.16;
    paintGroup.add(frm);
  }
  for (let r = 0; r < 3; r++) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.48, 8), paperMat);
    roll.position.set(-0.88 + r * 0.075, 0.24, -0.75);
    roll.rotation.set(0.1 * r, 0, -0.18);
    paintGroup.add(roll);
  }

  // Taped sketches on Tokonoma side wall (X = -11.1, Y = 2.6..3.1, Z = -9.9..-8.2)
  const sketchKinds = ['maple', 'torii', 'constellation'];
  sketchKinds.forEach((kind, i) => {
    const sk = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      createToonMaterial({ map: getSketchTexture(kind), color: 0xffffff, isInterior: true })
    );
    sk.rotation.y = Math.PI / 2;
    sk.position.set(-11.09, floorY + 1.55 + (i % 2) * 0.24, -8.8 + i * 0.52);
    group.add(sk);
  });

  // Hanging paint-splattered apron & scarf on coat hooks along back-left wall (-8.6, 2.35, -9.83)
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.62, 0.03),
    createToonMaterial({ color: 0xd9cbb0, isInterior: true })
  );
  apron.position.set(-8.62, floorY + 1.15, -9.82);
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.72, 0.04),
    createToonMaterial({ color: 0xc84c39, isInterior: true })
  );
  scarf.position.set(-8.36, floorY + 1.10, -9.81);
  scarf.rotation.z = 0.06;
  group.add(apron, scarf);

  group.add(paintGroup);

  // =========================================================================
  // 3. TEA SEAT & HIBACHI (茶席与火钵) at (-6.35, 1.14, -4.55)
  // =========================================================================
  const teaGroup = new THREE.Group();
  teaGroup.position.set(-6.35, floorY, -4.55);

  // Chabudai low table
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.82), woodMat);
  tableTop.position.y = 0.30;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  teaGroup.add(tableTop);
  for (const [lx, lz] of [[-0.46, -0.32], [0.46, -0.32], [-0.46, 0.32], [0.46, 0.32]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.06), woodMat);
    leg.position.set(lx, 0.14, lz);
    teaGroup.add(leg);
  }

  // Zabuton cushions around table
  const cushionColors = [0x3d4b73, 0xb84c3a, 0x627c54];
  const cushionCoords = [[-0.78, 0], [0.02, 0.65], [0.05, -0.64]];
  cushionCoords.forEach(([cx, cz], i) => {
    const cush = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.07, 0.46),
      createToonMaterial({ color: cushionColors[i], isInterior: true })
    );
    cush.position.set(cx, 0.035, cz);
    cush.rotation.y = (i - 1) * 0.18;
    cush.receiveShadow = true;
    teaGroup.add(cush);
  });

  // Teapot, teacups, wagashi plate, mandarin basket, sliced fruit tart, open book + glasses
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), ceramicMat);
  teapot.scale.set(1.1, 0.85, 1.1);
  teapot.position.set(-0.18, 0.40, -0.05);
  teaGroup.add(teapot);

  const teacupCoords = [[-0.02, 0.14], [-0.28, 0.18]];
  const steamPuffs = [];
  const steamMat = createToonMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    rimStrength: 0.1,
  });
  for (const [tx, tz] of teacupCoords) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.065, 10), ceramicMat);
    cup.position.set(tx, 0.36, tz);
    teaGroup.add(cup);
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 7), steamMat.clone());
      teaGroup.add(puff);
      steamPuffs.push({ mesh: puff, base: new THREE.Vector3(tx, 0.41, tz), phase: s * 0.33 + tx * 2, height: 0.34, speed: 0.45 });
    }
  }

  // Wagashi plate & basket of mandarins
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.02, 12), ceramicMat);
  plate.position.set(0.18, 0.34, -0.10);
  teaGroup.add(plate);
  [0xf29bb2, 0x9cd184, 0xf6e6b8].forEach((col, i) => {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), createToonMaterial({ color: col, isInterior: true }));
    w.position.set(0.14 + i * 0.04, 0.365, -0.10 + (i % 2) * 0.03);
    teaGroup.add(w);
  });

  const mBasket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.08, 0.07, 10),
    createToonMaterial({ color: 0xbf9454, isInterior: true })
  );
  mBasket.position.set(0.34, 0.36, 0.14);
  teaGroup.add(mBasket);
  const orangeMat = createToonMaterial({ color: 0xf08524, isInterior: true });
  for (let m = 0; m < 4; m++) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), orangeMat);
    orb.position.set(0.31 + (m % 2) * 0.05, 0.40 + (m > 2 ? 0.03 : 0), 0.11 + Math.floor(m / 2) * 0.05);
    teaGroup.add(orb);
  }

  // Small sliced fruit tart wedge on a plate!
  const tartPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.018, 12), ceramicMat);
  tartPlate.position.set(-0.24, 0.34, -0.22);
  const tartWedge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.045, 3, 1, false, 0, Math.PI * 0.38),
    createToonMaterial({ color: 0xe3a854, isInterior: true })
  );
  tartWedge.position.set(-0.24, 0.37, -0.22);
  const tartJelly = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.015, 3, 1, false, 0, Math.PI * 0.38),
    createToonMaterial({ color: 0x5dc2ea, isInterior: true })
  );
  tartJelly.position.set(-0.24, 0.398, -0.22);
  teaGroup.add(tartPlate, tartWedge, tartJelly);

  // Open book + spectacles at table corner
  const bookOpen = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.025, 0.18),
    createToonMaterial({ map: getNotebookTexture(), color: 0xffffff, isInterior: true })
  );
  bookOpen.position.set(0.24, 0.345, -0.24);
  bookOpen.rotation.y = 0.28;
  teaGroup.add(bookOpen);
  for (const gx of [-0.035, 0.035]) {
    const lens = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 12), brassMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0.24 + gx, 0.365, -0.23);
    teaGroup.add(lens);
  }

  // Hibachi Brazier & Iron Kettle (火钵与铁壶)
  const hibachi = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.21, 0.34, 14),
    createToonMaterial({ color: 0x425b6d, isInterior: true, rimStrength: 0.28 })
  );
  hibachi.position.set(0.84, 0.17, -0.15);
  hibachi.castShadow = true;
  const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), darkMetalMat);
  kettle.scale.set(1.05, 0.82, 1.05);
  kettle.position.set(0.84, 0.42, -0.15);
  teaGroup.add(hibachi, kettle);
  for (let s = 0; s < 4; s++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 7), steamMat.clone());
    teaGroup.add(puff);
    steamPuffs.push({ mesh: puff, base: new THREE.Vector3(0.88, 0.50, -0.15), phase: s * 0.25, height: 0.58, speed: 0.4 });
  }

  group.add(teaGroup);

  // =========================================================================
  // 4. STARGAZING & READING CORNER (观星与读书角落) at (-5.65, 1.14, -8.3)
  // =========================================================================
  const studyGroup = new THREE.Group();
  studyGroup.position.set(-5.65, floorY, -8.35);

  // Low writing desk
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.055, 1.28), woodMat);
  deskTop.position.set(0, 0.36, 0);
  deskTop.castShadow = true;
  studyGroup.add(deskTop);
  for (const [dx, dz] of [[-0.34, -0.54], [0.34, -0.54], [-0.34, 0.54], [0.34, 0.54]]) {
    const dl = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.055), woodMat);
    dl.position.set(dx, 0.17, dz);
    studyGroup.add(dl);
  }

  // Open observation notebook, ink bottle, pen, compass, magnifying glass, desk lamp
  const noteMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.025, 0.42),
    createToonMaterial({ map: getNotebookTexture(), color: 0xffffff, isInterior: true })
  );
  noteMesh.position.set(-0.04, 0.40, 0.08);
  noteMesh.rotation.y = 0.14;
  // Animated fluttering loose notebook page
  const notePage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.26),
    createToonMaterial({ color: 0xfbf2dd, side: THREE.DoubleSide, isInterior: true })
  );
  notePage.position.set(-0.04, 0.415, 0.08);
  notePage.rotation.x = -Math.PI / 2;
  studyGroup.add(noteMesh, notePage);

  const inkBottle = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.075, 0.06),
    createToonMaterial({ color: 0x26324d, isInterior: true })
  );
  inkBottle.position.set(0.18, 0.42, -0.24);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.18, 6), darkMetalMat);
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.4;
  pen.position.set(0.14, 0.395, -0.10);
  const magRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14), brassMat);
  magRing.rotation.x = Math.PI / 2;
  magRing.position.set(-0.18, 0.398, -0.26);
  const deskLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.04, 10), brassMat);
  deskLampBase.position.set(0.22, 0.405, -0.45);
  const deskLampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6), brassMat);
  deskLampStem.position.set(0.22, 0.54, -0.45);
  const deskLampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.12, 12),
    createToonMaterial({ color: 0x3b724b, emissive: 0x8ad876, emissiveIntensity: 0.28, isInterior: true })
  );
  deskLampShade.position.set(0.16, 0.68, -0.42);
  studyGroup.add(inkBottle, pen, magRing, deskLampBase, deskLampStem, deskLampShade);

  // Wall Star Chart & Moon Phase Chart on Right Wall beside round window
  const starChart = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.86),
    createToonMaterial({ map: getStarChartTexture(), color: 0xffffff, isInterior: true })
  );
  starChart.rotation.y = -Math.PI / 2;
  starChart.position.set(-4.85, floorY + 1.85, -8.85);
  const moonChart = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 0.42),
    createToonMaterial({ map: getMoonPhaseTexture(), color: 0xffffff, isInterior: true })
  );
  moonChart.rotation.y = -Math.PI / 2;
  moonChart.position.set(-4.85, floorY + 1.95, -5.05);
  group.add(starChart, moonChart);

  // Bookshelf packed with books, scrolls & Globe on top (-5.2, 1.14, -9.4)
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-5.25, floorY, -9.45);
  const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.45, 0.04), woodMat);
  shelfBack.position.set(0, 0.725, -0.18);
  shelfGroup.add(shelfBack);
  for (const sx of [-0.42, 0.42]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.45, 0.40), woodMat);
    side.position.set(sx, 0.725, 0);
    shelfGroup.add(side);
  }
  for (let r = 0; r < 4; r++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.40), woodMat);
    plank.position.set(0, 0.08 + r * 0.45, 0);
    shelfGroup.add(plank);
    if (r < 3) {
      const bookCols = [0xb64538, 0x3b5882, 0xd19a41, 0x4f784d, 0x72496d, 0xd8c8a2];
      for (let b = 0; b < 8; b++) {
        const bh = 0.24 + rng() * 0.12;
        const bk = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, bh, 0.26),
          createToonMaterial({ color: bookCols[(r * 3 + b) % bookCols.length], isInterior: true })
        );
        bk.position.set(-0.32 + b * 0.09, 0.10 + r * 0.45 + bh / 2, 0.02);
        shelfGroup.add(bk);
      }
    }
  }
  // Globe on top of bookshelf
  const globeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.05, 10), brassMat);
  globeStand.position.set(0.12, 1.48, 0);
  const globeArc = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 6, 18, Math.PI), brassMat);
  globeArc.position.set(0.12, 1.68, 0);
  globeArc.rotation.z = -Math.PI / 2;
  const globeBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 14, 12),
    createToonMaterial({ color: 0x4b8fb5, isInterior: true, rimStrength: 0.35 })
  );
  globeBall.position.set(0.12, 1.68, 0);
  shelfGroup.add(globeStand, globeArc, globeBall);
  group.add(shelfGroup);

  // Hanging Planetary Mobile under beam (-6.0, 3.72, -7.8)
  const mobileGroup = new THREE.Group();
  mobileGroup.position.set(-6.0, 3.72, -7.8);
  const mCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.48, 4), darkMetalMat);
  mCord.position.y = 0.24;
  const mBar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.92, 6), brassMat);
  mBar1.rotation.z = Math.PI / 2;
  const pCols = [0xf2c35a, 0x62a8db, 0xd8614c];
  for (let p = 0; p < 3; p++) {
    const px = -0.38 + p * 0.38;
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.26 + p * 0.06, 4), brassMat);
    wire.position.set(px, -0.14 - p * 0.03, 0);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.05 + p * 0.015, 10, 10),
      createToonMaterial({ color: pCols[p], isInterior: true })
    );
    orb.position.set(px, -0.28 - p * 0.06, 0);
    mobileGroup.add(wire, orb);
  }
  mobileGroup.add(mCord, mBar1);
  group.add(mobileGroup);

  group.add(studyGroup);

  // =========================================================================
  // 5. VERANDA FLOWER STALL (檐廊上的花摊) at (-10.0, 1.14, -2.0)
  // =========================================================================
  const stallGroup = new THREE.Group();
  stallGroup.position.set(-10.0, floorY, -2.05);

  // Wooden table with drawers
  const stallTop = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.06, 0.72), extWoodMat);
  stallTop.position.y = 0.76;
  stallTop.castShadow = true;
  const drawerBody = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 0.64), extWoodMat);
  drawerBody.position.y = 0.63;
  stallGroup.add(stallTop, drawerBody);
  for (const dx of [-0.45, 0.45]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), brassMat);
    knob.position.set(dx, 0.63, 0.33);
    stallGroup.add(knob);
  }
  for (const [lx, lz] of [[-0.86, -0.28], [0.86, -0.28], [-0.86, 0.28], [0.86, 0.28]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), extWoodMat);
    leg.position.set(lx, 0.28, lz);
    stallGroup.add(leg);
  }

  // Tin buckets & wooden crates on and beneath table
  const tinMat = createToonMaterial({ color: 0x9aa4ae, rimStrength: 0.50, rimColor: 0xebf5ff });
  const stemGreenMat = createToonMaterial({ color: 0x4f7f3e, isFoliage: true, swayAmp: 0.025 });

  function buildFlowerHead(species, colorHex) {
    const f = new THREE.Group();
    const petalMat = createToonMaterial({ color: colorHex, rimStrength: 0.42, isFoliage: true, swayAmp: 0.02 });
    if (species === 'rose' || species === 'ranunculus') {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), petalMat);
      f.add(core);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), petalMat);
        p.scale.set(1, 1.2, 0.45);
        p.position.set(Math.cos(a) * 0.036, 0.01, Math.sin(a) * 0.036);
        f.add(p);
      }
    } else if (species === 'anemone' || species === 'cosmos') {
      const ctr = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 7, 7),
        createToonMaterial({ color: species === 'anemone' ? 0x1e1d2e : 0xf4c747 })
      );
      f.add(ctr);
      const nPetals = species === 'anemone' ? 6 : 8;
      for (let i = 0; i < nPetals; i++) {
        const a = (i * Math.PI * 2) / nPetals;
        const pet = new THREE.Mesh(new THREE.CircleGeometry(0.042, 6), petalMat);
        pet.rotation.x = -Math.PI / 2 + 0.25;
        pet.position.set(Math.cos(a) * 0.046, 0, Math.sin(a) * 0.046);
        f.add(pet);
      }
    } else if (species === 'dahlia' || species === 'chrysanthemum') {
      for (let ring = 0; ring < 2; ring++) {
        const count = 8;
        for (let i = 0; i < count; i++) {
          const a = (i * Math.PI * 2) / count + ring * 0.25;
          const pet = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.068, 4), petalMat);
          pet.position.set(Math.cos(a) * (0.04 - ring * 0.014), ring * 0.02, Math.sin(a) * (0.04 - ring * 0.014));
          pet.rotation.set(Math.sin(a) * (1.1 - ring * 0.4), 0, -Math.cos(a) * (1.1 - ring * 0.4));
          f.add(pet);
        }
      }
    } else {
      // Lavender spike
      for (let k = 0; k < 5; k++) {
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), petalMat);
        bud.position.y = k * 0.036;
        f.add(bud);
      }
    }
    return f;
  }

  const bucketSpecs = [
    // On table
    { x: -0.68, y: 0.79, z: -0.05, r: 0.11, h: 0.26, species: 'rose', col: 0xd9383c },
    { x: -0.35, y: 0.79, z: 0.06, r: 0.10, h: 0.22, species: 'ranunculus', col: 0xf48531 },
    { x: -0.02, y: 0.79, z: -0.06, r: 0.11, h: 0.28, species: 'anemone', col: 0x4560cc },
    { x: 0.34, y: 0.79, z: 0.04, r: 0.10, h: 0.24, species: 'dahlia', col: 0xe24943 },
    { x: 0.68, y: 0.79, z: -0.04, r: 0.11, h: 0.27, species: 'lavender', col: 0x7b56c4 },
    // On floor in front/under table
    { x: -0.64, y: 0.0, z: 0.46, r: 0.13, h: 0.32, species: 'chrysanthemum', col: 0xe69f38 },
    { x: 0.54, y: 0.0, z: 0.44, r: 0.13, h: 0.30, species: 'cosmos', col: 0xe86182 },
  ];

  const flowerBouquets = [];
  for (const bs of bucketSpecs) {
    const bg = new THREE.Group();
    bg.position.set(bs.x, bs.y, bs.z);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(bs.r, bs.r * 0.78, bs.h, 12), tinMat);
    bucket.position.y = bs.h / 2;
    bucket.castShadow = true;
    bg.add(bucket);
    const stemCluster = new THREE.Group();
    stemCluster.position.y = bs.h;
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 + rng() * 0.3;
      const tilt = 0.15 + rng() * 0.15;
      const stemH = 0.18 + rng() * 0.12;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, stemH, 5), stemGreenMat);
      stem.position.set(Math.cos(a) * 0.035, stemH * 0.45, Math.sin(a) * 0.035);
      stem.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      const head = buildFlowerHead(bs.species, bs.col);
      head.position.set(Math.cos(a) * 0.065, stemH * 0.92, Math.sin(a) * 0.065);
      stemCluster.add(stem, head);
    }
    bg.add(stemCluster);
    stallGroup.add(bg);
    flowerBouquets.push(stemCluster);
  }

  // Wooden crate under table + watering can + shears + twine + kraft paper + fallen petals + handwritten sign
  const underCrate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.42), extWoodMat);
  underCrate.position.set(-0.04, 0.14, 0.04);
  const wCan = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.18, 10), tinMat);
  wCan.position.set(0.84, 0.88, 0.18);
  const wSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.18, 6), tinMat);
  wSpout.position.set(0.92, 0.93, 0.18);
  wSpout.rotation.z = -0.75;
  const kraftRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.36, 8),
    createToonMaterial({ color: 0xc9a370 })
  );
  kraftRoll.rotation.z = Math.PI / 2;
  kraftRoll.position.set(-0.54, 0.83, 0.22);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.32, 0.03),
    createToonMaterial({ map: getFlowerSignTexture(), color: 0xffffff })
  );
  signBoard.position.set(0.0, 0.56, 0.52);
  signBoard.rotation.x = -0.20;
  stallGroup.add(underCrate, wCan, wSpout, kraftRoll, signBoard);

  // Fallen petals on veranda floor
  const petalCols = [0xd9383c, 0xf48531, 0x4560cc, 0xe86182];
  for (let p = 0; p < 12; p++) {
    const pt = new THREE.Mesh(
      new THREE.CircleGeometry(0.028, 5),
      createToonMaterial({ color: petalCols[p % petalCols.length] })
    );
    pt.rotation.x = -Math.PI / 2;
    pt.position.set(-0.8 + rng() * 1.6, 0.012, 0.35 + rng() * 0.35);
    stallGroup.add(pt);
  }

  // Hanging dried flower bundles under front veranda eave above stall
  const driedBundles = [];
  const driedCols = [0xc9745e, 0x9b72ad, 0xdca452];
  for (let d = 0; d < 3; d++) {
    const dg = new THREE.Group();
    dg.position.set(-10.55 + d * 0.52, 3.85, -1.65);
    const wrap = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.34, 7),
      createToonMaterial({ color: driedCols[d] })
    );
    wrap.position.y = -0.22;
    dg.add(wrap);
    group.add(dg);
    driedBundles.push(dg);
  }

  group.add(stallGroup);

  armillaryRings.forEach((r) => markDynamic(r.holder));
  markDynamic(planetSphere);
  markDynamic(planetHalo);
  moons.forEach((m) => markDynamic(m.pivot));
  dustMotes.forEach((d) => markDynamic(d.mesh));
  mergeStaticMeshes(mobileGroup);
  markDynamic(mobileGroup);
  steamPuffs.forEach((s) => markDynamic(s.mesh));
  markDynamic(flutterPaperPivot);
  markDynamic(notePage);
  flowerBouquets.forEach((b) => {
    mergeStaticMeshes(b);
    markDynamic(b);
  });
  driedBundles.forEach((d) => markDynamic(d));

  mergeStaticMeshes(group);
  scene.add(group);

  // =========================================================================
  // DETERMINISTIC UPDATE FUNCTION (pure function of t + gustStrength)
  // =========================================================================
  function update(t, gustAtStudio) {
    // 1. Orrery armillary rings coplanar alignment every 15.0 seconds
    const T_ALIGN = 15.0;
    const modT = t % T_ALIGN;
    const distToAlign = Math.min(modT, T_ALIGN - modT);
    const pulse = Math.exp(-Math.pow(distToAlign / 0.55, 2));
    SHARED_UNIFORMS.uOrreryPulse.value = pulse;

    for (const { holder, cfg } of armillaryRings) {
      const ang = (t * cfg.mult * Math.PI * 2) / T_ALIGN;
      holder.rotation.y = ang;
      // Tilt converges cleanly to 0 at alignment moments!
      const alignWeight = 1.0 - pulse * 0.85;
      holder.rotation.x = cfg.tiltX * alignWeight;
      holder.rotation.z = cfg.tiltZ * alignWeight;
    }

    planetSphere.rotation.y = t * 0.35;
    planetHalo.scale.setScalar(1.0 + pulse * 0.55 + Math.sin(t * 2.2) * 0.04);
    orreryLight.intensity = 2.1 + pulse * 2.4 + SHARED_UNIFORMS.uCloudStrength.value * 0.9;

    for (const mp of moons) {
      mp.pivot.rotation.y = t * mp.speed;
    }

    for (const dm of dustMotes) {
      const a = dm.a0 + t * dm.sp;
      let r = dm.r0 + Math.sin(t * 1.1 + dm.a0) * 0.06;
      if (dm.ringBurst && distToAlign < 1.6) {
        const afterAlign = (t % T_ALIGN) < 1.6 ? (t % T_ALIGN) : 0;
        r += afterAlign * 0.65;
      }
      dm.mesh.position.set(
        Math.cos(a) * r,
        orreryCenterY + dm.y0 + Math.sin(t * 1.5 + dm.a0) * 0.08,
        Math.sin(a) * r
      );
    }

    // 2. Planetary mobile gentle spin
    mobileGroup.rotation.y = Math.sin(t * 0.45) * 0.7 + t * 0.22;

    // 3. Tea cup & kettle steam curls (pure function of t + blown slightly in gusts!)
    for (const sp of steamPuffs) {
      const u = (t * sp.speed + sp.phase) % 1.0;
      const windBlow = gustAtStudio * 0.25 * u;
      sp.mesh.position.set(
        sp.base.x + Math.sin(u * 6.28 + sp.phase * 4) * 0.04 - windBlow,
        sp.base.y + u * sp.height,
        sp.base.z + Math.cos(u * 5.0 + sp.phase) * 0.03 - windBlow * 0.5
      );
      const sc = 0.55 + u * 0.95;
      sp.mesh.scale.setScalar(sc);
      sp.mesh.material.opacity = (1.0 - u) * 0.48;
    }

    // 4. Gust reaction on painting paper, notebook page, flower stall bouquets & dried flowers
    flutterPaperPivot.rotation.z = 0.03 + gustAtStudio * (0.28 + 0.14 * Math.sin(t * 11.0));
    notePage.rotation.y = gustAtStudio * 0.35 * Math.abs(Math.sin(t * 8.5));
    for (let i = 0; i < flowerBouquets.length; i++) {
      flowerBouquets[i].rotation.z = Math.sin(t * 2.2 + i) * 0.04 * (1 + gustAtStudio * 3.5);
    }
    for (let d = 0; d < driedBundles.length; d++) {
      driedBundles[d].rotation.z = Math.sin(t * 2.0 + d * 1.1) * 0.04 * (1 + gustAtStudio * 3.2);
    }
  }

  return { group, update };
}
