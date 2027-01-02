import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  VINYL_EDITIONS,
  createWalnutTextures,
  createRadialBrushedMetalTextures,
  createLinearBrushedMetalTextures,
  createStrobeBandTexture,
  createRubberMatTextures,
  createVinylGrooveTextures,
  createRecordLabelTexture,
  createControlPlateTexture,
  createNameplateTexture,
} from './textures.js';

/**
 * Shared physical dimensions (1 unit ≈ 10 cm, tabletop at y = 0).
 * Every contact surface, tonearm arc, and cradle saddle derives strictly from these values.
 */
const PLINTH_W = 5.24;
const PLINTH_H = 0.66;
const PLINTH_D = 3.60;
const FOOT_H = 0.28;
const PLINTH_TOP_Y = FOOT_H + PLINTH_H; // 0.94

const PLATTER_CENTER = new THREE.Vector3(-0.72, PLINTH_TOP_Y, 0.02);
const PLATTER_OUTER_R = 1.52;
const PLATTER_BOTTOM_Y = PLINTH_TOP_Y + 0.022; // 0.962
const PLATTER_TOP_Y = 1.132;
const MAT_THICKNESS = 0.022;
const MAT_TOP_Y = PLATTER_TOP_Y + MAT_THICKNESS; // 1.154

const VINYL_R = 1.44;
const VINYL_THICKNESS = 0.026;
const VINYL_TOP_Y = MAT_TOP_Y + VINYL_THICKNESS; // 1.180
const LABEL_R = 0.48;
const GROOVE_OUTER_R = 1.37;
const GROOVE_INNER_R = 0.57;

// Right-side brushed control faceplate (exact 1:2 aspect matching createControlPlateTexture(512, 1024))
const PLATE_W = 0.76;
const PLATE_D = 1.52;
const PLATE_THICKNESS = 0.026;
const PLATE_CENTER = new THREE.Vector3(2.12, PLINTH_TOP_Y, 0.44);

// Tonearm geometry (classic Technics-style overhung S-arm: D = 2.245, L = 2.38, overhang = 0.135)
const ARM_PIVOT = new THREE.Vector3(1.30, 1.48, -0.96);
const ARM_PIVOT_TO_CENTER = Math.hypot(
  PLATTER_CENTER.x - ARM_PIVOT.x,
  PLATTER_CENTER.z - ARM_PIVOT.z,
); // ~2.24517
const ARM_EFFECTIVE_LEN = 2.38;
const HEADSHELL_LEN = 0.34;
const HEADSHELL_OFFSET_RAD = 0.375; // ~21.48° inward offset (error < ±1° across full LP side)
const STYLUS_LOCAL_DROP = VINYL_TOP_Y - ARM_PIVOT.y; // -0.300

// Headshell mounting collar in armPitchGroup local (x, z) so stylus lands at exact (L, -0.300, 0)
const COLLAR_LOCAL_X = ARM_EFFECTIVE_LEN - HEADSHELL_LEN * Math.cos(HEADSHELL_OFFSET_RAD);
const COLLAR_LOCAL_Z = -HEADSHELL_LEN * Math.sin(HEADSHELL_OFFSET_RAD);

// World XZ angle from ARM_PIVOT to PLATTER_CENTER
const BASE_PIVOT_ANGLE = Math.atan2(
  PLATTER_CENTER.z - ARM_PIVOT.z,
  PLATTER_CENTER.x - ARM_PIVOT.x,
);

// Law-of-cosines groove angle picking the front (+Z) side facing the user
function solveGrooveWorldAngle(radius) {
  const r = THREE.MathUtils.clamp(radius, GROOVE_INNER_R - 0.04, GROOVE_OUTER_R + 0.04);
  const cosPhi = THREE.MathUtils.clamp(
    (ARM_PIVOT_TO_CENTER ** 2 + ARM_EFFECTIVE_LEN ** 2 - r ** 2) /
      (2 * ARM_PIVOT_TO_CENTER * ARM_EFFECTIVE_LEN),
    -1,
    1,
  );
  const phi = Math.acos(cosPhi);
  const a1 = BASE_PIVOT_ANGLE - phi;
  const a2 = BASE_PIVOT_ANGLE + phi;
  const z1 = ARM_PIVOT.z + ARM_EFFECTIVE_LEN * Math.sin(a1);
  const z2 = ARM_PIVOT.z + ARM_EFFECTIVE_LEN * Math.sin(a2);
  return z1 >= z2 ? a1 : a2;
}

const ARM_REST_WORLD_ANGLE = 1.53; // Parked cleanly right of platter skirt & left of control plate
const ARM_LIFT_RAD = 0.078; // ~4.47° pitch lift (~0.185 stylus clearance above record surface)
const ARM_REST_LIFT_RAD = 0.0; // Level horizontal poise resting inside U-cradle

// S-curve centerline control points in armPitchGroup local frame (+X forward, +Z left toward platter)
const S_ARM_CONTROL_POINTS = [
  new THREE.Vector3(-0.08, 0.0, 0.0),
  new THREE.Vector3(0.34, 0.0, 0.012),
  new THREE.Vector3(0.82, 0.0, 0.16),
  new THREE.Vector3(1.36, 0.0, -0.04),
  new THREE.Vector3(1.76, 0.0, -0.215),
  new THREE.Vector3(1.96, 0.0, -0.164),
  new THREE.Vector3(COLLAR_LOCAL_X, 0.0, COLLAR_LOCAL_Z),
];

export const TURNTABLE_METRICS = {
  plinthWidth: PLINTH_W,
  plinthHeight: PLINTH_H,
  plinthDepth: PLINTH_D,
  footHeight: FOOT_H,
  plinthTopY: PLINTH_TOP_Y,
  platterCenter: [PLATTER_CENTER.x, PLATTER_CENTER.y, PLATTER_CENTER.z],
  platterOuterRadius: PLATTER_OUTER_R,
  platterTopY: PLATTER_TOP_Y,
  matTopY: MAT_TOP_Y,
  vinylRadius: VINYL_R,
  vinylTopY: VINYL_TOP_Y,
  labelRadius: LABEL_R,
  grooveOuterRadius: GROOVE_OUTER_R,
  grooveInnerRadius: GROOVE_INNER_R,
  armPivot: [ARM_PIVOT.x, ARM_PIVOT.y, ARM_PIVOT.z],
  armPivotToCenter: ARM_PIVOT_TO_CENTER,
  armEffectiveLength: ARM_EFFECTIVE_LEN,
  headshellOffsetRad: HEADSHELL_OFFSET_RAD,
  armRestWorldAngle: ARM_REST_WORLD_ANGLE,
  plateCenter: [PLATE_CENTER.x, PLATE_CENTER.y, PLATE_CENTER.z],
  plateWidth: PLATE_W,
  plateDepth: PLATE_D,
};

function configureTexture(canvas, { isColor = true, wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.ClampToEdgeWrapping, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Custom right-handed planar UV disc geometry with exact vertex tangents (+X tangent, -Z bitangent)
 * so MeshPhysicalMaterial anisotropyMap radial vectors form a clean dual-wing butterfly reflection.
 */
function createVinylDiscGeometry(radius, thickness, innerHoleRadius, radialSegs = 128) {
  const halfT = thickness * 0.5;
  const lipInnerR = radius - 0.028;
  const lipPeakY = halfT + 0.0022;

  const positions = [];
  const normals = [];
  const uvs = [];
  const tangents = [];
  const indices = [];

  const addTopRingVertex = (r, theta, y, ny = 1, nr = 0) => {
    const cx = Math.cos(theta);
    const sz = Math.sin(theta);
    const x = r * cx;
    const z = r * sz;
    positions.push(x, y, z);
    normals.push(nr * cx, ny, nr * sz);
    uvs.push(0.5 + (0.5 * x) / radius, 0.5 - (0.5 * z) / radius);
    // Exact right-handed tangent basis for N=(0,1,0): T=(1,0,0), B=cross(N,T)*1=(0,0,-1)
    tangents.push(1, 0, 0, 1);
  };

  // Rings on top face (spindle hole -> grooved flat -> slight bead edge)
  const rings = [
    { r: innerHoleRadius, y: halfT, ny: 1, nr: 0 },
    { r: 0.48, y: halfT, ny: 1, nr: 0 },
    { r: lipInnerR, y: halfT, ny: 1, nr: 0 },
    { r: radius - 0.012, y: lipPeakY, ny: 0.98, nr: 0.2 },
    { r: radius, y: halfT - 0.004, ny: 0.65, nr: 0.76 },
  ];

  const cols = radialSegs + 1;
  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    for (let s = 0; s <= radialSegs; s++) {
      const theta = (s / radialSegs) * Math.PI * 2;
      addTopRingVertex(ring.r, theta, ring.y, ring.ny, ring.nr);
    }
  }
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = ri * cols + s;
      const b = a + 1;
      const c = (ri + 1) * cols + s;
      const d = c + 1;
      // Right-handed +Y upward winding: (a->b) x (a->c) = (+k) x (+i) = +j
      indices.push(a, b, c, b, d, c);
    }
  }

  // Outer vertical rim skirt
  const skirtStart = positions.length / 3;
  for (let s = 0; s <= radialSegs; s++) {
    const theta = (s / radialSegs) * Math.PI * 2;
    const cx = Math.cos(theta);
    const sz = Math.sin(theta);
    const x = radius * cx;
    const z = radius * sz;
    positions.push(x, halfT - 0.004, z);
    normals.push(cx, 0, sz);
    uvs.push(s / radialSegs, 1);
    tangents.push(-sz, 0, cx, 1);

    positions.push(x, -halfT + 0.003, z);
    normals.push(cx, 0, sz);
    uvs.push(s / radialSegs, 0);
    tangents.push(-sz, 0, cx, 1);
  }
  for (let s = 0; s < radialSegs; s++) {
    const a = skirtStart + s * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Outward radial winding: (a->c) x (a->b) = (+k) x (-j) = +i
    indices.push(a, c, b, c, d, b);
  }

  // Bottom face (visible on translucent amber pressing)
  const botStart = positions.length / 3;
  for (let s = 0; s <= radialSegs; s++) {
    const theta = (s / radialSegs) * Math.PI * 2;
    const cx = Math.cos(theta);
    const sz = Math.sin(theta);
    positions.push(innerHoleRadius * cx, -halfT, innerHoleRadius * sz);
    normals.push(0, -1, 0);
    uvs.push(0.5 + (0.5 * innerHoleRadius * cx) / radius, 0.5 - (0.5 * innerHoleRadius * sz) / radius);
    tangents.push(1, 0, 0, -1);

    positions.push(radius * cx, -halfT + 0.003, radius * sz);
    normals.push(0, -1, 0);
    uvs.push(0.5 + 0.5 * cx, 0.5 - 0.5 * sz);
    tangents.push(1, 0, 0, -1);
  }
  for (let s = 0; s < radialSegs; s++) {
    const a = botStart + s * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Downward -Y winding: (a->b) x (a->c) = (+i) x (+k) = -j
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('tangent', new THREE.Float32BufferAttribute(tangents, 4));
  geo.setIndex(indices);
  return geo;
}

/**
 * Flat annular disc geometry for vinyl paper center label with exact planar UVs.
 */
function createPlanarAnnulusGeometry(innerR, outerR, segs = 96) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let s = 0; s <= segs; s++) {
    const theta = (s / segs) * Math.PI * 2;
    const cx = Math.cos(theta);
    const sz = Math.sin(theta);

    const ix = innerR * cx;
    const iz = innerR * sz;
    positions.push(ix, 0, iz);
    normals.push(0, 1, 0);
    uvs.push(0.5 + (0.5 * ix) / outerR, 0.5 - (0.5 * iz) / outerR);

    const ox = outerR * cx;
    const oz = outerR * sz;
    positions.push(ox, 0, oz);
    normals.push(0, 1, 0);
    uvs.push(0.5 + (0.5 * ox) / outerR, 0.5 - (0.5 * oz) / outerR);
  }

  for (let s = 0; s < segs; s++) {
    const a = s * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Upward +Y winding: (a->c) x (a->b) = (+k) x (+i) = +j
    indices.push(a, c, b, c, d, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Subtle knurled cylindrical surface texture for precision machined dials & feet.
 */
function createKnurlBumpTexture(w = 256, h = 64, ribs = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(120,120,120)';
  ctx.fillRect(0, 0, w, h);
  const step = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * step;
    const g = ctx.createLinearGradient(x, 0, x + step, 0);
    g.addColorStop(0, '#383838');
    g.addColorStop(0.5, '#f0f0f0');
    g.addColorStop(1, '#383838');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, step + 0.4, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function enableShadows(object, cast = true, receive = true) {
  object.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = cast;
      node.receiveShadow = receive;
    }
  });
}

export function createTurntable() {
  const root = new THREE.Group();
  root.name = 'AtelierTurntableRoot';

  const interactiveObjects = [];
  const callbacks = {
    onStylusDown: null,
    onStylusLift: null,
    onArmParked: null,
  };

  // --- Shared Procedural Textures & PBR Materials ---
  const walnutMaps = createWalnutTextures(1024, 707);
  const walnutColorTex = configureTexture(walnutMaps.color, { isColor: true, anisotropy: 12 });
  const walnutBumpTex = configureTexture(walnutMaps.bump, { isColor: false });
  const walnutRoughTex = configureTexture(walnutMaps.roughness, { isColor: false });

  const brushedRadialMaps = createRadialBrushedMetalTextures(512, [216, 213, 206], 313);
  const brushedRadialColor = configureTexture(brushedRadialMaps.color, { isColor: true });
  const brushedRadialRough = configureTexture(brushedRadialMaps.roughness, { isColor: false });

  const brushedDarkMaps = createLinearBrushedMetalTextures(512, 256, [38, 35, 33], 411);
  const brushedDarkColor = configureTexture(brushedDarkMaps.color, { isColor: true });
  const brushedDarkRough = configureTexture(brushedDarkMaps.roughness, { isColor: false });

  const strobeMaps = createStrobeBandTexture(2048, 160);
  const strobeColorTex = configureTexture(strobeMaps.color, { isColor: true, wrapS: THREE.RepeatWrapping });
  const strobeBumpTex = configureTexture(strobeMaps.bump, { isColor: false, wrapS: THREE.RepeatWrapping });
  const strobeRoughTex = configureTexture(strobeMaps.roughness, { isColor: false, wrapS: THREE.RepeatWrapping });

  const rubberMatMaps = createRubberMatTextures(512);
  const rubberMatColor = configureTexture(rubberMatMaps.color, { isColor: true });
  const rubberMatBump = configureTexture(rubberMatMaps.bump, { isColor: false });

  const grooveMaps = createVinylGrooveTextures(1024, 888);
  const grooveNormalTex = configureTexture(grooveMaps.normal, { isColor: false, anisotropy: 16 });
  const grooveRoughTex = configureTexture(grooveMaps.roughness, { isColor: false, anisotropy: 16 });
  const grooveAnisoTex = configureTexture(grooveMaps.anisotropy, { isColor: false, anisotropy: 16 });
  const grooveShadeTex = configureTexture(grooveMaps.shade, { isColor: true, anisotropy: 16 });

  const controlMaps = createControlPlateTexture(512, 1024);
  const controlColorTex = configureTexture(controlMaps.color, { isColor: true, anisotropy: 8 });
  const controlRoughTex = configureTexture(controlMaps.roughness, { isColor: false });

  const nameplateTex = configureTexture(createNameplateTexture(640, 140), { isColor: true });
  const knurlBumpTex = createKnurlBumpTexture(256, 64, 56);

  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutColorTex,
    bumpMap: walnutBumpTex,
    bumpScale: 0.012,
    roughnessMap: walnutRoughTex,
    roughness: 0.85, // multiplied by roughnessMap (~0.34 - 0.56)
    metalness: 0.04,
  });

  const darkAnodizedMat = new THREE.MeshStandardMaterial({
    map: brushedDarkColor,
    roughnessMap: brushedDarkRough,
    roughness: 0.72,
    metalness: 0.82,
    color: 0xffffff,
  });

  const brushedAlumMat = new THREE.MeshStandardMaterial({
    color: 0xd8d5ce,
    roughness: 0.28,
    metalness: 0.90,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf2f0eb,
    roughness: 0.11,
    metalness: 0.98,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a85d,
    roughness: 0.24,
    metalness: 0.92,
  });

  const darkRubberMat = new THREE.MeshStandardMaterial({
    color: 0x191817,
    roughness: 0.92,
    metalness: 0.02,
  });

  const gunmetalKnurlMat = new THREE.MeshStandardMaterial({
    color: 0x353230,
    roughness: 0.42,
    metalness: 0.84,
    bumpMap: knurlBumpTex,
    bumpScale: 0.016,
  });

  const alumKnurlMat = new THREE.MeshStandardMaterial({
    color: 0xd1cec6,
    roughness: 0.30,
    metalness: 0.90,
    bumpMap: knurlBumpTex,
    bumpScale: 0.018,
  });

  // =========================================================================
  // 1. FOUR METALLIC ISOLATION FEET (y = 0 -> 0.28)
  // =========================================================================
  const feetGroup = new THREE.Group();
  feetGroup.name = 'IsolationFeet';

  const footRubberPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.225, 0.0),
    new THREE.Vector2(0.24, 0.012),
    new THREE.Vector2(0.24, 0.045),
    new THREE.Vector2(0.0, 0.045),
  ];
  const footRubberGeo = new THREE.LatheGeometry(footRubberPts, 48);

  const footBodyPts = [
    new THREE.Vector2(0.235, 0.045),
    new THREE.Vector2(0.258, 0.056),
    new THREE.Vector2(0.258, 0.165),
    new THREE.Vector2(0.242, 0.178),
    new THREE.Vector2(0.242, 0.180),
    new THREE.Vector2(0.0, 0.180),
  ];
  const footBodyGeo = new THREE.LatheGeometry(footBodyPts, 48);

  const footBrassPts = [
    new THREE.Vector2(0.242, 0.176),
    new THREE.Vector2(0.268, 0.186),
    new THREE.Vector2(0.268, 0.218),
    new THREE.Vector2(0.248, 0.230),
    new THREE.Vector2(0.0, 0.230),
  ];
  const footBrassGeo = new THREE.LatheGeometry(footBrassPts, 48);

  const footCollarGeo = new THREE.CylinderGeometry(0.215, 0.232, 0.052, 48);

  const footOffsets = [
    [-2.06, -1.36],
    [2.06, -1.36],
    [-2.06, 1.36],
    [2.06, 1.36],
  ];
  for (const [fx, fz] of footOffsets) {
    const foot = new THREE.Group();
    foot.position.set(fx, 0, fz);
    const rubber = new THREE.Mesh(footRubberGeo, darkRubberMat);
    const body = new THREE.Mesh(footBodyGeo, gunmetalKnurlMat);
    const brass = new THREE.Mesh(footBrassGeo, brassMat);
    const collar = new THREE.Mesh(footCollarGeo, darkAnodizedMat);
    collar.position.y = 0.255;
    foot.add(rubber, body, brass, collar);
    feetGroup.add(foot);
  }
  enableShadows(feetGroup, true, true);
  root.add(feetGroup);

  // =========================================================================
  // 2. WALNUT PLINTH, HAIRLINE INLAY, FRONT NAMEPLATE & REAR HI-FI PANEL
  // =========================================================================
  const plinthGroup = new THREE.Group();
  plinthGroup.name = 'WalnutPlinth';

  const plinthGeo = new RoundedBoxGeometry(PLINTH_W, PLINTH_H, PLINTH_D, 5, 0.065);
  const plinthMesh = new THREE.Mesh(plinthGeo, walnutMat);
  plinthMesh.position.y = FOOT_H + PLINTH_H * 0.5;
  plinthGroup.add(plinthMesh);

  // Subtle recessed dark-brass perimeter hairline inlay on the top walnut deck
  const inlayOuterW = PLINTH_W - 0.26;
  const inlayOuterD = PLINTH_D - 0.24;
  const inlayBarT = 0.014;
  const inlayH = 0.005;
  const inlayMat = new THREE.MeshStandardMaterial({
    color: 0xa6834c,
    roughness: 0.36,
    metalness: 0.85,
  });
  const topInlay = new THREE.Group();
  const northBar = new THREE.Mesh(new THREE.BoxGeometry(inlayOuterW, inlayH, inlayBarT), inlayMat);
  northBar.position.set(0, PLINTH_TOP_Y + 0.001, -inlayOuterD * 0.5);
  const southBar = northBar.clone();
  southBar.position.z = inlayOuterD * 0.5;
  const westBar = new THREE.Mesh(new THREE.BoxGeometry(inlayBarT, inlayH, inlayOuterD + inlayBarT), inlayMat);
  westBar.position.set(-inlayOuterW * 0.5, PLINTH_TOP_Y + 0.001, 0);
  const eastBar = westBar.clone();
  eastBar.position.x = inlayOuterW * 0.5;
  topInlay.add(northBar, southBar, westBar, eastBar);
  plinthGroup.add(topInlay);

  // Dark anodized bottom chassis sub-plate (gives clean visual grounding shadow edge)
  const subChassis = new THREE.Mesh(
    new THREE.BoxGeometry(PLINTH_W - 0.32, 0.032, PLINTH_D - 0.32),
    darkAnodizedMat,
  );
  subChassis.position.y = FOOT_H + 0.002;
  plinthGroup.add(subChassis);

  // Etched antique brass front nameplate (aligned under platter axis)
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(PLATTER_CENTER.x, FOOT_H + 0.33, PLINTH_D * 0.5 + 0.009);
  const badgeBacking = new THREE.Mesh(
    new THREE.BoxGeometry(1.30, 0.285, 0.022),
    new THREE.MeshStandardMaterial({ color: 0x3b2a14, roughness: 0.38, metalness: 0.82 }),
  );
  const badgeFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.24, 0.258),
    new THREE.MeshStandardMaterial({
      map: nameplateTex,
      roughness: 0.36,
      metalness: 0.42,
      emissive: 0x452f14,
      emissiveIntensity: 0.28,
    }),
  );
  badgeFace.position.z = 0.012;
  badgeGroup.add(badgeBacking, badgeFace);
  // 4 tiny corner brass pins
  const pinGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12);
  pinGeo.rotateX(Math.PI * 0.5);
  for (const [px, py] of [[-0.58, 0.098], [0.58, 0.098], [-0.58, -0.098], [0.58, -0.098]]) {
    const pin = new THREE.Mesh(pinGeo, brassMat);
    pin.position.set(px, py, 0.013);
    badgeGroup.add(pin);
  }
  plinthGroup.add(badgeGroup);

  // Rear Hi-Fi I/O panel (gold/red/white RCA jacks, brass ground screw, power socket & cord, hinge brackets)
  const rearGroup = new THREE.Group();
  rearGroup.name = 'RearPanel';
  const rearZ = -PLINTH_D * 0.5;
  const jackPlate = new THREE.Mesh(
    new RoundedBoxGeometry(1.86, 0.36, 0.024, 2, 0.008),
    darkAnodizedMat,
  );
  jackPlate.position.set(0.05, FOOT_H + 0.32, rearZ - 0.006);
  rearGroup.add(jackPlate);

  // RCA phono jacks (L white, R red)
  const makeRcaJack = (x, insulatorColor) => {
    const jack = new THREE.Group();
    jack.position.set(x, FOOT_H + 0.32, rearZ - 0.02);
    const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.028, 6), brassMat);
    hexNut.rotation.x = Math.PI * 0.5;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.048, 0.058, 24),
      new THREE.MeshStandardMaterial({ color: insulatorColor, roughness: 0.42, metalness: 0.1 }),
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.z = -0.032;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 24), brassMat);
    sleeve.rotation.x = Math.PI * 0.5;
    sleeve.position.z = -0.068;
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.034, 16), darkRubberMat);
    hole.rotation.x = Math.PI * 0.5;
    hole.position.z = -0.07;
    jack.add(hexNut, collar, sleeve, hole);
    return jack;
  };
  rearGroup.add(makeRcaJack(-0.56, 0xf2ece0)); // L (White)
  rearGroup.add(makeRcaJack(-0.34, 0xb8352a)); // R (Red)

  // Brass grounding thumbscrew (GND)
  const gndGroup = new THREE.Group();
  gndGroup.position.set(-0.04, FOOT_H + 0.32, rearZ - 0.02);
  const gndStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 16), brassMat);
  gndStem.rotation.x = Math.PI * 0.5;
  gndStem.position.z = -0.028;
  const gndKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.036, 24), brassMat);
  gndKnob.rotation.x = Math.PI * 0.5;
  gndKnob.position.z = -0.062;
  gndGroup.add(gndStem, gndKnob);
  rearGroup.add(gndGroup);

  // IEC recessed power socket & molded cord tail descending softly onto table
  const iecHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.21, 0.04),
    darkRubberMat,
  );
  iecHousing.position.set(0.58, FOOT_H + 0.32, rearZ - 0.02);
  rearGroup.add(iecHousing);
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.58, FOOT_H + 0.31, rearZ - 0.035),
    new THREE.Vector3(0.58, FOOT_H + 0.22, rearZ - 0.22),
    new THREE.Vector3(0.55, 0.055, rearZ - 0.42),
    new THREE.Vector3(0.32, 0.028, rearZ - 0.95),
    new THREE.Vector3(-0.08, 0.028, rearZ - 1.55),
  ]);
  const powerCord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 32, 0.026, 12, false), darkRubberMat);
  rearGroup.add(powerCord);

  // 2 brushed aluminum dust-cover hinge brackets on the rear wall
  for (const hx of [-1.72, 1.72]) {
    const hinge = new THREE.Group();
    hinge.position.set(hx, FOOT_H + 0.54, rearZ - 0.015);
    const backPlate = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.20, 0.035, 2, 0.008), brushedAlumMat);
    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.34, 24), darkAnodizedMat);
    knuckle.rotation.z = Math.PI * 0.5;
    knuckle.position.set(0, 0.11, -0.028);
    const hingeTab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.085, 0.04), brushedAlumMat);
    hingeTab.position.set(0, 0.135, -0.002);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 12), chromeMat);
    pin.rotation.z = Math.PI * 0.5;
    pin.position.set(0, 0.11, -0.028);
    hinge.add(backPlate, knuckle, hingeTab, pin);
    rearGroup.add(hinge);
  }
  plinthGroup.add(rearGroup);

  // Recessed 45 RPM brass adapter puck on back-left walnut deck corner
  const puckWell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.225, 0.008, 36),
    darkAnodizedMat,
  );
  puckWell.position.set(-2.14, PLINTH_TOP_Y + 0.002, -1.32);
  plinthGroup.add(puckWell);

  const puckShape = new THREE.Shape();
  puckShape.absarc(0, 0, 0.195, 0, Math.PI * 2, false);
  const puckHole = new THREE.Path();
  puckHole.absarc(0, 0, 0.055, 0, Math.PI * 2, true);
  puckShape.holes.push(puckHole);
  const puckGeo = new THREE.ExtrudeGeometry(puckShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 48,
  });
  puckGeo.rotateX(-Math.PI * 0.5);
  const adapterPuck = new THREE.Mesh(puckGeo, brassMat);
  adapterPuck.position.set(-2.14, PLINTH_TOP_Y + 0.016, -1.32);
  plinthGroup.add(adapterPuck);

  enableShadows(plinthGroup, true, true);
  root.add(plinthGroup);

  // =========================================================================
  // 3. STROBE ILLUMINATOR DOME (casting real amber glow onto spinning dots)
  // =========================================================================
  const strobePos = new THREE.Vector3(-1.92, PLINTH_TOP_Y, 1.09);
  const strobeAngleToCenter = Math.atan2(PLATTER_CENTER.z - strobePos.z, PLATTER_CENTER.x - strobePos.x);
  const strobeTower = new THREE.Group();
  strobeTower.name = 'StrobeIlluminator';
  strobeTower.position.copy(strobePos);
  strobeTower.rotation.y = -strobeAngleToCenter; // local +X faces directly toward platter skirt

  const strobeBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.132, 0.105, 32),
    darkAnodizedMat,
  );
  strobeBase.position.y = 0.052;
  const strobeCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.115, 0.045, 32),
    brushedAlumMat,
  );
  strobeCap.position.y = 0.125;
  const strobeLensMat = new THREE.MeshStandardMaterial({
    color: 0xff9a3d,
    emissive: 0xff6e18,
    emissiveIntensity: 2.2,
    roughness: 0.25,
    metalness: 0.1,
  });
  const strobeLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.055, 0.068),
    strobeLensMat,
  );
  strobeLens.position.set(0.098, 0.088, 0);
  strobeTower.add(strobeBase, strobeCap, strobeLens);
  enableShadows(strobeTower, true, true);
  root.add(strobeTower);

  const strobeLight = new THREE.PointLight(0xff7a22, 0.85, 2.1, 2.0);
  strobeLight.position.set(
    strobePos.x + Math.cos(strobeAngleToCenter) * 0.16,
    PLINTH_TOP_Y + 0.092,
    strobePos.z + Math.sin(strobeAngleToCenter) * 0.16,
  );
  root.add(strobeLight);

  // =========================================================================
  // 4. PLATTER ASSEMBLY & STROBE SKIRT (rotating around Y)
  // =========================================================================
  const platterUnderRing = new THREE.Mesh(
    new THREE.CylinderGeometry(PLATTER_OUTER_R - 0.16, PLATTER_OUTER_R - 0.12, 0.028, 72),
    darkRubberMat,
  );
  platterUnderRing.position.set(PLATTER_CENTER.x, PLINTH_TOP_Y + 0.012, PLATTER_CENTER.z);
  platterUnderRing.receiveShadow = true;
  root.add(platterUnderRing);

  const platterGroup = new THREE.Group();
  platterGroup.name = 'PlatterAssembly';
  platterGroup.position.set(PLATTER_CENTER.x, 0, PLATTER_CENTER.z);

  // Outer machined strobe skirt cylinder (wrapS = RepeatWrapping around full circumference)
  const skirtH = 0.156;
  const skirtGeo = new THREE.CylinderGeometry(PLATTER_OUTER_R, PLATTER_OUTER_R, skirtH, 128, 1, true);
  const skirtMat = new THREE.MeshStandardMaterial({
    map: strobeColorTex,
    bumpMap: strobeBumpTex,
    bumpScale: 0.018,
    roughnessMap: strobeRoughTex,
    roughness: 0.85,
    metalness: 0.82,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.y = PLATTER_BOTTOM_Y + skirtH * 0.5;
  platterGroup.add(skirtMesh);

  // Stepped Lathe platter body + top radial brushed rim bevel
  const platterProfile = [
    new THREE.Vector2(0.0, PLATTER_BOTTOM_Y),
    new THREE.Vector2(PLATTER_OUTER_R - 0.004, PLATTER_BOTTOM_Y),
    new THREE.Vector2(PLATTER_OUTER_R - 0.004, PLATTER_BOTTOM_Y + skirtH),
    new THREE.Vector2(PLATTER_OUTER_R, PLATTER_BOTTOM_Y + skirtH),
    new THREE.Vector2(PLATTER_OUTER_R - 0.028, PLATTER_TOP_Y),
    new THREE.Vector2(0.0, PLATTER_TOP_Y),
  ];
  const platterBodyGeo = new THREE.LatheGeometry(platterProfile, 96);
  const platterBodyMat = new THREE.MeshStandardMaterial({
    map: brushedRadialColor,
    roughnessMap: brushedRadialRough,
    roughness: 0.65,
    metalness: 0.92,
  });
  const platterBodyMesh = new THREE.Mesh(platterBodyGeo, platterBodyMat);
  platterGroup.add(platterBodyMesh);

  // Ribbed dark anti-static rubber turntable mat
  const matGeo = new THREE.CylinderGeometry(1.458, 1.468, MAT_THICKNESS, 96);
  const rubberMatTopMaterial = new THREE.MeshStandardMaterial({
    map: rubberMatColor,
    bumpMap: rubberMatBump,
    bumpScale: 0.012,
    roughness: 0.94,
    metalness: 0.04,
  });
  const rubberMatSideMat = darkRubberMat;
  const matMesh = new THREE.Mesh(matGeo, [rubberMatSideMat, rubberMatTopMaterial, rubberMatSideMat]);
  matMesh.position.y = PLATTER_TOP_Y + MAT_THICKNESS * 0.5;
  platterGroup.add(matMesh);

  // Brushed brass inner flange collar & steel center spindle
  const spindleCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.088, 0.026, 32),
    brassMat,
  );
  spindleCollar.position.y = VINYL_TOP_Y + 0.004;
  platterGroup.add(spindleCollar);

  const spindlePts = [
    new THREE.Vector2(0.0, PLATTER_TOP_Y),
    new THREE.Vector2(0.036, PLATTER_TOP_Y),
    new THREE.Vector2(0.036, VINYL_TOP_Y + 0.112),
    new THREE.Vector2(0.026, VINYL_TOP_Y + 0.138),
    new THREE.Vector2(0.0, VINYL_TOP_Y + 0.146),
  ];
  const spindleMesh = new THREE.Mesh(new THREE.LatheGeometry(spindlePts, 32), chromeMat);
  platterGroup.add(spindleMesh);

  // --- Vinyl Record Group (sits on top of mat inside platterGroup so it spins identically) ---
  const vinylGroup = new THREE.Group();
  vinylGroup.name = 'VinylRecord';
  const vinylRestY = MAT_TOP_Y + VINYL_THICKNESS * 0.5; // 1.167 -> top sits at exactly 1.180
  vinylGroup.position.y = vinylRestY;

  const vinylGeo = createVinylDiscGeometry(VINYL_R, VINYL_THICKNESS, 0.041, 144);
  const vinylMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(VINYL_EDITIONS.classic.vinylBase),
    map: grooveShadeTex,
    normalMap: grooveNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: grooveRoughTex,
    roughness: VINYL_EDITIONS.classic.roughness,
    metalness: VINYL_EDITIONS.classic.metalness,
    clearcoat: VINYL_EDITIONS.classic.clearcoat,
    clearcoatRoughness: VINYL_EDITIONS.classic.clearcoatRoughness,
    anisotropy: VINYL_EDITIONS.classic.anisotropy,
    anisotropyMap: grooveAnisoTex,
    reflectivity: 0.92,
    ior: 1.54,
    transparent: false,
    opacity: 1.0,
  });
  const vinylMesh = new THREE.Mesh(vinylGeo, vinylMat);
  vinylGroup.add(vinylMesh);

  // Raised vintage paper center label
  const labelGeo = createPlanarAnnulusGeometry(0.041, LABEL_R, 96);
  let labelTex = configureTexture(createRecordLabelTexture('classic', null, 512), { isColor: true, anisotropy: 8 });
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTex,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.y = VINYL_THICKNESS * 0.5 + 0.0018;
  vinylGroup.add(labelMesh);

  platterGroup.add(vinylGroup);
  enableShadows(platterGroup, true, true);
  // Prevent self-shadow acne across ultra-thin vinyl disc / label seam while keeping tonearm shadow crisp
  vinylMesh.castShadow = false;
  vinylMesh.receiveShadow = true;
  labelMesh.castShadow = false;
  labelMesh.receiveShadow = true;
  root.add(platterGroup);

  // =========================================================================
  // 5. RIGHT-SIDE CONTROL PLATE & 3 INTERACTIVE PHYSICAL CONTROLS
  // =========================================================================
  const controlPlateGroup = new THREE.Group();
  controlPlateGroup.name = 'ControlPlate';
  controlPlateGroup.position.copy(PLATE_CENTER);

  const plateSideMat = darkAnodizedMat;
  const plateTopMat = new THREE.MeshStandardMaterial({
    map: controlColorTex,
    roughnessMap: controlRoughTex,
    roughness: 0.62,
    metalness: 0.78,
  });
  const plateBody = new THREE.Mesh(
    new THREE.BoxGeometry(PLATE_W, PLATE_THICKNESS, PLATE_D),
    [plateSideMat, plateSideMat, plateTopMat, plateSideMat, plateSideMat, plateSideMat],
  );
  plateBody.position.y = PLATE_THICKNESS * 0.5;
  controlPlateGroup.add(plateBody);

  // Thin chamfered brass surround bezel
  const bezelFrame = new THREE.Mesh(
    new THREE.BoxGeometry(PLATE_W + 0.032, PLATE_THICKNESS * 0.52, PLATE_D + 0.032),
    brassMat,
  );
  bezelFrame.position.y = PLATE_THICKNESS * 0.25;
  controlPlateGroup.add(bezelFrame);

  // 4 tiny machined corner screws matching silkscreen positions
  const screwGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.01, 14);
  const sxOff = PLATE_W * 0.5 - (36 / 512) * PLATE_W;
  const szOff = PLATE_D * 0.5 - (36 / 1024) * PLATE_D;
  for (const [cx, cz] of [[-sxOff, -szOff], [sxOff, -szOff], [-sxOff, szOff], [sxOff, szOff]]) {
    const screw = new THREE.Mesh(screwGeo, brushedAlumMat);
    screw.position.set(cx, PLATE_THICKNESS + 0.003, cz);
    controlPlateGroup.add(screw);
  }

  const plateSurfaceY = PLATE_THICKNESS;

  // Helper for hover ring glow
  const makeGlowRing = (innerR, outerR) =>
    new THREE.Mesh(
      new THREE.RingGeometry(innerR, outerR, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffc670,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

  // --- Control 1: POWER / PLAY chrome toggle bat switch (canvas y = 0.20) ---
  const powerLocalZ = (0.20 - 0.5) * PLATE_D;
  const powerGroup = new THREE.Group();
  powerGroup.name = 'PowerToggleControl';
  powerGroup.position.set(0, plateSurfaceY, powerLocalZ);

  const powerNut = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.024, 6), brassMat);
  powerNut.position.y = 0.012;
  const powerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.042, 24), alumKnurlMat);
  powerCollar.position.y = 0.032;
  powerGroup.add(powerNut, powerCollar);

  const powerLeverPivot = new THREE.Group();
  powerLeverPivot.position.y = 0.042;
  const batPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.016, 0.0),
    new THREE.Vector2(0.026, 0.145),
    new THREE.Vector2(0.032, 0.175),
    new THREE.Vector2(0.024, 0.198),
    new THREE.Vector2(0.0, 0.205),
  ];
  const powerBat = new THREE.Mesh(new THREE.LatheGeometry(batPts, 24), chromeMat);
  powerLeverPivot.add(powerBat);
  powerGroup.add(powerLeverPivot);

  // Amber Power LED indicator right next to toggle
  const powerLedMat = new THREE.MeshStandardMaterial({
    color: 0x5c361a,
    emissive: 0xff922b,
    emissiveIntensity: 0.05,
    roughness: 0.25,
    metalness: 0.1,
  });
  const powerLedBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.014, 20), brassMat);
  powerLedBezel.position.set(0.195, 0.007, 0);
  const powerLedBulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), powerLedMat);
  powerLedBulb.position.set(0.195, 0.013, 0);
  powerGroup.add(powerLedBezel, powerLedBulb);

  const powerHoverRing = makeGlowRing(0.088, 0.118);
  powerHoverRing.rotation.x = -Math.PI * 0.5;
  powerHoverRing.position.y = 0.003;
  powerGroup.add(powerHoverRing);

  const powerHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.24, 0.22),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  powerHit.position.y = 0.11;
  powerHit.userData.controlId = 'power';
  powerGroup.add(powerHit);
  interactiveObjects.push(powerHit);
  controlPlateGroup.add(powerGroup);

  // --- Control 2: RPM Speed Selector (33⅓ / 45, canvas y = 0.47) ---
  const rpmLocalZ = (0.47 - 0.5) * PLATE_D;
  const rpmGroup = new THREE.Group();
  rpmGroup.name = 'RpmSelectorControl';
  rpmGroup.position.set(0, plateSurfaceY, rpmLocalZ);

  const rpmSlotBase = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 0.024, 0.105, 2, 0.01),
    darkRubberMat,
  );
  rpmSlotBase.position.y = 0.012;
  const rpmSlotFrame = new THREE.Mesh(
    new RoundedBoxGeometry(0.275, 0.014, 0.135, 2, 0.006),
    brassMat,
  );
  rpmSlotFrame.position.y = 0.007;
  rpmGroup.add(rpmSlotFrame, rpmSlotBase);

  const rpmSlider = new THREE.Mesh(
    new RoundedBoxGeometry(0.095, 0.068, 0.082, 3, 0.012),
    alumKnurlMat,
  );
  rpmSlider.position.set(-0.056, 0.044, 0);
  const rpmNotch = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.052), brassMat);
  rpmNotch.position.y = 0.036;
  rpmSlider.add(rpmNotch);
  rpmGroup.add(rpmSlider);

  // Left (33⅓) and Right (45) speed indicator LEDs
  const led33Mat = new THREE.MeshStandardMaterial({
    color: 0xffaa44,
    emissive: 0xff922b,
    emissiveIntensity: 2.0,
    roughness: 0.25,
  });
  const led45Mat = new THREE.MeshStandardMaterial({
    color: 0x4b2e16,
    emissive: 0xff922b,
    emissiveIntensity: 0.04,
    roughness: 0.25,
  });
  const led33 = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), led33Mat);
  led33.position.set(-0.21, 0.009, 0.072);
  const led45 = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), led45Mat);
  led45.position.set(0.21, 0.009, 0.072);
  rpmGroup.add(led33, led45);

  const rpmHoverRing = makeGlowRing(0.145, 0.175);
  rpmHoverRing.rotation.x = -Math.PI * 0.5;
  rpmHoverRing.scale.set(1.12, 0.68, 1);
  rpmHoverRing.position.y = 0.003;
  rpmGroup.add(rpmHoverRing);

  const rpmHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.11, 0.20),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  rpmHit.position.y = 0.05;
  rpmHit.userData.controlId = 'rpm';
  rpmGroup.add(rpmHit);
  interactiveObjects.push(rpmHit);
  controlPlateGroup.add(rpmGroup);

  // --- Control 3: Rotary Volume Potentiometer Knob (canvas y = 0.78) ---
  const volLocalZ = (0.78 - 0.5) * PLATE_D;
  const volGroup = new THREE.Group();
  volGroup.name = 'VolumeKnobControl';
  volGroup.position.set(0, plateSurfaceY, volLocalZ);

  const volBaseSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.168, 0.022, 48), darkAnodizedMat);
  volBaseSkirt.position.y = 0.011;
  volGroup.add(volBaseSkirt);

  const volKnobPivot = new THREE.Group();
  volKnobPivot.position.y = 0.022;

  const volBrassRing = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.140, 0.024, 48), brassMat);
  volBrassRing.position.y = 0.012;
  const volCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.128, 0.148, 48), alumKnurlMat);
  volCylinder.position.y = 0.098;
  const volTopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.116, 0.018, 48), darkAnodizedMat);
  volTopCap.position.y = 0.175;
  // Crisp white/ivory pointer notch oriented at 12 o'clock (-Z local) flush along tapered skirt
  const volPointerTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.015, 0.010, 0.092),
    new THREE.MeshStandardMaterial({ color: 0xfaf0dc, emissive: 0xffe0aa, emissiveIntensity: 0.22, roughness: 0.38 }),
  );
  volPointerTop.position.set(0, 0.184, -0.062);
  const volPointerSide = new THREE.Mesh(
    new THREE.BoxGeometry(0.015, 0.132, 0.010),
    new THREE.MeshStandardMaterial({ color: 0xfaf0dc, emissive: 0xffe0aa, emissiveIntensity: 0.16, roughness: 0.38 }),
  );
  volPointerSide.position.set(0, 0.104, -0.121);
  volPointerSide.rotation.x = Math.atan2(0.010, 0.148);
  volKnobPivot.add(volBrassRing, volCylinder, volTopCap, volPointerTop, volPointerSide);
  volGroup.add(volKnobPivot);

  const volHoverRing = makeGlowRing(0.178, 0.212);
  volHoverRing.rotation.x = -Math.PI * 0.5;
  volHoverRing.position.y = 0.003;
  volGroup.add(volHoverRing);

  const volHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.175, 0.20, 24),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  volHit.position.y = 0.10;
  volHit.userData.controlId = 'volume';
  volGroup.add(volHit);
  interactiveObjects.push(volHit);
  controlPlateGroup.add(volGroup);

  enableShadows(controlPlateGroup, true, true);
  // Keep invisible raycast hit meshes out of shadow map
  powerHit.castShadow = false;
  rpmHit.castShadow = false;
  volHit.castShadow = false;
  powerHoverRing.castShadow = false;
  rpmHoverRing.castShadow = false;
  volHoverRing.castShadow = false;
  root.add(controlPlateGroup);

  // =========================================================================
  // 6. ARTICULATED S-SHAPED MECHANICAL TONEARM
  // =========================================================================
  const tonearmStation = new THREE.Group();
  tonearmStation.name = 'TonearmStation';
  tonearmStation.position.set(ARM_PIVOT.x, PLINTH_TOP_Y, ARM_PIVOT.z);

  // Gimbal base pedestal (LatheGeometry rising cleanly to pivot assembly)
  const basePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.355, 0.0),
    new THREE.Vector2(0.345, 0.048),
    new THREE.Vector2(0.305, 0.072),
    new THREE.Vector2(0.305, 0.175),
    new THREE.Vector2(0.245, 0.205),
    new THREE.Vector2(0.228, 0.268),
    new THREE.Vector2(0.165, 0.295),
    new THREE.Vector2(0.165, 0.345),
    new THREE.Vector2(0.0, 0.345),
  ];
  const gimbalBaseMesh = new THREE.Mesh(new THREE.LatheGeometry(basePts, 64), darkAnodizedMat);
  tonearmStation.add(gimbalBaseMesh);

  // Machined aluminum height adjustment ring & brass trim collar
  const vtaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.312, 0.312, 0.036, 48), alumKnurlMat);
  vtaRing.position.y = 0.115;
  const vtaBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.258, 0.018, 48), brassMat);
  vtaBrass.position.y = 0.205;
  tonearmStation.add(vtaRing, vtaBrass);

  // Anti-skate dial on side of gimbal base
  const antiSkateGroup = new THREE.Group();
  antiSkateGroup.position.set(0.255, 0.158, 0.19);
  antiSkateGroup.rotation.y = -0.65;
  const antiDial = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.034, 24), gunmetalKnurlMat);
  const antiTick = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.01, 0.042),
    new THREE.MeshStandardMaterial({ color: 0xe6c896, roughness: 0.4 }),
  );
  antiTick.position.set(0, 0.016, 0.022);
  antiSkateGroup.add(antiDial, antiTick);
  tonearmStation.add(antiSkateGroup);

  // Cueing lift lever & curved rubber arm-lift rest arc spanning arm sweep [1.45..2.55] rad
  const cueArcStart = 1.44;
  const cueArcLen = 1.12;
  const cueMidAngle = cueArcStart + cueArcLen * 0.5;
  const cueBar = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.012, 12, 32, cueArcLen),
    darkRubberMat,
  );
  cueBar.rotation.order = 'XYZ';
  cueBar.rotation.z = cueArcStart;
  cueBar.rotation.x = Math.PI * 0.5;
  cueBar.position.set(0, 0.482, 0);
  const cuePillar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.255, 16), chromeMat);
  cuePillar.position.set(0.36 * Math.cos(cueMidAngle), 0.355, 0.36 * Math.sin(cueMidAngle));
  const cueLever = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 12), brushedAlumMat);
  cueLever.rotation.x = 0.65;
  cueLever.rotation.z = -0.45;
  cueLever.position.set(0.26, 0.24, 0.25);
  tonearmStation.add(cueBar, cuePillar, cueLever);

  // Yaw rotating group centered at exact ARM_PIVOT height (local y = ARM_PIVOT.y - PLINTH_TOP_Y = 0.54)
  const armYawGroup = new THREE.Group();
  armYawGroup.name = 'ArmYawGroup';
  armYawGroup.position.set(0, ARM_PIVOT.y - PLINTH_TOP_Y, 0);

  // Twin-fork machined aluminum yoke hugging the arm pitch pivot
  const yokeBridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.29), brushedAlumMat);
  yokeBridge.position.set(0, -0.175, 0);
  const leftArmFork = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.245, 0.042, 2, 0.01), brushedAlumMat);
  leftArmFork.position.set(0, -0.055, 0.132);
  const rightArmFork = leftArmFork.clone();
  rightArmFork.position.z = -0.132;
  // Brass gimbal pivot bearing cap screws
  const capGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.028, 24);
  capGeo.rotateX(Math.PI * 0.5);
  const leftCap = new THREE.Mesh(capGeo, brassMat);
  leftCap.position.set(0, 0, 0.156);
  const rightCap = leftCap.clone();
  rightCap.position.z = -0.156;
  const topYokeArch = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.022, 12, 24, Math.PI), brushedAlumMat);
  topYokeArch.rotation.y = Math.PI * 0.5;
  topYokeArch.position.set(0, 0.02, 0);
  armYawGroup.add(yokeBridge, leftArmFork, rightArmFork, leftCap, rightCap, topYokeArch);

  // Pitch group (rotation.z > 0 lifts the front headshell UP cleanly!)
  const armPitchGroup = new THREE.Group();
  armPitchGroup.name = 'ArmPitchGroup';

  // Gimbal central pivot block
  const pivotHub = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.23, 24), darkAnodizedMat);
  pivotHub.rotation.x = Math.PI * 0.5;
  armPitchGroup.add(pivotHub);

  // Rear straight shaft + knurled counterweight + brass tracking force dial ring
  const rearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 24), chromeMat);
  rearShaft.rotation.z = Math.PI * 0.5;
  rearShaft.position.set(-0.31, 0, 0);
  const weightBody = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.26, 36), gunmetalKnurlMat);
  weightBody.rotation.z = Math.PI * 0.5;
  weightBody.position.set(-0.42, 0, 0);
  const weightRing = new THREE.Mesh(new THREE.CylinderGeometry(0.130, 0.130, 0.048, 36), brassMat);
  weightRing.rotation.z = Math.PI * 0.5;
  weightRing.position.set(-0.29, 0, 0);
  const weightCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.036, 24), darkAnodizedMat);
  weightCap.rotation.z = Math.PI * 0.5;
  weightCap.position.set(-0.565, 0, 0);
  armPitchGroup.add(rearShaft, weightBody, weightRing, weightCap);

  // S-shaped chrome arm tube
  const sArmCurve = new THREE.CatmullRomCurve3(S_ARM_CONTROL_POINTS, false, 'centripetal', 0.5);
  const sArmTube = new THREE.Mesh(
    new THREE.TubeGeometry(sArmCurve, 64, 0.025, 20, false),
    chromeMat,
  );
  armPitchGroup.add(sArmTube);

  // Headshell assembly mounted at COLLAR_LOCAL_X/Z angled -0.375 rad so cartridge sits dead tangent!
  const headshellGroup = new THREE.Group();
  headshellGroup.name = 'HeadshellAssembly';
  headshellGroup.position.set(COLLAR_LOCAL_X, 0, COLLAR_LOCAL_Z);
  headshellGroup.rotation.y = -HEADSHELL_OFFSET_RAD;

  // Machined knurled locking collar
  const lockCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.068, 24), alumKnurlMat);
  lockCollar.rotation.z = Math.PI * 0.5;
  lockCollar.position.set(0.012, 0, 0);
  headshellGroup.add(lockCollar);

  // Slotted brushed-dark headshell body
  const shellBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.285, 0.034, 0.132, 2, 0.008),
    darkAnodizedMat,
  );
  shellBody.position.set(0.185, 0.004, 0);
  const shellRim = new THREE.Mesh(
    new RoundedBoxGeometry(0.275, 0.012, 0.138, 2, 0.004),
    brushedAlumMat,
  );
  shellRim.position.set(0.185, 0.018, 0);
  headshellGroup.add(shellBody, shellRim);

  // Curved chrome finger-lift tab extending outward right (-Z in headshell frame)
  const liftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.006, -0.055),
    new THREE.Vector3(0.24, 0.014, -0.145),
    new THREE.Vector3(0.225, 0.048, -0.178),
  ]);
  const fingerLift = new THREE.Mesh(new THREE.TubeGeometry(liftCurve, 16, 0.0085, 10, false), chromeMat);
  headshellGroup.add(fingerLift);

  // Vintage brass & amber phono cartridge suspended cleanly under the headshell
  const cartBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.185, 0.135, 0.106, 2, 0.01),
    brassMat,
  );
  cartBody.position.set(0.215, -0.082, 0);
  const cartFace = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.115, 0.098),
    new THREE.MeshStandardMaterial({ color: 0xb85e2a, roughness: 0.35, metalness: 0.3 }),
  );
  cartFace.position.set(0.302, -0.095, 0);
  const stylusHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.068, 0.088),
    new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.55, metalness: 0.2 }),
  );
  stylusHousing.position.set(0.268, -0.165, 0);
  headshellGroup.add(cartBody, cartFace, stylusHousing);

  // Tiny colored cartridge lead wires (red/white/green/blue hint)
  const leadColors = [0xc94235, 0xe8e2d8, 0x3f8f5c, 0x3a6aa8];
  leadColors.forEach((col, i) => {
    const lz = -0.036 + i * 0.024;
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.088, 6),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }),
    );
    wire.rotation.z = Math.PI * 0.5;
    wire.position.set(0.085, -0.044, lz);
    headshellGroup.add(wire);
  });

  // Fine aluminum cantilever descending precisely to stylus tip at (HEADSHELL_LEN, STYLUS_LOCAL_DROP, 0)
  const cantCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.282, -0.195, 0),
    new THREE.Vector3(HEADSHELL_LEN, STYLUS_LOCAL_DROP + 0.016, 0),
  ]);
  const cantilever = new THREE.Mesh(new THREE.TubeGeometry(cantCurve, 8, 0.0045, 8, false), brushedAlumMat);
  const stylusTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.008, 0.022, 6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd6a0, emissiveIntensity: 0.45, roughness: 0.1, metalness: 0.6 }),
  );
  stylusTip.rotation.x = Math.PI;
  stylusTip.position.set(HEADSHELL_LEN, STYLUS_LOCAL_DROP + 0.011, 0);
  headshellGroup.add(cantilever, stylusTip);

  // Exact stylus tip marker node for real-time world coordinate verification
  const stylusTipAnchor = new THREE.Object3D();
  stylusTipAnchor.position.set(HEADSHELL_LEN, STYLUS_LOCAL_DROP, 0);
  headshellGroup.add(stylusTipAnchor);

  armPitchGroup.add(headshellGroup);
  armYawGroup.add(armPitchGroup);
  tonearmStation.add(armYawGroup);
  enableShadows(tonearmStation, true, true);
  root.add(tonearmStation);

  // --- Tonearm Rest Cradle calibrated strictly to exact S-curve centerline at PARKED state ---
  const cradleLocalPt = sArmCurve.getPointAt(0.66); // ~halfway-to-headshell balanced support
  const cosR = Math.cos(ARM_REST_WORLD_ANGLE);
  const sinR = Math.sin(ARM_REST_WORLD_ANGLE);
  // Transform local (x, z) inside armYawGroup (rotY = -ARM_REST_WORLD_ANGLE) into world XZ
  const cradleWorldX = ARM_PIVOT.x + cradleLocalPt.x * cosR - cradleLocalPt.z * sinR;
  const cradleWorldZ = ARM_PIVOT.z + cradleLocalPt.x * sinR + cradleLocalPt.z * cosR;
  const armBottomAtCradleY = ARM_PIVOT.y - 0.025; // bottom underside of radius-0.025 tube

  const cradleGroup = new THREE.Group();
  cradleGroup.name = 'TonearmRestCradle';
  cradleGroup.position.set(cradleWorldX, PLINTH_TOP_Y, cradleWorldZ);
  cradleGroup.rotation.y = -ARM_REST_WORLD_ANGLE;

  const cradleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.036, 24), darkAnodizedMat);
  cradleBase.position.y = 0.018;
  const pillarH = armBottomAtCradleY - PLINTH_TOP_Y - 0.024;
  const cradlePillar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, pillarH, 24), brushedAlumMat);
  cradlePillar.position.y = 0.024 + pillarH * 0.5;
  // U-shaped rubber fork saddle cupping the arm tube bottom cleanly
  const forkY = armBottomAtCradleY - PLINTH_TOP_Y;
  const forkCross = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.024, 0.108), darkRubberMat);
  forkCross.position.y = forkY - 0.012;
  const forkLeft = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.078, 0.024), darkRubberMat);
  forkLeft.position.set(0, forkY + 0.028, 0.044);
  const forkRight = forkLeft.clone();
  forkRight.position.z = -0.044;
  const forkClip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.082), brassMat);
  forkClip.position.set(0, forkY + 0.064, -0.012);
  cradleGroup.add(cradleBase, cradlePillar, forkCross, forkLeft, forkRight, forkClip);
  enableShadows(cradleGroup, true, true);
  root.add(cradleGroup);

  // Reference anchor right on the tube center above the cradle (for crisp verification)
  const cradleAnchor = new THREE.Object3D();
  cradleAnchor.position.set(cradleLocalPt.x, cradleLocalPt.y, cradleLocalPt.z);
  armPitchGroup.add(cradleAnchor);

  const cradleExpectedWorld = new THREE.Vector3(cradleWorldX, ARM_PIVOT.y, cradleWorldZ);

  // =========================================================================
  // 7. RUNTIME STATE MACHINE, CONTROLS & ANIMATION UPDATE
  // =========================================================================
  let isPlaying = false;
  let rpm = 33; // 33 (33⅓) or 45
  let volume = 0.68;
  let editionId = 'classic';
  let customInfo = null;
  let progress = 0; // 0 (outer groove) -> 1 (inner groove)
  let hoveredControl = null;

  let platterAngle = 0;
  let platterSpeed = 0; // rad/s (signed: negative moves clockwise from above)

  // Mechanical control spring interpolation states
  let leverAngle = 0.42; // +0.42 STOP (down/front), -0.42 START (up/back)
  let sliderX = -0.056; // -0.056 (33⅓), +0.056 (45)
  let knobAngle = (0.5 - volume) * Math.PI * 1.5;

  // Tonearm kinematic state machine
  // PARKED -> LIFTING_FROM_REST -> MOVING_TO_GROOVE -> LOWERING_TO_GROOVE -> PLAYING
  // PLAYING / mid-flight pause -> LIFTING_TO_PARK -> RETURNING_TO_REST -> LOWERING_TO_REST -> PARKED
  let armState = 'PARKED';
  let armYawAngle = ARM_REST_WORLD_ANGLE;
  let armLiftAngle = ARM_REST_LIFT_RAD;
  let transitionT = 0;
  let startYaw = ARM_REST_WORLD_ANGLE;
  let startLift = ARM_REST_LIFT_RAD;
  let targetYaw = ARM_REST_WORLD_ANGLE;

  // Record swap animation state
  let swapActive = false;
  let swapElapsed = 0;
  let swapMidApplied = false;
  let pendingEditionId = null;
  let pendingCustomInfo = undefined;
  const SWAP_DURATION = 0.52;

  const tmpStylusVec = new THREE.Vector3();
  const tmpCradleVec = new THREE.Vector3();

  function applyRecordMaterial(nextId, nextCustomInfo) {
    const ed = VINYL_EDITIONS[nextId] || VINYL_EDITIONS.classic;
    editionId = ed.id;
    customInfo = nextCustomInfo;

    vinylMat.color.set(ed.vinylBase);
    vinylMat.roughness = ed.roughness;
    vinylMat.metalness = ed.metalness;
    vinylMat.clearcoat = ed.clearcoat;
    vinylMat.clearcoatRoughness = ed.clearcoatRoughness;
    vinylMat.anisotropy = ed.anisotropy;
    vinylMat.transparent = Boolean(ed.transparent);
    vinylMat.opacity = ed.opacity ?? 1.0;
    vinylMat.depthWrite = true;
    if (ed.id === 'amber') {
      vinylMat.emissive.set(0x4a1d04);
      vinylMat.emissiveIntensity = 0.22;
      vinylMat.normalScale.set(0.62, 0.62);
    } else if (ed.id === 'cream') {
      vinylMat.emissive.set(0x1f1912);
      vinylMat.emissiveIntensity = 0.04;
      vinylMat.normalScale.set(0.45, 0.45);
    } else {
      vinylMat.emissive.set(0x000000);
      vinylMat.emissiveIntensity = 0;
      vinylMat.normalScale.set(0.58, 0.58);
    }
    vinylMat.needsUpdate = true;

    const newLabelTex = configureTexture(createRecordLabelTexture(ed.id, nextCustomInfo, 512), {
      isColor: true,
      anisotropy: 8,
    });
    labelMat.map = newLabelTex;
    labelMat.needsUpdate = true;
    if (labelTex && labelTex !== newLabelTex) labelTex.dispose();
    labelTex = newLabelTex;
  }

  function grooveRadiusForProgress(p) {
    return THREE.MathUtils.lerp(GROOVE_OUTER_R, GROOVE_INNER_R, THREE.MathUtils.clamp(p, 0, 1));
  }

  function enterArmState(next) {
    armState = next;
    transitionT = 0;
    startYaw = armYawAngle;
    startLift = armLiftAngle;
  }

  function setPlaying(nextPlaying) {
    const flag = Boolean(nextPlaying);
    if (flag === isPlaying) return;
    isPlaying = flag;

    if (isPlaying) {
      if (armState === 'PARKED') {
        enterArmState('LIFTING_FROM_REST');
      } else if (armState === 'RETURNING_TO_REST' || armState === 'LIFTING_TO_PARK' || armState === 'LOWERING_TO_REST') {
        targetYaw = solveGrooveWorldAngle(grooveRadiusForProgress(progress));
        if (armLiftAngle < ARM_LIFT_RAD * 0.85) {
          enterArmState('LIFTING_FROM_REST');
        } else {
          enterArmState('MOVING_TO_GROOVE');
        }
      }
    } else {
      if (armState === 'PLAYING') {
        callbacks.onStylusLift?.();
        enterArmState('LIFTING_TO_PARK');
      } else if (armState === 'MOVING_TO_GROOVE' || armState === 'LOWERING_TO_GROOVE') {
        enterArmState('LIFTING_TO_PARK');
      } else if (armState === 'LIFTING_FROM_REST') {
        enterArmState('LOWERING_TO_REST');
      }
    }
  }

  function setRpm(nextRpm) {
    rpm = Number(nextRpm) === 45 ? 45 : 33;
  }

  function setVolume(nextVol) {
    volume = THREE.MathUtils.clamp(Number(nextVol) || 0, 0, 1);
  }

  function setEdition(nextId, immediate = false) {
    if (!VINYL_EDITIONS[nextId]) return;
    if (immediate) {
      swapActive = false;
      applyRecordMaterial(nextId, customInfo);
      vinylGroup.position.y = vinylRestY;
      vinylGroup.scale.setScalar(1);
      return;
    }
    if (nextId === editionId && !swapActive) return;
    pendingEditionId = nextId;
    pendingCustomInfo = customInfo;
    swapActive = true;
    swapElapsed = 0;
    swapMidApplied = false;
  }

  function setCustomLabel(info, immediate = false) {
    if (immediate) {
      applyRecordMaterial(editionId, info || null);
      return;
    }
    pendingEditionId = editionId;
    pendingCustomInfo = info || null;
    swapActive = true;
    swapElapsed = 0;
    swapMidApplied = false;
  }

  function setProgress(nextProgress) {
    progress = THREE.MathUtils.clamp(Number(nextProgress) || 0, 0, 1);
    if (armState === 'PLAYING') {
      armYawAngle = solveGrooveWorldAngle(grooveRadiusForProgress(progress));
    }
  }

  function setHoveredControl(controlId) {
    hoveredControl = controlId || null;
  }

  function setCallbacks(nextCallbacks = {}) {
    if (typeof nextCallbacks.onStylusDown === 'function') callbacks.onStylusDown = nextCallbacks.onStylusDown;
    if (typeof nextCallbacks.onStylusLift === 'function') callbacks.onStylusLift = nextCallbacks.onStylusLift;
    if (typeof nextCallbacks.onArmParked === 'function') callbacks.onArmParked = nextCallbacks.onArmParked;
  }

  function update(dtRaw, elapsedTime = 0) {
    const dt = Math.min(Math.max(dtRaw || 0.016, 0), 0.05);

    // 1. Platter rotational inertia (clockwise from above => negative rotation.y)
    const targetSpeed = isPlaying ? -(rpm === 45 ? 45 : 33 + 1 / 3) * (Math.PI * 2) / 60 : 0;
    const accelRate = isPlaying ? 2.8 : 1.75; // quick direct-drive startup, velvety deceleration
    platterSpeed += (targetSpeed - platterSpeed) * Math.min(1, dt * accelRate);
    if (!isPlaying && Math.abs(platterSpeed) < 0.002) platterSpeed = 0;
    platterAngle += platterSpeed * dt;
    platterGroup.rotation.y = platterAngle;

    // 2. Strobe light warmth shimmer (authentic neon lamp pulse)
    const strobeBase = isPlaying ? 1.15 : 0.65;
    const strobePulse = isPlaying ? 0.16 * Math.sin(elapsedTime * 54.0) : 0.03 * Math.sin(elapsedTime * 6.0);
    strobeLight.intensity = strobeBase + strobePulse;
    strobeLensMat.emissiveIntensity = isPlaying ? 2.6 + strobePulse * 1.4 : 1.4;

    // 3. Physical control animations
    const targetLever = isPlaying ? -0.42 : 0.42;
    leverAngle += (targetLever - leverAngle) * Math.min(1, dt * 15);
    powerLeverPivot.rotation.x = leverAngle;

    const targetSlider = rpm === 45 ? 0.056 : -0.056;
    sliderX += (targetSlider - sliderX) * Math.min(1, dt * 18);
    rpmSlider.position.x = sliderX;

    const targetKnob = (0.5 - volume) * Math.PI * 1.5;
    knobAngle += (targetKnob - knobAngle) * Math.min(1, dt * 16);
    volKnobPivot.rotation.y = knobAngle;

    // Indicator LEDs
    powerLedMat.emissiveIntensity = isPlaying ? 2.2 : 0.06;
    powerLedMat.color.setHex(isPlaying ? 0xffbb66 : 0x5c361a);
    led33Mat.emissiveIntensity = rpm === 33 ? 2.1 : 0.04;
    led33Mat.color.setHex(rpm === 33 ? 0xffaa44 : 0x4b2e16);
    led45Mat.emissiveIntensity = rpm === 45 ? 2.1 : 0.04;
    led45Mat.color.setHex(rpm === 45 ? 0xffaa44 : 0x4b2e16);

    // Hover affordance glow rings
    powerHoverRing.material.opacity += ((hoveredControl === 'power' ? 0.62 : 0) - powerHoverRing.material.opacity) * Math.min(1, dt * 12);
    rpmHoverRing.material.opacity += ((hoveredControl === 'rpm' ? 0.62 : 0) - rpmHoverRing.material.opacity) * Math.min(1, dt * 12);
    volHoverRing.material.opacity += ((hoveredControl === 'volume' ? 0.62 : 0) - volHoverRing.material.opacity) * Math.min(1, dt * 12);

    // 4. Vinyl record swap lift-and-settle animation
    if (swapActive) {
      swapElapsed += dt;
      const u = Math.min(1, swapElapsed / SWAP_DURATION);
      if (u < 0.5) {
        const k = easeInOutCubic(u * 2);
        vinylGroup.position.y = vinylRestY + k * 0.62;
        vinylGroup.scale.setScalar(1 - k * 0.035);
      } else {
        if (!swapMidApplied) {
          swapMidApplied = true;
          applyRecordMaterial(pendingEditionId ?? editionId, pendingCustomInfo !== undefined ? pendingCustomInfo : customInfo);
        }
        const k = easeInOutCubic((u - 0.5) * 2);
        vinylGroup.position.y = vinylRestY + (1 - k) * 0.62;
        vinylGroup.scale.setScalar(0.965 + k * 0.035);
      }
      if (u >= 1) {
        swapActive = false;
        vinylGroup.position.y = vinylRestY;
        vinylGroup.scale.setScalar(1);
      }
    }

    // 5. Tonearm kinematic state machine
    switch (armState) {
      case 'PARKED':
        armYawAngle = ARM_REST_WORLD_ANGLE;
        armLiftAngle = ARM_REST_LIFT_RAD;
        break;
      case 'LIFTING_FROM_REST': {
        transitionT = Math.min(1, transitionT + dt / 0.28);
        armLiftAngle = THREE.MathUtils.lerp(startLift, ARM_LIFT_RAD, easeInOutCubic(transitionT));
        if (transitionT >= 1) {
          targetYaw = solveGrooveWorldAngle(grooveRadiusForProgress(progress));
          enterArmState('MOVING_TO_GROOVE');
        }
        break;
      }
      case 'MOVING_TO_GROOVE': {
        transitionT = Math.min(1, transitionT + dt / 0.62);
        targetYaw = solveGrooveWorldAngle(grooveRadiusForProgress(progress));
        armYawAngle = THREE.MathUtils.lerp(startYaw, targetYaw, easeInOutCubic(transitionT));
        armLiftAngle = ARM_LIFT_RAD;
        if (transitionT >= 1) {
          enterArmState('LOWERING_TO_GROOVE');
        }
        break;
      }
      case 'LOWERING_TO_GROOVE': {
        transitionT = Math.min(1, transitionT + dt / 0.34);
        armYawAngle = solveGrooveWorldAngle(grooveRadiusForProgress(progress));
        armLiftAngle = THREE.MathUtils.lerp(startLift, 0.0, easeInOutCubic(transitionT));
        if (transitionT >= 1) {
          armLiftAngle = 0.0;
          enterArmState('PLAYING');
          callbacks.onStylusDown?.();
        }
        break;
      }
      case 'PLAYING': {
        armYawAngle = solveGrooveWorldAngle(grooveRadiusForProgress(progress));
        // Microscopic groove-tracking suspension compliance feel
        armLiftAngle = Math.sin(elapsedTime * 1.15) * 0.0005;
        break;
      }
      case 'LIFTING_TO_PARK': {
        transitionT = Math.min(1, transitionT + dt / 0.26);
        armLiftAngle = THREE.MathUtils.lerp(startLift, ARM_LIFT_RAD, easeInOutCubic(transitionT));
        if (transitionT >= 1) {
          enterArmState('RETURNING_TO_REST');
        }
        break;
      }
      case 'RETURNING_TO_REST': {
        transitionT = Math.min(1, transitionT + dt / 0.58);
        armYawAngle = THREE.MathUtils.lerp(startYaw, ARM_REST_WORLD_ANGLE, easeInOutCubic(transitionT));
        armLiftAngle = ARM_LIFT_RAD;
        if (transitionT >= 1) {
          enterArmState('LOWERING_TO_REST');
        }
        break;
      }
      case 'LOWERING_TO_REST': {
        transitionT = Math.min(1, transitionT + dt / 0.28);
        armYawAngle = ARM_REST_WORLD_ANGLE;
        armLiftAngle = THREE.MathUtils.lerp(startLift, ARM_REST_LIFT_RAD, easeInOutCubic(transitionT));
        if (transitionT >= 1) {
          armLiftAngle = ARM_REST_LIFT_RAD;
          enterArmState('PARKED');
          callbacks.onArmParked?.();
        }
        break;
      }
      default:
        break;
    }

    armYawGroup.rotation.y = -armYawAngle;
    armPitchGroup.rotation.z = armLiftAngle;
  }

  function getState() {
    root.updateMatrixWorld(true);
    stylusTipAnchor.getWorldPosition(tmpStylusVec);
    cradleAnchor.getWorldPosition(tmpCradleVec);
    const stylusToCenterDist = Math.hypot(
      tmpStylusVec.x - PLATTER_CENTER.x,
      tmpStylusVec.z - PLATTER_CENTER.z,
    );
    const cradleRestError = armState === 'PARKED'
      ? tmpCradleVec.distanceTo(cradleExpectedWorld)
      : null;

    return {
      isPlaying,
      rpm,
      volume,
      editionId,
      platterAngle,
      platterSpeed,
      armState,
      progress,
      leverAngle,
      knobAngle,
      armYawAngle,
      armLiftAngle,
      stylusWorldPos: [tmpStylusVec.x, tmpStylusVec.y, tmpStylusVec.z],
      platterCenter: [PLATTER_CENTER.x, PLATTER_CENTER.y, PLATTER_CENTER.z],
      vinylTopY: VINYL_TOP_Y,
      stylusToCenterDist,
      targetGrooveRadius: grooveRadiusForProgress(progress),
      isSwapping: swapActive,
      cradleRestError,
    };
  }

  // Initialize exact rest transforms before first frame
  update(0, 0);

  return {
    root,
    interactiveObjects,
    strobeLight,
    setPlaying,
    setRpm,
    setVolume,
    setEdition,
    setCustomLabel,
    setProgress,
    setHoveredControl,
    setCallbacks,
    update,
    getState,
  };
}
