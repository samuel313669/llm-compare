import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG } from './config.js';
import { createToonMaterial, createToonMesh, TOON_UNIFORMS } from './toonMaterials.js';

/**
 * Builds the richly furnished interior of the Stargazing Atelier (Section 5):
 * - 5.1 Glowing Celestial Orrery (carved pedestal, 4 engraved brass armillary rings, flowing luminous planet, orbiting mini-planets, floating star motes, alignment burst ring, astrolabe, hourglass & sextant)
 * - 5.2 Painting Corner (easel by open door with unfinished courtyard/torii painting, paint-tube wooden box, watercolor set, stained palette, murky brush-washer jar, brush pot, pencils & eraser shavings, scattered tatami sketches, taped wall sketches, leaning frames & paper rolls, paint-splattered apron on hook)
 * - 5.3 Tea Seat & Hibachi (low table, zabuton cushions, teapot & steaming teacups, wagashi dish, tangerine basket, sliced fruit tart piece, half-read open book with eyeglasses, hibachi brazier & steaming iron kettle)
 * - 5.4 Stargazing & Study Corner (low study desk, open notebook with flipping pages, ink bottle, pen, compass, magnifying glass, desk lamp, wall star chart & lunar chart, packed bookshelf topped with globe, hanging solar-system mobile, vintage pendulum wall clock)
 * - 5.5 Washitsu Furnishings (wooden ceiling fan, 2 hanging paper lanterns, corner andon lamp, gold-inlaid lacquer sideboard with lamp/camera/vases/retro radio, potted plants & maple branch vase, scarf on wall hook)
 */
export function buildAtelierInterior(scene, textures) {
  const rng = createRNG(51275);
  const root = new THREE.Group();
  root.name = 'atelierInterior';

  const FY = DIORAMA.ATELIER_FLOOR_Y + 0.08; // Top of tatami = 1.43
  const minX = DIORAMA.ATELIER_MIN_X; // -11.2
  const maxX = DIORAMA.ATELIER_MAX_X; // -4.6
  const minZ = DIORAMA.ATELIER_MIN_Z; // -8.4
  const maxZ = DIORAMA.ATELIER_MAX_Z; // -1.2

  // Shared Interior Materials
  const woodDarkMat = createToonMaterial({ color: PALETTE.woodDark, rimStrength: 0.2, orreryBounce: 0.45 });
  const woodWarmMat = createToonMaterial({ color: PALETTE.woodWarm, rimStrength: 0.22, orreryBounce: 0.55 });
  const woodMidMat = createToonMaterial({ color: PALETTE.woodMid, rimStrength: 0.2, orreryBounce: 0.45 });
  const brassMat = createToonMaterial({ color: PALETTE.brassGold, specStrength: 0.78, specThreshold: 0.85, rimStrength: 0.42 });
  const whiteCeramic = createToonMaterial({ color: 0xf7f2e8, specStrength: 0.45, rimStrength: 0.25 });
  const paperWarmMat = createToonMaterial({ color: 0xfff6df, emissive: 0xffc96d, emissiveIntensity: 0.58, rimStrength: 0.15 });
  const glassClearMat = new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.45, roughness: 0.1 });

  // =========================================================================
  // 5.1 CENTRAL CELESTIAL ORRERY (观星球)
  // =========================================================================
  const orreryGroup = new THREE.Group();
  orreryGroup.name = 'celestialOrrery';
  orreryGroup.position.set(DIORAMA.ORRERY_POS.x, FY, DIORAMA.ORRERY_POS.z);
  orreryGroup.scale.setScalar(1.18);

  // Carved wooden & brass octagonal pedestal
  const pedBase = createToonMesh(new THREE.CylinderGeometry(0.62, 0.74, 0.22, 8), woodDarkMat, { outline: 0.015 });
  pedBase.position.y = 0.11;
  orreryGroup.add(pedBase);
  const pedTrim = createToonMesh(new THREE.TorusGeometry(0.62, 0.032, 6, 8), brassMat, { outline: 0.008 });
  pedTrim.rotation.x = Math.PI / 2;
  pedTrim.position.y = 0.22;
  orreryGroup.add(pedTrim);
  const pedCol = createToonMesh(new THREE.CylinderGeometry(0.32, 0.46, 0.54, 8), woodDarkMat, { outline: 0.014 });
  pedCol.position.y = 0.49;
  orreryGroup.add(pedCol);
  const pedTop = createToonMesh(new THREE.CylinderGeometry(0.56, 0.4, 0.16, 12), woodMidMat, { outline: 0.014 });
  pedTop.position.y = 0.82;
  orreryGroup.add(pedTop);
  // Curved brass cradle arms holding the armillary
  const cradleArc = createToonMesh(new THREE.TorusGeometry(0.86, 0.036, 8, 24, Math.PI * 0.92), brassMat, { outline: 0.01 });
  cradleArc.rotation.z = Math.PI * 1.04;
  cradleArc.position.y = 1.66;
  orreryGroup.add(cradleArc);

  // Armillary Rings (4 concentric engraved brass rings rotating independently!)
  const ringPivotCenter = new THREE.Group();
  ringPivotCenter.position.y = 1.66;
  orreryGroup.add(ringPivotCenter);

  const orreryRings = [];
  const ringSpecs = [
    { r: 0.82, tube: 0.028, ticks: 24, speedX: 0.18, speedY: 0.24, baseRot: [0.35, 0.0, 0.1] },
    { r: 0.70, tube: 0.024, ticks: 18, speedX: -0.27, speedY: 0.19, baseRot: [-0.4, 0.8, 0.2] },
    { r: 0.58, tube: 0.022, ticks: 12, speedX: 0.34, speedY: -0.31, baseRot: [0.7, -0.5, -0.3] },
    { r: 0.46, tube: 0.018, ticks: 12, speedX: -0.42, speedY: -0.22, baseRot: [0.2, 1.1, 0.6] },
  ];
  const tickGeo = new THREE.BoxGeometry(0.014, 0.05, 0.014);
  for (const spec of ringSpecs) {
    const rg = new THREE.Group();
    const ring = createToonMesh(new THREE.TorusGeometry(spec.r, spec.tube, 8, 42), brassMat, { outline: 0.008 });
    rg.add(ring);
    // Engraved graduation tick notches & star beads around the brass ring
    for (let t = 0; t < spec.ticks; t++) {
      const a = (t / spec.ticks) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, brassMat);
      tick.position.set(Math.cos(a) * spec.r, Math.sin(a) * spec.r, 0);
      tick.rotation.z = a;
      rg.add(tick);
    }
    rg.rotation.set(spec.baseRot[0], spec.baseRot[1], spec.baseRot[2]);
    ringPivotCenter.add(rg);
    orreryRings.push({ group: rg, spec });
  }

  // Luminous Central Star-Planet with animated flowing light ribbons (cool blue + pale gold)
  const planetMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
      uFlash: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uFlash;
      void main() {
        vec3 p = normalize(vPos);
        float swirl = sin(p.x * 7.0 + uTime * 1.1 + sin(p.y * 5.0 - uTime * 0.7))
                    + cos(p.z * 6.5 - uTime * 0.85 + p.y * 4.0);
        float ribbon = smoothstep(0.15, 0.65, swirl * 0.5 + 0.5);
        float goldBand = smoothstep(0.72, 0.88, sin(p.y * 9.0 + p.x * 4.0 - uTime * 1.4) * 0.5 + 0.5);
        float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.1);

        vec3 deepBlue = vec3(0.14, 0.44, 0.82);
        vec3 celCyan = vec3(0.42, 0.86, 1.0);
        vec3 paleGold = vec3(1.0, 0.92, 0.62);

        vec3 col = mix(deepBlue, celCyan, ribbon);
        col = mix(col, paleGold, goldBand * 0.78);
        col += vec3(0.65, 0.92, 1.0) * fresnel * 0.75;
        col += vec3(1.0, 0.96, 0.82) * uFlash * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const centralPlanet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 20), planetMat);
  ringPivotCenter.add(centralPlanet);

  // Soft circular radial glow texture for the Orrery celestial aura (never a square sprite!)
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hctx = haloCanvas.getContext('2d');
  const hgrad = hctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  hgrad.addColorStop(0.0, 'rgba(255, 246, 200, 0.92)');
  hgrad.addColorStop(0.28, 'rgba(130, 224, 255, 0.62)');
  hgrad.addColorStop(0.62, 'rgba(84, 188, 255, 0.22)');
  hgrad.addColorStop(1.0, 'rgba(64, 150, 255, 0.0)');
  hctx.fillStyle = hgrad;
  hctx.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  haloTex.colorSpace = THREE.SRGBColorSpace;

  const glowHaloSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  glowHaloSprite.scale.set(1.55, 1.55, 1);
  ringPivotCenter.add(glowHaloSprite);

  // Alignment flash expanding burst ring of starlight motes!
  const burstCount = 32;
  const burstGeo = new THREE.BufferGeometry();
  const burstDirs = new Float32Array(burstCount * 3);
  const burstPos = new Float32Array(burstCount * 3);
  for (let i = 0; i < burstCount; i++) {
    const a = (i / burstCount) * Math.PI * 2;
    const elev = (rng() - 0.5) * 0.45;
    burstDirs[i * 3] = Math.cos(a) * Math.cos(elev);
    burstDirs[i * 3 + 1] = Math.sin(elev);
    burstDirs[i * 3 + 2] = Math.sin(a) * Math.cos(elev);
  }
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  const burstMat = new THREE.PointsMaterial({
    color: 0xfff0aa,
    size: 0.14,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const alignmentBurst = new THREE.Points(burstGeo, burstMat);
  ringPivotCenter.add(alignmentBurst);

  // Orbiting mini-planets around the Orrery
  const miniPlanets = [];
  const miniSpecs = [
    { r: 0.44, size: 0.045, col: 0xffe494, speed: 0.85, tilt: 0.32, phase: 0.2 },
    { r: 0.62, size: 0.055, col: 0x92e3ff, speed: -0.58, tilt: -0.45, phase: 2.1 },
    { r: 0.78, size: 0.048, col: 0xf7a76c, speed: 0.42, tilt: 0.18, phase: 4.0, hasRing: true },
    { r: 0.92, size: 0.038, col: 0xd8b4ff, speed: -0.34, tilt: -0.25, phase: 5.2 },
  ];
  for (const ms of miniSpecs) {
    const m = createToonMesh(
      new THREE.SphereGeometry(ms.size, 10, 8),
      createToonMaterial({ color: ms.col, emissive: ms.col, emissiveIntensity: 0.45 }),
      { castShadow: false }
    );
    if (ms.hasRing) {
      const satRing = new THREE.Mesh(
        new THREE.RingGeometry(ms.size * 1.4, ms.size * 2.1, 16),
        new THREE.MeshBasicMaterial({ color: 0xffdf9a, side: THREE.DoubleSide })
      );
      satRing.rotation.x = Math.PI / 2.4;
      m.add(satRing);
    }
    ringPivotCenter.add(m);
    miniPlanets.push({ mesh: m, ...ms });
  }

  // Floating fine light motes surrounding the Orrery
  const moteCount = 46;
  const motePos = new Float32Array(moteCount * 3);
  const moteBase = [];
  for (let i = 0; i < moteCount; i++) {
    const rad = 0.45 + rng() * 0.75;
    const th = rng() * Math.PI * 2;
    const ph = (rng() - 0.5) * Math.PI * 0.85;
    const bx = Math.cos(th) * Math.cos(ph) * rad;
    const by = Math.sin(ph) * rad;
    const bz = Math.sin(th) * Math.cos(ph) * rad;
    moteBase.push([bx, by, bz, rng() * Math.PI * 2]);
    motePos[i * 3] = bx;
    motePos[i * 3 + 1] = by;
    motePos[i * 3 + 2] = bz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xbef0ff,
    size: 0.085,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orreryMotes = new THREE.Points(moteGeo, moteMat);
  ringPivotCenter.add(orreryMotes);

  // Local cool-blue/pale-gold PointLight emitted by the Orrery onto nearby tatami & props
  const orreryLight = new THREE.PointLight(0x7dd8ff, 1.85, 7.5, 1.5);
  orreryLight.position.set(0, 1.66, 0);
  orreryGroup.add(orreryLight);

  // Instruments beside the Orrery pedestal: Astrolabe, Hourglass, Brass Sextant
  // Astrolabe
  const astro = createToonMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.024, 16), brassMat, { outline: 0.008 });
  astro.position.set(0.68, 0.015, 0.42);
  orreryGroup.add(astro);
  // Hourglass
  const hgGroup = new THREE.Group();
  hgGroup.position.set(-0.62, 0, 0.52);
  hgGroup.add(createToonMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10), woodDarkMat));
  const hgTop = createToonMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10), woodDarkMat);
  hgTop.position.y = 0.28;
  hgGroup.add(hgTop);
  const bulb1 = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 10), glassClearMat);
  bulb1.position.y = 0.2;
  bulb1.rotation.x = Math.PI;
  hgGroup.add(bulb1);
  const bulb2 = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 10), glassClearMat);
  bulb2.position.y = 0.08;
  hgGroup.add(bulb2);
  const sand = createToonMesh(new THREE.ConeGeometry(0.052, 0.07, 8), createToonMaterial({ color: 0xedd39a }));
  sand.position.y = 0.05;
  hgGroup.add(sand);
  orreryGroup.add(hgGroup);
  // Sextant
  const sextant = createToonMesh(new THREE.TorusGeometry(0.15, 0.018, 6, 12, Math.PI / 2.2), brassMat, { outline: 0.006 });
  sextant.rotation.x = Math.PI / 2;
  sextant.position.set(0.54, 0.02, -0.56);
  orreryGroup.add(sextant);

  root.add(orreryGroup);

  // =========================================================================
  // 5.2 PAINTING CORNER (画画的角落 — right beside the open front sliding door!)
  // =========================================================================
  const paintGroup = new THREE.Group();
  paintGroup.name = 'paintingCorner';
  // Wooden Easel positioned cleanly on left side of open door facing slightly toward the doorway
  const easelGroup = new THREE.Group();
  easelGroup.position.set(-9.55, FY, -2.55);
  easelGroup.rotation.y = 0.52;
  const eLegGeo = new THREE.BoxGeometry(0.055, 1.85, 0.055);
  const eL = createToonMesh(eLegGeo, woodWarmMat, { outline: 0.008 });
  eL.position.set(-0.34, 0.88, 0.14);
  eL.rotation.set(-0.14, 0, -0.11);
  easelGroup.add(eL);
  const eR = createToonMesh(eLegGeo, woodWarmMat, { outline: 0.008 });
  eR.position.set(0.34, 0.88, 0.14);
  eR.rotation.set(-0.14, 0, 0.11);
  easelGroup.add(eR);
  const eB = createToonMesh(eLegGeo, woodWarmMat, { outline: 0.008 });
  eB.position.set(0, 0.86, -0.34);
  eB.rotation.x = 0.34;
  easelGroup.add(eB);
  const eTray = createToonMesh(new THREE.BoxGeometry(0.96, 0.05, 0.14), woodWarmMat, { outline: 0.008 });
  eTray.position.set(0, 0.72, 0.18);
  easelGroup.add(eTray);

  // Canvas with unfinished painting of the courtyard & torii!
  const canvasFrame = createToonMesh(
    new THREE.BoxGeometry(0.92, 0.68, 0.045),
    createToonMaterial({ color: 0xf4ede0 }),
    { name: 'easelCanvas', outline: 0.01 }
  );
  canvasFrame.position.set(0, 1.09, 0.12);
  canvasFrame.rotation.x = -0.14;
  const paintFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.64),
    createToonMaterial({ map: textures.easelPainting, rimStrength: 0.12, orreryBounce: 0.45 })
  );
  paintFace.position.z = 0.025;
  canvasFrame.add(paintFace);
  easelGroup.add(canvasFrame);
  paintGroup.add(easelGroup);

  // Wooden paint-tube box, watercolor set, paint-stained mixing palette, murky brush-washer jar, brush pot, pencils & eraser shavings
  const boxX = -8.78, boxZ = -2.25;
  const paintBox = createToonMesh(new THREE.BoxGeometry(0.46, 0.12, 0.3), woodMidMat, { outline: 0.008 });
  paintBox.position.set(boxX, FY + 0.06, boxZ);
  paintBox.rotation.y = -0.25;
  paintGroup.add(paintBox);
  const tubeColors = [0xd93829, 0xf28d26, 0xf6cf3b, 0x3b8a57, 0x2f68b2, 0x7a4299];
  for (let i = 0; i < tubeColors.length; i++) {
    const tube = createToonMesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.14, 6),
      createToonMaterial({ color: tubeColors[i] }),
      { castShadow: false }
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.set(boxX - 0.12 + (i % 3) * 0.12, FY + 0.135, boxZ - 0.05 + Math.floor(i / 3) * 0.08);
    paintGroup.add(tube);
  }

  // Paint-stained wooden mixing palette
  const palette = createToonMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.018, 12), woodWarmMat, { outline: 0.007 });
  palette.scale.set(1.25, 1, 0.85);
  palette.position.set(-8.95, FY + 0.01, -1.78);
  paintGroup.add(palette);
  for (let i = 0; i < 5; i++) {
    const dab = createToonMesh(
      new THREE.SphereGeometry(0.032, 6, 5),
      createToonMaterial({ color: tubeColors[i] }),
      { castShadow: false }
    );
    dab.scale.set(1, 0.35, 1);
    dab.position.set(-8.95 + Math.cos(i * 1.1) * 0.12, FY + 0.025, -1.78 + Math.sin(i * 1.1) * 0.09);
    paintGroup.add(dab);
  }

  // Murky brush-washer jar (水已经洗浑的笔洗) with brush soaking inside!
  const washerGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.18, 12), glassClearMat);
  washerGlass.position.set(-8.42, FY + 0.09, -1.92);
  paintGroup.add(washerGlass);
  const murkyWater = createToonMesh(
    new THREE.CylinderGeometry(0.084, 0.078, 0.12, 12),
    createToonMaterial({ color: 0x738e9c, transparent: true, opacity: 0.84 }),
    { castShadow: false }
  );
  murkyWater.position.set(-8.42, FY + 0.065, -1.92);
  paintGroup.add(murkyWater);
  const soakingBrush = createToonMesh(new THREE.CylinderGeometry(0.01, 0.012, 0.32, 6), woodDarkMat);
  soakingBrush.position.set(-8.4, FY + 0.16, -1.91);
  soakingBrush.rotation.z = -0.32;
  paintGroup.add(soakingBrush);

  // Brush pot full of varied brushes + pencils & tiny white eraser shavings
  const brushPot = createToonMesh(new THREE.CylinderGeometry(0.075, 0.065, 0.19, 10), whiteCeramic, { outline: 0.008 });
  brushPot.position.set(-8.62, FY + 0.095, -1.66);
  paintGroup.add(brushPot);
  for (let b = 0; b < 6; b++) {
    const h = 0.26 + rng() * 0.14;
    const br = createToonMesh(new THREE.CylinderGeometry(0.008, 0.01, h, 5), b % 2 === 0 ? woodMidMat : woodDarkMat, { castShadow: false });
    br.position.set(-8.62 + (rng() - 0.5) * 0.06, FY + 0.14 + h * 0.32, -1.66 + (rng() - 0.5) * 0.06);
    br.rotation.set((rng() - 0.5) * 0.35, 0, (rng() - 0.5) * 0.35);
    paintGroup.add(br);
  }

  // Scattered Sketches on Tatami (with animated wind-lifting corner!)
  const flutterSketches = [];
  const sketchTextures = [textures.sketchMaple, textures.sketchTorii, textures.sketchStars];
  const floorSketchSpots = [
    [-8.9, -3.15, 0.35, 0],
    [-8.3, -2.85, -0.45, 1],
    [-9.35, -3.55, 0.15, 2],
    [-7.95, -2.25, -0.22, 0],
  ];
  for (let i = 0; i < floorSketchSpots.length; i++) {
    const [sx, sz, srot, tidx] = floorSketchSpots[i];
    const sGeo = new THREE.PlaneGeometry(0.42, 0.32, 4, 4);
    sGeo.rotateX(-Math.PI / 2);
    const sMesh = createToonMesh(
      sGeo,
      createToonMaterial({ map: sketchTextures[tidx], side: THREE.DoubleSide, orreryBounce: 0.5 }),
      { castShadow: false }
    );
    sMesh.position.set(sx, FY + 0.012 + i * 0.004, sz);
    sMesh.rotation.y = srot;
    paintGroup.add(sMesh);
    flutterSketches.push({ mesh: sMesh, basePosY: sMesh.position.y, phase: i * 1.4 });
  }

  // Taped sketches on right wall + leaning spare picture frames + rolled paper scrolls + paint apron on wall hook
  const wallSketchSpots = [
    [maxX - 0.18, FY + 1.55, -2.4, 0, 0.08],
    [maxX - 0.18, FY + 1.98, -2.05, 1, -0.06],
    [maxX - 0.18, FY + 1.45, -1.85, 2, 0.05],
  ];
  const tapeMat = createToonMaterial({ color: 0xf2d99a });
  for (const [wx, wy, wz, tidx, tilt] of wallSketchSpots) {
    const sg = new THREE.Group();
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), createToonMaterial({ map: sketchTextures[tidx], orreryBounce: 0.4 }));
    sg.add(p);
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.045), tapeMat);
    tape.position.set(0, 0.21, 0.005);
    tape.rotation.z = 0.12;
    sg.add(tape);
    sg.rotation.y = -Math.PI / 2;
    sg.rotation.x = tilt;
    sg.position.set(wx, wy, wz);
    paintGroup.add(sg);
  }

  // Leaning picture frames & rolled drawing paper scrolls against the right-front wall
  for (let i = 0; i < 3; i++) {
    const fr = createToonMesh(new THREE.BoxGeometry(0.05, 0.68 - i * 0.08, 0.56 - i * 0.06), woodWarmMat, { outline: 0.008 });
    fr.position.set(maxX - 0.34 - i * 0.08, FY + 0.32, -2.25);
    fr.rotation.z = -0.18;
    paintGroup.add(fr);
  }
  const scrollPaperMat = createToonMaterial({ color: 0xf8f0dc, rimStrength: 0.18 });
  for (let i = 0; i < 4; i++) {
    const roll = createToonMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.72, 8), scrollPaperMat, { outline: 0.007 });
    roll.position.set(maxX - 0.48 - i * 0.07, FY + 0.36, -1.65 + (i % 2) * 0.08);
    roll.rotation.z = -0.14;
    paintGroup.add(roll);
  }

  // Paint-splattered apron & autumn scarf hanging on wall hooks (signs of owner who just stepped out!)
  const apronMat = createToonMaterial({ color: 0x6f7d8c, rimStrength: 0.2 });
  const apron = createToonMesh(new THREE.BoxGeometry(0.06, 0.85, 0.42), apronMat, { outline: 0.008 });
  apron.position.set(maxX - 0.22, FY + 1.25, -3.12);
  paintGroup.add(apron);
  const scarfMat = createToonMaterial({ color: 0xb93e32, rimStrength: 0.24 });
  const scarf = createToonMesh(new THREE.BoxGeometry(0.07, 0.78, 0.16), scarfMat, { outline: 0.008 });
  scarf.position.set(maxX - 0.22, FY + 1.32, -3.55);
  paintGroup.add(scarf);

  root.add(paintGroup);

  // =========================================================================
  // 5.3 TEA SEAT & HIBACHI (茶席与火钵 — right-center area beside open door & moon window)
  // =========================================================================
  const teaGroup = new THREE.Group();
  teaGroup.name = 'teaCorner';
  const teaX = -5.95, teaZ = -3.35;

  // Low Japanese chabudai wooden table
  const tableTop = createToonMesh(new THREE.BoxGeometry(1.48, 0.07, 1.02), woodMidMat, { outline: 0.012 });
  tableTop.position.set(teaX, FY + 0.36, teaZ);
  teaGroup.add(tableTop);
  for (const [lx, lz] of [[-0.62, -0.4], [0.62, -0.4], [-0.62, 0.4], [0.62, 0.4]]) {
    const leg = createToonMesh(new THREE.BoxGeometry(0.08, 0.36, 0.08), woodDarkMat, { outline: 0.008 });
    leg.position.set(teaX + lx, FY + 0.18, teaZ + lz);
    teaGroup.add(leg);
  }

  // Zabuton cushions around table (one will hold the sleeping cat!)
  const cushionColors = [0xb94435, 0x3b5878, 0xc78934];
  const cushionSpots = [
    [teaX - 0.1, teaZ + 0.82],  // Cat's cushion (X=-6.05, Z=-2.53)
    [teaX + 0.15, teaZ - 0.82],
    [teaX - 1.05, teaZ + 0.02],
  ];
  for (let i = 0; i < cushionSpots.length; i++) {
    const cush = createToonMesh(
      new THREE.BoxGeometry(0.62, 0.1, 0.62),
      createToonMaterial({ color: cushionColors[i], rimStrength: 0.22, orreryBounce: 0.5 }),
      { outline: 0.01 }
    );
    cush.position.set(cushionSpots[i][0], FY + 0.05, cushionSpots[i][1]);
    cush.rotation.y = (i - 1) * 0.12;
    teaGroup.add(cush);
  }

  // Kyusu Teapot & 2 Steaming Yunomi Teacups
  const teaY = FY + 0.4;
  const teapot = createToonMesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    createToonMaterial({ color: 0x3d3b46, specStrength: 0.42 }),
    { outline: 0.008 }
  );
  teapot.scale.set(1.1, 0.82, 1.1);
  teapot.position.set(teaX - 0.22, teaY + 0.08, teaZ - 0.12);
  teaGroup.add(teapot);
  const cupGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.09, 10);
  const teaLiquidMat = createToonMaterial({ color: 0x7fa238 });
  const cupPositions = [
    [teaX + 0.04, teaZ + 0.12],
    [teaX - 0.35, teaZ + 0.18],
  ];
  for (const [cx, cz] of cupPositions) {
    const cup = createToonMesh(cupGeo, whiteCeramic, { outline: 0.007 });
    cup.position.set(cx, teaY + 0.045, cz);
    teaGroup.add(cup);
    const liq = new THREE.Mesh(new THREE.CircleGeometry(0.042, 10), teaLiquidMat);
    liq.rotation.x = -Math.PI / 2;
    liq.position.set(cx, teaY + 0.085, cz);
    teaGroup.add(liq);
  }

  // Dish of Wagashi sweets, Basket of Tangerines, and a Small Sliced Piece of Fruit Tart!
  const plate1 = createToonMesh(new THREE.CylinderGeometry(0.16, 0.13, 0.02, 12), whiteCeramic, { outline: 0.006 });
  plate1.position.set(teaX + 0.35, teaY + 0.015, teaZ + 0.15);
  teaGroup.add(plate1);
  // Mini fruit tart wedge matching the outdoor Fruit Tart Pond!
  const tartSliceShape = new THREE.Shape();
  tartSliceShape.moveTo(0, 0);
  tartSliceShape.lineTo(0.16, 0);
  tartSliceShape.absarc(0, 0, 0.16, 0, 0.72, false);
  tartSliceShape.closePath();
  const miniTartCrust = createToonMesh(
    new THREE.ExtrudeGeometry(tartSliceShape, { depth: 0.065, bevelEnabled: false }),
    createToonMaterial({ color: PALETTE.tartCrust }),
    { outline: 0.006 }
  );
  miniTartCrust.rotation.x = -Math.PI / 2;
  miniTartCrust.position.set(teaX + 0.28, teaY + 0.025, teaZ + 0.2);
  teaGroup.add(miniTartCrust);
  const miniTartJelly = createToonMesh(
    new THREE.ExtrudeGeometry(tartSliceShape, { depth: 0.025, bevelEnabled: false }),
    createToonMaterial({ color: PALETTE.pondWaterTop }),
    { castShadow: false }
  );
  miniTartJelly.rotation.x = -Math.PI / 2;
  miniTartJelly.scale.set(0.86, 0.86, 1);
  miniTartJelly.position.set(teaX + 0.29, teaY + 0.075, teaZ + 0.19);
  teaGroup.add(miniTartJelly);

  // Wagashi plate + Tangerine basket
  const wagashiPlate = createToonMesh(new THREE.BoxGeometry(0.22, 0.02, 0.15), woodDarkMat, { outline: 0.006 });
  wagashiPlate.position.set(teaX + 0.18, teaY + 0.015, teaZ - 0.18);
  teaGroup.add(wagashiPlate);
  for (const [wx, wc] of [[-0.045, 0xf2a7b3], [0.045, 0xa8cf7c]]) {
    const w = createToonMesh(new THREE.SphereGeometry(0.038, 8, 6), createToonMaterial({ color: wc }), { castShadow: false });
    w.scale.set(1, 0.7, 1);
    w.position.set(teaX + 0.18 + wx, teaY + 0.045, teaZ - 0.18);
    teaGroup.add(w);
  }
  const tangBasket = createToonMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.09, 10), createToonMaterial({ color: 0xb68a4d }), { outline: 0.007 });
  tangBasket.position.set(teaX + 0.46, teaY + 0.045, teaZ - 0.16);
  teaGroup.add(tangBasket);
  const tangMat = createToonMaterial({ color: 0xf48824, rimStrength: 0.28 });
  for (const [tx, ty, tz] of [[-0.06, 0.09, 0.03], [0.06, 0.09, 0.04], [0, 0.09, -0.06], [0, 0.15, 0]]) {
    const mikan = createToonMesh(new THREE.SphereGeometry(0.052, 8, 7), tangMat, { castShadow: false });
    mikan.scale.set(1.05, 0.84, 1.05);
    mikan.position.set(teaX + 0.46 + tx, teaY + ty, teaZ - 0.16 + tz);
    teaGroup.add(mikan);
  }

  // Open half-read book with brass eyeglasses resting on top!
  const openBook = createToonMesh(
    new THREE.BoxGeometry(0.32, 0.025, 0.22),
    createToonMaterial({ map: textures.notebook }),
    { outline: 0.006 }
  );
  openBook.position.set(teaX - 0.46, teaY + 0.018, teaZ - 0.24);
  openBook.rotation.y = 0.26;
  teaGroup.add(openBook);
  for (const gx of [-0.04, 0.04]) {
    const lens = createToonMesh(new THREE.TorusGeometry(0.028, 0.005, 5, 12), brassMat, { castShadow: false });
    lens.rotation.x = Math.PI / 2;
    lens.position.set(teaX - 0.46 + gx, teaY + 0.04, teaZ - 0.23);
    teaGroup.add(lens);
  }

  // Hibachi Charcoal Brazier (火钵) + Iron Tetsubin Kettle (铁壶) with glowing charcoal & steam!
  const hibX = -5.18, hibZ = -4.25;
  const hibachi = createToonMesh(
    new THREE.CylinderGeometry(0.32, 0.27, 0.42, 12),
    createToonMaterial({ color: 0x3f5d78, specStrength: 0.48, rimStrength: 0.24 }),
    { name: 'hibachiBrazier', outline: 0.012 }
  );
  hibachi.position.set(hibX, FY + 0.21, hibZ);
  teaGroup.add(hibachi);
  const ash = createToonMesh(new THREE.CircleGeometry(0.26, 12), createToonMaterial({ color: 0x9b968f }), { castShadow: false });
  ash.rotation.x = -Math.PI / 2;
  ash.position.set(hibX, FY + 0.41, hibZ);
  teaGroup.add(ash);
  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff6228 })
  );
  ember.scale.set(1.2, 0.45, 1.2);
  ember.position.set(hibX, FY + 0.42, hibZ);
  teaGroup.add(ember);
  const kettle = createToonMesh(
    new THREE.SphereGeometry(0.15, 12, 10),
    createToonMaterial({ color: 0x2c2b32, specStrength: 0.35 }),
    { outline: 0.01 }
  );
  kettle.scale.set(1.08, 0.78, 1.08);
  kettle.position.set(hibX, FY + 0.56, hibZ);
  teaGroup.add(kettle);
  const kettleHandle = createToonMesh(new THREE.TorusGeometry(0.13, 0.012, 6, 14, Math.PI), createToonMaterial({ color: 0x2c2b32 }));
  kettleHandle.position.set(hibX, FY + 0.64, hibZ);
  teaGroup.add(kettleHandle);

  root.add(teaGroup);

  // =========================================================================
  // 5.4 STARGAZING & READING CORNER (观星与读书的角落 — back-left area)
  // =========================================================================
  const studyGroup = new THREE.Group();
  studyGroup.name = 'studyCorner';
  const deskX = -9.65, deskZ = -6.75;

  // Low study desk
  const deskTop = createToonMesh(new THREE.BoxGeometry(1.55, 0.08, 0.85), woodMidMat, { outline: 0.012 });
  deskTop.position.set(deskX, FY + 0.44, deskZ);
  studyGroup.add(deskTop);
  for (const [lx, lz] of [[-0.68, -0.34], [0.68, -0.34], [-0.68, 0.34], [0.68, 0.34]]) {
    const leg = createToonMesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), woodDarkMat, { outline: 0.008 });
    leg.position.set(deskX + lx, FY + 0.22, deskZ + lz);
    studyGroup.add(leg);
  }
  const deskY = FY + 0.48;

  // Open Observation Notebook (with animated wind-flipping page!)
  const notebookBase = createToonMesh(
    new THREE.BoxGeometry(0.46, 0.025, 0.32),
    createToonMaterial({ map: textures.notebook }),
    { outline: 0.007 }
  );
  notebookBase.position.set(deskX - 0.1, deskY + 0.015, deskZ + 0.05);
  studyGroup.add(notebookBase);

  const flipPagePivot = new THREE.Group();
  flipPagePivot.position.set(deskX - 0.1, deskY + 0.032, deskZ + 0.05);
  const flipPage = createToonMesh(
    new THREE.PlaneGeometry(0.22, 0.31),
    createToonMaterial({ color: 0xfbf4e1, side: THREE.DoubleSide }),
    { castShadow: false }
  );
  flipPage.rotation.x = -Math.PI / 2;
  flipPage.position.x = 0.11;
  flipPagePivot.add(flipPage);
  studyGroup.add(flipPagePivot);

  // Ink bottle, Fountain pen, Brass compass, Magnifying glass, Warm study desk lamp
  const inkBottle = createToonMesh(
    new THREE.BoxGeometry(0.075, 0.09, 0.075),
    createToonMaterial({ color: 0x20325c, specStrength: 0.6 }),
    { outline: 0.006 }
  );
  inkBottle.position.set(deskX + 0.3, deskY + 0.045, deskZ - 0.14);
  studyGroup.add(inkBottle);
  const pen = createToonMesh(new THREE.CylinderGeometry(0.008, 0.01, 0.24, 6), woodDarkMat);
  pen.rotation.set(Math.PI / 2, 0, 0.55);
  pen.position.set(deskX + 0.22, deskY + 0.015, deskZ + 0.12);
  studyGroup.add(pen);
  const magGlass = createToonMesh(new THREE.TorusGeometry(0.068, 0.01, 6, 14), brassMat, { outline: 0.005 });
  magGlass.rotation.x = Math.PI / 2;
  magGlass.position.set(deskX - 0.48, deskY + 0.015, deskZ + 0.14);
  studyGroup.add(magGlass);
  // Warm desk lamp
  const dLampBase = createToonMesh(new THREE.CylinderGeometry(0.08, 0.1, 0.04, 10), brassMat, { outline: 0.006 });
  dLampBase.position.set(deskX + 0.54, deskY + 0.02, deskZ - 0.18);
  studyGroup.add(dLampBase);
  const dLampStem = createToonMesh(new THREE.CylinderGeometry(0.015, 0.018, 0.42, 6), brassMat);
  dLampStem.position.set(deskX + 0.54, deskY + 0.23, deskZ - 0.18);
  studyGroup.add(dLampStem);
  const dLampShade = createToonMesh(
    new THREE.ConeGeometry(0.16, 0.18, 12, 1, true),
    createToonMaterial({ color: 0x2e6f56, emissive: 0xffd27a, emissiveIntensity: 0.45, side: THREE.DoubleSide }),
    { outline: 0.008 }
  );
  dLampShade.position.set(deskX + 0.54, deskY + 0.42, deskZ - 0.18);
  studyGroup.add(dLampShade);

  // Wall Star Chart & Lunar Phase Chart on back study wall
  const starChartMesh = createToonMesh(
    new THREE.PlaneGeometry(1.42, 1.04),
    createToonMaterial({ map: textures.starChart, rimStrength: 0.12, orreryBounce: 0.45 }),
    { castShadow: false }
  );
  starChartMesh.position.set(-9.5, FY + 1.92, minZ + 0.2);
  studyGroup.add(starChartMesh);

  const lunarChartMesh = createToonMesh(
    new THREE.PlaneGeometry(1.12, 0.56),
    createToonMaterial({ map: textures.lunarChart, rimStrength: 0.12, orreryBounce: 0.45 }),
    { castShadow: false }
  );
  lunarChartMesh.position.set(-8.2, FY + 1.15, minZ + 0.2);
  studyGroup.add(lunarChartMesh);

  // Packed Bookshelf with books, scrolls, star atlases, topped with a Terrestrial Globe!
  const shelfX = -10.55, shelfZ = -7.72;
  const shelfFrame = createToonMesh(new THREE.BoxGeometry(1.05, 1.65, 0.46), woodDarkMat, { outline: 0.014 });
  shelfFrame.position.set(shelfX, FY + 0.825, shelfZ);
  studyGroup.add(shelfFrame);
  const bookPalette = [0x8f332c, 0x2d4e78, 0x3b6e52, 0xb88435, 0x6b4578, 0xc9b48a];
  for (let row = 0; row < 4; row++) {
    const sy = FY + 0.24 + row * 0.37;
    let bx = shelfX - 0.42;
    while (bx < shelfX + 0.38) {
      const bw = 0.055 + rng() * 0.045;
      const bh = 0.22 + rng() * 0.1;
      const bk = createToonMesh(
        new THREE.BoxGeometry(bw - 0.008, bh, 0.3),
        createToonMaterial({ color: bookPalette[Math.floor(rng() * bookPalette.length)] }),
        { castShadow: false }
      );
      bk.position.set(bx + bw / 2, sy + bh / 2, shelfZ + 0.1);
      studyGroup.add(bk);
      bx += bw;
    }
  }
  // Terrestrial Globe on top of the bookshelf!
  const globeBase = createToonMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 10), woodDarkMat, { outline: 0.007 });
  globeBase.position.set(shelfX + 0.15, FY + 1.68, shelfZ + 0.04);
  studyGroup.add(globeBase);
  const globeArc = createToonMesh(new THREE.TorusGeometry(0.23, 0.014, 6, 18, Math.PI), brassMat);
  globeArc.rotation.z = -Math.PI / 2;
  globeArc.position.set(shelfX + 0.15, FY + 1.94, shelfZ + 0.04);
  studyGroup.add(globeArc);
  const globeBall = createToonMesh(
    new THREE.SphereGeometry(0.19, 14, 12),
    createToonMaterial({ color: 0x5c96b8, rimStrength: 0.28, orreryBounce: 0.4 }),
    { outline: 0.01 }
  );
  globeBall.position.set(shelfX + 0.15, FY + 1.94, shelfZ + 0.04);
  studyGroup.add(globeBall);

  // Hanging Solar-System Mobile gently rotating beneath the study beams
  const solarMobile = new THREE.Group();
  solarMobile.name = 'solarMobile';
  solarMobile.position.set(-9.4, FY + 2.95, -5.85);
  const mobileBar = createToonMesh(new THREE.CylinderGeometry(0.012, 0.012, 1.35, 6), brassMat);
  mobileBar.rotation.z = Math.PI / 2;
  solarMobile.add(mobileBar);
  const mobilePlanets = [
    [-0.58, -0.34, 0.075, 0xe8a44a],
    [-0.22, -0.48, 0.095, 0x5ca6db],
    [0.18, -0.32, 0.065, 0xd85d3d],
    [0.56, -0.44, 0.11, 0xdfba72],
  ];
  for (const [mx, my, mr, mcol] of mobilePlanets) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, -my, 4), brassMat);
    wire.position.set(mx, my / 2, 0);
    solarMobile.add(wire);
    const pl = createToonMesh(new THREE.SphereGeometry(mr, 10, 8), createToonMaterial({ color: mcol, rimStrength: 0.25 }), { outline: 0.007 });
    pl.position.set(mx, my, 0);
    solarMobile.add(pl);
  }
  studyGroup.add(solarMobile);

  // Vintage Pendulum Wall Clock (老挂钟) on back-left wall
  const clockGroup = new THREE.Group();
  clockGroup.name = 'vintageClock';
  clockGroup.position.set(-7.95, FY + 2.08, minZ + 0.24);
  const clockBody = createToonMesh(new THREE.BoxGeometry(0.42, 0.88, 0.14), woodDarkMat, { outline: 0.01 });
  clockGroup.add(clockBody);
  const clockDial = new THREE.Mesh(new THREE.CircleGeometry(0.16, 18), createToonMaterial({ map: textures.clockFace }));
  clockDial.position.set(0, 0.18, 0.075);
  clockGroup.add(clockDial);
  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.set(0, 0.02, 0.055);
  const pendRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 5), brassMat);
  pendRod.position.y = -0.17;
  pendulumPivot.add(pendRod);
  const pendBob = createToonMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.022, 12), brassMat);
  pendBob.rotation.x = Math.PI / 2;
  pendBob.position.y = -0.34;
  pendulumPivot.add(pendBob);
  clockGroup.add(pendulumPivot);
  studyGroup.add(clockGroup);

  root.add(studyGroup);

  // =========================================================================
  // 5.5 WASHITSU FURNISHINGS (Ceiling Fan, Paper Lanterns, Andon, Lacquer Sideboard, Plants)
  // =========================================================================
  // Slowly rotating Wooden Ceiling Fan (木质吊扇) suspended cleanly near the central beam
  const ceilingFan = new THREE.Group();
  ceilingFan.name = 'ceilingFan';
  ceilingFan.position.set(-7.55, FY + 3.02, -3.15);
  const fanStem = createToonMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 8), woodDarkMat);
  fanStem.position.y = 0.18;
  ceilingFan.add(fanStem);
  const fanHub = createToonMesh(new THREE.CylinderGeometry(0.13, 0.15, 0.12, 10), brassMat, { outline: 0.008 });
  ceilingFan.add(fanHub);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const blade = createToonMesh(new THREE.BoxGeometry(0.72, 0.024, 0.17), woodMidMat, { outline: 0.008 });
    blade.position.set(Math.cos(a) * 0.44, -0.02, Math.sin(a) * 0.44);
    blade.rotation.y = -a;
    blade.rotation.x = 0.16;
    ceilingFan.add(blade);
  }
  root.add(ceilingFan);

  // Two Hanging Paper Lanterns (纸灯笼) + Corner Standing Andon Lamp (行灯)
  const studioLanternMats = [];
  const makePaperLantern = (x, y, z, r = 0.22) => {
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.55, 4), woodDarkMat);
    cord.position.y = 0.275;
    lg.add(cord);
    const lmat = createToonMaterial({
      color: 0xfff5dc,
      emissive: 0xffc66e,
      emissiveIntensity: 0.52,
      rimStrength: 0.15,
    });
    studioLanternMats.push(lmat);
    const globe = createToonMesh(new THREE.SphereGeometry(r, 14, 12), lmat, { outline: 0.01 });
    globe.scale.set(1, 0.88, 1);
    lg.add(globe);
    const cap = createToonMesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.04, 10), woodDarkMat);
    cap.position.y = r * 0.85;
    lg.add(cap);
    root.add(lg);
    return lg;
  };
  const studioLantern1 = makePaperLantern(-6.15, FY + 2.48, -3.55, 0.23);
  const studioLantern2 = makePaperLantern(-9.25, FY + 2.52, -4.15, 0.21);

  // Standing corner Andon lamp (行灯)
  const andonGroup = new THREE.Group();
  andonGroup.position.set(-4.98, FY, -7.78);
  const andonFrame = createToonMesh(new THREE.BoxGeometry(0.32, 0.72, 0.32), woodDarkMat, { outline: 0.01 });
  andonFrame.position.y = 0.36;
  const andonMat = createToonMaterial({ color: 0xfff6dd, emissive: 0xffc46a, emissiveIntensity: 0.62 });
  studioLanternMats.push(andonMat);
  const andonPaper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 0.28), andonMat);
  andonPaper.position.y = 0.38;
  andonGroup.add(andonPaper);
  // Corner struts around paper
  for (const [sx, sz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) {
    const s = createToonMesh(new THREE.BoxGeometry(0.032, 0.72, 0.032), woodDarkMat);
    s.position.set(sx, 0.36, sz);
    andonGroup.add(s);
  }
  root.add(andonGroup);

  // Warm indoor ambient lantern PointLight (brightens softly when clouds dim the room!)
  const lanternLight = new THREE.PointLight(0xffcb7c, 0.75, 8.5, 1.5);
  lanternLight.position.set(-6.1, FY + 2.2, -3.6);
  root.add(lanternLight);

  // Gold-inlaid Lacquer Sideboard (描金边柜) against right wall below the moon window, topped with Lamp, Vintage Camera, Vases & Retro Radio!
  const sbX = maxX - 0.44, sbZ = -5.25;
  const sideboard = createToonMesh(
    new THREE.BoxGeometry(0.56, 0.66, 1.85),
    createToonMaterial({ map: textures.lacquerGold, specStrength: 0.48, rimStrength: 0.22, orreryBounce: 0.45 }),
    { name: 'lacquerSideboard', outline: 0.014 }
  );
  sideboard.position.set(sbX, FY + 0.33, sbZ);
  root.add(sideboard);
  const sbY = FY + 0.66;

  // Vintage Film Camera on Sideboard
  const camBody = createToonMesh(new THREE.BoxGeometry(0.14, 0.12, 0.2), createToonMaterial({ color: 0x2b2930, specStrength: 0.5 }), { outline: 0.007 });
  camBody.position.set(sbX - 0.04, sbY + 0.06, sbZ - 0.36);
  root.add(camBody);
  const camLens = createToonMesh(new THREE.CylinderGeometry(0.045, 0.048, 0.09, 10), brassMat);
  camLens.rotation.z = Math.PI / 2;
  camLens.position.set(sbX - 0.14, sbY + 0.06, sbZ - 0.36);
  root.add(camLens);

  // Retro Wooden Radio on Sideboard
  const radio = createToonMesh(new THREE.BoxGeometry(0.22, 0.24, 0.34), woodWarmMat, { outline: 0.008 });
  radio.position.set(sbX - 0.02, sbY + 0.12, sbZ + 0.42);
  root.add(radio);
  const radioDial = createToonMesh(new THREE.BoxGeometry(0.02, 0.12, 0.22), createToonMaterial({ color: 0xf4df9c, emissive: 0xffd175, emissiveIntensity: 0.35 }));
  radioDial.position.set(sbX - 0.13, sbY + 0.14, sbZ + 0.42);
  root.add(radioDial);

  // Small table lamp + Ceramic vases + Red Maple Branch in ceramic vase by Moon Window!
  const sbVase = createToonMesh(
    new THREE.CylinderGeometry(0.08, 0.13, 0.34, 12),
    createToonMaterial({ color: 0xc26d48, specStrength: 0.35 }),
    { outline: 0.008 }
  );
  sbVase.position.set(sbX - 0.04, sbY + 0.17, sbZ + 0.02);
  root.add(sbVase);
  // Red maple branch arching across the lower edge of the Moon Window!
  const mBranchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sbX - 0.04, sbY + 0.3, sbZ + 0.02),
    new THREE.Vector3(sbX - 0.14, sbY + 0.64, sbZ - 0.12),
    new THREE.Vector3(sbX - 0.22, sbY + 0.92, sbZ - 0.32),
  ]);
  root.add(createToonMesh(new THREE.TubeGeometry(mBranchCurve, 8, 0.015, 5, false), woodDarkMat));
  const redMapleMat = createToonMaterial({ color: PALETTE.mapleBright, translucency: 0.4 });
  for (const [bx, by, bz] of [[-0.14, 0.66, -0.12], [-0.22, 0.85, -0.24], [-0.18, 0.94, -0.35], [-0.08, 0.78, 0.05]]) {
    const ml = createToonMesh(new THREE.DodecahedronGeometry(0.095, 0), redMapleMat, { outline: 0.007 });
    ml.position.set(sbX + bx, sbY + by, sbZ + bz);
    ml.scale.set(1.2, 0.4, 1.0);
    root.add(ml);
  }

  // Potted green indoor plants near front & moon window
  const indoorGreenMat = createToonMaterial({ color: 0x487d44, translucency: 0.3, rimStrength: 0.22 });
  for (const [px, pz, sc] of [[maxX - 0.55, -6.55, 1.0], [-10.55, -1.78, 0.88]]) {
    const pot = createToonMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.26, 10), whiteCeramic, { outline: 0.009 });
    pot.position.set(px, FY + 0.13, pz);
    pot.scale.setScalar(sc);
    root.add(pot);
    for (let lf = 0; lf < 6; lf++) {
      const a = (lf / 6) * Math.PI * 2;
      const frond = createToonMesh(new THREE.ConeGeometry(0.1, 0.44, 5), indoorGreenMat, { castShadow: false });
      frond.position.set(px + Math.cos(a) * 0.09 * sc, FY + 0.38 * sc, pz + Math.sin(a) * 0.09 * sc);
      frond.rotation.set(Math.sin(a) * 0.55, a, -Math.cos(a) * 0.55);
      root.add(frond);
    }
  }

  scene.add(root);

  return {
    root,
    orreryRings,
    planetMat,
    glowHaloSprite,
    alignmentBurst,
    burstDirs,
    miniPlanets,
    orreryMotes,
    moteBase,
    orreryLight,
    lanternLight,
    studioLanternMats,
    studioLanterns: [studioLantern1, studioLantern2],
    ceilingFan,
    pendulumPivot,
    solarMobile,
    flutterSketches,
    flipPagePivot,
    steamAnchors: {
      cup1: new THREE.Vector3(teaX + 0.04, teaY + 0.1, teaZ + 0.12),
      cup2: new THREE.Vector3(teaX - 0.35, teaY + 0.1, teaZ + 0.18),
      kettle: new THREE.Vector3(hibX + 0.12, FY + 0.66, hibZ + 0.08),
    },
    catCushionPos: new THREE.Vector3(teaX - 0.1, FY + 0.1, teaZ + 0.82),
  };
}
