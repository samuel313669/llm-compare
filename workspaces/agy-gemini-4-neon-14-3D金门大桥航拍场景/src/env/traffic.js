import * as THREE from 'three';
import { BRIDGE_CONFIG } from '../config.js';

const _traffic_MAX_VEHICLES = 180;
const _traffic_SLOTS_PER_LANE = 30;
const _traffic_Z_LIMIT = 665;
const _traffic_SPAN_LENGTH = _traffic_Z_LIMIT * 2; // 1330 units (-665 .. +665)
const _traffic_TRAIL_BOUND_Z = 676; // Strictly inside APPROACH_END_Z (680) & headland abutments
const _traffic_BASE_SPEED = 29.0; // Scaled by lane speedFactor (0.84..1.18) -> ~22..38 units/sec
const _traffic_MIN_SAFE_GAP = 3.2; // Hard bumper-to-bumper anti-overlap minimum (units)
const _traffic_GROUND_CLEARANCE = 0.10; // Clean tire clearance above asphalt (DECK_Y = 33.5)

// Vehicle archetypes proportioned for 1 unit = 2 m scale with crisp aerial legibility
// Strictly narrower than the 1.70-unit lane spacing so adjacent lanes always retain breathing room.
const _traffic_ARCHETYPES = Object.freeze([
  {
    name: 'sedan',
    width: 0.98,
    length: 2.58,
    chassisHeight: 0.44,
    cabinHeight: 0.34,
    cabinWidth: 0.84,
    cabinLength: 1.32,
    cabinZOffset: -0.10,
    speedMult: 1.0,
  },
  {
    name: 'suv',
    width: 1.06,
    length: 2.84,
    chassisHeight: 0.54,
    cabinHeight: 0.40,
    cabinWidth: 0.94,
    cabinLength: 1.78,
    cabinZOffset: -0.22,
    speedMult: 0.97,
  },
  {
    name: 'coupe',
    width: 1.00,
    length: 2.46,
    chassisHeight: 0.37,
    cabinHeight: 0.28,
    cabinWidth: 0.82,
    cabinLength: 1.12,
    cabinZOffset: -0.18,
    speedMult: 1.03,
  },
  {
    name: 'bus',
    width: 1.16,
    length: 5.20,
    chassisHeight: 0.72,
    cabinHeight: 0.56,
    cabinWidth: 1.10,
    cabinLength: 4.72,
    cabinZOffset: -0.06,
    speedMult: 0.94,
  },
]);

// Realistic Bay Area metallic automotive paint palette (plus occasional SF yellow cab)
const _traffic_CAR_COLORS = Object.freeze([
  0xeaeef2, // Pearl White
  0xc0c8d0, // Liquid Silver
  0x7c8590, // Titanium Gray
  0x363b43, // Deep Graphite
  0x1f3354, // Midnight Navy
  0x41607c, // Pacific Slate
  0x91262e, // Deep Crimson Metallic
  0xcab898, // Champagne Gold
  0x294438, // Marin Forest Green
  0x525864, // Gunmetal
  0xd8dde3, // Glacier Silver
  0xe8b523, // SF Yellow Cab (rare)
]);

const _traffic_BUS_COLORS = Object.freeze([
  0xdce4ed, // Transit Pearl White
  0xc5d4e4, // Golden Gate Transit Silver-Blue
  0x2c4f73, // Commuter Navy Shuttle
]);

/**
 * Deterministic PRNG (Mulberry32) so vehicle fleet composition and starting layout
 * are completely reproducible across reloads and automated verification.
 */
function _traffic_createRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _traffic_smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates a circular farthest-point permutation of 0..(n-1) so ANY prefix slice
 * (even 10% or 20% traffic density) stays evenly spread across the full bridge span.
 */
function _traffic_buildLowDiscrepancySlots(count) {
  const chosen = [0];
  const used = new Uint8Array(count);
  used[0] = 1;

  while (chosen.length < count) {
    let bestIdx = -1;
    let bestMinDist = -1;
    for (let cand = 0; cand < count; cand++) {
      if (used[cand]) continue;
      let minDist = count;
      for (let j = 0; j < chosen.length; j++) {
        const diff = Math.abs(cand - chosen[j]);
        const ringDist = Math.min(diff, count - diff);
        if (ringDist < minDist) minDist = ringDist;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestIdx = cand;
      }
    }
    used[bestIdx] = 1;
    chosen.push(bestIdx);
  }
  return chosen;
}

/**
 * Generates a soft warm-white twin headlight road-pool / volumetric fan CanvasTexture.
 * Canvas top (cy = 0, UV v = 1 -> local z = 0) sits right at the front bumper;
 * canvas bottom (cy = H-1, UV v = 0 -> local z = +1) fades smoothly to zero ahead of the car.
 */
function _traffic_createHeadlightPoolTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let cy = 0; cy < size; cy++) {
    const t = cy / (size - 1); // 0 = bumper origin, 1 = far forward tip
    const rampIn = _traffic_smoothstep(0.0, 0.055, t);
    const longFade = Math.pow(1.0 - t, 1.85);
    const beamX = 0.16 + 0.12 * t;
    const sigma = 0.082 + 0.115 * t;
    const poolSigma = 0.19 + 0.12 * t;
    const poolDecay = Math.exp(-t * 2.5);

    for (let cx = 0; cx < size; cx++) {
      const u = cx / (size - 1);
      const x = u - 0.5;

      const edgeWindow = _traffic_smoothstep(0.5, 0.39, Math.abs(x));
      const dL = (x + beamX) / sigma;
      const dR = (x - beamX) / sigma;
      const twinBeams = Math.exp(-dL * dL) + Math.exp(-dR * dR);
      const dPool = x / poolSigma;
      const roadPool = 0.46 * Math.exp(-dPool * dPool) * poolDecay;

      const intensity = Math.min(1.0, (twinBeams * 0.72 + roadPool) * rampIn * longFade * edgeWindow);
      const idx = (cy * size + cx) * 4;

      // Crisp warm-white near emitter transitioning to gentle golden-white across asphalt
      data[idx] = 255;
      data[idx + 1] = Math.round(248 - 18 * t);
      data[idx + 2] = Math.round(226 - 34 * t);
      data[idx + 3] = Math.round(intensity * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an elongated twin ruby-red taillight streak CanvasTexture.
 * Twin glowing ribbons peak at u = 0.22 and u = 0.78 (aligned with twin taillights),
 * originating brightly at cy = 0 (UV v = 1 -> local z = 0) and trailing smoothly to cy = H-1 (z = +1).
 */
function _traffic_createTaillightStreakTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let cy = 0; cy < size; cy++) {
    const t = cy / (size - 1); // 0 = rear bumper, 1 = faded tail end
    const rampIn = _traffic_smoothstep(0.0, 0.035, t);
    const longFade = Math.pow(1.0 - t, 1.5) * (0.36 + 0.64 * Math.exp(-t * 1.35));
    const hotCore = Math.exp(-t * 7.5);
    const bridgeDecay = Math.exp(-t * 4.8);

    for (let cx = 0; cx < size; cx++) {
      const u = cx / (size - 1);
      const edgeU = _traffic_smoothstep(0.5, 0.44, Math.abs(u - 0.5));

      const dlCore = (u - 0.22) / 0.046;
      const drCore = (u - 0.78) / 0.046;
      const core = Math.exp(-dlCore * dlCore) + Math.exp(-drCore * drCore);

      const dlHalo = (u - 0.22) / 0.105;
      const drHalo = (u - 0.78) / 0.105;
      const halo = Math.exp(-dlHalo * dlHalo) + Math.exp(-drHalo * drHalo);

      const dMid = (u - 0.5) / 0.22;
      const bridge = 0.26 * Math.exp(-dMid * dMid) * bridgeDecay;

      const intensity = Math.min(1.0, (core * 0.94 + halo * 0.46 + bridge) * rampIn * longFade * edgeU);
      const idx = (cy * size + cx) * 4;

      // Saturated luminous crimson-ruby with a bright hot filament near the taillight lenses
      const hot = hotCore * Math.min(1.0, core);
      data[idx] = 255;
      data[idx + 1] = Math.round(22 + hot * 92);
      data[idx + 2] = Math.round(18 + hot * 48);
      data[idx + 3] = Math.round(intensity * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Horizontal unit quad lying on y = 0 with x in [-0.5, +0.5] and z in [0, +1].
 * UV v = 1 (canvas top) sits at z = 0; UV v = 0 (canvas bottom) sits at z = +1.
 */
function _traffic_createForwardPlaneGeometry() {
  const geom = new THREE.PlaneGeometry(1, 1);
  geom.rotateX(-Math.PI * 0.5);
  geom.translate(0, 0, 0.5);
  return geom;
}

/**
 * Merged single-draw-call ribbon geometry for taillight light-streaks:
 *  - Main horizontal twin-rail ribbon on y = 0 (x in [-0.5, +0.5], z in [0, +1])
 *  - Two subtle soft-edged vertical glow fins at x = ±0.28 so trails remain richly visible
 *    even during low grazing side-sweep camera flyovers.
 */
function _traffic_createStreakGeometry() {
  const finX = 0.28; // Aligns cleanly with u = 0.22 & u = 0.78 peaks on the horizontal plane
  const finHalfH = 0.14;

  const positions = new Float32Array([
    // Horizontal ribbon quad (y = 0)
    -0.5, 0, 0,
     0.5, 0, 0,
     0.5, 0, 1,
    -0.5, 0, 1,
    // Left soft vertical fin (x = -0.28, U spans across u = 0.22 Gaussian peak)
    -finX, -finHalfH, 0,
    -finX,  finHalfH, 0,
    -finX,  finHalfH, 1,
    -finX, -finHalfH, 1,
    // Right soft vertical fin (x = +0.28, U spans across u = 0.78 Gaussian peak)
     finX, -finHalfH, 0,
     finX,  finHalfH, 0,
     finX,  finHalfH, 1,
     finX, -finHalfH, 1,
  ]);

  const normals = new Float32Array([
    0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
    1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
    1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
  ]);

  const uvs = new Float32Array([
    // Horizontal plane
    0.0, 1.0,  1.0, 1.0,  1.0, 0.0,  0.0, 0.0,
    // Left vertical fin (fades to 0 at top & bottom via Gaussian around u = 0.22)
    0.04, 1.0,  0.40, 1.0,  0.40, 0.0,  0.04, 0.0,
    // Right vertical fin (fades to 0 at top & bottom via Gaussian around u = 0.78)
    0.60, 1.0,  0.96, 1.0,  0.96, 0.0,  0.60, 0.0,
  ]);

  const indices = [
    0, 3, 2,  0, 2, 1,
    4, 5, 6,  4, 6, 7,
    8, 9, 10, 8, 10, 11,
  ];

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

/**
 * Builds the GPU-instanced bidirectional 6-lane Golden Gate Bridge traffic system
 * with metallic vehicle bodies, tinted cabins, HDR emissive white headlights & crimson taillights,
 * volumetric forward headlight road pools, and elongated sunset/night ruby light-streak ribbons.
 */
export function createBridgeTraffic() {
  const group = new THREE.Group();
  group.name = 'GoldenGateTraffic';

  const lanes = BRIDGE_CONFIG.LANES;
  const laneCount = lanes.length; // 6 lanes
  const deckY = BRIDGE_CONFIG.DECK_Y; // 33.5
  const rng = _traffic_createRng(20260527);
  const slotOrder = _traffic_buildLowDiscrepancySlots(_traffic_SLOTS_PER_LANE);

  // =========================================================================
  // 1. POPULATE INTERLEAVED 180-VEHICLE FLEET ACROSS ALL 6 BIDIRECTIONAL LANES
  // =========================================================================
  // Index layout: i = slotRank * laneCount + laneIndex
  // Guarantees every prefix [0..activeCount-1] balances all 6 lanes AND spans [-665..+665].
  const vehicles = new Array(_traffic_MAX_VEHICLES);
  const laneSlotStep = _traffic_SPAN_LENGTH / _traffic_SLOTS_PER_LANE; // ~44.33 units

  for (let slotRank = 0; slotRank < _traffic_SLOTS_PER_LANE; slotRank++) {
    const ringSlot = slotOrder[slotRank];

    for (let laneIndex = 0; laneIndex < laneCount; laneIndex++) {
      const id = slotRank * laneCount + laneIndex;
      const lane = lanes[laneIndex];

      // Choose realistic archetype (buses/shuttles stay in middle & outer lanes, not fast inner lanes)
      const isInnerFastLane = laneIndex === 0 || laneIndex === 3;
      const roll = rng();
      let arch;
      if (!isInnerFastLane && roll > 0.91) {
        arch = _traffic_ARCHETYPES[3]; // Bay shuttle / bus
      } else if (roll < 0.48) {
        arch = _traffic_ARCHETYPES[0]; // Sedan
      } else if (roll < 0.76) {
        arch = _traffic_ARCHETYPES[1]; // SUV / Crossover
      } else {
        arch = _traffic_ARCHETYPES[2]; // Sleek Coupe
      }

      // Subtle per-vehicle dimensional variance (±4%)
      const dimJitter = 0.96 + rng() * 0.08;
      const width = arch.width * (0.97 + rng() * 0.06);
      const length = arch.length * dimJitter;
      const chassisHeight = arch.chassisHeight * (0.96 + rng() * 0.08);
      const cabinHeight = arch.cabinHeight * (0.96 + rng() * 0.08);
      const cabinWidth = arch.cabinWidth * (width / arch.width);
      const cabinLength = arch.cabinLength * (length / arch.length);
      const cabinZOffset = arch.cabinZOffset * (length / arch.length);

      // Forward progress coordinate s in [0, SPAN_LENGTH):
      //   dir = +1 (Southbound): z = -Z_LIMIT + s
      //   dir = -1 (Northbound): z = +Z_LIMIT - s
      const lanePhase = ((laneIndex * 0.173) % 1.0) * _traffic_SPAN_LENGTH;
      const jitter = (rng() - 0.5) * (laneSlotStep * 0.34);
      const s = ((ringSlot * laneSlotStep + lanePhase + jitter) % _traffic_SPAN_LENGTH + _traffic_SPAN_LENGTH) % _traffic_SPAN_LENGTH;
      const z = lane.dir > 0 ? -_traffic_Z_LIMIT + s : _traffic_Z_LIMIT - s;

      // Speed ~22..38 units/sec scaled by lane speedFactor & organic vehicle variance
      const variance = 0.94 + rng() * 0.12;
      const baseSpeed = _traffic_BASE_SPEED * lane.speedFactor * arch.speedMult * variance;

      // Paint color selection
      let colorHex;
      if (arch.name === 'bus') {
        colorHex = _traffic_BUS_COLORS[Math.floor(rng() * _traffic_BUS_COLORS.length)];
      } else {
        // Keep yellow cab occasional (~4%) while distributing realistic metallic finishes
        const cRoll = rng();
        if (cRoll > 0.96 && arch.name === 'sedan') {
          colorHex = _traffic_CAR_COLORS[_traffic_CAR_COLORS.length - 1];
        } else {
          colorHex = _traffic_CAR_COLORS[Math.floor(rng() * (_traffic_CAR_COLORS.length - 1))];
        }
      }

      vehicles[id] = {
        id,
        laneIndex,
        x: lane.x + (rng() - 0.5) * 0.08, // Subtle natural lane-centering offset
        z,
        s,
        dir: lane.dir,
        speed: baseSpeed,
        baseSpeed,
        phase: rng() * Math.PI * 2,
        archetype: arch.name,
        colorHex,
        width,
        length,
        chassisHeight,
        cabinHeight,
        cabinWidth,
        cabinLength,
        cabinZOffset,
        active: false,
      };
    }
  }

  // =========================================================================
  // 2. SHARED GEOMETRIES, PROCEDURAL TEXTURES & MATERIALS (6 DRAW CALLS TOTAL)
  // =========================================================================
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const headlightConeGeom = _traffic_createForwardPlaneGeometry();
  const taillightStreakGeom = _traffic_createStreakGeometry();

  const headlightPoolTex = _traffic_createHeadlightPoolTexture();
  const taillightStreakTex = _traffic_createTaillightStreakTexture();

  // Metallic automotive paint (instanceColor applied automatically via setColorAt; no vertexColors!)
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.65,
    roughness: 0.32,
  });

  // Dark tinted automotive glasshouse cabin
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x151d29,
    metalness: 0.84,
    roughness: 0.18,
  });

  // Twin warm-white HDR emissive headlight lenses
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ec,
    emissive: new THREE.Color(0xfff0d0),
    emissiveIntensity: 2.4,
    roughness: 0.14,
    metalness: 0.0,
  });

  // Twin crimson HDR emissive taillight bars (boosted so red luma triggers UnrealBloomPass richly)
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2620,
    emissive: new THREE.Color(0xff1814),
    emissiveIntensity: 4.6,
    roughness: 0.16,
    metalness: 0.0,
  });

  // Additive forward warm-white headlight road-pool / cone glow
  const headlightGlowMat = new THREE.MeshBasicMaterial({
    map: headlightPoolTex,
    color: new THREE.Color(1.3, 1.2, 0.98),
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Additive rearward elongated ruby-red taillight streak ribbon
  const taillightStreakMat = new THREE.MeshBasicMaterial({
    map: taillightStreakTex,
    color: new THREE.Color(1.75, 0.15, 0.12),
    transparent: true,
    opacity: 0.50,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Build GPU InstancedMeshes
  const chassisMesh = new THREE.InstancedMesh(unitBox, chassisMat, _traffic_MAX_VEHICLES);
  chassisMesh.name = 'TrafficChassis';
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  chassisMesh.frustumCulled = false;
  chassisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const cabinMesh = new THREE.InstancedMesh(unitBox, cabinMat, _traffic_MAX_VEHICLES);
  cabinMesh.name = 'TrafficCabins';
  cabinMesh.castShadow = true;
  cabinMesh.receiveShadow = true;
  cabinMesh.frustumCulled = false;
  cabinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const headlightMesh = new THREE.InstancedMesh(unitBox, headlightMat, _traffic_MAX_VEHICLES * 2);
  headlightMesh.name = 'TrafficHeadlights';
  headlightMesh.castShadow = false;
  headlightMesh.receiveShadow = false;
  headlightMesh.frustumCulled = false;
  headlightMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const taillightMesh = new THREE.InstancedMesh(unitBox, taillightMat, _traffic_MAX_VEHICLES * 2);
  taillightMesh.name = 'TrafficTaillights';
  taillightMesh.castShadow = false;
  taillightMesh.receiveShadow = false;
  taillightMesh.frustumCulled = false;
  taillightMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const headlightGlowMesh = new THREE.InstancedMesh(headlightConeGeom, headlightGlowMat, _traffic_MAX_VEHICLES);
  headlightGlowMesh.name = 'TrafficHeadlightGlows';
  headlightGlowMesh.castShadow = false;
  headlightGlowMesh.receiveShadow = false;
  headlightGlowMesh.frustumCulled = false;
  headlightGlowMesh.renderOrder = 2;
  headlightGlowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const taillightStreakMesh = new THREE.InstancedMesh(taillightStreakGeom, taillightStreakMat, _traffic_MAX_VEHICLES);
  taillightStreakMesh.name = 'TrafficTaillightStreaks';
  taillightStreakMesh.castShadow = false;
  taillightStreakMesh.receiveShadow = false;
  taillightStreakMesh.frustumCulled = false;
  taillightStreakMesh.renderOrder = 3;
  taillightStreakMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Assign per-instance metallic vehicle paint colors once at creation
  const tmpColor = new THREE.Color();
  for (let i = 0; i < _traffic_MAX_VEHICLES; i++) {
    tmpColor.setHex(vehicles[i].colorHex);
    chassisMesh.setColorAt(i, tmpColor);
  }
  if (chassisMesh.instanceColor) {
    chassisMesh.instanceColor.needsUpdate = true;
  }

  group.add(chassisMesh);
  group.add(cabinMesh);
  group.add(headlightMesh);
  group.add(taillightMesh);
  group.add(headlightGlowMesh);
  group.add(taillightStreakMesh);

  // =========================================================================
  // 3. RUNTIME STATE, ANTI-OVERLAP CAR-FOLLOWING & MATRIX SYNCHRONIZATION
  // =========================================================================
  let activeCount = 0;
  let currentGlowScale = 0.85; // Matches Golden Sunset default
  let baseHeadlightConeLen = 8.0;
  let baseTaillightStreakLen = 10.5;

  // Reusable per-lane scratch arrays & transform matrix (zero per-frame allocations)
  const laneActiveBuckets = Array.from({ length: laneCount }, () => []);
  const scratchMat = new THREE.Matrix4();

  function _sToZ(s, dir) {
    return dir > 0 ? -_traffic_Z_LIMIT + s : _traffic_Z_LIMIT - s;
  }

  /**
   * Computes forward cyclic bumper-to-bumper clearance from vehicle `rearV` to `leadV`.
   */
  function _bumperGap(rearV, leadV) {
    let centerGap = leadV.s - rearV.s;
    if (centerGap < 0) centerGap += _traffic_SPAN_LENGTH;
    return centerGap - 0.5 * (rearV.length + leadV.length);
  }

  /**
   * Ensures a newly activated vehicle does not spawn overlapping any already-active car
   * in its lane; if its slot is occupied, places it cleanly at the midpoint of the largest gap.
   */
  function _resolveSpawnOverlap(v, existingInLane) {
    const m = existingInLane.length;
    if (m === 0) return;

    let overlaps = false;
    for (let i = 0; i < m; i++) {
      const other = existingInLane[i];
      let d = Math.abs(v.s - other.s);
      d = Math.min(d, _traffic_SPAN_LENGTH - d);
      const minCenterDist = 0.5 * (v.length + other.length) + _traffic_MIN_SAFE_GAP + 1.2;
      if (d < minCenterDist) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) return;

    // Sort lane cars by s and place v in the midpoint of the largest cyclic bumper gap
    existingInLane.sort((a, b) => a.s - b.s);
    let bestGap = -1;
    let bestS = v.s;
    for (let i = 0; i < m; i++) {
      const a = existingInLane[i];
      const b = existingInLane[(i + 1) % m];
      let centerSpan = b.s - a.s;
      if (i === m - 1) centerSpan += _traffic_SPAN_LENGTH;
      const freeSpan = centerSpan - 0.5 * (a.length + b.length);
      if (freeSpan > bestGap) {
        bestGap = freeSpan;
        const offsetFromA = 0.5 * a.length + freeSpan * 0.5;
        bestS = (a.s + offsetFromA) % _traffic_SPAN_LENGTH;
      }
    }
    v.s = bestS;
    v.z = _sToZ(v.s, v.dir);
  }

  /**
   * Writes fresh GPU instance matrices for all currently active vehicles (`0 .. activeCount - 1`).
   */
  function _syncInstanceMatrices() {
    const m = scratchMat;
    const roadPoolY = deckY + 0.08;
    const streakY = deckY + 0.42;

    for (let i = 0; i < activeCount; i++) {
      const v = vehicles[i];
      const halfLen = v.length * 0.5;
      const chassisBottomY = deckY + _traffic_GROUND_CLEARANCE;
      const chassisCenterY = chassisBottomY + v.chassisHeight * 0.5;
      const cabinCenterY = chassisBottomY + v.chassisHeight - 0.02 + v.cabinHeight * 0.5;

      // 1. Lower Chassis / Body
      m.makeScale(v.width, v.chassisHeight, v.length);
      m.setPosition(v.x, chassisCenterY, v.z);
      chassisMesh.setMatrixAt(i, m);

      // 2. Upper Tinted Cabin / Glasshouse (offset slightly rearward along travel dir)
      m.makeScale(v.cabinWidth, v.cabinHeight, v.cabinLength);
      m.setPosition(v.x, cabinCenterY, v.z + v.dir * v.cabinZOffset);
      cabinMesh.setMatrixAt(i, m);

      // 3. Twin White Emissive Headlight Lenses on front face (z + dir * halfLen)
      const frontZ = v.z + v.dir * (halfLen + 0.03);
      const rearZ = v.z - v.dir * (halfLen + 0.03);
      const lampSpread = v.width * 0.34;
      const headW = v.width * 0.22;
      const tailW = v.width * 0.26;
      const lampH = 0.15;
      const lampD = 0.10;
      const headY = chassisBottomY + v.chassisHeight * 0.58;
      const tailY = chassisBottomY + v.chassisHeight * 0.66;

      const pairIdx = i * 2;
      m.makeScale(headW, lampH, lampD);
      m.setPosition(v.x - lampSpread, headY, frontZ);
      headlightMesh.setMatrixAt(pairIdx, m);
      m.setPosition(v.x + lampSpread, headY, frontZ);
      headlightMesh.setMatrixAt(pairIdx + 1, m);

      // 4. Twin Crimson Emissive Taillight Bars on rear face (z - dir * halfLen)
      m.makeScale(tailW, lampH, lampD);
      m.setPosition(v.x - lampSpread, tailY, rearZ);
      taillightMesh.setMatrixAt(pairIdx, m);
      m.setPosition(v.x + lampSpread, tailY, rearZ);
      taillightMesh.setMatrixAt(pairIdx + 1, m);

      // 5. Forward Volumetric Headlight Road-Pool Cone (y = DECK_Y + 0.08)
      // Proper Y-rotation (0 for +Z, PI for -Z) expressed as diag(s*sx, sy, s*sz) with det > 0.
      const speedNorm = Math.max(0.75, Math.min(1.35, v.speed / _traffic_BASE_SPEED));
      const availFront = v.dir > 0 ? _traffic_TRAIL_BOUND_Z - frontZ : frontZ + _traffic_TRAIL_BOUND_Z;
      const targetConeLen = baseHeadlightConeLen * (0.85 + 0.20 * speedNorm);
      const coneLen = Math.max(0.01, Math.min(targetConeLen, availFront));
      const coneFade = Math.min(1.0, Math.max(0.0, availFront / 2.2));
      const coneW = v.width * 2.15 * coneFade;
      const headDir = v.dir; // +1 extends in +Z, -1 extends in -Z
      m.makeScale(headDir * coneW, 1.0, headDir * coneLen);
      m.setPosition(v.x, roadPoolY, frontZ);
      headlightGlowMesh.setMatrixAt(i, m);

      // 6. Rearward Elongated Ruby-Red Taillight Streak Ribbon (y = DECK_Y + 0.42)
      const availRear = v.dir > 0 ? rearZ + _traffic_TRAIL_BOUND_Z : _traffic_TRAIL_BOUND_Z - rearZ;
      const targetStreakLen = baseTaillightStreakLen * (0.78 + 0.34 * speedNorm);
      const streakLen = Math.max(0.01, Math.min(targetStreakLen, availRear));
      const streakFade = Math.min(1.0, Math.max(0.0, availRear / 2.4));
      const streakW = v.width * 1.22 * streakFade;
      const streakH = (v.archetype === 'bus' ? 1.25 : 1.0) * streakFade;
      const rearDir = -v.dir; // Southbound (+1) trails toward -Z; Northbound (-1) trails toward +Z
      m.makeScale(rearDir * streakW, streakH, rearDir * streakLen);
      m.setPosition(v.x, streakY, rearZ);
      taillightStreakMesh.setMatrixAt(i, m);
    }

    if (activeCount > 0) {
      chassisMesh.instanceMatrix.needsUpdate = true;
      cabinMesh.instanceMatrix.needsUpdate = true;
      headlightMesh.instanceMatrix.needsUpdate = true;
      taillightMesh.instanceMatrix.needsUpdate = true;
      headlightGlowMesh.instanceMatrix.needsUpdate = true;
      taillightStreakMesh.instanceMatrix.needsUpdate = true;
    }
  }

  /**
   * Sets traffic density in [0, 1], smoothly toggling evenly interleaved vehicles
   * across all 6 bidirectional lanes (`setDensity(0)` cleanly hides all instances).
   */
  function setDensity(density01) {
    const clamped = Number.isFinite(density01) ? Math.max(0, Math.min(1, density01)) : 0.72;
    const prevActive = activeCount;
    const nextActive = Math.round(clamped * _traffic_MAX_VEHICLES);

    // If increasing density, guarantee newly woken cars never overlap active cars in their lane
    if (nextActive > prevActive) {
      for (let l = 0; l < laneCount; l++) {
        laneActiveBuckets[l].length = 0;
      }
      for (let i = 0; i < prevActive; i++) {
        laneActiveBuckets[vehicles[i].laneIndex].push(vehicles[i]);
      }
      for (let i = prevActive; i < nextActive; i++) {
        const v = vehicles[i];
        const bucket = laneActiveBuckets[v.laneIndex];
        _resolveSpawnOverlap(v, bucket);
        v.speed = v.baseSpeed;
        bucket.push(v);
      }
    }

    activeCount = nextActive;
    for (let i = 0; i < _traffic_MAX_VEHICLES; i++) {
      vehicles[i].active = i < activeCount;
    }

    chassisMesh.count = activeCount;
    cabinMesh.count = activeCount;
    headlightMesh.count = activeCount * 2;
    taillightMesh.count = activeCount * 2;
    headlightGlowMesh.count = activeCount;
    taillightStreakMesh.count = activeCount;

    _syncInstanceMatrices();
  }

  function getActiveCount() {
    return activeCount;
  }

  /**
   * Scales headlight/taillight HDR emissives and additive light-streak opacity & length
   * to match the active atmosphere (Morning Mist, Golden Sunset, Starry Night).
   */
  function applyAtmosphere(params) {
    if (params && typeof params.trafficGlowScale === 'number' && Number.isFinite(params.trafficGlowScale)) {
      currentGlowScale = Math.max(0, Math.min(2.5, params.trafficGlowScale));
    }

    const g = currentGlowScale;

    // Headlights: crisp daytime DRLs (morning ~1.18) -> brilliant HDR sunset (~2.44) & night (~3.91)
    headlightMat.emissiveIntensity = 0.65 + g * 2.1;

    // Taillights: tuned for UnrealBloomPass luma (0.30*R): crisp in morning, ruby-blooming in sunset & night
    taillightMat.emissiveIntensity = 0.8 + g * 4.5;

    // Forward headlight asphalt road-pool glow
    headlightGlowMat.opacity = Math.min(0.90, Math.max(0.0, (g - 0.12) * 0.52));
    headlightGlowMat.color.setRGB(
      1.0 + g * 0.35,
      0.94 + g * 0.30,
      0.78 + g * 0.22
    );
    baseHeadlightConeLen = 2.8 + g * 6.2;

    // Rearward elongated ruby-red taillight streak ribbons
    taillightStreakMat.opacity = Math.min(0.95, Math.max(0.0, 0.05 + (g - 0.15) * 0.62));
    taillightStreakMat.color.setRGB(
      1.0 + g * 0.85,
      0.10 + g * 0.06,
      0.08 + g * 0.04
    );
    baseTaillightStreakLen = 2.4 + g * 9.5;

    if (activeCount > 0) {
      _syncInstanceMatrices();
    }
  }

  /**
   * Advances bidirectional 6-lane traffic simulation with smooth per-lane cyclic car-following,
   * strict anti-overlap spacing, seamless ±665 wrapping, and GPU instanced matrix updates.
   */
  function update(dt, elapsed) {
    if (activeCount <= 0) return;

    const stepDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    const t = Number.isFinite(elapsed) ? elapsed : 0;

    // 1. Bucket active vehicles by lane
    for (let l = 0; l < laneCount; l++) {
      laneActiveBuckets[l].length = 0;
    }
    for (let i = 0; i < activeCount; i++) {
      const v = vehicles[i];
      laneActiveBuckets[v.laneIndex].push(v);
    }

    // 2. Per-lane cyclic car-following & hard anti-overlap enforcement
    for (let l = 0; l < laneCount; l++) {
      const laneCars = laneActiveBuckets[l];
      const m = laneCars.length;
      if (m === 0) continue;

      if (m > 1) {
        laneCars.sort((a, b) => a.s - b.s);
      }

      // Compute smooth target speeds based on bumper clearance to immediate leader ahead
      for (let k = 0; k < m; k++) {
        const v = laneCars[k];
        const desired = v.baseSpeed * (1.0 + 0.045 * Math.sin(t * 0.38 + v.phase));
        let targetSpeed = desired;

        if (m > 1) {
          const leader = laneCars[(k + 1) % m];
          const gap = _bumperGap(v, leader);
          const comfortGap = 10.5 + v.baseSpeed * 0.28;

          if (gap <= _traffic_MIN_SAFE_GAP) {
            targetSpeed = Math.min(desired, leader.speed * 0.88);
          } else if (gap < comfortGap) {
            const blend = _traffic_smoothstep(_traffic_MIN_SAFE_GAP, comfortGap, gap);
            targetSpeed = Math.min(desired, leader.speed + (desired - leader.speed) * blend);
          }
          targetSpeed = Math.max(12.0, targetSpeed);
        }

        const response = targetSpeed < v.speed ? 5.5 : 2.2;
        v.speed += (targetSpeed - v.speed) * Math.min(1.0, stepDt * response);
      }

      // Integrate longitudinal progress s with seamless cyclic wrap
      for (let k = 0; k < m; k++) {
        const v = laneCars[k];
        v.s = (v.s + v.speed * stepDt) % _traffic_SPAN_LENGTH;
      }

      // Hard anti-overlap safeguard pass across the cyclic lane ring
      if (m > 1) {
        for (let pass = 0; pass < 3; pass++) {
          laneCars.sort((a, b) => a.s - b.s);
          let adjusted = false;
          for (let k = m - 1; k >= 0; k--) {
            const v = laneCars[k];
            const leader = laneCars[(k + 1) % m];
            const gap = _bumperGap(v, leader);
            if (gap < _traffic_MIN_SAFE_GAP) {
              const requiredCenterDist = 0.5 * (v.length + leader.length) + _traffic_MIN_SAFE_GAP;
              v.s =
                (((leader.s - requiredCenterDist) % _traffic_SPAN_LENGTH) + _traffic_SPAN_LENGTH) %
                _traffic_SPAN_LENGTH;
              v.speed = Math.min(v.speed, leader.speed);
              adjusted = true;
            }
          }
          if (!adjusted) break;
        }
      }

      // Project progress s back to world bridge coordinate z in [-665, +665]
      for (let k = 0; k < m; k++) {
        const v = laneCars[k];
        v.z = _sToZ(v.s, v.dir);
      }
    }

    // 3. Push fresh transforms to GPU InstancedMeshes
    _syncInstanceMatrices();
  }

  // Initialize default Golden Sunset glow & 72% traffic density so frame 1 is immediately alive
  applyAtmosphere({ trafficGlowScale: 0.85 });
  setDensity(0.72);

  return {
    group,
    maxVehicles: _traffic_MAX_VEHICLES,
    vehicles,
    getActiveCount,
    setDensity,
    applyAtmosphere,
    update,
  };
}
