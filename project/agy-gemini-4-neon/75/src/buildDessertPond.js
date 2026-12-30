import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG } from './config.js';
import { createToonMaterial, createToonMesh, TOON_UNIFORMS } from './toonMaterials.js';

/**
 * Builds the signature Dessert Fruit Tart Pond (Section 7 + Section 3.2 cutaway):
 * - Golden baked scalloped tart crust rim & bowl floor, cleanly sliced by the front diorama wall (Z = +12.0)
 * - Missing 30° pie wedge gently pulled out onto a gleaming silver cake server whose handle bridges to shore!
 * - Clear turquoise jelly-like cel-shaded water surface with stepped anime reflections & 8 dynamic leaf ripples
 * - Front diorama cutaway crystal water window + crust cross-section revealing suspended fruit slices & swimming koi
 * - Floating & submerged translucent lime slices, 5-pointed golden starfruit slices, mint leaves & blueberries
 * - Row of 5 oversized lime slices serving as stepping stones across the pond connecting to shore stones
 * - Pondside low Yukimi stone lantern, garden boulders, folding wooden stool with open sketchbook & pencils
 */
export function buildDessertPond(scene, textures) {
  const rng = createRNG(70775);
  const root = new THREE.Group();
  root.name = 'dessertPond';

  const CX = DIORAMA.POND_CENTER_X; // -0.35
  const CZ = DIORAMA.POND_CENTER_Z; // 8.65
  const R = DIORAMA.POND_RADIUS; // 3.9
  const WY = DIORAMA.POND_WATER_Y; // 0.04
  const FY = DIORAMA.POND_FLOOR_Y; // -1.65
  const frontZ = DIORAMA.HALF; // 12.0
  const maxLocalZ = frontZ - CZ; // 3.35

  // Slice wedge angular range (radians in atan2(z, x), facing right-front toward courtyard/Sando)
  const SLICE_A0 = -0.18;
  const SLICE_A1 = 0.34;
  const SLICE_MID = (SLICE_A0 + SLICE_A1) * 0.5;

  // Materials
  const crustMat = createToonMaterial({
    map: textures.tartCrust,
    color: 0xf4d2a4,
    rimStrength: 0.28,
    causticsReceive: 0.55,
    shadowTintStrength: 0.38,
  });
  const crustCutMat = createToonMaterial({
    color: 0xe6b56d,
    rimStrength: 0.16,
    side: THREE.DoubleSide,
  });
  const silverMat = createToonMaterial({
    color: 0xdce4ee,
    specStrength: 0.92,
    specThreshold: 0.82,
    rimStrength: 0.45,
  });
  const limeMat = createToonMaterial({
    map: textures.limeSlice,
    transparent: true,
    alphaTest: 0.25,
    translucency: 0.45,
    rimStrength: 0.28,
    side: THREE.DoubleSide,
  });
  const limeRindMat = createToonMaterial({ color: PALETTE.limeRind, rimStrength: 0.22 });
  const starfruitMat = createToonMaterial({
    color: PALETTE.starfruitGold,
    translucency: 0.5,
    specStrength: 0.35,
    rimStrength: 0.3,
  });
  const mintMat = createToonMaterial({ color: 0x3f9c4e, translucency: 0.4, side: THREE.DoubleSide });
  const blueberryMat = createToonMaterial({ color: PALETTE.blueberry, specStrength: 0.55, rimStrength: 0.3 });

  // Helper: 5-pointed Starfruit Slice geometry
  const makeStarfruitGeo = (outerR = 0.28, thick = 0.055) => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : outerR * 0.44;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2);
    return g;
  };
  const starfruitGeo = makeStarfruitGeo(0.27, 0.05);

  // Helper: Lime cylinder slice with detailed citrus top/bottom texture & green rind side
  const makeLimeSlice = (radius = 0.44, thick = 0.065) => {
    const lg = new THREE.Group();
    const body = createToonMesh(new THREE.CylinderGeometry(radius, radius, thick, 20, 1, true), limeRindMat, { castShadow: false });
    lg.add(body);
    const capGeo = new THREE.CircleGeometry(radius, 20);
    const topCap = createToonMesh(capGeo, limeMat, { castShadow: false });
    topCap.rotation.x = -Math.PI / 2;
    topCap.position.y = thick / 2 + 0.002;
    lg.add(topCap);
    const botCap = createToonMesh(capGeo, limeMat, { castShadow: false });
    botCap.rotation.x = Math.PI / 2;
    botCap.position.y = -thick / 2 - 0.002;
    lg.add(botCap);
    return lg;
  };

  // 1. Scalloped Golden Baked Tart Crust Rim (clipped cleanly at Z <= maxLocalZ and outside the cut wedge!)
  const pondGroup = new THREE.Group();
  pondGroup.position.set(CX, 0, CZ);

  // Build ONE continuous sculpted golden baked fluted/scalloped tart pastry rim!
  // Cleanly split around the front cutaway (Z <= maxLocalZ) AND around the missing slice wedge (SLICE_A0..SLICE_A1)
  const frontCutAng = Math.asin(Math.min(0.999, maxLocalZ / R)); // ~1.033 rad
  const buildFlutedRimArc = (aStart, aEnd, outerR, innerR, height, yBot) => {
    const segs = Math.max(10, Math.round(Math.abs(aEnd - aStart) * 20));
    const shape = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      const a = aStart + (i / segs) * (aEnd - aStart);
      const flute = Math.sin(a * 28.0) * 0.135;
      const r = outerR + flute;
      const px = Math.cos(a) * r;
      const pz = Math.min(maxLocalZ, Math.sin(a) * r);
      if (i === 0) shape.moveTo(px, -pz);
      else shape.lineTo(px, -pz);
    }
    for (let i = segs; i >= 0; i--) {
      const a = aStart + (i / segs) * (aEnd - aStart);
      const px = Math.cos(a) * innerR;
      const pz = Math.min(maxLocalZ, Math.sin(a) * innerR);
      shape.lineTo(px, -pz);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 1,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = createToonMesh(geo, crustMat, { outline: 0.016 });
    mesh.position.y = yBot;
    return mesh;
  };

  const rimH = (WY + 0.25) - FY;
  // Arc 1: From slice upper edge (SLICE_A1) down to front-right cutaway edge (frontCutAng)
  pondGroup.add(buildFlutedRimArc(SLICE_A1 + 0.01, frontCutAng - 0.01, R + 0.08, R - 0.34, rimH, FY));
  // Arc 2: From front-left cutaway edge (PI - frontCutAng) sweeping all around the back & left to slice lower edge (SLICE_A0 + 2*PI)
  pondGroup.add(buildFlutedRimArc(Math.PI - frontCutAng + 0.01, Math.PI * 2 + SLICE_A0 - 0.01, R + 0.08, R - 0.34, rimH, FY));

  // Smooth inner tart crust bowl wall + golden crust floor (clipped cleanly in 2D shape!)
  const buildClippedCircleShape = (radius, excludeWedge = true) => {
    const shape = new THREE.Shape();
    const steps = 96;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI + (i / steps) * Math.PI * 2;
      if (excludeWedge && a > SLICE_A0 && a < SLICE_A1) continue;
      let px = Math.cos(a) * radius;
      let pz = Math.sin(a) * radius;
      if (pz > maxLocalZ) pz = maxLocalZ;
      pts.push([px, pz]);
    }
    // Insert center notch for the cut-out slice wedge so it shows a clean triangular pie cutout!
    const ordered = [];
    let insertedNotch = false;
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      const ang = Math.atan2(pz, px);
      if (excludeWedge && !insertedNotch && ang >= SLICE_A1 - 0.05) {
        ordered.push([Math.cos(SLICE_A0) * radius, Math.min(maxLocalZ, Math.sin(SLICE_A0) * radius)]);
        ordered.push([0, 0]);
        ordered.push([Math.cos(SLICE_A1) * radius, Math.min(maxLocalZ, Math.sin(SLICE_A1) * radius)]);
        insertedNotch = true;
      }
      ordered.push([px, pz]);
    }
    ordered.forEach(([px, pz], idx) => {
      // Shape XY maps to (X, -Z) after rotateX(-PI/2)
      if (idx === 0) shape.moveTo(px, -pz);
      else shape.lineTo(px, -pz);
    });
    shape.closePath();
    return shape;
  };

  // Golden baked tart floor slab (visible from above through blue jelly water AND at the bottom of the front cutaway!)
  const floorShape = buildClippedCircleShape(R + 0.04, true);
  const tartFloorGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.24, bevelEnabled: false });
  tartFloorGeo.rotateX(-Math.PI / 2);
  const tartFloor = createToonMesh(tartFloorGeo, crustMat, {
    name: 'tartCrustFloor',
    castShadow: false,
    receiveShadow: true,
  });
  tartFloor.position.y = FY - 0.22;
  pondGroup.add(tartFloor);

  // Crumbly pastry bits scattered around the tart shore!
  const crumbMat = createToonMaterial({ color: PALETTE.tartCrust, rimStrength: 0.2 });
  const crumbGeo = new THREE.DodecahedronGeometry(0.085, 0);
  for (let i = 0; i < 22; i++) {
    const a = -Math.PI + rng() * Math.PI * 2;
    const dist = R + 0.22 + rng() * 0.55;
    const lx = Math.cos(a) * dist;
    const lz = Math.sin(a) * dist;
    if (lz > maxLocalZ - 0.2) continue;
    const crumb = createToonMesh(crumbGeo, crumbMat, { castShadow: false });
    crumb.position.set(lx, 0.08, lz);
    crumb.scale.set(0.7 + rng() * 0.9, 0.5 + rng() * 0.5, 0.7 + rng() * 0.9);
    crumb.rotation.set(rng(), rng(), rng());
    pondGroup.add(crumb);
  }

  // 2. Cel-Shaded Jelly Water Surface + Dynamic Ripples (uRipples) + Cutaway Glass Water Planes!
  const rippleUniforms = [];
  for (let i = 0; i < 8; i++) rippleUniforms.push(new THREE.Vector4(0, 0, -99, 0));

  const waterSurfaceMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
      uCloudCenter: TOON_UNIFORMS.uCloudCenter,
      uCloudRadius: TOON_UNIFORMS.uCloudRadius,
      uCloudStrength: TOON_UNIFORMS.uCloudStrength,
      uWindGust: { value: 0.0 },
      uRipples: { value: rippleUniforms },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWindGust;
      varying vec3 vWorldPos;
      varying vec2 vLocalXZ;
      void main() {
        vec3 p = position;
        float wave = sin(p.x * 2.1 + uTime * 1.4) * cos(p.z * 2.3 - uTime * 1.15) * (0.018 + uWindGust * 0.016);
        p.y += wave;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vLocalXZ = p.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uCloudCenter;
      uniform float uCloudRadius;
      uniform float uCloudStrength;
      uniform float uWindGust;
      uniform vec4 uRipples[8];
      varying vec3 vWorldPos;
      varying vec2 vLocalXZ;

      void main() {
        vec2 cDelta = (vWorldPos.xz - uCloudCenter) / vec2(uCloudRadius * 1.25, uCloudRadius * 0.88);
        float cloudCover = (1.0 - smoothstep(0.42, 1.08, length(cDelta))) * uCloudStrength;
        float sunVis = 1.0 - cloudCover * 0.65;

        // Stylized anime flat-painted jelly water waves & crisp color-block reflections
        vec2 p = vLocalXZ * 1.35;
        float w1 = sin(p.x * 2.4 + uTime * 1.25 + sin(p.y * 1.8 - uTime * 0.8));
        float w2 = cos(p.y * 3.1 - uTime * 1.05 + cos(p.x * 2.2 + uTime * 0.6));
        float field = w1 * 0.55 + w2 * 0.45;

        // Flat anime reflection stripes (sky & golden autumn reflection bands!)
        float highlightBand = step(0.54, field);
        float shimmerBand = step(0.76, sin(p.x * 5.2 + p.y * 3.6 - uTime * 1.9));
        float windStreak = step(0.68, sin(p.x * 9.0 + p.y * 2.0 + uTime * 3.5)) * uWindGust * 0.5;

        // Expanding concentric ripples triggered when fallen leaves hit the pond
        float rippleHighlight = 0.0;
        for (int i = 0; i < 8; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 2.6) {
            float rad = age * 0.72;
            float d = abs(length(vLocalXZ - rp.xy) - rad);
            float ring = smoothstep(0.08, 0.02, d) * (1.0 - age / 2.6);
            rippleHighlight = max(rippleHighlight, ring);
          }
        }

        // Edge bright meniscus rim near tart crust
        float rDist = length(vLocalXZ);
        float edgeRim = smoothstep(3.45, 3.82, rDist) * 0.55;

        vec3 baseBlue = vec3(0.22, 0.72, 0.90);
        vec3 deepAqua = vec3(0.14, 0.56, 0.78);
        vec3 reflSky = vec3(0.72, 0.94, 1.0);
        vec3 autumnRefl = vec3(0.98, 0.84, 0.56);

        vec3 col = mix(deepAqua, baseBlue, step(-0.08, field));
        col = mix(col, reflSky, highlightBand * 0.45 * sunVis);
        col = mix(col, autumnRefl, shimmerBand * 0.36 * sunVis);
        col = mix(col, vec3(0.94, 0.99, 1.0), clamp(rippleHighlight * 0.9 + edgeRim + windStreak, 0.0, 1.0));
        col *= mix(0.74, 1.0, sunVis);

        float alpha = clamp(0.56 + highlightBand * 0.14 + rippleHighlight * 0.25 + edgeRim * 0.2, 0.52, 0.86);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterShape = buildClippedCircleShape(R - 0.12, true);
  const waterGeo = new THREE.ShapeGeometry(waterShape, 24);
  waterGeo.rotateX(-Math.PI / 2);
  const waterSurface = new THREE.Mesh(waterGeo, waterSurfaceMat);
  waterSurface.position.y = WY;
  waterSurface.name = 'pondWaterSurface';
  pondGroup.add(waterSurface);

  // Crystal-Clear Translucent Cutaway Water Wall Material (used on front diorama cut Z = +12.0 AND on the two pie-cut walls!)
  const cutawayWaterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        // Depth gradient from luminous turquoise top to richer sapphire jelly bottom
        vec3 topCol = vec3(0.42, 0.88, 0.98);
        vec3 botCol = vec3(0.14, 0.50, 0.76);
        vec3 col = mix(botCol, topCol, smoothstep(0.0, 1.0, vUv.y));
        // Stylized anime caustic light shafts descending through the jelly cutaway
        float shaft = step(0.42, sin(vUv.x * 16.0 + vUv.y * 4.0 + uTime * 1.1) * 0.5 + 0.5);
        col += vec3(0.28, 0.45, 0.52) * shaft * vUv.y * 0.35;
        // Crisp bright meniscus line along top water edge
        float topLine = smoothstep(0.94, 0.985, vUv.y);
        col = mix(col, vec3(0.95, 0.99, 1.0), topLine * 0.78);
        gl_FragColor = vec4(col, 0.42 + topLine * 0.34);
      }
    `,
  });

  // Front diorama cross-section water sheet (exact chord on Z = +12.0!)
  const chordHalf = Math.sqrt(Math.max(0.1, (R - 0.08) * (R - 0.08) - maxLocalZ * maxLocalZ));
  const waterDepth = WY - FY; // 1.69
  const frontWaterCut = new THREE.Mesh(
    new THREE.PlaneGeometry(chordHalf * 2, waterDepth),
    cutawayWaterMat
  );
  frontWaterCut.position.set(0, FY + waterDepth / 2, maxLocalZ + 0.01);
  frontWaterCut.name = 'pondFrontCutaway';
  pondGroup.add(frontWaterCut);

  // Two exposed radial jelly cross-section walls on either side of the missing pie wedge!
  for (const ang of [SLICE_A0, SLICE_A1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R - 0.14, waterDepth), cutawayWaterMat);
    wall.position.set(Math.cos(ang) * (R - 0.14) / 2, FY + waterDepth / 2, Math.sin(ang) * (R - 0.14) / 2);
    wall.rotation.y = -ang;
    pondGroup.add(wall);
  }

  // 3. Pulled-Out Tart Slice Wedge resting on the Gleaming Silver Cake Server (蛋糕铲)!
  const sliceGroup = new THREE.Group();
  sliceGroup.name = 'cakeServerSlice';
  const pullDist = 1.05;
  sliceGroup.position.set(Math.cos(SLICE_MID) * pullDist, 0.18, Math.sin(SLICE_MID) * pullDist);

  // Silver Cake Server (triangular blade underneath the slice + graceful arched handle landing on shore like a little bridge!)
  const bladeLen = R * 0.85;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.lineTo(Math.cos(SLICE_A0 - SLICE_MID) * bladeLen, -Math.sin(SLICE_A0 - SLICE_MID) * bladeLen);
  bladeShape.lineTo(Math.cos(SLICE_A1 - SLICE_MID) * bladeLen, -Math.sin(SLICE_A1 - SLICE_MID) * bladeLen);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.055, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.012, bevelSegments: 1 });
  bladeGeo.rotateX(-Math.PI / 2);
  const serverBlade = createToonMesh(bladeGeo, silverMat, { name: 'cakeServerBlade', outline: 0.012 });
  serverBlade.rotation.y = -SLICE_MID;
  serverBlade.position.y = -0.32;
  sliceGroup.add(serverBlade);

  // Curved silver cake server handle resting on the courtyard moss bank like a miniature bridge!
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(Math.cos(SLICE_MID) * (bladeLen - 0.05), -0.3, Math.sin(SLICE_MID) * (bladeLen - 0.05)),
    new THREE.Vector3(Math.cos(SLICE_MID) * (bladeLen + 0.55), 0.18, Math.sin(SLICE_MID) * (bladeLen + 0.55)),
    new THREE.Vector3(Math.cos(SLICE_MID) * (bladeLen + 1.45), 0.12, Math.sin(SLICE_MID) * (bladeLen + 1.45)),
    new THREE.Vector3(Math.cos(SLICE_MID) * (bladeLen + 2.1), -0.14, Math.sin(SLICE_MID) * (bladeLen + 2.1)),
  ]);
  const handleMesh = createToonMesh(new THREE.TubeGeometry(handleCurve, 18, 0.1, 8, false), silverMat, { outline: 0.012 });
  handleMesh.scale.set(1, 0.55, 1);
  sliceGroup.add(handleMesh);

  // Tart wedge crust & scalloped outer edge + translucent blue jelly prism sitting on the server blade!
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  const wSteps = 14;
  for (let i = 0; i <= wSteps; i++) {
    const a = SLICE_A0 + (i / wSteps) * (SLICE_A1 - SLICE_A0);
    wedgeShape.lineTo(Math.cos(a) * (R * 0.74), -Math.sin(a) * (R * 0.74));
  }
  wedgeShape.closePath();
  const wedgeCrustGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.2, bevelEnabled: false });
  wedgeCrustGeo.rotateX(-Math.PI / 2);
  const wedgeCrust = createToonMesh(wedgeCrustGeo, crustMat, { outline: 0.012 });
  wedgeCrust.position.y = -0.26;
  sliceGroup.add(wedgeCrust);

  // Continuous fluted outer baked crust rim on the pulled-out slice!
  sliceGroup.add(buildFlutedRimArc(SLICE_A0, SLICE_A1, R * 0.77, R * 0.64, 0.86, -0.26));

  // Translucent blue jelly filling of the pulled-out slice!
  const wedgeJellyGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.62, bevelEnabled: false });
  wedgeJellyGeo.rotateX(-Math.PI / 2);
  const wedgeJelly = new THREE.Mesh(wedgeJellyGeo, cutawayWaterMat);
  wedgeJelly.position.y = -0.06;
  sliceGroup.add(wedgeJelly);

  // Fruit toppings embedded in & atop the pulled-out slice!
  const sliceLime = makeLimeSlice(0.42, 0.055);
  sliceLime.position.set(Math.cos(SLICE_MID) * 1.55, 0.56, Math.sin(SLICE_MID) * 1.55);
  sliceGroup.add(sliceLime);
  const sliceStar = createToonMesh(starfruitGeo, starfruitMat, { outline: 0.008 });
  sliceStar.position.set(Math.cos(SLICE_MID + 0.08) * 2.15, 0.55, Math.sin(SLICE_MID + 0.08) * 2.15);
  sliceGroup.add(sliceStar);
  for (const [dr, da] of [[1.15, -0.04], [1.9, -0.08], [2.35, 0.04]]) {
    const bb = createToonMesh(new THREE.SphereGeometry(0.095, 8, 7), blueberryMat, { outline: 0.007 });
    bb.position.set(Math.cos(SLICE_MID + da) * dr, 0.56, Math.sin(SLICE_MID + da) * dr);
    sliceGroup.add(bb);
  }
  pondGroup.add(sliceGroup);

  // 4. Floating & Submerged Fruit Slices (Lime, Starfruit, Blueberries, Mint) + Lime Stepping-Stone Arc!
  const floatingFruits = [];

  // 4a. Row of 5 oversized Lime Slices serving as stepping stones across the rear-left of the pond!
  const steppingLimes = [
    [-2.55, -1.65, 0.54],
    [-1.65, -2.15, 0.56],
    [-0.68, -2.42, 0.55],
    [0.32, -2.48, 0.54],
    [1.32, -2.25, 0.56],
  ];
  for (let i = 0; i < steppingLimes.length; i++) {
    const [lx, lz, lr] = steppingLimes[i];
    const sl = makeLimeSlice(lr, 0.09);
    sl.position.set(lx, WY + 0.03, lz);
    pondGroup.add(sl);
    floatingFruits.push({ mesh: sl, baseY: WY + 0.03, phase: i * 0.85, amp: 0.012, isStepping: true });
  }

  // 4b. Floating decorative Lime slices (including the hero turtle sunbathing lime!), Starfruit slices, Mint leaves & Blueberries
  const floatLimeSpecs = [
    [-1.45, 0.65, 0.58], // Turtle sunbathing lime!
    [0.85, 1.35, 0.52],
    [-0.15, 2.25, 0.46],
    [-2.35, 0.25, 0.44],
    [1.35, -0.75, 0.42],
    [-0.85, -0.68, 0.50],
  ];
  for (let i = 0; i < floatLimeSpecs.length; i++) {
    const [lx, lz, lr] = floatLimeSpecs[i];
    const lm = makeLimeSlice(lr, 0.065);
    lm.position.set(lx, WY + 0.015, lz);
    lm.rotation.y = rng() * Math.PI * 2;
    pondGroup.add(lm);
    floatingFruits.push({ mesh: lm, baseY: WY + 0.015, phase: 1.2 + i * 1.1, amp: 0.022 });
  }

  // Star-shaped Starfruit slices (floating + suspended mid-depth right behind the front cutaway!)
  const starSpots = [
    [-0.65, WY + 0.02, 1.55, 0.0],
    [1.62, WY + 0.02, -1.55, 0.4],
    [-1.95, WY + 0.02, -0.55, 0.8],
    // Submerged at varied depths so they shine beautifully through the front cutaway!
    [-1.15, -0.45, 2.65, 0.55],
    [0.55, -0.92, 2.85, -0.42],
    [-0.25, -0.58, 2.95, 0.35],
    [1.05, -1.15, 2.55, -0.6],
  ];
  for (let i = 0; i < starSpots.length; i++) {
    const [sx, sy, sz, tilt] = starSpots[i];
    const st = createToonMesh(starfruitGeo, starfruitMat, { outline: 0.008, castShadow: false });
    st.position.set(sx, sy, sz);
    st.rotation.set(tilt, rng() * Math.PI * 2, tilt * 0.5);
    pondGroup.add(st);
    floatingFruits.push({ mesh: st, baseY: sy, phase: i * 1.35, amp: sy > -0.1 ? 0.02 : 0.014 });
  }

  // Submerged Lime Slices visible clearly through the front cutaway window (Z ≈ 2.4..3.15)!
  const subLimes = [
    [-1.55, -0.82, 2.72, 0.46, 0.48],
    [-0.08, -1.18, 2.88, 0.48, -0.35],
    [0.95, -0.42, 2.78, 0.42, 0.52],
    [-0.82, -1.28, 2.35, 0.44, 0.22],
  ];
  for (let i = 0; i < subLimes.length; i++) {
    const [lx, ly, lz, lr, tilt] = subLimes[i];
    const sl = makeLimeSlice(lr, 0.055);
    sl.position.set(lx, ly, lz);
    sl.rotation.set(tilt, rng() * Math.PI, tilt * 0.4);
    pondGroup.add(sl);
  }

  // Blueberries & Mint Leaves floating & suspended at different depths!
  const bbGeo = new THREE.SphereGeometry(0.105, 8, 7);
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    if (a > SLICE_A0 - 0.1 && a < SLICE_A1 + 0.1) continue;
    const rad = 0.6 + rng() * (R - 1.0);
    const bx = Math.cos(a) * rad;
    const bz = Math.min(maxLocalZ - 0.35, Math.sin(a) * rad);
    const submerged = i >= 10;
    const by = submerged ? (-0.28 - rng() * 1.05) : (WY + 0.01);
    const bb = createToonMesh(bbGeo, blueberryMat, { outline: 0.007, castShadow: false });
    bb.position.set(bx, by, bz);
    pondGroup.add(bb);
    if (!submerged) floatingFruits.push({ mesh: bb, baseY: by, phase: rng() * 6, amp: 0.02 });
  }

  // Fresh Mint Leaf sprays floating among the lime slices
  const mintLeafGeo = new THREE.SphereGeometry(0.12, 7, 5);
  for (const [mx, mz] of [[-0.95, 1.35], [0.55, 0.85], [-1.75, -0.92], [0.95, -1.52], [-0.35, 2.55]]) {
    const mg = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const lf = createToonMesh(mintLeafGeo, mintMat, { castShadow: false });
      lf.scale.set(1.4, 0.2, 0.8);
      lf.position.set(Math.cos(a) * 0.12, 0.01, Math.sin(a) * 0.12);
      lf.rotation.y = -a;
      mg.add(lf);
    }
    mg.position.set(mx, WY + 0.025, mz);
    pondGroup.add(mg);
    floatingFruits.push({ mesh: mg, baseY: WY + 0.025, phase: rng() * 6, amp: 0.018 });
  }

  // 5. Pondside Japanese Garden Accents: Low Yukimi Stone Lantern, Boulders & Folding Sketching Stool!
  const stoneMat = createToonMaterial({ color: PALETTE.stoneMid, rimStrength: 0.2 });
  const lanternGlowMat = createToonMaterial({ color: 0xfff5d8, emissive: 0xffc86a, emissiveIntensity: 0.42 });
  // Low wide-hatted Yukimi-doro lantern on back-left bank
  const yukimi = new THREE.Group();
  yukimi.name = 'pondYukimiLantern';
  yukimi.position.set(-3.55, 0.06, -2.55);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = createToonMesh(new THREE.CylinderGeometry(0.065, 0.085, 0.36, 6), stoneMat, { outline: 0.01 });
    leg.position.set(Math.cos(a) * 0.18, 0.18, Math.sin(a) * 0.18);
    yukimi.add(leg);
  }
  const yBase = createToonMesh(new THREE.CylinderGeometry(0.32, 0.28, 0.1, 6), stoneMat, { outline: 0.012 });
  yBase.position.y = 0.38;
  yukimi.add(yBase);
  const yBox = createToonMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 6), lanternGlowMat, { outline: 0.009 });
  yBox.position.y = 0.56;
  yukimi.add(yBox);
  const yHat = createToonMesh(new THREE.ConeGeometry(0.56, 0.26, 6), stoneMat, { outline: 0.014 });
  yHat.position.y = 0.8;
  yukimi.add(yHat);
  const yKnob = createToonMesh(new THREE.SphereGeometry(0.08, 8, 6), stoneMat);
  yKnob.position.y = 0.96;
  yukimi.add(yKnob);
  pondGroup.add(yukimi);

  // Mossy pond boulders
  for (const [rx, rz, rs] of [[-3.75, -1.65, 0.55], [-4.05, -0.85, 0.42], [3.65, -2.15, 0.58], [2.9, -3.15, 0.44]]) {
    const rk = createToonMesh(new THREE.DodecahedronGeometry(rs, 1), stoneMat, { outline: 0.014 });
    rk.scale.set(1.25, 0.68, 1.0);
    rk.position.set(rx, rs * 0.35, rz);
    rk.rotation.y = rng() * Math.PI;
    pondGroup.add(rk);
  }

  // Wooden Folding Stool (折叠小凳) beside pond bank with Open Sketchbook & Pencils!
  const stoolGroup = new THREE.Group();
  stoolGroup.name = 'pondSketchStool';
  stoolGroup.position.set(-2.95, 0.04, 2.65);
  stoolGroup.rotation.y = 0.65;
  const stoolWood = createToonMaterial({ color: PALETTE.woodWarm, rimStrength: 0.22 });
  for (const sx of [-0.18, 0.18]) {
    const l1 = createToonMesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), stoolWood, { outline: 0.008 });
    l1.position.set(sx, 0.25, 0);
    l1.rotation.x = 0.38;
    stoolGroup.add(l1);
    const l2 = createToonMesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), stoolWood, { outline: 0.008 });
    l2.position.set(sx, 0.25, 0);
    l2.rotation.x = -0.38;
    stoolGroup.add(l2);
  }
  const seat = createToonMesh(new THREE.BoxGeometry(0.46, 0.04, 0.34), createToonMaterial({ color: 0xe6dac2 }), { outline: 0.009 });
  seat.position.y = 0.49;
  stoolGroup.add(seat);
  // Open Sketchbook + Pencils resting on stool!
  const sketchbook = createToonMesh(
    new THREE.BoxGeometry(0.36, 0.022, 0.25),
    createToonMaterial({ map: textures.sketchTorii }),
    { outline: 0.006 }
  );
  sketchbook.position.set(0.02, 0.525, 0);
  sketchbook.rotation.y = 0.14;
  stoolGroup.add(sketchbook);
  for (const [px, col] of [[-0.14, 0xe8b83a], [-0.1, 0xc93b32], [0.16, 0x3b68b2]]) {
    const pc = createToonMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), createToonMaterial({ color: col }), { castShadow: false });
    pc.rotation.set(Math.PI / 2, 0, 0.3);
    pc.position.set(px, 0.535, 0.06);
    stoolGroup.add(pc);
  }
  pondGroup.add(stoolGroup);

  root.add(pondGroup);
  scene.add(root);

  // World-space coordinates of the turtle's favorite lime pads
  const limePadsWorld = [
    new THREE.Vector3(CX - 1.45, WY + 0.06, CZ + 0.65),
    new THREE.Vector3(CX + 0.85, WY + 0.06, CZ + 1.35),
    new THREE.Vector3(CX - 0.85, WY + 0.06, CZ - 0.68),
  ];

  return {
    root,
    pondGroup,
    waterSurfaceMat,
    rippleUniforms,
    floatingFruits,
    limePadsWorld,
    lanternGlowMat,
  };
}
