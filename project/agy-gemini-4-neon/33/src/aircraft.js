/**
 * SkyVoyager — Module A: Procedural Low-Poly Vintage Biplane (SkyVoyager Mk.I)
 *
 * Local coordinate frame:
 *   Nose = -Z, Tail = +Z, Right Wing = +X, Left Wing = -X, Up = +Y
 *   Main landing gear wheel contact sits precisely at y = -AIRCRAFT_CONFIG.gearHeight (-1.55).
 *
 * Exports:
 *   createAircraft(scene) -> { group, parts, update, triggerCrash, reset, getWingtipWorldPositions }
 */

import * as THREE from 'three';
import { AIRCRAFT_CONFIG } from './config.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// ---------------------------------------------------------------------------
// Procedural Low-Poly Geometry Builders
// ---------------------------------------------------------------------------

/**
 * Builds an outward-facing flat-shaded lofted octagonal hull along Z (stations ordered front -> aft).
 * Each station: { z, y, hw, th, bh, chamfer? }
 */
function createLoftedHullGeometry(stations, capFront = true, capBack = true) {
  const ringPts = 8;
  const rings = stations.map((s) => {
    const c = s.chamfer ?? 0.6;
    const { z, y, hw, th, bh } = s;
    return [
      [hw * c, y + th, z],
      [hw, y + th * c, z],
      [hw, y - bh * c, z],
      [hw * c, y - bh, z],
      [-hw * c, y - bh, z],
      [-hw, y - bh * c, z],
      [-hw, y + th * c, z],
      [-hw * c, y + th, z],
    ];
  });

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let r = 0; r < rings.length - 1; r++) {
    const r0 = rings[r];
    const r1 = rings[r + 1];
    for (let k = 0; k < ringPts; k++) {
      const kn = (k + 1) % ringPts;
      // Verified outward-facing winding for z1 > z0
      pushTri(r0[k], r1[k], r0[kn]);
      pushTri(r0[kn], r1[k], r1[kn]);
    }
  }

  if (capFront && stations.length > 0) {
    const first = stations[0];
    const center = [0, first.y, first.z];
    const ring = rings[0];
    for (let k = 0; k < ringPts; k++) {
      const kn = (k + 1) % ringPts;
      pushTri(center, ring[k], ring[kn]);
    }
  }

  if (capBack && stations.length > 0) {
    const last = stations[stations.length - 1];
    const center = [0, last.y, last.z];
    const ring = rings[rings.length - 1];
    for (let k = 0; k < ringPts; k++) {
      const kn = (k + 1) % ringPts;
      pushTri(center, ring[kn], ring[k]);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Low-poly Clark-Y-inspired cambered airfoil cross-section normalized to:
 *   z in [-0.5, +0.5] (leading edge at -0.5, trailing edge at +0.5)
 *   y in [-0.18, +0.56]
 */
const AIRFOIL_PROFILE = [
  [-0.50, 0.00],  // 0: Leading edge
  [-0.36, 0.42],  // 1: Upper nose
  [-0.10, 0.56],  // 2: Upper crest
  [0.22, 0.34],   // 3: Upper mid
  [0.50, -0.02],  // 4: Trailing edge
  [0.18, -0.13],  // 5: Lower mid
  [-0.18, -0.17], // 6: Lower belly
  [-0.40, -0.13], // 7: Lower nose
];

/**
 * Builds an outward-facing flat-shaded lofted airfoil wing along X (stations ordered from smaller X -> larger X).
 * Each station: { x, y, zCenter, chord, thickness }
 */
function createLoftedWingGeometry(stations, capLeft = true, capRight = true) {
  const n = AIRFOIL_PROFILE.length;
  const rings = stations.map((s) =>
    AIRFOIL_PROFILE.map(([pz, py]) => [
      s.x,
      s.y + py * s.thickness,
      s.zCenter + pz * s.chord,
    ])
  );

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      // Verified outward-facing winding for x1 > x0
      pushTri(r0[k], r0[kn], r1[k]);
      pushTri(r0[kn], r1[kn], r1[k]);
    }
  }

  if (capLeft && stations.length > 0) {
    const s = stations[0];
    const center = [s.x, s.y + 0.08 * s.thickness, s.zCenter];
    const ring = rings[0];
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      pushTri(center, ring[kn], ring[k]);
    }
  }

  if (capRight && stations.length > 0) {
    const s = stations[stations.length - 1];
    const center = [s.x, s.y + 0.08 * s.thickness, s.zCenter];
    const ring = rings[rings.length - 1];
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      pushTri(center, ring[k], ring[kn]);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a thin wedge-shaped control surface (aileron / elevator) whose leading hinge lies at z = 0
 * and whose trailing edge extends along +Z to z = chord.
 */
function createControlSurfaceGeometry(span, chord, thickness) {
  const halfSpan = span * 0.5;
  const profile = [
    [0.0, thickness * 0.45],
    [chord, 0.0],
    [0.0, -thickness * 0.38],
    [-thickness * 0.25, 0.04 * thickness],
  ];
  const n = profile.length;
  const leftRing = profile.map(([z, y]) => [-halfSpan, y, z]);
  const rightRing = profile.map(([z, y]) => [halfSpan, y, z]);

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let k = 0; k < n; k++) {
    const kn = (k + 1) % n;
    pushTri(leftRing[k], leftRing[kn], rightRing[k]);
    pushTri(leftRing[kn], rightRing[kn], rightRing[k]);
  }

  const cLeft = [-halfSpan, 0, chord * 0.25];
  const cRight = [halfSpan, 0, chord * 0.25];
  for (let k = 0; k < n; k++) {
    const kn = (k + 1) % n;
    pushTri(cLeft, leftRing[kn], leftRing[k]);
    pushTri(cRight, rightRing[k], rightRing[kn]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a vertical fin / rudder airfoil-wedge mesh from 2D silhouette points in (z, y).
 * Symmetric thickness tapers toward the trailing edge and tip.
 */
function createVerticalFinGeometry(stations) {
  // Each station: { y, zFront, zBack, halfThickFront, halfThickBack }
  const rings = stations.map((s) => [
    [0, s.y, s.zFront],
    [s.halfThickFront, s.y, s.zFront + (s.zBack - s.zFront) * 0.3],
    [s.halfThickBack, s.y, s.zBack],
    [0, s.y, s.zBack + 0.02],
    [-s.halfThickBack, s.y, s.zBack],
    [-s.halfThickFront, s.y, s.zFront + (s.zBack - s.zFront) * 0.3],
  ]);
  const n = 6;
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      // Verified outward-facing for y1 > y0 (v2 x v1 points outward)
      pushTri(r0[k], r1[k], r0[kn]);
      pushTri(r0[kn], r1[k], r1[kn]);
    }
  }

  const topS = stations[stations.length - 1];
  const cTop = [0, topS.y, (topS.zFront + topS.zBack) * 0.5];
  const topRing = rings[rings.length - 1];
  for (let k = 0; k < n; k++) {
    const kn = (k + 1) % n;
    pushTri(cTop, topRing[kn], topRing[k]);
  }

  const botS = stations[0];
  const cBot = [0, botS.y, (botS.zFront + botS.zBack) * 0.5];
  const botRing = rings[0];
  for (let k = 0; k < n; k++) {
    const kn = (k + 1) % n;
    pushTri(cBot, botRing[k], botRing[kn]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a cylinder strut accurately connecting point A to point B.
 */
function createStrutMesh(pA, pB, radiusTop, radiusBottom, material, radialSegments = 6) {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const length = dir.length();
  const geom = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, radialSegments);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(pA).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Generates a procedural radial motion-blur CanvasTexture for the spinning propeller disc.
 * Safely returns null in headless environments without DOM canvas support.
 */
function createPropellerBlurTexture() {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const maxR = size * 0.49;

  ctx.clearRect(0, 0, size, size);

  // 1. Subtle overall spinning disc wash
  const baseGrad = ctx.createRadialGradient(cx, cy, maxR * 0.14, cx, cy, maxR);
  baseGrad.addColorStop(0.0, 'rgba(225, 232, 240, 0.05)');
  baseGrad.addColorStop(0.28, 'rgba(55, 60, 68, 0.24)');
  baseGrad.addColorStop(0.76, 'rgba(42, 46, 54, 0.22)');
  baseGrad.addColorStop(0.89, 'rgba(244, 211, 94, 0.34)'); // Painted yellow blade-tip blur ring
  baseGrad.addColorStop(0.96, 'rgba(217, 56, 41, 0.24)');  // Subtle crimson outer tip edge
  baseGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Two feathered opposing dark blade-sweep arcs (makes rotation visibly shimmer!)
  for (let b = 0; b < 2; b++) {
    const baseAngle = b * Math.PI;
    const steps = 18;
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1); // 0..1 across sweep wedge
      const bell = Math.sin(t * Math.PI);
      const a0 = baseAngle + (t - 0.5) * 1.15;
      const a1 = a0 + 1.15 / steps + 0.015;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR * 0.96, a0, a1);
      ctx.closePath();
      ctx.fillStyle = `rgba(28, 30, 35, ${(0.06 + bell * 0.26).toFixed(3)})`;
      ctx.fill();
    }
  }

  // 3. Two bright specular light-glint wedges offset 90 deg from dark arcs
  for (let b = 0; b < 2; b++) {
    const baseAngle = b * Math.PI + Math.PI * 0.5;
    const steps = 12;
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1);
      const bell = Math.sin(t * Math.PI);
      const a0 = baseAngle + (t - 0.5) * 0.72;
      const a1 = a0 + 0.72 / steps + 0.015;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR * 0.94, a0, a1);
      ctx.closePath();
      ctx.fillStyle = `rgba(248, 252, 255, ${(0.04 + bell * 0.20).toFixed(3)})`;
      ctx.fill();
    }
  }

  // 4. Crisp concentric tip ring highlights
  ctx.strokeStyle = 'rgba(255, 224, 118, 0.52)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR * 0.915, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  // 5. Clear inner spinner hub hole
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(cx, cy, maxR * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,1)';
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// ---------------------------------------------------------------------------
// World-Space Wingtip Contrail Ribbon System (Zero Per-Frame Allocations)
// ---------------------------------------------------------------------------

const MAX_TRAIL_POINTS = 72;
const TRAIL_LIFETIME = 1.85;       // seconds
const TRAIL_SAMPLE_INTERVAL = 0.026; // seconds (~38 Hz)

function createContrailRibbonMaterial() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xf6fbff) },
      uOpacity: { value: 0.72 },
    },
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      attribute float aSide;
      varying float vAlpha;
      varying float vSide;
      void main() {
        vAlpha = aAlpha;
        vSide = aSide;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vSide;
      void main() {
        float edgeSoft = smoothstep(0.0, 0.85, 1.0 - abs(vSide));
        float alpha = vAlpha * edgeSoft * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return mat;
}

/**
 * Builds one crossed-ribbon contrail mesh (horizontal + vertical ribbons in a single BufferGeometry)
 * so the contrail has crisp volumetric thickness from every camera angle.
 */
function createSingleContrailTrail(material) {
  // 2 crossed planes * MAX_TRAIL_POINTS samples * 2 vertices per sample
  const vertsPerRibbon = MAX_TRAIL_POINTS * 2;
  const totalVerts = vertsPerRibbon * 2;
  const quadsPerRibbon = MAX_TRAIL_POINTS - 1;
  const totalIndices = quadsPerRibbon * 6 * 2;

  const positions = new Float32Array(totalVerts * 3);
  const alphas = new Float32Array(totalVerts);
  const sides = new Float32Array(totalVerts);
  const indices = new Uint16Array(totalIndices);

  for (let plane = 0; plane < 2; plane++) {
    const vBase = plane * vertsPerRibbon;
    const iBase = plane * quadsPerRibbon * 6;
    for (let i = 0; i < MAX_TRAIL_POINTS; i++) {
      sides[vBase + i * 2] = -1.0;
      sides[vBase + i * 2 + 1] = 1.0;
    }
    for (let i = 0; i < quadsPerRibbon; i++) {
      const v0 = vBase + i * 2;
      const v1 = v0 + 1;
      const v2 = v0 + 2;
      const v3 = v0 + 3;
      const idx = iBase + i * 6;
      indices[idx] = v0;
      indices[idx + 1] = v2;
      indices[idx + 2] = v1;
      indices[idx + 3] = v1;
      indices[idx + 4] = v2;
      indices[idx + 5] = v3;
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const alphaAttr = new THREE.BufferAttribute(alphas, 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  const sideAttr = new THREE.BufferAttribute(sides, 1);

  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aAlpha', alphaAttr);
  geometry.setAttribute('aSide', sideAttr);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;

  // Pre-allocated ring of trail samples (index 0 = newest at wingtip, count-1 = oldest)
  const samples = [];
  for (let i = 0; i < MAX_TRAIL_POINTS; i++) {
    samples.push({
      pos: new THREE.Vector3(),
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      age: TRAIL_LIFETIME,
      baseAlpha: 0,
      active: false,
    });
  }

  return {
    mesh,
    geometry,
    positions,
    alphas,
    posAttr,
    alphaAttr,
    samples,
    count: 0,
    activePoints: 0,
  };
}

// ---------------------------------------------------------------------------
// Crash Sparks / Explosion & Water Splash VFX (Pre-Allocated InstancedMeshes)
// ---------------------------------------------------------------------------

const SPARK_COUNT = 64;
const PUFF_COUNT = 28;

function createCrashVfxSystem() {
  const group = new THREE.Group();
  group.name = 'SkyVoyagerCrashVFX';
  group.visible = false;

  // 1. Sparks / Splash Droplets (64 crisp faceted octahedra)
  const sparkGeom = new THREE.OctahedronGeometry(0.28, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeom, sparkMat, SPARK_COUNT);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 6;

  // 2. Smoke / Sea-Foam Plumes (28 low-poly dodecahedra)
  const puffGeom = new THREE.DodecahedronGeometry(0.68, 0);
  const puffMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.78,
  });
  const puffMesh = new THREE.InstancedMesh(puffGeom, puffMat, PUFF_COUNT);
  puffMesh.frustumCulled = false;
  puffMesh.renderOrder = 5;

  // 3. Central Impact Flash Core
  const coreGeom = new THREE.IcosahedronGeometry(1.45, 0);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const coreMesh = new THREE.Mesh(coreGeom, coreMat);
  coreMesh.frustumCulled = false;
  coreMesh.renderOrder = 7;

  group.add(sparkMesh, puffMesh, coreMesh);

  // Pre-allocate particle arrays
  const sparks = [];
  const initMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const initCol = new THREE.Color(0xffffff);
  for (let i = 0; i < SPARK_COUNT; i++) {
    sparks.push({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      age: 0,
      life: 1,
      baseScale: 1,
      gravity: -18,
      drag: 0.985,
      colorStart: new THREE.Color(0xffffff),
      colorEnd: new THREE.Color(0xff5500),
      active: false,
    });
    sparkMesh.setMatrixAt(i, initMat);
    sparkMesh.setColorAt(i, initCol);
  }
  sparkMesh.instanceMatrix.needsUpdate = true;
  if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;

  const puffs = [];
  for (let i = 0; i < PUFF_COUNT; i++) {
    puffs.push({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      age: 0,
      life: 1,
      startScale: 0.6,
      endScale: 3.0,
      gravity: 1.5,
      drag: 0.96,
      colorStart: new THREE.Color(0xff9933),
      colorEnd: new THREE.Color(0x282b30),
      active: false,
    });
    puffMesh.setMatrixAt(i, initMat);
    puffMesh.setColorAt(i, initCol);
  }
  puffMesh.instanceMatrix.needsUpdate = true;
  if (puffMesh.instanceColor) puffMesh.instanceColor.needsUpdate = true;

  return {
    group,
    sparkMesh,
    puffMesh,
    coreMesh,
    sparks,
    puffs,
    state: {
      group,
      sparkMesh,
      puffMesh,
      active: false,
      type: null,
      particleCount: 0,
      maxParticles: SPARK_COUNT + PUFF_COUNT,
      elapsed: 0,
    },
  };
}

// ---------------------------------------------------------------------------
// Main Aircraft Factory: createAircraft(scene)
// ---------------------------------------------------------------------------

export function createAircraft(scene) {
  const group = new THREE.Group();
  group.name = 'SkyVoyagerAircraft';

  // Inner airframe container (allows crash attitude wobble without mutating physics quaternion)
  const airframe = new THREE.Group();
  airframe.name = 'Airframe';
  group.add(airframe);

  // ---- Vintage SkyVoyager Mk.I Material Palette ----
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe2,
    roughness: 0.56,
    metalness: 0.05,
    flatShading: true,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xd93829,
    roughness: 0.42,
    metalness: 0.12,
    flatShading: true,
  });
  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x1d3557,
    roughness: 0.44,
    metalness: 0.18,
    flatShading: true,
  });
  const cowlingMat = new THREE.MeshStandardMaterial({
    color: 0x3c434a,
    roughness: 0.36,
    metalness: 0.68,
    flatShading: true,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.86,
    flatShading: true,
  });
  const strutWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4a30,
    roughness: 0.58,
    metalness: 0.08,
    flatShading: true,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x222222,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7ec8e3,
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const cockpitDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1c1e22,
    roughness: 0.86,
    metalness: 0.05,
    flatShading: true,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x5c3721,
    roughness: 0.72,
    metalness: 0.05,
    flatShading: true,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf2b705,
    roughness: 0.3,
    metalness: 0.6,
    flatShading: true,
  });
  const propWoodMat = new THREE.MeshStandardMaterial({
    color: 0x4b2e1b,
    roughness: 0.45,
    metalness: 0.12,
    flatShading: true,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    roughness: 0.7,
    metalness: 0.02,
    flatShading: true,
  });

  const navRedMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff3b30,
    emissiveIntensity: 2.0,
    roughness: 0.25,
    flatShading: true,
  });
  const navGreenMat = new THREE.MeshStandardMaterial({
    color: 0x34c759,
    emissive: 0x34c759,
    emissiveIntensity: 2.0,
    roughness: 0.25,
    flatShading: true,
  });
  const navWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 1.7,
    roughness: 0.2,
    flatShading: true,
  });

  const enableShadows = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // =========================================================================
  // 1. SCULPTED TAPERED FUSELAGE
  // =========================================================================
  const fuselageGroup = new THREE.Group();
  fuselageGroup.name = 'Fuselage';
  airframe.add(fuselageGroup);

  // 1a. Gunmetal radial engine cowling (z = -3.48 to -2.66)
  const cowlGeom = createLoftedHullGeometry([
    { z: -3.48, y: -0.15, hw: 0.43, th: 0.42, bh: 0.42, chamfer: 0.68 },
    { z: -3.26, y: -0.15, hw: 0.56, th: 0.54, bh: 0.53, chamfer: 0.68 },
    { z: -2.66, y: -0.16, hw: 0.55, th: 0.50, bh: 0.49, chamfer: 0.64 },
  ]);
  fuselageGroup.add(enableShadows(new THREE.Mesh(cowlGeom, cowlingMat)));

  // Dark recessed engine intake face + 7 radial cylinder heads
  const intakeDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 10), cockpitDarkMat);
  intakeDisk.rotation.x = Math.PI * 0.5;
  intakeDisk.position.set(0, -0.15, -3.46);
  fuselageGroup.add(intakeDisk);

  const cylGeom = new THREE.CylinderGeometry(0.075, 0.065, 0.24, 6);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + 0.15;
    const cyl = new THREE.Mesh(cylGeom, cowlingMat);
    cyl.position.set(
      Math.cos(angle) * 0.34,
      -0.15 + Math.sin(angle) * 0.34,
      -3.28
    );
    cyl.rotation.z = angle - Math.PI * 0.5;
    fuselageGroup.add(cyl);
  }

  // Twin side exhaust manifolds
  for (const side of [-1, 1]) {
    const pipe = createStrutMesh(
      new THREE.Vector3(side * 0.50, -0.34, -2.72),
      new THREE.Vector3(side * 0.56, -0.44, -1.68),
      0.042,
      0.048,
      cowlingMat,
      6
    );
    fuselageGroup.add(pipe);
  }

  // 1b. Aviation crimson forward engine bay (z = -2.66 to -1.52)
  const noseBodyGeom = createLoftedHullGeometry(
    [
      { z: -2.66, y: -0.16, hw: 0.55, th: 0.50, bh: 0.49, chamfer: 0.64 },
      { z: -1.52, y: -0.18, hw: 0.53, th: 0.47, bh: 0.46, chamfer: 0.60 },
    ],
    false,
    false
  );
  fuselageGroup.add(enableShadows(new THREE.Mesh(noseBodyGeom, crimsonMat)));

  // Deep navy nose trim collar (z = -1.52 to -1.36)
  const collarGeom = createLoftedHullGeometry(
    [
      { z: -1.52, y: -0.18, hw: 0.534, th: 0.474, bh: 0.464, chamfer: 0.60 },
      { z: -1.36, y: -0.18, hw: 0.534, th: 0.472, bh: 0.462, chamfer: 0.60 },
    ],
    false,
    false
  );
  fuselageGroup.add(enableShadows(new THREE.Mesh(collarGeom, navyMat)));

  // 1c. Warm cream main cockpit & mid-tail hull (z = -1.36 to +2.38)
  const mainHullGeom = createLoftedHullGeometry(
    [
      { z: -1.36, y: -0.18, hw: 0.53, th: 0.47, bh: 0.46, chamfer: 0.60 },
      { z: 0.05, y: -0.18, hw: 0.52, th: 0.46, bh: 0.45, chamfer: 0.58 },
      { z: 1.05, y: -0.14, hw: 0.47, th: 0.45, bh: 0.40, chamfer: 0.58 },
      { z: 2.38, y: -0.02, hw: 0.28, th: 0.34, bh: 0.26, chamfer: 0.56 },
    ],
    false,
    false
  );
  fuselageGroup.add(enableShadows(new THREE.Mesh(mainHullGeom, creamMat)));

  // Navy tail band (z = +2.38 to +2.54)
  const tailBandGeom = createLoftedHullGeometry(
    [
      { z: 2.38, y: -0.02, hw: 0.284, th: 0.344, bh: 0.264, chamfer: 0.56 },
      { z: 2.54, y: 0.00, hw: 0.258, th: 0.324, bh: 0.246, chamfer: 0.56 },
    ],
    false,
    false
  );
  fuselageGroup.add(enableShadows(new THREE.Mesh(tailBandGeom, navyMat)));

  // 1d. Crimson tapered tail cone (z = +2.54 to +3.58)
  const tailConeGeom = createLoftedHullGeometry(
    [
      { z: 2.54, y: 0.00, hw: 0.256, th: 0.32, bh: 0.242, chamfer: 0.56 },
      { z: 3.58, y: 0.09, hw: 0.095, th: 0.22, bh: 0.16, chamfer: 0.50 },
    ],
    false,
    true
  );
  fuselageGroup.add(enableShadows(new THREE.Mesh(tailConeGeom, crimsonMat)));

  // Sleek tapered fuselage side racing stripes (crimson + gold pin accent)
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 3.62), crimsonMat);
    stripe.position.set(side * 0.43, -0.12, 0.52);
    stripe.rotation.y = side * -0.068;
    stripe.rotation.x = -0.045;
    fuselageGroup.add(stripe);
  }

  // =========================================================================
  // 2. OPEN COCKPIT, WINDSCREEN, INSTRUMENT COAMING & STYLIZED PILOT
  // =========================================================================
  const cockpitGroup = new THREE.Group();
  cockpitGroup.name = 'Cockpit';
  airframe.add(cockpitGroup);

  // Recessed dark cockpit tub sitting neatly into upper deck
  const tubMesh = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.92), cockpitDarkMat);
  tubMesh.position.set(0, 0.20, 0.52);
  cockpitGroup.add(tubMesh);

  // Padded brown leather cockpit coaming rim (4 faceted segments)
  const rimFront = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.075, 0.09), leatherMat);
  rimFront.position.set(0, 0.32, 0.06);
  const rimBack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.10), leatherMat);
  rimBack.position.set(0, 0.34, 0.98);
  cockpitGroup.add(rimFront, rimBack);
  for (const side of [-1, 1]) {
    const rimSide = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.96), leatherMat);
    rimSide.position.set(side * 0.34, 0.32, 0.52);
    cockpitGroup.add(rimSide);
  }

  // Streamlined crimson pilot headrest fairing blending aft into turtledeck
  const headrestGeom = createLoftedHullGeometry([
    { z: 0.96, y: 0.34, hw: 0.22, th: 0.22, bh: 0.08, chamfer: 0.58 },
    { z: 1.48, y: 0.28, hw: 0.16, th: 0.16, bh: 0.06, chamfer: 0.55 },
    { z: 2.15, y: 0.18, hw: 0.05, th: 0.08, bh: 0.04, chamfer: 0.5 },
  ]);
  cockpitGroup.add(enableShadows(new THREE.Mesh(headrestGeom, crimsonMat)));

  // Instrument panel block inside forward cockpit
  const dashMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.08), cowlingMat);
  dashMesh.position.set(0, 0.28, 0.16);
  cockpitGroup.add(dashMesh);

  // 3-panel faceted tinted cockpit windscreen with chrome mullions
  const windscreenGroup = new THREE.Group();
  windscreenGroup.position.set(0, 0.34, 0.14);
  cockpitGroup.add(windscreenGroup);

  const centerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.025), glassMat);
  centerGlass.position.set(0, 0.11, -0.02);
  centerGlass.rotation.x = -0.58;
  windscreenGroup.add(centerGlass);

  for (const side of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.025), glassMat);
    sideGlass.position.set(side * 0.26, 0.10, 0.05);
    sideGlass.rotation.y = side * -0.62;
    sideGlass.rotation.x = -0.46;
    windscreenGroup.add(sideGlass);

    const mullion = createStrutMesh(
      new THREE.Vector3(side * 0.19, 0.0, -0.08),
      new THREE.Vector3(side * 0.18, 0.22, 0.06),
      0.015,
      0.015,
      chromeMat,
      5
    );
    windscreenGroup.add(mullion);
  }

  // Stylized Pilot Silhouette (leather jacket, aviator helmet, silver goggles, fluttering silk scarf)
  const pilotGroup = new THREE.Group();
  pilotGroup.position.set(0, 0.24, 0.62);
  cockpitGroup.add(pilotGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.28), leatherMat);
  torso.position.set(0, 0.06, 0.02);
  pilotGroup.add(torso);

  const helmet = enableShadows(new THREE.Mesh(new THREE.IcosahedronGeometry(0.155, 1), leatherMat));
  helmet.position.set(0, 0.27, 0.0);
  pilotGroup.add(helmet);

  // Aviator goggles perched on helmet brow
  for (const side of [-1, 1]) {
    const goggleRim = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 8), chromeMat);
    goggleRim.rotation.x = Math.PI * 0.5;
    goggleRim.position.set(side * 0.055, 0.30, -0.14);
    pilotGroup.add(goggleRim);
  }

  // Articulated fluttering aviator scarf (2 segments streaming aft)
  const scarfPivot1 = new THREE.Group();
  scarfPivot1.position.set(0.08, 0.16, 0.08);
  pilotGroup.add(scarfPivot1);
  const scarfSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.028, 0.28), scarfMat);
  scarfSeg1.position.set(0, 0, 0.14);
  scarfPivot1.add(scarfSeg1);

  const scarfPivot2 = new THREE.Group();
  scarfPivot2.position.set(0, 0, 0.27);
  scarfPivot1.add(scarfPivot2);
  const scarfSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.26), scarfMat);
  scarfSeg2.position.set(0, 0, 0.13);
  scarfPivot2.add(scarfSeg2);

  // =========================================================================
  // 3. BIPLANE UPPER & LOWER WINGS + ARTICULATED AILERONS + STRUTS
  // =========================================================================
  // Upper wing aligned so tips at x = ±5.65 sit cleanly at AIRCRAFT_CONFIG.wingTipOffset (±5.65, 0.55, 0.35)!
  const halfSpan = AIRCRAFT_CONFIG.wingSpan * 0.5; // 5.70
  const tipOff = AIRCRAFT_CONFIG.wingTipOffset;    // { x: 5.65, y: 0.55, z: 0.35 }
  const upperChord = 1.56;
  const upperZCenter = tipOff.z - upperChord * 0.5; // -0.43 (trailing edge right at z = +0.35!)
  const upperRootY = 0.50;
  const upperTipY = tipOff.y; // +0.55 (subtle graceful dihedral)

  const upperWingYAt = (absX) => upperRootY + (upperTipY - upperRootY) * (absX / halfSpan);

  const upperWingGroup = new THREE.Group();
  upperWingGroup.name = 'UpperWing';
  airframe.add(upperWingGroup);

  // Main cream upper wing span (x from -4.75 to +4.75)
  const upperMainGeom = createLoftedWingGeometry(
    [
      { x: -4.75, y: upperWingYAt(4.75), zCenter: upperZCenter, chord: upperChord, thickness: 0.22 },
      { x: -0.65, y: upperWingYAt(0.65), zCenter: upperZCenter, chord: upperChord, thickness: 0.24 },
      { x: 0.0, y: upperRootY, zCenter: upperZCenter - 0.08, chord: upperChord - 0.16, thickness: 0.24 }, // subtle cockpit notch
      { x: 0.65, y: upperWingYAt(0.65), zCenter: upperZCenter, chord: upperChord, thickness: 0.24 },
      { x: 4.75, y: upperWingYAt(4.75), zCenter: upperZCenter, chord: upperChord, thickness: 0.22 },
    ],
    false,
    false
  );
  upperWingGroup.add(enableShadows(new THREE.Mesh(upperMainGeom, creamMat)));

  // Rounded/tapered crimson upper wingtips (x = ±4.75 to ±5.70)
  // Leading edge sweeps back smoothly while trailing edge stays near z = +0.30..+0.35
  const leftUpperTipGeom = createLoftedWingGeometry(
    [
      { x: -halfSpan, y: upperTipY, zCenter: -0.14, chord: upperChord * 0.56, thickness: 0.10 },
      { x: -5.32, y: upperWingYAt(5.32), zCenter: -0.35, chord: upperChord * 0.88, thickness: 0.17 },
      { x: -4.75, y: upperWingYAt(4.75), zCenter: upperZCenter, chord: upperChord, thickness: 0.22 },
    ],
    true,
    false
  );
  upperWingGroup.add(enableShadows(new THREE.Mesh(leftUpperTipGeom, crimsonMat)));

  const rightUpperTipGeom = createLoftedWingGeometry(
    [
      { x: 4.75, y: upperWingYAt(4.75), zCenter: upperZCenter, chord: upperChord, thickness: 0.22 },
      { x: 5.32, y: upperWingYAt(5.32), zCenter: -0.35, chord: upperChord * 0.88, thickness: 0.17 },
      { x: halfSpan, y: upperTipY, zCenter: -0.14, chord: upperChord * 0.56, thickness: 0.10 },
    ],
    false,
    true
  );
  upperWingGroup.add(enableShadows(new THREE.Mesh(rightUpperTipGeom, crimsonMat)));

  // Upper wing vintage racing stripes & wing roundel insignia
  for (const side of [-1, 1]) {
    const sx = side * 2.55;
    const sy = upperWingYAt(2.55);
    const stripeRed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, upperChord * 0.92), crimsonMat);
    stripeRed.position.set(sx, sy + 0.125, upperZCenter);
    stripeRed.rotation.z = side * 0.009;
    upperWingGroup.add(stripeRed);

    const stripeNavy = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, upperChord * 0.92), navyMat);
    stripeNavy.position.set(sx + side * 0.30, sy + 0.125, upperZCenter);
    stripeNavy.rotation.z = side * 0.009;
    upperWingGroup.add(stripeNavy);

    // Classic aviation roundel on outer top wing
    const rx = side * 4.05;
    const ry = upperWingYAt(4.05);
    const roundelOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.02, 12), navyMat);
    roundelOuter.position.set(rx, ry + 0.125, upperZCenter - 0.04);
    const roundelMid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.025, 12), creamMat);
    roundelMid.position.set(rx, ry + 0.127, upperZCenter - 0.04);
    const roundelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 10), goldMat);
    roundelCore.position.set(rx, ry + 0.129, upperZCenter - 0.04);
    upperWingGroup.add(roundelOuter, roundelMid, roundelCore);
  }

  // Articulated Ailerons mounted along trailing edge of outer upper wing
  const aileronGeom = createControlSurfaceGeometry(1.85, 0.36, 0.11);

  const leftAileron = new THREE.Group();
  leftAileron.name = 'LeftAileron';
  leftAileron.position.set(-3.75, upperWingYAt(3.75) + 0.01, tipOff.z - 0.03);
  leftAileron.add(enableShadows(new THREE.Mesh(aileronGeom, crimsonMat)));
  airframe.add(leftAileron);

  const rightAileron = new THREE.Group();
  rightAileron.name = 'RightAileron';
  rightAileron.position.set(3.75, upperWingYAt(3.75) + 0.01, tipOff.z - 0.03);
  rightAileron.add(enableShadows(new THREE.Mesh(aileronGeom, crimsonMat)));
  airframe.add(rightAileron);

  // Lower Wing (classic staggered biplane lower wing, span 9.8m, gentle upward dihedral)
  const lowerHalfSpan = 4.90;
  const lowerChord = 1.40;
  const lowerZCenter = -0.05; // positive biplane stagger (slightly aft of upper wing)
  const lowerRootY = -0.50;
  const lowerTipY = -0.32;
  const lowerWingYAt = (absX) => lowerRootY + (lowerTipY - lowerRootY) * (absX / lowerHalfSpan);

  const lowerWingGroup = new THREE.Group();
  lowerWingGroup.name = 'LowerWing';
  airframe.add(lowerWingGroup);

  const lowerMainGeom = createLoftedWingGeometry(
    [
      { x: -4.15, y: lowerWingYAt(4.15), zCenter: lowerZCenter, chord: lowerChord, thickness: 0.20 },
      { x: 0.0, y: lowerRootY, zCenter: lowerZCenter, chord: lowerChord, thickness: 0.22 },
      { x: 4.15, y: lowerWingYAt(4.15), zCenter: lowerZCenter, chord: lowerChord, thickness: 0.20 },
    ],
    false,
    false
  );
  lowerWingGroup.add(enableShadows(new THREE.Mesh(lowerMainGeom, creamMat)));

  const leftLowerTipGeom = createLoftedWingGeometry(
    [
      { x: -lowerHalfSpan, y: lowerTipY, zCenter: lowerZCenter + 0.05, chord: lowerChord * 0.56, thickness: 0.09 },
      { x: -4.58, y: lowerWingYAt(4.58), zCenter: lowerZCenter + 0.02, chord: lowerChord * 0.86, thickness: 0.16 },
      { x: -4.15, y: lowerWingYAt(4.15), zCenter: lowerZCenter, chord: lowerChord, thickness: 0.20 },
    ],
    true,
    false
  );
  lowerWingGroup.add(enableShadows(new THREE.Mesh(leftLowerTipGeom, crimsonMat)));

  const rightLowerTipGeom = createLoftedWingGeometry(
    [
      { x: 4.15, y: lowerWingYAt(4.15), zCenter: lowerZCenter, chord: lowerChord, thickness: 0.20 },
      { x: 4.58, y: lowerWingYAt(4.58), zCenter: lowerZCenter + 0.02, chord: lowerChord * 0.86, thickness: 0.16 },
      { x: lowerHalfSpan, y: lowerTipY, zCenter: lowerZCenter + 0.05, chord: lowerChord * 0.56, thickness: 0.09 },
    ],
    false,
    true
  );
  lowerWingGroup.add(enableShadows(new THREE.Mesh(rightLowerTipGeom, crimsonMat)));

  // Lower wing navy accent bands
  for (const side of [-1, 1]) {
    const lx = side * 2.55;
    const ly = lowerWingYAt(2.55);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, lowerChord * 0.92), navyMat);
    band.position.set(lx, ly + 0.115, lowerZCenter);
    band.rotation.z = side * 0.036;
    lowerWingGroup.add(band);
  }

  // ---- Interplane N-Struts, Cabane Struts & Cross-Rigging Wires ----
  const strutsGroup = new THREE.Group();
  strutsGroup.name = 'WingStruts';
  airframe.add(strutsGroup);

  for (const side of [-1, 1]) {
    const ox = side * 3.55;
    const oyTop = upperWingYAt(3.55) - 0.02;
    const oyBot = lowerWingYAt(3.55) + 0.03;

    const topFront = new THREE.Vector3(ox, oyTop, upperZCenter - 0.38);
    const topRear = new THREE.Vector3(ox, oyTop, upperZCenter + 0.36);
    const botFront = new THREE.Vector3(ox, oyBot, lowerZCenter - 0.34);
    const botRear = new THREE.Vector3(ox, oyBot, lowerZCenter + 0.34);

    // Classic biplane N-strut pair + diagonal brace
    strutsGroup.add(createStrutMesh(botFront, topFront, 0.038, 0.038, strutWoodMat, 6));
    strutsGroup.add(createStrutMesh(botRear, topRear, 0.038, 0.038, strutWoodMat, 6));
    strutsGroup.add(createStrutMesh(botFront, topRear, 0.026, 0.026, strutWoodMat, 6));

    // Inner cabane struts connecting fuselage shoulders to upper wing center-section
    const fuseFront = new THREE.Vector3(side * 0.44, 0.18, -1.05);
    const fuseRear = new THREE.Vector3(side * 0.44, 0.18, -0.05);
    const cabTopFront = new THREE.Vector3(side * 0.62, upperWingYAt(0.62) - 0.02, upperZCenter - 0.36);
    const cabTopRear = new THREE.Vector3(side * 0.62, upperWingYAt(0.62) - 0.02, upperZCenter + 0.34);

    strutsGroup.add(createStrutMesh(fuseFront, cabTopFront, 0.032, 0.032, cowlingMat, 6));
    strutsGroup.add(createStrutMesh(fuseRear, cabTopRear, 0.032, 0.032, cowlingMat, 6));
    strutsGroup.add(createStrutMesh(fuseFront, cabTopRear, 0.022, 0.022, cowlingMat, 6));

    // Subtle vintage flying/landing cross-rigging wires
    const rootLow = new THREE.Vector3(side * 0.56, lowerRootY + 0.04, lowerZCenter - 0.25);
    strutsGroup.add(createStrutMesh(rootLow, topFront, 0.011, 0.011, cowlingMat, 4));
    strutsGroup.add(createStrutMesh(cabTopFront, botFront, 0.011, 0.011, cowlingMat, 4));
  }

  // =========================================================================
  // 4. EMPENNAGE: HORIZONTAL TAILPLANE + ELEVATOR, VERTICAL FIN + RUDDER
  // =========================================================================
  const tailGroup = new THREE.Group();
  tailGroup.name = 'Empennage';
  airframe.add(tailGroup);

  // Horizontal stabilizer (span 3.6m, z = 2.66 to 3.24, y = 0.18)
  const hStabGeom = createLoftedWingGeometry([
    { x: -1.80, y: 0.18, zCenter: 3.04, chord: 0.42, thickness: 0.08 },
    { x: -1.35, y: 0.18, zCenter: 2.98, chord: 0.56, thickness: 0.11 },
    { x: 0.0, y: 0.18, zCenter: 2.92, chord: 0.66, thickness: 0.13 },
    { x: 1.35, y: 0.18, zCenter: 2.98, chord: 0.56, thickness: 0.11 },
    { x: 1.80, y: 0.18, zCenter: 3.04, chord: 0.42, thickness: 0.08 },
  ]);
  tailGroup.add(enableShadows(new THREE.Mesh(hStabGeom, creamMat)));

  // Tailplane lower brace struts
  for (const side of [-1, 1]) {
    tailGroup.add(
      createStrutMesh(
        new THREE.Vector3(side * 0.14, -0.05, 3.05),
        new THREE.Vector3(side * 1.10, 0.16, 3.00),
        0.02,
        0.02,
        cowlingMat,
        5
      )
    );
  }

  // Articulated Elevator (hinged cleanly at z = 3.25, y = 0.18)
  const elevator = new THREE.Group();
  elevator.name = 'Elevator';
  elevator.position.set(0, 0.18, 3.25);
  const elevHalfGeom = createControlSurfaceGeometry(1.56, 0.52, 0.10);
  const elevLeftMesh = enableShadows(new THREE.Mesh(elevHalfGeom, crimsonMat));
  elevLeftMesh.position.set(-0.96, 0, 0);
  const elevRightMesh = enableShadows(new THREE.Mesh(elevHalfGeom, crimsonMat));
  elevRightMesh.position.set(0.96, 0, 0);
  // Connecting torque bar across elevator halves
  const elevBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6), cowlingMat);
  elevBar.rotation.z = Math.PI * 0.5;
  elevator.add(elevLeftMesh, elevRightMesh, elevBar);
  airframe.add(elevator);

  // Vertical Stabilizer (swept vintage fin)
  const vFinGeom = createVerticalFinGeometry([
    { y: 0.16, zFront: 2.28, zBack: 3.30, halfThickFront: 0.08, halfThickBack: 0.05 },
    { y: 0.92, zFront: 2.74, zBack: 3.30, halfThickFront: 0.065, halfThickBack: 0.045 },
    { y: 1.48, zFront: 3.06, zBack: 3.30, halfThickFront: 0.04, halfThickBack: 0.032 },
  ]);
  tailGroup.add(enableShadows(new THREE.Mesh(vFinGeom, crimsonMat)));

  // Navy & cream stripe accent on vertical fin
  const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.15, 0.54), navyMat);
  finStripe.position.set(0, 0.72, 3.02);
  tailGroup.add(finStripe);

  // Articulated Rudder (hinged cleanly along tailpost z = 3.31)
  const rudder = new THREE.Group();
  rudder.name = 'Rudder';
  rudder.position.set(0, 0.16, 3.31);
  const rudderGeom = createVerticalFinGeometry([
    { y: -0.18, zFront: 0.0, zBack: 0.56, halfThickFront: 0.045, halfThickBack: 0.015 },
    { y: 0.40, zFront: 0.0, zBack: 0.70, halfThickFront: 0.05, halfThickBack: 0.015 },
    { y: 1.12, zFront: 0.0, zBack: 0.58, halfThickFront: 0.042, halfThickBack: 0.014 },
    { y: 1.38, zFront: 0.0, zBack: 0.30, halfThickFront: 0.03, halfThickBack: 0.012 },
  ]);
  rudder.add(enableShadows(new THREE.Mesh(rudderGeom, crimsonMat)));

  const rudderCreamFlash = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.16, 0.50), creamMat);
  rudderCreamFlash.position.set(0, 0.56, 0.28);
  rudder.add(rudderCreamFlash);
  airframe.add(rudder);

  // =========================================================================
  // 5. LANDING GEAR (EXACT BOTTOM AT y = -AIRCRAFT_CONFIG.gearHeight = -1.55)
  // =========================================================================
  const gearGroup = new THREE.Group();
  gearGroup.name = 'LandingGear';
  airframe.add(gearGroup);

  const wheelRadius = 0.38;
  const wheelWidth = 0.24;
  // 16 radial segments (multiple of 4) ensures exact lowest vertex at wheelCenterY - wheelRadius = -AIRCRAFT_CONFIG.gearHeight
  const wheelCenterY = -AIRCRAFT_CONFIG.gearHeight + wheelRadius; // -1.55 + 0.38 = -1.17
  const gearTrackX = 1.32;
  const gearZ = -1.25;

  const tireGeom = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 16);
  tireGeom.rotateZ(Math.PI * 0.5);
  const rimGeom = new THREE.CylinderGeometry(0.22, 0.22, wheelWidth + 0.025, 12);
  rimGeom.rotateZ(Math.PI * 0.5);
  const hubGeom = new THREE.CylinderGeometry(0.11, 0.12, wheelWidth + 0.06, 8);
  hubGeom.rotateZ(Math.PI * 0.5);

  for (const side of [-1, 1]) {
    const wx = side * gearTrackX;
    const wheelAssembly = new THREE.Group();
    wheelAssembly.position.set(wx, wheelCenterY, gearZ);
    wheelAssembly.add(enableShadows(new THREE.Mesh(tireGeom, tireMat)));
    wheelAssembly.add(enableShadows(new THREE.Mesh(rimGeom, crimsonMat)));
    wheelAssembly.add(enableShadows(new THREE.Mesh(hubGeom, chromeMat)));
    gearGroup.add(wheelAssembly);

    // Classic V-struts from lower fuselage longerons to axle hub
    const axleMount = new THREE.Vector3(side * (gearTrackX - 0.16), wheelCenterY, gearZ);
    const fuseFwd = new THREE.Vector3(side * 0.44, -0.54, gearZ - 0.56);
    const fuseAft = new THREE.Vector3(side * 0.44, -0.54, gearZ + 0.56);
    gearGroup.add(createStrutMesh(fuseFwd, axleMount, 0.044, 0.038, cowlingMat, 6));
    gearGroup.add(createStrutMesh(fuseAft, axleMount, 0.044, 0.038, cowlingMat, 6));
  }

  // Solid main cross-axle spreader bar + diagonal shock-wire X-bracing
  gearGroup.add(
    createStrutMesh(
      new THREE.Vector3(-gearTrackX, wheelCenterY, gearZ),
      new THREE.Vector3(gearTrackX, wheelCenterY, gearZ),
      0.034,
      0.034,
      cowlingMat,
      6
    )
  );
  gearGroup.add(
    createStrutMesh(
      new THREE.Vector3(-0.44, -0.54, gearZ),
      new THREE.Vector3(gearTrackX - 0.18, wheelCenterY, gearZ),
      0.015,
      0.015,
      cowlingMat,
      4
    )
  );
  gearGroup.add(
    createStrutMesh(
      new THREE.Vector3(0.44, -0.54, gearZ),
      new THREE.Vector3(-(gearTrackX - 0.18), wheelCenterY, gearZ),
      0.015,
      0.015,
      cowlingMat,
      4
    )
  );

  // Rear tailwheel + slanted fork (lowest point = -0.88, cleanly above -1.55)
  const tailWheelPos = new THREE.Vector3(0, -0.72, 3.26);
  gearGroup.add(
    createStrutMesh(new THREE.Vector3(0, -0.06, 2.98), tailWheelPos, 0.026, 0.022, cowlingMat, 5)
  );
  const tailTireGeom = new THREE.CylinderGeometry(0.16, 0.16, 0.10, 12);
  tailTireGeom.rotateZ(Math.PI * 0.5);
  const tailWheelMesh = enableShadows(new THREE.Mesh(tailTireGeom, tireMat));
  tailWheelMesh.position.copy(tailWheelPos);
  gearGroup.add(tailWheelMesh);

  // =========================================================================
  // 6. WINGTIP & TAIL NAVIGATION LIGHTS + EXACT WINGTIP MARKERS
  // =========================================================================
  const navBulbGeom = new THREE.OctahedronGeometry(0.085, 0);

  const leftNavLight = new THREE.Mesh(navBulbGeom, navRedMat);
  leftNavLight.position.set(-halfSpan + 0.03, upperTipY + 0.02, -0.36);
  airframe.add(leftNavLight);

  const rightNavLight = new THREE.Mesh(navBulbGeom, navGreenMat);
  rightNavLight.position.set(halfSpan - 0.03, upperTipY + 0.02, -0.36);
  airframe.add(rightNavLight);

  const tailNavLight = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), navWhiteMat);
  tailNavLight.position.set(0, 1.54, 3.24);
  airframe.add(tailNavLight);

  // Exact wingtip contrail emitter anchors (aligned to AIRCRAFT_CONFIG.wingTipOffset)
  const leftTipMarker = new THREE.Object3D();
  leftTipMarker.position.set(-tipOff.x, tipOff.y, tipOff.z);
  airframe.add(leftTipMarker);

  const rightTipMarker = new THREE.Object3D();
  rightTipMarker.position.set(tipOff.x, tipOff.y, tipOff.z);
  airframe.add(rightTipMarker);

  // =========================================================================
  // 7. NOSE PROPELLER ASSEMBLY (propGroup, propBlades, propDisc)
  // =========================================================================
  const propGroup = new THREE.Group();
  propGroup.name = 'PropellerAssembly';
  propGroup.position.set(0, -0.15, -3.56);
  airframe.add(propGroup);

  // Polished chrome nose spinner cone pointing along -Z
  const spinnerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.16, 10), chromeMat);
  spinnerBase.rotation.x = Math.PI * 0.5;
  spinnerBase.position.set(0, 0, -0.04);
  const spinnerTip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 10), chromeMat);
  spinnerTip.rotation.x = -Math.PI * 0.5;
  spinnerTip.position.set(0, 0, -0.33);
  propGroup.add(spinnerBase, spinnerTip);

  // 2 sculpted tapered wooden/metallic propeller blades
  const propBlades = new THREE.Group();
  propBlades.name = 'PropellerBlades';
  propGroup.add(propBlades);

  for (const dir of [-1, 1]) {
    const bladeContainer = new THREE.Group();
    // Subtle blade pitch twist for realistic 3D look
    bladeContainer.rotation.y = dir * 0.24;

    const innerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.86, 0.036), propWoodMat);
    innerBlade.position.set(0, dir * 0.55, -0.05);
    innerBlade.castShadow = true;

    const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.20, 0.026), goldMat);
    bladeTip.position.set(0, dir * 1.05, -0.05);

    const tipEdge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.022), crimsonMat);
    tipEdge.position.set(0, dir * 1.15, -0.05);

    bladeContainer.add(innerBlade, bladeTip, tipEdge);
    propBlades.add(bladeContainer);
  }

  // Semi-transparent circular spinning propeller blur disc
  const propDiscTexture = createPropellerBlurTexture();
  const propDiscMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: propDiscTexture,
    transparent: true,
    opacity: 0.08 + AIRCRAFT_CONFIG.initialThrottle * 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const propDisc = new THREE.Mesh(new THREE.CircleGeometry(1.18, 32), propDiscMat);
  propDisc.name = 'PropellerBlurDisc';
  propDisc.position.set(0, 0, -0.06);
  propGroup.add(propDisc);

  // =========================================================================
  // 8. WORLD-SPACE WINGTIP CONTRAILS & CRASH VFX (ADDED DIRECTLY TO SCENE)
  // =========================================================================
  const contrailGroup = new THREE.Group();
  contrailGroup.name = 'SkyVoyagerContrails';

  const contrailMaterial = createContrailRibbonMaterial();
  const leftTrail = createSingleContrailTrail(contrailMaterial);
  const rightTrail = createSingleContrailTrail(contrailMaterial);
  contrailGroup.add(leftTrail.mesh, rightTrail.mesh);

  const crashSystem = createCrashVfxSystem();

  if (scene) {
    scene.add(group);
    scene.add(contrailGroup);
    scene.add(crashSystem.group);
  }

  const contrailsInfo = {
    group: contrailGroup,
    leftMesh: leftTrail.mesh,
    rightMesh: rightTrail.mesh,
    intensity: 0,
    activePoints: 0,
    leftActivePoints: 0,
    rightActivePoints: 0,
    maxPoints: MAX_TRAIL_POINTS,
  };

  const parts = {
    airframe,
    fuselageGroup,
    upperWingGroup,
    lowerWingGroup,
    leftAileron,
    rightAileron,
    elevator,
    rudder,
    propGroup,
    propBlades,
    propDisc,
    leftNavLight,
    rightNavLight,
    tailNavLight,
    contrails: contrailsInfo,
    crashVfx: crashSystem.state,
  };

  // =========================================================================
  // PRE-ALLOCATED SCRATCH VARIABLES (ZERO PER-FRAME ALLOCATIONS!)
  // =========================================================================
  const tmpLeftTip = new THREE.Vector3();
  const tmpRightTip = new THREE.Vector3();
  const tmpRightAxis = new THREE.Vector3();
  const tmpUpAxis = new THREE.Vector3();
  const tmpDummyPos = new THREE.Vector3();
  const tmpDummyScale = new THREE.Vector3();
  const tmpDummyQuat = new THREE.Quaternion();
  const tmpMatrix = new THREE.Matrix4();
  const tmpColor = new THREE.Color();

  // Internal runtime animation states
  let curAileron = 0;
  let curElevator = 0;
  let curRudder = 0;
  let curContrailIntensity = 0;
  let sampleTimer = 0;
  let animClock = 0;
  let hasPrevLeftTip = false;
  const prevLeftTip = new THREE.Vector3();

  // -------------------------------------------------------------------------
  // Helper: Get Current Wingtip World Positions
  // -------------------------------------------------------------------------
  function getWingtipWorldPositions(outLeft, outRight) {
    group.updateMatrixWorld(true);
    const left = outLeft || new THREE.Vector3();
    const right = outRight || new THREE.Vector3();
    leftTipMarker.getWorldPosition(left);
    rightTipMarker.getWorldPosition(right);
    return { left, right };
  }

  // -------------------------------------------------------------------------
  // Helper: Contrail Ribbon Update (Zero Allocations)
  // -------------------------------------------------------------------------
  function pushTrailSample(trail, tipPos, rightVec, upVec, baseAlpha) {
    // Shift existing samples back by 1 (reuse pre-allocated sample objects!)
    const last = trail.samples[MAX_TRAIL_POINTS - 1];
    for (let i = MAX_TRAIL_POINTS - 1; i > 0; i--) {
      trail.samples[i] = trail.samples[i - 1];
    }
    trail.samples[0] = last;

    last.pos.copy(tipPos);
    last.right.copy(rightVec);
    last.up.copy(upVec);
    last.age = 0;
    last.baseAlpha = baseAlpha;
    last.active = baseAlpha > 0.005;

    if (trail.count < MAX_TRAIL_POINTS) {
      trail.count++;
    }
  }

  function rebuildTrailGeometry(trail, dt, liveTipPos, rightVec, upVec, liveAlpha) {
    const samples = trail.samples;
    const positions = trail.positions;
    const alphas = trail.alphas;
    const vertsPerRibbon = MAX_TRAIL_POINTS * 2;

    // Anchor head sample to live wingtip for seamless attachment
    if (trail.count > 0) {
      samples[0].pos.copy(liveTipPos);
      samples[0].right.copy(rightVec);
      samples[0].up.copy(upVec);
      samples[0].age = 0;
      samples[0].baseAlpha = liveAlpha;
      samples[0].active = liveAlpha > 0.005;
    }

    let activePts = 0;
    for (let i = 0; i < MAX_TRAIL_POINTS; i++) {
      const s = samples[i];
      if (i > 0 && i < trail.count) {
        s.age += dt;
      }

      const valid = i < trail.count && s.age < TRAIL_LIFETIME;
      const lifeRatio = valid ? clamp(1 - s.age / TRAIL_LIFETIME, 0, 1) : 0;
      // Smooth fade along length + taper off cleanly at newest tip
      const headTaper = i === 0 ? 0.65 : 1.0;
      const alpha = valid ? s.baseAlpha * lifeRatio * lifeRatio * headTaper : 0;

      if (alpha > 0.008) {
        activePts++;
      }

      // Gently diffuse/widen trail as vapor ages; collapse width when alpha is zero to prevent stray ribbons
      const halfWidth = alpha > 0.004 ? 0.13 + (1 - lifeRatio) * 0.34 : 0.0;

      // Fallback position for unused tail vertices = last valid sample (avoids stray triangles to origin)
      const src = valid ? s : trail.count > 0 ? samples[trail.count - 1] : s;
      const px = src.pos.x;
      const py = src.pos.y;
      const pz = src.pos.z;

      // Ribbon 0: spans along aircraft local right axis
      const v0 = i * 2;
      const rx = src.right.x * halfWidth;
      const ry = src.right.y * halfWidth;
      const rz = src.right.z * halfWidth;

      positions[v0 * 3] = px - rx;
      positions[v0 * 3 + 1] = py - ry;
      positions[v0 * 3 + 2] = pz - rz;
      positions[(v0 + 1) * 3] = px + rx;
      positions[(v0 + 1) * 3 + 1] = py + ry;
      positions[(v0 + 1) * 3 + 2] = pz + rz;
      alphas[v0] = alpha;
      alphas[v0 + 1] = alpha;

      // Ribbon 1: spans along aircraft local up axis (crossed '+' ribbon!)
      const v1 = vertsPerRibbon + i * 2;
      const ux = src.up.x * halfWidth;
      const uy = src.up.y * halfWidth;
      const uz = src.up.z * halfWidth;

      positions[v1 * 3] = px - ux;
      positions[v1 * 3 + 1] = py - uy;
      positions[v1 * 3 + 2] = pz - uz;
      positions[(v1 + 1) * 3] = px + ux;
      positions[(v1 + 1) * 3 + 1] = py + uy;
      positions[(v1 + 1) * 3 + 2] = pz + uz;
      alphas[v1] = alpha;
      alphas[v1 + 1] = alpha;
    }

    trail.activePoints = activePts;
    trail.mesh.visible = activePts > 1;
    trail.posAttr.needsUpdate = true;
    trail.alphaAttr.needsUpdate = true;
  }

  function clearTrail(trail) {
    trail.count = 0;
    trail.activePoints = 0;
    for (let i = 0; i < MAX_TRAIL_POINTS; i++) {
      const s = trail.samples[i];
      s.pos.set(0, 0, 0);
      s.age = TRAIL_LIFETIME;
      s.baseAlpha = 0;
      s.active = false;
    }
    trail.positions.fill(0);
    trail.alphas.fill(0);
    trail.posAttr.needsUpdate = true;
    trail.alphaAttr.needsUpdate = true;
    trail.mesh.visible = false;
  }

  // -------------------------------------------------------------------------
  // Crash Sparks / Explosion & Water Splash VFX Trigger & Step
  // -------------------------------------------------------------------------
  function triggerCrash(position, type = 'terrain') {
    const isWater = type === 'water';
    const px = position?.x ?? group.position.x;
    const py = position?.y ?? group.position.y;
    const pz = position?.z ?? group.position.z;

    const cs = crashSystem;
    cs.group.visible = true;
    cs.state.active = true;
    cs.state.type = isWater ? 'water' : 'terrain';
    cs.state.elapsed = 0;

    // Subtle visual damage slump on airframe
    airframe.rotation.set(isWater ? -0.14 : 0.12, 0, isWater ? 0.16 : -0.18);

    // Impact core flash setup
    cs.coreMesh.position.set(px, py + 0.4, pz);
    cs.coreMesh.scale.setScalar(1.0);
    cs.coreMesh.material.color.setHex(isWater ? 0xd8f8ff : 0xffcc44);
    cs.coreMesh.material.opacity = 0.92;
    cs.coreMesh.visible = true;

    // Spawn 64 sparks / splash droplets
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = cs.sparks[i];
      const theta = Math.random() * Math.PI * 2;
      const phi = isWater
        ? Math.random() * Math.PI * 0.36 // tall upward geyser cone
        : Math.random() * Math.PI * 0.48; // wide radial burst

      const speed = isWater ? 11 + Math.random() * 24 : 9 + Math.random() * 28;
      const horiz = Math.sin(phi) * speed;
      const vy = Math.cos(phi) * speed + (isWater ? 5.0 : 3.0);

      p.pos.set(
        px + (Math.random() - 0.5) * 1.4,
        py + 0.25 + Math.random() * 0.7,
        pz + (Math.random() - 0.5) * 1.4
      );
      p.vel.set(Math.cos(theta) * horiz, vy, Math.sin(theta) * horiz);
      p.rot.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      p.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      p.age = 0;
      p.life = isWater ? 0.85 + Math.random() * 1.25 : 0.75 + Math.random() * 1.35;
      p.baseScale = isWater ? 0.55 + Math.random() * 1.05 : 0.5 + Math.random() * 0.95;
      p.gravity = isWater ? -22.0 : -17.5;
      p.drag = isWater ? 0.988 : 0.982;
      p.active = true;

      if (isWater) {
        // Mix of bright white/cyan splash droplets + occasional hot metallic spark
        const roll = Math.random();
        if (roll < 0.55) {
          p.colorStart.setHex(0xffffff);
          p.colorEnd.setHex(0x88e6ff);
        } else if (roll < 0.85) {
          p.colorStart.setHex(0x7be8ff);
          p.colorEnd.setHex(0x2ea6e0);
        } else {
          p.colorStart.setHex(0xfff1a8);
          p.colorEnd.setHex(0xff7a1a);
        }
      } else {
        // Fiery terrain impact sparks: white-hot, yellow, glowing orange
        const roll = Math.random();
        if (roll < 0.3) {
          p.colorStart.setHex(0xffffff);
          p.colorEnd.setHex(0xffb703);
        } else if (roll < 0.7) {
          p.colorStart.setHex(0xffe066);
          p.colorEnd.setHex(0xf75c03);
        } else {
          p.colorStart.setHex(0xff8c00);
          p.colorEnd.setHex(0xb81d13);
        }
      }

      tmpDummyQuat.setFromEuler(p.rot);
      tmpDummyScale.setScalar(p.baseScale);
      tmpMatrix.compose(p.pos, tmpDummyQuat, tmpDummyScale);
      cs.sparkMesh.setMatrixAt(i, tmpMatrix);
      cs.sparkMesh.setColorAt(i, p.colorStart);
    }

    // Spawn 28 smoke / water-spray plumes
    for (let i = 0; i < PUFF_COUNT; i++) {
      const p = cs.puffs[i];
      const theta = Math.random() * Math.PI * 2;
      const radialSpeed = isWater ? 4 + Math.random() * 11 : 2.5 + Math.random() * 9;

      p.pos.set(
        px + (Math.random() - 0.5) * 2.2,
        py + 0.4 + Math.random() * 1.1,
        pz + (Math.random() - 0.5) * 2.2
      );
      p.vel.set(
        Math.cos(theta) * radialSpeed,
        isWater ? 6 + Math.random() * 12 : 4 + Math.random() * 9.5,
        Math.sin(theta) * radialSpeed
      );
      p.rot.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      p.rotVel.set(
        (Math.random() - 0.5) * 3.5,
        (Math.random() - 0.5) * 3.5,
        (Math.random() - 0.5) * 3.5
      );
      p.age = 0;
      p.life = isWater ? 1.1 + Math.random() * 1.3 : 1.4 + Math.random() * 1.8;
      p.startScale = isWater ? 0.75 + Math.random() * 0.5 : 0.65 + Math.random() * 0.55;
      p.endScale = isWater ? 2.6 + Math.random() * 1.6 : 2.8 + Math.random() * 2.2;
      p.gravity = isWater ? -9.5 : 1.8; // Smoke buoys upward; sea spray falls back down
      p.drag = 0.955;
      p.active = true;

      if (isWater) {
        p.colorStart.setHex(0xf2fcff);
        p.colorEnd.setHex(0x9be2f5);
      } else {
        const fiery = i < 10;
        p.colorStart.setHex(fiery ? 0xff922b : 0x454952);
        p.colorEnd.setHex(0x23262b);
      }

      tmpDummyQuat.setFromEuler(p.rot);
      tmpDummyScale.setScalar(p.startScale);
      tmpMatrix.compose(p.pos, tmpDummyQuat, tmpDummyScale);
      cs.puffMesh.setMatrixAt(i, tmpMatrix);
      cs.puffMesh.setColorAt(i, p.colorStart);
    }

    cs.sparkMesh.instanceMatrix.needsUpdate = true;
    if (cs.sparkMesh.instanceColor) cs.sparkMesh.instanceColor.needsUpdate = true;
    cs.puffMesh.instanceMatrix.needsUpdate = true;
    if (cs.puffMesh.instanceColor) cs.puffMesh.instanceColor.needsUpdate = true;
    cs.state.particleCount = SPARK_COUNT + PUFF_COUNT;
  }

  function updateCrashVfx(dt) {
    const cs = crashSystem;
    if (!cs.state.active) return;

    cs.state.elapsed += dt;

    // Update impact flash core
    const coreT = clamp(cs.state.elapsed / 0.45, 0, 1);
    if (coreT < 1) {
      cs.coreMesh.visible = true;
      const coreScale = 1.0 + coreT * (cs.state.type === 'water' ? 3.8 : 4.2);
      cs.coreMesh.scale.setScalar(coreScale);
      cs.coreMesh.material.opacity = (1 - coreT) * (1 - coreT) * 0.88;
    } else {
      cs.coreMesh.visible = false;
    }

    let alive = 0;
    const frameDragScale = dt * 60;

    // Update sparks / splash droplets
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = cs.sparks[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        tmpDummyScale.set(0, 0, 0);
        tmpMatrix.compose(p.pos, tmpDummyQuat.identity(), tmpDummyScale);
        cs.sparkMesh.setMatrixAt(i, tmpMatrix);
        continue;
      }

      alive++;
      const t = p.age / p.life;
      const damp = Math.pow(p.drag, frameDragScale);
      p.vel.multiplyScalar(damp);
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const scale = p.baseScale * (1 - t * 0.85);
      tmpDummyQuat.setFromEuler(p.rot);
      tmpDummyScale.setScalar(Math.max(0.01, scale));
      tmpMatrix.compose(p.pos, tmpDummyQuat, tmpDummyScale);
      cs.sparkMesh.setMatrixAt(i, tmpMatrix);

      tmpColor.copy(p.colorStart).lerp(p.colorEnd, t);
      cs.sparkMesh.setColorAt(i, tmpColor);
    }

    // Update smoke / sea-foam plumes
    for (let i = 0; i < PUFF_COUNT; i++) {
      const p = cs.puffs[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        tmpDummyScale.set(0, 0, 0);
        tmpMatrix.compose(p.pos, tmpDummyQuat.identity(), tmpDummyScale);
        cs.puffMesh.setMatrixAt(i, tmpMatrix);
        continue;
      }

      alive++;
      const t = p.age / p.life;
      const damp = Math.pow(p.drag, frameDragScale);
      p.vel.multiplyScalar(damp);
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      // Expand quickly, then shrink out cleanly in final third
      const grow = p.startScale + (p.endScale - p.startScale) * Math.min(1, t * 1.4);
      const fadeOut = t > 0.65 ? clamp(1 - (t - 0.65) / 0.35, 0, 1) : 1;
      const scale = grow * fadeOut;

      tmpDummyQuat.setFromEuler(p.rot);
      tmpDummyScale.setScalar(Math.max(0.001, scale));
      tmpMatrix.compose(p.pos, tmpDummyQuat, tmpDummyScale);
      cs.puffMesh.setMatrixAt(i, tmpMatrix);

      tmpColor.copy(p.colorStart).lerp(p.colorEnd, Math.min(1, t * 1.5));
      cs.puffMesh.setColorAt(i, tmpColor);
    }

    cs.sparkMesh.instanceMatrix.needsUpdate = true;
    if (cs.sparkMesh.instanceColor) cs.sparkMesh.instanceColor.needsUpdate = true;
    cs.puffMesh.instanceMatrix.needsUpdate = true;
    if (cs.puffMesh.instanceColor) cs.puffMesh.instanceColor.needsUpdate = true;

    cs.state.particleCount = alive;
    if (alive === 0 && !cs.coreMesh.visible) {
      cs.state.active = false;
      cs.group.visible = false;
    }
  }

  // -------------------------------------------------------------------------
  // Reset Aircraft Visuals, Contrails & Crash VFX
  // -------------------------------------------------------------------------
  function reset() {
    airframe.position.set(0, 0, 0);
    airframe.rotation.set(0, 0, 0);

    curAileron = 0;
    curElevator = 0;
    curRudder = 0;
    leftAileron.rotation.x = 0;
    rightAileron.rotation.x = 0;
    elevator.rotation.x = 0;
    rudder.rotation.y = 0;

    propDisc.material.opacity = 0.08 + AIRCRAFT_CONFIG.initialThrottle * 0.42;

    // Clear wingtip contrails
    curContrailIntensity = 0;
    sampleTimer = 0;
    hasPrevLeftTip = false;
    clearTrail(leftTrail);
    clearTrail(rightTrail);
    contrailsInfo.intensity = 0;
    contrailsInfo.activePoints = 0;
    contrailsInfo.leftActivePoints = 0;
    contrailsInfo.rightActivePoints = 0;

    // Clear & hide crash VFX
    const cs = crashSystem;
    cs.state.active = false;
    cs.state.type = null;
    cs.state.particleCount = 0;
    cs.state.elapsed = 0;
    cs.group.visible = false;
    cs.coreMesh.visible = false;
    tmpDummyScale.set(0, 0, 0);
    tmpMatrix.compose(tmpDummyPos.set(0, 0, 0), tmpDummyQuat.identity(), tmpDummyScale);
    for (let i = 0; i < SPARK_COUNT; i++) {
      cs.sparks[i].active = false;
      cs.sparkMesh.setMatrixAt(i, tmpMatrix);
    }
    for (let i = 0; i < PUFF_COUNT; i++) {
      cs.puffs[i].active = false;
      cs.puffMesh.setMatrixAt(i, tmpMatrix);
    }
    cs.sparkMesh.instanceMatrix.needsUpdate = true;
    cs.puffMesh.instanceMatrix.needsUpdate = true;
  }

  // -------------------------------------------------------------------------
  // Per-Frame Update (Zero Allocations)
  // -------------------------------------------------------------------------
  function update(rawDt, state = {}) {
    const dt = clamp(rawDt || 0, 0, 0.1);
    animClock += dt;

    // 1. Sync root transform with flight physics state
    if (state.position) {
      group.position.set(state.position.x, state.position.y, state.position.z);
    }
    if (state.quaternion) {
      group.quaternion.set(
        state.quaternion.x,
        state.quaternion.y,
        state.quaternion.z,
        state.quaternion.w
      );
    }

    const throttle = clamp(state.throttle ?? AIRCRAFT_CONFIG.initialThrottle, 0, 1);
    const airspeed = Math.max(0, state.airspeed ?? 0);
    const pitchInput = clamp(state.pitchInput ?? state.controlSurface?.elevator ?? 0, -1, 1);
    const rollInput = clamp(state.rollInput ?? state.controlSurface?.aileron ?? 0, -1, 1);
    const yawInput = clamp(state.yawInput ?? state.controlSurface?.rudder ?? 0, -1, 1);
    const gLoad = state.gLoad ?? 1.0;
    const turnRate = state.turnRate ?? 0;
    const isGrounded = Boolean(state.isGrounded);
    const crashed = Boolean(state.crashed);

    // 2. Propeller RPM & semi-transparent blur disc opacity
    const rpm = crashed ? 0 : 6 + throttle * 52 + airspeed * 0.25;
    propGroup.rotation.z -= rpm * dt;
    // Slight secondary phase swirl on blur disc for realistic shimmer at high throttle
    propDisc.rotation.z += rpm * 0.12 * dt;
    propDisc.material.opacity = crashed ? 0.0 : 0.08 + throttle * 0.42;

    // 3. Smooth control surface deflections (ailerons, elevator, rudder)
    const smooth = 1 - Math.exp(-14 * dt);
    const targetAileron = crashed ? 0 : rollInput * 0.44;
    const targetElevator = crashed ? 0 : -pitchInput * 0.44;
    const targetRudder = crashed ? 0 : yawInput * 0.46;

    curAileron += (targetAileron - curAileron) * smooth;
    curElevator += (targetElevator - curElevator) * smooth;
    curRudder += (targetRudder - curRudder) * smooth;

    leftAileron.rotation.x = curAileron;
    rightAileron.rotation.x = -curAileron;
    elevator.rotation.x = curElevator;
    rudder.rotation.y = curRudder;

    // 4. Pilot scarf flutter & subtle tail nav strobe pulse
    const windFactor = clamp(0.25 + throttle * 0.65 + airspeed * 0.015, 0.2, 1.8);
    scarfPivot1.rotation.y = Math.sin(animClock * 11 * windFactor) * 0.22;
    scarfPivot1.rotation.x = 0.08 + Math.cos(animClock * 9 * windFactor) * 0.1;
    scarfPivot2.rotation.y = Math.sin(animClock * 14 * windFactor - 1.1) * 0.34;
    const strobePulse = Math.pow(Math.max(0, Math.sin(animClock * 4.5)), 6);
    navWhiteMat.emissiveIntensity = 1.2 + strobePulse * 1.8;

    // 5. Wingtip Contrail Intensity & World-Space Ribbon Update
    let targetIntensity = 0;
    if (!isGrounded && !crashed) {
      if (airspeed > 32) {
        const speedScale = clamp((airspeed - 32) / 36, 0, 1);
        const gFactor = clamp((gLoad - 1.35) / 1.35, 0, 1);
        const turnFactor = clamp((Math.abs(turnRate) - 0.45) / 0.85, 0, 1);

        let inputFactor = 0;
        if (airspeed > 46) {
          const pitchF = clamp((Math.abs(pitchInput) - 0.35) / 0.65, 0, 1);
          const rollF = clamp((Math.abs(rollInput) - 0.45) / 0.55, 0, 1);
          const highSpeedBoost = clamp((airspeed - 46) / 22, 0.35, 1);
          inputFactor = Math.max(pitchF, rollF) * highSpeedBoost;
        }

        targetIntensity = Math.max(gFactor, turnFactor, inputFactor) * (0.48 + 0.52 * speedScale);
      }

      if (airspeed > 68) {
        const whisper = clamp(0.16 + ((airspeed - 68) / 30) * 0.18, 0.16, 0.34);
        targetIntensity = Math.max(targetIntensity, whisper);
      }
    }

    const attackRate = targetIntensity > curContrailIntensity ? 9.0 : 4.2;
    curContrailIntensity +=
      (targetIntensity - curContrailIntensity) * (1 - Math.exp(-attackRate * dt));
    if (curContrailIntensity < 0.004 && targetIntensity === 0) {
      curContrailIntensity = 0;
    }

    // Update world matrices before sampling wingtips (prevents 1-frame trail detachment)
    group.updateMatrixWorld(true);
    leftTipMarker.getWorldPosition(tmpLeftTip);
    rightTipMarker.getWorldPosition(tmpRightTip);

    // Guard against abrupt world teleports (e.g., respawn without explicit reset)
    if (hasPrevLeftTip && prevLeftTip.distanceToSquared(tmpLeftTip) > 2500) {
      clearTrail(leftTrail);
      clearTrail(rightTrail);
    }
    prevLeftTip.copy(tmpLeftTip);
    hasPrevLeftTip = true;

    // Local right (+X) and up (+Y) axes rotated into world space for crossed-ribbon orientation
    tmpRightAxis.set(1, 0, 0).applyQuaternion(group.quaternion);
    tmpUpAxis.set(0, 1, 0).applyQuaternion(group.quaternion);

    const emitAlpha = curContrailIntensity * 0.85;

    // Reset expired trail buffers before starting a fresh burst so ribbons never stretch across old gaps
    if (leftTrail.activePoints === 0 && rightTrail.activePoints === 0 && emitAlpha <= 0.005) {
      if (leftTrail.count > 0) clearTrail(leftTrail);
      if (rightTrail.count > 0) clearTrail(rightTrail);
    }

    sampleTimer += dt;
    if (sampleTimer >= TRAIL_SAMPLE_INTERVAL) {
      sampleTimer %= TRAIL_SAMPLE_INTERVAL;
      // Keep sampling while emitting OR while existing points are still fading out
      if (emitAlpha > 0.005 || leftTrail.activePoints > 0 || rightTrail.activePoints > 0) {
        // Seed initial anchor point when starting a brand-new contrail burst
        if (leftTrail.count === 0 && emitAlpha > 0.005) {
          pushTrailSample(leftTrail, tmpLeftTip, tmpRightAxis, tmpUpAxis, emitAlpha);
          pushTrailSample(rightTrail, tmpRightTip, tmpRightAxis, tmpUpAxis, emitAlpha);
        }
        pushTrailSample(leftTrail, tmpLeftTip, tmpRightAxis, tmpUpAxis, emitAlpha);
        pushTrailSample(rightTrail, tmpRightTip, tmpRightAxis, tmpUpAxis, emitAlpha);
      }
    }

    rebuildTrailGeometry(leftTrail, dt, tmpLeftTip, tmpRightAxis, tmpUpAxis, emitAlpha);
    rebuildTrailGeometry(rightTrail, dt, tmpRightTip, tmpRightAxis, tmpUpAxis, emitAlpha);

    contrailsInfo.intensity = curContrailIntensity;
    contrailsInfo.leftActivePoints = leftTrail.activePoints;
    contrailsInfo.rightActivePoints = rightTrail.activePoints;
    contrailsInfo.activePoints = leftTrail.activePoints + rightTrail.activePoints;

    // 6. Crash VFX Particle Simulation
    updateCrashVfx(dt);
  }

  return {
    group,
    parts,
    update,
    triggerCrash,
    reset,
    getWingtipWorldPositions,
  };
}
