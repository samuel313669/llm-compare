import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm3D, ridge3D, smoothstep } from './prng.js';

/**
 * Safely merges an array of BufferGeometries by normalizing index/normal/uv attributes
 * so Three.js mergeGeometries never fails due to attribute mismatch.
 */
export function mergeSafeGeometries(geometries) {
  if (!geometries || geometries.length === 0) return null;
  const normalized = [];
  for (const raw of geometries) {
    if (!raw) continue;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes not shared across all geometries (e.g. color) unless all have them
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    normalized.push(g);
  }
  if (normalized.length === 0) return null;
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  return merged;
}

/**
 * Builds a sculpted inverted conical floating-island rock geometry with:
 * - horizontal geological strata ledges
 * - vertical crags & weathered rock facets
 * - vertex colors blending lush mossy upper rim -> grey-brown stratified stone -> dark crevices
 */
export function buildInvertedRockGeometry({
  topRadius = 58,
  depth = 57,
  radialSegments = 72,
  heightSegments = 30,
  seedOffset = 0,
  flatTopRim = true,
  waterfallAngles = [],
}) {
  const geo = new THREE.CylinderGeometry(topRadius, 1.4, depth, radialSegments, heightSegments, false);
  // Shift top to y = 0, bottom tip to y = -depth
  geo.translate(0, -depth * 0.5, 0);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTopMoss = new THREE.Color(0x5d7c46);
  const cUpperRock = new THREE.Color(0x8e8174);
  const cMidRock = new THREE.Color(0x74685f);
  const cDarkRock = new THREE.Color(0x4b4340);
  const cWetRock = new THREE.Color(0x3f4348);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    // t = 0 at top (y=0), t = 1 at bottom tip (y=-depth)
    const t = Math.max(0, Math.min(1, -y / depth));

    // Keep top cap relatively flat for city foundation
    if (y > -0.25 && flatTopRim) {
      const radialFrac = r / topRadius;
      const gentleRoll = fbm3D(x * 0.04 + seedOffset, 0.5, z * 0.04, 3) * 0.35;
      y = gentleRoll * (1.0 - smoothstep(0.85, 1.0, radialFrac));
      pos.setXYZ(i, x, y, z);
      cTopMoss.toArray(colors, i * 3);
      continue;
    }

    // Tapered organic inverted cone profile with slight overhanging upper cliff shoulder
    const shoulderProfile = t < 0.18
      ? 1.0 - Math.pow(Math.max(0, t / 0.18), 2.0) * 0.05
      : Math.pow(Math.max(0, 1.0 - (t - 0.18) / 0.82), 0.78) * 0.95;

    const nx = Math.cos(angle);
    const nz = Math.sin(angle);

    // Multi-scale strata + rocky crags
    const nLarge = fbm3D(nx * 2.1 + seedOffset, t * 3.4, nz * 2.1 + seedOffset, 4);
    const nCrag = ridge3D(nx * 4.5 + seedOffset * 1.7, t * 5.2, nz * 4.5, 3);
    const strata = Math.sin(t * 28.0 + nLarge * 2.5) * 0.045 * (1.0 - t * 0.5);

    const radialAmp = topRadius * (0.14 * (1.0 - t * 0.35));
    const disp = (nLarge * 0.65 + (nCrag - 0.5) * 0.55) * radialAmp + strata * topRadius;

    // Preserve clean upper rim right beneath the city wall
    const rimMask = smoothstep(0.0, 0.07, t);
    const targetR = Math.max(0.6, topRadius * shoulderProfile + disp * rimMask);

    x = nx * targetR;
    z = nz * targetR;
    // Slight vertical crag variation near bottom tip
    y += (nCrag - 0.5) * depth * 0.035 * rimMask;

    pos.setXYZ(i, x, y, z);

    // Vertex coloring: moss on upper cliff ledges -> stratified grey-brown -> dark lower crevices
    tmpColor.copy(cUpperRock).lerp(cMidRock, smoothstep(0.12, 0.55, t));
    tmpColor.lerp(cDarkRock, smoothstep(0.45, 0.98, t) * 0.68);

    const mossFactor = (1.0 - smoothstep(0.05, 0.34, t)) * smoothstep(-0.15, 0.4, nLarge);
    tmpColor.lerp(cTopMoss, mossFactor * 0.72);

    // Strata shading contrast
    const ledgeDark = smoothstep(0.3, 0.8, Math.sin(t * 28.0 + nLarge * 2.5) * 0.5 + 0.5);
    tmpColor.multiplyScalar(0.84 + ledgeDark * 0.24);

    // Darken wet rock behind cliff waterfalls
    for (const wfAngle of waterfallAngles) {
      let diff = Math.abs(Math.atan2(Math.sin(angle - wfAngle), Math.cos(angle - wfAngle)));
      if (diff < 0.14) {
        tmpColor.lerp(cWetRock, (1.0 - diff / 0.14) * 0.65);
      }
    }

    tmpColor.toArray(colors, i * 3);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a Byzantine-Gothic ribbed dome with windowed drum, golden ribs, and lantern cupola.
 */
export function buildRibbedDome({
  radius = 6,
  domeHeight = 7.2,
  drumHeight = 4.2,
  ribCount = 12,
  hasLantern = true,
  materials,
}) {
  const group = new THREE.Group();

  // Drum base cornice + cylindrical drum
  const baseCornice = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.07, radius * 1.09, 0.65, 24),
    materials.whiteStone
  );
  baseCornice.position.y = 0.32;
  baseCornice.castShadow = true;
  baseCornice.receiveShadow = true;
  group.add(baseCornice);

  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.01, radius * 1.03, drumHeight, 24),
    materials.whiteStone
  );
  drum.position.y = drumHeight * 0.5 + 0.5;
  drum.castShadow = true;
  drum.receiveShadow = true;
  group.add(drum);

  const topCornice = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.08, radius * 1.04, 0.75, 24),
    materials.creamStone
  );
  topCornice.position.y = drumHeight + 0.8;
  topCornice.castShadow = true;
  topCornice.receiveShadow = true;
  group.add(topCornice);

  // Drum arched clerestory windows + pilasters
  const winCount = Math.max(8, ribCount);
  const pilGeo = new THREE.BoxGeometry(0.36, drumHeight * 0.92, 0.38);
  const winGeo = new THREE.BoxGeometry(radius * 0.22, drumHeight * 0.54, 0.22);
  for (let i = 0; i < winCount; i++) {
    const a = (i / winCount) * Math.PI * 2;
    const pil = new THREE.Mesh(pilGeo, materials.creamStone);
    pil.position.set(Math.cos(a) * (radius * 1.02), drumHeight * 0.52 + 0.45, Math.sin(a) * (radius * 1.02));
    pil.rotation.y = -a;
    group.add(pil);

    const wa = a + Math.PI / winCount;
    const win = new THREE.Mesh(winGeo, materials.windowWarm);
    win.position.set(Math.cos(wa) * (radius * 1.0), drumHeight * 0.54 + 0.45, Math.sin(wa) * (radius * 1.0));
    win.rotation.y = -wa;
    group.add(win);
  }

  // Pointed Byzantine dome shell via LatheGeometry
  const domePts = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = t * Math.PI * 0.5;
    const r = Math.cos(theta) * radius * (1.0 + 0.06 * Math.sin(theta * Math.PI));
    const y = Math.pow(Math.sin(theta), 0.85) * domeHeight;
    domePts.push(new THREE.Vector2(Math.max(0.05, r), y));
  }
  const domeGeo = new THREE.LatheGeometry(domePts, Math.max(24, ribCount * 2));
  const domeMesh = new THREE.Mesh(domeGeo, materials.copperRoof);
  domeMesh.position.y = drumHeight + 1.05;
  domeMesh.castShadow = true;
  domeMesh.receiveShadow = true;
  group.add(domeMesh);

  // Raised golden metallic ribs curving along the dome
  const ribCurvePts = domePts.map((p) => new THREE.Vector3(p.x + 0.14, p.y, 0));
  const ribCurve = new THREE.CatmullRomCurve3(ribCurvePts);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 14, Math.max(0.11, radius * 0.022), 6, false);
  for (let i = 0; i < ribCount; i++) {
    const rib = new THREE.Mesh(ribGeo, materials.gold);
    rib.position.y = drumHeight + 1.05;
    rib.rotation.y = (i / ribCount) * Math.PI * 2;
    group.add(rib);
  }

  // Gold equatorial collar ring
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.03, Math.max(0.14, radius * 0.024), 8, 32),
    materials.gold
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = drumHeight + 1.12;
  group.add(collar);

  if (hasLantern) {
    const lanternBaseY = drumHeight + 1.0 + domeHeight;
    const lr = radius * 0.24;
    const lh = radius * 0.42;
    const lDrum = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr * 1.06, lh, 10), materials.whiteStone);
    lDrum.position.y = lanternBaseY + lh * 0.45;
    group.add(lDrum);

    const lGlow = new THREE.Mesh(new THREE.CylinderGeometry(lr * 0.82, lr * 0.82, lh * 0.6, 10), materials.windowWarm);
    lGlow.position.y = lanternBaseY + lh * 0.45;
    group.add(lGlow);

    const lCap = new THREE.Mesh(new THREE.ConeGeometry(lr * 1.18, lh * 0.9, 10), materials.copperRoof);
    lCap.position.y = lanternBaseY + lh * 1.25;
    group.add(lCap);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(lr * 0.2, lh * 0.8, 6), materials.gold);
    finial.position.y = lanternBaseY + lh * 2.05;
    group.add(finial);
  }

  return group;
}

/**
 * Builds a Gothic pointed archway frame with depth (extruded pointed arch profile).
 */
export function buildPointedArchMesh({ width = 4, height = 6, thickness = 0.8, depth = 1.2, material }) {
  const halfW = width * 0.5;
  const springY = height * 0.58;
  const outerShape = new THREE.Shape();
  outerShape.moveTo(-halfW - thickness, 0);
  outerShape.lineTo(-halfW - thickness, springY);
  outerShape.quadraticCurveTo(-halfW - thickness, height + thickness * 0.85, 0, height + thickness * 1.15);
  outerShape.quadraticCurveTo(halfW + thickness, height + thickness * 0.85, halfW + thickness, springY);
  outerShape.lineTo(halfW + thickness, 0);
  outerShape.lineTo(halfW, 0);
  outerShape.lineTo(halfW, springY);
  outerShape.quadraticCurveTo(halfW, height * 0.92, 0, height);
  outerShape.quadraticCurveTo(-halfW, height * 0.92, -halfW, springY);
  outerShape.lineTo(-halfW, 0);
  outerShape.closePath();

  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds an ornate street/bridge lamp post with glowing lantern glass and golden finial.
 */
export function buildLampPost(materials, height = 3.2) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.45, 8), materials.darkIron);
  base.position.y = 0.22;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, height - 0.8, 8), materials.darkIron);
  pole.position.y = 0.45 + (height - 0.8) * 0.5;
  g.add(pole);

  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), materials.lampGlow);
  lantern.scale.set(0.9, 1.35, 0.9);
  lantern.position.y = height - 0.22;
  g.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.34, 6), materials.gold);
  cap.position.y = height + 0.16;
  g.add(cap);

  return g;
}

/**
 * Builds a fluttering pennant flag on a brass-tipped mast.
 */
export function buildFlag(materials, { poleHeight = 4.2, flagLength = 2.6, flagHeight = 0.95, flagMat } = {}) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, poleHeight, 6), materials.bronze);
  pole.position.y = poleHeight * 0.5;
  g.add(pole);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), materials.gold);
  finial.position.y = poleHeight + 0.1;
  g.add(finial);

  // Subdivided pennant mesh so the vertex wind wave ripples smoothly
  const flagGeo = new THREE.PlaneGeometry(flagLength, flagHeight, 10, 2);
  // Taper right end into a swallowtail/pennant silhouette
  const p = flagGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) / flagLength) + 0.5; // 0 at pole, 1 at tip
    p.setY(i, p.getY(i) * (1.0 - u * 0.45));
  }
  flagGeo.translate(flagLength * 0.5, poleHeight - flagHeight * 0.55, 0);
  flagGeo.computeVertexNormals();

  const cloth = new THREE.Mesh(flagGeo, flagMat || materials.flagTeal);
  g.add(cloth);
  return g;
}

/**
 * Builds a classical/celestial sculpted stone statue with selectable pose variant (0..5).
 */
export function buildStatue(materials, { scale = 1.0, variant = 0, weathered = false } = {}) {
  const mat = weathered ? materials.weatheredStatue : materials.whiteStone;
  const g = new THREE.Group();

  // Flowing robe lower body
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.64, 1.85, 10), mat);
  skirt.position.y = 0.92;
  skirt.castShadow = true;
  g.add(skirt);

  // Torso & draped cloak shoulders
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 1.05, 10), mat);
  torso.position.y = 2.25;
  torso.castShadow = true;
  g.add(torso);

  const cloak = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.36), mat);
  cloak.position.set(0, 2.05, -0.22);
  g.add(cloak);

  // Head & halo/hood
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mat);
  head.position.y = 3.05;
  head.castShadow = true;
  g.add(head);

  const v = variant % 6;
  if (v === 0) {
    // Staff Guardian (both hands clasping long staff in front)
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 4.4, 8), weathered ? mat : materials.gold);
    staff.position.set(0, 2.2, 0.45);
    g.add(staff);
    const staffOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), weathered ? mat : materials.gold);
    staffOrb.position.set(0, 4.45, 0.45);
    g.add(staffOrb);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.9, 6), mat);
    lArm.position.set(-0.34, 2.35, 0.25);
    lArm.rotation.set(0.55, 0, -0.45);
    g.add(lArm);
    const rArm = lArm.clone();
    rArm.position.x = 0.34;
    rArm.rotation.z = 0.45;
    g.add(rArm);
  } else if (v === 1) {
    // Winged Herald with raised arm
    const wingGeo = new THREE.BoxGeometry(0.14, 1.6, 0.7);
    const lWing = new THREE.Mesh(wingGeo, mat);
    lWing.position.set(-0.55, 2.6, -0.35);
    lWing.rotation.set(-0.3, -0.35, 0.45);
    g.add(lWing);
    const rWing = lWing.clone();
    rWing.position.x = 0.55;
    rWing.rotation.set(-0.3, 0.35, -0.45);
    g.add(rWing);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 6), mat);
    arm.position.set(0.48, 2.85, 0.15);
    arm.rotation.z = -0.35;
    g.add(arm);
  } else if (v === 2) {
    // Shield Sentinel
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.44, 0.16, 6), mat);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.48, 1.75, 0.38);
    g.add(shield);
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.1, 6), materials.bronze);
    spear.position.set(0.55, 2.05, 0.25);
    g.add(spear);
  } else if (v === 3) {
    // Astronomer holding celestial sphere aloft
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6), mat);
    armL.position.set(-0.35, 2.85, 0.22);
    armL.rotation.set(0.4, 0, -0.35);
    g.add(armL);
    const armR = armL.clone();
    armR.position.x = 0.35;
    armR.rotation.z = 0.35;
    g.add(armR);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), materials.gold);
    sphere.position.set(0, 3.45, 0.42);
    g.add(sphere);
  } else if (v === 4) {
    // Sword Keeper (greatsword planted vertically before chest)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 0.06), mat);
    blade.position.set(0, 1.4, 0.44);
    g.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.14), materials.gold);
    guard.position.set(0, 2.55, 0.44);
    g.add(guard);
  } else {
    // Scholar holding open scroll & laurel crown
    const scroll = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.48, 0.12), materials.creamStone);
    scroll.position.set(0, 2.25, 0.46);
    scroll.rotation.x = -0.45;
    g.add(scroll);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 6, 16), materials.gold);
    halo.position.set(0, 3.12, -0.15);
    g.add(halo);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Slender Mediterranean cypress tree (returns group with swayable crown).
 */
export function buildCypressTree(materials, height = 5.5, rng = Math.random) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, height * 0.25, 6), materials.darkWood);
  trunk.position.y = height * 0.12;
  g.add(trunk);

  const crown = new THREE.Group();
  crown.position.y = height * 0.2;
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const rad = (0.78 - t * 0.42) * (height / 5.5);
    const th = height * (0.34 - t * 0.04);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, th, 7), materials.cypressLeaf);
    cone.position.y = t * height * 0.58 + th * 0.4;
    cone.rotation.y = rng() * Math.PI;
    cone.castShadow = true;
    crown.add(cone);
  }
  g.add(crown);
  g.userData.swayCrown = crown;
  return g;
}

/**
 * Full silvery-green Mediterranean olive tree.
 */
export function buildOliveTree(materials, scale = 1.0, rng = Math.random) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.34 * scale, 1.9 * scale, 7), materials.darkWood);
  trunk.position.y = 0.95 * scale;
  trunk.rotation.z = (rng() - 0.5) * 0.16;
  trunk.castShadow = true;
  g.add(trunk);

  const crown = new THREE.Group();
  crown.position.y = 1.8 * scale;
  const puffs = [
    [0, 0.6, 0, 1.25],
    [0.85, 0.25, 0.45, 0.92],
    [-0.8, 0.3, 0.5, 0.96],
    [0.35, 0.35, -0.82, 0.88],
    [-0.55, 0.2, -0.68, 0.86],
  ];
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), materials.oliveLeaf);
    m.position.set(x * scale, y * scale, z * scale);
    m.scale.set(1.12, 0.78, 1.08);
    m.castShadow = true;
    crown.add(m);
  }
  g.add(crown);
  g.userData.swayCrown = crown;
  return g;
}

/**
 * Builds a domed white-stone Gate Pavilion where the Outer Ring Road enters/exits a satellite island.
 */
export function buildGatePavilion(materials, width = 4.6, height = 5.4) {
  const g = new THREE.Group();
  const pierGeo = new THREE.BoxGeometry(0.9, height * 0.72, 1.1);
  for (const s of [-1, 1]) {
    const pier = new THREE.Mesh(pierGeo, materials.whiteStone);
    pier.position.set(s * (width * 0.5), height * 0.36, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    g.add(pier);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 1.35), materials.creamStone);
    cap.position.set(s * (width * 0.5), height * 0.73, 0);
    g.add(cap);
  }

  // Arch lintel spanning over the roadway
  const arch = buildPointedArchMesh({
    width: width - 0.9,
    height: height * 0.46,
    thickness: 0.55,
    depth: 1.15,
    material: materials.whiteStone,
  });
  arch.position.y = height * 0.46;
  g.add(arch);

  const entab = new THREE.Mesh(new THREE.BoxGeometry(width + 1.4, 0.45, 1.55), materials.creamStone);
  entab.position.y = height * 0.98;
  g.add(entab);

  // Small verdigris dome cupola on top
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(width * 0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    materials.copperRoof
  );
  dome.position.y = height * 1.0;
  dome.castShadow = true;
  g.add(dome);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 6), materials.gold);
  finial.position.y = height * 1.0 + width * 0.36 + 0.4;
  g.add(finial);

  return g;
}

/**
 * Builds interlocking chain links along a 3D curve (alternating 90° rotated oval torus links).
 * Used for both giant cliff anchor chains and the golden gyroscopic rings around the Crystal Orb.
 */
export function buildChainAlongCurve({
  curve,
  linkCount = 24,
  linkRadius = 0.65,
  tubeRadius = 0.18,
  material,
  closed = false,
}) {
  const linkGeo = new THREE.TorusGeometry(linkRadius, tubeRadius, 8, 16);
  linkGeo.scale(0.68, 1.25, 1.0); // oval chain link

  const mesh = new THREE.InstancedMesh(linkGeo, material, linkCount);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const tan = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const qAlign = new THREE.Quaternion();
  const qTwist = new THREE.Quaternion();

  for (let i = 0; i < linkCount; i++) {
    const t = closed ? i / linkCount : i / Math.max(1, linkCount - 1);
    curve.getPointAt(t, pos);
    curve.getTangentAt(t, tan).normalize();

    qAlign.setFromUnitVectors(up, tan);
    qTwist.setFromAxisAngle(up, (i % 2) * (Math.PI * 0.5));
    dummy.position.copy(pos);
    dummy.quaternion.copy(qAlign).multiply(qTwist);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/**
 * Builds a faceted hexagonal glowing crystal cluster radiating from its base.
 */
export function buildCrystalCluster(materials, { count = 9, maxLen = 11, radius = 1.2, seed = 77 } = {}) {
  const group = new THREE.Group();
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const isMain = i === 0;
    const len = isMain ? maxLen : maxLen * (0.35 + rnd() * 0.52);
    const rad = isMain ? radius : radius * (0.38 + rnd() * 0.48);

    const shard = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.72, rad, len * 0.74, 6), materials.crystal);
    shaft.position.y = len * 0.37;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.72, len * 0.28, 6), materials.crystal);
    tip.position.y = len * 0.74 + len * 0.14;
    shard.add(shaft, tip);

    if (!isMain) {
      const a = (i / (count - 1)) * Math.PI * 2 + rnd() * 0.4;
      const tilt = 0.22 + rnd() * 0.58;
      shard.rotation.order = 'YXZ';
      shard.rotation.y = a;
      shard.rotation.x = tilt;
      shard.position.set(Math.cos(a) * radius * 0.7, -len * 0.08, Math.sin(a) * radius * 0.7);
    }
    group.add(shard);
  }
  return group;
}

/**
 * Traverses `rootGroup`, merges all static standard meshes that share the same
 * (material, castShadow, receiveShadow) into batched mega-meshes while preserving
 * all dynamic/animated subtrees, InstancedMeshes, Lights, Lines, Sprites,
 * vertex-colored rocks, and animated flag/shader materials untouched.
 */
export function mergeStaticSubtree(rootGroup, dynamicSet = new Set(), skipMaterials = new Set()) {
  rootGroup.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const buckets = new Map();
  const toRemove = [];

  function walk(node, isDynamicAncestor) {
    const isDyn = isDynamicAncestor || dynamicSet.has(node) || node.userData?.dynamic === true;
    if (isDyn) return;

    if (
      node.isMesh &&
      !node.isInstancedMesh &&
      !node.isSkinnedMesh &&
      node.geometry &&
      node.material &&
      !Array.isArray(node.material) &&
      !node.material.isShaderMaterial &&
      !node.material.vertexColors &&
      !skipMaterials.has(node.material)
    ) {
      const key = `${node.material.uuid}|${node.castShadow ? 1 : 0}|${node.receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          material: node.material,
          castShadow: node.castShadow,
          receiveShadow: node.receiveShadow,
          geometries: [],
        };
        buckets.set(key, bucket);
      }
      const g = node.geometry.clone();
      const relMat = new THREE.Matrix4().multiplyMatrices(rootInv, node.matrixWorld);
      g.applyMatrix4(relMat);
      bucket.geometries.push(g);
      toRemove.push(node);
      return;
    }

    // Iterate over a snapshot because children remain intact until after walk
    for (let i = 0; i < node.children.length; i++) {
      walk(node.children[i], false);
    }
  }

  walk(rootGroup, false);

  for (const mesh of toRemove) {
    if (mesh.parent) mesh.parent.remove(mesh);
  }

  const batchGroup = new THREE.Group();
  batchGroup.name = 'staticBatches';
  for (const b of buckets.values()) {
    const merged = mergeSafeGeometries(b.geometries);
    for (const g of b.geometries) g.dispose();
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.material);
    m.castShadow = b.castShadow;
    m.receiveShadow = b.receiveShadow;
    batchGroup.add(m);
  }
  rootGroup.add(batchGroup);
  return { mergedSourceCount: toRemove.length, batchCount: batchGroup.children.length };
}

