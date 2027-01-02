/**
 * SkyVoyager — Procedural Low-Poly Archipelago World, Atmosphere, Airport & Rings
 *
 * Builds the entire stylized 3D environment:
 *   - Gradient sky dome, warm northeastern sun orb & directional/hemisphere lighting
 *   - Vast blue ocean skirt + faceted low-poly animated inner sea
 *   - Exact heightfield-matched low-poly archipelago terrain + instanced island trees
 *   - Beachfront airport runway (markings, numbers 36/18, navigation & sequential approach lights,
 *     control tower with rotating radar & beacon, hangar, animated striped windsock)
 *   - 38 drifting rounded low-poly cumulus cloud clusters
 *   - Golden glowing floating ring course with anti-tunneling pass detection & particle bursts
 */

import * as THREE from 'three';
import { WORLD, RUNWAY, RING_CONFIG, ISLANDS } from './config.js';
import {
  getTerrainHeight,
  getTerrainBiome,
  getTerrainNormal,
  isInRunwayClearZone,
  buildRingCourse,
} from './terrain.js';

// ---------------------------------------------------------------------------
// Deterministic utilities & reusable scratch objects (zero per-frame allocs)
// ---------------------------------------------------------------------------

function createRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function setSRGBColorSpace(tex) {
  if (tex && 'colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
}

const SUN_DIR = new THREE.Vector3(0.55, 0.54, -0.64).normalize();
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _tmpColorB = new THREE.Color();

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (glow sprites & crisp airport runway surface)
// ---------------------------------------------------------------------------

function createRadialGlowTexture(innerHex, midHex, size = 128) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, innerHex);
  grad.addColorStop(0.32, midHex);
  grad.addColorStop(0.68, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  setSRGBColorSpace(tex);
  return tex;
}

function createRunwayTexture() {
  if (typeof document === 'undefined') return null;
  const W = 512;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = createRng(40917);

  // 1. Dark weathered asphalt base (#2d3238)
  ctx.fillStyle = '#2d3238';
  ctx.fillRect(0, 0, W, H);

  // Subtle paved shoulder edge borders
  ctx.fillStyle = '#363c44';
  ctx.fillRect(0, 0, 20, H);
  ctx.fillRect(W - 20, 0, 20, H);

  // Deterministic asphalt grain & faint longitudinal wear streaks
  for (let i = 0; i < 4200; i++) {
    const gx = rand() * W;
    const gy = rand() * H;
    const gw = 1 + rand() * 3;
    const gh = 2 + rand() * 8;
    const shade = 38 + Math.floor(rand() * 22);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 9}, 0.22)`;
    ctx.fillRect(gx, gy, gw, gh);
  }

  // Subtle rubber tire touchdown wear smudges near both touchdown zones
  const drawSkidZone = (centerY) => {
    const grad = ctx.createRadialGradient(W * 0.5, centerY, 12, W * 0.5, centerY, 150);
    grad.addColorStop(0, 'rgba(15, 17, 20, 0.36)');
    grad.addColorStop(0.6, 'rgba(18, 20, 24, 0.16)');
    grad.addColorStop(1, 'rgba(18, 20, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(W * 0.22, centerY - 170, W * 0.56, 340);
  };
  drawSkidZone(H * 0.22);
  drawSkidZone(H * 0.78);

  const paintWhite = '#f4f7fb';
  ctx.fillStyle = paintWhite;

  // 2. Crisp white solid side edge lines
  const edgeOffset = 28;
  const edgeWidth = 11;
  ctx.fillRect(edgeOffset, 28, edgeWidth, H - 56);
  ctx.fillRect(W - edgeOffset - edgeWidth, 28, edgeWidth, H - 56);

  // 3. Crisp black-and-white zebra threshold markings (piano keys) at BOTH ends
  const drawThresholdBars = (startY, barH) => {
    // High-contrast dark asphalt backing pad behind piano keys
    ctx.fillStyle = '#1e2227';
    ctx.fillRect(edgeOffset + edgeWidth + 6, startY - 6, W - 2 * (edgeOffset + edgeWidth + 6), barH + 12);

    ctx.fillStyle = paintWhite;
    const barW = 24;
    const gap = 17;
    const centerGap = 36;
    const leftStart = W * 0.5 - centerGap * 0.5 - 4 * barW - 3 * gap;
    const rightStart = W * 0.5 + centerGap * 0.5;
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(leftStart + k * (barW + gap), startY, barW, barH);
      ctx.fillRect(rightStart + k * (barW + gap), startY, barW, barH);
    }
  };
  // North threshold (local z = -194..-174)
  drawThresholdBars(38, 108);
  // South threshold (local z = +174..+194)
  drawThresholdBars(H - 38 - 108, 108);

  // 4. Runway Designator Numbers ('36' at South end reading North; '18' at North end reading South)
  const drawRunwayNumber = (text, centerY, upsideDown) => {
    ctx.save();
    ctx.translate(W * 0.5, centerY);
    if (upsideDown) ctx.rotate(Math.PI);
    // Elongate vertically like authentic ICAO runway paint
    ctx.scale(1.0, 1.48);
    ctx.fillStyle = paintWhite;
    ctx.font = '900 108px "Arial Black", Impact, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  // '36' centered at local z = +142 (world z = +122, right ahead of spawn at world z = +135!)
  drawRunwayNumber('36', H * 0.855, false);
  // '18' centered at local z = -142 (world z = -162)
  drawRunwayNumber('18', H * 0.145, true);

  // 5. Aiming Point Blocks & Touchdown Zone Bars
  const drawAimingAndTDZ = (aimY, tdzY) => {
    ctx.fillStyle = paintWhite;
    // Bold aiming point rectangles
    ctx.fillRect(W * 0.21, aimY - 56, 56, 112);
    ctx.fillRect(W * 0.79 - 56, aimY - 56, 56, 112);
    // Touchdown zone paired bars
    const bw = 18;
    const bg = 14;
    ctx.fillRect(W * 0.24, tdzY - 34, bw, 68);
    ctx.fillRect(W * 0.24 + bw + bg, tdzY - 34, bw, 68);
    ctx.fillRect(W * 0.76 - 2 * bw - bg, tdzY - 34, bw, 68);
    ctx.fillRect(W * 0.76 - bw, tdzY - 34, bw, 68);
  };
  drawAimingAndTDZ(H * 0.225, H * 0.295);
  drawAimingAndTDZ(H * 0.775, H * 0.705);

  // 6. Dashed white centerline
  ctx.fillStyle = paintWhite;
  const dashW = 12;
  const dashH = 62;
  const dashStep = 114;
  for (let y = H * 0.21; y < H * 0.79; y += dashStep) {
    ctx.fillRect(W * 0.5 - dashW * 0.5, y, dashW, dashH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  setSRGBColorSpace(tex);
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// ---------------------------------------------------------------------------
// 1. Sky Dome, Sun Orb & Scene Lighting
// ---------------------------------------------------------------------------

function createSkyAndLighting(scene) {
  scene.fog = new THREE.FogExp2(WORLD.FOG_COLOR, WORLD.FOG_DENSITY);
  scene.background = new THREE.Color(WORLD.FOG_COLOR);

  // Sky Dome (SphereGeometry(5500, 24, 16), BackSide, depthWrite: false, fog: false)
  const skyRadius = 5500;
  const skyGeom = new THREE.SphereGeometry(skyRadius, 24, 16);
  const pos = skyGeom.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const zenithCol = new THREE.Color('#1f6fd4');
  const midSkyCol = new THREE.Color('#6bbcf5');
  const horizonCol = new THREE.Color('#c9ecff');
  const belowCol = new THREE.Color('#86c5eb');
  const sunGlowCol = new THREE.Color('#fff1cc');
  const dirVec = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    dirVec.set(vx, vy, vz).normalize();
    const ny = dirVec.y;

    if (ny >= 0) {
      if (ny < 0.24) {
        const t = smoothstep(0.0, 0.24, ny);
        _tmpColor.copy(horizonCol).lerp(midSkyCol, t);
      } else {
        const t = smoothstep(0.24, 0.92, ny);
        _tmpColor.copy(midSkyCol).lerp(zenithCol, t);
      }
      // Subtle warm atmospheric scatter around the northeastern sun
      const sunDot = Math.max(0, dirVec.dot(SUN_DIR));
      if (sunDot > 0.6) {
        const glow = Math.pow((sunDot - 0.6) / 0.4, 2.2) * 0.42;
        _tmpColor.lerp(sunGlowCol, glow);
      }
    } else {
      const t = smoothstep(0.0, -0.35, ny);
      _tmpColor.copy(horizonCol).lerp(belowCol, t);
    }

    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }

  skyGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const skyMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const skyDome = new THREE.Mesh(skyGeom, skyMat);
  skyDome.name = 'SkyDome';
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;

  // Glowing warm stylized sun orb in the northern-eastern sky (attached to skyDome)
  const sunPos = SUN_DIR.clone().multiplyScalar(4850);
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(175, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      fog: false,
      depthWrite: false,
    })
  );
  sunCore.position.copy(sunPos);
  sunCore.renderOrder = -9;
  skyDome.add(sunCore);

  const sunHaloTex = createRadialGlowTexture(
    'rgba(255, 248, 210, 0.95)',
    'rgba(255, 214, 130, 0.35)',
    128
  );
  if (sunHaloTex) {
    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunHaloTex,
        color: 0xffe8a6,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    sunHalo.position.copy(sunPos);
    sunHalo.scale.set(1650, 1650, 1);
    sunHalo.renderOrder = -8;
    skyDome.add(sunHalo);
  } else {
    const sunHaloMesh = new THREE.Mesh(
      new THREE.SphereGeometry(320, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0xffe49e,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    sunHaloMesh.position.copy(sunPos);
    skyDome.add(sunHaloMesh);
  }

  scene.add(skyDome);

  // Warm DirectionalLight (Sun) with crisp shadow frustum
  const sunLight = new THREE.DirectionalLight(0xfff4dc, 1.85);
  sunLight.name = 'SunLight';
  sunLight.position.set(
    RUNWAY.centerX + SUN_DIR.x * 650,
    RUNWAY.elevation + SUN_DIR.y * 650,
    RUNWAY.centerZ + SUN_DIR.z * 650
  );
  sunLight.target.position.set(RUNWAY.centerX, RUNWAY.elevation, RUNWAY.centerZ);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 60;
  sunLight.shadow.camera.far = 1600;
  const shadowHalf = 270;
  sunLight.shadow.camera.left = -shadowHalf;
  sunLight.shadow.camera.right = shadowHalf;
  sunLight.shadow.camera.top = shadowHalf;
  sunLight.shadow.camera.bottom = -shadowHalf;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Sky / Ocean HemisphereLight + soft AmbientLight
  const hemiLight = new THREE.HemisphereLight(0xaadfff, 0x26658c, 0.72);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
  scene.add(ambientLight);

  return { skyDome, sunLight };
}

// ---------------------------------------------------------------------------
// 2. Vast Blue Ocean (Horizon Skirt + Faceted Animated Inner Sea)
// ---------------------------------------------------------------------------

function createOcean(scene) {
  const ocean = new THREE.Group();
  ocean.name = 'OceanGroup';

  // Deep vast horizon ocean skirt at y = WORLD.SEA_LEVEL - 0.12
  const skirtGeom = new THREE.PlaneGeometry(WORLD.OCEAN_SIZE, WORLD.OCEAN_SIZE, 1, 1);
  skirtGeom.rotateX(-Math.PI / 2);
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x0e629b,
    roughness: 0.42,
    metalness: 0.14,
    polygonOffset: true,
    polygonOffsetFactor: 3,
    polygonOffsetUnits: 3,
  });
  const oceanSkirt = new THREE.Mesh(skirtGeom, skirtMat);
  oceanSkirt.name = 'OceanSkirt';
  oceanSkirt.position.y = WORLD.SEA_LEVEL - 0.12;
  oceanSkirt.receiveShadow = false;
  ocean.add(oceanSkirt);

  // Faceted low-poly inner animated ocean (4400 x 4400, 72 x 72 segments) at y = WORLD.SEA_LEVEL
  const innerSize = 4400;
  const innerHalf = innerSize * 0.5;
  const innerSegs = 72;
  const innerGeom = new THREE.PlaneGeometry(innerSize, innerSize, innerSegs, innerSegs);
  innerGeom.rotateX(-Math.PI / 2);

  const posAttr = innerGeom.attributes.position;
  const vertCount = posAttr.count;
  const phaseA = new Float32Array(vertCount);
  const phaseB = new Float32Array(vertCount);
  const ampScale = new Float32Array(vertCount);

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    phaseA[i] = vx * 0.022 + vz * 0.017;
    phaseB[i] = vx * 0.015 - vz * 0.026 + 1.3;
    const edgeNorm = Math.max(Math.abs(vx), Math.abs(vz)) / innerHalf;
    // Fade waves gently to 0 near outer perimeter so transition to skirt is seamless
    ampScale[i] = 1 - smoothstep(0.76, 1.0, edgeNorm);
  }

  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x1689bd,
    emissive: 0x06304c,
    emissiveIntensity: 0.22,
    roughness: 0.24,
    metalness: 0.18,
    transparent: true,
    opacity: 0.85,
    flatShading: true,
  });

  const oceanInner = new THREE.Mesh(innerGeom, innerMat);
  oceanInner.name = 'OceanInner';
  oceanInner.position.y = WORLD.SEA_LEVEL;
  oceanInner.receiveShadow = true;
  ocean.add(oceanInner);

  scene.add(ocean);

  // Zero-allocation wave updater (flatShading computes facet normals in fragment shader)
  function updateOcean(elapsed) {
    const t1 = elapsed * 1.18;
    const t2 = elapsed * 0.86;
    const arr = posAttr.array;
    for (let i = 0; i < vertCount; i++) {
      const fade = ampScale[i];
      if (fade > 0.001) {
        // Offset slightly positive (+0.26) so wave troughs never dip below skirt (-0.12)
        const h =
          (0.26 + Math.sin(phaseA[i] + t1) * 0.16 + Math.cos(phaseB[i] + t2) * 0.10) *
          fade;
        arr[i * 3 + 1] = h;
      }
    }
    posAttr.needsUpdate = true;
  }

  // Initialize wave shape at t = 0
  updateOcean(0);

  return { ocean, updateOcean };
}

// ---------------------------------------------------------------------------
// 3. Procedural Low-Poly Archipelago Terrain & Instanced Island Trees
// ---------------------------------------------------------------------------

function createTerrainAndTrees(scene) {
  // Exact vertex elevation grid from getTerrainHeight(x, z)
  const baseGeom = new THREE.PlaneGeometry(
    WORLD.TERRAIN_EXTENT,
    WORLD.TERRAIN_EXTENT,
    WORLD.TERRAIN_SEGMENTS,
    WORLD.TERRAIN_SEGMENTS
  );
  baseGeom.rotateX(-Math.PI / 2);

  const basePos = baseGeom.attributes.position;
  for (let i = 0; i < basePos.count; i++) {
    const vx = basePos.getX(i);
    const vz = basePos.getZ(i);
    basePos.setY(i, getTerrainHeight(vx, vz));
  }

  // Convert to non-indexed for crisp painterly per-triangle biome coloring
  const geom = baseGeom.toNonIndexed();
  baseGeom.dispose();

  const pos = geom.attributes.position;
  const vertCount = pos.count;
  const colors = new Float32Array(vertCount * 3);

  for (let i = 0; i < vertCount; i += 3) {
    const x0 = pos.getX(i);
    const y0 = pos.getY(i);
    const z0 = pos.getZ(i);

    const x1 = pos.getX(i + 1);
    const y1 = pos.getY(i + 1);
    const z1 = pos.getZ(i + 1);

    const x2 = pos.getX(i + 2);
    const y2 = pos.getY(i + 2);
    const z2 = pos.getZ(i + 2);

    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const cz = (z0 + z1 + z2) / 3;

    const biomeInfo = getTerrainBiome(cx, cz, cy);

    // Tiny deterministic per-facet painterly variation
    const hash = Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453;
    const frac = hash - Math.floor(hash);
    const jitterScale =
      biomeInfo.biome === 'runway-apron' ? 0.018 : biomeInfo.biome === 'snow' ? 0.025 : 0.052;
    const jitter = (frac - 0.5) * jitterScale;

    const r = clamp(biomeInfo.r + jitter, 0, 1);
    const g = clamp(biomeInfo.g + jitter * 0.95, 0, 1);
    const b = clamp(biomeInfo.b + jitter * 0.85, 0, 1);

    // Convert sRGB biome colors into Three.js linear working color space
    _tmpColor.setRGB(r, g, b).convertSRGBToLinear();

    const idx = i * 3;
    colors[idx] = _tmpColor.r;
    colors[idx + 1] = _tmpColor.g;
    colors[idx + 2] = _tmpColor.b;

    colors[idx + 3] = _tmpColor.r;
    colors[idx + 4] = _tmpColor.g;
    colors[idx + 5] = _tmpColor.b;

    colors[idx + 6] = _tmpColor.r;
    colors[idx + 7] = _tmpColor.g;
    colors[idx + 8] = _tmpColor.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });

  const terrainMesh = new THREE.Mesh(geom, terrainMat);
  terrainMesh.name = 'ArchipelagoTerrain';
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  scene.add(terrainMesh);

  // Scatter ~420 deterministic low-poly island trees across green meadows & hills
  createIslandTrees(scene);

  return terrainMesh;
}

function createIslandTrees(scene) {
  const TARGET_TREES = 420;
  const rand = createRng(202607);
  const placements = [];
  const pineIndices = [];
  const canopyIndices = [];

  // Build weighted island sampling distribution proportional to island footprint
  const weights = ISLANDS.map((isl) => isl.radiusX * isl.radiusZ);
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  function pickIsland() {
    let r = rand() * totalWeight;
    for (let i = 0; i < ISLANDS.length; i++) {
      r -= weights[i];
      if (r <= 0) return ISLANDS[i];
    }
    return ISLANDS[0];
  }

  const minSpacingSq = 12 * 12;
  let attempts = 0;
  const maxAttempts = 12000;

  while (placements.length < TARGET_TREES && attempts < maxAttempts) {
    attempts++;
    const isl = pickIsland();
    const angle = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 1.05;
    const x = isl.x + Math.cos(angle) * isl.radiusX * rad;
    const z = isl.z + Math.sin(angle) * isl.radiusZ * rad;

    // Strictly outside runway clear zone, approach corridors, and airport facility pad
    if (isInRunwayClearZone(x, z)) continue;
    if (Math.abs(x - RUNWAY.centerX) < 112 && z > -580 && z < 520) continue;
    if (x > -100 && x < -15 && z > -35 && z < 110) continue;

    const y = getTerrainHeight(x, z);
    if (y < 9 || y > 92) continue;

    const normal = getTerrainNormal(x, z, 3.0);
    if (normal.y <= 0.80) continue;

    // Avoid overlapping existing trees
    let tooClose = false;
    for (let j = 0; j < placements.length; j++) {
      const dx = placements[j].x - x;
      const dz = placements[j].z - z;
      if (dx * dx + dz * dz < minSpacingSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const idx = placements.length;
    const isPine = y > 40 ? rand() < 0.82 : rand() < 0.48;
    const scale = 0.82 + rand() * 0.62;
    const yaw = rand() * Math.PI * 2;
    const tint = rand();

    placements.push({ x, y, z, scale, yaw, isPine, tint });
    if (isPine) {
      pineIndices.push(idx);
    } else {
      canopyIndices.push(idx);
    }
  }

  if (placements.length === 0) return;

  const treesGroup = new THREE.Group();
  treesGroup.name = 'IslandTreesGroup';

  // Shared Trunk InstancedMesh
  const trunkGeom = new THREE.CylinderGeometry(0.42, 0.78, 4.2, 5);
  trunkGeom.translate(0, 1.5, 0); // Bottom sinks -0.6m into sloped ground
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6e4b30,
    roughness: 0.94,
    flatShading: true,
  });
  const trunkMesh = new THREE.InstancedMesh(trunkGeom, trunkMat, placements.length);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    _dummy.position.set(p.x, p.y, p.z);
    _dummy.rotation.set(0, p.yaw, 0);
    _dummy.scale.set(p.scale, p.scale, p.scale);
    _dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, _dummy.matrix);
  }
  trunkMesh.instanceMatrix.needsUpdate = true;
  treesGroup.add(trunkMesh);

  // Two-tier Conifer / Pine Crowns (InstancedMesh)
  if (pineIndices.length > 0) {
    const pineLowerGeom = new THREE.ConeGeometry(3.35, 6.4, 6);
    pineLowerGeom.translate(0, 5.8, 0);
    const pineUpperGeom = new THREE.ConeGeometry(2.35, 5.2, 6);
    pineUpperGeom.translate(0, 8.9, 0);

    const pineLowerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      flatShading: true,
    });
    const pineUpperMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      flatShading: true,
    });

    const pineLowerMesh = new THREE.InstancedMesh(pineLowerGeom, pineLowerMat, pineIndices.length);
    const pineUpperMesh = new THREE.InstancedMesh(pineUpperGeom, pineUpperMat, pineIndices.length);
    pineLowerMesh.castShadow = true;
    pineLowerMesh.receiveShadow = true;
    pineUpperMesh.castShadow = true;
    pineUpperMesh.receiveShadow = true;

    const pinePalette = [0x1c6533, 0x24753a, 0x1e5a34, 0x2c8140];
    for (let i = 0; i < pineIndices.length; i++) {
      const p = placements[pineIndices[i]];
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, p.yaw, 0);
      _dummy.scale.set(p.scale, p.scale, p.scale);
      _dummy.updateMatrix();
      pineLowerMesh.setMatrixAt(i, _dummy.matrix);
      pineUpperMesh.setMatrixAt(i, _dummy.matrix);

      const baseHex = pinePalette[Math.floor(p.tint * pinePalette.length) % pinePalette.length];
      _tmpColor.setHex(baseHex);
      pineLowerMesh.setColorAt(i, _tmpColor);
      _tmpColorB.copy(_tmpColor).offsetHSL(0.008, 0.04, 0.05);
      pineUpperMesh.setColorAt(i, _tmpColorB);
    }
    pineLowerMesh.instanceMatrix.needsUpdate = true;
    pineUpperMesh.instanceMatrix.needsUpdate = true;
    if (pineLowerMesh.instanceColor) pineLowerMesh.instanceColor.needsUpdate = true;
    if (pineUpperMesh.instanceColor) pineUpperMesh.instanceColor.needsUpdate = true;

    treesGroup.add(pineLowerMesh);
    treesGroup.add(pineUpperMesh);
  }

  // Broadleaf Rounded Low-Poly Canopy Crowns (InstancedMesh)
  if (canopyIndices.length > 0) {
    const canopyGeom = new THREE.DodecahedronGeometry(3.45, 0);
    canopyGeom.scale(1.08, 0.86, 1.08);
    canopyGeom.translate(0, 5.7, 0);

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      flatShading: true,
    });
    const canopyMesh = new THREE.InstancedMesh(canopyGeom, canopyMat, canopyIndices.length);
    canopyMesh.castShadow = true;
    canopyMesh.receiveShadow = true;

    const canopyPalette = [0x35963c, 0x45aa44, 0x2c8338, 0x57b547];
    for (let i = 0; i < canopyIndices.length; i++) {
      const p = placements[canopyIndices[i]];
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, p.yaw, 0);
      _dummy.scale.set(p.scale, p.scale, p.scale);
      _dummy.updateMatrix();
      canopyMesh.setMatrixAt(i, _dummy.matrix);

      const baseHex = canopyPalette[Math.floor(p.tint * canopyPalette.length) % canopyPalette.length];
      _tmpColor.setHex(baseHex);
      canopyMesh.setColorAt(i, _tmpColor);
    }
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;

    treesGroup.add(canopyMesh);
  }

  scene.add(treesGroup);
}

// ---------------------------------------------------------------------------
// 4. Beachfront Airport Runway, Navigation Lights & Airport Buildings
// ---------------------------------------------------------------------------

function createRunwayAndAirport(scene) {
  const runwayGroup = new THREE.Group();
  runwayGroup.name = 'AirportRunwayGroup';
  const baseElevation = RUNWAY.elevation + 0.08;
  runwayGroup.position.set(RUNWAY.centerX, baseElevation, RUNWAY.centerZ);

  const halfW = RUNWAY.width * 0.5;
  const halfL = RUNWAY.length * 0.5;

  // Helper: convert world (wx, wz) terrain elevation to runwayGroup local Y
  const localGroundY = (wx, wz) => getTerrainHeight(wx, wz) - baseElevation;

  // 4A. Asphalt Strip & Raised Concrete Curb Plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(RUNWAY.width + 3.4, 0.24, RUNWAY.length + 6.0),
    new THREE.MeshStandardMaterial({
      color: 0x3b414a,
      roughness: 0.94,
      metalness: 0.04,
    })
  );
  plinth.position.y = -0.14;
  plinth.receiveShadow = true;
  runwayGroup.add(plinth);

  const runwayTex = createRunwayTexture();
  const tarmacGeom = new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length);
  tarmacGeom.rotateX(-Math.PI / 2);
  const tarmacMat = new THREE.MeshStandardMaterial({
    color: runwayTex ? 0xffffff : 0x2d3238,
    map: runwayTex || null,
    roughness: 0.88,
    metalness: 0.05,
  });
  const tarmacMesh = new THREE.Mesh(tarmacGeom, tarmacMat);
  tarmacMesh.name = 'RunwayTarmac';
  tarmacMesh.position.y = 0.005;
  tarmacMesh.receiveShadow = true;
  runwayGroup.add(tarmacMesh);

  // Fallback geometric markings if running in a headless environment without Canvas DOM
  if (!runwayTex) {
    const paintMat = new THREE.MeshBasicMaterial({ color: 0xf4f7fb });
    for (const sign of [-1, 1]) {
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue;
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 20), paintMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(k * 3.4, 0.02, sign * (halfL - 15));
        runwayGroup.add(bar);
      }
    }
  }

  // 4B. Glowing Runway Navigation Lights (助航灯光)
  const glowTex = createRadialGlowTexture(
    'rgba(255,255,255,1.0)',
    'rgba(255,255,255,0.42)',
    64
  );

  const fixturePositions = [];
  const edgeBulbPositions = [];
  const greenBulbPositions = [];
  const redBulbPositions = [];

  // Edge lights along both sides every ~28m
  const edgeCountPerSide = 15;
  const edgeSpan = RUNWAY.length - 8;
  for (let i = 0; i < edgeCountPerSide; i++) {
    const lz = -edgeSpan * 0.5 + (i / (edgeCountPerSide - 1)) * edgeSpan;
    for (const side of [-1, 1]) {
      const lx = side * (halfW + 1.85);
      fixturePositions.push({ x: lx, y: 0, z: lz });
      edgeBulbPositions.push({ x: lx, y: 0.68, z: lz });
    }
  }

  // Green threshold lights across both ends
  const thresholdLightCount = 10;
  for (const endSign of [-1, 1]) {
    const lz = endSign * (halfL + 1.3);
    for (let i = 0; i < thresholdLightCount; i++) {
      const t = i / (thresholdLightCount - 1);
      const lx = -halfW + 1.2 + t * (RUNWAY.width - 2.4);
      fixturePositions.push({ x: lx, y: 0, z: lz });
      greenBulbPositions.push({ x: lx, y: 0.62, z: lz });
    }
  }

  // Red overrun lights behind both ends
  const overrunCount = 6;
  for (const endSign of [-1, 1]) {
    const lz = endSign * (halfL + 4.8);
    for (let i = 0; i < overrunCount; i++) {
      const t = i / (overrunCount - 1);
      const lx = -12 + t * 24;
      fixturePositions.push({ x: lx, y: 0, z: lz });
      redBulbPositions.push({ x: lx, y: 0.62, z: lz });
    }
  }

  // Instanced light pedestals
  const postGeom = new THREE.CylinderGeometry(0.16, 0.24, 0.62, 6);
  postGeom.translate(0, 0.31, 0);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x3a4048,
    roughness: 0.7,
    metalness: 0.4,
  });
  const postsInst = new THREE.InstancedMesh(postGeom, postMat, fixturePositions.length);
  for (let i = 0; i < fixturePositions.length; i++) {
    const p = fixturePositions[i];
    _dummy.position.set(p.x, p.y - 0.05, p.z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    postsInst.setMatrixAt(i, _dummy.matrix);
  }
  postsInst.instanceMatrix.needsUpdate = true;
  runwayGroup.add(postsInst);

  const makeBulbInstanced = (positions, colorHex, emissiveHex, radius, haloScale) => {
    const bulbGeom = new THREE.SphereGeometry(radius, 8, 6);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: emissiveHex,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const inst = new THREE.InstancedMesh(bulbGeom, bulbMat, positions.length);
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    runwayGroup.add(inst);

    // Subtle light glow sprites for crisp long-range airport visibility
    if (glowTex) {
      const spriteMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: emissiveHex,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      for (let i = 0; i < positions.length; i++) {
        const p = positions[i];
        const s = new THREE.Sprite(spriteMat);
        s.position.set(p.x, p.y, p.z);
        s.scale.set(haloScale, haloScale, 1);
        runwayGroup.add(s);
      }
    }
  };

  makeBulbInstanced(edgeBulbPositions, 0xfff4d4, 0xffd98a, 0.34, 3.0);
  makeBulbInstanced(greenBulbPositions, 0x5bff9c, 0x1ef273, 0.38, 3.6);
  makeBulbInstanced(redBulbPositions, 0xff4c5b, 0xff1e33, 0.38, 3.6);

  // Sequential pulsing white/cyan approach lead-in strobe lights off BOTH thresholds
  const approachStrobes = [];
  const strobeCountPerEnd = 6;
  const strobeBulbGeom = new THREE.SphereGeometry(0.48, 8, 6);
  const strobePoleMat = new THREE.MeshStandardMaterial({
    color: 0x5d6773,
    roughness: 0.6,
    metalness: 0.35,
  });

  for (const endSign of [-1, 1]) {
    for (let step = 0; step < strobeCountPerEnd; step++) {
      // step = 0 is closest to threshold, step = 5 is farthest lead-in
      const lz = endSign * (halfL + 16 + step * 15);
      const wx = RUNWAY.centerX;
      const wz = RUNWAY.centerZ + lz;
      const rawTerrainH = getTerrainHeight(wx, wz);
      const groundH = Math.max(WORLD.SEA_LEVEL - 0.5, rawTerrainH);
      const bulbLocalY = Math.min(0.45, groundH + 1.15 - baseElevation);
      const anchorLocalY = Math.min(rawTerrainH - 1.5, WORLD.SEA_LEVEL - 2.5) - baseElevation;
      const poleHeight = Math.max(1.5, bulbLocalY - anchorLocalY);

      // Steel stanchion firmly anchored into coastal beach slope or shallow seabed
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, poleHeight, 6),
        strobePoleMat
      );
      pole.position.set(0, bulbLocalY - poleHeight * 0.5, lz);
      runwayGroup.add(pole);

      // Crossbar housing
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.3), strobePoleMat);
      bar.position.set(0, bulbLocalY - 0.15, lz);
      runwayGroup.add(bar);

      const strobeMat = new THREE.MeshStandardMaterial({
        color: 0xe6fbff,
        emissive: 0x5ceeff,
        emissiveIntensity: 0.8,
        roughness: 0.15,
      });
      const bulb = new THREE.Mesh(strobeBulbGeom, strobeMat);
      bulb.position.set(0, bulbLocalY + 0.15, lz);
      runwayGroup.add(bulb);

      let halo = null;
      if (glowTex) {
        const haloMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0x9cf6ff,
          transparent: true,
          opacity: 0.35,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        halo = new THREE.Sprite(haloMat);
        halo.position.set(0, bulbLocalY + 0.15, lz);
        halo.scale.set(4.5, 4.5, 1);
        runwayGroup.add(halo);
      }

      approachStrobes.push({ step, bulb, mat: strobeMat, halo });
    }
  }

  // 4C. Airport Control Tower (west of runway, world x = -52, z = 32 -> local x = -52, z = 52)
  const towerWX = -52;
  const towerWZ = 32;
  const towerGroup = new THREE.Group();
  towerGroup.name = 'ControlTower';
  const towerSurfaceY = Math.max(
    getTerrainHeight(towerWX, towerWZ),
    getTerrainHeight(towerWX - 4, towerWZ)
  );
  towerGroup.position.set(
    towerWX - RUNWAY.centerX,
    towerSurfaceY - baseElevation,
    towerWZ - RUNWAY.centerZ
  );

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xe8e5dc,
    roughness: 0.85,
    flatShading: true,
  });
  const trimRedMat = new THREE.MeshStandardMaterial({
    color: 0xdd4b39,
    roughness: 0.65,
    flatShading: true,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x39434f,
    roughness: 0.55,
    metalness: 0.45,
    flatShading: true,
  });
  const glassCabMat = new THREE.MeshStandardMaterial({
    color: 0x54b8e6,
    emissive: 0x165a7d,
    emissiveIntensity: 0.45,
    roughness: 0.14,
    metalness: 0.45,
    flatShading: true,
  });

  // Deep concrete retaining foundation + lower operations block (zero floating corners on hillside)
  const towerPad = new THREE.Mesh(new THREE.BoxGeometry(11.8, 7.6, 11.8), darkMetalMat);
  towerPad.position.y = -3.3;
  towerPad.receiveShadow = true;
  towerGroup.add(towerPad);

  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.2, 9.2), concreteMat);
  towerBase.position.y = 2.5;
  towerBase.castShadow = true;
  towerBase.receiveShadow = true;
  towerGroup.add(towerBase);

  // Tapered octagonal concrete shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 3.65, 13.5, 8), concreteMat);
  shaft.position.y = 11.2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  towerGroup.add(shaft);

  // Aviation red-orange accent band on shaft
  const shaftBand = new THREE.Mesh(new THREE.CylinderGeometry(3.02, 3.16, 1.8, 8), trimRedMat);
  shaftBand.position.y = 12.6;
  towerGroup.add(shaftBand);

  // Observation deck + railing
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.85, 2.85, 1.5, 8), concreteMat);
  deck.position.y = 18.5;
  deck.castShadow = true;
  towerGroup.add(deck);

  const rail = new THREE.Mesh(
    new THREE.TorusGeometry(4.75, 0.14, 6, 8),
    darkMetalMat
  );
  rail.rotation.x = Math.PI / 2;
  rail.rotation.z = Math.PI / 8;
  rail.position.y = 19.85;
  towerGroup.add(rail);

  // Sloped glass control cab
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(4.45, 3.85, 3.4, 8), glassCabMat);
  cab.position.y = 20.9;
  cab.castShadow = true;
  towerGroup.add(cab);

  // Overhanging tower roof
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 4.95, 0.85, 8), concreteMat);
  roof.position.y = 22.95;
  roof.castShadow = true;
  towerGroup.add(roof);

  const roofCap = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.8, 1.0, 8), darkMetalMat);
  roofCap.position.y = 23.85;
  towerGroup.add(roofCap);

  // Rotating radar bar on roof
  const radarPivot = new THREE.Group();
  radarPivot.position.set(0, 24.8, 0);
  const radarStem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.0, 6), darkMetalMat);
  radarPivot.add(radarStem);
  const radarBar = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.55, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.4, metalness: 0.25 })
  );
  radarBar.position.y = 0.55;
  radarPivot.add(radarBar);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.62, 0.48), trimRedMat);
    tip.position.set(s * 2.55, 0.55, 0);
    radarPivot.add(tip);
  }
  towerGroup.add(radarPivot);

  // Spire & glowing pulsing aviation obstruction beacon
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.6, 6), darkMetalMat);
  spire.position.set(1.6, 25.4, -1.2);
  towerGroup.add(spire);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff4048,
    emissive: 0xff1e2a,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 8), beaconMat);
  beaconBulb.position.set(1.6, 27.3, -1.2);
  towerGroup.add(beaconBulb);

  let beaconHalo = null;
  if (glowTex) {
    beaconHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff3b46,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    beaconHalo.position.copy(beaconBulb.position);
    beaconHalo.scale.set(6.5, 6.5, 1);
    towerGroup.add(beaconHalo);
  }

  runwayGroup.add(towerGroup);

  // 4D. Aircraft Hangar (west terrace, world x = -46, z = 70 -> local x = -46, z = 90)
  const hangarWX = -46;
  const hangarWZ = 70;
  const hangarFloorWorldY = Math.max(
    RUNWAY.elevation + 0.5,
    getTerrainHeight(hangarWX + 6, hangarWZ) + 0.25
  );
  const hangarGroup = new THREE.Group();
  hangarGroup.name = 'AircraftHangar';
  hangarGroup.position.set(
    hangarWX - RUNWAY.centerX,
    hangarFloorWorldY - baseElevation,
    hangarWZ - RUNWAY.centerZ
  );

  const hangarWallMat = new THREE.MeshStandardMaterial({
    color: 0xebe5d8,
    roughness: 0.84,
    flatShading: true,
  });
  const hangarRoofMat = new THREE.MeshStandardMaterial({
    color: 0x3b607e,
    roughness: 0.65,
    metalness: 0.22,
    flatShading: true,
  });
  const hangarInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x1d232b,
    roughness: 0.95,
  });

  // Deep concrete retaining terrace pad extending well below eastern slope
  const hangarPad = new THREE.Mesh(new THREE.BoxGeometry(19.5, 6.2, 26), darkMetalMat);
  hangarPad.position.y = -3.05;
  hangarPad.receiveShadow = true;
  hangarGroup.add(hangarPad);

  // Main hangar hall body (17m deep x 23m wide)
  const hangarBody = new THREE.Mesh(new THREE.BoxGeometry(17, 8.2, 23), hangarWallMat);
  hangarBody.position.y = 4.1;
  hangarBody.castShadow = true;
  hangarBody.receiveShadow = true;
  hangarGroup.add(hangarBody);

  // Arched low-poly barrel-vault roof spanning Z
  const vaultGeom = new THREE.CylinderGeometry(11.9, 11.9, 18.2, 10, 1, false, 0, Math.PI);
  vaultGeom.rotateZ(Math.PI / 2);
  vaultGeom.scale(1, 0.42, 1);
  const vaultRoof = new THREE.Mesh(vaultGeom, hangarRoofMat);
  vaultRoof.position.y = 8.1;
  vaultRoof.castShadow = true;
  vaultRoof.receiveShadow = true;
  hangarGroup.add(vaultRoof);

  // Red-orange aviation trim fascia facing runway (+X)
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 23.4), trimRedMat);
  fascia.position.set(8.6, 7.7, 0);
  hangarGroup.add(fascia);

  // Recessed hangar bay doorway facing East (+X) + half-open sliding doors
  const doorOpening = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.4, 14.6), hangarInteriorMat);
  doorOpening.position.set(8.35, 3.2, 0);
  hangarGroup.add(doorOpening);

  const doorPanelMat = new THREE.MeshStandardMaterial({
    color: 0x526476,
    roughness: 0.68,
    metalness: 0.3,
  });
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.5, 4.0), doorPanelMat);
    panel.position.set(8.68, 3.25, side * 9.0);
    hangarGroup.add(panel);
  }

  // Warm hangar overhead bay light bar
  const bayLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.35, 11.2),
    new THREE.MeshStandardMaterial({
      color: 0xfff3cc,
      emissive: 0xffd166,
      emissiveIntensity: 1.5,
    })
  );
  bayLight.position.set(8.55, 6.65, 0);
  hangarGroup.add(bayLight);

  runwayGroup.add(hangarGroup);

  // Terrain-conforming asphalt apron taxiway smoothly connecting Hangar front (-37.5) to Runway edge (-18)
  const apronW = 19.8;
  const apronL = 18.0;
  const apronCenterWX = -27.7;
  const apronCenterWZ = hangarWZ;
  const apronGeom = new THREE.PlaneGeometry(apronW, apronL, 8, 4);
  apronGeom.rotateX(-Math.PI / 2);
  const apronPos = apronGeom.attributes.position;
  for (let i = 0; i < apronPos.count; i++) {
    const lx = apronPos.getX(i);
    const lz = apronPos.getZ(i);
    const wx = apronCenterWX + lx;
    const wz = apronCenterWZ + lz;
    const u = clamp((lx + apronW * 0.5) / apronW, 0, 1); // 0 at hangar door, 1 at runway edge
    const groundY = getTerrainHeight(wx, wz) + 0.14;
    const blendedY = Math.max(groundY, hangarFloorWorldY * (1 - u) + baseElevation * u);
    apronPos.setY(i, blendedY - baseElevation);
  }
  apronGeom.computeVertexNormals();
  const apronMesh = new THREE.Mesh(
    apronGeom,
    new THREE.MeshStandardMaterial({ color: 0x373d45, roughness: 0.92 })
  );
  apronMesh.position.set(apronCenterWX - RUNWAY.centerX, 0, apronCenterWZ - RUNWAY.centerZ);
  apronMesh.receiveShadow = true;
  runwayGroup.add(apronMesh);

  // 4E. Animated Striped Windsock (world x = -38, z = 16 -> local x = -38, z = 36)
  const sockWX = -38;
  const sockWZ = 16;
  const windsockGroup = new THREE.Group();
  windsockGroup.name = 'AirportWindsock';
  windsockGroup.position.set(
    sockWX - RUNWAY.centerX,
    localGroundY(sockWX, sockWZ),
    sockWZ - RUNWAY.centerZ
  );

  const sockBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 1.5), darkMetalMat);
  sockBase.position.y = -0.65;
  windsockGroup.add(sockBase);

  const mastWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf0f4f8,
    roughness: 0.55,
    metalness: 0.2,
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 9.6, 8), mastWhiteMat);
  mast.position.y = 4.6;
  mast.castShadow = true;
  windsockGroup.add(mast);

  const sockSwivel = new THREE.Group();
  sockSwivel.position.set(0, 9.2, 0);
  // Orient roughly along trade wind (+X, -Z)
  sockSwivel.rotation.y = 0.32;
  windsockGroup.add(sockSwivel);

  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 6, 12), darkMetalMat);
  hoop.rotation.y = Math.PI / 2;
  hoop.position.set(0.45, 0, 0);
  sockSwivel.add(hoop);

  const sockOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0x451202,
    emissiveIntensity: 0.25,
    roughness: 0.72,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const sockWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    side: THREE.DoubleSide,
    flatShading: true,
  });

  // 5 hinged alternating orange/white fabric rings for lifelike breeze flutter
  const sockSegments = [];
  let parentNode = sockSwivel;
  const segLen = 0.88;
  for (let i = 0; i < 5; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(i === 0 ? 0.45 : segLen, 0, 0);

    const rStart = 0.56 - i * 0.065;
    const rEnd = 0.56 - (i + 1) * 0.065;
    const segGeom = new THREE.CylinderGeometry(rEnd, rStart, segLen + 0.04, 8, 1, true);
    segGeom.rotateZ(-Math.PI / 2);
    segGeom.translate(segLen * 0.5, 0, 0);

    const segMesh = new THREE.Mesh(segGeom, i % 2 === 0 ? sockOrangeMat : sockWhiteMat);
    segMesh.castShadow = true;
    pivot.add(segMesh);
    parentNode.add(pivot);
    sockSegments.push(pivot);
    parentNode = pivot;
  }

  runwayGroup.add(windsockGroup);
  scene.add(runwayGroup);

  // Animation updater for sequential approach strobes, radar, beacon & windsock
  function updateAirport(dt, elapsed) {
    // Rotating control tower radar
    radarPivot.rotation.y += dt * 1.85;

    // Pulsing tower beacon
    const beaconWave = 0.5 + 0.5 * Math.sin(elapsed * 3.8);
    beaconMat.emissiveIntensity = 0.7 + beaconWave * 2.5;
    if (beaconHalo) {
      const hs = 4.2 + beaconWave * 4.2;
      beaconHalo.scale.set(hs, hs, 1);
      beaconHalo.material.opacity = 0.35 + beaconWave * 0.6;
    }

    // Sequential approach lead-in strobe wave ("rabbit" running inward: step 5 -> 0)
    const cyclePhase = (elapsed * 1.35) % 1.0; // ~0.74s per sweep
    const activePos = (1.0 - cyclePhase) * strobeCountPerEnd;
    for (let i = 0; i < approachStrobes.length; i++) {
      const s = approachStrobes[i];
      const dist = Math.abs(s.step - activePos);
      const pulse = Math.max(0, 1.0 - dist * 1.35);
      const sharp = pulse * pulse;
      s.mat.emissiveIntensity = 0.35 + sharp * 3.8;
      const bScale = 1.0 + sharp * 0.65;
      s.bulb.scale.set(bScale, bScale, bScale);
      if (s.halo) {
        const hs = 3.2 + sharp * 8.5;
        s.halo.scale.set(hs, hs, 1);
        s.halo.material.opacity = 0.22 + sharp * 0.78;
      }
    }

    // Billowing striped windsock in the coastal trade breeze
    sockSwivel.rotation.y = 0.32 + Math.sin(elapsed * 0.95) * 0.16;
    for (let i = 0; i < sockSegments.length; i++) {
      const seg = sockSegments[i];
      const wave = Math.sin(elapsed * 5.6 - i * 0.78);
      seg.rotation.y = wave * (0.07 + i * 0.028);
      seg.rotation.z = -0.045 + Math.cos(elapsed * 4.4 - i * 0.65) * (0.04 + i * 0.015);
    }
  }

  return { runwayGroup, updateAirport };
}

// ---------------------------------------------------------------------------
// 5. Drifting Rounded Low-Poly Clouds (38 Fluffy Clusters)
// ---------------------------------------------------------------------------

function createClouds(scene) {
  const cloudsGroup = new THREE.Group();
  cloudsGroup.name = 'CloudsGroup';

  const rand = createRng(918273);
  const puffGeom = new THREE.IcosahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf8,
    emissive: 0xdaf0ff,
    emissiveIntensity: 0.18,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });

  const CLOUD_COUNT = 38;
  const cloudEntries = [];
  const bound = WORLD.WORLD_BOUNDARY;

  for (let i = 0; i < CLOUD_COUNT; i++) {
    const cluster = new THREE.Group();
    const puffCount = 4 + Math.floor(rand() * 4); // 4..7 puffs per cloud
    const baseRadius = 15 + rand() * 14;

    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(puffGeom, cloudMat);
      const isCenter = p === 0;
      const spreadX = isCenter ? 0 : (rand() - 0.5) * baseRadius * 2.5;
      const spreadZ = isCenter ? 0 : (rand() - 0.5) * baseRadius * 1.6;
      const spreadY = isCenter ? baseRadius * 0.22 : (rand() - 0.35) * baseRadius * 0.55;

      const rx = (isCenter ? 1.25 : 0.65 + rand() * 0.65) * baseRadius;
      const ry = (isCenter ? 0.72 : 0.42 + rand() * 0.38) * baseRadius;
      const rz = (isCenter ? 1.05 : 0.60 + rand() * 0.55) * baseRadius;

      puff.position.set(spreadX, spreadY, spreadZ);
      puff.scale.set(rx, ry, rz);
      puff.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      cluster.add(puff);
    }

    let cx = (rand() - 0.5) * bound * 1.85;
    let cz = (rand() - 0.5) * bound * 1.85;
    let cy = 175 + rand() * 175; // y in [175, 350]

    // Keep low departure corridor directly above runway clear for uncluttered sky view
    if (Math.abs(cx) < 220 && cz > -450 && cz < 250 && cy < 235) {
      cy += 75;
    }

    cluster.position.set(cx, cy, cz);
    cluster.rotation.y = rand() * Math.PI * 2;
    cloudsGroup.add(cluster);

    cloudEntries.push({
      mesh: cluster,
      vx: 3.4 + rand() * 2.6,
      vz: -1.1 - rand() * 1.3,
    });
  }

  scene.add(cloudsGroup);

  function updateClouds(dt) {
    const wrapLimit = bound + 160;
    for (let i = 0; i < cloudEntries.length; i++) {
      const c = cloudEntries[i];
      const pos = c.mesh.position;
      pos.x += c.vx * dt;
      pos.z += c.vz * dt;
      if (pos.x > wrapLimit) pos.x = -wrapLimit;
      else if (pos.x < -wrapLimit) pos.x = wrapLimit;
      if (pos.z > wrapLimit) pos.z = -wrapLimit;
      else if (pos.z < -wrapLimit) pos.z = wrapLimit;
    }
  }

  return { cloudsGroup, updateClouds };
}

// ---------------------------------------------------------------------------
// 6. Golden Glowing Floating Rings & Celebratory Burst Particles
// ---------------------------------------------------------------------------

function createRingSystem(scene) {
  const ringCourse = buildRingCourse();
  const ringsGroup = new THREE.Group();
  ringsGroup.name = 'GoldenRingsGroup';

  // Shared ring geometries
  const torusGeom = new THREE.TorusGeometry(
    RING_CONFIG.radius,
    RING_CONFIG.tubeRadius,
    12,
    32
  );
  const auraTorusGeom = new THREE.TorusGeometry(
    RING_CONFIG.radius - RING_CONFIG.tubeRadius * 1.15,
    0.42,
    8,
    32
  );
  const auraDiscGeom = new THREE.CircleGeometry(
    RING_CONFIG.radius - RING_CONFIG.tubeRadius * 0.9,
    24
  );
  const finGeom = new THREE.ConeGeometry(1.7, 4.6, 4);

  const rings = [];
  const ringSummaries = [];
  let collectedCount = 0;
  let score = 0;

  for (let i = 0; i < ringCourse.length; i++) {
    const r = ringCourse[i];
    const group = new THREE.Group();
    group.name = `GoldenRing_${r.id}`;
    group.position.set(r.x, r.y, r.z);
    group.rotation.y = r.yawRad;

    // Dedicated materials per ring so collected/next-active highlight changes independently
    const mainMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.58,
      metalness: 0.65,
      roughness: 0.24,
      flatShading: true,
    });

    const auraRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe985,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const auraDiscMat = new THREE.MeshBasicMaterial({
      color: 0xffd23f,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const mainTorus = new THREE.Mesh(torusGeom, mainMat);
    group.add(mainTorus);

    const auraRing = new THREE.Mesh(auraTorusGeom, auraRingMat);
    group.add(auraRing);

    const auraDisc = new THREE.Mesh(auraDiscGeom, auraDiscMat);
    group.add(auraDisc);

    // 4 gleaming golden outer fin accents at 0°, 90°, 180°, 270°
    const finOffset = RING_CONFIG.radius + RING_CONFIG.tubeRadius + 1.85;
    for (let f = 0; f < 4; f++) {
      const ang = (f * Math.PI) / 2;
      const fin = new THREE.Mesh(finGeom, mainMat);
      fin.position.set(Math.cos(ang) * finOffset, Math.sin(ang) * finOffset, 0);
      fin.rotation.z = ang - Math.PI / 2;
      group.add(fin);
    }

    ringsGroup.add(group);

    // Unit normal through the ring opening (local +Z rotated by yawRad around Y)
    const normal = new THREE.Vector3(Math.sin(r.yawRad), 0, Math.cos(r.yawRad)).normalize();

    rings.push({
      id: r.id,
      x: r.x,
      y: r.y,
      z: r.z,
      yawRad: r.yawRad,
      yawDeg: r.yawDeg,
      label: r.label,
      groundHeight: r.groundHeight,
      collected: false,
      group,
      normal,
      mainMat,
      auraRingMat,
      auraDiscMat,
      auraRing,
    });

    ringSummaries.push({
      id: r.id,
      x: r.x,
      y: r.y,
      z: r.z,
      collected: false,
      label: r.label,
    });
  }

  scene.add(ringsGroup);

  // Pre-allocated InstancedMesh particle pool for golden burst celebrations (zero per-frame allocs)
  const MAX_PARTICLES = 128;
  const pActive = new Uint8Array(MAX_PARTICLES);
  const pAge = new Float32Array(MAX_PARTICLES);
  const pLife = new Float32Array(MAX_PARTICLES);
  const pX = new Float32Array(MAX_PARTICLES);
  const pY = new Float32Array(MAX_PARTICLES);
  const pZ = new Float32Array(MAX_PARTICLES);
  const pVX = new Float32Array(MAX_PARTICLES);
  const pVY = new Float32Array(MAX_PARTICLES);
  const pVZ = new Float32Array(MAX_PARTICLES);
  const pRotX = new Float32Array(MAX_PARTICLES);
  const pRotY = new Float32Array(MAX_PARTICLES);
  const pScale0 = new Float32Array(MAX_PARTICLES);
  let nextParticleSlot = 0;
  let activeParticleCount = 0;

  const burstGeom = new THREE.OctahedronGeometry(1.0, 0);
  const burstMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const burstMesh = new THREE.InstancedMesh(burstGeom, burstMat, MAX_PARTICLES);
  burstMesh.name = 'RingBurstParticles';
  burstMesh.frustumCulled = false;
  burstMesh.visible = false;

  const burstPalette = [0xfff6b8, 0xffd23f, 0xffae26, 0xffe46b];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    _dummy.position.set(0, -9999, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    burstMesh.setMatrixAt(i, _dummy.matrix);
    _tmpColor.setHex(burstPalette[i % burstPalette.length]);
    burstMesh.setColorAt(i, _tmpColor);
  }
  burstMesh.instanceMatrix.needsUpdate = true;
  if (burstMesh.instanceColor) burstMesh.instanceColor.needsUpdate = true;
  scene.add(burstMesh);

  const burstRng = createRng(775511);

  function spawnRingBurst(cx, cy, cz, yawRad) {
    const count = 28;
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);

    for (let k = 0; k < count; k++) {
      const slot = nextParticleSlot;
      nextParticleSlot = (nextParticleSlot + 1) % MAX_PARTICLES;

      if (!pActive[slot]) {
        pActive[slot] = 1;
        activeParticleCount++;
      }

      const theta = (k / count) * Math.PI * 2 + (burstRng() - 0.5) * 0.25;
      const ringSpread = (0.35 + burstRng() * 0.65) * RING_CONFIG.radius * 0.85;
      const lx = Math.cos(theta) * ringSpread;
      const ly = Math.sin(theta) * ringSpread;

      // Transform local ring plane offset to world coordinates
      pX[slot] = cx + lx * cosY;
      pY[slot] = cy + ly;
      pZ[slot] = cz - lx * sinY;

      const speedOut = 18 + burstRng() * 28;
      const vxLocal = Math.cos(theta) * speedOut;
      const vyLocal = Math.sin(theta) * speedOut + 6 + burstRng() * 10;
      const vzLocal = (burstRng() - 0.5) * 26;

      pVX[slot] = vxLocal * cosY + vzLocal * sinY;
      pVY[slot] = vyLocal;
      pVZ[slot] = -vxLocal * sinY + vzLocal * cosY;

      pRotX[slot] = burstRng() * Math.PI;
      pRotY[slot] = burstRng() * Math.PI;
      pScale0[slot] = 0.85 + burstRng() * 1.15;
      pAge[slot] = 0;
      pLife[slot] = 0.85 + burstRng() * 0.65;
    }

    burstMesh.visible = true;
  }

  function clearBurstParticles() {
    pActive.fill(0);
    activeParticleCount = 0;
    burstMesh.visible = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      _dummy.position.set(0, -9999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      burstMesh.setMatrixAt(i, _dummy.matrix);
    }
    burstMesh.instanceMatrix.needsUpdate = true;
  }

  function applyCollectedStyle(ring) {
    ring.mainMat.color.setHex(0x4fffe0);
    ring.mainMat.emissive.setHex(0x16b89a);
    ring.mainMat.emissiveIntensity = 0.35;
    ring.mainMat.transparent = true;
    ring.mainMat.opacity = 0.30;
    ring.mainMat.needsUpdate = true;

    ring.auraRingMat.color.setHex(0x6affea);
    ring.auraRingMat.opacity = 0.14;

    ring.auraDiscMat.color.setHex(0x4fffe0);
    ring.auraDiscMat.opacity = 0.03;

    ring.group.position.set(ring.x, ring.y, ring.z);
    ring.group.scale.set(1, 1, 1);
  }

  function applyActiveGoldStyle(ring) {
    ring.mainMat.color.setHex(0xffd23f);
    ring.mainMat.emissive.setHex(0xff9f1c);
    ring.mainMat.emissiveIntensity = 0.58;
    ring.mainMat.transparent = false;
    ring.mainMat.opacity = 1.0;
    ring.mainMat.needsUpdate = true;

    ring.auraRingMat.color.setHex(0xffe985);
    ring.auraRingMat.opacity = 0.55;

    ring.auraDiscMat.color.setHex(0xffcf48);
    ring.auraDiscMat.opacity = 0.09;

    ring.group.position.set(ring.x, ring.y, ring.z);
    ring.group.scale.set(1, 1, 1);
  }

  function getNextUncollectedIndex() {
    for (let i = 0; i < rings.length; i++) {
      if (!rings[i].collected) return i;
    }
    return -1;
  }

  /**
   * Checks whether flight segment prevPos -> currPos passed through any uncollected ring.
   * Uses both exact plane-crossing intersection (prevents fast-flight tunneling) and
   * closest-point cylinder check within triggerRadius & triggerHalfDepth.
   */
  function checkRingPass(prevPos, currPos) {
    if (!currPos) return null;
    const p0x = prevPos ? prevPos.x : currPos.x;
    const p0y = prevPos ? prevPos.y : currPos.y;
    const p0z = prevPos ? prevPos.z : currPos.z;
    const p1x = currPos.x;
    const p1y = currPos.y;
    const p1z = currPos.z;

    const segX = p1x - p0x;
    const segY = p1y - p0y;
    const segZ = p1z - p0z;
    const segLenSq = segX * segX + segY * segY + segZ * segZ;

    const trigRadSq = RING_CONFIG.triggerRadius * RING_CONFIG.triggerRadius;
    const halfDepth = RING_CONFIG.triggerHalfDepth;

    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      if (ring.collected) continue;

      const cx = ring.group.position.x;
      const cy = ring.group.position.y;
      const cz = ring.group.position.z;
      const nx = ring.normal.x;
      const ny = ring.normal.y;
      const nz = ring.normal.z;

      let passed = false;

      // 1. Exact plane-crossing check (anti-tunneling at any speed)
      const d0 = (p0x - cx) * nx + (p0y - cy) * ny + (p0z - cz) * nz;
      const d1 = (p1x - cx) * nx + (p1y - cy) * ny + (p1z - cz) * nz;

      if ((d0 <= 0 && d1 >= 0) || (d0 >= 0 && d1 <= 0)) {
        const denom = d1 - d0;
        const t = Math.abs(denom) > 1e-6 ? clamp(-d0 / denom, 0, 1) : 0.5;
        const ix = p0x + segX * t - cx;
        const iy = p0y + segY * t - cy;
        const iz = p0z + segZ * t - cz;
        if (ix * ix + iy * iy + iz * iz <= trigRadSq) {
          passed = true;
        }
      }

      // 2. Segment closest-point proximity within trigger cylinder
      if (!passed) {
        let tClosest = 0;
        if (segLenSq > 1e-8) {
          tClosest = clamp(
            ((cx - p0x) * segX + (cy - p0y) * segY + (cz - p0z) * segZ) / segLenSq,
            0,
            1
          );
        }
        const vx = p0x + segX * tClosest - cx;
        const vy = p0y + segY * tClosest - cy;
        const vz = p0z + segZ * tClosest - cz;
        const axial = Math.abs(vx * nx + vy * ny + vz * nz);
        if (axial <= halfDepth) {
          const radialSq = vx * vx + vy * vy + vz * vz - axial * axial;
          if (radialSq <= trigRadSq) {
            passed = true;
          }
        }
      }

      if (passed) {
        ring.collected = true;
        ringSummaries[i].collected = true;
        collectedCount++;
        score += RING_CONFIG.pointsPerRing;

        applyCollectedStyle(ring);
        spawnRingBurst(cx, cy, cz, ring.yawRad);

        return {
          passed: true,
          ring,
          points: RING_CONFIG.pointsPerRing,
          collectedCount,
          totalCount: rings.length,
          allCollected: collectedCount >= rings.length,
        };
      }
    }

    return null;
  }

  function resetRings() {
    collectedCount = 0;
    score = 0;
    for (let i = 0; i < rings.length; i++) {
      rings[i].collected = false;
      ringSummaries[i].collected = false;
      applyActiveGoldStyle(rings[i]);
    }
    clearBurstParticles();
  }

  function getProgress() {
    const nextIdx = getNextUncollectedIndex();
    return {
      collectedCount,
      totalCount: rings.length,
      score,
      nextRing: nextIdx >= 0 ? { ...ringSummaries[nextIdx] } : null,
      rings: ringSummaries.map((r) => ({ ...r })),
    };
  }

  function updateRingsAndParticles(dt, elapsed) {
    const nextIdx = getNextUncollectedIndex();

    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      if (ring.collected) continue;

      if (i === nextIdx) {
        // Highlight next active uncollected ring with unmistakable golden pulse & gentle bob
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
        const bob = Math.sin(elapsed * 2.2) * 0.95;
        const s = 1.0 + pulse * 0.06;
        ring.group.position.set(ring.x, ring.y + bob, ring.z);
        ring.group.scale.set(s, s, s);
        ring.mainMat.emissiveIntensity = 0.72 + pulse * 0.58;
        ring.auraRingMat.opacity = 0.58 + pulse * 0.34;
        ring.auraDiscMat.opacity = 0.04 + pulse * 0.045;
      } else {
        // Subtle living shimmer on remaining uncollected rings
        const shimmer = 0.5 + 0.5 * Math.sin(elapsed * 2.0 + i * 0.7);
        ring.group.position.set(ring.x, ring.y, ring.z);
        ring.group.scale.set(1, 1, 1);
        ring.mainMat.emissiveIntensity = 0.45 + shimmer * 0.22;
        ring.auraRingMat.opacity = 0.38 + shimmer * 0.18;
        ring.auraDiscMat.opacity = 0.02 + shimmer * 0.025;
      }
      ring.auraRing.rotation.z = elapsed * 0.65 + i * 0.5;
    }

    // Update celebration burst particles
    if (activeParticleCount > 0) {
      let remaining = 0;
      const drag = Math.exp(-1.75 * dt);

      for (let i = 0; i < MAX_PARTICLES; i++) {
        if (!pActive[i]) continue;

        pAge[i] += dt;
        if (pAge[i] >= pLife[i]) {
          pActive[i] = 0;
          _dummy.position.set(0, -9999, 0);
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          burstMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }

        remaining++;
        pVX[i] *= drag;
        pVY[i] = pVY[i] * drag - 6.5 * dt;
        pVZ[i] *= drag;

        pX[i] += pVX[i] * dt;
        pY[i] += pVY[i] * dt;
        pZ[i] += pVZ[i] * dt;

        pRotX[i] += 4.2 * dt;
        pRotY[i] += 5.1 * dt;

        const lifeT = pAge[i] / pLife[i];
        const fadeScale = pScale0[i] * (1.0 - lifeT * lifeT);

        _dummy.position.set(pX[i], pY[i], pZ[i]);
        _dummy.rotation.set(pRotX[i], pRotY[i], 0);
        _dummy.scale.set(fadeScale, fadeScale, fadeScale);
        _dummy.updateMatrix();
        burstMesh.setMatrixAt(i, _dummy.matrix);
      }

      activeParticleCount = remaining;
      burstMesh.instanceMatrix.needsUpdate = true;
      if (remaining === 0) {
        burstMesh.visible = false;
      }
    }
  }

  return {
    rings,
    ringCourse,
    checkRingPass,
    resetRings,
    getProgress,
    updateRingsAndParticles,
  };
}

// ---------------------------------------------------------------------------
// Public World Factory
// ---------------------------------------------------------------------------

export function createWorld(scene) {
  const { skyDome, sunLight } = createSkyAndLighting(scene);
  const { ocean, updateOcean } = createOcean(scene);
  const terrainMesh = createTerrainAndTrees(scene);
  const { runwayGroup, updateAirport } = createRunwayAndAirport(scene);
  const { cloudsGroup, updateClouds } = createClouds(scene);
  const {
    rings,
    ringCourse,
    checkRingPass,
    resetRings,
    getProgress,
    updateRingsAndParticles,
  } = createRingSystem(scene);

  let internalElapsed = 0;

  function update(dt = 0.016, elapsed = null, aircraftPos = null) {
    const safeDt = clamp(dt || 0, 0, 0.1);
    if (typeof elapsed === 'number' && Number.isFinite(elapsed)) {
      internalElapsed = elapsed;
    } else {
      internalElapsed += safeDt;
    }

    // Keep sky dome centered around aircraft horizontally & softly follow shadow camera
    if (aircraftPos) {
      skyDome.position.set(aircraftPos.x, 0, aircraftPos.z);

      // Quantize shadow center to 4m steps to keep shadows crisp & free of shimmer
      const tx = Math.round(aircraftPos.x * 0.25) * 4;
      const tz = Math.round(aircraftPos.z * 0.25) * 4;
      sunLight.target.position.set(tx, 0, tz);
      sunLight.position.set(
        tx + SUN_DIR.x * 650,
        SUN_DIR.y * 650,
        tz + SUN_DIR.z * 650
      );
      sunLight.target.updateMatrixWorld();
    }

    updateOcean(internalElapsed);
    updateAirport(safeDt, internalElapsed);
    updateClouds(safeDt);
    updateRingsAndParticles(safeDt, internalElapsed);
  }

  return {
    ocean,
    terrainMesh,
    runwayGroup,
    cloudsGroup,
    rings,
    ringCourse,
    skyDome,
    sunLight,
    update,
    checkRingPass,
    resetRings,
    getProgress,
  };
}
