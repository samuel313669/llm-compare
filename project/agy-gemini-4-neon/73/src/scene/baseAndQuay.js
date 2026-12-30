import * as THREE from 'three';
import {
  DIORAMA,
  PALETTE,
  createRng,
  evalLocalWind,
  evalLighthouseFlash,
} from '../config.js';
import {
  createAnimeMaterial,
  addEdgeOutline,
  addHullOutline,
  createAnimeGlassMaterial,
} from '../materials/animeMaterial.js';

/**
 * Helper to create a Box mesh positioned by exact min/max world bounds.
 */
function makeBoundsBox(x0, x1, y0, y1, z0, z1, material, { castShadow = true, receiveShadow = true, edges = true, edgeOpacity = 0.55 } = {}) {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  const geom = new THREE.BoxGeometry(w, h, d);
  // Scale UVs proportionally to world meters so textures keep consistent density
  const uv = geom.attributes.uv;
  const norm = geom.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (ny > 0.5) {
      uv.setXY(i, u * (w / 4.5), v * (d / 4.5));
    } else if (nx > 0.5) {
      uv.setXY(i, u * (d / 4.0), v);
    } else {
      uv.setXY(i, u * (w / 4.0), v);
    }
  }
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (edges) addEdgeOutline(mesh, 35, PALETTE.inkOutline, edgeOpacity);
  return mesh;
}

/**
 * Builds a realistic 4-legged Japanese concrete tetrapod (消波块 / テトラポッド).
 */
function createTetrapod(material, scale = 0.72) {
  const group = new THREE.Group();
  // Tetrahedral unit vectors pointing to 4 vertices of a regular tetrahedron
  const dirs = [
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0.9428, -0.3333, 0),
    new THREE.Vector3(-0.4714, -0.3333, 0.8165),
    new THREE.Vector3(-0.4714, -0.3333, -0.8165),
  ];
  const legGeom = new THREE.CylinderGeometry(0.19 * scale, 0.31 * scale, 0.92 * scale, 9);
  const capGeom = new THREE.SphereGeometry(0.19 * scale, 8, 6);
  const coreGeom = new THREE.IcosahedronGeometry(0.34 * scale, 1);

  const core = new THREE.Mesh(coreGeom, material);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  const up = new THREE.Vector3(0, 1, 0);
  for (const d of dirs) {
    const leg = new THREE.Mesh(legGeom, material);
    leg.quaternion.setFromUnitVectors(up, d.clone().normalize());
    leg.position.copy(d).multiplyScalar(0.45 * scale);
    leg.castShadow = true;
    leg.receiveShadow = true;
    addHullOutline(leg, 0.014);
    group.add(leg);

    const cap = new THREE.Mesh(capGeom, material);
    cap.position.copy(d).multiplyScalar(0.88 * scale);
    cap.castShadow = true;
    group.add(cap);
  }
  return group;
}

/**
 * Builds a miniature rusted iron ladder mounted vertically along a seawall face.
 */
function createIronLadder(height, ironMat) {
  const g = new THREE.Group();
  const railGeom = new THREE.CylinderGeometry(0.024, 0.024, height, 6);
  const rungGeom = new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6);
  rungGeom.rotateZ(Math.PI / 2);

  for (const sx of [-0.21, 0.21]) {
    const rail = new THREE.Mesh(railGeom, ironMat);
    rail.position.set(sx, 0, 0);
    rail.castShadow = true;
    g.add(rail);
    // Curved grab-handle arching above the quay coping
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.024, 6, 10, Math.PI), ironMat);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(sx, height * 0.5, -0.12);
    g.add(arch);
  }
  const rungs = Math.floor(height / 0.34);
  for (let i = 0; i < rungs; i++) {
    const rung = new THREE.Mesh(rungGeom, ironMat);
    rung.position.set(0, -height * 0.44 + i * 0.34, 0);
    g.add(rung);
  }
  return g;
}

/**
 * Builds the half-beached overturned wooden skiff (倒扣着的小木舢板) on the slipway,
 * tilted slightly on a wooden block so the harbor cat shelters visibly underneath!
 */
function createOverturnedSkiff(textures) {
  const group = new THREE.Group();

  const woodMat = createAnimeMaterial({
    color: 0xd3a87e,
    map: textures.woodPlank,
    wetness: 0.42,
    rimStrength: 0.25,
    side: THREE.DoubleSide,
  });
  const darkWoodMat = createAnimeMaterial({
    color: 0x735238,
    wetness: 0.28,
    side: THREE.DoubleSide,
  });
  const fadedPaintMat = createAnimeMaterial({
    color: 0x89aeb5,
    wetness: 0.46,
    rimStrength: 0.22,
  });

  // Sculpted inverted boat hull (keel facing up, open dry cavity facing down!)
  const length = 2.65;
  const maxBeam = 0.96;
  const depth = 0.48;
  const segL = 14;
  const segW = 8;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segL; i++) {
    const u = i / segL; // 0 = stern, 1 = bow
    const z = (u - 0.5) * length;
    // Narrower at bow (u=1), fuller at mid/stern (u=0.25)
    const beamFactor = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.9 + (1 - u) * 0.22;
    const halfB = Math.min(1, beamFactor) * (maxBeam * 0.5);
    const sheerDrop = Math.pow(Math.abs(u - 0.45), 2.0) * 0.14;

    for (let j = 0; j <= segW; j++) {
      const v = j / segW; // 0 = left gunwale, 0.5 = keel top, 1 = right gunwale
      const angle = (v - 0.5) * Math.PI;
      const x = Math.sin(angle) * halfB;
      // Inverted arch: gunwales at y=0, keel dome at y=+depth
      const y = Math.cos(angle) * depth + sheerDrop * (1 - Math.cos(angle));
      positions.push(x, y, z);
      uvs.push(u * 2.0, v * 1.5);
    }
  }

  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = a + (segW + 1);
      const c = b + 1;
      const d = a + 1;
      indices.push(a, c, b, a, d, c);
    }
  }

  const hullGeom = new THREE.BufferGeometry();
  hullGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hullGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hullGeom.setIndex(indices);
  hullGeom.computeVertexNormals();

  // Outer weathered timber hull
  const hullOuter = new THREE.Mesh(hullGeom, woodMat);
  hullOuter.castShadow = true;
  hullOuter.receiveShadow = true;
  addHullOutline(hullOuter, 0.015);
  group.add(hullOuter);

  // Inner dark shadow shell so underside feels sheltered and solid
  const hullInner = new THREE.Mesh(hullGeom, darkWoodMat);
  hullInner.scale.set(0.95, 0.94, 0.97);
  hullInner.receiveShadow = true;
  group.add(hullInner);

  // Exterior keel ridge timber running along the top
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, length * 0.88), fadedPaintMat);
  keel.position.set(0, depth + 0.02, -0.05);
  keel.castShadow = true;
  addEdgeOutline(keel, 30, PALETTE.inkOutline, 0.55);
  group.add(keel);

  // Transom board at stern (z = -length*0.5)
  const transom = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.05), fadedPaintMat);
  transom.position.set(0, 0.22, -length * 0.48);
  transom.castShadow = true;
  addEdgeOutline(transom, 30);
  group.add(transom);

  // Wooden chock block propping up the harbor-facing side so the cat's cozy dry nook is clearly visible
  const chock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.36), darkWoodMat);
  chock.position.set(0.46, 0.06, 0.25);
  chock.castShadow = true;
  addEdgeOutline(chock, 30);
  group.add(chock);

  return group;
}

/**
 * Builds the miniature red-and-white striped breakwater lighthouse (小型红白相间灯塔)
 * with rotating daytime warm beacon that triggers briefly during cloud darkening.
 */
function createLighthouse() {
  const group = new THREE.Group();

  const whiteMat = createAnimeMaterial({ color: 0xf7fbfc, wetness: 0.34, rimStrength: 0.28 });
  const redMat = createAnimeMaterial({ color: 0xd94d42, wetness: 0.34, rimStrength: 0.28 });
  const darkMetal = createAnimeMaterial({ color: 0x344a56, wetness: 0.3 });
  const glassMat = createAnimeGlassMaterial({ tint: 0xe6f8fa, opacity: 0.28, streakOpacity: 0.32 });

  // Concrete octagonal plinth pedestal
  const basePed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.78, 0.92, 0.55, 8),
    createAnimeMaterial({ color: 0xcbd7da, wetness: 0.32 })
  );
  basePed.position.y = 0.275;
  basePed.castShadow = true;
  basePed.receiveShadow = true;
  addEdgeOutline(basePed, 30);
  group.add(basePed);

  // 5 alternating red & white tapered cylindrical tiers
  const tierHeights = [0.68, 0.65, 0.65, 0.62, 0.55];
  const rBottoms = [0.66, 0.60, 0.54, 0.49, 0.44];
  const rTops = [0.60, 0.54, 0.49, 0.44, 0.40];
  let curY = 0.55;
  for (let i = 0; i < tierHeights.length; i++) {
    const h = tierHeights[i];
    const mat = i % 2 === 0 ? whiteMat : redMat;
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(rTops[i], rBottoms[i], h, 16), mat);
    tier.position.y = curY + h * 0.5;
    tier.castShadow = true;
    tier.receiveShadow = true;
    addHullOutline(tier, 0.015);
    group.add(tier);
    curY += h;
  }

  // Tiny arched metal door at base
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.08), darkMetal);
  door.position.set(-0.62, 0.84, 0);
  door.rotation.y = Math.PI / 2;
  addEdgeOutline(door, 30);
  group.add(door);

  // Gallery deck + circular railing
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.48, 0.14, 16), whiteMat);
  gallery.position.y = curY + 0.07;
  gallery.castShadow = true;
  addHullOutline(gallery, 0.012);
  group.add(gallery);

  const railRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.018, 6, 20), darkMetal);
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = curY + 0.36;
  group.add(railRing);
  const postGeom = new THREE.CylinderGeometry(0.014, 0.014, 0.28, 5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const post = new THREE.Mesh(postGeom, darkMetal);
    post.position.set(Math.cos(a) * 0.54, curY + 0.24, Math.sin(a) * 0.54);
    group.add(post);
  }

  // Lantern room glass cylinder
  const lanternY = curY + 0.42;
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.54, 12, 1, true), glassMat);
  lanternGlass.position.y = lanternY;
  group.add(lanternGlass);

  // Lantern mullions
  const mullionGeom = new THREE.CylinderGeometry(0.012, 0.012, 0.56, 5);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const m = new THREE.Mesh(mullionGeom, darkMetal);
    m.position.set(Math.cos(a) * 0.32, lanternY, Math.sin(a) * 0.32);
    group.add(m);
  }

  // Brass Fresnel lens core (lights up warm gold when cloud dims sky!)
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xffe498 });
  const lensCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), lensMat);
  lensCore.position.y = lanternY;
  group.add(lensCore);

  // Volumetric daytime flash beam + soft glow halo (invisible unless cloud triggers it)
  const beamGroup = new THREE.Group();
  beamGroup.position.y = lanternY;
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uStrength: { value: 0.0 },
      uColor: { value: new THREE.Color(0xffe69c) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vDist = length(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStrength;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vDist;
      void main() {
        float fade = 1.0 - smoothstep(0.2, 5.5, vDist);
        float alpha = fade * fade * uStrength * 0.56;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  // Twin opposing rotating lighthouse beams
  const coneGeom = new THREE.ConeGeometry(0.92, 5.2, 16, 1, true);
  coneGeom.translate(0, -2.6, 0);
  coneGeom.rotateZ(Math.PI / 2);
  const beamA = new THREE.Mesh(coneGeom, beamMat);
  const beamB = new THREE.Mesh(coneGeom, beamMat);
  beamB.rotation.y = Math.PI;
  beamGroup.add(beamA, beamB);

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xfff0b8,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), haloMat);
  beamGroup.add(halo);
  group.add(beamGroup);

  // Red dome roof & finial spire
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), redMat);
  dome.position.y = lanternY + 0.26;
  dome.castShadow = true;
  addHullOutline(dome, 0.012);
  group.add(dome);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.035, 0.44, 6), redMat);
  spire.position.y = lanternY + 0.72;
  group.add(spire);

  return { group, beamGroup, beamMat, haloMat, lensMat };
}

/**
 * Builds one charming miniature Japanese kawara-tiled coastal house (瓦顶民家) for the NW hillside.
 */
function createHillsideHouse(textures, { w = 2.1, h = 1.45, d = 1.75, wallColor = PALETTE.plasterWarm, roofColor = PALETTE.kawaraRoof } = {}) {
  const g = new THREE.Group();
  const wallMat = createAnimeMaterial({ color: wallColor, wetness: 0.14, rimStrength: 0.18 });
  const woodMat = createAnimeMaterial({ color: PALETTE.woodDark, wetness: 0.2 });
  const roofMat = createAnimeMaterial({ color: roofColor, map: textures.kawaraTiles, wetness: 0.42, rimStrength: 0.28 });
  const winMat = createAnimeMaterial({ color: 0xcbe8ee, emissive: 0xfff0c8, emissiveIntensity: 0.16, wetness: 0.5 });

  // Foundation stone base
  const found = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.3, d + 0.08), createAnimeMaterial({ color: 0x9aa8ad }));
  found.position.y = 0.15;
  found.castShadow = true;
  found.receiveShadow = true;
  g.add(found);

  // Main plaster house body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = 0.3 + h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  addEdgeOutline(body, 32, PALETTE.inkSoft, 0.55);
  g.add(body);

  // Lower dark timber wainscot band (classic seaside Japan architecture)
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h * 0.38, d + 0.03), woodMat);
  wainscot.position.y = 0.3 + h * 0.19;
  g.add(wainscot);

  // Gabled kawara tiled roof (two pitched slabs + ridge beam)
  const pitch = 0.46;
  const slopeW = (d * 0.5 + 0.26) / Math.cos(pitch);
  const roofL = w + 0.34;
  const ridgeY = 0.3 + h + Math.tan(pitch) * (d * 0.5 + 0.08);
  const slabGeom = new THREE.BoxGeometry(roofL, 0.09, slopeW);

  const slabF = new THREE.Mesh(slabGeom, roofMat);
  slabF.position.set(0, 0.3 + h + Math.tan(pitch) * (d * 0.25) - 0.02, d * 0.26);
  slabF.rotation.x = pitch;
  slabF.castShadow = true;
  slabF.receiveShadow = true;
  addEdgeOutline(slabF, 30);
  g.add(slabF);

  const slabB = new THREE.Mesh(slabGeom, roofMat);
  slabB.position.set(0, 0.3 + h + Math.tan(pitch) * (d * 0.25) - 0.02, -d * 0.26);
  slabB.rotation.x = -pitch;
  slabB.castShadow = true;
  slabB.receiveShadow = true;
  addEdgeOutline(slabB, 30);
  g.add(slabB);

  // Gable end triangular walls
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-d * 0.5, 0);
  gableShape.lineTo(d * 0.5, 0);
  gableShape.lineTo(0, Math.tan(pitch) * d * 0.5);
  gableShape.closePath();
  const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: w - 0.02, bevelEnabled: false });
  gableGeom.rotateY(Math.PI / 2);
  gableGeom.translate(-(w - 0.02) * 0.5, 0.3 + h, 0);
  const gable = new THREE.Mesh(gableGeom, wallMat);
  g.add(gable);

  // Decorative kawara ridge beam
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofL + 0.08, 0.14, 0.16), createAnimeMaterial({ color: 0x3b5362 }));
  ridge.position.y = ridgeY + 0.02;
  addEdgeOutline(ridge, 30);
  g.add(ridge);

  // Windows facing harbor (+Z and +X)
  for (const wx of [-w * 0.25, w * 0.22]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.05), winMat);
    win.position.set(wx, 0.3 + h * 0.62, d * 0.5 + 0.01);
    addEdgeOutline(win, 30, PALETTE.inkSoft, 0.7);
    g.add(win);
  }
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.54), winMat);
  sideWin.position.set(w * 0.5 + 0.01, 0.3 + h * 0.62, 0);
  addEdgeOutline(sideWin, 30, PALETTE.inkSoft, 0.7);
  g.add(sideWin);

  return g;
}

/**
 * Builds an anime cel-shaded coastal tree (broadleaf puff cluster or coastal pine) rigged to sway in gusts.
 */
function createAnimeTree(rng, { pine = false, scale = 1.0 } = {}) {
  const root = new THREE.Group();
  const trunkMat = createAnimeMaterial({ color: 0x7b5d46, wetness: 0.2 });
  const trunkH = (pine ? 1.15 : 0.85) * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06 * scale, 0.11 * scale, trunkH, 7),
    trunkMat
  );
  trunk.position.y = trunkH * 0.5;
  trunk.castShadow = true;
  root.add(trunk);

  const crown = new THREE.Group();
  crown.position.y = trunkH * 0.88;
  root.add(crown);

  const colors = pine
    ? [0x3d7d64, 0x4f9171, 0x62a47c]
    : [PALETTE.foliageDeep, PALETTE.foliageMid, PALETTE.foliageLight, 0x89c78b];

  const puffCount = pine ? 4 : 5;
  for (let i = 0; i < puffCount; i++) {
    const col = colors[i % colors.length];
    const mat = createAnimeMaterial({ color: col, wetness: 0.24, rimStrength: 0.34, shadowLift: 0.34 });
    const r = (pine ? 0.52 - i * 0.08 : 0.44 + rng() * 0.22) * scale;
    const geom = pine
      ? new THREE.ConeGeometry(r * 1.18, r * 1.15, 9)
      : new THREE.IcosahedronGeometry(r, 1);
    const puff = new THREE.Mesh(geom, mat);
    if (pine) {
      puff.position.set((rng() - 0.5) * 0.16 * scale, i * 0.32 * scale, (rng() - 0.5) * 0.16 * scale);
    } else {
      const a = (i / puffCount) * Math.PI * 2 + rng() * 0.5;
      const dist = i === 0 ? 0 : (0.24 + rng() * 0.18) * scale;
      puff.position.set(Math.cos(a) * dist, (i === 0 ? 0.34 : 0.14 + rng() * 0.25) * scale, Math.sin(a) * dist);
      puff.scale.set(1.12, 0.86, 1.08);
    }
    puff.castShadow = true;
    puff.receiveShadow = true;
    addHullOutline(puff, 0.015, PALETTE.inkSoft);
    crown.add(puff);
  }

  return { root, crown, phase: rng() * Math.PI * 2 };
}

/**
 * Builds the complete square diorama base, L-shaped concrete quay, cutaway seawalls,
 * steps, slipway + overturned skiff, breakwater + lighthouse + tetrapods, NW hillside + houses + trees,
 * underwater seabed + tires + anchor chain + seagrass + barnacles + seaweed, and far distant breakwater!
 */
export function buildBaseAndQuay(scene, textures) {
  const rng = createRng(73100);
  const root = new THREE.Group();
  root.name = 'base_and_quay';
  scene.add(root);

  const animatedSeaweeds = [];
  const animatedSeagrass = [];
  const animatedTrees = [];

  // Shared materials
  const concreteDeckMat = createAnimeMaterial({
    color: 0xe6eff0,
    map: textures.concreteDeck,
    wetness: 0.52,
    rimStrength: 0.16,
    shadowLift: 0.34,
  });

  const seawallMat = createAnimeMaterial({
    color: 0xe0eaec,
    map: textures.seawallMasonry,
    wetness: 0.38,
    rimStrength: 0.14,
    submergeTint: 0.72,
  });

  const hazardMat = createAnimeMaterial({
    color: 0xffffff,
    map: textures.hazardCurb,
    wetness: 0.44,
    rimStrength: 0.2,
  });

  const plinthMat = createAnimeMaterial({
    color: 0x7a929c,
    wetness: 0.12,
    rimStrength: 0.12,
  });

  const seabedMat = createAnimeMaterial({
    color: 0x99bab8,
    map: textures.seabedGravel,
    wetness: 0.1,
    submergeTint: 0.95,
  });

  const ironRustMat = createAnimeMaterial({
    color: 0x6b4738,
    wetness: 0.3,
    rimStrength: 0.22,
    submergeTint: 0.7,
  });

  const tetrapodMat = createAnimeMaterial({
    color: 0xd6e0e2,
    map: textures.concreteDeck,
    wetness: 0.45,
    rimStrength: 0.24,
    submergeTint: 0.7,
  });

  // =========================================================================
  // 1. ARCHITECTURAL PLINTH & SCULPTED PEBBLED SEABED (24 x 24 square base)
  // =========================================================================
  const plinth = makeBoundsBox(
    -DIORAMA.HALF,
    DIORAMA.HALF,
    DIORAMA.PLINTH_BOTTOM_Y,
    DIORAMA.SEABED_Y,
    -DIORAMA.HALF,
    DIORAMA.HALF,
    plinthMat,
    { castShadow: false, receiveShadow: true, edges: true, edgeOpacity: 0.72 }
  );
  root.add(plinth);

  // Sculpted seabed slab with organic pebbles & gentle slope rising toward shore (strictly above plinth top!)
  const seabedGeom = new THREE.PlaneGeometry(DIORAMA.SIZE - 0.04, DIORAMA.SIZE - 0.04, 32, 32);
  seabedGeom.rotateX(-Math.PI / 2);
  const sbPos = seabedGeom.attributes.position;
  for (let i = 0; i < sbPos.count; i++) {
    const x = sbPos.getX(i);
    const z = sbPos.getZ(i);
    const edgeDist = Math.min(DIORAMA.HALF - Math.abs(x), DIORAMA.HALF - Math.abs(z));
    const edgeFade = Math.min(1, edgeDist / 1.4);
    const undul =
      (Math.sin(x * 0.55) * Math.cos(z * 0.48) * 0.14 +
        Math.sin(x * 1.3 + z * 0.9) * 0.06 +
        0.20) *
      edgeFade;
    const nearQuay = x < -0.5 || z > 3.5 ? 0.16 * edgeFade : 0;
    sbPos.setY(i, DIORAMA.SEABED_Y + 0.04 + Math.max(0, undul) + nearQuay);
  }
  seabedGeom.computeVertexNormals();
  const seabedMesh = new THREE.Mesh(seabedGeom, seabedMat);
  seabedMesh.receiveShadow = true;
  root.add(seabedMesh);

  // =========================================================================
  // 2. L-SHAPED CONCRETE QUAY MASS & LAYERED MASONRY CUTAWAY WALLS
  // =========================================================================
  const QY = DIORAMA.QUAY_Y;
  const SY = DIORAMA.SEABED_Y;
  const capH = 0.14; // Top concrete coping slab thickness
  const wallTop = QY - capH;

  // Build quay core masonry blocks cleanly around the Slipway notch & Steps notch (zero coplanar overlap!)
  const quayRects = [
    // West arm rear (under buildings & street)
    [-12.0, -5.2, -6.6, 12.0],
    // West arm strip north of slipway (connects to breakwater & hillside)
    [-5.2, -2.4, -6.6, -5.6],
    // West arm apron south of slipway
    [-5.2, -2.4, -3.5, 12.0],
    // South arm broad foreground rear (south of steps)
    [-2.4, 6.4, 6.6, 12.0],
    // South arm left of steps
    [-2.4, 0.2, 5.4, 6.6],
    // South arm right of steps
    [1.6, 6.4, 5.4, 6.6],
    // NW Hillside solid masonry foundation block
    [-12.0, -2.4, -12.0, -6.6],
  ];

  for (const [x0, x1, z0, z1] of quayRects) {
    // Lower masonry body (Y = SEABED_Y .. QY - capH)
    const wall = makeBoundsBox(x0, x1, SY, wallTop, z0, z1, seawallMat, {
      castShadow: true,
      receiveShadow: true,
      edges: true,
      edgeOpacity: 0.45,
    });
    root.add(wall);

    // Top wet concrete slab (Y = QY - capH .. QY)
    const slab = makeBoundsBox(x0, x1, wallTop, QY, z0, z1, concreteDeckMat, {
      castShadow: false,
      receiveShadow: true,
      edges: true,
      edgeOpacity: 0.5,
    });
    root.add(slab);
  }

  // Sculpted protruding masonry stone block accents on the visible cutaway faces (Z=+12, X=+6.4, Z=+5.4, X=-2.4)
  // Gives genuine physical relief to the rough layered concrete seawall!
  const reliefMat = createAnimeMaterial({ color: 0xb7c6ca, map: textures.seawallMasonry, wetness: 0.35, submergeTint: 0.75 });
  const addMasonryReliefs = (fixedAxis, fixedVal, start, end, normalSign) => {
    const courses = 6;
    for (let r = 0; r < courses; r++) {
      const yMid = SY + 0.35 + r * 0.58;
      const len = end - start;
      const count = Math.max(2, Math.floor(len / 1.45));
      for (let c = 0; c < count; c++) {
        if (rng() > 0.55) continue;
        const bw = 0.85 + rng() * 0.42;
        const bh = 0.42 + rng() * 0.08;
        const posAlong = start + (c + 0.5 + (rng() - 0.5) * 0.25) * (len / count);
        if (posAlong - bw * 0.5 < start + 0.1 || posAlong + bw * 0.5 > end - 0.1) continue;
        const depth = 0.055 + rng() * 0.035;
        const geom = fixedAxis === 'z' ? new THREE.BoxGeometry(bw, bh, depth) : new THREE.BoxGeometry(depth, bh, bw);
        const block = new THREE.Mesh(geom, reliefMat);
        if (fixedAxis === 'z') {
          block.position.set(posAlong, yMid, fixedVal + normalSign * depth * 0.45);
        } else {
          block.position.set(fixedVal + normalSign * depth * 0.45, yMid, posAlong);
        }
        block.receiveShadow = true;
        addEdgeOutline(block, 35, PALETTE.inkOutline, 0.35);
        root.add(block);
      }
    }
  };
  addMasonryReliefs('z', 12.0, -11.5, 6.2, 1);
  addMasonryReliefs('x', 6.4, 5.6, 11.8, 1);
  addMasonryReliefs('z', 5.4, 1.8, 6.2, -1);
  addMasonryReliefs('x', -2.4, -3.3, 5.2, 1);

  // =========================================================================
  // 3. WEATHERED YELLOW-BLACK HAZARD WHEEL-STOP CURBS (护轮坎)
  // =========================================================================
  const curbH = 0.17;
  const curbW = 0.24;
  const curbs = [
    // Along West Quay harbor edge (south of slipway)
    [-2.4 - curbW, -2.4, QY, QY + curbH, -3.45, 5.35],
    // Along South Quay harbor edge (left of steps)
    [-2.4, 0.15, QY, QY + curbH, 5.4, 5.4 + curbW],
    // Along South Quay harbor edge (right of steps)
    [1.65, 6.4, QY, QY + curbH, 5.4, 5.4 + curbW],
    // Along East face of South Quay arm
    [6.4 - curbW, 6.4, QY, QY + curbH, 5.4 + curbW, 11.85],
    // Along Breakwater inner edge
    [-2.3, 4.7, DIORAMA.BREAKWATER_Y, DIORAMA.BREAKWATER_Y + 0.15, -5.6 - 0.2, -5.6],
  ];
  for (const [x0, x1, y0, y1, z0, z1] of curbs) {
    root.add(makeBoundsBox(x0, x1, y0, y1, z0, z1, hazardMat, { edges: true, edgeOpacity: 0.6 }));
  }

  // =========================================================================
  // 4. CONCRETE STEPS & LOWER BOARDING PLATFORM (矮混凝土台阶 + 上下船平台)
  // =========================================================================
  // Steps carved cleanly in X ∈ [0.2, 1.6], Z ∈ [5.4, 6.6], descending from Y = 1.35 to Y = 0.36
  const numSteps = 4;
  for (let i = 0; i < numSteps; i++) {
    const stepTop = QY - (i + 1) * ((QY - DIORAMA.BOARDING_Y) / numSteps);
    const zBack = 6.6 - i * 0.3;
    const zFront = 6.6 - (i + 1) * 0.3;
    const stepMesh = makeBoundsBox(0.2, 1.6, SY, stepTop, zFront, zBack, concreteDeckMat, {
      edges: true,
      edgeOpacity: 0.58,
    });
    root.add(stepMesh);
  }

  // Lower boarding platform protruding into water at Y = 0.36 (X ∈ [-0.1, 1.85], Z ∈ [4.35, 5.4])
  const platWall = makeBoundsBox(-0.1, 1.85, SY, DIORAMA.BOARDING_Y - 0.08, 4.35, 5.4, seawallMat, { edges: true });
  const platTop = makeBoundsBox(-0.1, 1.85, DIORAMA.BOARDING_Y - 0.08, DIORAMA.BOARDING_Y, 4.35, 5.4, concreteDeckMat, {
    edges: true,
  });
  root.add(platWall, platTop);

  // Dark wet timber edge bumper along boarding platform edge
  const bumperMat = createAnimeMaterial({ color: 0x6c513a, map: textures.woodPlank, wetness: 0.55 });
  root.add(makeBoundsBox(-0.12, 1.87, 0.16, 0.34, 4.27, 4.36, bumperMat, { edges: true }));

  // =========================================================================
  // 5. CONCRETE SLIPWAY RAMP (斜坡式滑道 スロープ) + OVERTURNED WOODEN SKIFF
  // =========================================================================
  // Slopes smoothly from (X = -5.2, Y = 1.35) down to (X = -1.5, Y = -0.35), Z ∈ [-5.6, -3.5]
  const slipShape = new THREE.Shape();
  slipShape.moveTo(-5.2, SY);
  slipShape.lineTo(-1.5, SY);
  slipShape.lineTo(-1.5, -0.38);
  slipShape.lineTo(-5.2, QY);
  slipShape.closePath();
  const slipGeom = new THREE.ExtrudeGeometry(slipShape, {
    depth: DIORAMA.SLIPWAY_Z_MAX - DIORAMA.SLIPWAY_Z_MIN,
    bevelEnabled: false,
  });
  slipGeom.translate(0, 0, DIORAMA.SLIPWAY_Z_MIN);
  const slipMesh = new THREE.Mesh(slipGeom, concreteDeckMat);
  slipMesh.receiveShadow = true;
  slipMesh.castShadow = true;
  addEdgeOutline(slipMesh, 32, PALETTE.inkOutline, 0.55);
  root.add(slipMesh);

  // Subtle ribbed traction grooves across the wet slipway ramp
  const grooveMat = createAnimeMaterial({ color: 0x99aeb5, wetness: 0.55 });
  for (let i = 0; i < 8; i++) {
    const f = (i + 0.5) / 8;
    const gx = -5.0 + f * 3.1;
    const gy = QY + f * (-0.38 - QY) + 0.012;
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 1.92), grooveMat);
    groove.position.set(gx, gy, -4.55);
    groove.rotation.z = Math.atan2(-0.38 - QY, 3.7);
    root.add(groove);
  }

  // Half-hauled overturned wooden skiff propped tilted on a chock block so the harbor cat shelters visibly underneath!
  const skiff = createOverturnedSkiff(textures);
  const slipSlopeAngle = Math.atan2(-0.38 - QY, 3.7); // ~ -0.43 rad
  skiff.position.set(-3.82, 0.96, -4.68);
  skiff.rotation.set(0.0, Math.PI * 0.5 + 0.14, 0.0);
  // Pitch along slipway slope + generous tilt opening the cozy shelter cavity toward SE harbor camera!
  skiff.rotateX(-slipSlopeAngle * 0.86);
  skiff.rotateZ(-0.34);
  root.add(skiff);

  // =========================================================================
  // 6. SHORT BREAKWATER + RED-AND-WHITE LIGHTHOUSE + CONCRETE TETRAPODS
  // =========================================================================
  const bwWall = makeBoundsBox(-2.4, DIORAMA.BREAKWATER_MAX_X, SY, DIORAMA.BREAKWATER_Y - 0.14, DIORAMA.BREAKWATER_Z_MIN, DIORAMA.BREAKWATER_Z_MAX, seawallMat, { edges: true });
  const bwDeck = makeBoundsBox(-2.4, DIORAMA.BREAKWATER_MAX_X, DIORAMA.BREAKWATER_Y - 0.14, DIORAMA.BREAKWATER_Y, DIORAMA.BREAKWATER_Z_MIN, DIORAMA.BREAKWATER_Z_MAX, concreteDeckMat, { edges: true });
  // Outer north parapet wave wall
  const bwParapet = makeBoundsBox(-2.4, DIORAMA.BREAKWATER_MAX_X - 0.3, DIORAMA.BREAKWATER_Y, DIORAMA.BREAKWATER_Y + 0.54, DIORAMA.BREAKWATER_Z_MIN, DIORAMA.BREAKWATER_Z_MIN + 0.34, concreteDeckMat, { edges: true });
  root.add(bwWall, bwDeck, bwParapet);

  // Circular breakwater head at (5.6, -6.5)
  const headR = 1.25;
  const headCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(headR, headR + 0.1, DIORAMA.BREAKWATER_Y - SY - 0.14, 18),
    seawallMat
  );
  headCyl.position.set(DIORAMA.BREAKWATER_MAX_X, (DIORAMA.BREAKWATER_Y - 0.14 + SY) * 0.5, -6.5);
  headCyl.castShadow = true;
  headCyl.receiveShadow = true;
  addHullOutline(headCyl, 0.015);
  root.add(headCyl);

  const headTop = new THREE.Mesh(new THREE.CylinderGeometry(headR + 0.03, headR + 0.03, 0.14, 18), concreteDeckMat);
  headTop.position.set(DIORAMA.BREAKWATER_MAX_X, DIORAMA.BREAKWATER_Y - 0.07, -6.5);
  headTop.receiveShadow = true;
  addEdgeOutline(headTop, 30);
  root.add(headTop);

  // Miniature Red-and-White Lighthouse standing on the breakwater tip
  const lighthouse = createLighthouse();
  lighthouse.group.position.set(DIORAMA.BREAKWATER_MAX_X + 0.05, DIORAMA.BREAKWATER_Y, -6.5);
  root.add(lighthouse.group);

  // Tetrapods (消波块) clustered organically around the breakwater tip & SE quay corner!
  const tetrapodSpots = [
    // Breakwater outer tip & north-east flank (leaving clear channel for Boat 4 at X >= 8.9, Z <= -8.8)
    { x: 6.95, y: 0.05, z: -6.55, s: 0.78, rx: 0.25, ry: 0.4, rz: 0.15 },
    { x: 6.55, y: 0.16, z: -7.55, s: 0.74, rx: -0.35, ry: 1.3, rz: 0.22 },
    { x: 5.55, y: 0.10, z: -7.85, s: 0.70, rx: 0.18, ry: 2.2, rz: -0.2 },
    { x: 4.45, y: 0.02, z: -7.82, s: 0.68, rx: -0.2, ry: 0.9, rz: 0.3 },
    { x: 7.35, y: -0.18, z: -7.25, s: 0.72, rx: 0.42, ry: 2.8, rz: -0.12 },
    { x: 6.75, y: -0.16, z: -5.65, s: 0.66, rx: 0.15, ry: 1.9, rz: 0.28 },
    // SE Quay outer corner cluster (base corner tetrapods, leaving X > 8.6 clear for cutaway viewing)
    { x: 6.98, y: 0.12, z: 10.65, s: 0.78, rx: 0.22, ry: 0.7, rz: -0.18 },
    { x: 7.62, y: -0.08, z: 11.15, s: 0.72, rx: -0.32, ry: 2.1, rz: 0.24 },
    { x: 6.92, y: -0.12, z: 9.65, s: 0.68, rx: 0.38, ry: 1.4, rz: 0.16 },
    { x: 7.75, y: -0.24, z: 10.22, s: 0.66, rx: -0.18, ry: 3.0, rz: -0.25 },
  ];
  for (const tp of tetrapodSpots) {
    const t = createTetrapod(tetrapodMat, tp.s);
    t.position.set(tp.x, tp.y, tp.z);
    t.rotation.set(tp.rx, tp.ry, tp.rz);
    root.add(t);
  }

  // =========================================================================
  // 7. SEAWALL DETAILS: IRON LADDERS, MOORING RINGS, BARNACLES, OYSTERS & SEAWEED
  // =========================================================================
  // Rusted iron ladders descending down seawalls into the water
  const ladderPlacements = [
    { x: 6.46, y: 0.25, z: 7.65, ry: Math.PI / 2 },  // Outer SE quay cutaway wall (prominent in Shot 10!)
    { x: 4.95, y: 0.25, z: 5.34, ry: Math.PI },      // Inner South Quay wall
    { x: -2.34, y: 0.25, z: 0.95, ry: Math.PI / 2 }, // Inner West Quay wall
  ];
  for (const lp of ladderPlacements) {
    const ladder = createIronLadder(2.4, ironRustMat);
    ladder.position.set(lp.x, lp.y, lp.z);
    ladder.rotation.y = lp.ry;
    root.add(ladder);
  }

  // Iron mooring rings recessed along seawall faces
  const ringGeom = new THREE.TorusGeometry(0.11, 0.024, 6, 12);
  const plateGeom = new THREE.BoxGeometry(0.14, 0.14, 0.04);
  const ringSpots = [
    [6.44, 0.78, 6.4, Math.PI / 2],
    [6.44, 0.78, 8.8, Math.PI / 2],
    [3.1, 0.82, 5.36, 0],
    [1.1, 0.18, 4.32, 0],
    [-2.36, 0.82, 3.6, Math.PI / 2],
    [-2.36, 0.82, -0.5, Math.PI / 2],
    [2.8, 0.95, -5.56, 0],
  ];
  for (const [rx, ry, rz, rotY] of ringSpots) {
    const rg = new THREE.Group();
    rg.position.set(rx, ry, rz);
    rg.rotation.y = rotY;
    rg.add(new THREE.Mesh(plateGeom, ironRustMat));
    const ring = new THREE.Mesh(ringGeom, ironRustMat);
    ring.position.set(0, -0.09, 0.03);
    ring.rotation.x = 0.25;
    rg.add(ring);
    root.add(rg);
  }

  // Barnacles & oyster shells clustered along waterline & submerged masonry walls
  const barnacleMat = createAnimeMaterial({ color: 0xdfe4d8, wetness: 0.45, submergeTint: 0.75 });
  const oysterMat = createAnimeMaterial({ color: 0x768582, wetness: 0.5, submergeTint: 0.8 });
  const barnacleGeom = new THREE.ConeGeometry(0.055, 0.05, 5);
  const oysterGeom = new THREE.DodecahedronGeometry(0.075, 0);

  const barnacleMatrices = [];
  const oysterMatrices = [];
  const dummy = new THREE.Object3D();

  const populateShells = (axis, fixed, minA, maxA, normalSign, count) => {
    for (let i = 0; i < count; i++) {
      const along = minA + rng() * (maxA - minA);
      const y = -0.68 + rng() * 0.88;
      if (axis === 'x') {
        dummy.position.set(fixed + normalSign * 0.025, y, along);
        dummy.rotation.set(rng() * 0.5, normalSign > 0 ? 0 : Math.PI, -normalSign * Math.PI * 0.5);
      } else {
        dummy.position.set(along, y, fixed + normalSign * 0.025);
        dummy.rotation.set(normalSign * Math.PI * 0.5, rng() * 0.5, 0);
      }
      const sc = 0.65 + rng() * 1.15;
      dummy.scale.set(sc, sc * (0.7 + rng() * 0.5), sc);
      dummy.updateMatrix();
      if (rng() > 0.38) barnacleMatrices.push(dummy.matrix.clone());
      else oysterMatrices.push(dummy.matrix.clone());
    }
  };
  populateShells('x', 6.4, 5.5, 11.7, 1, 56);
  populateShells('z', 5.4, -2.2, 6.2, -1, 48);
  populateShells('x', -2.4, -3.4, 5.2, 1, 52);
  populateShells('z', -5.6, -2.2, 5.2, 1, 36);
  populateShells('z', 12.0, 2.0, 6.3, 1, 28);

  const barnacleInst = new THREE.InstancedMesh(barnacleGeom, barnacleMat, barnacleMatrices.length);
  barnacleMatrices.forEach((m, i) => barnacleInst.setMatrixAt(i, m));
  barnacleInst.instanceMatrix.needsUpdate = true;
  root.add(barnacleInst);

  const oysterInst = new THREE.InstancedMesh(oysterGeom, oysterMat, oysterMatrices.length);
  oysterMatrices.forEach((m, i) => oysterInst.setMatrixAt(i, m));
  oysterInst.instanceMatrix.needsUpdate = true;
  root.add(oysterInst);

  // Swaying seawall seaweed / kelp ribbons anchored below waterline
  const seaweedMat = createAnimeMaterial({
    color: 0x3b7b66,
    side: THREE.DoubleSide,
    wetness: 0.4,
    submergeTint: 0.85,
  });
  const addWallSeaweed = (x, y, z, outX, outZ) => {
    const segs = 6;
    const len = 0.72 + rng() * 0.55;
    const w = 0.08 + rng() * 0.04;
    const geom = new THREE.PlaneGeometry(w, len, 1, segs);
    geom.translate(0, -len * 0.5, 0);
    const mesh = new THREE.Mesh(geom, seaweedMat);
    mesh.position.set(x, y, z);
    mesh.userData.basePos = geom.attributes.position.array.slice();
    mesh.userData.outDir = new THREE.Vector2(outX, outZ);
    mesh.userData.phase = rng() * Math.PI * 2;
    mesh.userData.len = len;
    root.add(mesh);
    animatedSeaweeds.push(mesh);
  };
  for (let i = 0; i < 12; i++) addWallSeaweed(6.44, -0.25 - rng() * 0.7, 5.7 + i * 0.48, 1, 0);
  for (let i = 0; i < 10; i++) addWallSeaweed(-1.8 + i * 0.78, -0.22 - rng() * 0.65, 5.36, 0, -1);
  for (let i = 0; i < 10; i++) addWallSeaweed(-2.36, -0.25 - rng() * 0.7, -3.1 + i * 0.82, 1, 0);

  // =========================================================================
  // 8. UNDERWATER ENVIRONMENT: SUNKEN TIRES, ANCHOR + CHAIN, SEAGRASS, ROCKS
  // =========================================================================
  const tireMat = createAnimeMaterial({ color: 0x2c393f, wetness: 0.25, submergeTint: 0.9 });
  const tireGeom = new THREE.TorusGeometry(0.42, 0.16, 10, 18);
  const sunkenTires = [
    { x: 9.2, y: -2.48, z: 8.8, rx: Math.PI * 0.46, ry: 0.3, rz: 0.2 },
    { x: 8.35, y: -2.52, z: 7.75, rx: Math.PI * 0.52, ry: -0.4, rz: 0.15 },
    { x: 10.4, y: -2.54, z: 4.1, rx: Math.PI * 0.42, ry: 0.8, rz: -0.2 },
    { x: 4.4, y: -2.46, z: 1.4, rx: Math.PI * 0.5, ry: 0.1, rz: 0.08 },
  ];
  for (const st of sunkenTires) {
    const tire = new THREE.Mesh(tireGeom, tireMat);
    tire.position.set(st.x, st.y, st.z);
    tire.rotation.set(st.rx, st.ry, st.rz);
    addHullOutline(tire, 0.012, 0x1a3845);
    root.add(tire);
  }

  // Rusted ship anchor resting on the seabed near cutaway corner + heavy linked anchor chain!
  const anchorGroup = new THREE.Group();
  anchorGroup.position.set(9.85, -2.50, 10.15);
  anchorGroup.rotation.set(Math.PI * 0.45, -0.55, 0.25);
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.35, 8), ironRustMat);
  anchorGroup.add(shank);
  const stock = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 7), ironRustMat);
  stock.rotation.z = Math.PI / 2;
  stock.position.y = 0.48;
  anchorGroup.add(stock);
  const flukeArc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 7, 14, Math.PI * 0.95), ironRustMat);
  flukeArc.rotation.z = Math.PI * 1.02;
  flukeArc.position.y = -0.28;
  anchorGroup.add(flukeArc);
  const anchorRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 12), ironRustMat);
  anchorRing.position.y = 0.72;
  anchorGroup.add(anchorRing);
  root.add(anchorGroup);

  // Heavy linked anchor chain trailing from the sunken anchor across the seabed toward the quay wall
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(9.6, -2.42, 9.6),
    new THREE.Vector3(8.6, -2.52, 8.9),
    new THREE.Vector3(7.4, -2.46, 8.2),
    new THREE.Vector3(6.65, -1.65, 7.6),
    new THREE.Vector3(6.48, -0.55, 7.1),
    new THREE.Vector3(6.45, 0.55, 6.65),
  ]);
  const linkGeom = new THREE.TorusGeometry(0.085, 0.026, 6, 10);
  const chainSteps = 34;
  for (let i = 0; i <= chainSteps; i++) {
    const u = i / chainSteps;
    const p = chainCurve.getPoint(u);
    const tang = chainCurve.getTangent(u);
    const link = new THREE.Mesh(linkGeom, ironRustMat);
    link.position.copy(p);
    link.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tang);
    if (i % 2 === 1) link.rotateX(Math.PI * 0.5);
    root.add(link);
  }

  // Scattered underwater rocks & cobbles on the seabed
  const rockMat = createAnimeMaterial({ color: 0x62868c, wetness: 0.1, submergeTint: 0.92 });
  const rockGeom = new THREE.DodecahedronGeometry(0.28, 0);
  for (let i = 0; i < 36; i++) {
    const rx = -1.5 + rng() * 13.0;
    const rz = -11.2 + rng() * 22.4;
    if (rx < 6.5 && rz > 5.2) continue;
    if (rx < -2.2 && rz > -7.5) continue;
    const rock = new THREE.Mesh(rockGeom, rockMat);
    const sc = 0.5 + rng() * 1.4;
    rock.scale.set(sc * 1.2, sc * 0.55, sc);
    rock.position.set(rx, DIORAMA.SEABED_Y + 0.08, rz);
    rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    root.add(rock);
  }

  // Underwater seabed seagrass clusters (海草) swaying smoothly in current
  const grassMat = createAnimeMaterial({
    color: 0x45947a,
    side: THREE.DoubleSide,
    wetness: 0.2,
    submergeTint: 0.85,
  });
  const grassCenters = [
    [10.2, 8.2],
    [8.8, 10.7],
    [10.8, 5.2],
    [9.4, 1.8],
    [6.8, -1.6],
    [8.5, -4.4],
    [10.2, -9.2],
    [3.8, -1.5],
  ];
  for (const [gx, gz] of grassCenters) {
    const blades = 7;
    for (let b = 0; b < blades; b++) {
      const h = 0.65 + rng() * 0.68;
      const geom = new THREE.PlaneGeometry(0.11, h, 1, 5);
      geom.translate(0, h * 0.5, 0);
      const blade = new THREE.Mesh(geom, grassMat);
      blade.position.set(gx + (rng() - 0.5) * 0.85, DIORAMA.SEABED_Y + 0.05, gz + (rng() - 0.5) * 0.85);
      blade.rotation.y = rng() * Math.PI;
      blade.userData.basePos = geom.attributes.position.array.slice();
      blade.userData.phase = rng() * Math.PI * 2;
      blade.userData.h = h;
      root.add(blade);
      animatedSeagrass.push(blade);
    }
  }

  // =========================================================================
  // 9. NORTH-WEST GREEN HILLSIDE CORNER, TILED-ROOF HOUSES & COASTAL TREES
  // =========================================================================
  const hillGroup = new THREE.Group();
  root.add(hillGroup);

  const hillMat = createAnimeMaterial({ color: 0x69ab72, wetness: 0.16, rimStrength: 0.24, shadowLift: 0.35 });
  const retainMat = createAnimeMaterial({ color: 0x9aaab0, map: textures.seawallMasonry, wetness: 0.32 });

  // Solid retaining stone pedestal framing the entire hillside foot (eliminates any corner seam!)
  hillGroup.add(makeBoundsBox(-12.0, -2.4, QY, QY + 1.02, -12.0, -6.58, retainMat, { edges: true }));

  // Sculpted tiered hillside terrain mesh inside X ∈ [-12, -2.42], Z ∈ [-12, -6.62]
  const hillW = 9.58;
  const hillD = 5.38;
  const hillGeom = new THREE.BoxGeometry(hillW, 1.0, hillD, 16, 1, 12);
  const hPos = hillGeom.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const lx = hPos.getX(i);
    const ly = hPos.getY(i);
    const lz = hPos.getZ(i);
    if (ly > 0) {
      const u = Math.max(0, (hillW * 0.5 - lx) / hillW);
      const v = Math.max(0, (hillD * 0.5 - lz) / hillD);
      const slope = 1.08 + Math.pow(Math.max(0, u * 0.65 + v * 0.72), 1.18) * 3.05;
      const bump = Math.sin(lx * 0.9) * Math.cos(lz * 1.1) * 0.14;
      hPos.setY(i, Math.max(1.06, slope + bump));
    } else {
      hPos.setY(i, 0.98);
    }
  }
  hillGeom.computeVertexNormals();
  const hillMesh = new THREE.Mesh(hillGeom, hillMat);
  hillMesh.position.set(-7.21, QY, -9.31);
  hillMesh.castShadow = true;
  hillMesh.receiveShadow = true;
  hillGroup.add(hillMesh);

  // 3 charming kawara-tiled coastal houses perched on stepped hillside terraces!
  const houseConfigs = [
    { x: -10.2, y: QY + 2.85, z: -10.35, ry: 0.14, w: 2.3, h: 1.55, d: 1.85, wallColor: 0xf4efe2, roofColor: 0x486274 },
    { x: -7.1, y: QY + 2.15, z: -9.85, ry: -0.18, w: 2.05, h: 1.4, d: 1.65, wallColor: 0xeceee6, roofColor: 0x526b7a },
    { x: -9.5, y: QY + 1.72, z: -7.95, ry: 0.08, w: 1.9, h: 1.32, d: 1.55, wallColor: 0xf2e9dc, roofColor: 0x465d6e },
  ];
  for (const hc of houseConfigs) {
    const house = createHillsideHouse(textures, hc);
    house.position.set(hc.x, hc.y, hc.z);
    house.rotation.y = hc.ry;
    hillGroup.add(house);
  }

  // Lush anime coastal trees dotting the hillside (rigged for sequential wind gust sway!)
  const treeSpots = [
    [-11.3, QY + 3.55, -11.2, true, 1.15],
    [-11.2, QY + 2.45, -8.8, false, 1.05],
    [-8.6, QY + 3.10, -11.2, false, 1.12],
    [-5.4, QY + 2.15, -11.1, true, 1.05],
    [-4.1, QY + 1.75, -10.2, false, 0.96],
    [-5.2, QY + 1.55, -8.2, false, 0.92],
    [-3.4, QY + 1.35, -8.0, true, 0.88],
    [-6.6, QY + 1.48, -7.4, false, 0.82],
    [-11.2, QY + 1.75, -7.2, false, 0.90],
    [-8.2, QY + 1.95, -8.9, true, 0.92],
    [-3.3, QY + 1.60, -11.3, false, 0.88],
    [-7.3, QY + 2.80, -11.4, true, 0.98],
  ];
  for (const [tx, ty, tz, pine, sc] of treeSpots) {
    const tree = createAnimeTree(rng, { pine, scale: sc });
    tree.root.position.set(tx, ty, tz);
    tree.worldX = tx;
    tree.worldZ = tz;
    hillGroup.add(tree.root);
    animatedTrees.push(tree);
  }

  // =========================================================================
  // 10. FAR BACKGROUND HORIZON: DISTANT SEA BAND, LONG FAR BREAKWATER & PASSING TRAWLER
  // =========================================================================
  const farGroup = new THREE.Group();
  farGroup.name = 'distant_horizon';
  scene.add(farGroup);

  // Misty distant sea ring (starts well outside diorama R > 28 so cutaway walls remain 100% unobstructed!)
  const farSeaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uInnerColor: { value: new THREE.Color(0x9bd7df) },
      uOuterColor: { value: new THREE.Color(0xebf7f8) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWp;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      varying vec3 vWp;
      void main() {
        float r = length(vWp.xz);
        float innerFade = smoothstep(28.0, 44.0, r);
        float outerFade = 1.0 - smoothstep(78.0, 128.0, r);
        vec3 col = mix(uInnerColor, uOuterColor, smoothstep(38.0, 105.0, r));
        gl_FragColor = vec4(col, innerFade * outerFade * 0.52);
      }
    `,
  });
  const farSeaMesh = new THREE.Mesh(new THREE.RingGeometry(27, 130, 64), farSeaMat);
  farSeaMesh.rotation.x = -Math.PI / 2;
  farSeaMesh.position.y = -0.35;
  farGroup.add(farSeaMesh);

  // Long distant outer breakwater (远处更长的防波堤) softly veiled in pale sunshower haze
  const farBwMat = createAnimeMaterial({
    color: 0xa4c3cd,
    wetness: 0.10,
    rimStrength: 0.08,
    aerialFade: 0.78,
    transparent: true,
    opacity: 0.68,
  });
  const farBw = new THREE.Mesh(new THREE.BoxGeometry(66, 1.75, 2.0), farBwMat);
  farBw.position.set(14, 0.35, -48);
  farBw.rotation.y = 0.08;
  farGroup.add(farBw);

  // Tiny distant red beacon on end of far breakwater
  const farBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.30, 0.44, 3.0, 8),
    createAnimeMaterial({ color: 0xcc7c76, aerialFade: 0.76, transparent: true, opacity: 0.72 })
  );
  farBeacon.position.set(-18.2, 2.35, -45.5);
  farGroup.add(farBeacon);

  // Soft painterly distant coastal mountain range silhouette fading smoothly into mist (no sharp cone!)
  const farRidgeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float x = vUv.x;
        // Soft rolling coastal headland profile
        float h = 0.36 * sin(x * 3.14159) + 0.18 * sin(x * 6.8 + 0.6) * sin(x * 3.14159) + 0.08 * sin(x * 13.0);
        float mask = 1.0 - smoothstep(h - 0.03, h + 0.02, vUv.y);
        float sideFade = smoothstep(0.0, 0.16, x) * (1.0 - smoothstep(0.84, 1.0, x));
        float botFade = smoothstep(0.0, 0.18, vUv.y);
        vec3 col = mix(vec3(0.82, 0.92, 0.94), vec3(0.67, 0.82, 0.87), vUv.y * 1.4);
        float alpha = mask * sideFade * botFade * 0.46;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const farRidge = new THREE.Mesh(new THREE.PlaneGeometry(88, 14), farRidgeMat);
  farRidge.position.set(-16, 4.6, -74);
  farRidge.rotation.y = 0.24;
  farGroup.add(farRidge);

  // Distant slow-cruising fishing trawler passing outside the far breakwater (远处防波堤外驶过的渔船)
  const distantBoat = new THREE.Group();
  const dbMat = createAnimeMaterial({ color: 0xdcebee, aerialFade: 0.68, transparent: true, opacity: 0.78 });
  const dbHull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 1.1), dbMat);
  dbHull.position.y = 0.35;
  const dbCabin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.82), dbMat);
  dbCabin.position.set(-0.2, 1.05, 0);
  const dbMast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.4, 5), dbMat);
  dbMast.position.set(0.1, 1.8, 0);
  const dbWake = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xf4fbfc, transparent: true, opacity: 0.42, depthWrite: false })
  );
  dbWake.rotation.x = -Math.PI / 2;
  dbWake.position.set(-4.8, 0.05, 0);
  distantBoat.add(dbHull, dbCabin, dbMast, dbWake);
  distantBoat.position.set(-20, -0.22, -55);
  farGroup.add(distantBoat);

  // =========================================================================
  // DETERMINISTIC UPDATE FUNCTION
  // =========================================================================
  function update(t) {
    // 1. Swaying seawall seaweed ribbons
    for (const sw of animatedSeaweeds) {
      const pos = sw.geometry.attributes.position;
      const base = sw.userData.basePos;
      const ph = sw.userData.phase;
      const dir = sw.userData.outDir;
      const len = sw.userData.len;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        const frac = Math.abs(by) / len;
        const sway = Math.sin(t * 1.65 + ph + frac * 2.4) * 0.14 * frac * frac;
        const lift = Math.cos(t * 1.15 + ph) * 0.08 * frac;
        pos.setXYZ(i, bx + dir.x * (0.06 * frac + sway), by + lift * 0.3, bz + dir.y * (0.06 * frac + sway) + sway * 0.5);
      }
      pos.needsUpdate = true;
    }

    // 2. Swaying seabed seagrass
    for (const sg of animatedSeagrass) {
      const pos = sg.geometry.attributes.position;
      const base = sg.userData.basePos;
      const ph = sg.userData.phase;
      const h = sg.userData.h;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        const frac = by / h;
        const sway = Math.sin(t * 1.35 + ph + frac * 1.8) * 0.18 * frac * frac;
        pos.setXYZ(i, bx + sway, by, bz + Math.cos(t * 1.05 + ph) * 0.07 * frac * frac);
      }
      pos.needsUpdate = true;
    }

    // 3. Hillside trees swaying sequentially as sea wind gusts sweep from East to West!
    for (const tree of animatedTrees) {
      const wind = evalLocalWind(tree.worldX, tree.worldZ, t);
      const flutter = Math.sin(t * (2.6 + wind * 2.2) + tree.phase) * 0.045 * wind;
      const lean = 0.08 * wind + flutter;
      tree.crown.rotation.z = lean;
      tree.crown.rotation.x = Math.cos(t * 1.9 + tree.phase) * 0.03 * wind;
    }

    // 4. Daytime lighthouse brief activation during darker passing cloud
    const lhFlash = evalLighthouseFlash(t);
    lighthouse.beamMat.uniforms.uStrength.value = lhFlash;
    lighthouse.haloMat.opacity = lhFlash * 0.45;
    lighthouse.beamGroup.rotation.y = t * 1.85;
    lighthouse.lensMat.color.setHex(lhFlash > 0.05 ? 0xfff3b8 : 0xdcc488);

    // 5. Distant fishing trawler gliding calmly outside the far outer breakwater
    const cycle = ((t * 1.05 + 14.0) % 76.0) - 38.0;
    distantBoat.position.x = cycle;
    distantBoat.position.z = -55.0 + Math.sin(t * 0.18) * 0.8;
    distantBoat.rotation.z = Math.sin(t * 1.4) * 0.03;
  }

  return {
    root,
    farGroup,
    lighthouse,
    update,
  };
}
