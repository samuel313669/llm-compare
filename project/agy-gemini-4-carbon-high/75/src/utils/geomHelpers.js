import * as THREE from '../vendor/three.module.min.js';
import { createCelMaterial, addInkEdges, addSilhouetteOutline } from '../materials/toonShader.js';

export function seededRng(seed = 12345) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Distinct 5-lobed Japanese Momiji Maple Leaf Geometry
 */
export function createMapleLeafGeometry(scale = 1.0) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.05 * scale);
  const pts = [
    [0.04, 0.01],
    [0.18, -0.02],
    [0.11, 0.07],
    [0.24, 0.16],
    [0.10, 0.17],
    [0.15, 0.32],
    [0.05, 0.24],
    [0.0, 0.39],
    [-0.05, 0.24],
    [-0.15, 0.32],
    [-0.10, 0.17],
    [-0.24, 0.16],
    [-0.11, 0.07],
    [-0.18, -0.02],
    [-0.04, 0.01]
  ];
  for (const [x, y] of pts) {
    shape.lineTo(x * scale, y * scale);
  }
  shape.closePath();
  const geom = new THREE.ShapeGeometry(shape);
  geom.center();
  return geom;
}

/**
 * Distinct Fan-Shaped Notched Ginkgo Biloba Leaf Geometry
 */
export function createGinkgoLeafGeometry(scale = 1.0) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.14 * scale);
  shape.quadraticCurveTo(0.03 * scale, -0.02 * scale, 0.22 * scale, 0.12 * scale);
  shape.quadraticCurveTo(0.20 * scale, 0.25 * scale, 0.04 * scale, 0.24 * scale);
  // Central biloba notch
  shape.lineTo(0.0, 0.15 * scale);
  shape.lineTo(-0.04 * scale, 0.24 * scale);
  shape.quadraticCurveTo(-0.20 * scale, 0.25 * scale, -0.22 * scale, 0.12 * scale);
  shape.quadraticCurveTo(-0.03 * scale, -0.02 * scale, 0, -0.14 * scale);
  const geom = new THREE.ShapeGeometry(shape);
  geom.center();
  return geom;
}

/**
 * 5-Pointed Rounded Starfruit (Carambola) Slice Geometry
 */
export function createCarambolaStarGeometry(outerR = 0.26, innerR = 0.11, depth = 0.045) {
  const shape = new THREE.Shape();
  const spikes = 5;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.012,
    bevelSegments: 2
  });
  geom.rotateX(Math.PI / 2);
  geom.center();
  return geom;
}

/**
 * Smooth Organic Garden Boulder with Optional Plush Moss Cap
 */
export function createMossyRock({
  rx = 0.4,
  ry = 0.3,
  rz = 0.35,
  seed = 1,
  rockMat,
  mossMat = null,
  outline = true
} = {}) {
  const rng = seededRng(seed);
  const group = new THREE.Group();
  const geom = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geom.attributes.position;
  const p = new THREE.Vector3();
  const phaseX = rng() * 6.28;
  const phaseY = rng() * 6.28;
  const phaseZ = rng() * 6.28;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n =
      1.0 +
      0.16 * Math.sin(p.x * 3.1 + phaseX) +
      0.13 * Math.cos(p.y * 3.7 + phaseY) +
      0.12 * Math.sin(p.z * 3.3 + phaseZ);
    p.set(p.x * rx * n, p.y * ry * n * (p.y < 0 ? 0.65 : 1.0), p.z * rz * n);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geom.computeVertexNormals();
  const rock = new THREE.Mesh(geom, rockMat);
  rock.castShadow = true;
  rock.receiveShadow = true;
  if (outline) addSilhouetteOutline(rock, { thickness: 0.016 });
  group.add(rock);

  if (mossMat) {
    const mGeom = new THREE.SphereGeometry(1.0, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48);
    mGeom.scale(rx * 0.92, ry * 0.95, rz * 0.92);
    const moss = new THREE.Mesh(mGeom, mossMat);
    moss.position.y = ry * 0.14;
    moss.receiveShadow = true;
    group.add(moss);
  }
  return group;
}

/**
 * Three Authentic Japanese Stone Lantern Styles: 'kasuga', 'yukimi', 'oribe'
 */
export function createStoneLantern(style = 'kasuga', mats) {
  const g = new THREE.Group();
  const stoneMat = mats.stone;
  const mossMat = mats.moss;
  const glowMat = mats.warmPaperGlow;

  if (style === 'yukimi') {
    // Low 3-legged broad curved snow-viewing lantern (for pond shore & dry garden)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.28, 7), stoneMat);
      leg.position.set(Math.cos(a) * 0.16, 0.13, Math.sin(a) * 0.16);
      leg.rotation.z = -Math.cos(a) * 0.28;
      leg.rotation.x = Math.sin(a) * 0.28;
      leg.castShadow = true;
      g.add(leg);
    }
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.20, 0.06, 6), stoneMat);
    tray.position.y = 0.27;
    tray.castShadow = true;
    g.add(tray);

    const lightBox = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.20, 6), stoneMat);
    lightBox.position.y = 0.40;
    g.add(lightBox);
    const innerGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.13, 6), glowMat);
    innerGlow.position.y = 0.40;
    g.add(innerGlow);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.19, 6), stoneMat);
    roof.position.y = 0.58;
    roof.castShadow = true;
    addSilhouetteOutline(roof, { thickness: 0.014 });
    g.add(roof);

    const mossCap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.11, 6), mossMat);
    mossCap.position.y = 0.63;
    mossCap.rotation.y = 0.3;
    g.add(mossCap);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), stoneMat);
    finial.position.y = 0.70;
    g.add(finial);
  } else if (style === 'oribe') {
    // Compact garden-path lantern
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 0.15), stoneMat);
    post.position.y = 0.26;
    post.castShadow = true;
    g.add(post);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.26), stoneMat);
    collar.position.y = 0.54;
    g.add(collar);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.20), stoneMat);
    box.position.y = 0.67;
    g.add(box);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.21), glowMat);
    glow.position.y = 0.67;
    g.add(glow);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 4), stoneMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 0.85;
    cap.castShadow = true;
    addSilhouetteOutline(cap, { thickness: 0.013 });
    g.add(cap);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), stoneMat);
    ball.position.y = 0.96;
    g.add(ball);
  } else {
    // Tall 'kasuga' shrine stone lantern with moss & fallen leaf top
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.14, 6), stoneMat);
    base.position.y = 0.07;
    base.castShadow = true;
    g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.68, 8), stoneMat);
    shaft.position.y = 0.48;
    shaft.castShadow = true;
    g.add(shaft);
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.18, 0.11, 6), stoneMat);
    platform.position.y = 0.87;
    platform.castShadow = true;
    g.add(platform);
    // Lattice light chamber
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.25, 5), stoneMat);
      bar.position.set(Math.cos(a) * 0.17, 1.05, Math.sin(a) * 0.17);
      g.add(bar);
    }
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.21, 6), glowMat);
    core.position.y = 1.05;
    g.add(core);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 6), stoneMat);
    roof.position.y = 1.28;
    roof.castShadow = true;
    addSilhouetteOutline(roof, { thickness: 0.015 });
    g.add(roof);
    const mossPatch = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mossMat);
    mossPatch.scale.set(1.2, 0.35, 0.9);
    mossPatch.position.set(0.08, 1.32, 0.06);
    g.add(mossPatch);
    const jewel = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.13, 8), stoneMat);
    jewel.position.y = 1.45;
    g.add(jewel);
  }
  return g;
}

/**
 * Braided Shimenawa Sacred Rope + Hanging Zig-Zag White Shide Paper Strips
 */
export function createShimenawa({
  width = 2.4,
  sag = 0.16,
  thickness = 0.075,
  shideCount = 4,
  strawMat,
  paperMat,
  swayItems = null
} = {}) {
  const group = new THREE.Group();
  const curvePts = [];
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = (t - 0.5) * width;
    const y = -Math.sin(t * Math.PI) * sag;
    const z = Math.sin(t * Math.PI * 5) * (thickness * 0.18);
    curvePts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts);
  const ropeGeom = new THREE.TubeGeometry(curve, 24, thickness, 8, false);
  // Taper ends of shimenawa
  const pos = ropeGeom.attributes.position;
  const halfW = width * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const tEnd = 1.0 - Math.pow(Math.min(Math.abs(px) / halfW, 1.0), 2.2) * 0.62;
    const centerY = -Math.sin(((px / width) + 0.5) * Math.PI) * sag;
    pos.setY(i, centerY + (pos.getY(i) - centerY) * tEnd);
    pos.setZ(i, pos.getZ(i) * tEnd);
  }
  ropeGeom.computeVertexNormals();
  const rope = new THREE.Mesh(ropeGeom, strawMat);
  rope.castShadow = true;
  addSilhouetteOutline(rope, { thickness: 0.012 });
  group.add(rope);

  // Zigzag white paper shide
  const shideShape = new THREE.Shape();
  shideShape.moveTo(-0.03, 0);
  shideShape.lineTo(0.03, 0);
  shideShape.lineTo(0.045, -0.09);
  shideShape.lineTo(0.005, -0.09);
  shideShape.lineTo(0.06, -0.19);
  shideShape.lineTo(0.015, -0.19);
  shideShape.lineTo(0.07, -0.30);
  shideShape.lineTo(-0.01, -0.30);
  shideShape.lineTo(-0.055, -0.19);
  shideShape.lineTo(-0.01, -0.19);
  shideShape.lineTo(-0.045, -0.09);
  shideShape.lineTo(-0.01, -0.09);
  shideShape.closePath();
  const shideGeom = new THREE.ShapeGeometry(shideShape);

  for (let i = 0; i < shideCount; i++) {
    const u = (i + 1) / (shideCount + 1);
    const pt = curve.getPoint(u);
    const pivot = new THREE.Group();
    pivot.position.set(pt.x, pt.y - thickness * 0.45, pt.z + 0.015);
    const shide = new THREE.Mesh(shideGeom, paperMat);
    pivot.add(shide);
    group.add(pivot);
    if (swayItems) {
      swayItems.push({ obj: pivot, kind: 'shide', phase: i * 1.37, amp: 0.16 });
    }
  }
  return group;
}

/**
 * Distinct, Close-Up-Recognizable Cut-Flower Bouquet Builder for the 7 Required Species:
 * 'rose', 'ranunculus', 'anemone', 'dahlia', 'cosmos', 'chrysanthemum', 'lavender'
 */
export function createFlowerBouquet(species, count = 7, seed = 101) {
  const rng = seededRng(seed);
  const group = new THREE.Group();
  const stemMat = createCelMaterial({ color: 0x4f7a3c, windSway: 0.45 });
  const leafMat = createCelMaterial({ color: 0x5d8d44, translucency: 0.35, side: THREE.DoubleSide, windSway: 0.5 });

  const paletteMap = {
    rose: [0xd43737, 0xe85a4f, 0xc22538],
    ranunculus: [0xf27d32, 0xf7a24b, 0xe95f2b],
    anemone: [0x6756b8, 0x8772d8, 0xd8527b],
    dahlia: [0xc93556, 0xe06438, 0x9b346e],
    cosmos: [0xe66b8b, 0xf4a4b8, 0xfaeef2],
    chrysanthemum: [0xf2bc33, 0xf5efe2, 0x8d5bc2],
    lavender: [0x7458b8, 0x8c70d1, 0x5e44a0]
  };
  const colors = paletteMap[species] || paletteMap.rose;
  const petalMats = colors.map((col) =>
    createCelMaterial({ color: col, translucency: 0.52, side: THREE.DoubleSide, windSway: 0.55 })
  );
  const darkCenterMat = createCelMaterial({ color: 0x241d34 });
  const goldCenterMat = createCelMaterial({ color: 0xf2be36 });

  for (let i = 0; i < count; i++) {
    const angle = (i / Math.max(count, 1)) * Math.PI * 2 + rng() * 0.5;
    const spread = i === 0 ? 0.01 : 0.045 + rng() * 0.075;
    const stemH = 0.24 + rng() * 0.14;

    const stemGroup = new THREE.Group();
    const tx = Math.cos(angle) * spread;
    const tz = Math.sin(angle) * spread;
    stemGroup.rotation.z = -tx * 1.65;
    stemGroup.rotation.x = tz * 1.65;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, stemH, 5), stemMat);
    stem.position.y = stemH * 0.5;
    stemGroup.add(stem);

    // Small stem leaf
    const lf = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.09), leafMat);
    lf.position.set(0.02, stemH * 0.55, 0);
    lf.rotation.set(0.4, angle, -0.6);
    stemGroup.add(lf);

    const head = new THREE.Group();
    head.position.y = stemH;
    const pMat = petalMats[i % petalMats.length];

    if (species === 'rose') {
      // Layered spiral rose petals
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.045, 7), pMat);
      core.rotation.x = Math.PI;
      head.add(core);
      for (let p = 0; p < 8; p++) {
        const pa = p * 2.399;
        const r = 0.016 + p * 0.0045;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6, 0, Math.PI), pMat);
        pet.position.set(Math.cos(pa) * r, 0.004 * p, Math.sin(pa) * r);
        pet.lookAt(0, 0.03, 0);
        head.add(pet);
      }
    } else if (species === 'ranunculus') {
      // Plump globular multi-cupped ranunculus
      const cup1 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), pMat);
      cup1.scale.y = 0.78;
      head.add(cup1);
      for (let r = 0; r < 2; r++) {
        const n = 6 + r * 3;
        for (let k = 0; k < n; k++) {
          const ka = (k / n) * Math.PI * 2 + r * 0.4;
          const shell = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 5, 0, Math.PI * 0.9), pMat);
          shell.position.set(Math.cos(ka) * (0.02 + r * 0.014), 0.006, Math.sin(ka) * (0.02 + r * 0.014));
          shell.rotation.y = -ka;
          head.add(shell);
        }
      }
    } else if (species === 'anemone') {
      // Open bowl of 6 rounded petals + signature dark indigo-black button center
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.CircleGeometry(0.036, 8), pMat);
        pet.position.set(Math.cos(ka) * 0.034, 0.008, Math.sin(ka) * 0.034);
        pet.rotation.x = -Math.PI * 0.42;
        pet.rotation.z = -ka;
        head.add(pet);
      }
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), darkCenterMat);
      btn.scale.y = 0.65;
      btn.position.y = 0.012;
      head.add(btn);
    } else if (species === 'dahlia') {
      // Dense radial pointed pom-pom petals
      for (let ring = 0; ring < 3; ring++) {
        const n = 8 + ring * 4;
        const rad = 0.02 + ring * 0.018;
        for (let k = 0; k < n; k++) {
          const ka = (k / n) * Math.PI * 2 + ring * 0.25;
          const conePet = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.045, 5), pMat);
          conePet.position.set(Math.cos(ka) * rad, 0.02 - ring * 0.005, Math.sin(ka) * rad);
          conePet.rotation.z = -Math.cos(ka) * (0.7 + ring * 0.25);
          conePet.rotation.x = Math.sin(ka) * (0.7 + ring * 0.25);
          head.add(conePet);
        }
      }
    } else if (species === 'cosmos') {
      // Delicate 8-petal flat daisy + bright golden center
      for (let k = 0; k < 8; k++) {
        const ka = (k / 8) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.058), pMat);
        pet.position.set(Math.cos(ka) * 0.036, 0.004, Math.sin(ka) * 0.036);
        pet.rotation.y = -ka + Math.PI * 0.5;
        pet.rotation.x = -Math.PI * 0.46;
        head.add(pet);
      }
      const ctr = new THREE.Mesh(new THREE.SphereGeometry(0.016, 7, 6), goldCenterMat);
      ctr.scale.y = 0.6;
      ctr.position.y = 0.008;
      head.add(ctr);
    } else if (species === 'chrysanthemum') {
      // Lush multi-tier upward-curving chrysanthemum head
      for (let ring = 0; ring < 3; ring++) {
        const n = 9 + ring * 4;
        const rad = 0.016 + ring * 0.017;
        for (let k = 0; k < n; k++) {
          const ka = (k / n) * Math.PI * 2 + ring * 0.2;
          const pet = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.038, 0.006), pMat);
          pet.position.set(Math.cos(ka) * rad, 0.018 - ring * 0.004, Math.sin(ka) * rad);
          pet.rotation.y = -ka;
          pet.rotation.z = -(0.45 + ring * 0.32);
          head.add(pet);
        }
      }
    } else if (species === 'lavender') {
      // Tall purple flower spike clusters
      for (let s = 0; s < 7; s++) {
        const bud = new THREE.Mesh(new THREE.DodecahedronGeometry(0.014 + (6 - s) * 0.0012, 0), pMat);
        const ba = s * 1.7;
        bud.position.set(Math.cos(ba) * 0.007, s * 0.018, Math.sin(ba) * 0.007);
        head.add(bud);
      }
    }

    stemGroup.add(head);
    group.add(stemGroup);
  }
  return group;
}
